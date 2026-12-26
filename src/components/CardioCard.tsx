import { Ionicons } from '@expo/vector-icons';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { CARDIO_INFO } from '@/constants/cardio';
import { Spacing } from '@/constants/theme';
import { getOrCreateCardioSession, updateCardioSession } from '@/db/queries';
import type { CardioType } from '@/db/types';
import { useTheme } from '@/hooks/use-theme';

interface CardioCardProps {
  workoutId: number;
  type: CardioType;
}

export function CardioCard({ workoutId, type }: CardioCardProps) {
  const db = useSQLiteContext();
  const theme = useTheme();
  const info = CARDIO_INFO[type];

  const [sessionId, setSessionId] = useState<number | null>(null);
  const [minutesText, setMinutesText] = useState('');
  const [intervals, setIntervals] = useState(0);
  const [completed, setCompleted] = useState(false);

  useEffect(() => {
    (async () => {
      const session = await getOrCreateCardioSession(db, workoutId, type);
      setSessionId(session.id);
      setMinutesText(session.durationMinutes?.toString() ?? '');
      setIntervals(session.intervalsCompleted ?? 0);
      setCompleted(session.completed);
    })();
  }, [db, workoutId, type]);

  async function persist(patch: Partial<{ durationMinutes: number | null; intervalsCompleted: number | null; completed: boolean }>) {
    if (!sessionId) return;
    await updateCardioSession(db, sessionId, patch);
  }

  function handleMinutesChange(text: string) {
    setMinutesText(text);
    const parsed = text === '' ? null : parseFloat(text.replace(',', '.'));
    if (!Number.isNaN(parsed as number)) persist({ durationMinutes: parsed });
  }

  function handleToggleInterval(n: number) {
    const next = intervals === n ? n - 1 : n;
    setIntervals(next);
    persist({ intervalsCompleted: next });
  }

  function handleToggleCompleted() {
    const next = !completed;
    setCompleted(next);
    persist({ completed: next });
  }

  return (
    <View style={[styles.card, { borderColor: theme.border }, theme.tarjeta, theme.diseno.id === 'nemeus' && styles.sinBorde]}>
      <View style={styles.headerRow}>
        <View style={[styles.headerIcon, { backgroundColor: theme.primarySoft }]}>
          <Ionicons name="walk" size={16} color={theme.primary} />
        </View>
        <ThemedText type="smallBold" style={styles.headerTitle}>
          {info.title}
        </ThemedText>
        <View style={[styles.totalBadge, { backgroundColor: theme.backgroundSelected }]}>
          <Ionicons name="time-outline" size={12} color={theme.textSecondary} />
          <ThemedText type="small" themeColor="textSecondary">
            ≈ {info.totalMinutes} min
          </ThemedText>
        </View>
      </View>

      <View style={styles.phasesList}>
        {info.phases.map((phase, index) => (
          <View key={phase.label} style={styles.phaseRow}>
            <View style={styles.phaseIconCol}>
              <View style={[styles.phaseIcon, { backgroundColor: theme.primarySoft }]}>
                <Ionicons name={phase.icon} size={14} color={theme.primary} />
              </View>
              {index < info.phases.length - 1 && (
                <View style={[styles.phaseConnector, { backgroundColor: theme.border }]} />
              )}
            </View>
            <View style={styles.phaseTextCol}>
              <View style={styles.phaseLabelRow}>
                <ThemedText type="smallBold">{phase.label}</ThemedText>
                {phase.repeat && (
                  <View style={[styles.repeatBadge, { backgroundColor: theme.backgroundSelected }]}>
                    <ThemedText type="small" themeColor="primary">
                      × {phase.repeat}
                    </ThemedText>
                  </View>
                )}
              </View>
              <ThemedText type="small" themeColor="textSecondary" style={styles.phaseDetail}>
                {phase.detail}
              </ThemedText>
            </View>
          </View>
        ))}
      </View>

      {info.tip && (
        <View style={[styles.tipRow, { backgroundColor: theme.warningSoft }]}>
          <Ionicons name="bulb" size={14} color={theme.warning} />
          <ThemedText type="small" themeColor="textSecondary" style={styles.tipText}>
            {info.tip}
          </ThemedText>
        </View>
      )}

      {type === 'intervalos' && (
        <View style={styles.trackerBlock}>
          <ThemedText type="small" themeColor="textSecondary">
            Rondas completadas
          </ThemedText>
          <View style={styles.intervalsRow}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Pressable
                key={n}
                onPress={() => handleToggleInterval(n)}
                style={[
                  styles.intervalDot,
                  { backgroundColor: n <= intervals ? theme.primary : theme.backgroundSelected },
                ]}>
                <ThemedText type="small" themeColor={n <= intervals ? 'background' : 'textSecondary'}>
                  {n}
                </ThemedText>
              </Pressable>
            ))}
          </View>
        </View>
      )}

      <View style={styles.bottomRow}>
        <View style={styles.minutesCol}>
          <TextInput
            value={minutesText}
            onChangeText={handleMinutesChange}
            placeholder={`${info.totalMinutes}`}
            placeholderTextColor={theme.textSecondary}
            keyboardType="decimal-pad"
            style={[styles.input, { color: theme.text, borderColor: theme.border }]}
          />
          <ThemedText type="small" themeColor="textSecondary">
            minutos
          </ThemedText>
        </View>

        <Pressable
          onPress={handleToggleCompleted}
          style={[
            styles.completeButton,
            { backgroundColor: completed ? theme.success : theme.backgroundSelected },
          ]}>
          <Ionicons name="checkmark" size={16} color={completed ? theme.sobreExito : theme.textSecondary} />
          <ThemedText type="small" themeColor={completed ? 'background' : 'textSecondary'}>
            {completed ? 'Hecho' : 'Marcar hecho'}
          </ThemedText>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sinBorde: { borderWidth: 0 },
  card: {
    borderRadius: Spacing.three,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  headerIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    flex: 1,
  },
  totalBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: Spacing.two,
    paddingVertical: 4,
    borderRadius: Spacing.four,
  },
  phasesList: {
    marginTop: 2,
  },
  phaseRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  phaseIconCol: {
    alignItems: 'center',
    width: 26,
  },
  phaseIcon: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  phaseConnector: {
    width: 2,
    flex: 1,
    minHeight: 14,
    marginVertical: 2,
  },
  phaseTextCol: {
    flex: 1,
    paddingBottom: Spacing.two,
  },
  phaseLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  repeatBadge: {
    paddingHorizontal: 8,
    paddingVertical: 1,
    borderRadius: Spacing.four,
  },
  phaseDetail: {
    lineHeight: 19,
    marginTop: 1,
  },
  tipRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two,
    borderRadius: Spacing.two,
    padding: Spacing.two,
  },
  tipText: {
    flex: 1,
    lineHeight: 18,
  },
  trackerBlock: {
    gap: Spacing.two,
  },
  intervalsRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  intervalDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  minutesCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  input: {
    width: 60,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.two,
    paddingVertical: 8,
    fontSize: 16,
    fontWeight: '600',
  },
  completeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Spacing.four,
  },
});
