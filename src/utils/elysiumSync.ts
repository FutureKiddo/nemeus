import type { SQLiteDatabase } from 'expo-sqlite';

import { getAllWorkouts, getSetting, listRoutineDays, setSetting } from '@/db/queries';
import { currentTrainingDays } from '@/state/trainingSchedule';
import { addDays, todayISO } from '@/utils/dates';
import { computeStreaks } from '@/utils/streaks';
import { versionApp } from '@/utils/appInfo';
import { CLAVES_RENOMBRADAS, planDeConversion } from '@/utils/clavesRenombradas';

// Elysium (the PC app, called Cristal before) shows the training days in its calendar and countdown,
// a widget with the streak and the last workout, and ticks Glaux's "Ir al gym" habit when a workout
// is finished. The phone talks to it over the home Wi-Fi: Elysium shows a code like "192.168.0.18:47740 · 650 206",
// typing it here pairs once (Elysium answers with a key), and from then on the app sends a small
// snapshot of its state after each workout and whenever it's opened or put away. Nothing leaves
// the home network, and a snapshot that can't be sent (at the gym, PC off) just goes next time.

// Antes se llamaban cristal* (ver src/utils/clavesRenombradas.ts: se convierten al abrir la base).
const ENDPOINT = 'elysiumEndpoint'; // "192.168.0.18:47740"
const KEY = 'elysiumKey';
const PC = 'elysiumPc';
const LAST_SENT = 'elysiumLastSent'; // ISO date-time
const LAST_ERROR = 'elysiumLastError';
const DEFAULT_PORT = 47740;
const TIMEOUT_MS = 5000;

export interface ElysiumStatus {
  /** Paired (has a key). */
  linked: boolean;
  endpoint: string | null;
  /** The PC's name, as Elysium gave it. */
  pc: string | null;
  lastSent: string | null;
  /** Why the last try didn't arrive (null when it did). */
  lastError: string | null;
}

export async function getElysiumStatus(db: SQLiteDatabase): Promise<ElysiumStatus> {
  const [endpoint, key, pc, lastSent, lastError] = await Promise.all(
    [ENDPOINT, KEY, PC, LAST_SENT, LAST_ERROR].map((k) => getSetting(db, k))
  );
  return {
    linked: !!key && !!endpoint,
    endpoint: endpoint || null,
    pc: pc || null,
    lastSent: lastSent || null,
    lastError: lastError || null,
  };
}

/** "192.168.0.18:47740 · 650 206" (spaces, dots or a missing port are fine) → where to and the 6 digits. */
export function parseElysiumCode(text: string): { endpoint: string; digits: string } | null {
  const ip = text.match(/(\d{1,3}(?:\.\d{1,3}){3})(?::(\d{2,5}))?/);
  if (!ip) return null;
  const parts = ip[1].split('.').map(Number);
  if (parts.some((n) => n > 255)) return null;
  const port = ip[2] ? Number(ip[2]) : DEFAULT_PORT;
  const rest = (text.slice(0, ip.index) + ' ' + text.slice((ip.index ?? 0) + ip[0].length)).replace(/\D/g, '');
  if (rest.length !== 6) return null;
  return { endpoint: `${ip[1]}:${port}`, digits: rest };
}

