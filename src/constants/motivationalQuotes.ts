export const MOTIVATIONAL_QUOTES = [
  'La constancia le gana a la intensidad.',
  'No tienes que ser perfecto, solo tienes que aparecer.',
  'El peso de hoy es la técnica de mañana.',
  'Una serie más de las que ayer creías posibles.',
  'El descanso también es parte del entrenamiento.',
  'Progresar 1% cada semana es progresar mucho en un año.',
  'Nadie se arrepiente de haber entrenado.',
  'Compite contra quien eras la semana pasada.',
  'La disciplina pesa menos que el arrepentimiento.',
  'Cada repetición cuenta, aunque no se note hoy.',
  'Lo difícil de hoy es la fuerza de mañana.',
  'No cuentes los días, haz que los días cuenten.',
];

/** Same quote all day, changes daily — deterministic from the date so it doesn't flicker between
 * screens or re-renders within the same day. */
export function quoteForDate(dateISO: string): string {
  let hash = 0;
  for (let i = 0; i < dateISO.length; i++) hash = (hash * 31 + dateISO.charCodeAt(i)) >>> 0;
  return MOTIVATIONAL_QUOTES[hash % MOTIVATIONAL_QUOTES.length];
}
