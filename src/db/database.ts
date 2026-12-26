import type { SQLiteDatabase } from 'expo-sqlite';

import { seedExtraExercises, seedRoutine } from '@/db/seed';
import { NOMBRE_BASE } from '@/utils/appInfo';

/** nemeus.db en la app nueva; gymtracker.db en el puente del paquete viejo (src/utils/appInfo.ts). */
export const DATABASE_NAME = NOMBRE_BASE;
export const DATABASE_VERSION = 19;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS exercises (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  key TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  muscle_group TEXT NOT NULL,
  metric TEXT NOT NULL DEFAULT 'reps',
  substitute_note TEXT
);

CREATE TABLE IF NOT EXISTS routine_days (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  weekday INTEGER UNIQUE NOT NULL,
  title TEXT NOT NULL,
  cardio_type TEXT
);

CREATE TABLE IF NOT EXISTS routine_exercises (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  routine_day_id INTEGER NOT NULL REFERENCES routine_days(id),
  exercise_id INTEGER NOT NULL REFERENCES exercises(id),
  order_index INTEGER NOT NULL,
  target_sets INTEGER NOT NULL,
  target_min INTEGER NOT NULL,
  target_max INTEGER NOT NULL,
  is_big_lift INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS workouts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT UNIQUE NOT NULL,
  weekday INTEGER NOT NULL,
  routine_day_id INTEGER REFERENCES routine_days(id),
  status TEXT NOT NULL DEFAULT 'in_progress',
  started_at TEXT,
  finished_at TEXT,
  duration_seconds INTEGER,
  notes TEXT
);

