import type { Ionicons } from '@expo/vector-icons';
import type { ImageSourcePropType } from 'react-native';

export const WARMUP_CARDIO = {
  label: 'Cinta',
  detail: '5 min a 4,5–5 km/h · inclinación 2–3%',
  durationSeconds: 300,
};

export interface WarmupMobilityStep {
  icon: keyof typeof Ionicons.glyphMap;
  text: string;
  image?: ImageSourcePropType;
}

/** Always included, regardless of which muscle groups the day trains — general joint prep. */
export const WARMUP_MOBILITY_BASE: WarmupMobilityStep[] = [
  {
    icon: 'sync',
    text: 'Hombros: 10 círculos hacia delante',
    image: require('../../assets/images/warmup/arm_circles.jpg'),
  },
  {
    icon: 'sync',
    text: 'Hombros: 10 círculos hacia atrás',
    image: require('../../assets/images/warmup/arm_circles.jpg'),
  },
  {
    icon: 'ellipse',
    text: '10 círculos de tobillo por lado',
    image: require('../../assets/images/warmup/ankle_circles.jpg'),
  },
];

export type MobilityCategory = 'upper' | 'lower' | 'core';

/** Extra movement added on top of the base list, picked by which muscle groups the day's
 * exercises actually train — a leg day gets hip/knee prep, a push/pull day gets more shoulder
 * and torso prep, instead of showing the exact same five movements for every single workout. */
export const WARMUP_MOBILITY_EXTRA: Record<MobilityCategory, WarmupMobilityStep[]> = {
  lower: [
    { icon: 'walk', text: '10 balanceos de pierna hacia delante y atrás, por lado' },
    { icon: 'body', text: '10 flexiones suaves de rodilla' },
    { icon: 'body', text: '10 sentadillas sin peso, bajando despacio' },
  ],
  upper: [
    { icon: 'body', text: '10 cruces de brazos' },
    { icon: 'sync', text: '10 círculos de muñeca por lado' },
  ],
  core: [{ icon: 'body', text: '10 giros de tronco suaves, de pie' }],
};

/** Buckets a raw muscle-group label (as stored on exercises, e.g. "Piernas (femoral)") into
 * one of the three mobility categories above. */
export function categorizeMobility(muscleGroup: string): MobilityCategory {
  const g = muscleGroup.toLowerCase();
  if (g.includes('pierna') || g.includes('glúteo') || g.includes('gluteo')) return 'lower';
  if (g.includes('abdomen') || g.includes('fuerza funcional')) return 'core';
  return 'upper';
}

/** The base list plus one category's worth of extra movement per distinct category present
 * among the day's muscle groups — e.g. a "Piernas + Hombros" day gets both lower and upper
 * extras, a pure push day only gets upper. Falls back to just the base list if nothing matches
 * (shouldn't happen for a real training day, but keeps this safe to call with an empty list). */
export function buildMobilitySteps(muscleGroups: string[]): WarmupMobilityStep[] {
  const categories = new Set(muscleGroups.map(categorizeMobility));
  const extra = Array.from(categories).flatMap((c) => WARMUP_MOBILITY_EXTRA[c]);
  return [...WARMUP_MOBILITY_BASE, ...extra];
}