async function post(endpoint: string, path: string, body: unknown, key?: string): Promise<{ status: number; json: any }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`http://${endpoint}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(key ? { 'x-gym-clave': key } : {}) },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const json = await res.json().catch(() => ({}));
    return { status: res.status, json };
  } finally {
    clearTimeout(timer);
  }
}

const UNREACHABLE =
  'No llega al PC. Comprueba que el móvil está en la misma Wi-Fi que el PC, que Elysium está abierto y que Windows le dejó usar la red («Permitir» en redes privadas).';

/** Pairs with the code Elysium shows. Returns null when done, or what went wrong (in Spanish, for the user). */
export async function pairWithElysium(db: SQLiteDatabase, code: string): Promise<string | null> {
  const parsed = parseElysiumCode(code);
  if (!parsed) return 'Escribe el código entero, como lo enseña Elysium: la dirección del PC y las 6 cifras (por ejemplo 192.168.0.18:47740 · 650 206).';
  let answer: { status: number; json: any };
  try {
    answer = await post(parsed.endpoint, '/gym/emparejar', { codigo: parsed.digits });
  } catch {
    return UNREACHABLE;
  }
  if (answer.status === 403) return 'Ese código ya no vale (dura 10 minutos) o no es el que enseña Elysium ahora. Pulsa «Otro código» en Elysium y prueba de nuevo.';
  if (answer.status !== 200 || typeof answer.json?.clave !== 'string') return answer.json?.error || `Elysium ha respondido algo raro (${answer.status}).`;
  await setSetting(db, ENDPOINT, parsed.endpoint);
  await setSetting(db, KEY, answer.json.clave);
  await setSetting(db, PC, typeof answer.json.pc === 'string' ? answer.json.pc : '');
  await setSetting(db, LAST_ERROR, '');
  await syncToElysium(db);
  return null;
}

export async function forgetElysium(db: SQLiteDatabase): Promise<void> {
  for (const k of [ENDPOINT, KEY, PC, LAST_SENT, LAST_ERROR]) await setSetting(db, k, '');
}

/** What Elysium gets: the plan, the routines' names, the streak, the last workout and the recent days. */
export async function buildElysiumState(db: SQLiteDatabase) {
  const [workouts, routineDays] = await Promise.all([getAllWorkouts(db), listRoutineDays(db)]);
  const { current, best } = computeStreaks(workouts);
  const rutinas: Record<string, string> = {};
  const titleById = new Map<number, string>();
  for (const d of routineDays) {
    rutinas[String(d.weekday)] = d.title;
    titleById.set(d.id, d.title);
  }

  const today = todayISO();
  const from = addDays(today, -35);
  const dias = workouts
    .filter((w) => w.date >= from)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((w) => ({ fecha: w.date, estado: w.status }));

  const last = workouts.filter((w) => w.status === 'completed').sort((a, b) => b.date.localeCompare(a.date))[0];
  let ultimo = null;
  if (last) {
    // Working sets only (no warm-ups); the volume counts the lifts measured in reps.
    const totals = await db.getFirstAsync<{ series: number; volumen: number | null }>(
      `SELECT COUNT(*) AS series,
              SUM(CASE WHEN e.metric = 'reps' AND s.weight IS NOT NULL AND s.value IS NOT NULL THEN s.weight * s.value ELSE 0 END) AS volumen
       FROM sets s
       JOIN exercise_logs l ON l.id = s.exercise_log_id
       JOIN exercises e ON e.id = l.exercise_id
       WHERE l.workout_id = ? AND s.completed = 1 AND s.is_warmup = 0`,
      last.id
    );
    ultimo = {
      fecha: last.date,
      rutina: (last.routineDayId != null ? titleById.get(last.routineDayId) : null) ?? '',
      minutos: last.durationSeconds ? Math.round(last.durationSeconds / 60) : null,
      series: totals?.series ?? 0,
      volumen: Math.round(totals?.volumen ?? 0),
    };
  }

  return {
    plan: currentTrainingDays(),
    rutinas,
    racha: current,
    mejorRacha: best,
    ultimo,
    dias,
    version: versionApp(),
  };
}

let inFlight: Promise<void> | null = null;

/**
 * Sends the current state to Elysium if the app is paired. Cheap and safe to call often (after a
 * workout, on opening, on going to the background); never throws. A failed send is just noted:
 * the next call sends the whole state again, so nothing gets lost.
 */
export function syncToElysium(db: SQLiteDatabase): Promise<void> {
  if (inFlight) return inFlight;
  inFlight = (async () => {
    try {
      const [endpoint, key] = await Promise.all([getSetting(db, ENDPOINT), getSetting(db, KEY)]);
      if (!endpoint || !key) return;
      const state = await buildElysiumState(db);
      let answer: { status: number; json: any };
      try {
        answer = await post(endpoint, '/gym/estado', state, key);
      } catch {
        await setSetting(db, LAST_ERROR, 'offline');
        return;
      }
      if (answer.status === 200) {
        await setSetting(db, LAST_SENT, new Date().toISOString());
        await setSetting(db, LAST_ERROR, '');
      } else if (answer.status === 401) {
        await setSetting(db, LAST_ERROR, 'unpaired');
      } else {
        await setSetting(db, LAST_ERROR, `http ${answer.status}`);
      }
    } catch (err) {
      console.warn('syncToElysium failed', err);
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}

/** A short line for Ajustes about the last try. */
export function describeElysiumError(error: string | null): string | null {
  if (!error) return null;
  if (error === 'offline') return 'El último envío no llegó (¿fuera de casa o el PC apagado?). Se manda solo la próxima vez. Si sigue sin llegar en casa, puede que el PC haya cambiado de dirección: olvida el PC y enlázalo con un código nuevo.';
  if (error === 'unpaired') return 'Elysium ya no reconoce este móvil: vuelve a enlazarlo con un código nuevo.';
  return `El último envío falló (${error}).`;
}

/**
 * Una vez al abrir la base: los ajustes del enlace con el PC guardados con el nombre de antes
 * (cristal*) pasan a elysium*. Si ya no queda ninguno, no escribe nada.
 */
export async function convertirClavesViejas(db: SQLiteDatabase): Promise<void> {
  const viejas = CLAVES_RENOMBRADAS.flatMap(([viejo, nuevo]) => [viejo, nuevo]);
  const filas = await db.getAllAsync<{ key: string; value: string }>(
    `SELECT key, value FROM app_settings WHERE key IN (${viejas.map(() => '?').join(', ')})`,
    ...viejas
  );
  const { poner, borrar } = planDeConversion(Object.fromEntries(filas.map((f) => [f.key, f.value])));
  if (poner.length === 0 && borrar.length === 0) return;
  await db.withTransactionAsync(async () => {
    for (const [clave, valor] of poner) await setSetting(db, clave, valor);
    for (const clave of borrar) await db.runAsync('DELETE FROM app_settings WHERE key = ?', clave);
  });
}
