import { useFocusEffect, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';

import { StepCard } from '@/components/StepCard';
import { getWorkoutById } from '@/db/queries';

interface CooldownCardProps {
  workoutId: number;
  date: string;
  initialCompleted: boolean;
  onCompletionChange: (completed: boolean) => void;
}

export function CooldownCard({ workoutId, date, initialCompleted, onCompletionChange }: CooldownCardProps) {
  const db = useSQLiteContext();
  const router = useRouter();
  const [completed, setCompleted] = useState(initialCompleted);

  const load = useCallback(async () => {
    const w = await getWorkoutById(db, workoutId);
    const c = !!w?.cooldownCompleted;
    setCompleted(c);
    onCompletionChange(c);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, workoutId]);

  useFocusEffect(
    useCallback(() => {
      load().catch((err) => console.warn('No se pudo cargar', err));
    }, [load])
  );

  return (
    <StepCard
      icon="leaf"
      title="Enfriamiento"
      subtitle="Estiramientos post-entreno"
      completed={completed}
      onPress={() => router.push(`/workout/${date}/cooldown`)}
    />
  );
}
