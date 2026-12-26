import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { ThemedText } from '@/components/themed-text';
import { METRIC_LABEL, RPE_OPTIONS } from '@/constants/rpe';
import { Spacing } from '@/constants/theme';
import type { Metric, Rpe } from '@/db/types';
import { useTheme } from '@/hooks/use-theme';
import { formatClock } from '@/utils/dates';

const SIZE = 208;
const STROKE = 10;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export type RingMode = 'idle' | 'resting' | 'working';

interface LoggingSet {
  metric: Metric;
  weightText: string;
  valueText: string;
  rpe: Rpe | null;
  onChangeWeight: (text: string) => void;
  onChangeValue: (text: string) => void;
  onChangeRpe: (rpe: Rpe | null) => void;
}

interface ActiveSetRingProps {
  exerciseName: string;
  setLabel: string;
  mode: RingMode;
  remainingSeconds: number;
  totalSeconds: number;
  elapsedSeconds: number;
  onPress: () => void;
  onOpenGuide: () => void;
  /** Fields for the set you just finished — shown only while resting, right when you have a spare moment. */
  loggingSet?: LoggingSet | null;
}

export function ActiveSetRing({
  exerciseName,
  setLabel,
  mode,
  remainingSeconds,
  totalSeconds,
  elapsedSeconds,
  onPress,
  onOpenGuide,
  loggingSet,
}: ActiveSetRingProps) {
  const theme = useTheme();

  const progress = mode === 'resting' && totalSeconds > 0 ? Math.min(1, remainingSeconds / totalSeconds) : 1;
  const offset = CIRCUMFERENCE * (1 - progress);

  const centerLabel = mode === 'resting' ? 'DESCANSO' : mode === 'working' ? 'SERIE EN CURSO' : 'TIEMPO ACTUAL';
  const centerTime =
    mode === 'resting' ? formatClock(remainingSeconds) : mode === 'working' ? formatClock(elapsedSeconds) : '0:00';
  const buttonLabel = mode === 'resting' ? 'Saltar descanso' : 'Terminar serie';
  const metricInfo = loggingSet ? METRIC_LABEL[loggingSet.metric] : null;

  return (
    <View style={styles.wrap}>
      <View style={styles.ringBox}>
        <Svg width={SIZE} height={SIZE}>
          <Circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={RADIUS}
            stroke={theme.backgroundSelected}
            strokeWidth={STROKE}
            fill="none"
          />
          {mode !== 'idle' && (
            <Circle
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={RADIUS}
              stroke={mode === 'resting' ? theme.primary : theme.success}
              strokeWidth={STROKE}
              fill="none"
              strokeDasharray={`${CIRCUMFERENCE} ${CIRCUMFERENCE}`}
              strokeDashoffset={mode === 'resting' ? offset : 0}
              strokeLinecap="round"
              transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
            />
          )}
        </Svg>
        <View style={[styles.ringCenter, { pointerEvents: 'none' }]}>
          <ThemedText type="small" themeColor="textSecondary" style={styles.ringLabel} numberOfLines={1}>
            {centerLabel}
          </ThemedText>
          <ThemedText type="title" style={styles.ringTime} numberOfLines={1}>
            {centerTime}
          </ThemedText>
        </View>
      </View>

      <View style={[styles.infoRow, { backgroundColor: theme.backgroundElement }]}>
        <ThemedText type="smallBold" numberOfLines={1} style={styles.exerciseName}>
          {exerciseName}
        </ThemedText>
        <Pressable onPress={onOpenGuide} style={[styles.guideButton, { backgroundColor: theme.primary }]}>
          <Ionicons name="information-circle" size={13} color={theme.sobrePrimario} />
          <ThemedText type="small" themeColor="sobrePrimario">
            Explicación
          </ThemedText>
        </Pressable>
      </View>

      <ThemedText type="small" themeColor="textSecondary" style={styles.setLabelText}>
        {setLabel}
      </ThemedText>

      {loggingSet && metricInfo && (
        <View style={styles.loggingBox}>
          <View style={styles.inputsRow}>
            <View style={styles.inputCol}>
              <TextInput
                value={loggingSet.weightText}
                onChangeText={loggingSet.onChangeWeight}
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
                value={loggingSet.valueText}
                onChangeText={loggingSet.onChangeValue}
                placeholder={metricInfo.placeholder}
                placeholderTextColor={theme.textSecondary}
                keyboardType="decimal-pad"
                style={[styles.input, { color: theme.text, borderColor: theme.border }]}
              />
              <ThemedText type="small" themeColor="textSecondary">
                {metricInfo.unit}
              </ThemedText>
            </View>
          </View>

          <View style={styles.rpeRow}>
            {RPE_OPTIONS.map((opt) => (
              <Pressable
                key={opt.value}
                onPress={() => loggingSet.onChangeRpe(loggingSet.rpe === opt.value ? null : opt.value)}
                style={[
                  styles.rpeChip,
                  {
                    backgroundColor: loggingSet.rpe === opt.value ? theme.primarySoft : theme.backgroundElement,
                    borderColor: loggingSet.rpe === opt.value ? theme.primary : 'transparent',
                  },
                ]}>
                <ThemedText
                  type="small"
                  themeColor={loggingSet.rpe === opt.value ? 'primary' : 'textSecondary'}
                  style={styles.rpeChipText}>
                  {opt.label}
                </ThemedText>
              </Pressable>
            ))}
          </View>
        </View>
      )}

      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={buttonLabel}
        style={[styles.stopButton, { backgroundColor: theme.backgroundSelected }]}>
        <Ionicons name="square" size={22} color={theme.text} />
      </Pressable>
      <ThemedText type="small" themeColor="textSecondary">
        {buttonLabel}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    gap: 4,
    paddingVertical: Spacing.two,
  },
  ringBox: {
    width: SIZE,
    height: SIZE,
    marginBottom: Spacing.two,
  },
  ringCenter: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  ringLabel: {
    letterSpacing: 0.5,
  },
  ringTime: {
    fontSize: 40,
    lineHeight: 46,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderRadius: Spacing.three,
    paddingVertical: 8,
    paddingHorizontal: Spacing.three,
    width: '100%',
  },
  exerciseName: {
    flex: 1,
  },
  guideButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: Spacing.two,
    paddingVertical: 6,
    borderRadius: Spacing.four,
  },
  setLabelText: {
    marginTop: 4,
  },
  loggingBox: {
    width: '100%',
    gap: Spacing.two,
    marginTop: Spacing.two,
  },
  inputsRow: {
    flexDirection: 'row',
    gap: Spacing.three,
    justifyContent: 'center',
  },
  inputCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  input: {
    width: 64,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.two,
    paddingVertical: 8,
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
  rpeRow: {
    flexDirection: 'row',
    gap: 6,
  },
  rpeChip: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: Spacing.two,
    borderWidth: 1,
    alignItems: 'center',
  },
  rpeChipText: {
    fontSize: 11,
  },
  stopButton: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.three,
  },
});
