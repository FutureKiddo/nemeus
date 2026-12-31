// The pure half of the Nemeus ↔ «casa» link (the shared Supabase home of Glaux, Ethia, Elysium…).
// No React Native imports here, so it runs (and is tested) in plain Node: see scripts/test-eco.mjs.
//
// What Nemeus does in the house (it joins as device type 'nemeus'):
// - after a finished workout, «habito.hecho» with icono 'gimnasio' to Glaux ('glaux') — and to
//   Ethia (still type 'kosmia', see ECO_TIPO_ETHIA) once an Ethia is in the house;
// - publishes «nemeus.estado» (the same snapshot Elysium gets over the local network).
// Names since 25/12/2026 (app_estudios/supabase/renombrar.sql): the old ones were 'gym', «gym.estado»,
// 'lucero' (Glaux) and 'cristal' (Elysium). The SERVER copies every key and event to its old twin
// and back, so Nemeus writes and reads ONLY the new names (reading both would show duplicates).
// Format: app_estudios/supabase/ECOSISTEMA.md.

export const ECO_URL = 'https://qrovmrhjojparnhbgwdd.supabase.co';
// Supabase's «publishable» key: made to ship inside apps; the server's rules decide what each
// device may read or change.
export const ECO_KEY = 'sb_publishable_XK_8SYiMvRRIospfKUCR-Q_mRwuh4JW';

/** Nemeus' device type in the house, and the one it had before the rename. */
export const ECO_TIPO = 'nemeus';
export const ECO_TIPO_VIEJO = 'gym';
/** The key Nemeus publishes its state under. */
export const CLAVE_ESTADO = 'nemeus.estado';
/**
 * Ethia's device type in the house. Ethia was called Kosmia and the server still knows it as
 * 'kosmia': eco types are renamed only when the server is (renombrar.sql), and then only this
 * line changes.
 */
export const ECO_TIPO_ETHIA = 'kosmia';

export interface EcoEvento {
  para: 'glaux' | typeof ECO_TIPO_ETHIA | 'elysium' | 'todos';
  tipo: string;
  datos: Record<string, unknown>;
}

export interface EntrenoResumen {
  date: string; // YYYY-MM-DD
  status: string; // 'completed' | 'in_progress' | …
  durationSeconds?: number | null;
}

/** The 8-letter house code as the server expects it (it normalises too; this is for the input). */
export function limpiarCodigo(texto: string): string {
  return texto.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
}

/** A session token still good for at least a minute. */
export function sesionValida(caducaMs: number, ahoraMs: number): boolean {
  return caducaMs - 60_000 > ahoraMs;
}

function restarDias(fecha: string, dias: number): string {
  const [y, m, d] = fecha.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d - dias));
  return t.toISOString().slice(0, 10);
}

/**
 * The «habito.hecho» events owed for finished workouts of the last [dias] days that were not sent
 * yet. Returns the events and the dates to remember as sent. Re-sending is harmless anyway: both
 * Glaux and Ethia treat a second «hecho» for the same day as already done.
 */
export function eventosDeEntrenos(
  entrenos: EntrenoResumen[],
  yaEnviados: string[],
  hoy: string,
  hayEthia: boolean,
  dias = 3
): { eventos: EcoEvento[]; fechas: string[] } {
  const desde = restarDias(hoy, dias - 1);
  const enviados = new Set(yaEnviados);
  const fechas = [
    ...new Set(
      entrenos
        .filter((e) => e.status === 'completed' && e.date >= desde && e.date <= hoy && !enviados.has(e.date))
        .map((e) => e.date)
    ),
  ].sort();
  const eventos: EcoEvento[] = [];
  for (const fecha of fechas) {
    const minutos = entrenos.find((e) => e.date === fecha && e.status === 'completed')?.durationSeconds;
    eventos.push({ para: 'glaux', tipo: 'habito.hecho', datos: { icono: 'gimnasio', buscar: 'gimnasio', fecha, hecho: true } });
    if (hayEthia) {
      const datos: Record<string, unknown> = { icono: 'gimnasio', buscar: 'gimnasio', fecha, hecho: true };
      // For a «time» habit in Ethia (e.g. «Gimnasio 60 min») the real minutes are added.
      if (minutos && minutos > 0) datos.valor = Math.round(minutos / 60);
      eventos.push({ para: ECO_TIPO_ETHIA, tipo: 'habito.hecho', datos });
    }
  }
  return { eventos, fechas };
}

/** Adds to the offline queue, keeping at most [max] (the oldest go first). */
export function encolar(cola: EcoEvento[], nuevos: EcoEvento[], max = 50): EcoEvento[] {
  const todo = [...cola, ...nuevos];
  return todo.length > max ? todo.slice(todo.length - max) : todo;
}

/** Sent dates to remember: only the last [max] (old ones fall outside the window anyway). */
export function recordarEnviados(antes: string[], nuevas: string[], max = 30): string[] {
  return [...new Set([...antes, ...nuevas])].sort().slice(-max);
}

const PARA_NUEVO: Record<string, EcoEvento['para']> = { lucero: 'glaux', cristal: 'elysium' };

/**
 * The offline queue as saved by an older Nemeus may still say 'lucero' or 'cristal': converted once
 * when it is loaded (anything unknown or broken is dropped, so one bad entry can't block the queue).
 */
export function normalizarCola(guardada: unknown): EcoEvento[] {
  if (!Array.isArray(guardada)) return [];
  const validos = new Set<string>(['glaux', ECO_TIPO_ETHIA, 'elysium', 'todos']);
  const cola: EcoEvento[] = [];
  for (const e of guardada) {
    if (!e || typeof e !== 'object') continue;
    const { para, tipo, datos } = e as { para?: unknown; tipo?: unknown; datos?: unknown };
    const destino = typeof para === 'string' ? (PARA_NUEVO[para] ?? para) : '';
    if (!validos.has(destino) || typeof tipo !== 'string' || !datos || typeof datos !== 'object') continue;
    cola.push({ para: destino as EcoEvento['para'], tipo, datos: datos as Record<string, unknown> });
  }
  return cola;
}

/** True when the server still has this device under the old type: Nemeus asks once to change it. */
export function hayQueCambiarTipo(hola: { tipo?: unknown }): boolean {
  return hola.tipo === ECO_TIPO_VIEJO;
}

/** Whether the house has an Ethia, from the eco_aparatos list. */
export function hayEthiaEn(aparatos: { tipo?: string }[]): boolean {
  return aparatos.some((a) => a.tipo === ECO_TIPO_ETHIA);
}

/** A message that can be shown as is, from a PostgREST/Supabase error body. */
export function mensajeDeError(status: number, cuerpo: string): string {
  try {
    const j = JSON.parse(cuerpo) as { message?: string; msg?: string; error_description?: string };
    const m = j.message || j.msg || j.error_description;
    if (m) return m;
  } catch {
    // not JSON
  }
  return `El servidor ha dicho que no (${status}).`;
}

/** Headers for a request (with the session when there is one). */
export function cabeceras(token?: string | null): Record<string, string> {
  const h: Record<string, string> = { apikey: ECO_KEY, 'Content-Type': 'application/json' };
  if (token) h.Authorization = `Bearer ${token}`;
  return h;
}
