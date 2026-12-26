import * as Notifications from 'expo-notifications';
import * as SQLite from 'expo-sqlite';

import { DATABASE_NAME, migrateDbIfNeeded } from '@/db/database';
import { setupRestChannel } from '@/state/restNotification';
import {
  ensureWorkingSets,
  getLastValuesForExercise,
  getOrCreateExerciseLog,
  getRoutineForDate,
  getSetsForExerciseLog,
  getWorkoutByDate,
  getWorkoutExerciseCompletion,
  updateSet,
} from '@/db/queries';
import type { Weekday } from '@/db/types';
import { todayISO, weekdayOf } from '@/utils/dates';

export const WORKOUT_NOTIFICATION_ID = 'workout-progress';
export const WORKOUT_CHANNEL_ID = 'workout-progress';
export const WORKOUT_CATEGORY_ID = 'workout-progress-actions';
export const MARK_DONE_ACTION = 'mark_done';

export async function initWorkoutNotifications() {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: false,
      shouldSetBadge: false,
      shouldShowBanner: false,
      shouldShowList: true,
    }),
  });

  // setupRestChannel() goes first, on its own — it's the one thing here that must exist every
  // single set. Previously this ran last, after two unrelated setup calls; if either of those
  // threw, the whole function rejected before ever reaching it, so notifee.createChannel() for
  // the rest-timer channel never ran — silently, since the caller in _layout.tsx swallows this
  // promise's rejection. That's consistent with a real report: no "Descansando" notification,
  // no channel even listed in the OS's per-app notification settings, and no error anywhere,
  // because setupRestChannel() itself was likely never reached.
  await setupRestChannel();

  try {
    await Notifications.setNotificationChannelAsync(WORKOUT_CHANNEL_ID, {
      name: 'Progreso del entrenamiento',
      importance: Notifications.AndroidImportance.LOW,
      vibrationPattern: null,
    });

    await Notifications.setNotificationCategoryAsync(WORKOUT_CATEGORY_ID, [
      {
        identifier: MARK_DONE_ACTION,
        buttonTitle: 'Serie hecha',
        options: { opensAppToForeground: false },
      },
    ]);
  } catch (err) {
    console.warn('Failed to set up workout-progress notification (rest channel is unaffected)', err);
  }

  await Notifications.requestPermissionsAsync().catch(() => {});
}

async function openDb() {
  const db = await SQLite.openDatabaseAsync(DATABASE_NAME);
  await migrateDbIfNeeded(db);
  return db;
}

interface ProgressState {
  workoutId: number;
  dayTitle: string;
  exercise: { id: number; name: string; orderIndex: number; targetSets: number } | null;
  setNumber: number;
  allDone: boolean;
}

async function computeProgress(db: SQLite.SQLiteDatabase, date: string): Promise<ProgressState | null> {
  const routine = await getRoutineForDate(db, date);
  if (!routine) return null;

  const workout = await getWorkoutByDate(db, date);
  if (!workout || workout.status !== 'in_progress') return null;

  const completion = await getWorkoutExerciseCompletion(db, workout.id);
  for (const re of routine.exercises) {
    const done = completion.get(re.exerciseId) ?? 0;
    if (done < re.targetSets) {
      return {
        workoutId: workout.id,
        dayTitle: routine.day.title,
        exercise: {
          id: re.exerciseId,
          name: re.exercise.name,
          orderIndex: re.orderIndex,
          targetSets: re.targetSets,
        },
        setNumber: done + 1,
        allDone: false,
      };
    }
  }
  return { workoutId: workout.id, dayTitle: routine.day.title, exercise: null, setNumber: 0, allDone: true };
}

/**
 * Shows/updates/dismisses the ongoing "current exercise" notification to match DB state.
 * Pass the screen's existing `db` (from useSQLiteContext) whenever calling this from React code —
 * opening a second connection per call caused lock contention with the main app connection
 * (stuck "Cargando…" screens, silently-failed set saves). Only the headless background task,
 * which has no React context, should omit `dbOverride` and let this open its own connection.
 */
export async function syncWorkoutNotification(dateOverride?: string, dbOverride?: SQLite.SQLiteDatabase) {
  const date = dateOverride ?? todayISO();
  const db = dbOverride ?? (await openDb());
  const progress = await computeProgress(db, date);

  if (!progress || progress.allDone || !progress.exercise) {
    await Notifications.dismissNotificationAsync(WORKOUT_NOTIFICATION_ID).catch(() => {});
    return;
  }

  await Notifications.scheduleNotificationAsync({
    identifier: WORKOUT_NOTIFICATION_ID,
    content: {
      title: progress.dayTitle,
      body: `${progress.exercise.name} · serie ${progress.setNumber}/${progress.exercise.targetSets}`,
      sticky: true,
      autoDismiss: false,
      categoryIdentifier: WORKOUT_CATEGORY_ID,
      data: { date },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: 1,
      channelId: WORKOUT_CHANNEL_ID,
    },
  });
}

/** Marks the next pending set of the current exercise as done (weight/reps stay empty for later) and refreshes the notification. */
export async function markCurrentSetDone(dateOverride?: string, dbOverride?: SQLite.SQLiteDatabase) {
  const date = dateOverride ?? todayISO();
  const db = dbOverride ?? (await openDb());
  const progress = await computeProgress(db, date);
  if (!progress || progress.allDone || !progress.exercise) return;

  const logId = await getOrCreateExerciseLog(db, progress.workoutId, progress.exercise.id, progress.exercise.orderIndex);
  const lastValues = await getLastValuesForExercise(db, progress.exercise.id, date);
  await ensureWorkingSets(db, logId, progress.exercise.targetSets, lastValues);
  const sets = await getSetsForExerciseLog(db, logId);
  const next = sets
    .filter((s) => !s.isWarmup && !s.completed)
    .sort((a, b) => a.setNumber - b.setNumber)[0];
  if (next) {
    await updateSet(db, next.id, { completed: true });
  }

  await syncWorkoutNotification(date, db);
}

export async function cancelWorkoutNotification() {
  await Notifications.dismissNotificationAsync(WORKOUT_NOTIFICATION_ID).catch(() => {});
}
