import type { SQLiteDatabase } from 'expo-sqlite';

import { getAllWorkouts, getSetting, setSetting } from '@/db/queries';
import { versionApp } from '@/utils/appInfo';
import { buildElysiumState } from '@/utils/elysiumSync';
import { todayISO } from '@/utils/dates';
import {
  CLAVE_ESTADO,
  ECO_TIPO,
  ECO_URL,
  cabeceras,
  encolar,
  eventosDeEntrenos,
  hayKosmiaEn,
  hayQueCambiarTipo,
  limpiarCodigo,
  mensajeDeError,
  normalizarCola,
  recordarEnviados,
  sesionValida,
} from '@/utils/ecoCore';

// Nemeus in the shared «casa» (see ecoCore.ts for what it does there). Never throws: problems are
// stored in eco_error and shown in Ajustes › «Tu casa».

const K = {
  access: 'eco_access',
  refresh: 'eco_refresh',
  caduca: 'eco_caduca',
  conectado: 'eco_conectado',
  nombre: 'eco_nombre',
  cola: 'eco_cola',
  enviados: 'eco_enviados',
  ultimaVez: 'eco_ultima_vez',
  error: 'eco_error',
} as const;

const TIMEOUT_MS = 10_000;

async function pedir(metodo: string, ruta: string, cuerpo?: unknown, token?: string | null): Promise<{ status: number; texto: string }> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(ECO_URL + ruta, {
      method: metodo,
      headers: cabeceras(token),
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
      signal: ctrl.signal,
    });
    return { status: r.status, texto: await r.text() };
  } finally {
    clearTimeout(t);
  }
}

/** A valid session (creates an anonymous one or refreshes it). */
async function sesion(db: SQLiteDatabase): Promise<string> {
  const [access, refresh, caduca] = await Promise.all([getSetting(db, K.access), getSetting(db, K.refresh), getSetting(db, K.caduca)]);
  if (access && sesionValida(Number(caduca ?? 0), Date.now())) return access;
  const r = refresh
    ? await pedir('POST', '/auth/v1/token?grant_type=refresh_token', { refresh_token: refresh })
    : await pedir('POST', '/auth/v1/signup', {});
  if (r.status < 200 || r.status > 299) {
    if (refresh && r.status >= 400 && r.status < 500) {
      await setSetting(db, K.refresh, '');
      await setSetting(db, K.access, '');
    }
    throw new Error(`No se ha podido entrar (${r.status}).`);
  }
  const j = JSON.parse(r.texto) as { access_token: string; refresh_token: string; expires_in?: number };
  await setSetting(db, K.access, j.access_token);
  await setSetting(db, K.refresh, j.refresh_token);
  await setSetting(db, K.caduca, String(Date.now() + (j.expires_in ?? 3600) * 1000));
  return j.access_token;
}

async function rpc(db: SQLiteDatabase, nombre: string, params: Record<string, unknown>): Promise<string> {
  const r = await pedir('POST', `/rest/v1/rpc/${nombre}`, params, await sesion(db));
  if (r.status < 200 || r.status > 299) throw new Error(mensajeDeError(r.status, r.texto));
  return r.texto;
}

export interface EcoStatus {
  conectado: boolean;
  nombre: string;
  ultimaVez: string | null;
  enCola: number;
  error: string | null;
}

export async function getEcoStatus(db: SQLiteDatabase): Promise<EcoStatus> {
  const [c, n, u, cola, e] = await Promise.all([K.conectado, K.nombre, K.ultimaVez, K.cola, K.error].map((k) => getSetting(db, k)));
  let enCola = 0;
  try {
    enCola = (JSON.parse(cola || '[]') as unknown[]).length;
  } catch {
    enCola = 0;
  }
  return { conectado: c === '1', nombre: n || 'Nemeus', ultimaVez: u || null, enCola, error: e || null };
}

