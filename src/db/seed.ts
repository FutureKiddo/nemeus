import type { SQLiteDatabase } from 'expo-sqlite';

import type { CardioType, Metric, Weekday } from '@/db/types';

interface SeedExercise {
  key: string;
  name: string;
  muscleGroup: string;
  metric: Metric;
  substituteNote?: string;
}

interface SeedRoutineExercise {
  exerciseKey: string;
  sets: number;
  min: number;
  max: number;
  bigLift?: boolean;
}

interface SeedDay {
  weekday: Weekday;
  title: string;
  cardioType: CardioType | null;
  exercises: SeedRoutineExercise[];
}

export const EXERCISE_CATALOG: SeedExercise[] = [
  { key: 'press_pecho', name: 'Press de pecho', muscleGroup: 'Pecho', metric: 'reps' },
  { key: 'press_inclinado', name: 'Press inclinado', muscleGroup: 'Pecho', metric: 'reps' },
  { key: 'pec_deck', name: 'Pec Deck / aperturas', muscleGroup: 'Pecho', metric: 'reps' },
  { key: 'press_pecho_maquina', name: 'Press de pecho en máquina', muscleGroup: 'Pecho', metric: 'reps' },
  { key: 'press_hombro', name: 'Press de hombro', muscleGroup: 'Hombros', metric: 'reps' },
  { key: 'elevaciones_laterales', name: 'Elevaciones laterales', muscleGroup: 'Hombros', metric: 'reps' },
  { key: 'pajaros_face_pull', name: 'Pájaros / face pulls', muscleGroup: 'Hombros', metric: 'reps' },
  { key: 'triceps_polea', name: 'Tríceps en polea', muscleGroup: 'Tríceps', metric: 'reps' },
  {
    key: 'extension_triceps',
    name: 'Extensión de tríceps sobre la cabeza',
    muscleGroup: 'Tríceps',
    metric: 'reps',
  },
  {
    key: 'jalon_pecho',
    name: 'Jalón al pecho',
    muscleGroup: 'Espalda',
    metric: 'reps',
    substituteNote: 'Si dominas la técnica, puedes sustituirlo por dominadas asistidas.',
  },
  { key: 'remo', name: 'Remo (pecho apoyado / máquina)', muscleGroup: 'Espalda', metric: 'reps' },
  { key: 'remo_unilateral', name: 'Remo unilateral', muscleGroup: 'Espalda', metric: 'reps' },
  { key: 'pullover_polea', name: 'Pullover en polea', muscleGroup: 'Espalda', metric: 'reps' },
  { key: 'curl_biceps', name: 'Curl de bíceps', muscleGroup: 'Bíceps', metric: 'reps' },
  { key: 'curl_inclinado', name: 'Curl inclinado', muscleGroup: 'Bíceps', metric: 'reps' },
  { key: 'curl_martillo', name: 'Curl martillo', muscleGroup: 'Bíceps / Antebrazo', metric: 'reps' },
  { key: 'farmers_walk', name: "Farmer's Walk", muscleGroup: 'Antebrazo / Agarre', metric: 'seconds' },
  { key: 'hack_squat', name: 'Hack squat / sentadilla', muscleGroup: 'Piernas', metric: 'reps' },
  { key: 'prensa', name: 'Prensa', muscleGroup: 'Piernas', metric: 'reps' },
  { key: 'peso_muerto_rumano', name: 'Peso muerto rumano', muscleGroup: 'Piernas (femoral)', metric: 'reps' },
  { key: 'curl_femoral', name: 'Curl femoral', muscleGroup: 'Piernas (femoral)', metric: 'reps' },
  { key: 'hip_thrust', name: 'Hip thrust', muscleGroup: 'Glúteo', metric: 'reps' },
  { key: 'gemelos', name: 'Gemelos', muscleGroup: 'Piernas (gemelos)', metric: 'reps' },
  { key: 'crunch_polea', name: 'Crunch en polea', muscleGroup: 'Abdomen', metric: 'reps' },
  { key: 'elevaciones_piernas', name: 'Elevaciones de piernas (silla romana)', muscleGroup: 'Abdomen', metric: 'reps' },
  {
    key: 'trap_bar_deadlift',
    name: 'Trap-bar deadlift',
    muscleGroup: 'Piernas / Espalda',
    metric: 'reps',
    substituteNote: 'Sin trap bar: peso muerto convencional, solo con la técnica clara.',
  },
  { key: 'sentadilla_bulgara', name: 'Sentadilla búlgara (por pierna)', muscleGroup: 'Piernas', metric: 'reps' },
  { key: 'extension_cuadriceps', name: 'Extensión de cuádriceps', muscleGroup: 'Piernas', metric: 'reps' },
  {
    key: 'farmers_walk_pesado',
    name: "Farmer's Walk pesado",
    muscleGroup: 'Fuerza funcional',
    metric: 'meters',
  },
  {
    key: 'suitcase_carry',
    name: 'Suitcase Carry (por lado)',
    muscleGroup: 'Fuerza funcional',
    metric: 'meters',
  },
];

