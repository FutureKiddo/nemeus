import { Ionicons } from '@expo/vector-icons';

import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';

import { IconCircle } from '@/components/IconCircle';
import { ThemedStackScreen } from '@/components/ThemedStackScreen';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatClock } from '@/utils/dates';
import { useCountdownSound } from '@/utils/useCountdownSound';

type Mode = 'emom' | 'tabata';
type Phase = 'setup' | 'running' | 'done';
type Segment = 'work' | 'rest';

const SIZE = 220;
const STROKE = 12;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

function Stepper({
  label,
  value,
  step,
  min,
  onChange,
  suffix,
}: {
  label: string;
  value: number;
  step: number;
  min: number;
  onChange: (next: number) => void;
  suffix: string;
}) {
  const theme = useTheme();
  return (
    <View style={styles.stepperRow}>
      <ThemedText type="small" themeColor="textSecondary" style={styles.stepperLabel}>
        {label}
      </ThemedText>
      <View style={styles.stepperControls}>
        <Pressable
          onPress={() => onChange(Math.max(min, value - step))}
          style={[styles.stepperBtn, { backgroundColor: theme.backgroundSelected }]}>
          <Ionicons name="remove" size={18} color={theme.text} />
        </Pressable>
        <ThemedText type="smallBold" style={styles.stepperValue}>
          {value}
          {suffix}
        </ThemedText>
        <Pressable
          onPress={() => onChange(value + step)}
          style={[styles.stepperBtn, { backgroundColor: theme.backgroundSelected }]}>
          <Ionicons name="add" size={18} color={theme.text} />
        </Pressable>
      </View>
    </View>
  );
}

