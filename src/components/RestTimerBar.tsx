import { Ionicons } from '@expo/vector-icons';
import { usePathname, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { getCompletedSetCount, getRoutineForDate, getSetContext, getWorkoutByDate } from '@/db/queries';
import { useTheme } from '@/hooks/use-theme';
import { useRestTimer } from '@/state/RestTimerContext';
import { formatClock } from '@/utils/dates';

const EXERCISE_ROUTE = /^\/workout\/[^/]+\/exercise\//;

/** Extra bottom space screens leave while the floating bar is up, so it never hides a button. */
export function useRestBarSpace(): number {
  const timer = useRestTimer();
  const pathname = usePathname();
  return timer.active && !EXERCISE_ROUTE.test(pathname) ? 110 : 0;
}

export function RestTimerBar() {
  const timer = useRestTimer();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const db = useSQLiteContext();
  const router = useRouter();
  const pathname = usePathname();

  // On the exercise screen its own big ring already shows this; the bar would only cover buttons.
  if (!timer.active || EXERCISE_ROUTE.test(pathname)) return null;

  const openExercise = async () => {
    if (timer.forSetId == null) return;
    try {
      const ctx = await getSetContext(db, timer.forSetId);
      if (!ctx) return;
      const routine = await getRoutineForDate(db, ctx.date);
      const re = routine?.exercises.find((e) => e.exerciseId === ctx.exerciseId);
      if (!re) return;
      // Rest after an exercise's last set: what's next is on the workout screen, not that exercise.
      const workout = await getWorkoutByDate(db, ctx.date);
      const done = workout ? await getCompletedSetCount(db, workout.id, ctx.exerciseId) : 0;
      if (done >= re.targetSets) {
        if (pathname !== `/workout/${ctx.date}`) router.navigate(`/workout/${ctx.date}`);
      } else {
        router.navigate(`/workout/${ctx.date}/exercise/${re.id}`);
      }
    } catch (err) {
      console.warn('Could not open the exercise from the rest bar', err);
    }
  };
  // The label names the set just done ("Press inclinado · serie 2"); the bar only needs the exercise.
  const exerciseName = timer.label.replace(/ · serie \d+$/, '');

  const progress =
    timer.totalSeconds > 0 ? Math.max(0, Math.min(1, 1 - timer.remainingSeconds / timer.totalSeconds)) : 0;

  return (
    <View style={[styles.wrapper, { bottom: insets.bottom + Spacing.three, pointerEvents: 'box-none' }]}>
      <Pressable
        onPress={openExercise}
        style={[
          styles.bar,
          {
            backgroundColor: timer.finished ? theme.success : theme.backgroundElement,
            borderColor: theme.border,
          },
        ]}>
        <View style={[styles.progressTrack, { backgroundColor: theme.backgroundSelected }]}>
          <View
            style={[
              styles.progressFill,
              { width: `${Math.min(100, progress * 100)}%`, backgroundColor: theme.primary },
            ]}
          />
        </View>
        <View style={styles.row}>
          <View style={styles.left}>
            <ThemedText
              type="smallBold"
              themeColor={timer.finished ? 'background' : 'text'}
              numberOfLines={1}>
              {timer.finished ? `Descanso terminado · ${exerciseName}` : `Descanso · ${exerciseName}`}
            </ThemedText>
            <ThemedText type="title" themeColor={timer.finished ? 'background' : 'text'} style={styles.clock}>
              {timer.finished ? `+${formatClock(timer.workElapsedSeconds)}` : formatClock(timer.remainingSeconds)}
            </ThemedText>
          </View>
          <View style={styles.actions}>
            {!timer.finished && (
              <Pressable
                onPress={() => timer.addSeconds(15)}
                hitSlop={8}
                style={[styles.smallButton, { backgroundColor: theme.backgroundSelected }]}>
                <ThemedText type="smallBold">+15s</ThemedText>
              </Pressable>
            )}
            <Pressable
              onPress={timer.stop}
              hitSlop={8}
              style={[styles.iconButton, { backgroundColor: theme.backgroundSelected }]}>
              <Ionicons name="close" size={20} color={theme.text} />
            </Pressable>
          </View>
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: Spacing.three,
    right: Spacing.three,
    alignItems: 'stretch',
  },
  bar: {
    borderRadius: Spacing.four,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    boxShadow: '0px 4px 12px rgba(0, 0, 0, 0.15)',
  },
  progressTrack: {
    height: 3,
    width: '100%',
  },
  progressFill: {
    height: 3,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  left: {
    flex: 1,
    gap: 2,
  },
  clock: {
    fontSize: 28,
    lineHeight: 32,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  smallButton: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Spacing.four,
  },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
