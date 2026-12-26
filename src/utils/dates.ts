export const WEEKDAY_LABELS_ES = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
export const WEEKDAY_SHORT_ES = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];
// Monday-first order for calendar grids, as JS getDay() indices (Mon=1 ... Sun=0)
export const MONDAY_FIRST_ORDER = [1, 2, 3, 4, 5, 6, 0];
export const MONTH_NAMES_ES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

function pad(n: number) {
  return n < 10 ? `0${n}` : `${n}`;
}

export function toISODate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function todayISO(): string {
  return toISODate(new Date());
}

export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** JS convention: 0 = domingo ... 6 = sábado */
export function weekdayOf(iso: string): number {
  return parseISODate(iso).getDay();
}

export function isWeekend(iso: string): boolean {
  const wd = weekdayOf(iso);
  return wd === 0 || wd === 6;
}

export function addDays(iso: string, days: number): string {
  const date = parseISODate(iso);
  date.setDate(date.getDate() + days);
  return toISODate(date);
}

export function startOfMonth(year: number, month: number): Date {
  return new Date(year, month, 1);
}

export function daysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

/** Returns YYYY-MM-DD strings for every day in the given month (0-indexed month). */
export function datesInMonth(year: number, month: number): string[] {
  const count = daysInMonth(year, month);
  const dates: string[] = [];
  for (let d = 1; d <= count; d++) {
    dates.push(toISODate(new Date(year, month, d)));
  }
  return dates;
}

/** Leading blank cells needed so day 1 lands on the right column in a Monday-first grid. */
export function leadingBlanksForMonth(year: number, month: number): number {
  const firstWeekday = startOfMonth(year, month).getDay(); // 0=Sun..6=Sat
  return MONDAY_FIRST_ORDER.indexOf(firstWeekday);
}

export function formatHuman(iso: string): string {
  const d = parseISODate(iso);
  return `${d.getDate()} de ${MONTH_NAMES_ES[d.getMonth()]}`;
}

export function formatHumanWithWeekday(iso: string): string {
  const d = parseISODate(iso);
  return `${WEEKDAY_LABELS_ES[d.getDay()]} ${d.getDate()} de ${MONTH_NAMES_ES[d.getMonth()]}`;
}

export function isToday(iso: string): boolean {
  return iso === todayISO();
}

export function isFuture(iso: string): boolean {
  return iso > todayISO();
}

export function formatDuration(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes >= 60) {
    const hours = Math.floor(minutes / 60);
    const remMinutes = minutes % 60;
    return `${hours}h ${remMinutes}min`;
  }
  if (minutes === 0) return `${seconds}s`;
  return `${minutes} min`;
}

export function formatClock(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${pad(m)}:${pad(s)}`;
}

/** Upper-cases just the first letter ("jueves 22 de octubre" → "Jueves 22 de octubre"). */
export function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Whole days from `a` to `b` (both YYYY-MM-DD); negative if `b` is earlier. */
export function daysBetweenISO(a: string, b: string): number {
  return Math.round((parseISODate(b).getTime() - parseISODate(a).getTime()) / 86400000);
}
