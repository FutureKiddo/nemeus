import type { Ionicons } from '@expo/vector-icons';

export interface AchievementInput {
  bestStreak: number;
  totalCompletedWorkouts: number;
  totalPRs: number;
}

export interface Achievement {
  id: string;
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  description: string;
  earned: boolean;
  /** How far along it is ("35" of "50"), to show the ones still locked. */
  current: number;
  goal: number;
}

/** Milestone badges computed from best-ever stats, not "first time reached" history — simpler
 * and still correct, since once a milestone is crossed it stays crossed (nothing here can regress). */
export function computeAchievements(input: AchievementInput): Achievement[] {
  return [
    {
      id: 'streak7',
      icon: 'flame',
      title: 'Racha de 7',
      description: '7 entrenamientos seguidos',
      earned: input.bestStreak >= 7,
      current: Math.min(input.bestStreak, 7),
      goal: 7,
    },
    {
      id: 'streak30',
      icon: 'medal',
      title: 'Racha de 30',
      description: '30 entrenamientos seguidos',
      earned: input.bestStreak >= 30,
      current: Math.min(input.bestStreak, 30),
      goal: 30,
    },
    {
      id: 'workouts10',
      icon: 'barbell',
      title: '10 entrenos',
      description: 'Primeros 10 completados',
      earned: input.totalCompletedWorkouts >= 10,
      current: Math.min(input.totalCompletedWorkouts, 10),
      goal: 10,
    },
    {
      id: 'workouts50',
      icon: 'fitness',
      title: '50 entrenos',
      description: 'Medio centenar completados',
      earned: input.totalCompletedWorkouts >= 50,
      current: Math.min(input.totalCompletedWorkouts, 50),
      goal: 50,
    },
    {
      id: 'workouts100',
      icon: 'diamond',
      title: '100 entrenos',
      description: 'Un siglo de entrenos',
      earned: input.totalCompletedWorkouts >= 100,
      current: Math.min(input.totalCompletedWorkouts, 100),
      goal: 100,
    },
    {
      id: 'pr10',
      icon: 'trophy',
      title: '10 récords',
      description: '10 récords de peso registrados',
      earned: input.totalPRs >= 10,
      current: Math.min(input.totalPRs, 10),
      goal: 10,
    },
  ];
}