CREATE TABLE IF NOT EXISTS exercise_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  workout_id INTEGER NOT NULL REFERENCES workouts(id) ON DELETE CASCADE,
  exercise_id INTEGER NOT NULL REFERENCES exercises(id),
  order_index INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  exercise_log_id INTEGER NOT NULL REFERENCES exercise_logs(id) ON DELETE CASCADE,
  set_number INTEGER NOT NULL,
  is_warmup INTEGER NOT NULL DEFAULT 0,
  weight REAL,
  value REAL,
  rpe TEXT,
  completed INTEGER NOT NULL DEFAULT 0,
  rest_seconds INTEGER,
  note TEXT,
  is_drop INTEGER NOT NULL DEFAULT 0,
  parent_set_id INTEGER REFERENCES sets(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS cardio_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  workout_id INTEGER NOT NULL REFERENCES workouts(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  duration_minutes REAL,
  intervals_completed INTEGER,
  completed INTEGER NOT NULL DEFAULT 0,
  notes TEXT
);

CREATE TABLE IF NOT EXISTS body_weight (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT UNIQUE NOT NULL,
  weight REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS body_measurements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  waist REAL,
  chest REAL,
  arm REAL,
  thigh REAL,
  hip REAL
);

CREATE INDEX IF NOT EXISTS idx_sets_exercise_log ON sets(exercise_log_id);
CREATE INDEX IF NOT EXISTS idx_exercise_logs_workout ON exercise_logs(workout_id);
CREATE INDEX IF NOT EXISTS idx_exercise_logs_exercise ON exercise_logs(exercise_id);
CREATE INDEX IF NOT EXISTS idx_workouts_date ON workouts(date);
`;

export async function migrateDbIfNeeded(db: SQLiteDatabase) {
  const result = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const currentVersion = result?.user_version ?? 0;

  if (currentVersion >= DATABASE_VERSION) return;

  await db.execAsync('PRAGMA journal_mode = WAL');

  if (currentVersion < 1) {
    await db.execAsync(SCHEMA);
    await seedRoutine(db);
  }

  if (currentVersion < 2) {
    await db.execAsync(
      'ALTER TABLE workouts ADD COLUMN warmup_completed INTEGER NOT NULL DEFAULT 0'
    );
  }

  if (currentVersion < 3) {
    await db.execAsync('ALTER TABLE exercise_logs ADD COLUMN notes TEXT');
  }

  if (currentVersion < 4) {
    await db.execAsync(
      'CREATE TABLE IF NOT EXISTS app_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)'
    );
  }

  if (currentVersion < 5) {
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS water_logs (date TEXT PRIMARY KEY, ml INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS sleep_logs (date TEXT PRIMARY KEY, hours REAL NOT NULL);
    `);
  }

  if (currentVersion < 6) {
    await db.execAsync('ALTER TABLE body_measurements ADD COLUMN neck REAL');
  }

  if (currentVersion < 11) {
    // A prior migration from earlier in this app's development briefly occupied versions 7-10
    // on some devices (stamped via a stale Metro transform cache that desynced the version
    // constant from this block's condition) before being reverted, so this reuses version 11
    // and checks for the column directly rather than trusting currentVersion alone.
    const setsColumns = await db.getAllAsync<{ name: string }>('PRAGMA table_info(sets)');
    if (!setsColumns.some((c) => c.name === 'note')) {
      await db.execAsync('ALTER TABLE sets ADD COLUMN note TEXT');
    }
  }

  if (currentVersion < 13) {
    // Reuses a fresh version number (rather than 12, which this block originally shipped as)
    // because 12 got stamped on a dev device by a run that silently didn't apply it (a stale
    // Metro bundle serving inconsistent logic). Checks for the columns directly rather than
    // trusting currentVersion alone, same reasoning as the block above.
    const setsColumns = await db.getAllAsync<{ name: string }>('PRAGMA table_info(sets)');
    if (!setsColumns.some((c) => c.name === 'is_drop')) {
      await db.execAsync('ALTER TABLE sets ADD COLUMN is_drop INTEGER NOT NULL DEFAULT 0');
    }
    if (!setsColumns.some((c) => c.name === 'parent_set_id')) {
      await db.execAsync('ALTER TABLE sets ADD COLUMN parent_set_id INTEGER REFERENCES sets(id)');
    }
  }

  if (currentVersion < 15) {
    // Reuses a fresh version number (rather than 14) because a dev-device relaunch right after
    // a long reconnect (stale Metro bundle mid-handshake) stamped user_version=14 without this
    // block ever running — the early-return guard above then skipped it on every later launch
    // regardless of Metro restarts, since the guard checks the version, not the actual schema.
    const workoutColumns = await db.getAllAsync<{ name: string }>('PRAGMA table_info(workouts)');
    if (!workoutColumns.some((c) => c.name === 'cooldown_completed')) {
      await db.execAsync('ALTER TABLE workouts ADD COLUMN cooldown_completed INTEGER NOT NULL DEFAULT 0');
    }
  }

  if (currentVersion < 16) {
    // Checked against the real schema, not just currentVersion — see the notes above.
    const setsColumns = await db.getAllAsync<{ name: string }>('PRAGMA table_info(sets)');
    if (!setsColumns.some((c) => c.name === 'completed_at')) {
      // When each set was actually ticked off — the workout's real start/end (and so its
      // duration) come from these, not from when the screen happened to be opened.
      await db.execAsync('ALTER TABLE sets ADD COLUMN completed_at TEXT');
    }
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS progress_photos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        date TEXT NOT NULL,
        file_name TEXT NOT NULL,
        pose TEXT,
        note TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX IF NOT EXISTS idx_progress_photos_date ON progress_photos(date);
    `);
    await seedExtraExercises(db);
  }

  if (currentVersion < 17) {
    // Rest after each set of this exercise, in seconds. NULL = the general one from Ajustes.
    const reColumns = await db.getAllAsync<{ name: string }>('PRAGMA table_info(routine_exercises)');
    if (!reColumns.some((c) => c.name === 'rest_seconds')) {
      await db.execAsync('ALTER TABLE routine_exercises ADD COLUMN rest_seconds INTEGER');
    }
  }

  if (currentVersion < 18) {
    // The leg raise is done on the captain's chair (forearms on the pads), not hanging from a bar.
    // Only renamed if it still has the original name (a name you changed yourself is kept).
    await db.runAsync(
      "UPDATE exercises SET name = 'Elevaciones de piernas (silla romana)' WHERE key = 'elevaciones_piernas' AND name = 'Elevaciones de piernas'"
    );
  }

  if (currentVersion < 19) {
    // New catalog exercises (INSERT OR IGNORE: the ones already there stay as they are).
    await seedExtraExercises(db);
  }

  await db.execAsync(`PRAGMA user_version = ${DATABASE_VERSION}`);
}

/** Every table a backup restore copies, parents before children. */
export const DATA_TABLES = [
  'exercises',
  'routine_days',
  'routine_exercises',
  'workouts',
  'exercise_logs',
  'sets',
  'cardio_sessions',
  'body_weight',
  'body_measurements',
  'app_settings',
  'water_logs',
  'sleep_logs',
  'progress_photos',
] as const;
