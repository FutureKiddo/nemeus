import type { SQLiteDatabase } from 'expo-sqlite';

import { addDays, todayISO, weekdayOf } from '@/utils/dates';
import type {
  BodyMeasurementEntry,
  BodyWeightEntry,
  CardioSession,
  CardioType,
  Exercise,
  Metric,
  PhotoPose,
  ProgressPhoto,
  RoutineDay,
  RoutineExercise,
  Rpe,
  SetLog,
  Weekday,
  Workout,
  WorkoutStatus,
} from '@/db/types';

// ---------- row mappers ----------

function mapExercise(row: any): Exercise {
  return {
    id: row.id,
    key: row.key,
    name: row.name,
    muscleGroup: row.muscle_group,
    metric: row.metric,
    substituteNote: row.substitute_note,
  };
}

function mapRoutineDay(row: any): RoutineDay {
  return { id: row.id, weekday: row.weekday, title: row.title, cardioType: row.cardio_type };
}

function mapWorkout(row: any): Workout {
  return {
    id: row.id,
    date: row.date,
    weekday: row.weekday,
    routineDayId: row.routine_day_id,
    status: row.status,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    durationSeconds: row.duration_seconds,
    notes: row.notes,
    warmupCompleted: !!row.warmup_completed,
    cooldownCompleted: !!row.cooldown_completed,
  };
}

function mapSet(row: any): SetLog {
  return {
    id: row.id,
    exerciseLogId: row.exercise_log_id,
    setNumber: row.set_number,
    isWarmup: !!row.is_warmup,
    weight: row.weight,
    value: row.value,
    rpe: row.rpe,
    completed: !!row.completed,
    restSeconds: row.rest_seconds,
    note: row.note,
    isDrop: !!row.is_drop,
    parentSetId: row.parent_set_id,
    createdAt: row.created_at,
  };
}

function mapCardio(row: any): CardioSession {
  return {
    id: row.id,
    workoutId: row.workout_id,
    type: row.type,
    durationMinutes: row.duration_minutes,
    intervalsCompleted: row.intervals_completed,
    completed: !!row.completed,
    notes: row.notes,
  };
}

function mapBodyWeight(row: any): BodyWeightEntry {
  return { id: row.id, date: row.date, weight: row.weight };
}

function mapBodyMeasurement(row: any): BodyMeasurementEntry {
  return {
    id: row.id,
    date: row.date,
    waist: row.waist,
    chest: row.chest,
    arm: row.arm,
    thigh: row.thigh,
    hip: row.hip,
    neck: row.neck,
  };
}

// ---------- routine ----------

export interface RoutineDayWithExercises {
  day: RoutineDay;
  exercises: RoutineExercise[];
}

export async function getRoutineDay(
  db: SQLiteDatabase,
  weekday: Weekday
): Promise<RoutineDayWithExercises | null> {
  const dayRow = await db.getFirstAsync<any>('SELECT * FROM routine_days WHERE weekday = ?', weekday);
  if (!dayRow) return null;
  return loadRoutineDay(db, mapRoutineDay(dayRow));
}

export async function getRoutineDayById(db: SQLiteDatabase, id: number): Promise<RoutineDayWithExercises | null> {
  const dayRow = await db.getFirstAsync<any>('SELECT * FROM routine_days WHERE id = ?', id);
  if (!dayRow) return null;
  return loadRoutineDay(db, mapRoutineDay(dayRow));
}

/**
 * The routine to follow on a given date: the one the day's workout was started with (it can be a
 * different day of the plan, e.g. Monday's session done on Saturday, or swapped with another
 * weekday), otherwise the one scheduled for that weekday. Weekends have none unless chosen.
 */
export async function getRoutineForDate(db: SQLiteDatabase, date: string): Promise<RoutineDayWithExercises | null> {
  const workout = await getWorkoutByDate(db, date);
  if (workout?.routineDayId != null) {
    const chosen = await getRoutineDayById(db, workout.routineDayId);
    if (chosen) return chosen;
  }
  // A day marked rest/sick/travel, or a weekend walk, has no routine attached on purpose.
  if (workout && workout.status !== 'in_progress' && workout.status !== 'completed') return null;
  if (workout && workout.routineDayId == null && (await hasLoggedSomething(db, workout.id))) return null;
  // Any day of the week can have a routine (Mi rutina); a day without one is rest.
  return getRoutineDay(db, weekdayOf(date) as Weekday);
}

// A routine can be kept without a day of the week ("guardada"): it stays in Mi rutina with all its
// exercises but isn't part of the weekly plan. The column is UNIQUE NOT NULL, so such a routine gets
// its own negative number instead of NULL (no migration needed). -1 is reserved for the swap below.
const UNASSIGNED_BASE = -100;

/** Whether a routine_days.weekday is a real day of the week (0–6) and not a kept-aside routine. */
export function isAssignedWeekday(weekday: number): boolean {
  return weekday >= 0;
}

/** Today's workout follows a plan change if it hasn't really started (nothing ticked yet). */
async function retargetTodaysWorkout(db: SQLiteDatabase): Promise<void> {
  const today = todayISO();
  const scheduled = await db.getFirstAsync<{ id: number }>('SELECT id FROM routine_days WHERE weekday = ?', weekdayOf(today));
  await db.runAsync(
    `UPDATE workouts SET routine_day_id = ?
     WHERE date = ? AND status = 'in_progress' AND started_at IS NULL
       AND NOT EXISTS (SELECT 1 FROM exercise_logs el JOIN sets s ON s.exercise_log_id = el.id
                       WHERE el.workout_id = workouts.id AND s.completed = 1)`,
    scheduled?.id ?? null,
    today
  );
}

/**
 * Moves a routine to another day of the week. If that day already has one, the two swap days
 * (if the moved routine had no day, the other one is kept without a day instead).
 * Today's workout follows the change if it hasn't really started (nothing ticked yet).
 */
export async function moveRoutineDay(db: SQLiteDatabase, routineDayId: number, targetWeekday: Weekday): Promise<void> {
  await db.withTransactionAsync(async () => {
    const day = await db.getFirstAsync<{ weekday: number }>('SELECT weekday FROM routine_days WHERE id = ?', routineDayId);
    if (!day || day.weekday === targetWeekday) return;
    const other = await db.getFirstAsync<{ id: number }>('SELECT id FROM routine_days WHERE weekday = ?', targetWeekday);
    if (other) {
      const otherGoesTo = isAssignedWeekday(day.weekday) ? day.weekday : UNASSIGNED_BASE - other.id;
      // weekday is UNIQUE: park the other one on -1 while they swap.
      await db.runAsync('UPDATE routine_days SET weekday = -1 WHERE id = ?', other.id);
      await db.runAsync('UPDATE routine_days SET weekday = ? WHERE id = ?', targetWeekday, routineDayId);
      await db.runAsync('UPDATE routine_days SET weekday = ? WHERE id = ?', otherGoesTo, other.id);
    } else {
      await db.runAsync('UPDATE routine_days SET weekday = ? WHERE id = ?', targetWeekday, routineDayId);
    }
    await retargetTodaysWorkout(db);
  });
}

/**
 * Takes a routine out of the weekly plan: its day becomes rest, and the routine is kept (with its
 * exercises) so it can be put back on any day later. Past workouts are not touched.
 */
export async function unassignRoutineDay(db: SQLiteDatabase, routineDayId: number): Promise<void> {
  await db.withTransactionAsync(async () => {
    await db.runAsync('UPDATE routine_days SET weekday = ? WHERE id = ? AND weekday >= 0', UNASSIGNED_BASE - routineDayId, routineDayId);
    await retargetTodaysWorkout(db);
  });
}