export default function IntervalTimerScreen() {
  const theme = useTheme();
  const playSound = useCountdownSound();

  const [mode, setMode] = useState<Mode>('emom');
  const [emomInterval, setEmomInterval] = useState(60);
  const [emomRounds, setEmomRounds] = useState(10);
  const [tabataWork, setTabataWork] = useState(20);
  const [tabataRest, setTabataRest] = useState(10);
  const [tabataRounds, setTabataRounds] = useState(8);

  const [phase, setPhase] = useState<Phase>('setup');
  const [round, setRound] = useState(1);
  const [segment, setSegment] = useState<Segment>('work');
  const [segmentTotal, setSegmentTotal] = useState(0);
  const [endAt, setEndAt] = useState<number | null>(null);
  const [remaining, setRemaining] = useState(0);
  const [paused, setPaused] = useState(false);

  const pausedRef = useRef(false);
  const pauseStartedAtRef = useRef<number | null>(null);
  const modeRef = useRef(mode);
  const roundRef = useRef(round);
  const segmentRef = useRef(segment);

  useEffect(() => {
    modeRef.current = mode;
    roundRef.current = round;
    segmentRef.current = segment;
  }, [mode, round, segment]);

  const totalRounds = mode === 'emom' ? emomRounds : tabataRounds;

  function beginSegment(nextSegment: Segment, seconds: number) {
    setSegment(nextSegment);
    segmentRef.current = nextSegment;
    setSegmentTotal(seconds);
    setEndAt(Date.now() + seconds * 1000);
    setRemaining(seconds);
  }

  function handleStart() {
    setRound(1);
    roundRef.current = 1;
    pausedRef.current = false;
    pauseStartedAtRef.current = null;
    setPaused(false);
    setPhase('running');
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    if (mode === 'emom') {
      beginSegment('work', emomInterval);
    } else {
      beginSegment('work', tabataWork);
    }
  }

  function advance() {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    playSound();

    if (modeRef.current === 'emom') {
      if (roundRef.current >= emomRounds) {
        finish();
        return;
      }
      const next = roundRef.current + 1;
      setRound(next);
      roundRef.current = next;
      beginSegment('work', emomInterval);
      return;
    }

    // Tabata: work -> rest (same round), rest -> work of next round, or finish after the last rest.
    if (segmentRef.current === 'work') {
      beginSegment('rest', tabataRest);
      return;
    }
    if (roundRef.current >= tabataRounds) {
      finish();
      return;
    }
    const next = roundRef.current + 1;
    setRound(next);
    roundRef.current = next;
    beginSegment('work', tabataWork);
  }

  function finish() {
    setPhase('done');
    setEndAt(null);
    setRemaining(0);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  }

  function handleStop() {
    setPhase('setup');
    setEndAt(null);
    setRemaining(0);
    pausedRef.current = false;
    pauseStartedAtRef.current = null;
    setPaused(false);
  }

  function handleTogglePause() {
    if (endAt === null) return;
    if (!pausedRef.current) {
      pausedRef.current = true;
      pauseStartedAtRef.current = Date.now();
      setPaused(true);
    } else {
      if (pauseStartedAtRef.current != null) {
        const pausedForMs = Date.now() - pauseStartedAtRef.current;
        setEndAt((prev) => (prev === null ? prev : prev + pausedForMs));
      }
      pausedRef.current = false;
      pauseStartedAtRef.current = null;
      setPaused(false);
    }
  }

  useEffect(() => {
    if (phase !== 'running' || endAt === null) return;
    const tick = () => {
      if (pausedRef.current) return;
      const rem = Math.round((endAt - Date.now()) / 1000);
      if (rem <= 0) {
        advance();
      } else {
        setRemaining(rem);
      }
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, endAt]);

  const progress = segmentTotal > 0 ? Math.min(1, remaining / segmentTotal) : 1;
  const offset = CIRCUMFERENCE * (1 - progress);
  const ringColor = mode === 'tabata' && segment === 'rest' ? theme.success : theme.primary;
  const phaseLabel = mode === 'emom' ? 'INTERVALO' : segment === 'work' ? 'TRABAJO' : 'DESCANSO';

  return (
    <ThemedView style={styles.fill}>
      <ThemedStackScreen options={{ title: 'EMOM / Tabata' }} />
      <SafeAreaView style={styles.fill} edges={['bottom']}>
        {phase === 'setup' && (
          <View style={styles.setupScroll}>
            <View style={styles.modeRow}>
              {(['emom', 'tabata'] as const).map((m) => (
                <Pressable
                  key={m}
                  onPress={() => setMode(m)}
                  style={[
                    styles.modeBtn,
                    { backgroundColor: mode === m ? theme.primary : theme.backgroundElement },
                  ]}>
                  <ThemedText
                    type="smallBold"
                    themeColor={mode === m ? 'background' : 'text'}
                    style={styles.modeBtnText}>
                    {m === 'emom' ? 'EMOM' : 'Tabata'}
                  </ThemedText>
                </Pressable>
              ))}
            </View>

            <View style={[styles.card, theme.tarjeta]}>
              {mode === 'emom' ? (
                <>
                  <ThemedText type="small" themeColor="textSecondary" style={styles.cardHint}>
                    Empieza el ejercicio cada intervalo — lo que sobre de tiempo es tu descanso.
                  </ThemedText>
                  <Stepper
                    label="Intervalo"
                    value={emomInterval}
                    step={15}
                    min={15}
                    onChange={setEmomInterval}
                    suffix="s"
                  />
                  <Stepper label="Rondas" value={emomRounds} step={1} min={1} onChange={setEmomRounds} suffix="" />
                </>
              ) : (
                <>
                  <ThemedText type="small" themeColor="textSecondary" style={styles.cardHint}>
                    Alterna trabajo y descanso durante el número de rondas que elijas.
                  </ThemedText>
                  <Stepper label="Trabajo" value={tabataWork} step={5} min={5} onChange={setTabataWork} suffix="s" />
                  <Stepper label="Descanso" value={tabataRest} step={5} min={5} onChange={setTabataRest} suffix="s" />
                  <Stepper
                    label="Rondas"
                    value={tabataRounds}
                    step={1}
                    min={1}
                    onChange={setTabataRounds}
                    suffix=""
                  />
                </>
              )}
            </View>

            <Pressable onPress={handleStart} style={[styles.startButton, { backgroundColor: theme.primary }]}>
              <ThemedText type="smallBold" themeColor="sobrePrimario">
                Empezar
              </ThemedText>
            </Pressable>
          </View>
        )}

        {phase === 'running' && (
          <View style={styles.runningWrap}>
            <ThemedText type="small" themeColor="textSecondary">
              Ronda {round} de {totalRounds}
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
                  stroke={ringColor}
                  strokeWidth={STROKE}
                  fill="none"
                  strokeDasharray={`${CIRCUMFERENCE} ${CIRCUMFERENCE}`}
                  strokeDashoffset={offset}
                  strokeLinecap="round"
                  transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
                />
              </Svg>
              <View style={[styles.ringCenter, { pointerEvents: 'none' }]}>
                <ThemedText type="small" themeColor="textSecondary" style={styles.ringLabel}>
                  {phaseLabel}
                </ThemedText>
                <ThemedText type="title" style={styles.ringTime}>
                  {formatClock(remaining)}
                </ThemedText>
              </View>
            </View>

            <View style={styles.controlsRow}>
              <Pressable
                onPress={handleTogglePause}
                style={[styles.controlBtn, { backgroundColor: theme.backgroundSelected }]}>
                <Ionicons name={paused ? 'play' : 'pause'} size={24} color={theme.text} />
                <ThemedText type="small" themeColor="textSecondary">
                  {paused ? 'Reanudar' : 'Pausar'}
                </ThemedText>
              </Pressable>
              <Pressable
                onPress={handleStop}
                style={[styles.controlBtn, { backgroundColor: theme.backgroundSelected }]}>
                <Ionicons name="square" size={22} color={theme.text} />
                <ThemedText type="small" themeColor="textSecondary">
                  Detener
                </ThemedText>
              </Pressable>
            </View>
          </View>
        )}

        {phase === 'done' && (
          <View style={styles.doneWrap}>
            <IconCircle name="trophy" color={theme.primary} background={theme.primarySoft} size={72} />
            <ThemedText type="title">¡Completado!</ThemedText>
            <ThemedText type="small" themeColor="textSecondary" style={styles.doneSubtitle}>
              {totalRounds} rondas terminadas
            </ThemedText>
            <Pressable onPress={handleStop} style={[styles.startButton, { backgroundColor: theme.primary }]}>
              <ThemedText type="smallBold" themeColor="sobrePrimario">
                Volver a empezar
              </ThemedText>
            </Pressable>
          </View>
        )}
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  setupScroll: {
    padding: Spacing.four,
    gap: Spacing.three,
  },
  modeRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  modeBtn: {
    flex: 1,
    paddingVertical: Spacing.three,
    borderRadius: Spacing.three,
    alignItems: 'center',
  },
  modeBtnText: {
    fontSize: 15,
  },
  card: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.three,
  },
  cardHint: {
    lineHeight: 18,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stepperLabel: {
    flex: 1,
  },
  stepperControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  stepperBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperValue: {
    minWidth: 52,
    textAlign: 'center',
    fontSize: 17,
  },
  startButton: {
    paddingVertical: Spacing.three,
    borderRadius: Spacing.three,
    alignItems: 'center',
    marginTop: Spacing.two,
  },
  runningWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.four,
    padding: Spacing.four,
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
    fontSize: 48,
    lineHeight: 54,
  },
  controlsRow: {
    flexDirection: 'row',
    gap: Spacing.five,
  },
  controlBtn: {
    width: 76,
    height: 76,
    borderRadius: 38,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  doneWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    padding: Spacing.four,
  },
  doneSubtitle: {
    marginBottom: Spacing.three,
  },
});
