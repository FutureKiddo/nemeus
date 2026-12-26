import type { SQLiteDatabase } from 'expo-sqlite';

import { isBodyweight } from '@/constants/bodyweight';
import { getExerciseByKey, getExerciseHistory, getRoutineExercisesForProgress, HEADLINE_EXERCISE_KEYS } from '@/db/queries';
import { projectNextWeight, shouldSuggestDeload } from '@/utils/analytics';

// How the weight of each exercise moves session to session: the «Tus ejercicios» page draws it, and
// Progreso uses it for its entry card and for the deload suggestion.

export interface ExerciseProgress {
  key: string;
  id: number;
  name: string;
  /** The heaviest set of each session, oldest first (up to the last 12 sessions). */
  values: number[];
  lastWeight: number;
  deltaFromFirst: number;
  projected: number | null;
}

/** 61.25 → "61,5" (nearest half kilo, Spanish comma). */
export function fmtKg(n: number): string {
  return String(Math.round(n * 2) / 2).replace('.', ',');
}

/**
 * The routine's own exercises (main lifts first) that have history, with the names of the ones that
 * look stalled at a high effort (time for a lighter week). `limite` caps how many are read.
 */
export async function cargarProgresoEjercicios(
  db: SQLiteDatabase,
  limite = Number.POSITIVE_INFINITY
): Promise<{ items: ExerciseProgress[]; descarga: string[] }> {
  const items: ExerciseProgress[] = [];
  const descarga: string[] = [];
  // With an editable routine a fixed list of keys would chart exercises you no longer do and miss
  // the ones you added; the fixed list is only for an empty routine.
  let candidatos = await getRoutineExercisesForProgress(db);
  if (candidatos.length === 0) {
    candidatos = (await Promise.all(HEADLINE_EXERCISE_KEYS.map((k) => getExerciseByKey(db, k)))).filter(
      (e): e is NonNullable<typeof e> => e != null
    );
  }
  for (const exercise of candidatos) {
    if (items.length >= limite) break;
    if (isBodyweight(exercise.key)) continue;
    const history = await getExerciseHistory(db, exercise.id, 12);
    if (history.length === 0) continue;
    const chronological = [...history].reverse();
    const values = chronological.map((session) => Math.max(0, ...session.sets.map((s) => s.weight ?? 0)));
    items.push({
      key: exercise.key,
      id: exercise.id,
      name: exercise.name,
      values,
      lastWeight: values[values.length - 1],
      deltaFromFirst: values[values.length - 1] - values[0],
      projected: projectNextWeight(values),
    });
    const sesiones = chronological.map((session, i) => ({ weight: values[i], rpes: session.sets.map((s) => s.rpe) }));
    if (shouldSuggestDeload(sesiones)) descarga.push(exercise.name);
  }
  return { items, descarga };
}

/** The one that has gone up the most, for the entry card's line (null if none has gone up). */
export function elQueMasSube(items: ExerciseProgress[]): ExerciseProgress | null {
  let mejor: ExerciseProgress | null = null;
  for (const item of items) if (item.deltaFromFirst > 0 && (!mejor || item.deltaFromFirst > mejor.deltaFromFirst)) mejor = item;
  return mejor;
}
