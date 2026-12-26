// La parte pura de la mudanza de paquete (el de antes → com.nocheconfy.nemeus).
// Sin React Native: se prueba en Node con scripts/test-puente.mjs.
//
// Cómo va (lo nativo está en modules/gym-widget: PuenteProvider.kt y PuenteModule.kt):
// 1. El usuario instala la 1.7.2 del paquete viejo encima de la suya (conserva sus datos): lleva el puente.
// 2. Instala Nemeus 2.0.0 (paquete nuevo, aparte). Al abrirla por primera vez, antes de abrir su
//    base, ve la vieja y le pide una copia: base (con la sesión de Tu casa y la clave del PC) y fotos.
// 3. Aquí se comprueba lo recibido contra el manifiesto de la vieja; solo si cuadra se pone en su sitio.
// 4. Se avisa a la vieja («mudado»): desde entonces enseña «Ya usas Nemeus» y no sincroniza nada.
// 5. Lo que va por paquete y no viaja (permisos, widget, carpeta de copias, Mercurio) se pide otra vez.

/**
 * El paquete de antes. Va en base64 para que no se lea tal cual en el código publicado (es el principio
 * de un correo); el mismo texto está en android/app/build.gradle y en PuenteProvider.kt.
 */
export const PAQUETE_VIEJO = atob('Y29tLmRhaWxhbm1hbnJpcXVlLmd5bXRyYWNrZXI=');
export const PAQUETE_NUEVO = 'com.nocheconfy.nemeus';
/** El nombre de la base en cada app (expo-sqlite, carpeta SQLite de la app). */
export const BASE_NUEVA = 'nemeus.db';
export const BASE_VIEJA = 'gymtracker.db';

export interface InfoApp {
  paquete: string;
  version: string;
  /** Esta app es el puente (paquete viejo). */
  esPuente: boolean;
  /** En el puente: el paquete al que ya se ha mudado (null si todavía no). */
  mudadoA: string | null;
  /** Entrenos en la base de esta app (0 si no hay base). */
  entrenos: number;
  /** En la nueva: el usuario dijo «Empezar de cero», no se vuelve a preguntar. */
  saltado: boolean;
}

export interface InfoVieja {
  instalada: boolean;
  version: string | null;
  /** Lleva el puente (1.7.2 o posterior). */
  puente: boolean;
}

export type Puerta = 'app' | 'mudado' | 'traer' | 'actualizarVieja';

/** Qué se enseña al abrir, antes de tocar la base. */
export function decidirPuerta(info: InfoApp, vieja: InfoVieja | null): Puerta {
  if (info.esPuente) return info.mudadoA ? 'mudado' : 'app';
  if (info.entrenos > 0 || info.saltado || !vieja?.instalada) return 'app';
  return vieja.puente ? 'traer' : 'actualizarVieja';
}

export interface Manifiesto {
  puente: number;
  paquete: string;
  version: string;
  base: { nombre: string; bytes: number; tablas: Record<string, number> };
  fotos: { nombre: string; bytes: number }[];
}

export interface Recibido {
  bytes: number;
  comprobacion: string;
  tablas: Record<string, number>;
  fotos: { nombre: string; bytes: number }[];
}

/** Lee el JSON que da lo nativo; null si está roto o le faltan partes. */
export function leerManifiesto(texto: string): Manifiesto | null {
  try {
    const m = JSON.parse(texto) as Partial<Manifiesto>;
    if (typeof m.puente !== 'number' || !m.base || typeof m.base.bytes !== 'number' || !m.base.tablas || !Array.isArray(m.fotos)) return null;
    return m as Manifiesto;
  } catch {
    return null;
  }
}

export function leerRecibido(texto: string): Recibido | null {
  try {
    const r = JSON.parse(texto) as Partial<Recibido>;
    if (typeof r.bytes !== 'number' || typeof r.comprobacion !== 'string' || !r.tablas || !Array.isArray(r.fotos)) return null;
    return r as Recibido;
  } catch {
    return null;
  }
}

const NOMBRE_TABLA: Record<string, string> = {
  workouts: 'entrenos',
  sets: 'series',
  body_weight: 'pesos',
  progress_photos: 'fotos',
  app_settings: 'ajustes',
};

