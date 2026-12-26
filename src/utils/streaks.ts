import type { Workout } from '@/db/types';
import { isPlannedDay } from '@/state/trainingSchedule';
import { addDays, datesInMonth, todayISO, weekdayOf } from '@/utils/dates';

// A weekday marked on purpose (rest, sick, travel…) neither counts against you nor breaks the streak.
const EXCUSED = new Set(['enfermedad', 'viaje', 'personal', 'descanso']);

/** Streaks only consider the plan's training days (Mi rutina); rest days neither add nor break. */
export function computeStreaks(workouts: Workout[]): { current: number; best: number } {
  if (workouts.length === 0) return { current: 0, best: 0 };

  const statusByDate = new Map(workouts.map((w) => [w.date, w.status]));
  const sorted = [...workouts].sort((a, b) => a.date.localeCompare(b.date));
  const today = todayISO();

  let cursor = sorted[0].date;
  let running = 0;
  let best = 0;

  while (cursor <= today) {
    if (isPlannedDay(cursor)) {
      const status = statusByDate.get(cursor);
      if (status === 'completed') {
        running += 1;
        best = Math.max(best, running);
      } else if (status && EXCUSED.has(status)) {
        // excused: streak is preserved, neither extended nor broken
      } else if (cursor === today) {
        // today isn't finished yet — don't break an in-progress streak
        break;
      } else {
        running = 0;
      }
    }
    cursor = addDays(cursor, 1);
  }

  return { current: running, best };
}

/**
 * Semanas seguidas (lunes a domingo) cumpliendo el plan: todos los días de entreno hechos o
 * marcados a propósito. La semana en curso cuenta si de momento no falta ninguno; una semana sin
 * días de entreno ni suma ni corta.
 */
export function computeWeekStreak(workouts: Workout[]): number {
  if (workouts.length === 0) return 0;
  const statusByDate = new Map(workouts.map((w) => [w.date, w.status]));
  const first = workouts.reduce((min, w) => (w.date < min ? w.date : min), workouts[0].date);
  const today = todayISO();
  // Lunes de esta semana (getDay: 0 = domingo).
  let monday = addDays(today, -((weekdayOf(today) + 6) % 7));
  let weeks = 0;
  for (let i = 0; i < 260 && addDays(monday, 6) >= first; i++) {
    let planned = 0;
    let missed = false;
    for (let d = 0; d < 7; d++) {
      const day = addDays(monday, d);
      if (day > today || day < first || !isPlannedDay(day)) continue;
      const status = statusByDate.get(day);
      if (status === 'completed' || (status && EXCUSED.has(status))) planned += 1;
      else if (day === today) continue; // hoy aún no ha acabado
      else missed = true;
    }
    if (missed) break;
    if (planned > 0) weeks += 1;
    monday = addDays(monday, -7);
  }
  return weeks;
}

export interface MonthStats {
  /** Weekday sessions done (what the percentage is based on). */
  completed: number;
  /** Every session done this month, weekends included. */
  completedAll: number;
  excused: number;
  plannedTotal: number;
  plannedSoFar: number;
  percentage: number;
}

export function computeMonthStats(workouts: Workout[], year: number, month: number): MonthStats {
  const monthDates = datesInMonth(year, month);
  const statusByDate = new Map(workouts.map((w) => [w.date, w.status]));
  const today = todayISO();

  let completed = 0;
  let completedAll = 0;
  let excused = 0;
  let plannedSoFar = 0;
  let plannedTotal = 0;

  for (const date of monthDates) {
    const status = statusByDate.get(date);
    if (status === 'completed') completedAll += 1;
    if (!isPlannedDay(date)) continue;
    plannedTotal += 1;
    // Today only counts once it's settled: an unfinished day can't lower the percentage yet.
    if (date < today || (date === today && status && status !== 'in_progress')) plannedSoFar += 1;
    if (status === 'completed') completed += 1;
    else if (status && EXCUSED.has(status) && date <= today) excused += 1;
  }

  const denominator = Math.max(plannedSoFar - excused, 0);
  const percentage = denominator > 0 ? Math.round((completed / denominator) * 100) : 0;

  return { completed, completedAll, excused, plannedTotal, plannedSoFar, percentage };
}

export function computeOverallStats(workouts: Workout[]) {
  const totalCompleted = workouts.filter((w) => w.status === 'completed').length;
  return { totalCompleted };
}
