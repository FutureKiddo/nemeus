import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { ExercisePickerModal } from '@/components/ExercisePickerModal';
import { ThemedStackScreen } from '@/components/ThemedStackScreen';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { METRIC_LABEL } from '@/constants/rpe';
import { Spacing } from '@/constants/theme';
import {
  addRoutineExercise,
  deleteRoutineExercise,
  getRoutineDayById,
  isAssignedWeekday,
  moveRoutineDay,
  moveRoutineExercise,
  unassignRoutineDay,
  updateRoutineDay,
  updateRoutineExercise,
  type RoutineDayWithExercises,
} from '@/db/queries';
import type { CardioType, Exercise, Metric, RoutineExercise, Weekday } from '@/db/types';
import { useRestBarSpace } from '@/components/RestTimerBar';
import { useTheme } from '@/hooks/use-theme';
import { useSettings } from '@/state/SettingsContext';
import { syncTrainingSchedule } from '@/state/trainingSchedule';
import { syncWidget } from '@/state/widgetSync';
import { WEEKDAY_LABELS_ES } from '@/utils/dates';

/** 150 → "2:30", 45 → "45 s" */
function formatRest(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m > 0 ? `${m}:${String(s).padStart(2, '0')}` : `${s} s`;
}

const CARDIO_OPTIONS: { value: CardioType | null; label: string }[] = [
  { value: null, label: 'Sin cardio' },
  { value: 'suave', label: 'Suave' },
  { value: 'intervalos', label: 'Intervalos' },
  { value: 'opcional', label: 'Opcional' },
];

const MONDAY_FIRST = [1, 2, 3, 4, 5, 6, 0];

/** "sábado" → "sábados" (lunes…viernes don't change). */
function plural(dia: string) {
  return dia.endsWith('s') ? dia : `${dia}s`;
}

/** The routine already on that weekday, if any (just its title, for the confirmation). */
async function getRoutineDayByWeekday(db: ReturnType<typeof useSQLiteContext>, weekday: number) {
  return db.getFirstAsync<{ id: number; title: string }>('SELECT id, title FROM routine_days WHERE weekday = ?', weekday);
}

const DEFAULT_TARGET: Record<Metric, { sets: number; min: number; max: number }> = {
  reps: { sets: 3, min: 8, max: 12 },
  seconds: { sets: 3, min: 30, max: 45 },
  meters: { sets: 3, min: 20, max: 40 },
};

