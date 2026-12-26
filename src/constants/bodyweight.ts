/**
 * Exercises done with your own body weight. Logging them doesn't ask for a weight (there's an
 * "añadir lastre" link for when you do hang a disc or hold a dumbbell), and their progress is read
 * in reps, not kg.
 */
const BODYWEIGHT_KEYS = new Set([
  'elevaciones_piernas',
  'rodillas_colgado',
  'dominadas',
  'fondos_paralelas',
  'fondos_banco',
  'flexiones',
  'hiperextensiones',
  'plancha',
  'plancha_lateral',
  'rueda_abdominal',
  'crunch',
  'burpees',
]);

export function isBodyweight(key: string): boolean {
  return BODYWEIGHT_KEYS.has(key);
}

/** A logged weight worth showing: 0 (or nothing) means "just my body", not "0 kg". */
export function hasWeight(w: number | null | undefined): w is number {
  return w != null && w > 0;
}
