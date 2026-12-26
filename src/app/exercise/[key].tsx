import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';

import { LineChart } from '@/components/LineChart';
import { RpeDot } from '@/components/RpeDot';
import { hasWeight } from '@/constants/bodyweight';
import { ThemedStackScreen } from '@/components/ThemedStackScreen';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { EXERCISE_GUIDES } from '@/constants/exerciseGuides';
import { EXERCISE_IMAGES } from '@/constants/exerciseImages';
import { METRIC_LABEL, RPE_OPTIONS } from '@/constants/rpe';
import {
  type ExerciseHistorySession,
  getBestValueForExercise,
  getBestWeightForExercise,
  getExerciseByKey,
  getExerciseHistory,
} from '@/db/queries';
import type { Exercise } from '@/db/types';
import { useRestBarSpace } from '@/components/RestTimerBar';
import { useTheme } from '@/hooks/use-theme';
import { capitalize, formatHumanWithWeekday } from '@/utils/dates';
import { Spacing } from '@/constants/theme';


/** 69.5 → "69,5" */
function fmt(n: number): string {
  return String(Math.round(n * 100) / 100).replace('.', ',');
}

export default function ExerciseHistoryScreen() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const db = useSQLiteContext();
  const theme = useTheme();
  const restBarSpace = useRestBarSpace();
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [exercise, setExercise] = useState<Exercise | null>(null);
  const [history, setHistory] = useState<ExerciseHistorySession[]>([]);
  const [bestWeight, setBestWeight] = useState<number | null>(null);
  const [bestValue, setBestValue] = useState<number | null>(null);

  useEffect(() => {
    (async () => {
      const ex = await getExerciseByKey(db, key);
      if (!ex) {
        setLoading(false);
        return;
      }
      const [hist, bw, bv] = await Promise.all([
        getExerciseHistory(db, ex.id, 40),
        getBestWeightForExercise(db, ex.id),
        getBestValueForExercise(db, ex.id),
      ]);
      setExercise(ex);
      setHistory(hist);
      setBestWeight(bw);
      setBestValue(bv);
      setLoading(false);
    })().catch((err) => {
      console.warn('No se pudo cargar el historial del ejercicio', err);
      setLoading(false);
    });
  }, [db, key]);

  if (loading) {
    return (
      <ThemedView style={styles.centerFill}>
        <ActivityIndicator color={theme.primary} />
      </ThemedView>
    );
  }

  if (!exercise) {
    return (
      <ThemedView style={styles.centerFill}>
        <ThemedText themeColor="textSecondary">No se encontró el ejercicio.</ThemedText>
      </ThemedView>
    );
  }

  const metricInfo = METRIC_LABEL[exercise.metric];
  const topWeight = (s: ExerciseHistorySession) => Math.max(0, ...s.sets.filter((x) => !x.isDrop).map((x) => x.weight ?? 0));
  const topValue = (s: ExerciseHistorySession) => Math.max(0, ...s.sets.filter((x) => !x.isDrop).map((x) => x.value ?? 0));
  // With no weight logged at all (body-weight exercises) the chart follows the reps instead.
  const byReps = history.every((s) => topWeight(s) === 0);
  const chartValues = [...history].reverse().map(byReps ? topValue : topWeight);
  const firstWeighted = chartValues.find((v) => v > 0);
  const lastWeighted = [...chartValues].reverse().find((v) => v > 0);

  let bestSet: { weight: number; value: number | null; date: string } | null = null;
  const rpeCounts: Record<string, number> = { facil: 0, medio: 0, dificil: 0, casi_fallo: 0 };
  for (const session of history) {
    for (const s of session.sets) {
      if (hasWeight(s.weight) && (!bestSet || s.weight > bestSet.weight)) {
        bestSet = { weight: s.weight, value: s.value, date: session.date };
      }
      if (s.rpe) rpeCounts[s.rpe] = (rpeCounts[s.rpe] ?? 0) + 1;
    }
  }
  const totalRated = Object.values(rpeCounts).reduce((a, b) => a + b, 0);

  return (
    <ThemedView style={styles.fill}>
      <ThemedStackScreen options={{ title: exercise.name }} />
      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: Spacing.six + restBarSpace }]}>
        {EXERCISE_IMAGES[exercise.key] && (
          <Image
            source={EXERCISE_IMAGES[exercise.key]}
            style={styles.exampleImage}
            contentFit="cover"
            transition={150}
          />
        )}

        <ThemedText type="small" themeColor="textSecondary">
          {exercise.muscleGroup}
        </ThemedText>

        {EXERCISE_GUIDES[exercise.key] && (
          <View style={[styles.guideCard, theme.tarjeta]}>
            <ThemedText type="smallBold">Cómo hacerlo</ThemedText>
            <ThemedText type="small" themeColor="textSecondary" style={styles.guideDescription}>
              {EXERCISE_GUIDES[exercise.key].description}
            </ThemedText>
            <ThemedText type="smallBold" style={styles.tipsLabel}>
              Tips de técnica
            </ThemedText>
            {EXERCISE_GUIDES[exercise.key].tips.map((tip) => (
              <View key={tip} style={styles.tipRow}>
                <ThemedText type="small" themeColor="primary">
                  •
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary" style={styles.tipText}>
                  {tip}
                </ThemedText>
              </View>
            ))}
          </View>
        )}

        <View style={styles.recordsRow}>
          {hasWeight(bestWeight) && (
            <View style={[styles.recordCard, theme.tarjetaChica, { backgroundColor: theme.warningSoft, paddingHorizontal: Spacing.three }]}>
              <View style={styles.inlineRow}>
                <Ionicons name="trophy" size={14} color={theme.warning} />
                <ThemedText type="small" themeColor="warning">
                  Mejor peso
                </ThemedText>
              </View>
              <ThemedText type="subtitle">{fmt(bestWeight)} kg</ThemedText>
            </View>
          )}
          {bestValue != null && (
            <View style={[styles.recordCard, theme.tarjetaChica]}>
              <ThemedText type="small" themeColor="textSecondary">
                Mejor marca
              </ThemedText>
              <ThemedText type="subtitle">
                {fmt(bestValue)} {metricInfo.unit}
              </ThemedText>
            </View>
          )}
        </View>

        {bestSet && (
          <View style={styles.inlineRow}>
            <Ionicons name="ribbon-outline" size={15} color={theme.textSecondary} />
            <ThemedText type="small" themeColor="textSecondary" style={{ flex: 1 }}>
              Mejor serie: {fmt(bestSet.weight)} kg
              {bestSet.value != null ? ` × ${fmt(bestSet.value)}${metricInfo.unit ? ` ${metricInfo.unit}` : ''}` : ''} ·{' '}
              {formatHumanWithWeekday(bestSet.date)}
            </ThemedText>
          </View>
        )}

        {totalRated > 0 && (
          <View style={[styles.rpeSummaryCard, theme.tarjeta]}>
            <ThemedText type="small" themeColor="textSecondary" style={{ marginBottom: 4 }}>
              Cómo se ha sentido ({totalRated} series valoradas)
            </ThemedText>
            <View style={styles.rpeSummaryRow}>
              {RPE_OPTIONS.map((opt) => (
                <View key={opt.value} style={styles.rpeSummaryItem}>
                  <View style={styles.inlineRow}>
                    <RpeDot rpe={opt.value} size={10} />
                    <ThemedText type="smallBold">{rpeCounts[opt.value] ?? 0}</ThemedText>
                  </View>
                  <ThemedText type="small" themeColor="textSecondary">
                    {opt.label}
                  </ThemedText>
                </View>
              ))}
            </View>
          </View>
        )}

        {chartValues.length > 1 && (
          <View style={[styles.chartCard, theme.tarjeta]}>
            <ThemedText type="small" themeColor="textSecondary" style={{ marginBottom: Spacing.two }}>
              {byReps ? `Evolución (${metricInfo.unit || 'reps'} por serie, la mejor)` : 'Evolución del peso'}
            </ThemedText>
            <LineChart values={chartValues} color={theme.primary} height={100} />
            {!byReps && firstWeighted != null && lastWeighted != null && (
              <ThemedText type="small" themeColor="textSecondary" style={{ marginTop: Spacing.two }}>
                De {fmt(firstWeighted)} kg a {fmt(lastWeighted)} kg en {chartValues.length} sesiones
              </ThemedText>
            )}
          </View>
        )}

        <ThemedText type="smallBold" style={{ marginTop: Spacing.two }}>
          Historial de sesiones
        </ThemedText>

        {history.length === 0 ? (
          <ThemedText themeColor="textSecondary">Todavía no has registrado este ejercicio.</ThemedText>
        ) : (
          // Each session opens that day's full workout.
          history.map((session) => (
            <Pressable
              key={session.date}
              onPress={() => router.push(`/workout/summary/${session.date}?desde=historial`)}
              style={[styles.sessionCard, theme.tarjeta]}>
              <View style={styles.sessionHeader}>
                <ThemedText type="small" themeColor="textSecondary" style={{ flex: 1 }}>
                  {capitalize(formatHumanWithWeekday(session.date))}
                </ThemedText>
                <Ionicons name="chevron-forward" size={16} color={theme.textSecondary} />
              </View>
              <View style={styles.setsRow}>
                {session.sets.map((s) => {
                  const unit = exercise.metric !== 'reps' ? ` ${metricInfo.unit}` : !hasWeight(s.weight) ? ' reps' : '';
                  return (
                    <View
                      key={s.id}
                      style={[styles.setChip, { backgroundColor: s.isDrop ? theme.primarySoft : theme.backgroundSelected }]}>
                      {s.isDrop && <Ionicons name="trending-down" size={14} color={theme.primary} />}
                      <ThemedText type="small" style={{ fontWeight: '600' }}>
                        {hasWeight(s.weight) ? `${fmt(s.weight)} kg × ` : ''}
                        {s.value != null ? fmt(s.value) : '–'}
                        {unit}
                      </ThemedText>
                      {s.rpe && <RpeDot rpe={s.rpe} />}
                    </View>
                  );
                })}
              </View>
            </Pressable>
          ))
        )}
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  centerFill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  scroll: {
    padding: Spacing.four,
    gap: Spacing.three,
    paddingBottom: Spacing.six,
  },
  exampleImage: {
    width: '100%',
    height: 220,
    borderRadius: Spacing.three,
  },
  guideCard: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: 6,
  },
  guideDescription: {
    lineHeight: 19,
  },
  tipsLabel: {
    marginTop: 4,
  },
  tipRow: {
    flexDirection: 'row',
    gap: 6,
  },
  tipText: {
    flex: 1,
    lineHeight: 18,
  },
  recordsRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  recordCard: {
    flex: 1,
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: 2,
  },
  chartCard: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
  },
  rpeSummaryCard: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
  },
  rpeSummaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  rpeSummaryItem: {
    alignItems: 'center',
    gap: 2,
  },
  sessionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  sessionCard: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
  },
  setsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  setChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
});
