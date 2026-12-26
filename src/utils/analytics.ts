/**
 * Least-squares slope through (index, value) pairs, in value-per-session. Used instead of a
 * naive first-to-last delta so one outlier session (a deload, a bad day) doesn't swing the
 * whole projection.
 */
function linearSlope(values: number[]): number {
  const n = values.length;
  if (n < 2) return 0;
  const xs = values.map((_, i) => i);
  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = values.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - meanX) * (values[i] - meanY);
    den += (xs[i] - meanX) ** 2;
  }
  return den === 0 ? 0 : num / den;
}

/**
 * Projects a headline exercise's weight `sessionsAhead` sessions past the last logged one,
 * from the trend across its recent history. Returns null when there isn't enough history (or
 * the trend is flat/negative) to make a projection worth showing.
 */
export function projectNextWeight(values: number[], sessionsAhead = 4): number | null {
  if (values.length < 3) return null;
  const slope = linearSlope(values);
  if (slope <= 0) return null;
  const last = values[values.length - 1];
  const projected = last + slope * sessionsAhead;
  // Round to the nearest 1.25kg (smallest common plate increment) so it reads as a realistic
  // target instead of a decimal that no gym's plates can actually produce.
  return Math.round(projected / 1.25) * 1.25;
}

/**
 * US Navy method body-fat estimate (men's formula — waist and neck circumference plus height,
 * all in cm). An approximation, not a measurement; only meaningful when waist > neck.
 */
export function estimateBodyFatPercent(waistCm: number, neckCm: number, heightCm: number): number | null {
  if (waistCm <= neckCm) return null;
  const bodyDensity = 1.0324 - 0.19077 * Math.log10(waistCm - neckCm) + 0.15456 * Math.log10(heightCm);
  const pct = 495 / bodyDensity - 450;
  return pct > 0 && pct < 60 ? Math.round(pct * 10) / 10 : null;
}

export interface DeloadCheckSession {
  weight: number | null;
  rpes: (string | null)[];
}

/**
 * Flags an exercise as deload-worthy when its last 4 sessions show both stalled weight (no
 * increase from the oldest of those 4 to the newest) and high perceived effort (at least 3 of
 * the 4 sessions skewed "difícil"/"casi al fallo") — stalling alone could just be a plateau
 * being worked through normally; grinding alone could just be a hard week. Both together is
 * the pattern a deload actually addresses.
 */
export function shouldSuggestDeload(sessions: DeloadCheckSession[]): boolean {
  if (sessions.length < 4) return false;
  const last4 = sessions.slice(-4);
  const oldestWeight = last4[0].weight ?? 0;
  const newestWeight = last4[last4.length - 1].weight ?? 0;
  const stalled = newestWeight <= oldestWeight;

  const highEffortSessions = last4.filter((session) => {
    const rated = session.rpes.filter((r) => r != null);
    if (rated.length === 0) return false;
    const highCount = rated.filter((r) => r === 'dificil' || r === 'casi_fallo').length;
    return highCount / rated.length > 0.5;
  }).length;

  return stalled && highEffortSessions >= 3;
}

export type HeatmapLevel = 0 | 1 | 2 | 3;

export interface HeatmapDay {
  date: string;
  level: HeatmapLevel; // 0 none, 1 excused, 2 in_progress, 3 completed
}

const EXCUSED_STATUSES = new Set(['descanso', 'enfermedad', 'viaje', 'personal']);

function levelForStatus(status: string | undefined): HeatmapLevel {
  if (status === 'completed') return 3;
  if (status === 'in_progress') return 2;
  if (status && EXCUSED_STATUSES.has(status)) return 1;
  return 0;
}

/** One day per calendar day of the given month, in order (day 1 first), for the circular ring. */
export function buildMonthDayLevels(
  workouts: { date: string; status: string }[],
  year: number,
  month: number, // 0-indexed
  datesInMonth: (year: number, month: number) => string[]
): HeatmapDay[] {
  const statusByDate = new Map(workouts.map((w) => [w.date, w.status]));
  return datesInMonth(year, month).map((date) => ({ date, level: levelForStatus(statusByDate.get(date)) }));
}

/** One day per calendar day of the given year (365 or 366), in order (Jan 1 first). */
export function buildYearDayLevels(
  workouts: { date: string; status: string }[],
  year: number,
  datesInMonth: (year: number, month: number) => string[]
): HeatmapDay[] {
  const statusByDate = new Map(workouts.map((w) => [w.date, w.status]));
  const days: HeatmapDay[] = [];
  for (let month = 0; month < 12; month++) {
    for (const date of datesInMonth(year, month)) {
      days.push({ date, level: levelForStatus(statusByDate.get(date)) });
    }
  }
  return days;
}