async function hasLoggedSomething(db: SQLiteDatabase, workoutId: number): Promise<boolean> {
  const row = await db.getFirstAsync<{ n: number }>(
    `SELECT (SELECT COUNT(*) FROM exercise_logs WHERE workout_id = ?)
          + (SELECT COUNT(*) FROM cardio_sessions WHERE workout_id = ?) as n`,
    workoutId,
    workoutId
  );
  return (row?.n ?? 0) > 0;
}

/** The routines of the weekly plan (with `includeUnassigned`, also the ones kept without a day, listed first). */
export async function listRoutineDays(
  db: SQLiteDatabase,
  opts: { includeUnassigned?: boolean } = {}
): Promise<(RoutineDay & { exerciseCount: number; setCount: number })[]> {
  const rows = await db.getAllAsync<any>(
    `SELECT rd.*, COUNT(re.id) as exercise_count, COALESCE(SUM(re.target_sets), 0) as set_count
     FROM routine_days rd LEFT JOIN routine_exercises re ON re.routine_day_id = rd.id
     ${opts.includeUnassigned ? '' : 'WHERE rd.weekday >= 0'}
     GROUP BY rd.id ORDER BY rd.weekday ASC`
  );
  return rows.map((r) => ({ ...mapRoutineDay(r), exerciseCount: r.exercise_count, setCount: r.set_count }));
}

async function loadRoutineDay(db: SQLiteDatabase, day: RoutineDay): Promise<RoutineDayWithExercises> {

  const rows = await db.getAllAsync<any>(
    `SELECT re.*, e.key as ex_key, e.name as ex_name, e.muscle_group as ex_muscle_group,
            e.metric as ex_metric, e.substitute_note as ex_substitute_note
     FROM routine_exercises re
     JOIN exercises e ON e.id = re.exercise_id
     WHERE re.routine_day_id = ?
     ORDER BY re.order_index ASC`,
    day.id
  );

  const exercises: RoutineExercise[] = rows.map((row) => ({
    id: row.id,
    routineDayId: row.routine_day_id,
    exerciseId: row.exercise_id,
    orderIndex: row.order_index,
    targetSets: row.target_sets,
    targetMin: row.target_min,
    targetMax: row.target_max,
    isBigLift: !!row.is_big_lift,
    restSeconds: row.rest_seconds ?? null,
    exercise: {
      id: row.exercise_id,
      key: row.ex_key,
      name: row.ex_name,
      muscleGroup: row.ex_muscle_group,
      metric: row.ex_metric,
      substituteNote: row.ex_substitute_note,
    },
  }));

  return { day, exercises };
}

export async function getRoutineExerciseById(
  db: SQLiteDatabase,
  routineExerciseId: number
): Promise<RoutineExercise | null> {
  const row = await db.getFirstAsync<any>(
    `SELECT re.*, e.key as ex_key, e.name as ex_name, e.muscle_group as ex_muscle_group,
            e.metric as ex_metric, e.substitute_note as ex_substitute_note
     FROM routine_exercises re
     JOIN exercises e ON e.id = re.exercise_id
     WHERE re.id = ?`,
    routineExerciseId
  );
  if (!row) return null;
  return {
    id: row.id,
    routineDayId: row.routine_day_id,
    exerciseId: row.exercise_id,
    orderIndex: row.order_index,
    targetSets: row.target_sets,
    targetMin: row.target_min,
    targetMax: row.target_max,
    isBigLift: !!row.is_big_lift,
    restSeconds: row.rest_seconds ?? null,
    exercise: {
      id: row.exercise_id,
      key: row.ex_key,
      name: row.ex_name,
      muscleGroup: row.ex_muscle_group,
      metric: row.ex_metric,
      substituteNote: row.ex_substitute_note,
    },
  };
}

// ---------- routine editing ----------

export async function updateRoutineDay(
  db: SQLiteDatabase,
  id: number,
  patch: Partial<{ title: string; cardioType: CardioType | null }>
): Promise<void> {
  if ('title' in patch && patch.title != null) {
    await db.runAsync('UPDATE routine_days SET title = ? WHERE id = ?', patch.title.trim(), id);
  }
  if ('cardioType' in patch) {
    await db.runAsync('UPDATE routine_days SET cardio_type = ? WHERE id = ?', patch.cardioType ?? null, id);
  }
}

