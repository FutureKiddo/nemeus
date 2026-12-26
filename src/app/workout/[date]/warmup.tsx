import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { ThemedStackScreen } from '@/components/ThemedStackScreen';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { buildMobilitySteps, WARMUP_CARDIO, type WarmupMobilityStep } from '@/constants/warmup';
import { getOrCreateWorkout, getRoutineForDate, setWarmupCompleted } from '@/db/queries';
import { useTheme } from '@/hooks/use-theme';
import { enterWorkoutFocus } from '@/state/workoutFocus';
import { formatClock, weekdayOf } from '@/utils/dates';
import { useCountdownSound } from '@/utils/useCountdownSound';

const SIZE = 208;
const STROKE = 10;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

type Phase = 'loading' | 'cardio-ready' | 'cardio-running' | 'cardio-done' | 'mobility';

export default function WarmupScreen() {
  const { date } = useLocalSearchParams<{ date: string }>();
  const db = useSQLiteContext();
  const theme = useTheme();
  const router = useRouter();
  const playDoneSound = useCountdownSound();

  const [phase, setPhase] = useState<Phase>('loading');
  const [workoutId, setWorkoutId] = useState<number | null>(null);
  const [remaining, setRemaining] = useState(WARMUP_CARDIO.durationSeconds);
  const [paused, setPaused] = useState(false);
  const [mobilityIndex, setMobilityIndex] = useState(0);
  const [mobilitySteps, setMobilitySteps] = useState<WarmupMobilityStep[]>([]);

  const interval = useRef<ReturnType<typeof setInterval> | null>(null);
  const startedAtRef = useRef<number | null>(null);
  const buzzedRef = useRef(false);

  useEffect(() => {
    (async () => {
      const wd = weekdayOf(date);
      const routine = await getRoutineForDate(db, date);
      const workout = await getOrCreateWorkout(db, date, wd, routine?.day.id ?? null);
      setWorkoutId(workout.id);
      setMobilitySteps(buildMobilitySteps(routine?.exercises.map((re) => re.exercise.muscleGroup) ?? []));
      setPhase('cardio-ready');
    })().catch((err) => {
      console.warn('No se pudo preparar el calentamiento', err);
      setPhase('cardio-ready');
    });
    return () => {
      if (interval.current) clearInterval(interval.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date]);

  /** Starts the warm-up cardio clock (from `left` seconds when resuming a pause). */
  function beginCardio(left: number = WARMUP_CARDIO.durationSeconds) {
    enterWorkoutFocus(db).catch(() => {});
    setPhase('cardio-running');
    setPaused(false);
    setRemaining(left);
    buzzedRef.current = false;
    startedAtRef.current = Date.now() - (WARMUP_CARDIO.durationSeconds - left) * 1000;
    if (interval.current) clearInterval(interval.current);
    interval.current = setInterval(() => {
      const elapsed = Math.round((Date.now() - (startedAtRef.current ?? Date.now())) / 1000);
      const left = Math.max(0, WARMUP_CARDIO.durationSeconds - elapsed);
      setRemaining(left);
      if (left <= 0 && !buzzedRef.current) {
        buzzedRef.current = true;
        if (interval.current) clearInterval(interval.current);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        playDoneSound();
        setPhase('cardio-done');
      }
    }, 250);
  }

  function skipCardio() {
    if (interval.current) clearInterval(interval.current);
    setPaused(false);
    setPhase('cardio-done');
  }

  function toggleCardioPause() {
    if (paused) {
      beginCardio(remaining);
    } else {
      if (interval.current) clearInterval(interval.current);
      setPaused(true);
    }
  }

  function previousMobility() {
    if (mobilityIndex === 0) setPhase('cardio-done');
    else setMobilityIndex((i) => i - 1);
  }

  function nextMobility() {
    if (mobilityIndex + 1 >= mobilitySteps.length) {
      void finish();
    } else {
      setMobilityIndex((i) => i + 1);
    }
  }

  async function finish() {
    if (interval.current) clearInterval(interval.current);
    if (workoutId) await setWarmupCompleted(db, workoutId, true).catch((err) => console.warn('No se pudo guardar', err));
    router.back();
  }

  if (phase === 'loading') {
    return (
      <ThemedView style={styles.centerFill}>
        <ActivityIndicator color={theme.primary} />
      </ThemedView>
    );
  }

  const progress = phase === 'cardio-running' ? remaining / WARMUP_CARDIO.durationSeconds : 1;
  const offset = CIRCUMFERENCE * (1 - progress);
  const mobilityStep = mobilitySteps[mobilityIndex];
  const isLastMobility = mobilityIndex + 1 >= mobilitySteps.length;

  return (
    <ThemedView style={styles.fill}>
      <ThemedStackScreen options={{ title: 'Calentamiento' }} />
      <View style={styles.scroll}>
        {(phase === 'cardio-ready' || phase === 'cardio-running' || phase === 'cardio-done') && (
          <View style={styles.section}>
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
                {phase === 'cardio-running' && (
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
                )}
                {phase === 'cardio-done' && (
                  <Circle
                    cx={SIZE / 2}
                    cy={SIZE / 2}
                    r={RADIUS}
                    stroke={theme.success}
                    strokeWidth={STROKE}
                    fill="none"
                  />
                )}
              </Svg>
              <View style={[styles.ringCenter, { pointerEvents: 'none' }]}>
                <ThemedText type="small" themeColor="textSecondary" style={styles.ringLabel}>
                  {phase === 'cardio-done' ? 'CARDIO HECHO' : paused ? 'EN PAUSA' : WARMUP_CARDIO.label.toUpperCase()}
                </ThemedText>
                {phase === 'cardio-done' ? (
                  <Ionicons name="checkmark" size={48} color={theme.success} />
                ) : (
                  <ThemedText type="title" style={styles.ringTime}>
                    {formatClock(remaining)}
                  </ThemedText>
                )}
              </View>
            </View>

            <ThemedText type="small" themeColor="textSecondary" style={styles.detailText}>
              {WARMUP_CARDIO.detail}
            </ThemedText>

            {phase === 'cardio-ready' && (
              <>
                <Pressable onPress={() => beginCardio()} style={[styles.mainButton, { backgroundColor: theme.primary }]}>
                  <ThemedText type="smallBold" themeColor="sobrePrimario">
                    Empezar cardio
                  </ThemedText>
                </Pressable>
                <View style={styles.linksRow}>
                  <Pressable onPress={skipCardio} hitSlop={8}>
                    <ThemedText type="small" themeColor="textSecondary" style={styles.skipText}>
                      Ya lo hice / saltar cardio
                    </ThemedText>
                  </Pressable>
                  <Pressable onPress={() => void finish()} hitSlop={8}>
                    <ThemedText type="small" themeColor="textSecondary" style={styles.skipText}>
                      Marcar todo como hecho
                    </ThemedText>
                  </Pressable>
                </View>
              </>
            )}

            {phase === 'cardio-running' && (
              <>
                <Pressable
                  onPress={toggleCardioPause}
                  hitSlop={8}
                  style={[styles.roundButton, { backgroundColor: theme.backgroundSelected }]}>
                  <Ionicons name={paused ? 'play' : 'pause'} size={20} color={theme.text} />
                </Pressable>
                <Pressable onPress={skipCardio} hitSlop={8}>
                  <ThemedText type="small" themeColor="textSecondary" style={styles.skipText}>
                    Saltar cardio
                  </ThemedText>
                </Pressable>
              </>
            )}

            {phase === 'cardio-done' && (
              <Pressable
                onPress={() => setPhase('mobility')}
                style={[styles.mainButton, { backgroundColor: theme.primary }]}>
                <ThemedText type="smallBold" themeColor="sobrePrimario">
                  Siguiente ejercicio
                </ThemedText>
              </Pressable>
            )}
          </View>
        )}

        {phase === 'mobility' && mobilityStep && (
          <View style={styles.section}>
            {mobilityStep.image ? (
              <Image source={mobilityStep.image} style={styles.mobilityImage} resizeMode="cover" />
            ) : (
              <View style={[styles.mobilityIconBox, { backgroundColor: theme.primarySoft }]}>
                <Ionicons name={mobilityStep.icon} size={72} color={theme.primary} />
              </View>
            )}

            <ThemedText type="small" themeColor="textSecondary">
              Movilidad {mobilityIndex + 1} de {mobilitySteps.length}
            </ThemedText>
            <ThemedText type="subtitle" style={styles.mobilityText}>
              {mobilityStep.text}
            </ThemedText>

            <View style={styles.setDotsRow}>
              {mobilitySteps.map((s, i) => (
                <View
                  key={s.text}
                  style={[
                    styles.setDot,
                    { backgroundColor: i <= mobilityIndex ? theme.primary : theme.backgroundSelected },
                  ]}
                />
              ))}
            </View>

            <Pressable onPress={nextMobility} style={[styles.mainButton, { backgroundColor: theme.primary }]}>
              <ThemedText type="smallBold" themeColor="sobrePrimario">
                {isLastMobility ? 'Terminar calentamiento' : 'Siguiente ejercicio'}
              </ThemedText>
            </Pressable>
            <View style={styles.linksRow}>
              <Pressable onPress={previousMobility} hitSlop={8}>
                <ThemedText type="small" themeColor="textSecondary" style={styles.skipText}>
                  Anterior
                </ThemedText>
              </Pressable>
              {!isLastMobility && (
                <Pressable onPress={() => void finish()} hitSlop={8}>
                  <ThemedText type="small" themeColor="textSecondary" style={styles.skipText}>
                    Marcar todo como hecho
                  </ThemedText>
                </Pressable>
              )}
            </View>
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
    gap: Spacing.four,
  },
  section: {
    alignItems: 'center',
    gap: Spacing.three,
    width: '100%',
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
    gap: 4,
  },
  ringLabel: {
    letterSpacing: 0.5,
  },
  ringTime: {
    fontSize: 40,
    lineHeight: 46,
  },
  detailText: {
    textAlign: 'center',
  },
  mainButton: {
    paddingHorizontal: Spacing.five,
    paddingVertical: Spacing.three,
    borderRadius: Spacing.four,
  },
  skipText: {
    textDecorationLine: 'underline',
  },
  linksRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: Spacing.four,
  },
  roundButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mobilityImage: {
    width: '100%',
    height: 220,
    borderRadius: Spacing.three,
  },
  mobilityIconBox: {
    width: '100%',
    height: 220,
    borderRadius: Spacing.three,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mobilityText: {
    textAlign: 'center',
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
});
