import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ProgressBar } from '@/components/ProgressBar';
import { RoutinePickerModal } from '@/components/RoutinePickerModal';
import { CabeceraInicio, CifrasInicio } from '@/components/InicioDiseno';
import { Entrada } from '@/components/Movimiento';
import { AtajosNemeus, HeroNemeus, SeccionesNemeus, SemanaNemeus } from '@/components/nemeus/InicioNemeus';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { WeekStrip } from '@/components/WeekStrip';
import { formatTargetRange } from '@/constants/rpe';
import { Spacing } from '@/constants/theme';
import { quoteForDate } from '@/constants/motivationalQuotes';
import {
  getAllWorkouts,
  getCardioSession,
  getOrCreateCardioSession,
  getOrCreateWorkout,
  getRoutineForDate,
  getSetting,
  getWeekWorkouts,
  getWorkoutByDate,
  getWorkoutExerciseCompletion,
  listBodyWeights,
  listRoutineDays,
  markDayStatus,
  reopenDay,
  setSetting,
  setWorkoutRoutine,
  updateCardioSession,
  type RoutineDayWithExercises,
} from '@/db/queries';
import type { BodyWeightEntry, CardioSession, Workout } from '@/db/types';
import { useTheme } from '@/hooks/use-theme';
import { IconCircle } from '@/components/IconCircle';
import { useRestBarSpace } from '@/components/RestTimerBar';
import { syncWidget } from '@/state/widgetSync';
import { cancelWorkoutNotification, syncWorkoutNotification } from '@/state/workoutNotification';
import { isPlannedDay } from '@/state/trainingSchedule';
import { sonar } from '@/utils/sonidosUi';
import { computeMonthStats, computeStreaks } from '@/utils/streaks';
import {
  addDays,
  capitalize,
  formatDuration,
  formatHuman,
  formatHumanWithWeekday,
  MONTH_NAMES_ES,
  parseISODate,
  todayISO,
  WEEKDAY_LABELS_ES,
  weekdayOf,
} from '@/utils/dates';

const CONSEJOS_REMINDER_DAYS = 30;
const WEIGHT_REMINDER_DAYS = 7;
const MONTH_SUMMARY_WINDOW_DAYS = 5;
const PREVIEW_EXERCISES = 5;

const EXCUSE_LABELS: Record<string, string> = {
  descanso: 'Hoy toca descansar',
  enfermedad: 'Marcado por enfermedad',
  viaje: 'Marcado como viaje',
  personal: 'Marcado por motivo personal',
};

/** «ayer», «hace 5 días», «hace 3 semanas». */
function haceDias(date: string, hoy: string): string {
  const n = Math.round((parseISODate(hoy).getTime() - parseISODate(date).getTime()) / 86400000);
  return n <= 1 ? 'ayer' : n < 14 ? `hace ${n} días` : `hace ${Math.round(n / 7)} semanas`;
}

function greeting(): string {
  const h = new Date().getHours();
  if (h < 6) return 'Buenas noches';
  if (h < 14) return 'Buenos días';
  if (h < 21) return 'Buenas tardes';
  return 'Buenas noches';
}

