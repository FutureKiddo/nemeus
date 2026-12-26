import type { SQLiteDatabase } from 'expo-sqlite';

import { addDays, todayISO, weekdayOf } from '@/utils/dates';

// Demo history for testing: ~8 weeks of workouts, body weight, measurements, sleep and water.
// Used automatically by the browser preview (demo.web.ts) and, in development builds only, by the
// "Cargar datos de ejemplo" button in Ajustes. Release builds never call it.

const BASE_WEIGHT: Record<string, number> = {
  press_pecho: 60, press_inclinado: 22, pec_deck: 45, press_pecho_maquina: 50, press_hombro: 18,
  elevaciones_laterales: 8, pajaros_face_pull: 20, triceps_polea: 25, extension_triceps: 16,
  jalon_pecho: 55, remo: 50, remo_unilateral: 24, pullover_polea: 25, curl_biceps: 12,
  curl_inclinado: 10, curl_martillo: 14, farmers_walk: 24, hack_squat: 80, prensa: 140,
  peso_muerto_rumano: 70, curl_femoral: 40, hip_thrust: 80, gemelos: 60, crunch_polea: 35,
  elevaciones_piernas: 0, trap_bar_deadlift: 100, sentadilla_bulgara: 14, extension_cuadriceps: 45,
  farmers_walk_pesado: 32, suitcase_carry: 24,
};
const RPES = ['medio', 'medio', 'dificil', 'facil', 'dificil', 'casi_fallo'];

export async function sembrarDatosDemo(db: SQLiteDatabase, opts: { reset?: boolean } = {}): Promise<void> {
  if (opts.reset) {
    for (const table of ['sets', 'exercise_logs', 'cardio_sessions', 'workouts', 'body_weight', 'body_measurements', 'water_logs', 'sleep_logs', 'progress_photos']) {
      await db.runAsync(`DELETE FROM ${table}`);
    }
  } else {
    const already = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) as n FROM workouts');
    if ((already?.n ?? 0) > 0) return;
  }

  const today = todayISO();
  const start = addDays(today, -56);
  let seed = 7;
  const random = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };

  let session = 0;
  for (let date = start; date < today; date = addDays(date, 1)) {
    const wd = weekdayOf(date);
    if (wd === 0 || wd === 6) {
      if (random() < 0.3) {
        const w = await db.runAsync(
          `INSERT INTO workouts (date, weekday, routine_day_id, status, started_at, finished_at, duration_seconds)
           VALUES (?, ?, NULL, 'completed', ?, ?, 2400)`,
          date, wd, `${date} 10:00:00`, `${date} 10:40:00`
        );
        await db.runAsync(
          "INSERT INTO cardio_sessions (workout_id, type, duration_minutes, completed) VALUES (?, 'caminata', 40, 1)",
          w.lastInsertRowId
        );
      }
      continue;
    }
    const roll = random();
    if (roll < 0.1) {
      await db.runAsync("INSERT INTO workouts (date, weekday, status) VALUES (?, ?, 'enfermedad')", date, wd);
      continue;
    }
    if (roll < 0.18) continue; // missed

    const day = await db.getFirstAsync<{ id: number }>('SELECT id FROM routine_days WHERE weekday = ?', wd);
    if (!day) continue;
    const minutes = 55 + Math.round(random() * 30);
    const w = await db.runAsync(
      `INSERT INTO workouts (date, weekday, routine_day_id, status, started_at, finished_at, duration_seconds,
                             warmup_completed, cooldown_completed)
       VALUES (?, ?, ?, 'completed', ?, ?, ?, 1, ?)`,
      date, wd, day.id, `${date} 17:30:00`, `${date} 18:${String(minutes - 30).padStart(2, '0')}:00`,
      minutes * 60, random() < 0.6 ? 1 : 0
    );
    session += 1;
    const exercises = await db.getAllAsync<{ exercise_id: number; key: string; target_sets: number; target_min: number; target_max: number; order_index: number }>(
      `SELECT re.exercise_id, e.key, re.target_sets, re.target_min, re.target_max, re.order_index
       FROM routine_exercises re JOIN exercises e ON e.id = re.exercise_id
       WHERE re.routine_day_id = ? ORDER BY re.order_index`,
      day.id
    );
    for (const ex of exercises) {
      const log = await db.runAsync(
        'INSERT INTO exercise_logs (workout_id, exercise_id, order_index) VALUES (?, ?, ?)',
        w.lastInsertRowId, ex.exercise_id, ex.order_index
      );
      const base = BASE_WEIGHT[ex.key] ?? 20;
      const weight = base === 0 ? null : Math.round((base * (1 + session * 0.006)) * 2) / 2;
      for (let n = 1; n <= ex.target_sets; n++) {
        const reps = ex.target_min + Math.floor(random() * (ex.target_max - ex.target_min + 1));
        await db.runAsync(
          `INSERT INTO sets (exercise_log_id, set_number, weight, value, rpe, completed, rest_seconds, created_at)
           VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
          log.lastInsertRowId, n, weight, reps, RPES[Math.floor(random() * RPES.length)],
          90 + Math.round(random() * 60), `${date} 17:40:00`
        );
      }
    }
    if (random() < 0.5) {
      await db.runAsync(
        "INSERT INTO cardio_sessions (workout_id, type, duration_minutes, completed) VALUES (?, 'suave', 15, 1)",
        w.lastInsertRowId
      );
    }
  }

  for (let i = 8; i >= 1; i--) {
    const date = addDays(today, -i * 7);
    await db.runAsync('INSERT INTO body_weight (date, weight) VALUES (?, ?)', date, Math.round((78.4 - (8 - i) * 0.25 + random() * 0.4) * 10) / 10);
    if (i % 2 === 0) {
      await db.runAsync(
        'INSERT INTO body_measurements (date, waist, chest, arm, thigh, hip, neck) VALUES (?, ?, ?, ?, ?, ?, ?)',
        date, 84 - (8 - i) * 0.3, 102 + (8 - i) * 0.2, 35.5 + (8 - i) * 0.1, 57, 96, 38
      );
    }
  }
  for (let i = 14; i >= 1; i--) {
    const date = addDays(today, -i);
    await db.runAsync('INSERT INTO sleep_logs (date, hours) VALUES (?, ?)', date, 6 + Math.round(random() * 4 * 2) / 2);
    await db.runAsync('INSERT INTO water_logs (date, ml) VALUES (?, ?)', date, 1500 + Math.round(random() * 6) * 250);
  }
  await db.runAsync(
    "INSERT INTO app_settings (key, value) VALUES ('lastConsejosView', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    addDays(today, -3)
  );
}