/**
 * Common exercises beyond the original plan, so building or tweaking a routine doesn't start from
 * an empty catalog. Added on top of whatever exists (INSERT OR IGNORE by key) — never replaces.
 */
export const EXTRA_EXERCISES: SeedExercise[] = [
  { key: 'press_banca_barra', name: 'Press de banca con barra', muscleGroup: 'Pecho', metric: 'reps' },
  { key: 'press_banca_mancuernas', name: 'Press de banca con mancuernas', muscleGroup: 'Pecho', metric: 'reps' },
  { key: 'press_inclinado_barra', name: 'Press inclinado con barra', muscleGroup: 'Pecho', metric: 'reps' },
  { key: 'aperturas_polea', name: 'Aperturas en polea (cruce)', muscleGroup: 'Pecho', metric: 'reps' },
  { key: 'fondos_paralelas', name: 'Fondos en paralelas', muscleGroup: 'Pecho', metric: 'reps' },
  { key: 'flexiones', name: 'Flexiones', muscleGroup: 'Pecho', metric: 'reps' },
  { key: 'press_militar', name: 'Press militar con barra', muscleGroup: 'Hombros', metric: 'reps' },
  { key: 'press_arnold', name: 'Press Arnold', muscleGroup: 'Hombros', metric: 'reps' },
  { key: 'elevaciones_frontales', name: 'Elevaciones frontales', muscleGroup: 'Hombros', metric: 'reps' },
  { key: 'elevaciones_laterales_polea', name: 'Elevaciones laterales en polea', muscleGroup: 'Hombros', metric: 'reps' },
  { key: 'face_pull', name: 'Face pull en polea', muscleGroup: 'Hombros', metric: 'reps' },
  { key: 'remo_menton', name: 'Remo al mentón', muscleGroup: 'Hombros', metric: 'reps' },
  { key: 'press_frances', name: 'Press francés', muscleGroup: 'Tríceps', metric: 'reps' },
  { key: 'press_cerrado', name: 'Press de banca agarre cerrado', muscleGroup: 'Tríceps', metric: 'reps' },
  { key: 'fondos_banco', name: 'Fondos en banco', muscleGroup: 'Tríceps', metric: 'reps' },
  { key: 'patada_triceps', name: 'Patada de tríceps', muscleGroup: 'Tríceps', metric: 'reps' },
  { key: 'dominadas', name: 'Dominadas', muscleGroup: 'Espalda', metric: 'reps' },
  { key: 'remo_barra', name: 'Remo con barra', muscleGroup: 'Espalda', metric: 'reps' },
  { key: 'remo_polea_baja', name: 'Remo en polea baja', muscleGroup: 'Espalda', metric: 'reps' },
  { key: 'jalon_estrecho', name: 'Jalón agarre estrecho', muscleGroup: 'Espalda', metric: 'reps' },
  { key: 'peso_muerto', name: 'Peso muerto convencional', muscleGroup: 'Espalda', metric: 'reps' },
  { key: 'hiperextensiones', name: 'Hiperextensiones lumbares', muscleGroup: 'Espalda', metric: 'reps' },
  { key: 'encogimientos', name: 'Encogimientos (trapecio)', muscleGroup: 'Espalda', metric: 'reps' },
  { key: 'curl_barra', name: 'Curl con barra', muscleGroup: 'Bíceps', metric: 'reps' },
  { key: 'curl_scott', name: 'Curl en banco Scott', muscleGroup: 'Bíceps', metric: 'reps' },
  { key: 'curl_polea', name: 'Curl en polea', muscleGroup: 'Bíceps', metric: 'reps' },
  { key: 'curl_concentrado', name: 'Curl concentrado', muscleGroup: 'Bíceps', metric: 'reps' },
  { key: 'curl_muneca', name: 'Curl de muñeca', muscleGroup: 'Antebrazo / Agarre', metric: 'reps' },
  { key: 'sentadilla_barra', name: 'Sentadilla con barra', muscleGroup: 'Piernas', metric: 'reps' },
  { key: 'sentadilla_frontal', name: 'Sentadilla frontal', muscleGroup: 'Piernas', metric: 'reps' },
  { key: 'sentadilla_goblet', name: 'Sentadilla goblet', muscleGroup: 'Piernas', metric: 'reps' },
  { key: 'zancadas', name: 'Zancadas (por pierna)', muscleGroup: 'Piernas', metric: 'reps' },
  { key: 'subidas_cajon', name: 'Subidas al cajón (por pierna)', muscleGroup: 'Piernas', metric: 'reps' },
  { key: 'aductores', name: 'Aductores en máquina', muscleGroup: 'Piernas', metric: 'reps' },
  { key: 'curl_femoral_sentado', name: 'Curl femoral sentado', muscleGroup: 'Piernas (femoral)', metric: 'reps' },
  { key: 'buenos_dias', name: 'Buenos días', muscleGroup: 'Piernas (femoral)', metric: 'reps' },
  { key: 'abductores', name: 'Abductores en máquina', muscleGroup: 'Glúteo', metric: 'reps' },
  { key: 'patada_gluteo', name: 'Patada de glúteo en polea', muscleGroup: 'Glúteo', metric: 'reps' },
  { key: 'puente_gluteo', name: 'Puente de glúteo', muscleGroup: 'Glúteo', metric: 'reps' },
  { key: 'gemelos_sentado', name: 'Gemelos sentado', muscleGroup: 'Piernas (gemelos)', metric: 'reps' },
  { key: 'plancha', name: 'Plancha', muscleGroup: 'Abdomen', metric: 'seconds' },
  { key: 'plancha_lateral', name: 'Plancha lateral (por lado)', muscleGroup: 'Abdomen', metric: 'seconds' },
  { key: 'rueda_abdominal', name: 'Rueda abdominal', muscleGroup: 'Abdomen', metric: 'reps' },
  { key: 'crunch', name: 'Crunch abdominal', muscleGroup: 'Abdomen', metric: 'reps' },
  { key: 'rodillas_colgado', name: 'Elevaciones de rodillas colgado', muscleGroup: 'Abdomen', metric: 'reps' },
  { key: 'press_pallof', name: 'Press Pallof (por lado)', muscleGroup: 'Abdomen', metric: 'reps' },
  { key: 'kettlebell_swing', name: 'Kettlebell swing', muscleGroup: 'Fuerza funcional', metric: 'reps' },
  { key: 'empuje_trineo', name: 'Empuje de trineo', muscleGroup: 'Fuerza funcional', metric: 'meters' },
  { key: 'burpees', name: 'Burpees', muscleGroup: 'Fuerza funcional', metric: 'reps' },
  { key: 'cuerdas_batida', name: 'Cuerdas de batalla', muscleGroup: 'Fuerza funcional', metric: 'seconds' },
  { key: 'remo_ergometro', name: 'Remo ergómetro', muscleGroup: 'Fuerza funcional', metric: 'meters' },
  // The hip hinge without loading a bar (that took ~10 minutes at the gym).
  { key: 'peso_muerto_rumano_mancuernas', name: 'Peso muerto rumano con mancuernas', muscleGroup: 'Piernas (femoral)', metric: 'reps' },
];

