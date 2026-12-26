import { useFocusEffect, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';

import { StepCard } from '@/components/StepCard';
import { getWorkoutById } from '@/db/queries';

interface WarmupCardProps {
  workoutId: number;
  date: string;
  initialCompleted: boolean;
  onCompletionChange: (completed: boolean) => void;
}

export function WarmupCard({ workoutId, date, initialCompleted, onCompletionChange }: WarmupCardProps) {
  const db = useSQLiteContext();
  const router = useRouter();
  const [completed, setCompleted] = useState(initialCompleted);

  const load = useCallback(async () => {
    const w = await getWorkoutById(db, workoutId);
    const c = !!w?.warmupCompleted;
    setCompleted(c);
    onCompletionChange(c);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, workoutId]);

  // Re-checks completion every time you come back from the dedicated warmup screen.
  useFocusEffect(
    useCallback(() => {
      load().catch((err) => console.warn('No se pudo cargar', err));
    }, [load])
  );

  return (
    <StepCard
      icon="flame"
      title="Calentamiento"
      subtitle="Cinta + movilidad"
      completed={completed}
      onPress={() => router.push(`/workout/${date}/warmup`)}
    />
  );
}
