export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6; // JS getDay(): 0 = domingo, 1 = lunes … 6 = sábado

export type Metric = 'reps' | 'seconds' | 'meters';

export type Rpe = 'facil' | 'medio' | 'dificil' | 'casi_fallo';

export type WorkoutStatus =
  | 'in_progress'
  | 'completed'
  | 'descanso'
  | 'enfermedad'
  | 'viaje'
  | 'personal';

export type CardioType = 'suave' | 'intervalos' | 'opcional';

export interface Exercise {
  id: number;
  key: string;
  name: string;
  muscleGroup: string;
  metric: Metric;
  substituteNote: string | null;
}

export interface RoutineDay {
  id: number;
  /** 0–6 (JS getDay()), or a negative number when the routine is kept without a day (see isAssignedWeekday). */
  weekday: number;
  title: string;
  cardioType: CardioType | null;
}

export interface RoutineExercise {
  id: number;
  routineDayId: number;
  exerciseId: number;
  orderIndex: number;
  targetSets: number;
  targetMin: number;
  targetMax: number;
  isBigLift: boolean;
  /** Rest after each set of this exercise (seconds); null = the default from Ajustes. */
  restSeconds: number | null;
  // joined fields (from exercises table)
  exercise: Exercise;
}

export interface Workout {
  id: number;
  date: string; // YYYY-MM-DD
  weekday: Weekday | 0 | 6; // 0 = domingo, 6 = sabado (js getDay convention) used only for weekend rows
  routineDayId: number | null;
  status: WorkoutStatus;
  startedAt: string | null;
  finishedAt: string | null;
  durationSeconds: number | null;
  notes: string | null;
  warmupCompleted: boolean;
  cooldownCompleted: boolean;
}

export interface ExerciseLog {
  id: number;
  workoutId: number;
  exerciseId: number;
  orderIndex: number;
  notes: string | null;
}

export interface SetLog {
  id: number;
  exerciseLogId: number;
  setNumber: number;
  isWarmup: boolean;
  weight: number | null;
  value: number | null; // reps, seconds, or meters depending on exercise.metric
  rpe: Rpe | null;
  completed: boolean;
  restSeconds: number | null;
  note: string | null;
  isDrop: boolean;
  parentSetId: number | null;
  createdAt: string;
}

export interface CardioSession {
  id: number;
  workoutId: number;
  type: CardioType | 'caminata';
  durationMinutes: number | null;
  intervalsCompleted: number | null;
  completed: boolean;
  notes: string | null;
}

export interface BodyWeightEntry {
  id: number;
  date: string;
  weight: number;
}

export type PhotoPose = 'frente' | 'lado' | 'espalda';

export interface ProgressPhoto {
  id: number;
  date: string;
  /** Just the file name — the photo lives in the app's own folder (see utils/progressPhotos.ts). */
  fileName: string;
  pose: PhotoPose | null;
  note: string | null;
}

export interface BodyMeasurementEntry {
  id: number;
  date: string;
  waist: number | null;
  chest: number | null;
  arm: number | null;
  thigh: number | null;
  hip: number | null;
  neck: number | null;
}