export async function addRoutineExercise(
  db: SQLiteDatabase,
  routineDayId: number,
  exerciseId: number,
  target: { sets: number; min: number; max: number; isBigLift?: boolean }
): Promise<number> {
  const row = await db.getFirstAsync<{ next: number }>(
    'SELECT COALESCE(MAX(order_index), -1) + 1 as next FROM routine_exercises WHERE routine_day_id = ?',
    routineDayId
  );
  const result = await db.runAsync(
    `INSERT INTO routine_exercises
       (routine_day_id, exercise_id, order_index, target_sets, target_min, target_max, is_big_lift)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    routineDayId,
    exerciseId,
    row?.next ?? 0,
    target.sets,
    target.min,
    target.max,
    target.isBigLift ? 1 : 0
  );
  return result.lastInsertRowId;
}

export async function updateRoutineExercise(
  db: SQLiteDatabase,
  id: number,
  patch: Partial<{
    targetSets: number;
    targetMin: number;
    targetMax: number;
    isBigLift: boolean;
    exerciseId: number;
    restSeconds: number | null;
  }>
): Promise<void> {
  const columns: Record<string, string> = {
    targetSets: 'target_sets',
    targetMin: 'target_min',
    targetMax: 'target_max',
    isBigLift: 'is_big_lift',
    exerciseId: 'exercise_id',
    restSeconds: 'rest_seconds',
  };
  const fields: string[] = [];
  const values: (number | null)[] = [];
  for (const [key, column] of Object.entries(columns)) {
    if (!(key in patch)) continue;
    const value = patch[key as keyof typeof patch];
    fields.push(`${column} = ?`);
    values.push(typeof value === 'boolean' ? (value ? 1 : 0) : (value ?? null));
  }
  if (fields.length === 0) return;
  await db.runAsync(`UPDATE routine_exercises SET ${fields.join(', ')} WHERE id = ?`, ...values, id);
}

/** Removes an exercise from a day of the plan. Past workouts keep everything that was logged. */
export async function deleteRoutineExercise(db: SQLiteDatabase, id: number): Promise<void> {
  const row = await db.getFirstAsync<{ routine_day_id: number }>('SELECT routine_day_id FROM routine_exercises WHERE id = ?', id);
  await db.runAsync('DELETE FROM routine_exercises WHERE id = ?', id);
  if (row) await renumberRoutineDay(db, row.routine_day_id);
}

async function renumberRoutineDay(db: SQLiteDatabase, routineDayId: number): Promise<void> {
  const rows = await db.getAllAsync<{ id: number }>(
    'SELECT id FROM routine_exercises WHERE routine_day_id = ? ORDER BY order_index ASC, id ASC',
    routineDayId
  );
  for (let i = 0; i < rows.length; i++) {
    await db.runAsync('UPDATE routine_exercises SET order_index = ? WHERE id = ?', i, rows[i].id);
  }
}

/** Moves an exercise one place up (-1) or down (+1) within its day. */
export async function moveRoutineExercise(db: SQLiteDatabase, id: number, direction: -1 | 1): Promise<void> {
  const row = await db.getFirstAsync<{ routine_day_id: number }>('SELECT routine_day_id FROM routine_exercises WHERE id = ?', id);
  if (!row) return;
  await renumberRoutineDay(db, row.routine_day_id);
  const ordered = await db.getAllAsync<{ id: number; order_index: number }>(
    'SELECT id, order_index FROM routine_exercises WHERE routine_day_id = ? ORDER BY order_index ASC',
    row.routine_day_id
  );
  const index = ordered.findIndex((r) => r.id === id);
  const other = ordered[index + direction];
  if (index < 0 || !other) return;
  await db.runAsync('UPDATE routine_exercises SET order_index = ? WHERE id = ?', other.order_index, id);
  await db.runAsync('UPDATE routine_exercises SET order_index = ? WHERE id = ?', ordered[index].order_index, other.id);
}

/** A new exercise for the catalog (your own machine, a variation…). */
export async function createExercise(
  db: SQLiteDatabase,
  exercise: { name: string; muscleGroup: string; metric: Metric }
): Promise<Exercise> {
  const slug = exercise.name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  const key = `propio_${slug || 'ejercicio'}_${Date.now().toString(36)}`;
  const result = await db.runAsync(
    'INSERT INTO exercises (key, name, muscle_group, metric, substitute_note) VALUES (?, ?, ?, ?, NULL)',
    key,
    exercise.name.trim(),
    exercise.muscleGroup.trim(),
    exercise.metric
  );
  return (await getExerciseById(db, result.lastInsertRowId))!;
}

export async function listMuscleGroups(db: SQLiteDatabase): Promise<string[]> {
  const rows = await db.getAllAsync<{ g: string }>('SELECT DISTINCT muscle_group as g FROM exercises ORDER BY g');
  return rows.map((r) => r.g);
}

export async function getExerciseByKey(db: SQLiteDatabase, key: string): Promise<Exercise | null> {
  const row = await db.getFirstAsync<any>('SELECT * FROM exercises WHERE key = ?', key);
  return row ? mapExercise(row) : null;
}

export async function getExerciseById(db: SQLiteDatabase, id: number): Promise<Exercise | null> {
  const row = await db.getFirstAsync<any>('SELECT * FROM exercises WHERE id = ?', id);
  return row ? mapExercise(row) : null;
}

export async function getAllExercises(db: SQLiteDatabase): Promise<Exercise[]> {
  const rows = await db.getAllAsync<any>('SELECT * FROM exercises ORDER BY name');
  return rows.map(mapExercise);
}

// ---------- workouts ----------

export async function getWorkoutByDate(db: SQLiteDatabase, date: string): Promise<Workout | null> {
  const row = await db.getFirstAsync<any>('SELECT * FROM workouts WHERE date = ?', date);
  return row ? mapWorkout(row) : null;
}

export async function getWorkoutById(db: SQLiteDatabase, id: number): Promise<Workout | null> {
  const row = await db.getFirstAsync<any>('SELECT * FROM workouts WHERE id = ?', id);
  return row ? mapWorkout(row) : null;
}

export async function getOrCreateWorkout(
  db: SQLiteDatabase,
  date: string,
  weekday: number,
  routineDayId: number | null
): Promise<Workout> {
  const existing = await getWorkoutByDate(db, date);
  if (existing) return existing;

  // started_at stays empty until the first real activity (a set, the warmup, cardio) — opening
  // the screen in the morning to have a look isn't starting the workout.
  const result = await db.runAsync(
    `INSERT INTO workouts (date, weekday, routine_day_id, status)
     VALUES (?, ?, ?, 'in_progress')`,
    date,
    weekday,
    routineDayId
  );
  return (await getWorkoutById(db, result.lastInsertRowId))!;
}

/** Stamps the moment the workout really began, once (later calls keep the first time). */
export async function markWorkoutStarted(db: SQLiteDatabase, workoutId: number): Promise<void> {
  await db.runAsync("UPDATE workouts SET started_at = datetime('now') WHERE id = ? AND started_at IS NULL", workoutId);
}

/**
 * Chooses which day of the plan to do on `date` (e.g. Monday's session on a Saturday, or two
 * weekdays swapped). Only while nothing has been logged under the current choice — once sets are
 * done, switching would hide them from the day's list.
 */
export async function setWorkoutRoutine(
  db: SQLiteDatabase,
  date: string,
  routineDayId: number
): Promise<{ ok: true; workout: Workout } | { ok: false; reason: 'ya_empezado' }> {
  const existing = await getWorkoutByDate(db, date);
  if (!existing) {
    return { ok: true, workout: await getOrCreateWorkout(db, date, weekdayOf(date), routineDayId) };
  }
  if (existing.routineDayId !== routineDayId) {
    const done = await db.getFirstAsync<{ n: number }>(
      `SELECT COUNT(*) as n FROM sets s JOIN exercise_logs el ON el.id = s.exercise_log_id
       WHERE el.workout_id = ? AND s.completed = 1`,
      existing.id
    );
    if ((done?.n ?? 0) > 0) return { ok: false, reason: 'ya_empezado' };
    // Untouched, prefilled rows from the previous choice would otherwise linger as empty logs.
    await db.runAsync('DELETE FROM sets WHERE exercise_log_id IN (SELECT id FROM exercise_logs WHERE workout_id = ?)', existing.id);
    await db.runAsync('DELETE FROM exercise_logs WHERE workout_id = ?', existing.id);
  }
  await db.runAsync(
    "UPDATE workouts SET routine_day_id = ?, status = CASE WHEN status = 'completed' THEN status ELSE 'in_progress' END WHERE id = ?",
    routineDayId,
    existing.id
  );
  return { ok: true, workout: (await getWorkoutById(db, existing.id))! };
}

/** SQLite's datetime('now') text ("2026-10-22 17:30:05", UTC) → epoch ms. */
function sqlUtcToMs(value: string | null): number | null {
  if (!value) return null;
  const ms = new Date(value.replace(' ', 'T') + 'Z').getTime();
  return Number.isNaN(ms) ? null : ms;
}

async function lastActivityMs(db: SQLiteDatabase, workoutId: number): Promise<number | null> {
  const row = await db.getFirstAsync<{ last: string | null }>(
    `SELECT MAX(s.completed_at) as last FROM sets s JOIN exercise_logs el ON el.id = s.exercise_log_id
     WHERE el.workout_id = ? AND s.completed = 1`,
    workoutId
  );
  return sqlUtcToMs(row?.last ?? null);
}

/**
 * Real duration: from the first activity to the last set ticked off. If "Finalizar" is pressed
 * long after the last set (at home, the next morning…), the gap isn't counted — the workout ended
 * with its last set, plus a few minutes for stretching/cooldown.
 */
async function computeDurationSeconds(db: SQLiteDatabase, workout: Workout, nowMs: number): Promise<number | null> {
  const started = sqlUtcToMs(workout.startedAt);
  if (started == null) return null;
  const last = await lastActivityMs(db, workout.id);
  let end = nowMs;
  if (last != null && nowMs - last > 20 * 60 * 1000) end = last + 5 * 60 * 1000;
  return Math.max(60, Math.round((end - started) / 1000));
}

export async function finishWorkout(db: SQLiteDatabase, workoutId: number): Promise<void> {
  const workout = await getWorkoutById(db, workoutId);
  if (!workout) return;
  // Re-finishing after editing an already finished workout keeps its original duration.
  if (workout.status === 'completed' && workout.durationSeconds != null) return;
  // A past day logged afterwards from Historial has no meaningful duration (it'd be the time
  // spent typing it in).
  const duration = workout.date === todayISO() ? await computeDurationSeconds(db, workout, Date.now()) : null;
  await db.runAsync(
    `UPDATE workouts SET status = 'completed', finished_at = datetime('now'), duration_seconds = ?
     WHERE id = ?`,
    duration,
    workoutId
  );
}

/**
 * Tidies up past days left "in progress" (runs on launch, never touches today):
 *  - trained but never pressed "Finalizar": it counts as done — otherwise it breaks the streak
 *    and the month's consistency even though the work was done;
 *  - opened but nothing done (e.g. just to look at it): the empty record goes away, so the day
 *    shows as not trained instead of "a medias".
 */
export async function closeForgottenWorkouts(db: SQLiteDatabase): Promise<number> {
  const today = todayISO();
  const rows = await db.getAllAsync<any>(
    `SELECT w.*,
       (SELECT COUNT(*) FROM sets s JOIN exercise_logs el ON el.id = s.exercise_log_id
          WHERE el.workout_id = w.id AND s.completed = 1 AND s.is_warmup = 0) as done_sets,
       (SELECT COUNT(*) FROM sets s JOIN exercise_logs el ON el.id = s.exercise_log_id
          WHERE el.workout_id = w.id AND s.completed = 1) as any_done,
       (SELECT COUNT(*) FROM cardio_sessions c WHERE c.workout_id = w.id AND c.completed = 1) as done_cardio
     FROM workouts w WHERE w.status = 'in_progress' AND w.date < ?`,
    today
  );
  let closed = 0;
  for (const row of rows) {
    const workout = mapWorkout(row);
    if (row.done_sets > 0 || (row.done_cardio > 0 && workout.routineDayId != null)) {
      const last = await lastActivityMs(db, workout.id);
      const started = sqlUtcToMs(workout.startedAt);
      const duration = started != null && last != null ? Math.max(60, Math.round((last + 5 * 60 * 1000 - started) / 1000)) : null;
      await db.runAsync(
        "UPDATE workouts SET status = 'completed', duration_seconds = COALESCE(duration_seconds, ?) WHERE id = ?",
        duration,
        workout.id
      );
      closed += 1;
    } else if (
      row.any_done === 0 &&
      row.done_cardio === 0 &&
      !workout.warmupCompleted &&
      !workout.cooldownCompleted &&
      !workout.notes
    ) {
      await db.runAsync('DELETE FROM sets WHERE exercise_log_id IN (SELECT id FROM exercise_logs WHERE workout_id = ?)', workout.id);
      await db.runAsync('DELETE FROM exercise_logs WHERE workout_id = ?', workout.id);
      await db.runAsync('DELETE FROM cardio_sessions WHERE workout_id = ?', workout.id);
      await db.runAsync('DELETE FROM workouts WHERE id = ?', workout.id);
    }
  }
  return closed;
}

/** This week's workouts (Monday to Sunday containing `date`), for the week strip on Inicio. */
export async function getWeekWorkouts(db: SQLiteDatabase, date: string): Promise<{ monday: string; workouts: Workout[] }> {
  const wd = weekdayOf(date);
  const monday = addDays(date, wd === 0 ? -6 : 1 - wd);
  return { monday, workouts: await getWorkoutsInRange(db, monday, addDays(monday, 6)) };
}

export async function markDayStatus(
  db: SQLiteDatabase,
  date: string,
  weekday: number,
  status: WorkoutStatus
): Promise<void> {
  const existing = await getWorkoutByDate(db, date);
  if (existing) {
    await db.runAsync('UPDATE workouts SET status = ? WHERE id = ?', status, existing.id);
  } else {
    await db.runAsync(
      'INSERT INTO workouts (date, weekday, routine_day_id, status) VALUES (?, ?, NULL, ?)',
      date,
      weekday,
      status
    );
  }
}

export async function setWorkoutNotes(db: SQLiteDatabase, workoutId: number, notes: string): Promise<void> {
  await db.runAsync('UPDATE workouts SET notes = ? WHERE id = ?', notes, workoutId);
}

/** Wipes an entire day's workout — every exercise's sets/notes, cardio session, warmup flag,
 * and the workout's own status/notes/duration — as if the day had never been started. */
export async function resetWorkout(db: SQLiteDatabase, workoutId: number): Promise<void> {
  await db.runAsync(
    'DELETE FROM sets WHERE exercise_log_id IN (SELECT id FROM exercise_logs WHERE workout_id = ?)',
    workoutId
  );
  await db.runAsync('DELETE FROM exercise_logs WHERE workout_id = ?', workoutId);
  await db.runAsync('DELETE FROM cardio_sessions WHERE workout_id = ?', workoutId);
  await db.runAsync(
    `UPDATE workouts
     SET status = 'in_progress', warmup_completed = 0, cooldown_completed = 0, notes = NULL,
         started_at = NULL, finished_at = NULL, duration_seconds = NULL
     WHERE id = ?`,
    workoutId
  );
}

export async function setWarmupCompleted(db: SQLiteDatabase, workoutId: number, completed: boolean): Promise<void> {
  await db.runAsync('UPDATE workouts SET warmup_completed = ? WHERE id = ?', completed ? 1 : 0, workoutId);
  if (completed) await markWorkoutStarted(db, workoutId);
}

export async function setCooldownCompleted(db: SQLiteDatabase, workoutId: number, completed: boolean): Promise<void> {
  await db.runAsync('UPDATE workouts SET cooldown_completed = ? WHERE id = ?', completed ? 1 : 0, workoutId);
}

/** Undoes "hoy no entreno"/sick/travel on a day: it becomes a normal, not-yet-started day again. */
export async function reopenDay(db: SQLiteDatabase, date: string): Promise<void> {
  await db.runAsync(
    "UPDATE workouts SET status = 'in_progress' WHERE date = ? AND status IN ('descanso', 'enfermedad', 'viaje', 'personal')",
    date
  );
}

/** Removes a day marked as descanso/enfermedad/viaje/personal (safe: these rows never have exercise logs). */
export async function clearDayStatus(db: SQLiteDatabase, date: string): Promise<void> {
  await db.runAsync('DELETE FROM workouts WHERE date = ?', date);
}

/**
 * La última vez que se terminó esta rutina antes de `beforeDate`, y lo que suele durar (minutos,
 * redondeado a 5; solo cuenta entrenos de 10 min a 4 h para que un olvido no lo estropee).
 */
export async function getRoutineHistory(
  db: SQLiteDatabase,
  routineDayId: number,
  beforeDate: string
): Promise<{ lastDate: string | null; avgMinutes: number | null }> {
  const row = await db.getFirstAsync<{ last: string | null; avg: number | null }>(
    `SELECT MAX(date) as last,
            AVG(CASE WHEN duration_seconds BETWEEN 600 AND 14400 THEN duration_seconds END) as avg
     FROM workouts WHERE routine_day_id = ? AND status = 'completed' AND date < ?`,
    routineDayId,
    beforeDate
  );
  return {
    lastDate: row?.last ?? null,
    avgMinutes: row?.avg != null ? Math.max(5, Math.round(row.avg / 60 / 5) * 5) : null,
  };
}

export async function getWorkoutsInRange(
  db: SQLiteDatabase,
  startDate: string,
  endDate: string
): Promise<Workout[]> {
  const rows = await db.getAllAsync<any>(
    'SELECT * FROM workouts WHERE date >= ? AND date <= ? ORDER BY date ASC',
    startDate,
    endDate
  );
  return rows.map(mapWorkout);
}

export async function getAllWorkouts(db: SQLiteDatabase): Promise<Workout[]> {
  const rows = await db.getAllAsync<any>('SELECT * FROM workouts ORDER BY date ASC');
  return rows.map(mapWorkout);
}

// ---------- exercise logs & sets ----------

export async function getOrCreateExerciseLog(
  db: SQLiteDatabase,
  workoutId: number,
  exerciseId: number,
  orderIndex: number
): Promise<number> {
  const existing = await db.getFirstAsync<any>(
    'SELECT id FROM exercise_logs WHERE workout_id = ? AND exercise_id = ?',
    workoutId,
    exerciseId
  );
  if (existing) return existing.id;

  const result = await db.runAsync(
    'INSERT INTO exercise_logs (workout_id, exercise_id, order_index) VALUES (?, ?, ?)',
    workoutId,
    exerciseId,
    orderIndex
  );
  return result.lastInsertRowId;
}

export async function getExerciseLogNotes(db: SQLiteDatabase, exerciseLogId: number): Promise<string | null> {
  const row = await db.getFirstAsync<{ notes: string | null }>(
    'SELECT notes FROM exercise_logs WHERE id = ?',
    exerciseLogId
  );
  return row?.notes ?? null;
}

export async function setExerciseLogNotes(db: SQLiteDatabase, exerciseLogId: number, notes: string): Promise<void> {
  await db.runAsync('UPDATE exercise_logs SET notes = ? WHERE id = ?', notes, exerciseLogId);
}

/** Wipes today's progress for one exercise — every set (working and warmup) and its notes —
 * so it starts fresh, as if it had never been opened today. */
export async function resetExerciseLog(db: SQLiteDatabase, exerciseLogId: number): Promise<void> {
  await db.runAsync('DELETE FROM sets WHERE exercise_log_id = ?', exerciseLogId);
  await db.runAsync('UPDATE exercise_logs SET notes = NULL WHERE id = ?', exerciseLogId);
}

export async function getSetsForExerciseLog(db: SQLiteDatabase, exerciseLogId: number): Promise<SetLog[]> {
  const rows = await db.getAllAsync<any>(
    'SELECT * FROM sets WHERE exercise_log_id = ? ORDER BY is_warmup DESC, set_number ASC',
    exerciseLogId
  );
  return rows.map(mapSet);
}

export interface LastSetValue {
  setNumber: number;
  weight: number | null;
  value: number | null;
}

/** Finds the most recent completed session that logged this exercise, for autofill. */
export async function getLastValuesForExercise(
  db: SQLiteDatabase,
  exerciseId: number,
  beforeDate?: string
): Promise<LastSetValue[]> {
  // Only sessions where the exercise was actually done: a log that was opened but never
  // completed would just echo whatever it had been prefilled with.
  const row = await db.getFirstAsync<any>(
    `SELECT el.id as exercise_log_id
     FROM exercise_logs el
     JOIN workouts w ON w.id = el.workout_id
     WHERE el.exercise_id = ? ${beforeDate ? 'AND w.date < ?' : ''}
       AND EXISTS (SELECT 1 FROM sets s WHERE s.exercise_log_id = el.id AND s.completed = 1 AND s.is_warmup = 0)
     ORDER BY w.date DESC
     LIMIT 1`,
    ...(beforeDate ? [exerciseId, beforeDate] : [exerciseId])
  );
  if (!row) return [];

  // Drop sets share their parent's set_number but are lighter by design — prefilling from one
  // would suggest the wrong weight for that set next time.
  const rows = await db.getAllAsync<any>(
    `SELECT set_number, weight, value FROM sets
     WHERE exercise_log_id = ? AND is_warmup = 0 AND is_drop = 0
     ORDER BY set_number ASC`,
    row.exercise_log_id
  );
  return rows.map((r) => ({ setNumber: r.set_number, weight: r.weight, value: r.value }));
}

/** Ensures set rows 1..targetSets exist for this exercise log, prefilling from last session without overwriting existing data. */
export async function ensureWorkingSets(
  db: SQLiteDatabase,
  exerciseLogId: number,
  targetSets: number,
  lastValues: LastSetValue[]
): Promise<void> {
  const existing = await db.getAllAsync<any>(
    'SELECT set_number FROM sets WHERE exercise_log_id = ? AND is_warmup = 0',
    exerciseLogId
  );
  const existingNumbers = new Set(existing.map((r) => r.set_number));
  const fallback = lastValues.length > 0 ? lastValues[lastValues.length - 1] : null;

  for (let n = 1; n <= targetSets; n++) {
    if (existingNumbers.has(n)) continue;
    const last = lastValues.find((v) => v.setNumber === n) ?? fallback;
    await db.runAsync(
      'INSERT INTO sets (exercise_log_id, set_number, is_warmup, weight, value, completed) VALUES (?, ?, 0, ?, ?, 0)',
      exerciseLogId,
      n,
      last?.weight ?? null,
      last?.value ?? null
    );
  }
}

export async function updateSet(
  db: SQLiteDatabase,
  setId: number,
  patch: Partial<{
    weight: number | null;
    value: number | null;
    rpe: Rpe | null;
    completed: boolean;
    restSeconds: number | null;
    note: string | null;
  }>
): Promise<void> {
  const fields: string[] = [];
  const values: any[] = [];
  if ('weight' in patch) {
    fields.push('weight = ?');
    values.push(patch.weight);
  }
  if ('value' in patch) {
    fields.push('value = ?');
    values.push(patch.value);
  }
  if ('rpe' in patch) {
    fields.push('rpe = ?');
    values.push(patch.rpe);
  }
  if ('completed' in patch) {
    fields.push('completed = ?');
    values.push(patch.completed ? 1 : 0);
    // Keeps the first tick time if an already completed set is just being edited.
    fields.push(patch.completed ? "completed_at = COALESCE(completed_at, datetime('now'))" : 'completed_at = NULL');
  }
  if ('restSeconds' in patch) {
    fields.push('rest_seconds = ?');
    values.push(patch.restSeconds);
  }
  if ('note' in patch) {
    fields.push('note = ?');
    values.push(patch.note);
  }
  if (fields.length === 0) return;
  values.push(setId);
  await db.runAsync(`UPDATE sets SET ${fields.join(', ')} WHERE id = ?`, ...values);
  if (patch.completed) {
    await db.runAsync(
      `UPDATE workouts SET started_at = datetime('now')
       WHERE started_at IS NULL AND id = (
         SELECT el.workout_id FROM sets s JOIN exercise_logs el ON el.id = s.exercise_log_id WHERE s.id = ?)`,
      setId
    );
  }
}

export async function addWarmupSet(db: SQLiteDatabase, exerciseLogId: number): Promise<number> {
  const row = await db.getFirstAsync<any>(
    'SELECT COALESCE(MAX(set_number), 0) as maxN FROM sets WHERE exercise_log_id = ? AND is_warmup = 1',
    exerciseLogId
  );
  const nextN = (row?.maxN ?? 0) + 1;
  const result = await db.runAsync(
    'INSERT INTO sets (exercise_log_id, set_number, is_warmup, completed) VALUES (?, ?, 1, 0)',
    exerciseLogId,
    nextN
  );
  return result.lastInsertRowId;
}

/** One more working set beyond the plan ("una más"), prefilled like the last one done. */
export async function addExtraWorkingSet(db: SQLiteDatabase, exerciseLogId: number): Promise<number> {
  const last = await db.getFirstAsync<{ set_number: number; weight: number | null; value: number | null }>(
    `SELECT set_number, weight, value FROM sets
     WHERE exercise_log_id = ? AND is_warmup = 0 AND is_drop = 0
     ORDER BY set_number DESC LIMIT 1`,
    exerciseLogId
  );
  const result = await db.runAsync(
    'INSERT INTO sets (exercise_log_id, set_number, is_warmup, weight, value, completed) VALUES (?, ?, 0, ?, ?, 0)',
    exerciseLogId,
    (last?.set_number ?? 0) + 1,
    last?.weight ?? null,
    last?.value ?? null
  );
  return result.lastInsertRowId;
}

export async function deleteSet(db: SQLiteDatabase, setId: number): Promise<void> {
  await db.runAsync('DELETE FROM sets WHERE id = ?', setId);
}

/**
 * Logs a drop set — an immediate, no-rest continuation at a lower weight right after the parent
 * set. Shares the parent's set_number (it's the same logical set, just extended) and is always
 * completed=1: by the time this is called the drop has already been performed, this is just
 * recording it. Kept as its own row (rather than folded into the parent) so existing readers of
 * `sets` that don't know about drops — PR detection, average-reps baselines, etc. — keep working
 * unchanged as long as they filter on `is_drop = 0`, same way they already filter `is_warmup`.
 */
export async function addDropSet(
  db: SQLiteDatabase,
  exerciseLogId: number,
  parentSetId: number,
  parentSetNumber: number,
  weight: number | null,
  value: number | null,
  rpe: Rpe | null
): Promise<number> {
  const result = await db.runAsync(
    `INSERT INTO sets (exercise_log_id, set_number, is_warmup, is_drop, parent_set_id, weight, value, rpe, completed, completed_at)
     VALUES (?, ?, 0, 1, ?, ?, ?, ?, 1, datetime('now'))`,
    exerciseLogId,
    parentSetNumber,
    parentSetId,
    weight,
    value,
    rpe
  );
  return result.lastInsertRowId;
}

export interface FlatSetRow {
  date: string;
  exerciseName: string;
  setNumber: number;
  isWarmup: boolean;
  isDrop: boolean;
  weight: number | null;
  value: number | null;
  rpe: Rpe | null;
  completed: boolean;
  restSeconds: number | null;
  note: string | null;
}

/** Every logged set across all history, oldest first — the raw material for a CSV export. */
export async function getAllSetsFlat(db: SQLiteDatabase): Promise<FlatSetRow[]> {
  const rows = await db.getAllAsync<any>(
    `SELECT w.date as date, e.name as exercise_name, s.set_number, s.is_warmup, s.is_drop,
            s.weight, s.value, s.rpe, s.completed, s.rest_seconds, s.note
     FROM sets s
     JOIN exercise_logs el ON el.id = s.exercise_log_id
     JOIN workouts w ON w.id = el.workout_id
     JOIN exercises e ON e.id = el.exercise_id
     ORDER BY w.date ASC, el.order_index ASC, s.set_number ASC, s.is_drop ASC, s.id ASC`
  );
  return rows.map((row) => ({
    date: row.date,
    exerciseName: row.exercise_name,
    setNumber: row.set_number,
    isWarmup: !!row.is_warmup,
    isDrop: !!row.is_drop,
    weight: row.weight,
    value: row.value,
    rpe: row.rpe,
    completed: !!row.completed,
    restSeconds: row.rest_seconds,
    note: row.note,
  }));
}

export interface ExerciseHistorySession {
  date: string;
  status: WorkoutStatus;
  sets: SetLog[];
}

export async function getExerciseHistory(
  db: SQLiteDatabase,
  exerciseId: number,
  limit = 30
): Promise<ExerciseHistorySession[]> {
  const logs = await db.getAllAsync<any>(
    `SELECT el.id as exercise_log_id, w.date as date, w.status as status
     FROM exercise_logs el
     JOIN workouts w ON w.id = el.workout_id
     WHERE el.exercise_id = ?
     ORDER BY w.date DESC
     LIMIT ?`,
    exerciseId,
    limit
  );

  const sessions: ExerciseHistorySession[] = [];
  for (const log of logs) {
    const sets = await getSetsForExerciseLog(db, log.exercise_log_id);
    const workingSets = sets.filter((s) => !s.isWarmup && s.completed);
    if (workingSets.length === 0) continue;
    sessions.push({ date: log.date, status: log.status, sets: workingSets });
  }
  return sessions;
}

/**
 * Average reps historically logged at roughly this weight (±toleranceKg), across every past
 * session — the closest thing to a personal baseline for "what do I usually get here". Grows
 * more accurate the more sessions get logged, without needing any separate model or training
 * step: the sets table already is the history.
 */
export async function getAverageRepsAtWeight(
  db: SQLiteDatabase,
  exerciseId: number,
  weight: number,
  toleranceKg = 2.5
): Promise<number | null> {
  const row = await db.getFirstAsync<{ avgValue: number | null; n: number }>(
    `SELECT AVG(s.value) as avgValue, COUNT(*) as n
     FROM sets s
     JOIN exercise_logs el ON el.id = s.exercise_log_id
     WHERE el.exercise_id = ? AND s.is_warmup = 0 AND s.completed = 1
       AND s.value IS NOT NULL AND s.weight IS NOT NULL
       AND s.weight BETWEEN ? AND ?`,
    exerciseId,
    weight - toleranceKg,
    weight + toleranceKg
  );
  if (!row || !row.n || row.avgValue == null) return null;
  return row.avgValue;
}

export async function getBestWeightForExercise(
  db: SQLiteDatabase,
  exerciseId: number
): Promise<number | null> {
  const row = await db.getFirstAsync<any>(
    `SELECT MAX(s.weight) as maxWeight
     FROM sets s
     JOIN exercise_logs el ON el.id = s.exercise_log_id
     WHERE el.exercise_id = ? AND s.is_warmup = 0 AND s.completed = 1`,
    exerciseId
  );
  return row?.maxWeight ?? null;
}

export async function getBestValueForExercise(
  db: SQLiteDatabase,
  exerciseId: number
): Promise<number | null> {
  const row = await db.getFirstAsync<any>(
    `SELECT MAX(s.value) as maxValue
     FROM sets s
     JOIN exercise_logs el ON el.id = s.exercise_log_id
     WHERE el.exercise_id = ? AND s.is_warmup = 0 AND s.completed = 1`,
    exerciseId
  );
  return row?.maxValue ?? null;
}

export interface WorkoutSummaryExercise {
  exerciseId: number;
  exerciseName: string;
  metric: string;
  completedSets: SetLog[];
}

export async function getWorkoutSummaryExercises(
  db: SQLiteDatabase,
  workoutId: number
): Promise<WorkoutSummaryExercise[]> {
  const logs = await db.getAllAsync<any>(
    `SELECT el.id as exercise_log_id, el.exercise_id, e.name as ex_name, e.metric as ex_metric
     FROM exercise_logs el
     JOIN exercises e ON e.id = el.exercise_id
     WHERE el.workout_id = ?
     ORDER BY el.order_index ASC`,
    workoutId
  );

  const result: WorkoutSummaryExercise[] = [];
  for (const log of logs) {
    const sets = await getSetsForExerciseLog(db, log.exercise_log_id);
    const completed = sets.filter((s) => !s.isWarmup && s.completed);
    if (completed.length === 0) continue;
    result.push({
      exerciseId: log.exercise_id,
      exerciseName: log.ex_name,
      metric: log.ex_metric,
      completedSets: completed,
    });
  }
  return result;
}

// ---------- cardio ----------

export async function getCardioSession(db: SQLiteDatabase, workoutId: number): Promise<CardioSession | null> {
  const row = await db.getFirstAsync<any>('SELECT * FROM cardio_sessions WHERE workout_id = ?', workoutId);
  return row ? mapCardio(row) : null;
}

export async function getOrCreateCardioSession(
  db: SQLiteDatabase,
  workoutId: number,
  type: CardioType | 'caminata'
): Promise<CardioSession> {
  const existing = await getCardioSession(db, workoutId);
  if (existing) return existing;
  const result = await db.runAsync(
    'INSERT INTO cardio_sessions (workout_id, type, completed) VALUES (?, ?, 0)',
    workoutId,
    type
  );
  const row = await db.getFirstAsync<any>('SELECT * FROM cardio_sessions WHERE id = ?', result.lastInsertRowId);
  return mapCardio(row);
}

export async function updateCardioSession(
  db: SQLiteDatabase,
  id: number,
  patch: Partial<{ durationMinutes: number | null; intervalsCompleted: number | null; completed: boolean; notes: string | null }>
): Promise<void> {
  const fields: string[] = [];
  const values: any[] = [];
  if ('durationMinutes' in patch) {
    fields.push('duration_minutes = ?');
    values.push(patch.durationMinutes);
  }
  if ('intervalsCompleted' in patch) {
    fields.push('intervals_completed = ?');
    values.push(patch.intervalsCompleted);
  }
  if ('completed' in patch) {
    fields.push('completed = ?');
    values.push(patch.completed ? 1 : 0);
  }
  if ('notes' in patch) {
    fields.push('notes = ?');
    values.push(patch.notes);
  }
  if (fields.length === 0) return;
  values.push(id);
  await db.runAsync(`UPDATE cardio_sessions SET ${fields.join(', ')} WHERE id = ?`, ...values);
  if (patch.completed) {
    await db.runAsync(
      "UPDATE workouts SET started_at = datetime('now') WHERE started_at IS NULL AND id = (SELECT workout_id FROM cardio_sessions WHERE id = ?)",
      id
    );
  }
}

// ---------- body weight & measurements ----------

export async function listBodyWeights(db: SQLiteDatabase, limit = 200): Promise<BodyWeightEntry[]> {
  const rows = await db.getAllAsync<any>('SELECT * FROM body_weight ORDER BY date DESC LIMIT ?', limit);
  return rows.map(mapBodyWeight);
}

export async function upsertBodyWeight(db: SQLiteDatabase, date: string, weight: number): Promise<void> {
  await db.runAsync(
    `INSERT INTO body_weight (date, weight) VALUES (?, ?)
     ON CONFLICT(date) DO UPDATE SET weight = excluded.weight`,
    date,
    weight
  );
}

export async function deleteBodyWeight(db: SQLiteDatabase, id: number): Promise<void> {
  await db.runAsync('DELETE FROM body_weight WHERE id = ?', id);
}

export async function listBodyMeasurements(db: SQLiteDatabase, limit = 100): Promise<BodyMeasurementEntry[]> {
  const rows = await db.getAllAsync<any>('SELECT * FROM body_measurements ORDER BY date DESC LIMIT ?', limit);
  return rows.map(mapBodyMeasurement);
}

export async function addBodyMeasurement(
  db: SQLiteDatabase,
  entry: Omit<BodyMeasurementEntry, 'id'>
): Promise<void> {
  await db.runAsync(
    'INSERT INTO body_measurements (date, waist, chest, arm, thigh, hip, neck) VALUES (?, ?, ?, ?, ?, ?, ?)',
    entry.date,
    entry.waist,
    entry.chest,
    entry.arm,
    entry.thigh,
    entry.hip,
    entry.neck
  );
}

// ---------- progress photos ----------

function mapProgressPhoto(row: any): ProgressPhoto {
  return { id: row.id, date: row.date, fileName: row.file_name, pose: row.pose, note: row.note };
}

export async function listProgressPhotos(db: SQLiteDatabase): Promise<ProgressPhoto[]> {
  const rows = await db.getAllAsync<any>('SELECT * FROM progress_photos ORDER BY date DESC, id DESC');
  return rows.map(mapProgressPhoto);
}

export async function addProgressPhoto(
  db: SQLiteDatabase,
  photo: { date: string; fileName: string; pose: PhotoPose | null; note?: string | null }
): Promise<void> {
  await db.runAsync(
    'INSERT INTO progress_photos (date, file_name, pose, note) VALUES (?, ?, ?, ?)',
    photo.date,
    photo.fileName,
    photo.pose,
    photo.note ?? null
  );
}

export async function deleteProgressPhoto(db: SQLiteDatabase, id: number): Promise<void> {
  await db.runAsync('DELETE FROM progress_photos WHERE id = ?', id);
}

export async function deleteBodyMeasurement(db: SQLiteDatabase, id: number): Promise<void> {
  await db.runAsync('DELETE FROM body_measurements WHERE id = ?', id);
}

/** Where a set belongs: its workout's date and the exercise (for jumping back to it). */
export async function getSetContext(
  db: SQLiteDatabase,
  setId: number
): Promise<{ date: string; exerciseId: number } | null> {
  const row = await db.getFirstAsync<{ date: string; exercise_id: number }>(
    `SELECT w.date as date, el.exercise_id as exercise_id
     FROM sets s JOIN exercise_logs el ON el.id = s.exercise_log_id JOIN workouts w ON w.id = el.workout_id
     WHERE s.id = ?`,
    setId
  );
  return row ? { date: row.date, exerciseId: row.exercise_id } : null;
}

/** Completed working sets of one exercise in one workout (0 if it was never opened). */
export async function getCompletedSetCount(db: SQLiteDatabase, workoutId: number, exerciseId: number): Promise<number> {
  const row = await db.getFirstAsync<{ n: number }>(
    `SELECT COUNT(*) as n FROM sets s JOIN exercise_logs el ON el.id = s.exercise_log_id
     WHERE el.workout_id = ? AND el.exercise_id = ? AND s.completed = 1 AND s.is_warmup = 0 AND s.is_drop = 0`,
    workoutId,
    exerciseId
  );
  return row?.n ?? 0;
}

/** exerciseId -> number of completed (non-warmup) sets logged for this workout. */
export async function getWorkoutExerciseCompletion(
  db: SQLiteDatabase,
  workoutId: number
): Promise<Map<number, number>> {
  const rows = await db.getAllAsync<any>(
    `SELECT el.exercise_id as exercise_id, SUM(s.completed) as completedSets
     FROM exercise_logs el
     JOIN sets s ON s.exercise_log_id = el.id AND s.is_warmup = 0 AND s.is_drop = 0
     WHERE el.workout_id = ?
     GROUP BY el.exercise_id`,
    workoutId
  );
  const map = new Map<number, number>();
  for (const row of rows) map.set(row.exercise_id, row.completedSets ?? 0);
  return map;
}

// ---------- key exercises for the progress dashboard ----------

/**
 * The exercises worth charting on Progreso: the ones in the current routine, main lifts (★)
 * first, then in plan order. Falls back to HEADLINE_EXERCISE_KEYS-style picks via the caller.
 */
export async function getRoutineExercisesForProgress(db: SQLiteDatabase): Promise<Exercise[]> {
  const rows = await db.getAllAsync<any>(
    `SELECT e.*, MAX(re.is_big_lift) as big, MIN(rd.weekday * 100 + re.order_index) as pos
     FROM routine_exercises re
     JOIN exercises e ON e.id = re.exercise_id
     JOIN routine_days rd ON rd.id = re.routine_day_id
     WHERE e.metric = 'reps' AND rd.weekday >= 0
     GROUP BY e.id
     ORDER BY big DESC, pos ASC`
  );
  return rows.map(mapExercise);
}

export const HEADLINE_EXERCISE_KEYS = [
  'press_pecho',
  'jalon_pecho',
  'remo',
  'prensa',
  'trap_bar_deadlift',
  'press_hombro',
  'curl_biceps',
];

export interface RecentPR {
  exerciseId: number;
  exerciseKey: string;
  exerciseName: string;
  date: string;
  weight: number;
  value: number | null;
}

/**
 * Sets since `sinceDate` whose weight beats every earlier set ever logged for that exercise —
 * "first time at this weight" moments, which is what actually matters to notice, not every set
 * tied with a past best. The window function computes each set's prior max in one pass instead
 * of a per-exercise all-time-max query repeated per candidate.
 */
export async function getRecentPRs(db: SQLiteDatabase, sinceDate: string, limit = 20): Promise<RecentPR[]> {
  const rows = await db.getAllAsync<{
    exercise_id: number;
    exercise_key: string;
    exercise_name: string;
    date: string;
    weight: number;
    value: number | null;
  }>(
    `WITH ranked AS (
       SELECT
         el.exercise_id,
         e.key as exercise_key,
         e.name as exercise_name,
         w.date as date,
         s.weight as weight,
         s.value as value,
         MAX(s.weight) OVER (
           PARTITION BY el.exercise_id
           ORDER BY w.date
           ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING
         ) as prior_max
       FROM sets s
       JOIN exercise_logs el ON el.id = s.exercise_log_id
       JOIN workouts w ON w.id = el.workout_id
       JOIN exercises e ON e.id = el.exercise_id
       WHERE s.is_warmup = 0 AND s.is_drop = 0 AND s.completed = 1 AND s.weight IS NOT NULL
     )
     SELECT exercise_id, exercise_key, exercise_name, date, weight, value FROM ranked
     WHERE date >= ? AND (prior_max IS NULL OR weight > prior_max)
     ORDER BY date DESC
     LIMIT ?`,
    sinceDate,
    limit
  );
  return rows.map((r) => ({
    exerciseId: r.exercise_id,
    exerciseKey: r.exercise_key,
    exerciseName: r.exercise_name,
    date: r.date,
    weight: r.weight,
    value: r.value,
  }));
}

// ---------- app settings (small local preferences — accent color, text size, etc.) ----------

export async function getSetting(db: SQLiteDatabase, key: string): Promise<string | null> {
  const row = await db.getFirstAsync<{ value: string }>(
    'SELECT value FROM app_settings WHERE key = ?',
    key
  );
  return row?.value ?? null;
}

export async function setSetting(db: SQLiteDatabase, key: string, value: string): Promise<void> {
  await db.runAsync(
    'INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    key,
    value
  );
}

export async function getAllSettings(db: SQLiteDatabase): Promise<Record<string, string>> {
  const rows = await db.getAllAsync<{ key: string; value: string }>('SELECT key, value FROM app_settings');
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}

// ---------- water & sleep ----------

export async function getWaterForDate(db: SQLiteDatabase, date: string): Promise<number> {
  const row = await db.getFirstAsync<{ ml: number }>('SELECT ml FROM water_logs WHERE date = ?', date);
  return row?.ml ?? 0;
}

export async function addWater(db: SQLiteDatabase, date: string, deltaMl: number): Promise<number> {
  const current = await getWaterForDate(db, date);
  const next = Math.max(0, current + deltaMl);
  await db.runAsync(
    'INSERT INTO water_logs (date, ml) VALUES (?, ?) ON CONFLICT(date) DO UPDATE SET ml = excluded.ml',
    date,
    next
  );
  return next;
}

export async function upsertSleepHours(db: SQLiteDatabase, date: string, hours: number): Promise<void> {
  await db.runAsync(
    'INSERT INTO sleep_logs (date, hours) VALUES (?, ?) ON CONFLICT(date) DO UPDATE SET hours = excluded.hours',
    date,
    hours
  );
}

export interface SleepEntry {
  date: string;
  hours: number;
}

export async function listSleepLogs(db: SQLiteDatabase, limit = 14): Promise<SleepEntry[]> {
  return db.getAllAsync<SleepEntry>('SELECT date, hours FROM sleep_logs ORDER BY date DESC LIMIT ?', limit);
}

/** Same "first time at this weight" logic as getRecentPRs, but counting across all history
 * instead of a recent window and a page size — used for the all-time achievement badge. */
export async function getTotalPRCount(db: SQLiteDatabase): Promise<number> {
  const row = await db.getFirstAsync<{ n: number }>(
    `WITH ranked AS (
       SELECT
         s.weight as weight,
         MAX(s.weight) OVER (
           PARTITION BY el.exercise_id
           ORDER BY w.date
           ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING
         ) as prior_max
       FROM sets s
       JOIN exercise_logs el ON el.id = s.exercise_log_id
       JOIN workouts w ON w.id = el.workout_id
       WHERE s.is_warmup = 0 AND s.is_drop = 0 AND s.completed = 1 AND s.weight IS NOT NULL
     )
     SELECT COUNT(*) as n FROM ranked WHERE prior_max IS NULL OR weight > prior_max`
  );
  return row?.n ?? 0;
}

// ---------- volume ----------

export interface MuscleGroupVolume {
  muscleGroup: string;
  completedSets: number;
}

/** Working (non-warmup) completed sets since `sinceDate`, grouped by muscle group — a rough
 * "how much did each muscle actually get worked" view, not weighted by load or reps. */
export async function getWeeklyVolumeByMuscleGroup(
  db: SQLiteDatabase,
  sinceDate: string
): Promise<MuscleGroupVolume[]> {
  const rows = await db.getAllAsync<{ muscle_group: string; completed_sets: number }>(
    `SELECT e.muscle_group as muscle_group, COUNT(*) as completed_sets
     FROM sets s
     JOIN exercise_logs el ON el.id = s.exercise_log_id
     JOIN workouts w ON w.id = el.workout_id
     JOIN exercises e ON e.id = el.exercise_id
     WHERE s.is_warmup = 0 AND s.completed = 1 AND w.date >= ?
     GROUP BY e.muscle_group
     ORDER BY completed_sets DESC`,
    sinceDate
  );
  return rows.map((r) => ({ muscleGroup: r.muscle_group, completedSets: r.completed_sets }));
}

// ---------- activity & recovery (Progreso) ----------

/** Completed working sets per day since a date — for the year activity grid. */
/** Kilos movidos (peso × repeticiones de las series hechas) entre `fromDate` y `toDate` (ambos incluidos). */
export async function getTonnageBetween(db: SQLiteDatabase, fromDate: string, toDate: string): Promise<number> {
  const row = await db.getFirstAsync<{ kg: number | null }>(
    `SELECT SUM(s.weight * s.value) as kg
     FROM sets s
     JOIN exercise_logs el ON el.id = s.exercise_log_id
     JOIN workouts w ON w.id = el.workout_id
     JOIN exercises e ON e.id = el.exercise_id
     WHERE s.is_warmup = 0 AND s.completed = 1 AND e.metric = 'reps'
       AND s.weight > 0 AND s.value > 0 AND w.date >= ? AND w.date <= ?`,
    fromDate,
    toDate
  );
  return Math.round(row?.kg ?? 0);
}

export async function getDailyCompletedSets(
  db: SQLiteDatabase,
  sinceDate: string
): Promise<Map<string, number>> {
  const rows = await db.getAllAsync<{ date: string; n: number }>(
    `SELECT w.date as date, COUNT(*) as n
     FROM sets s
     JOIN exercise_logs el ON el.id = s.exercise_log_id
     JOIN workouts w ON w.id = el.workout_id
     WHERE s.is_warmup = 0 AND s.is_drop = 0 AND s.completed = 1 AND w.date >= ?
     GROUP BY w.date`,
    sinceDate
  );
  return new Map(rows.map((r) => [r.date, r.n]));
}

export interface MuscleLastTrained {
  muscleGroup: string;
  /** Last day with completed working sets for this group. */
  lastDate: string;
  /** Working sets done that day for this group. */
  sets: number;
}

/** For every muscle group ever trained: the last day it got working sets, and how many. */
export async function getLastTrainedByMuscle(db: SQLiteDatabase): Promise<MuscleLastTrained[]> {
  const rows = await db.getAllAsync<{ muscle_group: string; date: string; n: number }>(
    `WITH per_day AS (
       SELECT e.muscle_group as muscle_group, w.date as date, COUNT(*) as n
       FROM sets s
       JOIN exercise_logs el ON el.id = s.exercise_log_id
       JOIN workouts w ON w.id = el.workout_id
       JOIN exercises e ON e.id = el.exercise_id
       WHERE s.is_warmup = 0 AND s.is_drop = 0 AND s.completed = 1
       GROUP BY e.muscle_group, w.date
     )
     SELECT p.muscle_group, p.date, p.n FROM per_day p
     WHERE p.date = (SELECT MAX(date) FROM per_day q WHERE q.muscle_group = p.muscle_group)`
  );
  return rows.map((r) => ({ muscleGroup: r.muscle_group, lastDate: r.date, sets: r.n }));
}
