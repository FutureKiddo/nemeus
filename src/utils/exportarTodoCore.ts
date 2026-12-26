// «Exportar todo»: what goes inside the .zip and how a picked .zip is checked before restoring.
// Pure (no Expo imports) so scripts/test-puente.mjs can run it with node. The IO is in
// exportarTodo.ts (writing) and restoreBackup.ts (reading).

import type { EntradaZip } from './zipCore';

/** The database, the manifest and the photos' folder inside the .zip. */
export const ZIP_DATOS = 'nemeus.db';
export const ZIP_MANIFIESTO = 'nemeus.json';
export const ZIP_FOTOS = 'progreso/';
export const FORMATO_TODO = 1;

/** Same rule as the bridge's (PuenteProvider.nombreSeguro): a plain file name, never a path. */
const NOMBRE_FOTO = /^[A-Za-z0-9._-]{1,120}$/;

export function nombreFotoValido(nombre: string): boolean {
  return NOMBRE_FOTO.test(nombre) && !nombre.startsWith('.');
}

export interface ManifiestoTodo {
  app: 'nemeus';
  formato: number;
  version: string;
  creado: string;
  entrenos: number;
  fotos: { nombre: string; bytes: number }[];
}

export function crearManifiesto(datos: Omit<ManifiestoTodo, 'app' | 'formato'>): ManifiestoTodo {
  return { app: 'nemeus', formato: FORMATO_TODO, ...datos };
}

/** The photo's file name for a «progreso/…» entry, or null for anything else (or anything odd). */
export function fotoDeEntrada(nombreEntrada: string): string | null {
  if (!nombreEntrada.startsWith(ZIP_FOTOS)) return null;
  const nombre = nombreEntrada.slice(ZIP_FOTOS.length);
  return nombreFotoValido(nombre) ? nombre : null;
}

export interface ZipRevisado {
  datos: EntradaZip;
  manifiesto: ManifiestoTodo;
  fotos: { nombre: string; entrada: EntradaZip }[];
}

const NO_ES_NUESTRO = 'Ese .zip no es un «Exportar todo» de Nemeus.';

/**
 * Checks the entries of a picked .zip against its manifest. Gives the database entry and the photos
 * to copy, or the reason (in Spanish, for the alert) it can't be restored.
 */
export function revisarZip(entradas: EntradaZip[], manifiestoTexto: string | null): ZipRevisado | { error: string } {
  const datos = entradas.find((e) => e.nombre === ZIP_DATOS);
  if (!datos || manifiestoTexto == null) return { error: NO_ES_NUESTRO };
  let manifiesto: ManifiestoTodo;
  try {
    manifiesto = JSON.parse(manifiestoTexto);
  } catch {
    return { error: NO_ES_NUESTRO };
  }
  if (manifiesto?.app !== 'nemeus' || !Array.isArray(manifiesto.fotos)) return { error: NO_ES_NUESTRO };
  if (!(manifiesto.formato <= FORMATO_TODO)) {
    return { error: 'Este archivo es de una Nemeus más nueva. Actualiza la app y vuelve a probar.' };
  }

  const fotos: ZipRevisado['fotos'] = [];
  for (const entrada of entradas) {
    const nombre = fotoDeEntrada(entrada.nombre);
    if (nombre) fotos.push({ nombre, entrada });
  }
  const porNombre = new Map(fotos.map((f) => [f.nombre, f.entrada.tamaño]));
  const faltan = manifiesto.fotos.filter((f) => porNombre.get(f.nombre) !== f.bytes).length;
  if (faltan === 1) return { error: 'Falta una foto de progreso en el .zip. Vuelve a exportarlo.' };
  if (faltan > 1) return { error: `Faltan ${faltan} fotos de progreso en el .zip. Vuelve a exportarlo.` };
  return { datos, manifiesto, fotos };
}
