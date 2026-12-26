import type { SQLiteDatabase } from 'expo-sqlite';
import { Platform } from 'react-native';

import { updateGymWidget, type GymWidgetData } from '../../modules/gym-widget';
import { formatTargetRange } from '@/constants/rpe';
import {
  getAllWorkouts,
  getRoutineForDate,
  getSetting,
  getWorkoutByDate,
  getWorkoutExerciseCompletion,
  listRoutineDays,
} from '@/db/queries';
import { todayISO } from '@/utils/dates';
import { computeStreaks } from '@/utils/streaks';

/**
 * Pushes today's state to the home-screen widget. Cheap enough to call after any change (a set,
 * finishing, changing the routine…) and when the app goes to the background. Never throws.
 */
export async function syncWidget(db: SQLiteDatabase): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    const today = todayISO();
    const [days, workout, routine, all, accent] = await Promise.all([
      listRoutineDays(db),
      getWorkoutByDate(db, today),
      getRoutineForDate(db, today),
      getAllWorkouts(db),
      getSetting(db, 'accentColor'),
    ]);

    const plan: GymWidgetData['plan'] = {};
    for (const d of days) plan[String(d.weekday)] = { title: d.title, total: d.setCount };

    let status: GymWidgetData['status'] = 'rest';
    let done = 0;
    let total = 0;
    let next: string | null = null;
    if (workout && !['in_progress', 'completed'].includes(workout.status)) {
      status = 'excused';
    } else if (routine) {
      const completion = workout ? await getWorkoutExerciseCompletion(db, workout.id) : new Map<number, number>();
      total = routine.exercises.reduce((sum, re) => sum + re.targetSets, 0);
      done = routine.exercises.reduce((sum, re) => sum + Math.min(completion.get(re.exerciseId) ?? 0, re.targetSets), 0);
      const pending = routine.exercises.find((re) => (completion.get(re.exerciseId) ?? 0) < re.targetSets);
      if (pending) {
        next = `${pending.exercise.name} · ${formatTargetRange(pending.exercise.metric, pending.targetMin, pending.targetMax, pending.targetSets)}`;
      }
      status = workout?.status === 'completed' || (total > 0 && done >= total) ? 'completed' : 'training';
    }

    updateGymWidget({
      date: today,
      status,
      title: routine?.day.title ?? '',
      done,
      total,
      next,
      streak: computeStreaks(all).current,
      accent: accent ?? '#FF6A33',
      plan,
    });
  } catch (err) {
    console.warn('syncWidget failed', err);
  }
}