/**
 * Compara lo recibido con lo que la vieja dijo que mandaba. Vacío = todo cuadra. Cada problema va en
 * español para enseñarlo tal cual.
 */
export function verificar(manifiesto: Manifiesto, recibido: Recibido): string[] {
  const problemas: string[] = [];
  if (manifiesto.puente < 1) problemas.push('La app vieja tiene un puente que esta versión no entiende.');
  if (recibido.comprobacion !== 'ok') problemas.push(`La copia de la base no está sana (${recibido.comprobacion}).`);
  if (recibido.bytes !== manifiesto.base.bytes) problemas.push(`La base ha llegado incompleta (${recibido.bytes} de ${manifiesto.base.bytes} bytes).`);
  for (const [tabla, filas] of Object.entries(manifiesto.base.tablas)) {
    const llegadas = recibido.tablas[tabla];
    if (llegadas !== filas) {
      const nombre = tabla === '__user_version' ? 'versión de la base' : (NOMBRE_TABLA[tabla] ?? tabla);
      problemas.push(`No cuadran ${nombre}: ${llegadas ?? 0} de ${filas}.`);
    }
  }
  const llegadas = new Map(recibido.fotos.map((f) => [f.nombre, f.bytes]));
  const faltan = manifiesto.fotos.filter((f) => llegadas.get(f.nombre) !== f.bytes);
  if (faltan.length > 0) problemas.push(faltan.length === 1 ? 'Falta una foto de progreso.' : `Faltan ${faltan.length} fotos de progreso.`);
  return problemas;
}

/** Lo que se cuenta al acabar: «Ya están aquí tus 64 entrenos, 1.204 series y 9 fotos». */
export function resumen(manifiesto: Manifiesto): { entrenos: number; series: number; pesos: number; fotos: number } {
  const t = manifiesto.base.tablas;
  return { entrenos: t.workouts ?? 0, series: t.sets ?? 0, pesos: t.body_weight ?? 0, fotos: manifiesto.fotos.length };
}

/**
 * Ajustes que no sirven en la app nueva: el permiso de la carpeta de la copia semanal va por paquete
 * (hay que elegirla otra vez) y la marca de «No molestar lo puse yo» era de la vieja.
 */
export const AJUSTES_QUE_NO_VIAJAN = ['autoBackupFolder', 'dndSetByApp'] as const;

export type Paso = 'avisos' | 'noMolestar' | 'widget' | 'carpeta' | 'mercurio' | 'desinstalar';

/** Los pasos que quedan tras la mudanza, según cómo tenía la vieja (ajustes ANTES de limpiarlos). */
export function pasosTrasMudanza(ajustes: Record<string, string | null | undefined>, viejaInstalada: boolean): Paso[] {
  const pasos: Paso[] = ['avisos'];
  if (ajustes.dndDuringWorkout === '1') pasos.push('noMolestar');
  pasos.push('widget');
  if (ajustes.autoBackupFolder) pasos.push('carpeta');
  pasos.push('mercurio');
  if (viejaInstalada) pasos.push('desinstalar');
  return pasos;
}

/** Copias automáticas de la carpeta semanal: las de antes se llamaban gymtracker_auto_…. */
export const PREFIJO_COPIA_AUTOMATICA = 'nemeus_auto_';
export function esCopiaAutomatica(nombre: string): boolean {
  return /^(nemeus|gymtracker)_auto_.*\.db$/.test(nombre);
}

/** Un error de lo nativo en una frase para el usuario. */
export function explicarError(err: unknown): string {
  const m = err instanceof Error ? err.message : String(err ?? '');
  if (/misma firma|SecurityException/i.test(m)) return 'La app vieja no se fía de esta: tienen que venir de la misma descarga (firmadas igual).';
  if (/no contesta|Unknown authority|Failed to find provider/i.test(m)) return 'La app vieja no contesta. Ábrela una vez, vuelve aquí y prueba otra vez.';
  if (/ya tiene entrenos/i.test(m)) return 'Nemeus ya tiene entrenos guardados, así que no se trae nada encima.';
  if (/no tiene datos/i.test(m)) return 'La app vieja no tiene datos que traer.';
  if (/ENOSPC|No space/i.test(m)) return 'No queda espacio en el móvil para la copia.';
  return m ? `No se ha podido traer: ${m}` : 'No se ha podido traer.';
}
