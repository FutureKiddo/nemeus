import type { SQLiteDatabase } from 'expo-sqlite';

import { getSetting, setSetting } from '@/db/queries';
import { todayISO, weekdayOf } from '@/utils/dates';

// Which days of the week are training days. They are the weekdays that have a routine in Mi
// rutina (a day without one is rest), so moving a routine to another day changes the plan.
// Each change is kept with the date it started: streaks and "constancia" of past weeks are
// still judged by the plan you had then, not the new one.

interface Period {
  /** First day this plan applies (YYYY-MM-DD). */
  from: string;
  /** JS getDay() numbers: 0 = domingo … 6 = sábado. */
  days: number[];
}

const KEY = 'trainingSchedule';
/** The plan every install starts with: Monday to Friday. */
const DEFAULT: Period[] = [{ from: '0000-00-00', days: [1, 2, 3, 4, 5] }];

// Kept in memory so the sync helpers (streaks, calendars) can use it anywhere.
let periods: Period[] = DEFAULT;

function parse(raw: string | null): Period[] {
  if (!raw) return DEFAULT;
  try {
    const list = JSON.parse(raw) as Period[];
    const ok = Array.isArray(list) && list.every((p) => typeof p.from === 'string' && Array.isArray(p.days));
    return ok && list.length > 0 ? [...list].sort((a, b) => a.from.localeCompare(b.from)) : DEFAULT;
  } catch {
    return DEFAULT;
  }
}

function sameDays(a: number[], b: number[]) {
  return a.length === b.length && [...a].sort().every((d, i) => d === [...b].sort()[i]);
}

/**
 * Reads the saved plan and, if Mi rutina now has routines on different weekdays, starts a new
 * period from today. Call it at launch and after moving a routine to another day.
 */
export async function syncTrainingSchedule(db: SQLiteDatabase): Promise<void> {
  periods = parse(await getSetting(db, KEY));
  // Routines kept without a day (negative weekday) aren't part of the plan.
  const rows = await db.getAllAsync<{ weekday: number }>('SELECT weekday FROM routine_days WHERE weekday >= 0 ORDER BY weekday');
  const current = rows.map((r) => r.weekday);
  if (current.length === 0) return; // no routine at all: keep whatever plan there was
  const last = periods[periods.length - 1];
  if (sameDays(last.days, current)) return;
  const today = todayISO();
  // Several changes on the same day: the last one wins.
  periods = [...periods.filter((p) => p.from < today), { from: today, days: current }];
  await setSetting(db, KEY, JSON.stringify(periods));
}

function periodFor(iso: string): Period {
  let found = periods[0];
  for (const p of periods) if (p.from <= iso) found = p;
  return found;
}

/** Whether the plan had training on that date (rest days don't break a streak). */
export function isPlannedDay(iso: string): boolean {
  return periodFor(iso).days.includes(weekdayOf(iso));
}

/** Training days of the current plan, Monday first (for texts like "L, X, J, V y S"). */
export function currentTrainingDays(): number[] {
  const days = periods[periods.length - 1].days;
  return [1, 2, 3, 4, 5, 6, 0].filter((d) => days.includes(d));
}
