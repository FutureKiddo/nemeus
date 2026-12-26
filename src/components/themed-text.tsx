import { Platform, StyleSheet, Text, type TextProps, type TextStyle } from 'react-native';

import { fontFamilyForWeight } from '@/constants/fonts';
import { Fonts, ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useSettings } from '@/state/SettingsContext';

export type ThemedTextProps = TextProps & {
  type?: 'default' | 'title' | 'small' | 'smallBold' | 'subtitle' | 'link' | 'linkPrimary' | 'code';
  themeColor?: ThemeColor;
};

// Base sizes, kept in sync with the StyleSheet below — needed as plain numbers so the "texto
// grande" setting can scale them, since a StyleSheet.create() value can't be computed per-render.
const SIZE_BASE: Record<string, { fontSize: number; lineHeight: number }> = {
  default: { fontSize: 16, lineHeight: 24 },
  title: { fontSize: 48, lineHeight: 52 },
  small: { fontSize: 14, lineHeight: 20 },
  smallBold: { fontSize: 14, lineHeight: 20 },
  subtitle: { fontSize: 32, lineHeight: 44 },
  link: { fontSize: 14, lineHeight: 30 },
  linkPrimary: { fontSize: 14, lineHeight: 30 },
};

export function ThemedText({ style, type = 'default', themeColor, ...rest }: ThemedTextProps) {
  const theme = useTheme();
  const { textScale } = useSettings();
  const base = SIZE_BASE[type];
  const scaled = base && textScale !== 1 ? { fontSize: base.fontSize * textScale, lineHeight: base.lineHeight * textScale } : null;

  const composed = StyleSheet.flatten([
    { color: theme[themeColor ?? 'text'] },
    type === 'default' && styles.default,
    type === 'title' && styles.title,
    type === 'small' && styles.small,
    type === 'smallBold' && styles.smallBold,
    type === 'subtitle' && styles.subtitle,
    type === 'link' && styles.link,
    type === 'linkPrimary' && styles.linkPrimary,
    type === 'code' && styles.code,
    scaled,
    style,
  ]) as TextStyle;
  // The bundled fonts have one file per weight: pick it from fontWeight, in the current design's
  // fonts (see constants/fonts.ts and constants/disenos.ts). Titles use the design's display font
  // (Inter, Outfit, Anton or Bebas Neue in capitals, Space Grotesk) at the design's scale.
  let finalStyle: TextStyle;
  if (type === 'code') {
    finalStyle = composed;
  } else if ((type === 'title' || type === 'subtitle') && !composed.fontFamily) {
    const t = theme.diseno.titulo;
    const size = (composed.fontSize ?? 32) * t.escala;
    const line = composed.lineHeight ? composed.lineHeight * t.escala : undefined;
    finalStyle = {
      ...composed,
      fontFamily: theme.diseno.fuentes.titulo,
      fontWeight: undefined,
      fontSize: size,
      lineHeight: line,
      letterSpacing: composed.letterSpacing ?? t.espaciado,
      textTransform: t.mayusculas ? 'uppercase' : composed.textTransform,
    };
  } else {
    const family = composed.fontFamily ? undefined : fontFamilyForWeight(composed.fontWeight, theme.diseno.fuentes);
    finalStyle = family ? { ...composed, fontFamily: family, fontWeight: undefined } : composed;
  }

  return (
    <Text
      // Android's default "highQuality" line breaking can also clip the last characters.
      textBreakStrategy={Platform.OS === 'android' ? 'simple' : undefined}
      style={finalStyle}
      {...rest}
    />
  );
}

const styles = StyleSheet.create({
  small: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: 500,
  },
  smallBold: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: 700,
  },
  default: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: 500,
  },
  title: {
    fontSize: 48,
    fontWeight: 600,
    lineHeight: 52,
  },
  subtitle: {
    fontSize: 32,
    lineHeight: 44,
    fontWeight: 600,
  },
  link: {
    lineHeight: 30,
    fontSize: 14,
  },
  linkPrimary: {
    lineHeight: 30,
    fontSize: 14,
    color: '#3c87f7',
  },
  code: {
    fontFamily: Fonts.mono,
    fontWeight: Platform.select({ android: 700 }) ?? 500,
    fontSize: 12,
  },
});
