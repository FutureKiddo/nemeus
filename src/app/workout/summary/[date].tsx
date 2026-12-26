import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { IconCircle } from '@/components/IconCircle';
import { hasWeight } from '@/constants/bodyweight';
import { RpeDot, RpeLegend } from '@/components/RpeDot';
import { StatTile } from '@/components/StatTile';
import { ThemedStackScreen } from '@/components/ThemedStackScreen';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import {
  getCardioSession,
  getExerciseHistory,
  getRecentPRs,
  getRoutineForDate,
  getWorkoutByDate,
  getWorkoutSummaryExercises,
  type WorkoutSummaryExercise,
} from '@/db/queries';
import type { Workout } from '@/db/types';
import { useRestBarSpace } from '@/components/RestTimerBar';
import { useTheme } from '@/hooks/use-theme';
import { capitalize, formatDuration, formatHumanWithWeekday } from '@/utils/dates';

interface Comparison {
  exerciseName: string;
  delta: number;
  unit: string;
  /** What changed: the heaviest weight ("peso") or the reps/time added up ("total"). */
  kind: 'peso' | 'total';
}

interface DayRecord {
  exerciseName: string;
  weight: number;
  value: number | null;
}

const UNIT: Record<string, string> = { reps: 'reps', seconds: 's', meters: 'm' };

function fmt(n: number) {
  return String(Math.round(n * 10) / 10).replace('.', ',');
}