export default function HomeScreen() {
  const db = useSQLiteContext();
  const theme = useTheme();
  const restBarSpace = useRestBarSpace();
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [workout, setWorkout] = useState<Workout | null>(null);
  const [routine, setRoutine] = useState<RoutineDayWithExercises | null>(null);
  const [completion, setCompletion] = useState<Map<number, number>>(new Map());
  const [streak, setStreak] = useState({ current: 0, best: 0 });
  const [monthPct, setMonthPct] = useState(0);
  const [week, setWeek] = useState<{ monday: string; workouts: Workout[] } | null>(null);
  const [consejosOverdue, setConsejosOverdue] = useState(false);
  // null = up to date; 'nunca' = no weight logged yet; 'atrasado' = last one is too old.
  const [weightOverdue, setWeightOverdue] = useState<null | 'nunca' | 'atrasado'>(null);
  const [monthSummary, setMonthSummary] = useState<{
    monthLabel: string;
    monthKey: string;
    completed: number;
    percentage: number;
  } | null>(null);
  const [lastWeight, setLastWeight] = useState<BodyWeightEntry | null>(null);
  const [weekendCardio, setWeekendCardio] = useState<CardioSession | null>(null);
  const [cardioFormOpen, setCardioFormOpen] = useState(false);
  const [cardioMinutesText, setCardioMinutesText] = useState('');
  const [savingCardio, setSavingCardio] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  // Para Nemeus: el nombre de cada rutina (por id y por día del plan) y el último entreno hecho.
  const [rutinas, setRutinas] = useState<{ porId: Map<number, string>; porDia: Map<number, string> }>({
    porId: new Map(),
    porDia: new Map(),
  });
  const [ultimo, setUltimo] = useState<{ date: string; routineDayId: number | null } | null>(null);
  const [hechosAntes, setHechosAntes] = useState<Workout[]>([]);

  // En una plantilla: así el compilador de React sabe que es un texto (no un objeto que se pueda cambiar).
  const today = `${todayISO()}`;
  const wd = weekdayOf(today);
  // A rest day of the plan: Saturday/Sunday by default, or whichever days have no routine.
  const isWeekend = !isPlannedDay(today);
  const isSatSun = wd === 0 || wd === 6;

  const load = useCallback(async () => {
    const all = await getAllWorkouts(db);
    setStreak(computeStreaks(all));
    setWeek(await getWeekWorkouts(db, today));
    const dias = await listRoutineDays(db, { includeUnassigned: true });
    setRutinas({
      porId: new Map(dias.map((d) => [d.id, d.title])),
      porDia: new Map(dias.filter((d) => d.weekday >= 0).map((d) => [d.weekday, d.title])),
    });
    // getAllWorkouts viene por fecha, de más antiguo a más nuevo: se recorre al revés.
    const hechos: Workout[] = [];
    for (let k = all.length - 1; k >= 0; k--) {
      const x = all[k];
      if (x.status === 'completed' && x.routineDayId != null && x.date < todayISO()) hechos.push(x);
    }
    setUltimo(hechos.length > 0 ? { date: hechos[0].date, routineDayId: hechos[0].routineDayId } : null);
    setHechosAntes(hechos);

    const lastConsejosView = await getSetting(db, 'lastConsejosView');
    setConsejosOverdue(
      !lastConsejosView ||
        (Date.now() - parseISODate(lastConsejosView).getTime()) / 86400000 > CONSEJOS_REMINDER_DAYS
    );

    const lastWeights = await listBodyWeights(db, 1);
    const lastWeightDate = lastWeights[0]?.date;
    setLastWeight(lastWeights[0] ?? null);
    setWeightOverdue(
      !lastWeightDate
        ? 'nunca'
        : (Date.now() - parseISODate(lastWeightDate).getTime()) / 86400000 > WEIGHT_REMINDER_DAYS
          ? 'atrasado'
          : null
    );

    const now = new Date();
    setMonthPct(computeMonthStats(all, now.getFullYear(), now.getMonth()).percentage);

    if (now.getDate() <= MONTH_SUMMARY_WINDOW_DAYS) {
      const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const monthKey = `${prevDate.getFullYear()}-${prevDate.getMonth()}`;
      const dismissed = await getSetting(db, 'monthSummaryDismissed');
      const prevStats = computeMonthStats(all, prevDate.getFullYear(), prevDate.getMonth());
      setMonthSummary(
        dismissed !== monthKey && prevStats.completed > 0
          ? {
              monthLabel: MONTH_NAMES_ES[prevDate.getMonth()],
              monthKey,
              completed: prevStats.completed,
              percentage: prevStats.percentage,
            }
          : null
      );
    } else {
      setMonthSummary(null);
    }

    const w = await getWorkoutByDate(db, today);
    setWorkout(w);
    const r = await getRoutineForDate(db, today);
    setRoutine(r);
    if (w) {
      setCompletion(await getWorkoutExerciseCompletion(db, w.id));
      if (w.status === 'in_progress' && r) syncWorkoutNotification(today, db).catch(() => {});
      setWeekendCardio(isWeekend ? await getCardioSession(db, w.id) : null);
    } else {
      setCompletion(new Map());
      setWeekendCardio(null);
    }
    setLoading(false);
    syncWidget(db);
  }, [db, isWeekend, today]);

  useFocusEffect(
    useCallback(() => {
      load().catch((err) => console.warn('No se pudo cargar la pantalla', err));
    }, [load])
  );

  const handleSaveWeekendCardio = async () => {
    const minutes = parseFloat(cardioMinutesText.replace(',', '.'));
    if (!minutes || Number.isNaN(minutes) || minutes <= 0 || savingCardio) return;
    setSavingCardio(true);
    try {
      const w = await getOrCreateWorkout(db, today, wd, null);
      const session = await getOrCreateCardioSession(db, w.id, 'caminata');
      await updateCardioSession(db, session.id, { durationMinutes: minutes, completed: true });
      setWeekendCardio({ ...session, durationMinutes: minutes, completed: true });
      setCardioFormOpen(false);
      setCardioMinutesText('');
    } finally {
      setSavingCardio(false);
    }
  };

  const handleStart = async () => {
    if (!routine) return;
    if (workout?.status !== 'completed' && !(workout?.warmupCompleted || [...completion.values()].some((n) => n > 0))) sonar('empezar');
    await getOrCreateWorkout(db, today, wd, routine.day.id);
    syncWorkoutNotification(today, db).catch(() => {});
    // `navigate` (not `push`) so re-entering an already-open workout focuses it
    // instead of stacking a new copy each time "Continuar entrenamiento" is tapped.
    router.navigate(`/workout/${today}`);
  };

  const handleOpenExercise = async (routineExerciseId: number) => {
    if (!routine) return;
    await getOrCreateWorkout(db, today, wd, routine.day.id);
    router.push(`/workout/${today}/exercise/${routineExerciseId}`);
  };

  const handlePickRoutine = async (routineDayId: number) => {
    setPickerOpen(false);
    const result = await setWorkoutRoutine(db, today, routineDayId);
    if (!result.ok) {
      Alert.alert(
        'Ya has empezado',
        'Hoy ya tienes series hechas con esta rutina. Si quieres cambiarla, reinicia antes el entrenamiento de hoy (con el botón de reiniciar, arriba a la derecha dentro del entrenamiento).'
      );
      return;
    }
    await load();
  };

  const handleSkipToday = () => {
    Alert.alert('¿No entrenas hoy?', 'El día queda marcado como descanso.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Marcar descanso',
        onPress: () =>
          markDayStatus(db, today, wd, 'descanso')
            .then(() => cancelWorkoutNotification())
            .then(load),
      },
    ]);
  };

  const handleUndoExcuse = async () => {
    await reopenDay(db, today);
    const r = await getRoutineForDate(db, today);
    if (r) await setWorkoutRoutine(db, today, r.day.id);
    load();
  };

  const handleDismissMonthSummary = async () => {
    if (!monthSummary) return;
    await setSetting(db, 'monthSummaryDismissed', monthSummary.monthKey);
    setMonthSummary(null);
  };

  if (loading) {
    return (
      <ThemedView style={styles.centerFill}>
        <ActivityIndicator color={theme.primary} />
      </ThemedView>
    );
  }

  const exercises = routine?.exercises ?? [];
  const completedCount = exercises.filter((re) => (completion.get(re.exerciseId) ?? 0) >= re.targetSets).length;
  const totalSets = exercises.reduce((sum, re) => sum + re.targetSets, 0);
  const doneSets = exercises.reduce((sum, re) => sum + Math.min(completion.get(re.exerciseId) ?? 0, re.targetSets), 0);
  const progress = totalSets > 0 ? doneSets / totalSets : 0;
  const isExcused = !!workout && workout.status !== 'in_progress' && workout.status !== 'completed';
  const isCompleted = workout?.status === 'completed' && !!routine;
  const started = doneSets > 0 || !!workout?.warmupCompleted;
  const estimatedMinutes = Math.round((totalSets * 2.6 + 10) / 5) * 5;
  const muscleGroups = [...new Set(exercises.map((re) => re.exercise.muscleGroup.split(/ \(| \/ /)[0]))].slice(0, 4);
  const isOtherDay = !!routine && routine.day.weekday !== wd;
  // La semana (para las cifras de Neón, Expresivo y Bento): entrenos hechos de los previstos.
  const weekDays = week ? Array.from({ length: 7 }, (_, i) => addDays(week.monday, i)) : [];
  const weekPlanned = weekDays.filter(isPlannedDay).length;
  const weekDone = weekDays.filter((d) => week?.workouts.some((w) => w.date === d && w.status === 'completed' && w.routineDayId != null)).length;

  const nemeus = theme.diseno.id === 'nemeus';
  const cita = (
          <ThemedText type="small" themeColor="textSecondary" style={styles.quote}>
            “{quoteForDate(today)}”
          </ThemedText>
  );
  const resumenMes = monthSummary && (
            <View style={[styles.card, { backgroundColor: theme.primarySoft }]}>
              <View style={styles.cardHeaderRow}>
                <View style={styles.iconLabel}>
                  <Ionicons name="calendar" size={16} color={theme.primary} />
                  <ThemedText type="smallBold">Resumen de {monthSummary.monthLabel}</ThemedText>
                </View>
                <Pressable onPress={handleDismissMonthSummary} hitSlop={8}>
                  <Ionicons name="close" size={18} color={theme.textSecondary} />
                </Pressable>
              </View>
              <View style={styles.monthSummaryRow}>
                <View>
                  <ThemedText type="subtitle" style={styles.monthSummaryValue}>
                    {monthSummary.completed}
                  </ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    entrenamientos
                  </ThemedText>
                </View>
                <View>
                  <ThemedText type="subtitle" style={styles.monthSummaryValue}>
                    {monthSummary.percentage}%
                  </ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    constancia
                  </ThemedText>
                </View>
              </View>
            </View>
  );
  const tarjetaHoy = (
    <>
      {isExcused ? (
            <View style={[styles.card, theme.tarjeta]}>
              <IconCircle
                name={
                  workout!.status === 'descanso'
                    ? 'bed'
                    : workout!.status === 'viaje'
                      ? 'airplane'
                      : workout!.status === 'enfermedad'
                        ? 'medkit'
                        : 'bookmark'
                }
                color={workout!.status === 'descanso' ? theme.textSecondary : theme.warning}
                background={workout!.status === 'descanso' ? theme.backgroundSelected : theme.warningSoft}
                size={48}
                style={styles.heroIcon}
              />
              <ThemedText type="smallBold" style={styles.cardTitle}>
                {EXCUSE_LABELS[workout!.status] ?? 'Día marcado'}
              </ThemedText>
              <ThemedText themeColor="textSecondary" style={{ marginBottom: Spacing.three }}>
                {workout!.status === 'descanso'
                  ? 'Descansar también es parte del plan. Mañana más y mejor.'
                  : 'No cuenta como entrenamiento perdido: tu racha sigue intacta.'}
              </ThemedText>
              <Pressable onPress={handleUndoExcuse} style={[styles.secondaryButton, { borderColor: theme.border }]}>
                <ThemedText type="smallBold">Entrenar de todas formas</ThemedText>
              </Pressable>
            </View>
          ) : routine ? (
            <View style={[styles.card, styles.heroCard, theme.tarjeta]}>
              <View style={styles.cardHeaderRow}>
                <View style={styles.iconLabel}>
                  {isCompleted && <Ionicons name="checkmark-circle" size={16} color={theme.success} />}
                  <ThemedText type="smallBold" style={{ color: isCompleted ? theme.success : theme.primary }}>
                    {isCompleted
                      ? 'COMPLETADO'
                      : isOtherDay
                        ? routine.day.weekday >= 0
                          ? `HOY: RUTINA DEL ${WEEKDAY_LABELS_ES[routine.day.weekday].toUpperCase()}`
                          : 'HOY: RUTINA GUARDADA'
                        : 'ENTRENAMIENTO DE HOY'}
                  </ThemedText>
                </View>
                {routine.day.cardioType && (
                  <View style={[styles.badge, { backgroundColor: theme.backgroundSelected }]}>
                    <Ionicons name="walk" size={12} color={theme.textSecondary} />
                    <ThemedText type="small" themeColor="textSecondary">
                      {' '}
                      cardio
                    </ThemedText>
                  </View>
                )}
              </View>
              <ThemedText type="subtitle" style={styles.heroTitle}>
                {routine.day.title}
              </ThemedText>
              <View style={styles.metaRow}>
                <Meta icon="barbell-outline" text={`${exercises.length} ejercicios`} />
                <Meta icon="layers-outline" text={`${totalSets} series`} />
                {isCompleted && workout?.durationSeconds ? (
                  <Meta icon="time-outline" text={formatDuration(workout.durationSeconds)} />
                ) : (
                  <Meta icon="time-outline" text={`~${estimatedMinutes} min`} />
                )}
              </View>
              {muscleGroups.length > 0 && (
                <View style={styles.chipsRow}>
                  {muscleGroups.map((g) => (
                    <View key={g} style={[styles.chip, { backgroundColor: theme.primarySoft }]}>
                      <ThemedText type="small" style={{ color: theme.primary, fontWeight: '700' }}>
                        {g}
                      </ThemedText>
                    </View>
                  ))}
                </View>
              )}

              {started && (
                <View style={{ gap: Spacing.two, marginTop: Spacing.three }}>
                  <View style={styles.progressRow}>
                    <ThemedText type="small" themeColor="textSecondary">
                      {doneSets}/{totalSets} series · {completedCount}/{exercises.length} ejercicios
                    </ThemedText>
                    <ThemedText type="smallBold" style={{ color: isCompleted ? theme.success : theme.primary }}>
                      {Math.round(progress * 100)}%
                    </ThemedText>
                  </View>
                  <ProgressBar progress={progress} color={isCompleted ? theme.success : theme.primary} />
                </View>
              )}

              <View style={[styles.exerciseList, { borderColor: theme.border }]}>
                {exercises.slice(0, PREVIEW_EXERCISES).map((re, i) => {
                  const done = (completion.get(re.exerciseId) ?? 0) >= re.targetSets;
                  const partial = (completion.get(re.exerciseId) ?? 0) > 0 && !done;
                  return (
                    <Pressable
                      key={re.id}
                      onPress={() => handleOpenExercise(re.id)}
                      style={({ pressed }) => [styles.exerciseRow, { opacity: pressed ? 0.6 : 1 }]}>
                      <View
                        style={[
                          styles.exerciseIndex,
                          {
                            backgroundColor: done ? theme.success : partial ? theme.primarySoft : theme.backgroundSelected,
                          },
                        ]}>
                        {done ? (
                          <Ionicons name="checkmark" size={14} color={theme.background} />
                        ) : (
                          <ThemedText type="small" style={{ fontWeight: '700', color: partial ? theme.primary : theme.textSecondary }}>
                            {i + 1}
                          </ThemedText>
                        )}
                      </View>
                      <ThemedText
                        type="small"
                        numberOfLines={1}
                        style={[styles.exerciseName, done && { color: theme.textSecondary, textDecorationLine: 'line-through' }]}>
                        {re.exercise.name}
                      </ThemedText>
                      <ThemedText type="small" themeColor="textSecondary">
                        {formatTargetRange(re.exercise.metric, re.targetMin, re.targetMax, re.targetSets)}
                      </ThemedText>
                    </Pressable>
                  );
                })}
                {exercises.length > PREVIEW_EXERCISES && (
                  <ThemedText type="small" themeColor="textSecondary" style={styles.moreText}>
                    y {exercises.length - PREVIEW_EXERCISES} más…
                  </ThemedText>
                )}
              </View>

              <Pressable
                onPress={handleStart}
                style={({ pressed }) => [
                  styles.primaryButton,
                  // El botón de cada diseño (rojo recto, píldora lima, negro de revista…); en verde si ya está hecho.
                  isCompleted ? { backgroundColor: theme.success, borderRadius: theme.boton.borderRadius } : theme.boton,
                  { opacity: pressed ? 0.85 : 1 },
                ]}>
                <Ionicons
                  name={isCompleted ? 'create-outline' : started ? 'play-forward' : 'play'}
                  size={18}
                  color={isCompleted ? theme.background : theme.diseno.id === 'revista' ? theme.primary : theme.botonTexto.color}
                />
                <ThemedText
                  type="smallBold"
                  style={isCompleted ? { color: theme.background, fontSize: 16 } : theme.botonTexto}>
                  {isCompleted ? 'Ver / editar entrenamiento' : started ? 'Continuar entrenamiento' : 'Empezar entrenamiento'}
                </ThemedText>
              </Pressable>

              {!isCompleted && (
                <View style={styles.linksRow}>
                  {!started && (
                    <Pressable onPress={() => setPickerOpen(true)} hitSlop={8} style={styles.linkButton}>
                      <Ionicons name="swap-horizontal" size={15} color={theme.textSecondary} />
                      <ThemedText type="small" themeColor="textSecondary">
                        Cambiar rutina
                      </ThemedText>
                    </Pressable>
                  )}
                  {!started && !isWeekend && (
                    <Pressable onPress={handleSkipToday} hitSlop={8} style={styles.linkButton}>
                      <Ionicons name="bed-outline" size={15} color={theme.textSecondary} />
                      <ThemedText type="small" themeColor="textSecondary">
                        Hoy descanso
                      </ThemedText>
                    </Pressable>
                  )}
                </View>
              )}
              {isCompleted && (
                <Pressable onPress={() => router.push(`/workout/summary/${today}?desde=inicio`)} style={styles.linkButtonCenter}>
                  <ThemedText type="small" themeColor="textSecondary">
                    Ver resumen del día
                  </ThemedText>
                </Pressable>
              )}
            </View>
          ) : (
            <View style={[styles.card, theme.tarjeta]}>
              <IconCircle
                name="moon"
                color={theme.primary}
                background={theme.primarySoft}
                size={48}
                style={styles.heroIcon}
              />
              <ThemedText type="smallBold" style={styles.cardTitle}>
                {isWeekend ? 'Descanso programado' : 'Hoy no hay rutina'}
              </ThemedText>
              <ThemedText themeColor="textSecondary">
                {isWeekend
                  ? isSatSun
                    ? 'Fin de semana libre. Aprovecha para descansar, caminar o simplemente desconectar.'
                    : 'Hoy es día de descanso en tu plan: aprovecha para estudiar, caminar o desconectar.'
                  : 'Este día no tiene entrenamiento en tu plan.'}
              </ThemedText>

              {weekendCardio?.completed ? (
                <View style={styles.weekendCardioDone}>
                  <Ionicons name="checkmark-circle" size={16} color={theme.success} />
                  <ThemedText type="small" themeColor="textSecondary">
                    Cardio registrado: {weekendCardio.durationMinutes} min
                  </ThemedText>
                </View>
              ) : cardioFormOpen ? (
                <View style={styles.weekendCardioForm}>
                  <TextInput
                    value={cardioMinutesText}
                    onChangeText={setCardioMinutesText}
                    placeholder="Minutos"
                    placeholderTextColor={theme.textSecondary}
                    keyboardType="decimal-pad"
                    autoFocus
                    style={[styles.weekendCardioInput, { color: theme.text, borderColor: theme.border }]}
                  />
                  <Pressable
                    onPress={handleSaveWeekendCardio}
                    disabled={savingCardio}
                    style={[
                      styles.secondaryButton,
                      { borderColor: theme.border, paddingHorizontal: Spacing.three, opacity: savingCardio ? 0.6 : 1 },
                    ]}>
                    <ThemedText type="smallBold">Guardar</ThemedText>
                  </Pressable>
                </View>
              ) : (
                <Pressable onPress={() => setCardioFormOpen(true)} style={[styles.linkButtonCenter, styles.iconLabel]}>
                  <Ionicons name="walk-outline" size={16} color={theme.primary} />
                  <ThemedText type="small" themeColor="primary">
                    Registrar un paseo o cardio suave
                  </ThemedText>
                </Pressable>
              )}

              <Pressable
                onPress={() => setPickerOpen(true)}
                style={[styles.secondaryButton, styles.iconLabel, { borderColor: theme.border, marginTop: Spacing.three }]}>
                <Ionicons name="barbell-outline" size={18} color={theme.text} />
                <ThemedText type="smallBold">Entrenar hoy igualmente</ThemedText>
              </Pressable>
            </View>
          )}
    </>
  );
  const avisoPeso = (
            <Pressable
              onPress={() => router.push('/cuerpo')}
              style={[styles.weightBanner, { backgroundColor: theme.warningSoft }]}>
              <Ionicons name="scale-outline" size={16} color={theme.warning} />
              <ThemedText type="small" themeColor="warning" style={{ flex: 1 }}>
                {weightOverdue === 'nunca'
                  ? 'Apunta tu peso de hoy para ver cómo evoluciona'
                  : `Llevas más de ${WEIGHT_REMINDER_DAYS} días sin registrar tu peso`}
              </ThemedText>
              <Ionicons name="chevron-forward" size={16} color={theme.warning} />
            </Pressable>
  );
  const herramientas = (
          <View style={styles.toolsRow}>
            <Herramienta icon="search" title="Buscar" onPress={() => router.push('/buscar')} />
            <Herramienta icon="timer" title="EMOM / Tabata" onPress={() => router.push('/interval-timer')} />
            <Herramienta icon="book" title="Consejos" dot={consejosOverdue} onPress={() => router.push('/consejos')} />
          </View>
  );
  const local = (
          <View style={styles.localBadge}>
            <Ionicons name="lock-closed" size={12} color={theme.textSecondary} />
            <ThemedText type="small" themeColor="textSecondary">
              Tus datos se guardan solo en este móvil
            </ThemedText>
          </View>
  );
  const ultimaDeEsta = routine ? hechosAntes.find((x) => x.routineDayId === routine.day.id) : undefined;
  // Nemeus: la tarjeta brasa de «Hoy toca» (los días marcados o sin rutina usan la de siempre).
  const tarjetaNemeus =
    nemeus && routine && !isExcused ? (
      <HeroNemeus
        etiqueta={
          isCompleted
            ? `Hecho hoy${workout?.durationSeconds ? ` · ${formatDuration(workout.durationSeconds)}` : ''}`
            : started
              ? 'En marcha'
              : isOtherDay
                ? routine.day.weekday >= 0
                  ? `Hoy toca la del ${WEEKDAY_LABELS_ES[routine.day.weekday].toLowerCase()}`
                  : 'Hoy toca una rutina guardada'
                : 'Hoy toca'
        }
        titulo={routine.day.title}
        meta={[
          `${exercises.length} ejercicios`,
          isCompleted ? `${doneSets} series` : `unos ${estimatedMinutes} min`,
          !isCompleted && ultimaDeEsta ? `la última vez, ${haceDias(ultimaDeEsta.date, today)}` : null,
          routine.day.cardioType ? 'con cardio' : null,
        ]
          .filter(Boolean)
          .join(' · ')}
        progreso={started && !isCompleted ? { hechas: doneSets, total: totalSets } : null}
        boton={
          isCompleted
            ? { texto: 'Ver el resumen', icono: 'stats-chart', onPress: () => router.push(`/workout/summary/${today}?desde=inicio`) }
            : started
              ? { texto: 'Seguir entreno', icono: 'play-forward', onPress: handleStart }
              : { texto: 'Empezar entreno', icono: 'play', onPress: handleStart }
        }
        enlaces={
          isCompleted
            ? [{ texto: 'Editar', icono: 'create-outline', onPress: handleStart }]
            : started
              ? []
              : [
                  { texto: 'Cambiar', icono: 'swap-horizontal', onPress: () => setPickerOpen(true) },
                  ...(!isWeekend ? [{ texto: 'Hoy descanso', icono: 'bed-outline' as const, onPress: handleSkipToday }] : []),
                ]
        }
      />
    ) : null;
  const seccionesNemeus = [
    {
      icono: 'time-outline' as const,
      titulo: 'Historial',
      dato: ultimo
        ? `${(ultimo.routineDayId != null && rutinas.porId.get(ultimo.routineDayId)) || 'Entreno'}, ${haceDias(ultimo.date, today)}`
        : `${weekDone} de ${weekPlanned} esta semana`,
      onPress: () => router.push('/historial'),
    },
    {
      icono: 'trending-up' as const,
      titulo: 'Progreso',
      dato: `${monthPct} % de constancia en ${MONTH_NAMES_ES[new Date().getMonth()]}`,
      onPress: () => router.push('/progreso'),
    },
    {
      icono: 'body-outline' as const,
      titulo: 'Cuerpo',
      dato: lastWeight
        ? `${String(lastWeight.weight).replace('.', ',')} kg · ${Number(lastWeight.date.slice(8))} ${MONTH_NAMES_ES[Number(lastWeight.date.slice(5, 7)) - 1].slice(0, 3)}`
        : 'Apunta tu peso',
      aviso: !!weightOverdue,
      onPress: () => router.push('/cuerpo'),
    },
    {
      icono: 'barbell-outline' as const,
      titulo: 'Mi rutina',
      dato: `${weekPlanned} días por semana`,
      onPress: () => router.push('/rutina'),
    },
  ];

  return (
    <ThemedView style={styles.fill}>
      <SafeAreaView style={styles.fill} edges={['top']}>
        <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: Spacing.six + restBarSpace }]} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          {nemeus ? (
            <>
              <Entrada orden={0}>
                <CabeceraInicio
                  fecha={capitalize(formatHumanWithWeekday(today))}
                  saludo={greeting()}
                  onAjustes={() => router.push('/ajustes')}
                />
              </Entrada>
              {resumenMes && <Entrada orden={1}>{resumenMes}</Entrada>}
              <Entrada orden={1}>{tarjetaNemeus ?? tarjetaHoy}</Entrada>
              {week && (
                <Entrada orden={2}>
                  <SemanaNemeus
                    monday={week.monday}
                    today={today}
                    workouts={week.workouts}
                    rutinaDe={rutinas.porId}
                    previstaDe={rutinas.porDia}
                    onPressDia={(date) => (date !== today ? router.push('/historial') : handleStart())}
                  />
                </Entrada>
              )}
              {weightOverdue && <Entrada orden={3}>{avisoPeso}</Entrada>}
              <SeccionesNemeus desde={4} secciones={seccionesNemeus} />
              <CifrasInicio
                c={{ racha: streak.current, mejor: streak.best, mes: monthPct, semanaHechos: weekDone, semanaPlan: weekPlanned }}
              />
              <Entrada orden={9}>
                <AtajosNemeus
                  atajos={[
                    { icono: 'search', titulo: 'Buscar', onPress: () => router.push('/buscar') },
                    { icono: 'timer-outline', titulo: 'Intervalos', onPress: () => router.push('/interval-timer') },
                    { icono: 'book-outline', titulo: 'Consejos', aviso: consejosOverdue, onPress: () => router.push('/consejos') },
                  ]}
                />
              </Entrada>
              <Entrada orden={10} style={{ gap: Spacing.three }}>
                {cita}
                {local}
              </Entrada>
            </>
          ) : (
            <>
          <CabeceraInicio
            fecha={capitalize(formatHumanWithWeekday(today))}
            saludo={greeting()}
            onAjustes={() => router.push('/ajustes')}
          />
              {cita}
              {resumenMes}
          {week && (
            <WeekStrip
              monday={week.monday}
              today={today}
              workouts={week.workouts}
              onPressDay={(date) => (date !== today ? router.push(`/historial`) : undefined)}
            />
          )}
              {tarjetaHoy}
              {weightOverdue && avisoPeso}
          {/* El centro de la app (ya no hay barra de abajo): cada sección con un dato en vivo. */}
          <View style={styles.actionsGrid} accessibilityRole="menu">
            <Seccion
              icon="calendar"
              title="Historial"
              value={`${weekDone} de ${weekPlanned}`}
              hint="entrenos esta semana"
              onPress={() => router.push('/historial')}
            />
            <Seccion
              icon="trending-up"
              title="Progreso"
              value={`${monthPct} %`}
              hint={`constancia en ${MONTH_NAMES_ES[new Date().getMonth()]}`}
              onPress={() => router.push('/progreso')}
            />
            <Seccion
              icon="body"
              title="Cuerpo"
              value={lastWeight ? `${String(lastWeight.weight).replace('.', ',')} kg` : '—'}
              hint={lastWeight ? `peso del ${formatHuman(lastWeight.date)}` : 'apunta tu peso'}
              onPress={() => router.push('/cuerpo')}
            />
            <Seccion
              icon="list"
              title="Mi rutina"
              value={`${weekPlanned} días`}
              hint="de entreno por semana"
              onPress={() => router.push('/rutina')}
            />
          </View>

          <CifrasInicio
            c={{ racha: streak.current, mejor: streak.best, mes: monthPct, semanaHechos: weekDone, semanaPlan: weekPlanned }}
          />
              {herramientas}
              {local}
            </>
          )}
        </ScrollView>
      </SafeAreaView>

      <RoutinePickerModal
        visible={pickerOpen}
        date={today}
        currentRoutineDayId={routine?.day.id ?? null}
        title={isWeekend ? '¿Qué rutina quieres hacer hoy?' : 'Cambiar la rutina de hoy'}
        onPick={handlePickRoutine}
        onClose={() => setPickerOpen(false)}
      />
    </ThemedView>
  );
}