export async function seedExtraExercises(db: SQLiteDatabase) {
  for (const ex of EXTRA_EXERCISES) {
    await db.runAsync(
      'INSERT OR IGNORE INTO exercises (key, name, muscle_group, metric, substitute_note) VALUES (?, ?, ?, ?, NULL)',
      ex.key,
      ex.name,
      ex.muscleGroup,
      ex.metric
    );
  }
}

export const ROUTINE: SeedDay[] = [
  {
    weekday: 1,
    title: 'Pecho + Hombros + Tríceps',
    cardioType: 'suave',
    exercises: [
      { exerciseKey: 'press_pecho', sets: 3, min: 6, max: 10, bigLift: true },
      { exerciseKey: 'press_inclinado', sets: 3, min: 8, max: 12 },
      { exerciseKey: 'pec_deck', sets: 2, min: 10, max: 15 },
      { exerciseKey: 'press_hombro', sets: 3, min: 8, max: 12 },
      { exerciseKey: 'elevaciones_laterales', sets: 3, min: 12, max: 20 },
      { exerciseKey: 'triceps_polea', sets: 3, min: 10, max: 15 },
      { exerciseKey: 'extension_triceps', sets: 2, min: 10, max: 15 },
    ],
  },
  {
    weekday: 2,
    title: 'Espalda + Bíceps + Antebrazo',
    cardioType: null,
    exercises: [
      { exerciseKey: 'jalon_pecho', sets: 3, min: 6, max: 10, bigLift: true },
      { exerciseKey: 'remo', sets: 3, min: 8, max: 12 },
      { exerciseKey: 'remo_unilateral', sets: 2, min: 8, max: 12 },
      { exerciseKey: 'pullover_polea', sets: 2, min: 10, max: 15 },
      { exerciseKey: 'curl_biceps', sets: 3, min: 8, max: 12 },
      { exerciseKey: 'curl_inclinado', sets: 2, min: 10, max: 15 },
      { exerciseKey: 'curl_martillo', sets: 3, min: 8, max: 12 },
      { exerciseKey: 'farmers_walk', sets: 3, min: 30, max: 45 },
    ],
  },
  {
    weekday: 3,
    title: 'Piernas + Abdomen',
    cardioType: 'intervalos',
    exercises: [
      { exerciseKey: 'hack_squat', sets: 3, min: 5, max: 8, bigLift: true },
      { exerciseKey: 'prensa', sets: 3, min: 8, max: 12 },
      { exerciseKey: 'peso_muerto_rumano', sets: 3, min: 6, max: 10, bigLift: true },
      { exerciseKey: 'curl_femoral', sets: 3, min: 10, max: 15 },
      { exerciseKey: 'hip_thrust', sets: 2, min: 8, max: 12 },
      { exerciseKey: 'gemelos', sets: 3, min: 10, max: 15 },
      { exerciseKey: 'crunch_polea', sets: 3, min: 10, max: 15 },
      { exerciseKey: 'elevaciones_piernas', sets: 2, min: 8, max: 15 },
    ],
  },
  {
    weekday: 4,
    title: 'Torso',
    cardioType: null,
    exercises: [
      { exerciseKey: 'press_inclinado', sets: 3, min: 6, max: 10, bigLift: true },
      { exerciseKey: 'jalon_pecho', sets: 3, min: 8, max: 12 },
      { exerciseKey: 'remo', sets: 3, min: 8, max: 12 },
      { exerciseKey: 'press_pecho_maquina', sets: 2, min: 8, max: 12 },
      { exerciseKey: 'elevaciones_laterales', sets: 3, min: 12, max: 20 },
      { exerciseKey: 'pajaros_face_pull', sets: 2, min: 12, max: 20 },
      { exerciseKey: 'curl_biceps', sets: 3, min: 10, max: 15 },
      { exerciseKey: 'triceps_polea', sets: 3, min: 10, max: 15 },
      { exerciseKey: 'curl_martillo', sets: 2, min: 10, max: 15 },
    ],
  },
  {
    weekday: 5,
    title: 'Piernas + Hombros + Fuerza',
    cardioType: 'opcional',
    exercises: [
      { exerciseKey: 'trap_bar_deadlift', sets: 3, min: 5, max: 6, bigLift: true },
      { exerciseKey: 'sentadilla_bulgara', sets: 3, min: 8, max: 12 },
      { exerciseKey: 'curl_femoral', sets: 2, min: 10, max: 15 },
      { exerciseKey: 'extension_cuadriceps', sets: 2, min: 10, max: 15 },
      { exerciseKey: 'press_hombro', sets: 3, min: 8, max: 12 },
      { exerciseKey: 'elevaciones_laterales', sets: 3, min: 12, max: 20 },
      { exerciseKey: 'farmers_walk_pesado', sets: 3, min: 20, max: 40 },
      { exerciseKey: 'suitcase_carry', sets: 2, min: 20, max: 30 },
    ],
  },
];

