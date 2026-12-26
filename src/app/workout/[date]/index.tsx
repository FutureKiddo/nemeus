import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import { CardioCard } from '@/components/CardioCard';
import { Entrada } from '@/components/Movimiento';
import { CifrasRutinaNemeus, type CifraRutina } from '@/components/nemeus/EntrenoNemeus';
import { ProgressBar } from '@/components/ProgressBar';
import { ThemedStackScreen } from '@/components/ThemedStackScreen';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { CooldownCard } from '@/components/CooldownCard';
import { RoutinePickerModal } from '@/components/RoutinePickerModal';
import { WarmupCard } from '@/components/WarmupCard';
import { WorkoutExerciseCard } from '@/components/WorkoutExerciseCard';
import { Spacing } from '@/constants/theme';
import {
  finishWorkout,
  getOrCreateWorkout,
  getRoutineForDate,
  getRoutineHistory,
  getWorkoutExerciseCompletion,
  resetWorkout,
  setWorkoutNotes,
  setWorkoutRoutine,
} from '@/db/queries';
import type { RoutineExercise, Workout } from '@/db/types';
import { useTheme } from '@/hooks/use-theme';
import { useRestBarSpace } from '@/components/RestTimerBar';
import { useRestTimer } from '@/state/RestTimerContext';
import { leaveWorkoutFocus } from '@/state/workoutFocus';
import {
  getNotificationBlocker,
  type NotificationBlocker,
  openAlarmPermissionSettings,
  openBatteryRestrictionSettings,
  openNotificationPermissionSettings,
} from '@/state/restNotification';
import { syncWidget } from '@/state/widgetSync';
import { syncToElysium } from '@/utils/elysiumSync';
import { syncEco } from '@/utils/eco';
import { cancelWorkoutNotification, syncWorkoutNotification } from '@/state/workoutNotification';
import { capitalize, formatHumanWithWeekday, parseISODate, weekdayOf } from '@/utils/dates';
import { sonar } from '@/utils/sonidosUi';