function Meta({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text: string }) {
  const theme = useTheme();
  return (
    <View style={styles.meta}>
      <Ionicons name={icon} size={14} color={theme.textSecondary} />
      <ThemedText type="small" themeColor="textSecondary">
        {text}
      </ThemedText>
    </View>
  );
}

/** Una sección de la app desde el Inicio: icono, nombre y un dato en vivo (sustituye a la barra de abajo). */
function Seccion({
  icon,
  title,
  value,
  hint,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  value: string;
  hint: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}: ${value} ${hint}`}
      style={({ pressed }) => [styles.action, theme.tarjetaChica, { opacity: pressed ? 0.7 : 1 }]}>
      <View style={styles.actionTop}>
        <View style={[styles.actionIcon, { backgroundColor: theme.primarySoft }]}>
          <Ionicons name={icon} size={18} color={theme.primary} />
        </View>
        <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} />
      </View>
      <ThemedText type="smallBold" style={styles.sectionTitle}>
        {title}
      </ThemedText>
      <ThemedText type="smallBold" numberOfLines={1} adjustsFontSizeToFit style={[styles.sectionValue, { color: theme.text }]}>
        {value}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
        {hint}
      </ThemedText>
    </Pressable>
  );
}

/** Un atajo pequeño (Buscar, EMOM / Tabata, Consejos). */
function Herramienta({
  icon,
  title,
  dot,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  dot?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={dot ? `${title} (hace tiempo que no los lees)` : title}
      style={({ pressed }) => [styles.tool, theme.tarjetaChica, { opacity: pressed ? 0.7 : 1 }]}>
      <Ionicons name={icon} size={20} color={theme.primary} />
      <ThemedText type="small" numberOfLines={1} adjustsFontSizeToFit style={{ fontWeight: '700' }}>
        {title}
      </ThemedText>
      {dot && <View style={[styles.dot, styles.toolDot, { backgroundColor: theme.primary }]} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  centerFill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  scroll: { padding: Spacing.four, gap: Spacing.three, paddingBottom: Spacing.five },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  appTitle: { fontSize: 32, lineHeight: 38 },
  quote: { fontStyle: 'italic', marginTop: -Spacing.two },
  iconButton: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: Spacing.four, padding: Spacing.four },
  heroCard: { paddingBottom: Spacing.three },
  cardHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heroTitle: { fontSize: 28, lineHeight: 34, marginTop: 4 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three, marginTop: Spacing.two },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: Spacing.three },
  chip: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999 },
  monthSummaryRow: { flexDirection: 'row', gap: Spacing.five, marginTop: Spacing.two },
  monthSummaryValue: { fontSize: 24, lineHeight: 28 },
  cardTitle: { marginTop: 4, marginBottom: Spacing.two, fontSize: 17 },
  heroIcon: { marginBottom: Spacing.two },
  iconLabel: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  badge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: Spacing.two, paddingVertical: 4, borderRadius: Spacing.four },
  progressRow: { flexDirection: 'row', justifyContent: 'space-between' },
  exerciseList: { marginTop: Spacing.three, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Spacing.two },
  exerciseRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingVertical: 7 },
  exerciseIndex: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  exerciseName: { flex: 1, fontWeight: '600' },
  moreText: { paddingLeft: 32, paddingTop: 2 },
  primaryButton: {
    marginTop: Spacing.three,
    paddingVertical: Spacing.three,
    borderRadius: Spacing.three,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: Spacing.two,
  },
  secondaryButton: { paddingVertical: Spacing.three, borderRadius: Spacing.three, alignItems: 'center', borderWidth: 1 },
  linksRow: { flexDirection: 'row', justifyContent: 'center', gap: Spacing.four, marginTop: Spacing.three },
  linkButton: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  linkButtonCenter: { marginTop: Spacing.three, alignItems: 'center' },
  weightBanner: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, padding: Spacing.three, borderRadius: Spacing.three },
  weekendCardioDone: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: Spacing.three },
  weekendCardioForm: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, marginTop: Spacing.three },
  weekendCardioInput: {
    flex: 1,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.two,
    paddingVertical: 10,
    fontSize: 15,
  },
  statsRow: { flexDirection: 'row', gap: Spacing.two },
  actionsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  action: { flexBasis: '48%', flexGrow: 1, borderRadius: Spacing.three, padding: Spacing.three, gap: 2 },
  sectionTitle: { fontSize: 16 },
  sectionValue: { fontSize: 24, lineHeight: 30, marginTop: 2 },
  toolsRow: { flexDirection: 'row', gap: Spacing.two },
  tool: {
    flex: 1,
    minWidth: 0,
    borderRadius: Spacing.three,
    paddingVertical: Spacing.three,
    paddingHorizontal: Spacing.two,
    alignItems: 'center',
    gap: 4,
  },
  toolDot: { position: 'absolute', top: 10, right: 10 },
  actionTop: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: Spacing.two },
  actionIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  localBadge: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, marginTop: Spacing.two },
});
