import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Image } from 'expo-image';

import { ActiveSetRing, type RingMode } from '@/components/ActiveSetRing';
import { CountdownCircle } from '@/components/CountdownCircle';
import { ExerciseCompleteModal } from '@/components/ExerciseCompleteModal';
import { NextWeightModal } from '@/components/NextWeightModal';
import { PlateCalculatorModal } from '@/components/PlateCalculatorModal';
import { SetLogModal } from '@/components/SetLogModal';
import { ThemedStackScreen } from '@/components/ThemedStackScreen';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { CabezaEjercicioNemeus, DespuesNemeus } from '@/components/nemeus/EntrenoNemeus';
import { EXERCISE_GUIDES } from '@/constants/exerciseGuides';
import { EXERCISE_IMAGES } from '@/constants/exerciseImages';
import {
  adjustRestSeconds,
  EXERCISE_TRANSITION_BUFFER_SECONDS,
  formatTargetRange,
  METRIC_LABEL,
  RPE_OPTIONS,
} from '@/constants/rpe';
import { Spacing } from '@/constants/theme';
import {
  addDropSet,
  addExtraWorkingSet,
  ensureWorkingSets,
  getAverageRepsAtWeight,
  getBestValueForExercise,
  getBestWeightForExercise,
  getExerciseLogNotes,
  getLastValuesForExercise,
  getOrCreateExerciseLog,
  getOrCreateWorkout,
  getRoutineExerciseById,
  getRoutineForDate,
  getSetting,
  getSetsForExerciseLog,
  getWorkoutExerciseCompletion,
  resetExerciseLog,
  setExerciseLogNotes,
  updateSet,
  type LastSetValue,
} from '@/db/queries';
import type { Rpe, RoutineExercise, SetLog } from '@/db/types';
import { useTheme } from '@/hooks/use-theme';
import { useRestTimer } from '@/state/RestTimerContext';
import { useSettings } from '@/state/SettingsContext';
import { syncWidget } from '@/state/widgetSync';
import { enterWorkoutFocus } from '@/state/workoutFocus';
import { usesBarbell, warmupRamp } from '@/utils/plates';
import { hasWeight, isBodyweight } from '@/constants/bodyweight';
import { syncWorkoutNotification } from '@/state/workoutNotification';
import { weekdayOf } from '@/utils/dates';
import { sonar } from '@/utils/sonidosUi';
import { useCountdownSound } from '@/utils/useCountdownSound';

// 'celebration' = just finished the last set now; 'review' = reopened an exercise already done
// (to fix a set, add a drop set or one more set) — no party popup, just the day's sets.
type Phase = 'loading' | 'error' | 'ready' | 'countdown' | 'working' | 'resting' | 'celebration' | 'review';

function RestActionButton({
  icon,
  label,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <View style={styles.restActionCol}>
      <Pressable
        onPress={onPress}
        style={[styles.restActionButton, { backgroundColor: theme.backgroundSelected }]}>
        <Ionicons name={icon} size={20} color={theme.text} />
      </Pressable>
      <ThemedText type="small" themeColor="textSecondary" style={styles.restActionLabel} numberOfLines={2}>
        {label}
      </ThemedText>
    </View>
  );
}