export default function WorkoutSummaryScreen() {
  const { date, desde } = useLocalSearchParams<{ date: string; desde?: string }>();
  const db = useSQLiteContext();
  const theme = useTheme();
  const restBarSpace = useRestBarSpace();
  const router = useRouter();
  // Opened right after pressing "Finalizar": no way back into the finished workout by swiping.
  // Opened from Historial/Inicio to look back at a day: a normal screen with a back button.
  const browsing = desde === 'historial' || desde === 'inicio';

  const [loading, setLoading] = useState(true);
  const [workout, setWorkout] = useState<Workout | null>(null);
  const [dayTitle, setDayTitle] = useState<string | null>(null);
  const [exercises, setExercises] = useState<WorkoutSummaryExercise[]>([]);
  const [tonnage, setTonnage] = useState(0);
  const [cardioDone, setCardioDone] = useState<{ minutes: number | null } | null>(null);
  const [comparisons, setComparisons] = useState<Comparison[]>([]);
  const [records, setRecords] = useState<DayRecord[]>([]);

  useEffect(() => {
    (async () => {
      const w = await getWorkoutByDate(db, date);
      setWorkout(w);
      if (!w) {
        setLoading(false);
        return;
      }
      const routine = await getRoutineForDate(db, date);
      setDayTitle(routine?.day.title ?? null);

      const summary = await getWorkoutSummaryExercises(db, w.id);
      setExercises(summary);
      setTonnage(
        summary.reduce((acc, e) => {
          if (e.metric !== 'reps') return acc;
          return acc + e.completedSets.reduce((s, set) => s + (set.weight ?? 0) * (set.value ?? 0), 0);
        }, 0)
      );

      const cardio = await getCardioSession(db, w.id);
      if (cardio && cardio.completed) setCardioDone({ minutes: cardio.durationMinutes });

      // This day against the session right before it — not simply the two latest sessions,
      // which would be wrong when looking back at an older day.
      const comps: Comparison[] = [];
      for (const ex of summary) {
        const history = await getExerciseHistory(db, ex.exerciseId, 60);
        const index = history.findIndex((h) => h.date === date);
        if (index < 0 || index + 1 >= history.length) continue;
        type S = { value: number | null; weight: number | null; isDrop: boolean };
        const work = (sets: S[]) => sets.filter((s) => !s.isDrop);
        const total = (sets: S[]) => work(sets).reduce((sum, s) => sum + (s.value ?? 0), 0);
        const top = (sets: S[]) => Math.max(0, ...work(sets).map((s) => s.weight ?? 0));
        // Moving up in weight is progress even with the same reps, so that's looked at first.
        const weightDelta = top(history[index].sets) - top(history[index + 1].sets);
        if (weightDelta !== 0 && top(history[index + 1].sets) > 0) {
          comps.push({ exerciseName: ex.exerciseName, delta: weightDelta, unit: 'kg', kind: 'peso' });
          continue;
        }
        const delta = total(history[index].sets) - total(history[index + 1].sets);
        if (delta === 0) continue;
        comps.push({ exerciseName: ex.exerciseName, delta, unit: UNIT[ex.metric] ?? '', kind: 'total' });
      }
      comps.sort((a, b) => (a.delta > 0 ? 0 : 1) - (b.delta > 0 ? 0 : 1) || Math.abs(b.delta) - Math.abs(a.delta));
      setComparisons(comps.slice(0, 5));

      // Weight records set on this very day (one per exercise, the heaviest).
      const prs = (await getRecentPRs(db, date, 100)).filter((r) => r.date === date);
      const best = new Map<number, DayRecord>();
      for (const r of prs) {
        const prev = best.get(r.exerciseId);
        if (!prev || r.weight > prev.weight) best.set(r.exerciseId, { exerciseName: r.exerciseName, weight: r.weight, value: r.value });
      }
      setRecords([...best.values()]);

      setLoading(false);
    })().catch((err) => {
      console.warn('No se pudo cargar el resumen', err);
      setLoading(false);
    });
  }, [db, date]);

  if (loading) {
    return (
      <ThemedView style={styles.centerFill}>
        <ActivityIndicator color={theme.primary} />
      </ThemedView>
    );
  }

  const setCount = exercises.reduce((acc, e) => acc + e.completedSets.filter((s) => !s.isDrop).length, 0);
  const finished = workout?.status === 'completed';

  return (
    <ThemedView style={styles.fill}>
      <ThemedStackScreen
        options={{
          title: browsing ? 'Entrenamiento' : 'Resumen',
          headerBackVisible: browsing,
          gestureEnabled: browsing,
        }}
      />
      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: Spacing.six + restBarSpace }]}>
        <View style={styles.hero}>
          <IconCircle
            name={finished ? 'barbell' : 'create-outline'}
            color={theme.primary}
            background={theme.primarySoft}
            size={64}
            style={{ marginBottom: Spacing.one }}
          />
          <ThemedText type="title" style={styles.heroTitle}>
            {dayTitle ?? (finished ? 'Entrenamiento completado' : 'Entrenamiento')}
          </ThemedText>
          <ThemedText themeColor="textSecondary">{capitalize(formatHumanWithWeekday(date))}</ThemedText>
        </View>

        <View style={styles.statsGrid}>
          <StatTile label="Ejercicios" value={`${exercises.length}`} accent="primary" />
          <StatTile label="Series" value={`${setCount}`} />
          <StatTile label="Duración" value={workout?.durationSeconds ? formatDuration(workout.durationSeconds) : '—'} />
        </View>

        {tonnage > 0 && (
          <View style={[styles.card, theme.tarjeta]}>
            <ThemedText type="small" themeColor="textSecondary">
              Peso total movido
            </ThemedText>
            <ThemedText type="subtitle" style={styles.big}>
              {Math.round(tonnage).toLocaleString('es-ES')} kg
            </ThemedText>
          </View>
        )}

        {cardioDone && (
          <View style={[styles.card, theme.tarjeta]}>
            <View style={styles.row}>
              <Ionicons name="walk" size={18} color={theme.primary} />
              <ThemedText type="smallBold">Cardio completado</ThemedText>
            </View>
            {cardioDone.minutes != null && <ThemedText themeColor="textSecondary">{cardioDone.minutes} minutos</ThemedText>}
          </View>
        )}

        {records.length > 0 && (
          <View style={[styles.card, { backgroundColor: theme.warningSoft }]}>
            <View style={[styles.row, { marginBottom: Spacing.one }]}>
              <Ionicons name="trophy" size={16} color={theme.warning} />
              <ThemedText type="smallBold" themeColor="warning">
                {records.length === 1 ? 'Récord de peso hoy' : `${records.length} récords de peso hoy`}
              </ThemedText>
            </View>
            {records.map((r) => (
              <View key={r.exerciseName} style={styles.comparisonRow}>
                <ThemedText type="small" style={{ flex: 1 }}>
                  {r.exerciseName}
                </ThemedText>
                <ThemedText type="smallBold" themeColor="warning">
                  {fmt(r.weight)} kg{r.value != null ? ` × ${fmt(r.value)}` : ''}
                </ThemedText>
              </View>
            ))}
          </View>
        )}

        {comparisons.length > 0 && (
          <View style={[styles.card, theme.tarjeta]}>
            <ThemedText type="smallBold" style={{ marginBottom: Spacing.two }}>
              Comparado con la sesión anterior
            </ThemedText>
            {comparisons.map((c) => (
              <View key={c.exerciseName} style={styles.comparisonRow}>
                <ThemedText type="small" style={{ flex: 1 }}>
                  {c.exerciseName}
                </ThemedText>
                <ThemedText type="smallBold" themeColor={c.delta > 0 ? 'success' : 'textSecondary'}>
                  {c.delta > 0 ? '+' : ''}
                  {fmt(c.delta)} {c.unit === 'reps' && Math.abs(c.delta) === 1 ? 'rep' : c.unit}
                  {c.kind === 'peso' ? ' de peso' : ''}
                </ThemedText>
              </View>
            ))}
          </View>
        )}

        {exercises.length > 0 && (
          <View style={[styles.card, theme.tarjeta]}>
            <ThemedText type="smallBold">Lo que hiciste</ThemedText>
            {exercises.some((e) => e.completedSets.some((s) => s.rpe)) && <RpeLegend />}
            {exercises.map((ex, i) => (
              <View key={ex.exerciseId} style={[styles.exerciseBlock, i > 0 && { borderTopColor: theme.border, borderTopWidth: StyleSheet.hairlineWidth }]}>
                <ThemedText type="smallBold">{ex.exerciseName}</ThemedText>
                <View style={styles.setsWrap}>
                  {ex.completedSets.map((s) => {
                    const unit = ex.metric !== 'reps' ? ` ${UNIT[ex.metric]}` : !hasWeight(s.weight) ? ' reps' : '';
                    const text = `${hasWeight(s.weight) ? `${fmt(s.weight)} kg × ` : ''}${s.value != null ? fmt(s.value) : '–'}${unit}`;
                    return (
                      <View
                        key={s.id}
                        style={[styles.setPill, { backgroundColor: s.isDrop ? theme.primarySoft : theme.backgroundSelected }]}>
                        {s.isDrop && <Ionicons name="trending-down" size={14} color={theme.primary} />}
                        <ThemedText type="small" style={{ fontWeight: '600' }}>
                          {text}
                        </ThemedText>
                        {s.rpe && <RpeDot rpe={s.rpe} />}
                      </View>
                    );
                  })}
                </View>
              </View>
            ))}
          </View>
        )}

        {workout?.notes ? (
          <View style={[styles.card, theme.tarjeta]}>
            <ThemedText type="smallBold">Notas</ThemedText>
            <ThemedText themeColor="textSecondary">{workout.notes}</ThemedText>
          </View>
        ) : null}

        {!browsing && (
          <ThemedText style={styles.footerNote} themeColor="textSecondary">
            Buen trabajo. Nos vemos en la próxima sesión.
          </ThemedText>
        )}

        {browsing ? (
          <Pressable
            onPress={() => router.push(`/workout/${date}`)}
            style={[styles.secondaryButton, { borderColor: theme.border }]}>
            <Ionicons name="create-outline" size={18} color={theme.text} />
            <ThemedText type="smallBold">Editar este entrenamiento</ThemedText>
          </Pressable>
        ) : (
          <Pressable onPress={() => router.replace('/')} style={[styles.doneButton, { backgroundColor: theme.primary }]}>
            <ThemedText type="smallBold" themeColor="sobrePrimario">
              Volver al inicio
            </ThemedText>
          </Pressable>
        )}
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  centerFill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  scroll: { padding: Spacing.four, gap: Spacing.three, paddingBottom: Spacing.six },
  hero: { alignItems: 'center', gap: 4, marginBottom: Spacing.two },
  heroTitle: { fontSize: 26, lineHeight: 32, textAlign: 'center' },
  statsGrid: { flexDirection: 'row', gap: Spacing.two },
  card: { borderRadius: Spacing.three, padding: Spacing.three, gap: 4 },
  big: { fontSize: 28, lineHeight: 34 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  comparisonRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4, gap: Spacing.two },
  exerciseBlock: { paddingVertical: Spacing.two, gap: 6 },
  setsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  setPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  footerNote: { textAlign: 'center', marginTop: Spacing.two },
  doneButton: { paddingVertical: Spacing.four, borderRadius: Spacing.three, alignItems: 'center' },
  secondaryButton: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.three,
    borderRadius: Spacing.three,
    borderWidth: 1,
  },
});
