import type { Ionicons } from '@expo/vector-icons';

export interface CooldownStretchStep {
  icon: keyof typeof Ionicons.glyphMap;
  text: string;
  seconds: number;
}

export const COOLDOWN_STRETCHES: CooldownStretchStep[] = [
  { icon: 'body', text: 'Estiramiento de cuádriceps, 20s por pierna', seconds: 40 },
  { icon: 'body', text: 'Estiramiento de isquiotibiales, 20s por pierna', seconds: 40 },
  { icon: 'body', text: 'Estiramiento de pecho en marco de puerta, 20s por lado', seconds: 40 },
  { icon: 'body', text: 'Estiramiento de espalda (gato-camello), 30s', seconds: 30 },
  { icon: 'body', text: 'Respiración profunda de pie, 30s', seconds: 30 },
];