/** Joins the house with the code Glaux shows (Ajustes › Tus apps conectadas). Returns a problem or null. */
export async function unirseEco(db: SQLiteDatabase, codigo: string, nombre = 'Nemeus (móvil)'): Promise<string | null> {
  const cod = limpiarCodigo(codigo);
  if (cod.length < 6) return 'Escribe el código que da Glaux.';
  try {
    const r = JSON.parse(await rpc(db, 'eco_unirse', { codigo: cod, mi_tipo: ECO_TIPO, mi_nombre: nombre })) as { ok?: boolean; error?: string };
    if (!r.ok) return r.error ?? 'No se ha podido conectar.';
    await setSetting(db, K.conectado, '1');
    await setSetting(db, K.nombre, nombre);
    await setSetting(db, K.error, '');
    syncEco(db).catch(() => {});
    return null;
  } catch (err) {
    return err instanceof Error && err.name !== 'AbortError' ? err.message : 'Sin conexión a internet.';
  }
}

export async function salirDeEco(db: SQLiteDatabase): Promise<void> {
  for (const k of Object.values(K)) await setSetting(db, k, '');
}

function leerJson(texto: string): unknown {
  try {
    return JSON.parse(texto);
  } catch {
    return null;
  }
}

let enMarcha: Promise<void> | null = null;

/**
 * One round with the house: «aquí sigo», the owed «habito.hecho» for finished workouts, the queue
 * and «nemeus.estado». Cheap; call it after a workout, on opening and on going to the background.
 */
export function syncEco(db: SQLiteDatabase): Promise<void> {
  if (enMarcha) return enMarcha;
  enMarcha = (async () => {
    try {
      if ((await getSetting(db, K.conectado)) !== '1') return;
      const hola = JSON.parse(await rpc(db, 'eco_hola', { mi_nombre: (await getSetting(db, K.nombre)) || 'Nemeus' })) as { conectado?: boolean; tipo?: string };
      if (!hola.conectado) {
        await setSetting(db, K.conectado, '');
        await setSetting(db, K.error, 'Ya no estás en la casa (te han quitado desde otro aparato).');
        return;
      }
      // Joined before the rename as 'gym': moved to 'nemeus' once. If it fails it is tried again next
      // round; the server's bridge copies everything between the two names meanwhile.
      if (hayQueCambiarTipo(hola)) await rpc(db, 'eco_cambiar_tipo', { nuevo: ECO_TIPO }).catch(() => {});

      // Is there a Kosmia in the house? (only then can events go to 'kosmia')
      const ap = await pedir('GET', '/rest/v1/eco_aparatos?select=tipo', undefined, await sesion(db));
      const hayKosmia = ap.status >= 200 && ap.status < 300 ? hayKosmiaEn(JSON.parse(ap.texto) as { tipo?: string }[]) : false;

      // What is owed for the last days' workouts
      const enviados = JSON.parse((await getSetting(db, K.enviados)) || '[]') as string[];
      const entrenos = (await getAllWorkouts(db)).map((w) => ({ date: w.date, status: w.status, durationSeconds: w.durationSeconds }));
      const { eventos, fechas } = eventosDeEntrenos(entrenos, enviados, todayISO(), hayKosmia);
      let cola = normalizarCola(leerJson((await getSetting(db, K.cola)) || '[]'));
      cola = encolar(cola, eventos);
      await setSetting(db, K.cola, JSON.stringify(cola));
      await setSetting(db, K.enviados, JSON.stringify(recordarEnviados(enviados, fechas)));

      // Send the queue in order; stop at the first failure (it stays for next time)
      while (cola.length > 0) {
        const e = cola[0];
        await rpc(db, 'eco_enviar', { para: e.para, tipo: e.tipo, datos: e.datos });
        cola = cola.slice(1);
        await setSetting(db, K.cola, JSON.stringify(cola));
      }

      await rpc(db, 'eco_publicar', { clave: CLAVE_ESTADO, datos: { ...(await buildElysiumState(db)), app: 'Nemeus', version: versionApp() } });
      await setSetting(db, K.ultimaVez, new Date().toISOString());
      await setSetting(db, K.error, '');
    } catch (err) {
      const msg = err instanceof Error ? (err.name === 'AbortError' ? 'Sin conexión.' : err.message) : 'Algo ha fallado.';
      await setSetting(db, K.error, msg).catch(() => {});
    } finally {
      enMarcha = null;
    }
  })();
  return enMarcha;
}