export default function ExerciseSessionScreen() {
  const { date, routineExerciseId } = useLocalSearchParams<{ date: string; routineExerciseId: string }>();
  const db = useSQLiteContext();
  const theme = useTheme();
  const router = useRouter();
  const restTimer = useRestTimer();
  const settings = useSettings();
  const playCountdownSound = useCountdownSound();

  const [phase, setPhase] = useState<Phase>('loading');
  const [routineExercise, setRoutineExercise] = useState<RoutineExercise | null>(null);
  const [exerciseLogId, setExerciseLogId] = useState<number | null>(null);
  const [workSets, setWorkSets] = useState<SetLog[]>([]);
  const [dropSets, setDropSets] = useState<SetLog[]>([]);
  const [lastValues, setLastValues] = useState<LastSetValue[]>([]);
  const [bestWeight, setBestWeight] = useState<number | null>(null);
  const [bestValue, setBestValue] = useState<number | null>(null);
  const [recordBanner, setRecordBanner] = useState<string | null>(null);
  const [restHintBanner, setRestHintBanner] = useState<string | null>(null);
  const [countdownN, setCountdownN] = useState(3);
  const [workElapsed, setWorkElapsed] = useState(0);
  const [workPaused, setWorkPaused] = useState(false);
  const [exerciseNotes, setExerciseNotes] = useState('');
  // Los ejercicios del día y cuánto lleva hecho cada uno (para la barra de arriba de Nemeus).
  const [ruta, setRuta] = useState<{
    lista: { id: number; nombre: string; objetivo: string }[];
    partes: number[];
  } | null>(null);

  const [modalMode, setModalMode] = useState<'confirm' | 'edit' | 'drop' | null>(null);
  /** Which set the edit sheet is for (any of today's, not only the last one logged). */
  const [editSetId, setEditSetId] = useState<number | null>(null);
  const [modalWeight, setModalWeight] = useState('');
  const [modalValue, setModalValue] = useState('');
  const [modalRpe, setModalRpe] = useState<Rpe | null>(null);
  const [modalNote, setModalNote] = useState('');

  const [nextWeightModalVisible, setNextWeightModalVisible] = useState(false);
  // Plate calculator: null = closed; otherwise the total weight it opens with.
  const [plateWeight, setPlateWeight] = useState<number | null | undefined>(undefined);
  const [barWeight, setBarWeight] = useState(20);
  const [nextWeightText, setNextWeightText] = useState('');

  const countdownInterval = useRef<ReturnType<typeof setInterval> | null>(null);
  const workInterval = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastLoggedSetIdRef = useRef<number | null>(null);
  const restBaseSecondsRef = useRef(0);
  const isLoadingRef = useRef(false);
  const workStartedAtRef = useRef<number | null>(null);
  const workPausedRef = useRef(false);
  const workPauseStartedAtRef = useRef<number | null>(null);
  const restStartedAtRef = useRef<number | null>(null);

  useEffect(() => {
    // Waits for RestTimerContext to finish checking whether a rest survived a killed JS
    // process — deciding the phase before that lands could miss an in-progress rest and
    // start a second, conflicting one from scratch.
    if (restTimer.hydrated) load().catch((err) => console.warn('No se pudo cargar', err));
    return () => {
      if (countdownInterval.current) clearInterval(countdownInterval.current);
      if (workInterval.current) clearInterval(workInterval.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routineExerciseId, restTimer.hydrated]);

  async function load() {
    if (isLoadingRef.current) return;
    isLoadingRef.current = true;
    try {
      getSetting(db, 'barWeight')
        .then((v) => v != null && !Number.isNaN(Number(v)) && setBarWeight(Number(v)))
        .catch(() => {});
      const re = await getRoutineExerciseById(db, Number(routineExerciseId));
      if (!re) {
        setPhase('error');
        return;
      }
      setRoutineExercise(re);

      // Reuse (or lazily create) today's workout — same helper the list screen uses.
      const wd = weekdayOf(date);
      const routine = await getRoutineForDate(db, date);
      const workout = await getOrCreateWorkout(db, date, wd, routine?.day.id ?? null);

      const logId = await getOrCreateExerciseLog(db, workout.id, re.exerciseId, re.orderIndex);
      if (routine) {
        const hechas = await getWorkoutExerciseCompletion(db, workout.id);
        setRuta({
          lista: routine.exercises.map((e) => ({
            id: e.id,
            nombre: e.exercise.name,
            objetivo: formatTargetRange(e.exercise.metric, e.targetMin, e.targetMax, e.targetSets),
          })),
          partes: routine.exercises.map((e) => Math.min(1, (hechas.get(e.exerciseId) ?? 0) / Math.max(1, e.targetSets))),
        });
      }
      const lastValues = await getLastValuesForExercise(db, re.exerciseId, date);
      await ensureWorkingSets(db, logId, re.targetSets, lastValues);
      const allSets = await getSetsForExerciseLog(db, logId);
      const sets = allSets.filter((s) => !s.isWarmup && !s.isDrop);
      const [bw, bv, notes] = await Promise.all([
        getBestWeightForExercise(db, re.exerciseId),
        getBestValueForExercise(db, re.exerciseId),
        getExerciseLogNotes(db, logId),
      ]);
      setExerciseLogId(logId);
      setWorkSets(sets);
      setDropSets(allSets.filter((s) => s.isDrop));
      setLastValues(lastValues);
      setBestWeight(bw);
      setBestValue(bv);
      setExerciseNotes(notes ?? '');

      const nextSet = sets.find((s) => !s.completed);
      if (!nextSet) {
        // A rest still running here is the one before the next exercise: just looking back at this
        // one mustn't cut it short (starting any set stops it anyway).
        lastLoggedSetIdRef.current = [...sets].reverse().find((s) => s.completed)?.id ?? null;
        setPhase('review');
      } else {
        const ownsRest = restTimer.active && sets.some((s) => s.completed && s.id === restTimer.forSetId);
        if (ownsRest) lastLoggedSetIdRef.current = restTimer.forSetId;
        if (ownsRest && !restTimer.finished) {
          // Left this exact exercise mid-rest (e.g. hit back) and came back — resume the
          // countdown in progress instead of restarting from "ready".
          setPhase('resting');
        } else {
          // No rest owed, or it already ended (possibly while the app was killed with the
          // screen off) — either way, land on "ready" and wait for an explicit tap before
          // starting the next set. Auto-starting it here used to race against the global
          // rest timer resuming its own tick, producing two independent, disagreeing
          // stopwatches; requiring the tap means there's only ever one, and it always starts
          // from a real, current button press.
          if (ownsRest && restTimer.finished) restTimer.stop();
          setPhase('ready');
        }
      }
    } catch (err) {
      console.warn('Failed to load exercise session', err);
      setPhase('error');
    } finally {
      isLoadingRef.current = false;
    }
  }

  function beginCountdown() {
    enterWorkoutFocus(db).catch(() => {});
    // Ends whatever rest is still lingering (informationally) from the set that just
    // finished — from here on the working stopwatch is the only clock that matters.
    if (restTimer.active) restTimer.stop();
    if (countdownInterval.current) clearInterval(countdownInterval.current);
    setPhase('countdown');
    setCountdownN(3);
    playCountdownSound();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    // Anchored to a real timestamp (not a plain decrementing counter) so that locking the
    // phone right as this starts can't leave it stuck showing "3" forever — the moment the
    // screen wakes back up, the very next tick computes how many of the 3 seconds have
    // actually elapsed and catches up immediately, jumping straight into "working" if the
    // whole countdown already elapsed in the background.
    const startAt = Date.now();
    const countdownEndAt = startAt + 3000;
    countdownInterval.current = setInterval(() => {
      const now = Date.now();
      const elapsedSeconds = Math.floor((now - startAt) / 1000);
      const n = 3 - elapsedSeconds;
      if (n <= 0) {
        if (countdownInterval.current) clearInterval(countdownInterval.current);
        countdownInterval.current = null;
        // If the phone was locked through part (or all) of the countdown, real time already
        // passed the moment it should have flipped to "working" — seed the stopwatch with
        // that gap instead of starting fresh at 0, so it doesn't understate how long the set
        // has actually been going by however long the screen was off.
        const seedElapsed = Math.max(0, Math.round((now - countdownEndAt) / 1000));
        startWorking(seedElapsed);
      } else {
        setCountdownN(n);
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      }
    }, 1000);
  }

  function startWorking(seedElapsed = 0) {
    setWorkElapsed(seedElapsed);
    setPhase('working');
    workPausedRef.current = false;
    workPauseStartedAtRef.current = null;
    setWorkPaused(false);
    workStartedAtRef.current = Date.now() - seedElapsed * 1000;
    if (workInterval.current) clearInterval(workInterval.current);
    workInterval.current = setInterval(() => {
      if (workPausedRef.current || workStartedAtRef.current === null) return;
      setWorkElapsed(Math.round((Date.now() - workStartedAtRef.current) / 1000));
    }, 250);
  }

  function stopWorking() {
    if (workInterval.current) {
      clearInterval(workInterval.current);
      workInterval.current = null;
    }
  }

  function handleToggleWorkPause() {
    if (workPausedRef.current) {
      if (workPauseStartedAtRef.current !== null && workStartedAtRef.current !== null) {
        workStartedAtRef.current += Date.now() - workPauseStartedAtRef.current;
      }
      workPausedRef.current = false;
      workPauseStartedAtRef.current = null;
      setWorkPaused(false);
    } else {
      workPausedRef.current = true;
      workPauseStartedAtRef.current = Date.now();
      setWorkPaused(true);
    }
  }

  const activeWorkSet = workSets.find((s) => !s.completed) ?? null;

  /** Which of last session's sets formatLastValue shows for this one (an extra set falls back to the last). */
  function lastSetNumberFor(setNumber: number): number {
    return lastValues.some((v) => v.setNumber === setNumber)
      ? setNumber
      : lastValues[lastValues.length - 1]?.setNumber ?? setNumber;
  }

  function formatLastValue(setNumber: number): string | null {
    if (!routineExercise) return null;
    const last = lastValues.find((v) => v.setNumber === setNumber) ?? lastValues[lastValues.length - 1];
    if (!last || (last.weight == null && last.value == null)) return null;
    const metricInfo = METRIC_LABEL[routineExercise.exercise.metric];
    const parts: string[] = [];
    if (hasWeight(last.weight)) parts.push(`${fmtNum(last.weight)} kg`);
    if (last.value != null) parts.push(`${fmtNum(last.value)}${metricInfo.unit ? ` ${metricInfo.unit}` : ''}`);
    return parts.join(' × ');
  }

  /** The weight of the set at hand: the one prefilled for it, else last session's first set. */
  function currentWorkingWeight(): number | null {
    const own = activeWorkSet?.weight ?? [...workSets].reverse().find((s) => s.completed && s.weight != null)?.weight;
    if (own != null && own > 0) return own;
    const last = lastValues.find((v) => v.weight != null && v.weight > 0)?.weight;
    return last ?? null;
  }

  // Bar and plates only make sense on barbell lifts; machines/pulleys just get the percentages.
  const isBarbell = routineExercise ? usesBarbell(routineExercise.exercise.key, routineExercise.exercise.name) : false;

  function warmupSteps() {
    const w = currentWorkingWeight();
    return w != null ? warmupRamp(w, isBarbell ? barWeight : 0) : [];
  }

  /** The whole previous session at a glance: "25,5 kg × 8 · 8 · 7". */
  function lastSessionSummary(): string | null {
    return summarizeSets(lastValues);
  }

  /**
   * Double progression: once every set reached the top of the rep range, it's time for a bit more
   * weight; until then, same weight and one more rep.
   */
  function progressionHint(): string | null {
    if (!routineExercise) return null;
    const done = lastValues.filter((v) => v.value != null);
    if (done.length === 0) return null;
    const allTop = done.length >= routineExercise.targetSets && done.every((v) => (v.value ?? 0) >= routineExercise.targetMax);
    if (routineExercise.exercise.metric !== 'reps') {
      return allTop ? 'Llegaste al máximo en todas: hoy prueba con un poco más.' : null;
    }
    const weight = done.find((v) => hasWeight(v.weight))?.weight;
    if (allTop && weight != null) {
      const step = routineExercise.isBigLift ? 2.5 : 1.25;
      return `Hiciste ${routineExercise.targetMax} reps en todas: hoy prueba con ~${fmtNum(weight + step)} kg.`;
    }
    if (allTop) {
      // Body weight at the top of the range: there's no kilo to add, so make each rep harder.
      return `Hiciste ${routineExercise.targetMax} en todas: hazlo más difícil (más lento, pausa arriba, o un poco de lastre).`;
    }
    return weight != null ? 'Mismo peso y intenta sumar una repetición.' : 'Intenta sumar una repetición a lo de la última vez.';
  }

  function openLogModal(set: SetLog, mode: 'confirm' | 'edit') {
    setEditSetId(mode === 'edit' ? set.id : null);
    setModalWeight(hasWeight(set.weight) ? fmtNum(set.weight) : '');
    setModalValue(set.value != null ? fmtNum(set.value) : '');
    setModalRpe(set.rpe);
    setModalNote(set.note ?? '');
    setModalMode(mode);
  }

  function handleStopWorking() {
    if (!activeWorkSet) return;
    stopWorking();
    openLogModal(activeWorkSet, 'confirm');
  }

  // A drop set is logged as its own row attached to whichever set was just completed, rather
  // than through the working/resting phase machine — it's an immediate, no-rest continuation
  // at a lower weight, not a new "set" in the countdown/timer sense, so it deliberately never
  // touches phase/restTimer state. Kept possible any time a set has been logged this exercise,
  // not just right after the last one, since you might remember to add it a moment later.
  function openDropModal() {
    if (lastLoggedSetIdRef.current == null) return;
    // Suggests ~20 % less than the weight just used (or than the previous drop, for a chain of them).
    const parentId = lastLoggedSetIdRef.current;
    const previous =
      [...dropSets].reverse().find((d) => d.parentSetId === parentId && d.weight != null)?.weight ??
      workSets.find((s) => s.id === parentId)?.weight ??
      null;
    const step = previous != null && previous >= 20 ? 2.5 : 1;
    const suggested = previous != null && previous > 0 ? Math.round((previous * 0.8) / step) * step : null;
    setModalWeight(suggested != null && suggested > 0 ? fmtNum(suggested) : '');
    setModalValue('');
    setModalRpe(null);
    setModalNote('');
    setModalMode('drop');
  }

  async function handleConfirmDrop() {
    if (!exerciseLogId) {
      setModalMode(null);
      return;
    }
    const parentId = lastLoggedSetIdRef.current;
    const parent = workSets.find((s) => s.id === parentId);
    if (parentId == null || !parent) {
      setModalMode(null);
      return;
    }
    const weight = modalWeight === '' ? null : parseFloat(modalWeight.replace(',', '.'));
    const value = modalValue === '' ? null : parseFloat(modalValue.replace(',', '.'));
    try {
      const newId = await addDropSet(
        db,
        exerciseLogId,
        parentId,
        parent.setNumber,
        Number.isNaN(weight as number) ? null : weight,
        Number.isNaN(value as number) ? null : value,
        modalRpe
      );
      setDropSets((prev) => [
        ...prev,
        {
          id: newId,
          exerciseLogId,
          setNumber: parent.setNumber,
          isWarmup: false,
          weight: Number.isNaN(weight as number) ? null : weight,
          value: Number.isNaN(value as number) ? null : value,
          rpe: modalRpe,
          completed: true,
          restSeconds: null,
          note: null,
          isDrop: true,
          parentSetId: parentId,
          createdAt: new Date().toISOString(),
        },
      ]);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      sonar('serie');
    } catch (err) {
      console.warn('Failed to log drop set', err);
    }
    setModalMode(null);
  }

  async function handleConfirmLog() {
    if (modalMode === 'drop') {
      await handleConfirmDrop();
      return;
    }
    if (!routineExercise) return;
    const set =
      modalMode === 'edit' ? workSets.find((s) => s.id === (editSetId ?? lastLoggedSetIdRef.current)) : activeWorkSet;
    if (!set) {
      setModalMode(null);
      return;
    }

    const weight = modalWeight === '' ? null : parseFloat(modalWeight.replace(',', '.'));
    const value = modalValue === '' ? null : parseFloat(modalValue.replace(',', '.'));

    let isPR = false;
    let prText = '';
    if (weight != null && !Number.isNaN(weight) && weight > (bestWeight ?? 0)) {
      isPR = true;
      prText = `Nuevo récord de peso: ${fmtNum(weight)} kg`;
      setBestWeight(weight);
    } else if (value != null && !Number.isNaN(value) && value > (bestValue ?? 0)) {
      isPR = true;
      prText = 'Nueva mejor marca';
      setBestValue(value);
    }
    const wasConfirm = modalMode === 'confirm';
    if (isPR) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      sonar('record');
      setRecordBanner(prText);
      setTimeout(() => setRecordBanner(null), 4000);
    } else {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      // El disco que choca: una serie más (al corregir una ya hecha, solo la vibración).
      if (wasConfirm) sonar('serie');
    }

    const patch = {
      weight: Number.isNaN(weight as number) ? set.weight : weight,
      value: Number.isNaN(value as number) ? set.value : value,
      rpe: modalRpe,
      completed: wasConfirm ? true : set.completed,
      note: modalNote.trim() === '' ? null : modalNote.trim(),
    };
    await updateSet(db, set.id, patch);
    setWorkSets((prev) => prev.map((s) => (s.id === set.id ? { ...s, ...patch } : s)));
    setModalMode(null);

    if (!wasConfirm) return; // editing a past set — nothing else changes

    lastLoggedSetIdRef.current = set.id;
    const isLastSet = set.setNumber >= routineExercise.targetSets;
    // This exercise's own rest (set in Mi rutina) wins over the general one from Ajustes.
    const base =
      (routineExercise.restSeconds ?? (routineExercise.isBigLift ? settings.restBigSeconds : settings.restNormalSeconds)) +
      (isLastSet ? EXERCISE_TRANSITION_BUFFER_SECONDS : 0);

    // Learns from your own history: if this set's reps came in noticeably below what you
    // usually get at this weight (or below the routine's target), you're more fatigued than
    // usual, so give a bit more rest before the next one. The "learning" is just this
    // comparison re-run against your growing set history — no separate model to train.
    // Wrapped defensively: this must never be able to block logging the set itself.
    let fatigueMultiplier = 1;
    let fatigueReason: string | null = null;
    try {
      if (value != null && !Number.isNaN(value)) {
        const weightForCompare = Number.isNaN(weight as number) ? set.weight : weight;
        if (weightForCompare != null) {
          const historicalAvg = await getAverageRepsAtWeight(db, routineExercise.exerciseId, weightForCompare);
          if (historicalAvg != null && value < historicalAvg * 0.85) {
            fatigueMultiplier = 1.25;
            fatigueReason = `Menos reps de lo habitual a ${weightForCompare}kg (media: ${Math.round(historicalAvg)}) — un poco más de descanso.`;
          }
        }
        if (!fatigueReason && routineExercise.targetMin != null && value < routineExercise.targetMin) {
          fatigueMultiplier = 1.15;
          fatigueReason = 'Menos repeticiones que el objetivo — un poco más de descanso.';
        }
      }
    } catch (err) {
      console.warn('Failed to compute fatigue-based rest adjustment', err);
    }

    const adjusted = Math.round(adjustRestSeconds(base, modalRpe) * fatigueMultiplier);
    restBaseSecondsRef.current = adjusted;
    restStartedAtRef.current = Date.now();
    restTimer.start(adjusted, `${routineExercise.exercise.name} · serie ${set.setNumber}`, set.id);
    // After the last set there's nothing to wait for here: celebrate right away and let the
    // transition rest keep counting in the floating bar on the workout screen.
    const setsLeft = workSets.filter((s) => !s.completed && s.id !== set.id).length;
    setPhase(setsLeft > 0 ? 'resting' : 'celebration');
    if (fatigueReason) {
      setRestHintBanner(fatigueReason);
      setTimeout(() => setRestHintBanner(null), 5000);
    }
    syncWorkoutNotification(date, db).catch(() => {});
    syncWidget(db);
  }

  // How long the rest actually took, not just the planned duration — written to the set that
  // was just completed once rest ends, however it ends (naturally or skipped; both funnel
  // through the same "finishedNow" branch below, since skipping just zeroes the remaining time
  // and lets the normal finish path pick it up on the next tick). Best-effort: must never be
  // able to disrupt the actual rest/set flow if it fails.
  async function recordActualRest(setId: number) {
    if (restStartedAtRef.current == null) return;
    const elapsed = Math.round((Date.now() - restStartedAtRef.current) / 1000);
    restStartedAtRef.current = null;
    if (elapsed <= 0) return;
    try {
      await updateSet(db, setId, { restSeconds: elapsed });
    } catch (err) {
      console.warn('Failed to record actual rest duration', err);
    }
  }

  // Rest ending on its own (or skipped): switch from the live countdown ring to a "ready"
  // screen with an explicit "Empezar serie N" button — deliberately NOT an automatic 3-2-1
  // here. Auto-starting the next set the instant the timer hit zero used to race against the
  // rest timer resuming its own tick after the screen was backgrounded, producing two
  // independent stopwatches that disagreed with each other. Requiring a tap means the working
  // stopwatch only ever starts from a real, current button press.
  const prevRestFinished = useRef(false);
  useEffect(() => {
    const ownsTimer = restTimer.active && restTimer.forSetId === lastLoggedSetIdRef.current;
    const finishedNow = ownsTimer && restTimer.finished;
    if (finishedNow && !prevRestFinished.current && phase === 'resting') {
      const remaining = workSets.filter((s) => !s.completed);
      if (lastLoggedSetIdRef.current != null) recordActualRest(lastLoggedSetIdRef.current).catch(() => {});
      // Stop the global timer the moment rest actually ends, whether or not there's another
      // set to do — otherwise it keeps counting up in the background bar as if a set were
      // already in progress, which reads as an auto-started counter even though nothing has.
      restTimer.stop();
      setPhase(remaining.length > 0 ? 'ready' : 'celebration');
    }
    prevRestFinished.current = finishedNow;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restTimer.active, restTimer.finished, phase, workSets]);

  function handleSkipRest() {
    if (restTimer.active && !restTimer.finished) {
      restTimer.addSeconds(-restTimer.remainingSeconds);
    }
  }

  function handleTogglePause() {
    if (restTimer.paused) restTimer.resume();
    else restTimer.pause();
  }

  function handleSubtractRest() {
    if (restTimer.active && !restTimer.finished && !restTimer.paused) {
      restTimer.addSeconds(-15);
    }
  }

  function handleViewPreviousSet() {
    const set = workSets.find((s) => s.id === lastLoggedSetIdRef.current);
    if (set) openLogModal(set, 'edit');
  }

  async function handleConfirmNextWeight() {
    setNextWeightModalVisible(false);
    const nextWeight = parseFloat(nextWeightText.replace(',', '.'));
    setNextWeightText('');
    if (!routineExercise || Number.isNaN(nextWeight)) return;

    // The next set starts out with this weight, so "Terminar serie" already has it filled in.
    const nextSet = activeWorkSet;
    if (nextSet) {
      updateSet(db, nextSet.id, { weight: nextWeight }).catch((err) => console.warn('Failed to save next weight', err));
      setWorkSets((prev) => prev.map((s) => (s.id === nextSet.id ? { ...s, weight: nextWeight } : s)));
    }
    if (!restTimer.active || restTimer.finished) return; // rest already over: nothing left to adjust

    try {
      const lastCompleted = [...workSets].reverse().find((s) => s.completed && s.weight != null);
      const lastWeight = lastCompleted?.weight ?? null;
      if (lastWeight == null || nextWeight <= lastWeight) return; // not actually heavier — nothing to adjust

      let extraSeconds = 0;
      let reason = '';
      const [avgAtLast, avgAtNext] = await Promise.all([
        getAverageRepsAtWeight(db, routineExercise.exerciseId, lastWeight),
        getAverageRepsAtWeight(db, routineExercise.exerciseId, nextWeight),
      ]);
      if (avgAtLast != null && avgAtNext != null && avgAtNext < avgAtLast) {
        // Real history at both weights: scale the extra rest to how much your reps have
        // actually dropped off at the heavier weight in the past.
        const dropRatio = Math.min(0.6, Math.max(0, 1 - avgAtNext / avgAtLast));
        extraSeconds = Math.round(restTimer.totalSeconds * dropRatio);
        reason = `Con ${fmtNum(nextWeight)} kg sueles hacer menos reps (${Math.round(avgAtNext)} vs ${Math.round(avgAtLast)}) — +${extraSeconds}s.`;
      } else {
        // No history at the new weight yet — a simple fallback: scale with how much heavier it is.
        const increasePct = (nextWeight - lastWeight) / lastWeight;
        extraSeconds = Math.round(Math.min(60, increasePct * 90));
        if (extraSeconds > 0) reason = `Peso más alto que antes — +${extraSeconds}s de descanso.`;
      }

      if (extraSeconds > 0) {
        restTimer.addSeconds(extraSeconds);
        setRestHintBanner(reason);
        setTimeout(() => setRestHintBanner(null), 5000);
      }
    } catch (err) {
      console.warn('Failed to compute next-weight rest adjustment', err);
    }
  }

  async function handleAddExtraSet() {
    if (!exerciseLogId) return;
    await addExtraWorkingSet(db, exerciseLogId);
    await load();
  }

  async function handleFinishExercise() {
    if (exerciseLogId) await setExerciseLogNotes(db, exerciseLogId, exerciseNotes);
    router.back();
  }

  function handleResetExercise() {
    if (!exerciseLogId || !routineExercise) return;
    Alert.alert(
      'Reiniciar ejercicio',
      `Se borrarán todas las series de "${routineExercise.exercise.name}" de hoy. No se puede deshacer.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Reiniciar',
          style: 'destructive',
          onPress: async () => {
            if (restTimer.active && restTimer.forSetId === lastLoggedSetIdRef.current) restTimer.stop();
            stopWorking();
            if (countdownInterval.current) clearInterval(countdownInterval.current);
            setPhase('loading');
            await resetExerciseLog(db, exerciseLogId);
            await load();
          },
        },
      ]
    );
  }

  if (phase === 'loading') {
    return (
      <ThemedView style={styles.centerFill}>
        <ActivityIndicator color={theme.primary} />
      </ThemedView>
    );
  }

  if (phase === 'error' || !routineExercise) {
    return (
      <ThemedView style={styles.centerFill}>
        <ThemedText themeColor="textSecondary">No se pudo cargar este ejercicio.</ThemedText>
        <Pressable onPress={() => void load()} style={[styles.retryButton, { backgroundColor: theme.primary }]}>
          <ThemedText type="smallBold" themeColor="sobrePrimario">
            Reintentar
          </ThemedText>
        </Pressable>
      </ThemedView>
    );
  }

  const { exercise, targetSets, targetMin, targetMax } = routineExercise;
  const ringMode: RingMode = phase === 'working' ? 'working' : phase === 'resting' ? 'resting' : 'idle';
  const setLabel = activeWorkSet
    ? `Serie ${activeWorkSet.setNumber} de ${targetSets}`
    : `Serie ${targetSets} de ${targetSets}`;

  const nemeus = theme.diseno.id === 'nemeus';
  const indiceRuta = ruta ? ruta.lista.findIndex((r) => r.id === routineExercise.id) : -1;
  const hechasAqui = workSets.filter((s) => s.completed).length;
  const partesRuta =
    ruta && indiceRuta >= 0
      ? ruta.partes.map((p, i) => (i === indiceRuta ? Math.min(1, hechasAqui / Math.max(1, targetSets)) : p))
      : null;
  const serieTexto =
    phase === 'review' || phase === 'celebration' || !activeWorkSet
      ? 'hecho'
      : `serie ${activeWorkSet.setNumber} de ${Math.max(targetSets, workSets.length)}`;
  const posicion =
    ruta && indiceRuta >= 0
      ? `Ejercicio ${indiceRuta + 1} de ${ruta.lista.length} · ${serieTexto}`
      : serieTexto.charAt(0).toUpperCase() + serieTexto.slice(1);
  // El siguiente que falta: primero los de después en la rutina, luego los que se quedaron atrás.
  const siguiente =
    partesRuta && ruta
      ? ruta.lista.find((_, i) => i > indiceRuta && partesRuta[i] < 1) ??
        ruta.lista.find((_, i) => i < indiceRuta && partesRuta[i] < 1) ??
        null
      : null;

  return (
    <ThemedView style={styles.fill}>
      <ThemedStackScreen
        options={{
          title: nemeus ? '' : exercise.name,
          headerRight: () => (
            <View style={styles.headerButtons}>
              {isBarbell && (
                <Pressable
                  onPress={() => setPlateWeight(currentWorkingWeight())}
                  hitSlop={12}
                  style={styles.headerButton}
                  accessibilityLabel="Calculadora de discos">
                  <Ionicons name="disc-outline" size={22} color={theme.text} />
                </Pressable>
              )}
              <Pressable onPress={handleResetExercise} hitSlop={12} style={styles.headerButton}>
                <Ionicons name="refresh" size={22} color={theme.text} />
              </Pressable>
            </View>
          ),
        }}
      />
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {nemeus && (
          <CabezaEjercicioNemeus
            partes={partesRuta}
            actual={indiceRuta}
            posicion={posicion}
            nombre={exercise.name}
            detalle={`${exercise.muscleGroup} · ${formatTargetRange(exercise.metric, targetMin, targetMax, targetSets)}`}
          />
        )}

        {EXERCISE_IMAGES[exercise.key] && phase === 'ready' && (
          <Image
            source={EXERCISE_IMAGES[exercise.key]}
            style={styles.exampleImage}
            contentFit="cover"
            transition={150}
          />
        )}

        {!nemeus && (
          <ThemedText type="small" themeColor="textSecondary">
            {exercise.muscleGroup} · {formatTargetRange(exercise.metric, targetMin, targetMax, targetSets)}
          </ThemedText>
        )}

        {recordBanner && (
          <View style={[styles.noteBox, styles.noteRow, { backgroundColor: theme.warningSoft }]}>
            <Ionicons name="trophy" size={18} color={theme.warning} />
            <ThemedText type="smallBold" themeColor="warning" style={styles.noteText}>
              {recordBanner}
            </ThemedText>
          </View>
        )}

        {phase === 'ready' && (
          <View style={[styles.readyBox, nemeus && styles.readyBoxNemeus]}>
            {formatLastValue(activeWorkSet?.setNumber ?? 1) && (
              <View style={[styles.lastValueCard, theme.tarjeta]}>
                <Ionicons name="time-outline" size={18} color={theme.primary} />
                <View style={{ flex: 1, gap: 2 }}>
                  <ThemedText type="small" themeColor="textSecondary">
                    Última vez · serie {lastSetNumberFor(activeWorkSet?.setNumber ?? 1)}
                  </ThemedText>
                  <ThemedText type="smallBold">{formatLastValue(activeWorkSet?.setNumber ?? 1)}</ThemedText>
                  {lastSessionSummary() && (
                    <ThemedText type="small" themeColor="textSecondary">
                      Toda la sesión: {lastSessionSummary()}
                    </ThemedText>
                  )}
                  {!workSets.some((s) => s.completed) && progressionHint() && (
                    <View style={styles.hintRow}>
                      <Ionicons name="trending-up" size={15} color={theme.success} />
                      <ThemedText type="small" style={{ color: theme.success, flex: 1, fontWeight: '600' }}>
                        {progressionHint()}
                      </ThemedText>
                    </View>
                  )}
                </View>
              </View>
            )}

            {/* Ramp-up sets before the first heavy set: not logged, just a guide (tap = plates). */}
            {routineExercise.isBigLift && !workSets.some((s) => s.completed) && warmupSteps().length > 0 && (
              <View style={[styles.guideCard, theme.tarjeta]}>
                <View style={styles.hintRow}>
                  <Ionicons name="flame-outline" size={16} color={theme.primary} />
                  <ThemedText type="smallBold" style={{ flex: 1 }}>
                    Series de aproximación
                  </ThemedText>
                </View>
                <ThemedText type="small" themeColor="textSecondary">
                  Para llegar caliente a {fmtNum(currentWorkingWeight() ?? 0)} kg. No hace falta apuntarlas.
                </ThemedText>
                {warmupSteps().map((step) => (
                  <Pressable
                    key={step.weight}
                    onPress={() => isBarbell && setPlateWeight(step.weight)}
                    disabled={!isBarbell}
                    style={styles.warmupRow}>
                    <ThemedText type="smallBold" style={styles.warmupWeight}>
                      {fmtNum(step.weight)} kg × {step.reps}
                    </ThemedText>
                    <ThemedText type="small" themeColor="textSecondary" style={{ flex: 1 }}>
                      {step.label}
                    </ThemedText>
                    {isBarbell && <Ionicons name="disc-outline" size={16} color={theme.textSecondary} />}
                  </Pressable>
                ))}
              </View>
            )}

            {EXERCISE_GUIDES[exercise.key] && (
              <View style={[styles.guideCard, theme.tarjeta]}>
                <ThemedText type="smallBold">Cómo hacerlo</ThemedText>
                <ThemedText type="small" themeColor="textSecondary" style={styles.guideDescription}>
                  {EXERCISE_GUIDES[exercise.key].description}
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

            <SetsToday sets={workSets} drops={dropSets} metric={exercise.metric} onEdit={(s) => openLogModal(s, 'edit')} />
          </View>
        )}

        {phase === 'review' && (
          <View style={styles.section}>
            <View style={[styles.reviewHeader, { backgroundColor: theme.successSoft }]}>
              <Ionicons name="checkmark-circle" size={22} color={theme.success} />
              <ThemedText type="smallBold" style={{ color: theme.success, flex: 1 }}>
                Ejercicio completado
              </ThemedText>
            </View>
            <SetsToday sets={workSets} drops={dropSets} metric={exercise.metric} onEdit={(s) => openLogModal(s, 'edit')} />
            <View style={styles.reviewActions}>
              <Pressable onPress={openDropModal} style={[styles.reviewAction, { backgroundColor: theme.backgroundElement }]}>
                <Ionicons name="trending-down-outline" size={18} color={theme.text} />
                <ThemedText type="smallBold">Drop set</ThemedText>
              </Pressable>
              <Pressable onPress={handleAddExtraSet} style={[styles.reviewAction, { backgroundColor: theme.backgroundElement }]}>
                <Ionicons name="add-circle-outline" size={18} color={theme.text} />
                <ThemedText type="smallBold">Una serie más</ThemedText>
              </Pressable>
            </View>
            <TextInput
              value={exerciseNotes}
              onChangeText={setExerciseNotes}
              placeholder="Notas de este ejercicio (para la próxima vez)…"
              placeholderTextColor={theme.textSecondary}
              multiline
              style={[styles.reviewNotes, { color: theme.text, backgroundColor: theme.backgroundElement }]}
            />
            <Pressable onPress={handleFinishExercise} style={[styles.startNowButton, { backgroundColor: theme.primary, alignSelf: 'stretch', alignItems: 'center' }]}>
              <ThemedText type="smallBold" themeColor="sobrePrimario">
                Listo
              </ThemedText>
            </Pressable>
          </View>
        )}

        {phase === 'countdown' && <CountdownCircle value={countdownN} />}

        {(phase === 'working' || phase === 'resting') && (
          <View style={styles.section}>
            <ActiveSetRing
              exerciseName={exercise.name}
              setLabel={setLabel}
              mode={ringMode}
              remainingSeconds={restTimer.remainingSeconds}
              totalSeconds={restTimer.totalSeconds}
              elapsedSeconds={workElapsed}
              onPress={phase === 'resting' ? handleSkipRest : handleStopWorking}
              onOpenGuide={() => router.navigate(`/exercise/${exercise.key}`)}
            />

            {phase === 'resting' && (
              <>
                {restHintBanner && (
                  <View style={[styles.noteBox, styles.noteRow, { backgroundColor: theme.backgroundElement }]}>
                    <Ionicons name="timer-outline" size={18} color={theme.textSecondary} />
                    <ThemedText type="small" themeColor="textSecondary" style={styles.noteText}>
                      {restHintBanner}
                    </ThemedText>
                  </View>
                )}
                <View style={styles.restActionsRow}>
                  <RestActionButton
                    icon={restTimer.paused ? 'play' : 'pause'}
                    label={restTimer.paused ? 'Reanudar' : 'Pausar'}
                    onPress={handleTogglePause}
                  />
                  <RestActionButton icon="remove-circle-outline" label="-15s" onPress={handleSubtractRest} />
                  <RestActionButton icon="create-outline" label="Serie anterior" onPress={handleViewPreviousSet} />
                  {activeWorkSet && !isBodyweight(exercise.key) && (
                    <RestActionButton
                      icon="barbell-outline"
                      label="Más peso"
                      onPress={() => setNextWeightModalVisible(true)}
                    />
                  )}
                  <RestActionButton icon="trending-down-outline" label="Drop set" onPress={openDropModal} />
                </View>
              </>
            )}

            {phase === 'working' && (
              <View style={styles.restActionsRow}>
                <RestActionButton
                  icon={workPaused ? 'play' : 'pause'}
                  label={workPaused ? 'Reanudar' : 'Pausar'}
                  onPress={handleToggleWorkPause}
                />
              </View>
            )}

            <View style={styles.setDotsRow}>
              {workSets.map((s) => (
                <View
                  key={s.id}
                  style={[styles.setDot, { backgroundColor: s.completed ? theme.primary : theme.backgroundSelected }]}
                />
              ))}
            </View>

            {dropSets.filter((d) => d.parentSetId === lastLoggedSetIdRef.current).length > 0 && (
              <View style={styles.noteRow}>
                <Ionicons name="trending-down" size={16} color={theme.primary} />
                <ThemedText type="small" themeColor="textSecondary" style={styles.dropSetsLine}>
                  Drop set:{' '}
                  {dropSets
                    .filter((d) => d.parentSetId === lastLoggedSetIdRef.current)
                    .map((d) => `${d.weight != null ? `${fmtNum(d.weight)} kg` : '?'} × ${d.value != null ? fmtNum(d.value) : '?'}`)
                    .join(' · ')}
                </ThemedText>
              </View>
            )}

            {/* What to aim for in the set under way (or the next one while resting). */}
            {activeWorkSet && (
              <View style={[styles.lastValueCard, styles.duringSetCard, theme.tarjeta]}>
                <Ionicons name="flag-outline" size={18} color={theme.primary} />
                <View style={{ flex: 1, gap: 2 }}>
                  <ThemedText type="small" themeColor="textSecondary">
                    {phase === 'resting' ? `Siguiente · serie ${activeWorkSet.setNumber}` : 'Objetivo'}
                    {' · '}
                    {targetMin}–{targetMax} {METRIC_LABEL[exercise.metric].unit || 'reps'}
                  </ThemedText>
                  {formatLastValue(activeWorkSet.setNumber) && (
                    <ThemedText type="smallBold">Última vez: {formatLastValue(activeWorkSet.setNumber)}</ThemedText>
                  )}
                </View>
              </View>
            )}
          </View>
        )}

        {exercise.substituteNote && (
          <View style={[styles.noteBox, styles.noteRow, { backgroundColor: theme.backgroundElement }]}>
            <Ionicons name="bulb-outline" size={18} color={theme.primary} />
            <ThemedText type="small" themeColor="textSecondary" style={styles.noteText}>
              {exercise.substituteNote}
            </ThemedText>
          </View>
        )}

        {nemeus && siguiente && (
          <DespuesNemeus nombre={siguiente.nombre} objetivo={siguiente.objetivo} orden={3} />
        )}
      </ScrollView>

      {/* Always at hand: the tips and ramp-up sets above can be long, the start button never scrolls away. */}
      {phase === 'ready' && (
        <View style={[styles.stickyFooter, { backgroundColor: theme.background, borderTopColor: theme.border }, nemeus && styles.sinBorde]}>
          <View style={styles.setDotsRow}>
            {workSets.map((s) => (
              <View
                key={s.id}
                style={[styles.setDot, { backgroundColor: s.completed ? theme.primary : theme.backgroundSelected }]}
              />
            ))}
          </View>
          <Pressable onPress={beginCountdown} style={[styles.startNowButton, { backgroundColor: theme.primary }]}>
            <Ionicons name="play" size={18} color={theme.sobrePrimario} />
            <ThemedText type="smallBold" themeColor="sobrePrimario">
              {workSets.some((s) => s.completed)
                ? `Empezar serie ${activeWorkSet?.setNumber ?? ''} de ${Math.max(targetSets, workSets.length)}`
                : 'Empezar ya'}
            </ThemedText>
          </Pressable>
        </View>
      )}

      <SetLogModal
        visible={modalMode !== null}
        title={
          modalMode === 'edit'
            ? `Editar serie ${workSets.find((s) => s.id === (editSetId ?? lastLoggedSetIdRef.current))?.setNumber ?? ''}`
            : modalMode === 'drop'
              ? 'Drop set'
              : `Serie ${activeWorkSet?.setNumber ?? ''} completada`
        }
        metric={exercise.metric}
        askWeight={!isBodyweight(exercise.key) || modalMode === 'drop'}
        hint={modalMode === 'drop' ? 'Sin descansar: baja ~20 % el peso y sigue hasta casi el fallo.' : null}
        lastHint={
          modalMode === 'drop'
            ? null
            : formatLastValue(
                modalMode === 'edit'
                  ? workSets.find((s) => s.id === (editSetId ?? lastLoggedSetIdRef.current))?.setNumber ?? 1
                  : activeWorkSet?.setNumber ?? 1
              )
        }
        weightText={modalWeight}
        valueText={modalValue}
        rpe={modalRpe}
        noteText={modalNote}
        onChangeWeight={setModalWeight}
        onChangeValue={setModalValue}
        onChangeRpe={setModalRpe}
        onChangeNote={setModalNote}
        onConfirm={handleConfirmLog}
        confirmLabel={modalMode === 'edit' ? 'Guardar' : modalMode === 'drop' ? 'Añadir' : 'Terminar'}
        onClose={() => setModalMode(null)}
      />

      <PlateCalculatorModal
        visible={plateWeight !== undefined}
        initialWeight={plateWeight ?? null}
        onClose={() => {
          setPlateWeight(undefined);
          getSetting(db, 'barWeight').then((v) => v != null && setBarWeight(Number(v))).catch(() => {});
        }}
      />

      <NextWeightModal
        visible={nextWeightModalVisible}
        weightText={nextWeightText}
        currentWeight={[...workSets].reverse().find((s) => s.completed && s.weight != null)?.weight ?? null}
        onChangeWeight={setNextWeightText}
        onConfirm={handleConfirmNextWeight}
        onClose={() => setNextWeightModalVisible(false)}
      />

      <ExerciseCompleteModal
        visible={phase === 'celebration'}
        exerciseName={exercise.name}
        summary={summarizeSets(workSets.filter((s) => s.completed))}
        restSeconds={restTimer.active && !restTimer.finished ? restTimer.remainingSeconds : null}
        notes={exerciseNotes}
        onChangeNotes={setExerciseNotes}
        onContinue={handleFinishExercise}
      />
    </ThemedView>
  );
}

function formatSet(s: SetLog, metric: string): string {
  const value = s.value != null ? String(s.value).replace('.', ',') : '–';
  const unit = metric === 'reps' ? '' : ` ${METRIC_LABEL[metric]?.unit ?? ''}`;
  return hasWeight(s.weight) ? `${String(s.weight).replace('.', ',')} kg × ${value}${unit}` : `${value}${unit || ' reps'}`;
}

/** The sets already done today, tappable to correct any of them. */
function SetsToday({
  sets,
  drops,
  metric,
  onEdit,
}: {
  sets: SetLog[];
  drops: SetLog[];
  metric: string;
  onEdit: (set: SetLog) => void;
}) {
  const theme = useTheme();
  const done = sets.filter((s) => s.completed);
  if (done.length === 0) return null;
  return (
    <View style={[styles.todayCard, theme.tarjeta]}>
      <ThemedText type="smallBold">Series de hoy</ThemedText>
      {done.map((s) => {
        const rpe = RPE_OPTIONS.find((o) => o.value === s.rpe)?.label;
        const childDrops = drops.filter((d) => d.parentSetId === s.id);
        return (
          <Pressable key={s.id} onPress={() => onEdit(s)} style={({ pressed }) => [styles.todayRow, { opacity: pressed ? 0.6 : 1 }]}>
            <View style={[styles.todayNum, { backgroundColor: theme.primarySoft }]}>
              <ThemedText type="small" style={{ color: theme.primary, fontWeight: '700' }}>
                {s.setNumber}
              </ThemedText>
            </View>
            <View style={{ flex: 1 }}>
              <ThemedText type="smallBold">{formatSet(s, metric)}</ThemedText>
              {childDrops.length > 0 && (
                <View style={styles.noteRow}>
                  <Ionicons name="trending-down" size={14} color={theme.primary} />
                  <ThemedText type="small" themeColor="textSecondary" style={styles.noteText}>
                    {childDrops.map((d) => formatSet(d, metric)).join(' · ')}
                  </ThemedText>
                </View>
              )}
              {s.note ? (
                <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                  “{s.note}”
                </ThemedText>
              ) : null}
            </View>
            {rpe && (
              <ThemedText type="small" themeColor="textSecondary">
                {rpe}
              </ThemedText>
            )}
            <Ionicons name="create-outline" size={16} color={theme.textSecondary} />
          </Pressable>
        );
      })}
      <ThemedText type="small" themeColor="textSecondary">
        Toca una serie para corregirla.
      </ThemedText>
    </View>
  );
}

/** 25.5 → "25,5" */
function fmtNum(n: number): string {
  return String(Math.round(n * 100) / 100).replace('.', ',');
}

/** A session's sets in one line: "25,5 kg × 8 · 8 · 7", or "25×8 · 27,5×6" when the weight changed. */
function summarizeSets(sets: { weight: number | null; value: number | null }[]): string | null {
  const done = sets.filter((v) => v.value != null);
  if (done.length === 0) return null;
  const weights = new Set(done.map((v) => (hasWeight(v.weight) ? v.weight : 0)));
  if (weights.size === 1) {
    const w = done[0].weight;
    return `${hasWeight(w) ? `${fmtNum(w)} kg × ` : ''}${done.map((v) => fmtNum(v.value!)).join(' · ')}`;
  }
  return done.map((v) => `${hasWeight(v.weight) ? `${fmtNum(v.weight)}×` : ''}${fmtNum(v.value!)}`).join(' · ');
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  todayCard: { alignSelf: 'stretch', borderRadius: Spacing.three, padding: Spacing.three, gap: Spacing.two },
  todayRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingVertical: 2 },
  todayNum: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  reviewHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, padding: Spacing.three, borderRadius: Spacing.three, alignSelf: 'stretch' },
  reviewActions: { flexDirection: 'row', gap: Spacing.two, alignSelf: 'stretch' },
  reviewAction: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: Spacing.three, borderRadius: Spacing.three },
  reviewNotes: { alignSelf: 'stretch', borderRadius: Spacing.three, padding: Spacing.three, minHeight: 64, textAlignVertical: 'top', fontSize: 15 },
  centerFill: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.three },
  scroll: {
    padding: Spacing.four,
    gap: Spacing.three,
    paddingBottom: Spacing.six,
  },
  exampleImage: {
    width: '100%',
    height: 200,
    borderRadius: Spacing.three,
  },
  noteBox: {
    borderRadius: Spacing.two,
    padding: Spacing.two,
  },
  noteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  noteText: {
    flex: 1,
  },
  readyBox: {
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.three,
  },
  startNowButton: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.three + 2,
    borderRadius: Spacing.four,
  },
  readyBoxNemeus: { paddingTop: 0 },
  sinBorde: { borderTopWidth: 0 },
  stickyFooter: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.four,
    gap: Spacing.two,
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  section: {
    gap: Spacing.two,
    alignItems: 'center',
  },
  // All the rest actions on one even row (five used to wrap as 4 + a lonely "Drop set").
  restActionsRow: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: Spacing.one,
    marginTop: Spacing.two,
  },
  restActionCol: {
    flexGrow: 1,
    flexBasis: 0,
    minWidth: 0,
    maxWidth: 90,
    alignItems: 'center',
    gap: 6,
  },
  restActionLabel: {
    fontSize: 12,
    lineHeight: 15,
    textAlign: 'center',
  },
  restActionButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hintRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  duringSetCard: {
    marginTop: Spacing.three,
  },
  lastValueCard: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderRadius: Spacing.three,
    padding: Spacing.three,
  },
  guideCard: {
    width: '100%',
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: 6,
  },
  guideDescription: {
    lineHeight: 18,
  },
  tipRow: {
    flexDirection: 'row',
    gap: 6,
  },
  tipText: {
    flex: 1,
    lineHeight: 17,
  },
  setDotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  setDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  dropSetsLine: {
    textAlign: 'center',
    marginTop: 4,
  },
  retryButton: {
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
    borderRadius: Spacing.three,
  },
  headerButton: {
    paddingHorizontal: Spacing.two,
  },
  headerButtons: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  warmupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: 6,
  },
  warmupWeight: {
    minWidth: 96,
  },
});