export default function EditRoutineDayScreen() {
  const { dayId } = useLocalSearchParams<{ dayId: string }>();
  const db = useSQLiteContext();
  const theme = useTheme();
  const restBarSpace = useRestBarSpace();
  const headerHeight = useHeaderHeight();
  const [data, setData] = useState<RoutineDayWithExercises | null>(null);
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [picker, setPicker] = useState<{ mode: 'add' } | { mode: 'swap'; routineExerciseId: number } | null>(null);
  // the name as typed and as saved: what's still being typed is saved on leaving too (the field only
  // saved when it lost focus, and going back with the keyboard open never got there)
  const typedTitle = useRef('');
  const savedTitle = useRef('');

  const load = useCallback(async () => {
    const d = await getRoutineDayById(db, Number(dayId));
    setData(d);
    if (d) {
      setTitle(d.day.title);
      typedTitle.current = d.day.title;
      savedTitle.current = d.day.title;
    }
  }, [db, dayId]);

  useEffect(() => {
    load().catch((err) => console.warn('No se pudo cargar', err));
  }, [load]);

  useEffect(
    () => () => {
      const clean = typedTitle.current.trim();
      if (clean && clean !== savedTitle.current) {
        updateRoutineDay(db, Number(dayId), { title: clean })
          .then(() => syncWidget(db))
          .catch((err) => console.warn('No se pudo guardar el nombre', err));
      }
    },
    [db, dayId]
  );

  if (!data) {
    return (
      <ThemedView style={styles.center}>
        <ActivityIndicator color={theme.primary} />
      </ThemedView>
    );
  }

  const { day, exercises } = data;

  const saveTitle = async () => {
    const clean = title.trim();
    if (!clean) {
      setTitle(day.title);
      return;
    }
    if (clean !== savedTitle.current) {
      savedTitle.current = clean;
      await updateRoutineDay(db, day.id, { title: clean });
      syncWidget(db);
      load();
    }
  };

  /** «Guardar»: lo que se está escribiendo (el nombre, unas repeticiones) se guarda, y vuelta a Mi rutina. */
  const handleSave = async () => {
    TextInput.State.currentlyFocusedInput()?.blur();
    Keyboard.dismiss();
    await saveTitle();
    // the reps fields save when they lose focus: a moment for that to land
    await new Promise((resolve) => setTimeout(resolve, 150));
    router.back();
  };

  const handlePick = async (exercise: Exercise) => {
    const current = picker;
    setPicker(null);
    if (!current) return;
    if (current.mode === 'swap') {
      await updateRoutineExercise(db, current.routineExerciseId, { exerciseId: exercise.id });
    } else {
      const target = DEFAULT_TARGET[exercise.metric] ?? DEFAULT_TARGET.reps;
      await addRoutineExercise(db, day.id, exercise.id, target);
    }
    load();
  };

  const handleRemove = (re: RoutineExercise) => {
    Alert.alert('Quitar ejercicio', `¿Quitar «${re.exercise.name}» de ${day.title}? Lo que ya registraste se queda en tu historial.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Quitar',
        style: 'destructive',
        onPress: async () => {
          await deleteRoutineExercise(db, re.id);
          load();
        },
      },
    ]);
  };

  const totalSets = exercises.reduce((sum, re) => sum + re.targetSets, 0);

  // A routine kept without a day (Quitar del plan) has a negative weekday.
  const assigned = isAssignedWeekday(day.weekday);
  const dayName = assigned ? WEEKDAY_LABELS_ES[day.weekday].toLowerCase() : '';

  const handleMoveDay = async (target: number) => {
    if (target === day.weekday) return;
    const other = await getRoutineDayByWeekday(db, target);
    const doMove = async () => {
      await moveRoutineDay(db, day.id, target as Weekday);
      await syncTrainingSchedule(db);
      syncWidget(db);
      load();
    };
    const targetName = WEEKDAY_LABELS_ES[target].toLowerCase();
    let message: string;
    if (other && assigned) {
      message = `El ${targetName} ya tiene «${other.title}»: se intercambian los días. Lo que ya registraste no cambia.`;
    } else if (other) {
      message = `El ${targetName} ya tiene «${other.title}»: esa rutina se queda guardada sin día. Lo que ya registraste no cambia.`;
    } else if (assigned) {
      message = `«${day.title}» se hará los ${plural(targetName)} y el ${dayName} pasa a ser descanso. Lo que ya registraste no cambia.`;
    } else {
      message = `«${day.title}» se hará los ${plural(targetName)}.`;
    }
    Alert.alert(`¿Pasar al ${targetName}?`, message, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Cambiar', onPress: () => void doMove() },
    ]);
  };

  const handleUnassign = () => {
    Alert.alert(
      '¿Quitar del plan?',
      `El ${dayName} pasa a ser descanso. «${day.title}» se queda guardada en Mi rutina con sus ejercicios, para ponerla en otro día cuando quieras. Lo que ya registraste no cambia.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Quitar',
          style: 'destructive',
          onPress: async () => {
            await unassignRoutineDay(db, day.id);
            await syncTrainingSchedule(db);
            syncWidget(db);
            load();
          },
        },
      ]
    );
  };

  return (
    <ThemedView style={styles.fill}>
      <ThemedStackScreen
        options={{
          title: assigned ? WEEKDAY_LABELS_ES[day.weekday] : 'Sin día',
          headerRight: () => (
            <Pressable
              onPress={() => void handleSave()}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Guardar"
              style={({ pressed }) => [styles.saveButton, { backgroundColor: theme.primary, opacity: pressed ? 0.75 : 1 }]}>
              <Ionicons name="checkmark" size={17} color={theme.sobrePrimario} />
              <ThemedText type="smallBold" style={{ color: theme.sobrePrimario }}>
                Guardar
              </ThemedText>
            </Pressable>
          ),
        }}
      />
      <KeyboardAvoidingView style={styles.fill} behavior="padding" keyboardVerticalOffset={headerHeight}>
        <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: Spacing.six + restBarSpace }]} keyboardShouldPersistTaps="handled">
          <View style={{ gap: Spacing.one }}>
            <ThemedText type="small" themeColor="textSecondary">
              Nombre del día
            </ThemedText>
            <TextInput
              value={title}
              onChangeText={(text) => {
                setTitle(text);
                typedTitle.current = text;
              }}
              onBlur={saveTitle}
              onSubmitEditing={saveTitle}
              returnKeyType="done"
              style={[styles.titleInput, { color: theme.text, backgroundColor: theme.backgroundElement }]}
            />
          </View>

          <View style={{ gap: Spacing.one }}>
            <ThemedText type="small" themeColor="textSecondary">
              Día de la semana
            </ThemedText>
            <View style={styles.segment}>
              {MONDAY_FIRST.map((wd) => {
                const selected = day.weekday === wd;
                return (
                  <Pressable
                    key={wd}
                    onPress={() => void handleMoveDay(wd)}
                    accessibilityLabel={WEEKDAY_LABELS_ES[wd]}
                    style={[styles.segmentItem, { backgroundColor: selected ? theme.primary : theme.backgroundElement }]}>
                    <ThemedText type="small" style={{ fontWeight: '700', color: selected ? theme.background : theme.text }}>
                      {WEEKDAY_LABELS_ES[wd].slice(0, 2)}
                    </ThemedText>
                  </Pressable>
                );
              })}
            </View>
            {assigned ? (
              <Pressable
                onPress={handleUnassign}
                accessibilityLabel="Quitar del plan"
                style={({ pressed }) => [styles.unassignButton, { opacity: pressed ? 0.6 : 1 }]}
                hitSlop={6}>
                <Ionicons name="bed-outline" size={16} color={theme.textSecondary} />
                <ThemedText type="small" themeColor="textSecondary">
                  Quitar del plan (el {dayName} pasa a descanso)
                </ThemedText>
              </Pressable>
            ) : (
              <ThemedText type="small" themeColor="textSecondary">
                Guardada sin día: no forma parte de tu semana. Elige un día para volver a usarla.
              </ThemedText>
            )}
          </View>

          <View style={{ gap: Spacing.one }}>
            <ThemedText type="small" themeColor="textSecondary">
              Cardio al final
            </ThemedText>
            <View style={styles.segment}>
              {CARDIO_OPTIONS.map((o) => {
                const selected = day.cardioType === o.value;
                return (
                  <Pressable
                    key={o.label}
                    onPress={async () => {
                      await updateRoutineDay(db, day.id, { cardioType: o.value });
                      load();
                    }}
                    style={[styles.segmentItem, { backgroundColor: selected ? theme.primary : theme.backgroundElement }]}>
                    <ThemedText type="small" style={{ fontWeight: '700', color: selected ? theme.background : theme.text }}>
                      {o.label}
                    </ThemedText>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.sectionHeader}>
            <ThemedText type="smallBold">Ejercicios</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {exercises.length} · {totalSets} series
            </ThemedText>
          </View>

          {exercises.map((re, index) => (
            <ExerciseEditor
              key={re.id}
              re={re}
              index={index}
              isFirst={index === 0}
              isLast={index === exercises.length - 1}
              onChanged={load}
              onSwap={() => setPicker({ mode: 'swap', routineExerciseId: re.id })}
              onRemove={() => handleRemove(re)}
            />
          ))}

          {exercises.length === 0 && (
            <ThemedText themeColor="textSecondary" style={{ textAlign: 'center', marginVertical: Spacing.four }}>
              Este día no tiene ejercicios todavía.
            </ThemedText>
          )}

          <Pressable
            onPress={() => setPicker({ mode: 'add' })}
            style={({ pressed }) => [styles.addButton, { borderColor: theme.primary, opacity: pressed ? 0.7 : 1 }]}>
            <Ionicons name="add" size={20} color={theme.primary} />
            <ThemedText type="smallBold" style={{ color: theme.primary }}>
              Añadir ejercicio
            </ThemedText>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>

      <ExercisePickerModal
        visible={picker != null}
        title={picker?.mode === 'swap' ? 'Cambiar por…' : 'Añadir ejercicio'}
        alreadyIn={exercises.map((re) => re.exerciseId)}
        onPick={handlePick}
        onClose={() => setPicker(null)}
      />
    </ThemedView>
  );
}

function ExerciseEditor({
  re,
  index,
  isFirst,
  isLast,
  onChanged,
  onSwap,
  onRemove,
}: {
  re: RoutineExercise;
  index: number;
  isFirst: boolean;
  isLast: boolean;
  onChanged: () => void;
  onSwap: () => void;
  onRemove: () => void;
}) {
  const db = useSQLiteContext();
  const theme = useTheme();
  const settings = useSettings();
  const defaultRest = { big: settings.restBigSeconds, normal: settings.restNormalSeconds };
  const [minText, setMinText] = useState(String(re.targetMin));
  const [maxText, setMaxText] = useState(String(re.targetMax));
  const unit = METRIC_LABEL[re.exercise.metric]?.unit ?? 'reps';
  const typed = useRef({ min: String(re.targetMin), max: String(re.targetMax) });
  const saved = useRef({ min: re.targetMin, max: re.targetMax });

  useEffect(() => {
    setMinText(String(re.targetMin));
    setMaxText(String(re.targetMax));
    typed.current = { min: String(re.targetMin), max: String(re.targetMax) };
    saved.current = { min: re.targetMin, max: re.targetMax };
  }, [re.targetMin, re.targetMax]);

  useEffect(
    () => () => {
      let min = parseInt(typed.current.min, 10);
      let max = parseInt(typed.current.max, 10);
      if (Number.isNaN(min) || min <= 0) min = saved.current.min;
      if (Number.isNaN(max) || max <= 0) max = saved.current.max;
      if (max < min) [min, max] = [max, min];
      if (min !== saved.current.min || max !== saved.current.max) {
        updateRoutineExercise(db, re.id, { targetMin: min, targetMax: max }).catch((err) => console.warn('No se pudo guardar', err));
      }
    },
    [db, re.id]
  );

  const save = async (patch: Parameters<typeof updateRoutineExercise>[2]) => {
    await updateRoutineExercise(db, re.id, patch);
    onChanged();
  };

  const saveRange = async () => {
    let min = parseInt(minText, 10);
    let max = parseInt(maxText, 10);
    if (Number.isNaN(min) || min <= 0) min = re.targetMin;
    if (Number.isNaN(max) || max <= 0) max = re.targetMax;
    if (max < min) [min, max] = [max, min];
    setMinText(String(min));
    setMaxText(String(max));
    typed.current = { min: String(min), max: String(max) };
    if (min !== saved.current.min || max !== saved.current.max) {
      saved.current = { min, max };
      await save({ targetMin: min, targetMax: max });
    }
  };

  return (
    <View style={[styles.exerciseCard, theme.tarjeta]}>
      <View style={styles.exerciseTop}>
        <View style={[styles.indexBadge, { backgroundColor: theme.backgroundSelected }]}>
          <ThemedText type="small" style={{ fontWeight: '700' }}>
            {index + 1}
          </ThemedText>
        </View>
        <Pressable onPress={onSwap} style={{ flex: 1 }}>
          <ThemedText type="smallBold" style={{ fontSize: 16 }}>
            {re.exercise.name}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {re.exercise.muscleGroup} · toca para cambiarlo
          </ThemedText>
        </Pressable>
        <Pressable
          onPress={() => save({ isBigLift: !re.isBigLift })}
          hitSlop={8}
          accessibilityLabel={re.isBigLift ? 'Ejercicio principal' : 'Marcar como principal'}>
          <Ionicons name={re.isBigLift ? 'star' : 'star-outline'} size={22} color={re.isBigLift ? theme.warning : theme.textSecondary} />
        </Pressable>
      </View>

      <View style={styles.controlsRow}>
        <View style={styles.control}>
          <ThemedText type="small" themeColor="textSecondary">
            Series
          </ThemedText>
          <View style={styles.stepper}>
            <Pressable
              onPress={() => re.targetSets > 1 && save({ targetSets: re.targetSets - 1 })}
              style={[styles.stepButton, { backgroundColor: theme.backgroundSelected }]}
              hitSlop={6}>
              <Ionicons name="remove" size={16} color={theme.text} />
            </Pressable>
            <ThemedText type="smallBold" style={styles.stepValue}>
              {re.targetSets}
            </ThemedText>
            <Pressable
              onPress={() => re.targetSets < 10 && save({ targetSets: re.targetSets + 1 })}
              style={[styles.stepButton, { backgroundColor: theme.backgroundSelected }]}
              hitSlop={6}>
              <Ionicons name="add" size={16} color={theme.text} />
            </Pressable>
          </View>
        </View>
        <View style={styles.control}>
          <ThemedText type="small" themeColor="textSecondary">
            Objetivo ({unit})
          </ThemedText>
          <View style={styles.rangeRow}>
            <TextInput
              value={minText}
              onChangeText={(text) => {
                setMinText(text);
                typed.current.min = text;
              }}
              onBlur={saveRange}
              keyboardType="number-pad"
              selectTextOnFocus
              style={[styles.rangeInput, { color: theme.text, backgroundColor: theme.backgroundSelected }]}
            />
            <ThemedText themeColor="textSecondary">–</ThemedText>
            <TextInput
              value={maxText}
              onChangeText={(text) => {
                setMaxText(text);
                typed.current.max = text;
              }}
              onBlur={saveRange}
              keyboardType="number-pad"
              selectTextOnFocus
              style={[styles.rangeInput, { color: theme.text, backgroundColor: theme.backgroundSelected }]}
            />
          </View>
        </View>
      </View>

      <View style={styles.restRow}>
        <Ionicons name="timer-outline" size={16} color={theme.textSecondary} />
        <ThemedText type="small" themeColor="textSecondary" style={{ flex: 1 }}>
          Descanso
        </ThemedText>
        <Pressable
          onPress={() => re.restSeconds != null && save({ restSeconds: re.restSeconds <= 30 ? null : re.restSeconds - 15 })}
          disabled={re.restSeconds == null}
          style={[styles.stepButton, { backgroundColor: theme.backgroundSelected, opacity: re.restSeconds == null ? 0.35 : 1 }]}
          hitSlop={6}>
          <Ionicons name="remove" size={16} color={theme.text} />
        </Pressable>
        <View style={styles.restValue}>
          <ThemedText type="smallBold" style={{ textAlign: 'center' }}>
            {formatRest(re.restSeconds ?? (re.isBigLift ? defaultRest.big : defaultRest.normal))}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary" style={styles.restCaption}>
            {re.restSeconds == null ? 'auto' : 'propio'}
          </ThemedText>
        </View>
        <Pressable
          onPress={() =>
            save({ restSeconds: Math.min(600, (re.restSeconds ?? (re.isBigLift ? defaultRest.big : defaultRest.normal)) + 15) })
          }
          style={[styles.stepButton, { backgroundColor: theme.backgroundSelected }]}
          hitSlop={6}>
          <Ionicons name="add" size={16} color={theme.text} />
        </Pressable>
      </View>

      <View style={[styles.actionsRow, { borderTopColor: theme.border }]}>
        <Pressable
          onPress={async () => {
            await moveRoutineExercise(db, re.id, -1);
            onChanged();
          }}
          disabled={isFirst}
          style={[styles.action, { opacity: isFirst ? 0.3 : 1 }]}
          hitSlop={6}>
          <Ionicons name="arrow-up" size={18} color={theme.text} />
          <ThemedText type="small">Subir</ThemedText>
        </Pressable>
        <Pressable
          onPress={async () => {
            await moveRoutineExercise(db, re.id, 1);
            onChanged();
          }}
          disabled={isLast}
          style={[styles.action, { opacity: isLast ? 0.3 : 1 }]}
          hitSlop={6}>
          <Ionicons name="arrow-down" size={18} color={theme.text} />
          <ThemedText type="small">Bajar</ThemedText>
        </Pressable>
        <Pressable onPress={onSwap} style={styles.action} hitSlop={6}>
          <Ionicons name="swap-horizontal" size={18} color={theme.text} />
          <ThemedText type="small">Cambiar</ThemedText>
        </Pressable>
        <Pressable onPress={onRemove} style={styles.action} hitSlop={6}>
          <Ionicons name="trash-outline" size={18} color={theme.danger} />
          <ThemedText type="small" style={{ color: theme.danger }}>
            Quitar
          </ThemedText>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  restRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, marginTop: Spacing.two },
  restValue: { minWidth: 56, alignItems: 'center' },
  restCaption: { fontSize: 11, lineHeight: 13 },
  fill: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  scroll: { padding: Spacing.four, gap: Spacing.three, paddingBottom: Spacing.six },
  titleInput: { borderRadius: Spacing.three, paddingHorizontal: Spacing.three, paddingVertical: 12, fontSize: 18, fontWeight: '700' },
  segment: { flexDirection: 'row', gap: 6 },
  segmentItem: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: Spacing.two },
  unassignButton: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingVertical: 6 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: Spacing.two },
  exerciseCard: { borderRadius: Spacing.three, padding: Spacing.three, gap: Spacing.three },
  exerciseTop: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  indexBadge: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  controlsRow: { flexDirection: 'row', gap: Spacing.three },
  control: { flex: 1, gap: 6 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  stepButton: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  stepValue: { minWidth: 22, textAlign: 'center', fontSize: 18 },
  rangeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rangeInput: { width: 52, borderRadius: Spacing.two, paddingVertical: 7, fontSize: 16, fontWeight: '700', textAlign: 'center' },
  actionsRow: { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Spacing.two },
  action: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4 },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.three,
    borderRadius: Spacing.three,
    borderWidth: 1.5,
    borderStyle: 'dashed',
  },
  saveButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
  },
});