export default function WorkoutScreen() {
  const { date } = useLocalSearchParams<{ date: string }>();
  const db = useSQLiteContext();
  const theme = useTheme();
  const restBarSpace = useRestBarSpace();
  const headerHeight = useHeaderHeight();
  const restTimer = useRestTimer();
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [workout, setWorkout] = useState<Workout | null>(null);
  const [dayTitle, setDayTitle] = useState('');
  const [cardioType, setCardioType] = useState<string | null>(null);
  const [exercises, setExercises] = useState<RoutineExercise[]>([]);
  const [completionMap, setCompletionMap] = useState<Map<number, number>>(new Map());
  const [notes, setNotes] = useState('');
  const [finishing, setFinishing] = useState(false);
  const [notificationBlocker, setNotificationBlocker] = useState<NotificationBlocker>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [historia, setHistoria] = useState<{ lastDate: string | null; avgMinutes: number | null } | null>(null);

  const wd = weekdayOf(date);
  const [isTrainingDay, setIsTrainingDay] = useState(true);

  const load = useCallback(async () => {
    const routine = await getRoutineForDate(db, date);
    setIsTrainingDay(routine != null);
    const w = await getOrCreateWorkout(db, date, wd, routine?.day.id ?? null);

    setWorkout(w);
    setNotes(w.notes ?? '');
    if (routine) {
      setDayTitle(routine.day.title);
      setCardioType(routine.day.cardioType);
      setExercises(routine.exercises);
      getRoutineHistory(db, routine.day.id, date)
        .then(setHistoria)
        .catch(() => setHistoria(null));
      const completion = await getWorkoutExerciseCompletion(db, w.id);
      setCompletionMap(completion);
      if (w.status === 'in_progress') syncWorkoutNotification(date, db).catch(() => {});
    }
    setLoading(false);
  }, [db, date, wd]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (cancelled) return;
      await load();
    })();
    return () => {
      cancelled = true;
    };
  }, [load]);

  // Re-checked on every focus (not just mount) so the banner clears itself right after coming
  // back from the system settings screen it links to, instead of needing a manual reload.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      getNotificationBlocker().then((blocker) => {
        if (!cancelled) setNotificationBlocker(blocker);
      });
      return () => {
        cancelled = true;
      };
    }, [])
  );

  const handleFixNotifications = () => {
    if (notificationBlocker === 'permission') openNotificationPermissionSettings();
    else if (notificationBlocker === 'alarm') openAlarmPermissionSettings();
    else if (notificationBlocker === 'battery') openBatteryRestrictionSettings();
  };

  const notificationBlockerMessage: Record<Exclude<NotificationBlocker, null>, string> = {
    permission:
      'Las notificaciones están desactivadas para esta app, así que el aviso de fin de descanso no puede sonar. Toca aquí para activarlas.',
    alarm:
      'El aviso de fin de descanso puede fallar con la pantalla apagada. Toca aquí para activar "Alarmas y recordatorios" para esta app.',
    battery:
      'El sistema puede estar cerrando la app en segundo plano antes de que suene el aviso. Toca aquí — si sale un aviso preguntando si permitir que la app se ejecute sin restricciones, dale a "Permitir".',
  };

  const handleCompletionChange = useCallback(
    (exerciseId: number, completedSets: number) => {
      setCompletionMap((prev) => {
        const next = new Map(prev);
        next.set(exerciseId, completedSets);
        return next;
      });
      syncWorkoutNotification(date, db).catch(() => {});
      syncWidget(db);
    },
    [date, db]
  );

  const handleWarmupCompletionChange = useCallback((completed: boolean) => {
    setWorkout((prev) => (prev ? { ...prev, warmupCompleted: completed } : prev));
  }, []);

  const handleCooldownCompletionChange = useCallback((completed: boolean) => {
    setWorkout((prev) => (prev ? { ...prev, cooldownCompleted: completed } : prev));
  }, []);

  const handleNotesBlur = () => {
    if (workout) setWorkoutNotes(db, workout.id, notes);
  };

  const handleResetWorkout = () => {
    if (!workout) return;
    Alert.alert(
      'Reiniciar entrenamiento',
      'Se borrará todo el progreso de hoy: series, calentamiento y cardio. No se puede deshacer.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Reiniciar',
          style: 'destructive',
          onPress: async () => {
            setLoading(true);
            // A rest still counting belongs to sets that no longer exist.
            if (restTimer.active) restTimer.stop();
            leaveWorkoutFocus(db).catch(() => {});
            await resetWorkout(db, workout.id);
            await load();
          },
        },
      ]
    );
  };

  const finishNow = async () => {
    if (!workout) return;
    setFinishing(true);
    try {
      // The workout is over: no rest bar left on screen and no "¡Descanso terminado!" alarm later.
      if (restTimer.active) restTimer.stop();
      leaveWorkoutFocus(db).catch(() => {});
      await finishWorkout(db, workout.id);
      sonar('terminar');
      if (notes) await setWorkoutNotes(db, workout.id, notes);
      syncWidget(db);
      // Elysium on the PC: calendar, streak widget and Glaux's "Ir al gym" (home Wi-Fi only; else later).
      syncToElysium(db).catch(() => {});
      // The shared «casa» (Supabase): marks the gym habit in Glaux and Kosmia (if linked).
      syncEco(db).catch(() => {});
      await cancelWorkoutNotification().catch(() => {});
      router.replace(`/workout/summary/${date}`);
    } catch (err) {
      console.warn('No se pudo finalizar el entrenamiento', err);
      Alert.alert('No se pudo guardar', 'Inténtalo otra vez.');
      setFinishing(false);
    }
  };

  // Finishing with sets still to do is allowed (short day, pain, no time), but never by accident.
  const handleFinish = () => {
    const left = totalSets - completedSets;
    if (isTrainingDay && totalSets > 0 && left > 0) {
      Alert.alert(
        '¿Terminar ya?',
        completedSets === 0
          ? 'Todavía no has apuntado ninguna serie de hoy.'
          : `Te ${left === 1 ? 'queda 1 serie' : `quedan ${left} series`} por hacer. Lo que llevas se guarda igualmente.`,
        [
          { text: 'Seguir entrenando', style: 'cancel' },
          { text: 'Terminar', onPress: () => void finishNow() },
        ]
      );
      return;
    }
    void finishNow();
  };

  const completedExercises = exercises.filter(
    (re) => (completionMap.get(re.exerciseId) ?? 0) >= re.targetSets
  ).length;

  // The bar follows sets, not whole exercises: doing 2 of 3 sets on everything is real work and
  // shouldn't read as "0 %". Same numbers as the card on Inicio.
  const totalSets = exercises.reduce((sum, re) => sum + re.targetSets, 0);
  const nemeus = theme.diseno.id === 'nemeus';
  const diasDesde = historia?.lastDate
    ? Math.round((parseISODate(date).getTime() - parseISODate(historia.lastDate).getTime()) / 86400000)
    : null;
  const cifrasNemeus: CifraRutina[] = [
    {
      valor: String(historia?.avgMinutes ?? Math.round((totalSets * 2.6 + 10) / 5) * 5),
      unidad: 'min',
      texto: historia?.avgMinutes ? 'lo que suele durar' : 'duración',
    },
    { valor: String(totalSets), texto: totalSets === 1 ? 'serie' : 'series' },
    diasDesde != null
      ? { valor: String(diasDesde), unidad: diasDesde === 1 ? 'día' : 'días', texto: 'desde la última' }
      : { valor: '1.ª', texto: 'vez con esta rutina' },
  ];
  const completedSets = exercises.reduce(
    (sum, re) => sum + Math.min(completionMap.get(re.exerciseId) ?? 0, re.targetSets),
    0
  );

  if (loading) {
    return (
      <ThemedView style={styles.centerFill}>
        <ActivityIndicator color={theme.primary} />
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.fill}>
      <ThemedStackScreen
        options={{
          title: nemeus ? '' : dayTitle || 'Entrenamiento',
          headerRight: () =>
            workout ? (
              <Pressable onPress={handleResetWorkout} hitSlop={12} style={styles.headerButton}>
                <Ionicons name="refresh" size={22} color={theme.text} />
              </Pressable>
            ) : null,
        }}
      />
      {/* Android draws edge to edge, so the window doesn't shrink for the keyboard by itself: this
          keeps the notes field (at the very bottom) visible while typing. */}
      <KeyboardAvoidingView style={styles.fill} behavior="padding" keyboardVerticalOffset={headerHeight}>
        <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: Spacing.six + restBarSpace }]} keyboardShouldPersistTaps="handled">
          {nemeus ? (
            <Entrada orden={0} style={styles.header}>
              <ThemedText type="small" themeColor="textSecondary" style={styles.eyebrow}>
                {capitalize(formatHumanWithWeekday(date))}
              </ThemedText>
              <ThemedText style={[styles.nemeusTitulo, { fontFamily: theme.diseno.fuentes.titulo }]}>
                {(dayTitle || formatHumanWithWeekday(date)).toUpperCase()}
              </ThemedText>
            </Entrada>
          ) : (
            <View style={styles.header}>
              <ThemedText type="small" themeColor="textSecondary" style={styles.eyebrow}>
                {capitalize(formatHumanWithWeekday(date))}
              </ThemedText>
              <ThemedText type="subtitle">{dayTitle || formatHumanWithWeekday(date)}</ThemedText>
            </View>
          )}

          {nemeus && isTrainingDay && totalSets > 0 && <CifrasRutinaNemeus cifras={cifrasNemeus} />}

          {notificationBlocker && (
            <Pressable
              onPress={handleFixNotifications}
              style={[styles.alarmWarning, { backgroundColor: theme.warningSoft }]}>
              <Ionicons name="alarm-outline" size={18} color={theme.warning} />
              <ThemedText type="small" themeColor="warning" style={styles.alarmWarningText}>
                {notificationBlockerMessage[notificationBlocker]}
              </ThemedText>
            </Pressable>
          )}

          {isTrainingDay ? (
            <>
              <View style={styles.progressHeader}>
                <View style={styles.progressRow}>
                  <ThemedText type="small" themeColor="textSecondary" style={styles.progressLabel}>
                    {completedSets}/{totalSets} series · {completedExercises}/{exercises.length} ejercicios
                  </ThemedText>
                  <ThemedText type="smallBold" style={{ color: theme.primary }}>
                    {totalSets ? Math.round((completedSets / totalSets) * 100) : 0}%
                  </ThemedText>
                </View>
                <ProgressBar progress={totalSets ? completedSets / totalSets : 0} />
              </View>

              {workout && (
                <WarmupCard
                  workoutId={workout.id}
                  date={date}
                  initialCompleted={workout.warmupCompleted}
                  onCompletionChange={handleWarmupCompletionChange}
                />
              )}

              {cardioType && workout && <CardioCard workoutId={workout.id} type={cardioType as any} />}

              {workout &&
                exercises.map((re) => (
                  <WorkoutExerciseCard
                    key={re.id}
                    routineExercise={re}
                    workoutId={workout.id}
                    date={date}
                    onCompletionChange={handleCompletionChange}
                  />
                ))}

              {workout && (
                <CooldownCard
                  workoutId={workout.id}
                  date={date}
                  initialCompleted={workout.cooldownCompleted}
                  onCompletionChange={handleCooldownCompletionChange}
                />
              )}
            </>
          ) : (
            <View style={[styles.emptyBody, theme.tarjeta]}>
              <ThemedText themeColor="textSecondary">
                Este día no tiene rutina. Elige una para apuntar las series, o usa las notas para
                registrar lo que hiciste.
              </ThemedText>
              <Pressable
                onPress={() => setPickerOpen(true)}
                style={[styles.pickButton, { backgroundColor: theme.primary }]}>
                <ThemedText type="smallBold" themeColor="sobrePrimario">
                  Elegir rutina
                </ThemedText>
              </Pressable>
            </View>
          )}

          <View style={styles.notesSection}>
            <ThemedText type="smallBold">Notas</ThemedText>
            <TextInput
              value={notes}
              onChangeText={setNotes}
              onBlur={handleNotesBlur}
              placeholder="Ej: hoy dormí mal, me costó el press..."
              placeholderTextColor={theme.textSecondary}
              multiline
              style={[
                styles.notesInput,
                { color: theme.text, borderColor: theme.border, backgroundColor: theme.backgroundElement },
                nemeus && { borderWidth: 0, borderRadius: 20 },
              ]}
            />
          </View>

          <Pressable
            onPress={handleFinish}
            disabled={finishing}
            style={[styles.finishButton, { backgroundColor: theme.primary, opacity: finishing ? 0.6 : 1 }]}>
            {!finishing && <Ionicons name="flag" size={18} color={theme.sobrePrimario} />}
            <ThemedText type="smallBold" themeColor="sobrePrimario">
              {finishing ? 'Guardando…' : 'Finalizar entrenamiento'}
            </ThemedText>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>

      <RoutinePickerModal
        visible={pickerOpen}
        date={date}
        currentRoutineDayId={workout?.routineDayId ?? null}
        subtitle="Las series se guardan en este día."
        onPick={async (routineDayId) => {
          setPickerOpen(false);
          const result = await setWorkoutRoutine(db, date, routineDayId);
          if (result.ok) {
            setLoading(true);
            await load();
          }
        }}
        onClose={() => setPickerOpen(false)}
      />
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
  header: {
    gap: 2,
  },
  eyebrow: {
    letterSpacing: 0.5,
  },
  progressHeader: {
    gap: Spacing.two,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  progressLabel: {
    flex: 1,
  },
  alarmWarning: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderRadius: Spacing.three,
    padding: Spacing.three,
  },
  alarmWarningText: {
    flex: 1,
    lineHeight: 17,
  },
  emptyBody: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.three,
  },
  pickButton: {
    paddingVertical: Spacing.three,
    borderRadius: Spacing.three,
    alignItems: 'center',
  },
  notesSection: {
    gap: Spacing.two,
    marginTop: Spacing.two,
  },
  notesInput: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Spacing.three,
    padding: Spacing.three,
    minHeight: 70,
    textAlignVertical: 'top',
    fontSize: 15,
  },
  finishButton: {
    marginTop: Spacing.three,
    paddingVertical: Spacing.four,
    borderRadius: Spacing.three,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
  },
  headerButton: {
    paddingHorizontal: Spacing.two,
  },
  nemeusTitulo: { fontSize: 40, lineHeight: 40, letterSpacing: -1.2 },
});
