import type { Rpe } from '@/db/types';

export const RPE_OPTIONS: { value: Rpe; label: string }[] = [
  { value: 'facil', label: 'Fácil' },
  { value: 'medio', label: 'Medio' },
  { value: 'dificil', label: 'Difícil' },
  { value: 'casi_fallo', label: 'Casi al fallo' },
];

/** One colour per effort level, green (easy) to red (near failure). Same in light and dark mode. */
export const RPE_COLOR: Record<Rpe, string> = {
  facil: '#2FBF71',
  medio: '#E5B82E',
  dificil: '#F27A2E',
  casi_fallo: '#E5484D',
};

export const METRIC_LABEL: Record<string, { unit: string; placeholder: string; field: string }> = {
  reps: { unit: 'reps', placeholder: 'reps', field: 'Repeticiones' },
  seconds: { unit: 'seg', placeholder: 'seg', field: 'Segundos' },
  meters: { unit: 'm', placeholder: 'metros', field: 'Metros' },
};

export function formatTargetRange(metric: string, min: number, max: number, sets: number): string {
  const unit = metric === 'reps' ? '' : METRIC_LABEL[metric]?.unit ?? '';
  return `${sets}×${min}–${max}${unit ? ` ${unit}` : ''}`;
}

export function defaultRestSeconds(isBigLift: boolean): number {
  return isBigLift ? 150 : 90;
}

/** Scales the base rest time by how hard the set felt. */
export function adjustRestSeconds(baseSeconds: number, rpe: Rpe | null): number {
  switch (rpe) {
    case 'casi_fallo':
      return Math.round(baseSeconds * 1.3);
    case 'dificil':
      return Math.round(baseSeconds * 1.1);
    case 'facil':
      return Math.round(baseSeconds * 0.75);
    case 'medio':
    default:
      return baseSeconds;
  }
}

/** Extra rest added after the last set of an exercise, before moving to the next one. */
export const EXERCISE_TRANSITION_BUFFER_SECONDS = 45;
