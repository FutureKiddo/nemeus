// Comparing progress photos (pure: no React Native imports, tested in scripts/test-eco.mjs).
//
// - «Fantasma»: the reference photo drawn translucent over the latest one, so posture, shoulders or
//   waist line up and the change is visible (tap cycles the ghost's strength).
// - The reference can be the first photo of that pose, the previous one, or the one closest to a
//   month before the latest.
// - If there are weigh-ins near both dates, the weight difference is shown too.

export interface FotoComparable {
  id: number;
  date: string; // YYYY-MM-DD
  pose: string | null;
}

export type Referencia = 'primera' | 'anterior' | 'mes';

export const REFERENCIA_ETIQUETA: Record<Referencia, string> = {
  primera: 'La primera',
  anterior: 'La anterior',
  mes: 'Hace un mes',
};

export const OPACIDADES = [0.35, 0.55, 0.75] as const;

/** The next ghost strength (cycles). */
export function siguienteOpacidad(actual: number): number {
  const i = OPACIDADES.findIndex((o) => Math.abs(o - actual) < 1e-6);
  return OPACIDADES[(i + 1) % OPACIDADES.length];
}

function dias(a: string, b: string): number {
  const ms = (s: string) => {
    const [y, m, d] = s.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((ms(b) - ms(a)) / 86400000);
}

/** The photos of one pose (or all), newest first. */
export function deLaPose<T extends FotoComparable>(fotos: T[], pose: string | 'todas'): T[] {
  return fotos
    .filter((f) => pose === 'todas' || f.pose === pose)
    .slice()
    .sort((a, b) => (a.date === b.date ? b.id - a.id : b.date.localeCompare(a.date)));
}

/** The pair to compare: the latest and the chosen reference (null if fewer than two photos). */
export function parejaPara<T extends FotoComparable>(fotos: T[], pose: string | 'todas', ref: Referencia): { antes: T; ahora: T } | null {
  const lista = deLaPose(fotos, pose);
  if (lista.length < 2) return null;
  const ahora = lista[0];
  const resto = lista.slice(1);
  let antes: T;
  if (ref === 'anterior') antes = resto[0];
  else if (ref === 'primera') antes = resto[resto.length - 1];
  else {
    // the one closest to 30 days before the latest
    antes = resto.reduce((mejor, f) => (Math.abs(dias(f.date, ahora.date) - 30) < Math.abs(dias(mejor.date, ahora.date) - 30) ? f : mejor), resto[0]);
  }
  return { antes, ahora };
}

/** Which references make sense (with two photos «anterior» and «primera» are the same one). */
export function referenciasDisponibles(fotos: FotoComparable[], pose: string | 'todas'): Referencia[] {
  const n = deLaPose(fotos, pose).length;
  if (n < 2) return [];
  if (n === 2) return ['anterior'];
  return ['anterior', 'mes', 'primera'];
}

/** The weigh-in closest to [fecha] within [margen] days, or null. */
export function pesoCerca(fecha: string, pesos: { date: string; weight: number }[], margen = 3): number | null {
  let mejor: { d: number; w: number } | null = null;
  for (const p of pesos) {
    const d = Math.abs(dias(p.date, fecha));
    if (d <= margen && (mejor == null || d < mejor.d)) mejor = { d, w: p.weight };
  }
  return mejor ? mejor.w : null;
}

/** «−2,1 kg», «+0,4 kg» or «mismo peso»; null if a weigh-in is missing. */
export function diferenciaPeso(antes: string, ahora: string, pesos: { date: string; weight: number }[]): string | null {
  const a = pesoCerca(antes, pesos);
  const b = pesoCerca(ahora, pesos);
  if (a == null || b == null) return null;
  const d = Math.round((b - a) * 10) / 10;
  if (d === 0) return 'mismo peso';
  return `${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(1).replace('.', ',')} kg`;
}

export function diasEntre(a: string, b: string): number {
  return Math.abs(dias(a, b));
}
