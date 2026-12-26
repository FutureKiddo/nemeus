import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { EXERCISE_IMAGES } from '@/constants/exerciseImages';
import { formatTargetRange } from '@/constants/rpe';
import { Spacing } from '@/constants/theme';
import { getCompletedSetCount } from '@/db/queries';
import type { RoutineExercise } from '@/db/types';
import { useTheme } from '@/hooks/use-theme';

interface WorkoutExerciseCardProps {
  routineExercise: RoutineExercise;
  workoutId: number;
  date: string;
  onCompletionChange: (exerciseId: number, completedSets: number) => void;
}

export function WorkoutExerciseCard({ routineExercise, workoutId, date, onCompletionChange }: WorkoutExerciseCardProps) {
  const db = useSQLiteContext();
  const theme = useTheme();
  const router = useRouter();
  const { exercise, targetSets, targetMin, targetMax } = routineExercise;

  const [loaded, setLoaded] = useState(false);
  const [completedCount, setCompletedCount] = useState(0);

  // Read-only: looking at the list doesn't create anything — the log is created when the
  // exercise itself is opened.
  const load = useCallback(async () => {
    const count = await getCompletedSetCount(db, workoutId, exercise.id);
    setCompletedCount(count);
    setLoaded(true);
    onCompletionChange(exercise.id, count);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, workoutId, exercise.id]);

  // Re-checks completion every time you come back from the dedicated exercise screen.
  useFocusEffect(
    useCallback(() => {
      load().catch((err) => console.warn('No se pudo cargar', err));
    }, [load])
  );

  const isDone = loaded && completedCount >= targetSets;
  const started = completedCount > 0 && !isDone;
  const image = EXERCISE_IMAGES[exercise.key];

  return (
    <Pressable
      // Still tappable once done: to fix a set, add a drop set or check the numbers.
      onPress={() => router.push(`/workout/${date}/exercise/${routineExercise.id}`)}
      style={({ pressed }) => [
        styles.card,
        theme.tarjetaChica,
        {
          borderColor: isDone ? theme.success : started ? theme.primary : theme.border,
          opacity: pressed ? 0.8 : 1,
        },
        theme.diseno.id === 'nemeus' && styles.sinBorde,
      ]}>
      <View style={styles.thumbWrap}>
        {image ? (
          <Image source={image} style={[styles.thumb, isDone && { opacity: 0.45 }]} contentFit="cover" />
        ) : (
          <View style={[styles.thumb, styles.thumbFallback, { backgroundColor: theme.backgroundSelected }]}>
            <Ionicons name="barbell" size={20} color={theme.textSecondary} />
          </View>
        )}
        {isDone && (
          <View style={[styles.doneBadge, { backgroundColor: theme.success }]}>
            <Ionicons name="checkmark" size={16} color={theme.sobreExito} />
          </View>
        )}
      </View>
      <View style={styles.headerText}>
        <View style={styles.titleRow}>
          {routineExercise.isBigLift && <Ionicons name="star" size={12} color={theme.warning} />}
          <ThemedText type="smallBold" style={[{ flexShrink: 1 }, isDone && { color: theme.textSecondary }]} numberOfLines={2}>
            {exercise.name}
          </ThemedText>
        </View>
        <ThemedText type="small" themeColor="textSecondary">
          {formatTargetRange(exercise.metric, targetMin, targetMax, targetSets)}
        </ThemedText>
        <View style={styles.dots}>
          {Array.from({ length: targetSets }).map((_, i) => (
            <View
              key={i}
              style={[styles.dot, { backgroundColor: i < completedCount ? (isDone ? theme.success : theme.primary) : theme.backgroundSelected }]}
            />
          ))}
        </View>
      </View>
      {isDone ? (
        <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} />
      ) : (
        <View style={[styles.startButton, { backgroundColor: started ? theme.primarySoft : theme.primary }]}>
          <ThemedText type="smallBold" style={{ color: started ? theme.primary : theme.background }}>
            {started ? 'Seguir' : 'Empezar'}
          </ThemedText>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sinBorde: { borderWidth: 0 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    borderRadius: Spacing.three,
    borderWidth: 1,
    padding: Spacing.two + 2,
  },
  thumbWrap: { width: 56, height: 56 },
  thumb: { width: 56, height: 56, borderRadius: Spacing.two + 2 },
  thumbFallback: { alignItems: 'center', justifyContent: 'center' },
  doneBadge: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: { flex: 1, gap: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  dots: { flexDirection: 'row', gap: 4, marginTop: 4 },
  dot: { width: 14, height: 5, borderRadius: 3 },
  startButton: { paddingHorizontal: Spacing.three, paddingVertical: 8, borderRadius: Spacing.four },
});
