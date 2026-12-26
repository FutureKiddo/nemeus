import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

interface StatTileProps {
  label: string;
  value: string;
  hint?: string;
  accent?: 'primary' | 'success' | 'default';
}

/**
 * Lines a tile caption may use: a single word gets one line and shrinks to fit, so a long word
 * never breaks in the middle ("constanci-a" with the large text sizes); longer captions get two.
 */
function captionLines(text: string): number {
  return text.trim().split(/\s+/).length === 1 ? 1 : 2;
}

export function StatTile({ label, value, hint, accent = 'default' }: StatTileProps) {
  const theme = useTheme();
  const valueColor = accent === 'primary' ? theme.primary : accent === 'success' ? theme.success : theme.text;

  return (
    <View style={[styles.tile, theme.tarjetaChica]}>
      {/* One line, shrinking if needed, so the numbers of side-by-side tiles stay aligned. */}
      <ThemedText type="small" themeColor="textSecondary" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
        {label}
      </ThemedText>
      <ThemedText type="subtitle" style={[styles.value, { color: valueColor }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </ThemedText>
      {hint ? (
        <ThemedText
          type="small"
          themeColor="textSecondary"
          numberOfLines={captionLines(hint)}
          adjustsFontSizeToFit
          minimumFontScale={0.7}>
          {hint}
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    flex: 1,
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: 2,
    // Three tiles share a row: a fixed minimum (it was 120) pushed the third one off-screen on
    // phones narrower than ~430dp, like the Galaxy A57.
    minWidth: 0,
  },
  value: {
    fontSize: 28,
    lineHeight: 32,
  },
});