export async function seedRoutine(db: SQLiteDatabase) {
  // Runs once, on first launch, before any screen renders — nothing else touches the database
  // yet, so a plain transaction is enough (the exclusive variant doesn't exist on web).
  const txn = db;
  await db.withTransactionAsync(async () => {
    const exerciseIds = new Map<string, number>();

    for (const ex of EXERCISE_CATALOG) {
      const result = await txn.runAsync(
        'INSERT INTO exercises (key, name, muscle_group, metric, substitute_note) VALUES (?, ?, ?, ?, ?)',
        ex.key,
        ex.name,
        ex.muscleGroup,
        ex.metric,
        ex.substituteNote ?? null
      );
      exerciseIds.set(ex.key, result.lastInsertRowId);
    }

    for (const day of ROUTINE) {
      const dayResult = await txn.runAsync(
        'INSERT INTO routine_days (weekday, title, cardio_type) VALUES (?, ?, ?)',
        day.weekday,
        day.title,
        day.cardioType
      );
      const routineDayId = dayResult.lastInsertRowId;

      for (let i = 0; i < day.exercises.length; i++) {
        const re = day.exercises[i];
        const exerciseId = exerciseIds.get(re.exerciseKey);
        if (!exerciseId) throw new Error(`Exercise not found: ${re.exerciseKey}`);

        await txn.runAsync(
          `INSERT INTO routine_exercises
            (routine_day_id, exercise_id, order_index, target_sets, target_min, target_max, is_big_lift)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          routineDayId,
          exerciseId,
          i,
          re.sets,
          re.min,
          re.max,
          re.bigLift ? 1 : 0
        );
      }
    }
  });
}
