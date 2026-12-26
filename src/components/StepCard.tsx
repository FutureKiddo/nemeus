import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

interface StepCardProps {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle: string;
  completed: boolean;
  onPress: () => void;
}

/** Warmup / cooldown row on the workout list — same shape as the exercise cards around it. */
export function StepCard({ icon, title, subtitle, completed, onPress }: StepCardProps) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        theme.tarjetaChica,
        {
          borderColor: completed ? theme.success : theme.border,
          opacity: pressed ? 0.8 : 1,
        },
        theme.diseno.id === 'nemeus' && styles.sinBorde,
      ]}>
      <View style={[styles.iconTile, { backgroundColor: completed ? theme.successSoft : theme.primarySoft }]}>
        <Ionicons name={completed ? 'checkmark' : icon} size={26} color={completed ? theme.success : theme.primary} />
      </View>
      <View style={styles.text}>
        <ThemedText type="smallBold" style={completed ? { color: theme.textSecondary } : undefined}>
          {title}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {completed ? 'Hecho' : subtitle}
        </ThemedText>
      </View>
      {completed ? (
        <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} />
      ) : (
        <View style={[styles.startButton, { backgroundColor: theme.primary }]}>
          <ThemedText type="smallBold" style={{ color: theme.sobrePrimario }}>
            Empezar
          </ThemedText>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sinBorde: { borderWidth: 0 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    borderRadius: Spacing.three,
    borderWidth: 1,
    padding: Spacing.two + 2,
  },
  iconTile: { width: 56, height: 56, borderRadius: Spacing.two + 2, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 2 },
  startButton: { paddingHorizontal: Spacing.three, paddingVertical: 8, borderRadius: Spacing.four },
});
