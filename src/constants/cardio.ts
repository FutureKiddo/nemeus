import type { Ionicons } from '@expo/vector-icons';
import type { CardioType } from '@/db/types';

export interface CardioPhase {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  detail: string;
  repeat?: number;
}

export const CARDIO_INFO: Record<
  CardioType,
  { title: string; totalMinutes: number; phases: CardioPhase[]; tip?: string }
> = {
  suave: {
    title: 'Cardio suave',
    totalMinutes: 18,
    phases: [
      {
        icon: 'walk',
        label: 'Caminar',
        detail: '15–20 min a 5–5,5 km/h · inclinación 2–4%',
      },
    ],
  },
  intervalos: {
    title: 'Intervalos',
    totalMinutes: 25,
    phases: [
      { icon: 'walk', label: 'Calentar', detail: '5 min caminando a 5 km/h' },
      {
        icon: 'flash',
        label: 'Ronda',
        detail: '1 min corriendo a 8,5–9 km/h + 2 min caminando a 5 km/h',
        repeat: 5,
      },
      { icon: 'leaf', label: 'Enfriar', detail: '5 min caminando suave' },
    ],
    tip: 'Si un día 9 km/h es demasiado, baja a 8–8,5.',
  },
  opcional: {
    title: 'Cardio opcional',
    totalMinutes: 18,
    phases: [
      { icon: 'walk', label: 'Base', detail: '5 min caminando a 5 km/h' },
      {
        icon: 'flash',
        label: 'Ronda (opcional)',
        detail: '1–2 min a 8,5–9 km/h + 2 min a 5 km/h · repite según tu estado',
      },
    ],
    tip: 'Si vienes destruido de piernas, simplemente camina.',
  },
};
