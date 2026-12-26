import { Anton_400Regular } from '@expo-google-fonts/anton/400Regular';
import { BarlowCondensed_500Medium } from '@expo-google-fonts/barlow-condensed/500Medium';
import { BarlowCondensed_600SemiBold } from '@expo-google-fonts/barlow-condensed/600SemiBold';
import { BarlowCondensed_700Bold } from '@expo-google-fonts/barlow-condensed/700Bold';
import { BarlowCondensed_800ExtraBold } from '@expo-google-fonts/barlow-condensed/800ExtraBold';
import { BebasNeue_400Regular } from '@expo-google-fonts/bebas-neue/400Regular';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { Inter_800ExtraBold } from '@expo-google-fonts/inter/800ExtraBold';
import { InterTight_700Bold } from '@expo-google-fonts/inter-tight/700Bold';
import { InterTight_800ExtraBold } from '@expo-google-fonts/inter-tight/800ExtraBold';
import { Outfit_400Regular } from '@expo-google-fonts/outfit/400Regular';
import { Outfit_500Medium } from '@expo-google-fonts/outfit/500Medium';
import { Outfit_600SemiBold } from '@expo-google-fonts/outfit/600SemiBold';
import { Outfit_700Bold } from '@expo-google-fonts/outfit/700Bold';
import { Outfit_800ExtraBold } from '@expo-google-fonts/outfit/800ExtraBold';
import { SpaceGrotesk_400Regular } from '@expo-google-fonts/space-grotesk/400Regular';
import { SpaceGrotesk_500Medium } from '@expo-google-fonts/space-grotesk/500Medium';
import { SpaceGrotesk_600SemiBold } from '@expo-google-fonts/space-grotesk/600SemiBold';
import { SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk/700Bold';
import { Platform } from 'react-native';

import type { Fuentes } from '@/constants/disenos';

// The app ships its own fonts instead of the phone's. On Samsung phones with a custom system font
// ("flipfont"), Android measured text with one typeface and drew it with a wider one, so the last
// letters got cut off ("Terminar" → "Termina"). With bundled fonts, measuring and drawing agree.
// Each design (constants/disenos.ts) uses its own: Inter + Inter Tight (Nemeus), Inter (Suizo), Outfit (Expresivo), Space Grotesk
// + Anton (Neón), Space Grotesk (Bento), Barlow Condensed + Bebas Neue (Revista).

export const APP_FONTS = {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_800ExtraBold,
  InterTight_700Bold,
  InterTight_800ExtraBold,
  Anton_400Regular,
  BebasNeue_400Regular,
  BarlowCondensed_500Medium,
  BarlowCondensed_600SemiBold,
  BarlowCondensed_700Bold,
  BarlowCondensed_800ExtraBold,
  Outfit_400Regular,
  Outfit_500Medium,
  Outfit_600SemiBold,
  Outfit_700Bold,
  Outfit_800ExtraBold,
  SpaceGrotesk_400Regular,
  SpaceGrotesk_500Medium,
  SpaceGrotesk_600SemiBold,
  SpaceGrotesk_700Bold,
};

const INTER: Omit<Fuentes, 'titulo'> = {
  400: 'Inter_400Regular',
  500: 'Inter_500Medium',
  600: 'Inter_600SemiBold',
  700: 'Inter_700Bold',
  800: 'Inter_800ExtraBold',
};

/**
 * Font family for a fontWeight, in the current design's fonts. Custom fonts on Android don't do
 * weights: each is its own file. On the web preview the same files are loaded by name too.
 */
export function fontFamilyForWeight(weight: string | number | undefined, fuentes: Omit<Fuentes, 'titulo'> = INTER): string | undefined {
  const w = typeof weight === 'number' ? weight : weight === 'bold' ? 700 : Number(weight) || 400;
  if (Platform.OS === 'web' && fuentes === INTER) return undefined;
  if (w >= 800) return fuentes[800];
  if (w >= 700) return fuentes[700];
  if (w >= 600) return fuentes[600];
  if (w >= 500) return fuentes[500];
  return fuentes[400];
}
