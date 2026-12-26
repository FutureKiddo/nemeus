import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { METRIC_LABEL, RPE_OPTIONS } from '@/constants/rpe';
import { Spacing } from '@/constants/theme';
import type { Metric, Rpe } from '@/db/types';
import { useTheme } from '@/hooks/use-theme';

interface SetRowProps {
  label: string;
  metric: Metric;
  weightText: string;
  valueText: string;
  rpe: Rpe | null;
  completed: boolean;
  isPR: boolean;
  isWarmup?: boolean;
  onChangeWeight: (text: string) => void;
  onChangeValue: (text: string) => void;
  onChangeRpe: (rpe: Rpe | null) => void;
  onToggleComplete: () => void;
  onDelete?: () => void;
}

export function SetRow({
  label,
  metric,
  weightText,
  valueText,
  rpe,
  completed,
  isPR,
  isWarmup,
  onChangeWeight,
  onChangeValue,
  onChangeRpe,
  onToggleComplete,
  onDelete,
}: SetRowProps) {
  const theme = useTheme();
  const metricInfo = METRIC_LABEL[metric];

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: completed ? theme.successSoft : theme.background,
          borderColor: theme.border,
        },
      ]}>
      <View style={styles.topRow}>
        <View style={styles.labelCol}>
          <ThemedText type="smallBold">{label}</ThemedText>
          {isPR && <Ionicons name="trophy" size={14} color={theme.warning} style={{ marginTop: 2 }} />}
        </View>

        <View style={styles.inputCol}>
          <TextInput
            value={weightText}
            onChangeText={onChangeWeight}
            placeholder="kg"
            placeholderTextColor={theme.textSecondary}
            keyboardType="decimal-pad"
            style={[styles.input, { color: theme.text, borderColor: theme.border }]}
          />
          <ThemedText type="small" themeColor="textSecondary">
            kg
          </ThemedText>
        </View>

        <View style={styles.inputCol}>
          <TextInput
            value={valueText}
            onChangeText={onChangeValue}
            placeholder={metricInfo.placeholder}
            placeholderTextColor={theme.textSecondary}
            keyboardType="decimal-pad"
            style={[styles.input, { color: theme.text, borderColor: theme.border }]}
          />
          <ThemedText type="small" themeColor="textSecondary">
            {metricInfo.unit}
          </ThemedText>
        </View>

        <Pressable
          onPress={onToggleComplete}
          style={[
            styles.checkButton,
            {
              backgroundColor: completed ? theme.success : theme.backgroundSelected,
            },
          ]}>
          <Ionicons name="checkmark" size={20} color={completed ? theme.sobreExito : theme.textSecondary} />
        </Pressable>

        {isWarmup && onDelete && (
          <Pressable onPress={onDelete} hitSlop={4} style={styles.deleteButton}>
            <Ionicons name="close" size={16} color={theme.textSecondary} />
          </Pressable>
        )}
      </View>

      {!isWarmup && (
        <View style={styles.rpeRow}>
          {RPE_OPTIONS.map((opt) => (
            <Pressable
              key={opt.value}
              onPress={() => onChangeRpe(rpe === opt.value ? null : opt.value)}
              style={[
                styles.rpeChip,
                {
                  backgroundColor: rpe === opt.value ? theme.primarySoft : theme.backgroundElement,
                  borderColor: rpe === opt.value ? theme.primary : 'transparent',
                },
              ]}>
              <ThemedText
                type="small"
                themeColor={rpe === opt.value ? 'primary' : 'textSecondary'}
                style={styles.rpeChipText}>
                {opt.label}
              </ThemedText>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: Spacing.three,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.two,
    gap: Spacing.two,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  labelCol: {
    width: 46,
  },
  inputCol: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  input: {
    flex: 1,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.two,
    paddingVertical: 8,
    fontSize: 16,
    fontWeight: '600',
    minWidth: 44,
  },
  checkButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteButton: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rpeRow: {
    flexDirection: 'row',
    gap: 6,
  },
  rpeChip: {
    flex: 1,
    paddingVertical: 5,
    borderRadius: Spacing.two,
    borderWidth: 1,
    alignItems: 'center',
  },
  rpeChipText: {
    fontSize: 11,
  },
});
