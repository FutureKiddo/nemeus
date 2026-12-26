import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { ThemedStackScreen } from '@/components/ThemedStackScreen';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { COOLDOWN_STRETCHES } from '@/constants/cooldown';
import { Spacing } from '@/constants/theme';
import { getOrCreateWorkout, getRoutineForDate, setCooldownCompleted } from '@/db/queries';
import { useTheme } from '@/hooks/use-theme';
import { formatClock, weekdayOf } from '@/utils/dates';
import { useCountdownSound } from '@/utils/useCountdownSound';

const SIZE = 208;
const STROKE = 10;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

type Phase = 'loading' | 'stretching';

export default function CooldownScreen() {
  const { date } = useLocalSearchParams<{ date: string }>();
  const db = useSQLiteContext();
  const theme = useTheme();
  const router = useRouter();
  const playDoneSound = useCountdownSound();

  const [phase, setPhase] = useState<Phase>('loading');
  const [workoutId, setWorkoutId] = useState<number | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [remaining, setRemaining] = useState(COOLDOWN_STRETCHES[0]?.seconds ?? 0);
  const [paused, setPaused] = useState(false);

  const interval = useRef<ReturnType<typeof setInterval> | null>(null);
  const startedAtRef = useRef<number | null>(null);
  const buzzedRef = useRef(false);

  useEffect(() => {
    (async () => {
      const wd = weekdayOf(date);
      const routine = await getRoutineForDate(db, date);
      const workout = await getOrCreateWorkout(db, date, wd, routine?.day.id ?? null);
      setWorkoutId(workout.id);
      setPhase('stretching');
    })().catch((err) => {
      console.warn('No se pudo preparar el enfriamiento', err);
      setPhase('stretching');
    });
    return () => {
      if (interval.current) clearInterval(interval.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date]);

  /** Runs the clock of a stretch from `left` seconds (the full time unless resuming a pause). */
  function beginStep(index: number, left?: number) {
    const step = COOLDOWN_STRETCHES[index];
    if (!step) return;
    const from = left ?? step.seconds;
    setRemaining(from);
    setPaused(false);
    buzzedRef.current = from <= 0;
    startedAtRef.current = Date.now() - (step.seconds - from) * 1000;
    if (interval.current) clearInterval(interval.current);
    interval.current = setInterval(() => {
      const elapsed = Math.round((Date.now() - (startedAtRef.current ?? Date.now())) / 1000);
      const left = Math.max(0, step.seconds - elapsed);
      setRemaining(left);
      if (left <= 0 && !buzzedRef.current) {
        buzzedRef.current = true;
        if (interval.current) clearInterval(interval.current);
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        playDoneSound();
      }
    }, 250);
  }

  useEffect(() => {
    if (phase === 'stretching') beginStep(stepIndex);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, stepIndex]);

  function togglePause() {
    if (paused) {
      beginStep(stepIndex, remaining);
    } else {
      if (interval.current) clearInterval(interval.current);
      setPaused(true);
    }
  }

  function previousStretch() {
    if (stepIndex === 0) beginStep(0);
    else setStepIndex((i) => i - 1);
  }

  function nextStretch() {
    if (stepIndex + 1 >= COOLDOWN_STRETCHES.length) {
      void finish();
    } else {
      setStepIndex((i) => i + 1);
    }
  }

  async function finish() {
    if (interval.current) clearInterval(interval.current);
    if (workoutId) await setCooldownCompleted(db, workoutId, true);
    router.back();
  }

  if (phase === 'loading') {
    return (
      <ThemedView style={styles.centerFill}>
        <ActivityIndicator color={theme.primary} />
      </ThemedView>
    );
  }

  const step = COOLDOWN_STRETCHES[stepIndex];
  const isLast = stepIndex + 1 >= COOLDOWN_STRETCHES.length;
  const progress = step && step.seconds > 0 ? remaining / step.seconds : 1;
  const offset = CIRCUMFERENCE * (1 - progress);

  return (
    <ThemedView style={styles.fill}>
      <ThemedStackScreen options={{ title: 'Enfriamiento' }} />
      <View style={styles.scroll}>
        {step && (
          <View style={styles.section}>
            <View style={[styles.iconBox, { backgroundColor: theme.primarySoft }]}>
              <Ionicons name={step.icon} size={72} color={theme.primary} />
            </View>

            <ThemedText type="small" themeColor="textSecondary">
              Estiramiento {stepIndex + 1} de {COOLDOWN_STRETCHES.length}
            </ThemedText>
            <ThemedText type="subtitle" style={styles.stepText}>
              {step.text}
            </ThemedText>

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
                <Circle
                  cx={SIZE / 2}
                  cy={SIZE / 2}
                  r={RADIUS}
                  stroke={theme.primary}
                  strokeWidth={STROKE}
                  fill="none"
                  strokeDasharray={`${CIRCUMFERENCE} ${CIRCUMFERENCE}`}
                  strokeDashoffset={offset}
                  strokeLinecap="round"
                  transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
                />
              </Svg>
              <View style={[styles.ringCenter, { pointerEvents: 'none' }]}>
                <ThemedText type="title" style={styles.ringTime}>
                  {formatClock(remaining)}
                </ThemedText>
                {(paused || remaining <= 0) && (
                  <ThemedText type="small" themeColor="textSecondary">
                    {remaining <= 0 ? '¡Hecho!' : 'En pausa'}
                  </ThemedText>
                )}
              </View>
            </View>

            <View style={styles.setDotsRow}>
              {COOLDOWN_STRETCHES.map((s, i) => (
                <View
                  key={s.text}
                  style={[
                    styles.setDot,
                    { backgroundColor: i <= stepIndex ? theme.primary : theme.backgroundSelected },
                  ]}
                />
              ))}
            </View>

            <View style={styles.controlsRow}>
              <Pressable
                onPress={previousStretch}
                hitSlop={8}
                style={[styles.roundButton, { backgroundColor: theme.backgroundSelected }]}>
                <Ionicons name="play-skip-back" size={20} color={theme.text} />
              </Pressable>
              <Pressable
                onPress={togglePause}
                disabled={remaining <= 0}
                hitSlop={8}
                style={[styles.roundButton, { backgroundColor: theme.backgroundSelected, opacity: remaining <= 0 ? 0.4 : 1 }]}>
                <Ionicons name={paused ? 'play' : 'pause'} size={20} color={theme.text} />
              </Pressable>
            </View>

            <Pressable onPress={nextStretch} style={[styles.mainButton, { backgroundColor: theme.primary }]}>
              <ThemedText type="smallBold" themeColor="sobrePrimario">
                {isLast ? 'Terminar enfriamiento' : 'Siguiente estiramiento'}
              </ThemedText>
            </Pressable>
            {!isLast && (
              <Pressable onPress={() => void finish()} hitSlop={8}>
                <ThemedText type="small" themeColor="textSecondary">
                  Marcar todo como hecho
                </ThemedText>
              </Pressable>
            )}
          </View>
        )}
      </View>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  centerFill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  scroll: {
    flex: 1,
    padding: Spacing.four,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
  },
  section: {
    alignItems: 'center',
    gap: Spacing.three,
    width: '100%',
  },
  iconBox: {
    width: '100%',
    height: 160,
    borderRadius: Spacing.three,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: {
    textAlign: 'center',
  },
  ringBox: {
    width: SIZE,
    height: SIZE,
  },
  ringCenter: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringTime: {
    fontSize: 40,
    lineHeight: 46,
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
  controlsRow: {
    flexDirection: 'row',
    gap: Spacing.four,
  },
  roundButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mainButton: {
    paddingHorizontal: Spacing.five,
    paddingVertical: Spacing.three,
    borderRadius: Spacing.four,
  },
});
