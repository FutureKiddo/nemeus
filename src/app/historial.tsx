import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CabeceraSeccion } from '@/components/CabeceraSeccion';
import { CalendarDay } from '@/components/CalendarDay';
import { Entrada, Pulsable } from '@/components/Movimiento';
import { nombreCorto } from '@/components/nemeus/InicioNemeus';
import { formatTargetRange } from '@/constants/rpe';
import { sonar } from '@/utils/sonidosUi';
import { RoutinePickerModal } from '@/components/RoutinePickerModal';
import { StatTile } from '@/components/StatTile';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import {
  clearDayStatus,
  getAllWorkouts,
  getOrCreateWorkout,
  getRoutineForDate,
  getWorkoutsInRange,
  listRoutineDays,
  markDayStatus,
  setWorkoutRoutine,
  type RoutineDayWithExercises,
} from '@/db/queries';
import type { Workout, WorkoutStatus } from '@/db/types';
import { useTheme } from '@/hooks/use-theme';
import { useRestBarSpace } from '@/components/RestTimerBar';
import {
  capitalize,
  datesInMonth,
  formatHumanWithWeekday,
  leadingBlanksForMonth,
  MONTH_NAMES_ES,
  todayISO,
  weekdayOf,
} from '@/utils/dates';
import { isPlannedDay } from '@/state/trainingSchedule';
import { computeMonthStats, computeOverallStats, computeStreaks } from '@/utils/streaks';

const EXCUSED_OPTIONS: { value: WorkoutStatus; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { value: 'descanso', label: 'Descanso', icon: 'bed-outline' },
  { value: 'enfermedad', label: 'Enfermedad', icon: 'medkit-outline' },
  { value: 'viaje', label: 'Viaje', icon: 'airplane-outline' },
  { value: 'personal', label: 'Motivo personal', icon: 'bookmark-outline' },
];

// Mon-first weekday labels, matching MONDAY_FIRST_ORDER
const CALENDAR_HEADER = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

export default function HistorialScreen() {
  const db = useSQLiteContext();
  const theme = useTheme();
  const restBarSpace = useRestBarSpace();
  const router = useRouter();
  const today = todayISO();

  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [monthWorkouts, setMonthWorkouts] = useState<Workout[]>([]);
  const [allWorkouts, setAllWorkouts] = useState<Workout[]>([]);
  const [modalDate, setModalDate] = useState<string | null>(null);
  const [pickerDate, setPickerDate] = useState<string | null>(null);
  // Nemeus: el nombre de cada rutina (por id y por día del plan) y la de hoy.
  const [rutinas, setRutinas] = useState<{ id: number; weekday: number; title: string }[]>([]);
  const [rutinaHoy, setRutinaHoy] = useState<RoutineDayWithExercises | null>(null);

  const load = useCallback(async () => {
    const monthDates = datesInMonth(year, month);
    const [monthData, all] = await Promise.all([
      getWorkoutsInRange(db, monthDates[0], monthDates[monthDates.length - 1]),
      getAllWorkouts(db),
    ]);
    setMonthWorkouts(monthData);
    setAllWorkouts(all);
    setRutinas((await listRoutineDays(db, { includeUnassigned: true })).map((d) => ({ id: d.id, weekday: d.weekday, title: d.title })));
    setRutinaHoy(await getRoutineForDate(db, todayISO()));
  }, [db, year, month]);

  useFocusEffect(
    useCallback(() => {
      load().catch((err) => console.warn('No se pudo cargar la pantalla', err));
    }, [load])
  );

  const statusByDate = new Map(monthWorkouts.map((w) => [w.date, w.status]));
  const monthStats = computeMonthStats(allWorkouts, year, month);
  const streak = computeStreaks(allWorkouts);
  const overall = computeOverallStats(allWorkouts);

  function statusFor(dateStr: string): WorkoutStatus | 'weekend' | 'future' | 'none' {
    if (dateStr > today) return 'future';
    const status = statusByDate.get(dateStr);
    if (status === 'completed') return 'completed';
    if (status && ['enfermedad', 'viaje', 'personal', 'descanso'].includes(status)) return status;
    if (!isPlannedDay(dateStr)) return 'weekend';
    if (status === 'in_progress') return 'in_progress';
    return 'none';
  }

  function goToMonth(delta: number) {
    let newMonth = month + delta;
    let newYear = year;
    if (newMonth < 0) {
      newMonth = 11;
      newYear -= 1;
    } else if (newMonth > 11) {
      newMonth = 0;
      newYear += 1;
    }
    setMonth(newMonth);
    setYear(newYear);
  }

  // Looking at a day never changes it: a finished day opens its summary, a half-done one its
  // workout, and an empty one asks first (register it, or mark it as rest/sick/…).
  function handleDayPress(dateStr: string) {
    if (dateStr > today) return;
    const status = statusByDate.get(dateStr);
    if (status === 'completed') {
      router.push(`/workout/summary/${dateStr}?desde=historial`);
    } else if (status === 'in_progress') {
      router.push(`/workout/${dateStr}`);
    } else {
      setModalDate(dateStr);
    }
  }

  function handleDayLongPress(dateStr: string) {
    if (dateStr > today) return;
    setModalDate(dateStr);
  }

  async function handlePickRoutine(routineDayId: number) {
    const date = pickerDate;
    setPickerDate(null);
    if (!date) return;
    if (statusByDate.get(date) && statusByDate.get(date) !== 'in_progress') await clearDayStatus(db, date);
    const result = await setWorkoutRoutine(db, date, routineDayId);
    if (result.ok) router.push(`/workout/${date}`);
  }

  async function handlePickStatus(status: WorkoutStatus) {
    if (!modalDate) return;
    const wd = weekdayOf(modalDate);
    await markDayStatus(db, modalDate, wd, status);
    setModalDate(null);
    load();
  }

  async function handleClearStatus() {
    if (!modalDate) return;
    await clearDayStatus(db, modalDate);
    setModalDate(null);
    load();
  }

  const nemeus = theme.diseno.id === 'nemeus';
  // Una letra por rutina (la primera de su nombre corto; dos si se repite: «Pe» pecho, «Pi» piernas).
  const letras = new Map<number, string>();
  {
    const cortos = rutinas.map((r) => ({ id: r.id, corto: nombreCorto(r.title) }));
    for (const r of cortos) {
      const una = r.corto.charAt(0).toUpperCase();
      const repetida = cortos.some((o) => o.id !== r.id && o.corto.charAt(0).toUpperCase() === una && o.corto !== r.corto);
      letras.set(r.id, repetida ? r.corto.slice(0, 2).charAt(0).toUpperCase() + r.corto.slice(1, 2).toLowerCase() : una);
    }
  }
  const porDia = new Map(rutinas.filter((r) => r.weekday >= 0).map((r) => [r.weekday, r.id]));
  const rutinaDelDia = new Map(monthWorkouts.map((w) => [w.date, w.routineDayId]));
  const letraDe = (dateStr: string) => {
    const id = rutinaDelDia.get(dateStr) ?? (isPlannedDay(dateStr) ? porDia.get(weekdayOf(dateStr)) : undefined);
    return id != null ? letras.get(id) : undefined;
  };
  const leyendaLetras = [...new Map(rutinas.filter((r) => r.weekday >= 0).map((r) => [letras.get(r.id), nombreCorto(r.title)])).entries()]
    .map(([l, n]) => `${l} ${n}`)
    .join(' · ');

  const monthDates = datesInMonth(year, month);
  const fallados = monthDates.filter((d) => statusFor(d) === 'none').length;
  const leadingBlanks = leadingBlanksForMonth(year, month);
  const trailingBlanks = (7 - ((leadingBlanks + monthDates.length) % 7)) % 7;
  const modalStatus = modalDate ? statusByDate.get(modalDate) : undefined;

  return (
    <ThemedView style={styles.fill}>
      <SafeAreaView style={styles.fill} edges={['top']}>
        <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: Spacing.six + restBarSpace }]} showsVerticalScrollIndicator={false}>
          {nemeus ? (
            <Entrada orden={0} style={styles.nemeusCabeza}>
              <CabeceraSeccion titulo={MONTH_NAMES_ES[month]} estiloTitulo={styles.title} />
              <View style={styles.nemeusFila}>
                <ThemedText type="small" themeColor="textSecondary" style={{ flex: 1, fontSize: 15 }}>
                  {monthStats.completedAll} {monthStats.completedAll === 1 ? 'día' : 'días'} de entreno
                  {fallados > 0 ? ` · ${fallados} ${fallados === 1 ? 'fallado' : 'fallados'}` : ''}
                  {year !== now.getFullYear() ? ` · ${year}` : ''}
                </ThemedText>
                <Pulsable
                  onPress={() => {
                    sonar('deslizar');
                    goToMonth(-1);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Mes anterior"
                  style={[styles.nemeusRedondo, { backgroundColor: theme.backgroundElement }]}>
                  <Ionicons name="chevron-back" size={20} color={theme.text} />
                </Pulsable>
                <Pulsable
                  onPress={() => {
                    sonar('deslizar');
                    goToMonth(1);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Mes siguiente"
                  style={[styles.nemeusRedondo, { backgroundColor: theme.backgroundElement }]}>
                  <Ionicons name="chevron-forward" size={20} color={theme.text} />
                </Pulsable>
              </View>
            </Entrada>
          ) : (
            <CabeceraSeccion titulo="Historial" estiloTitulo={styles.title} />
          )}

          <View style={[styles.monthNav, nemeus && { display: 'none' }]}>
            <Pressable onPress={() => goToMonth(-1)} hitSlop={8} style={styles.navButton}>
              <Ionicons name="chevron-back" size={22} color={theme.text} />
            </Pressable>
            <ThemedText type="smallBold" style={styles.monthLabel}>
              {capitalize(`${MONTH_NAMES_ES[month]} ${year}`)}
            </ThemedText>
            <Pressable onPress={() => goToMonth(1)} hitSlop={8} style={styles.navButton}>
              <Ionicons name="chevron-forward" size={22} color={theme.text} />
            </Pressable>
          </View>

          <View style={styles.weekHeader}>
            {CALENDAR_HEADER.map((d) => (
              <ThemedText key={d} type="small" themeColor="textSecondary" style={styles.weekHeaderCell}>
                {d}
              </ThemedText>
            ))}
          </View>

          <View style={styles.grid}>
            {Array.from({ length: leadingBlanks }).map((_, i) => (
              <View key={`lead-${i}`} style={styles.blank} />
            ))}
            {monthDates.map((dateStr) => (
              <CalendarDay
                key={dateStr}
                day={Number(dateStr.split('-')[2])}
                status={nemeus && dateStr > today && !isPlannedDay(dateStr) ? 'weekend' : statusFor(dateStr)}
                isToday={dateStr === today}
                letra={nemeus ? letraDe(dateStr) : undefined}
                onPress={() => handleDayPress(dateStr)}
                onLongPress={() => handleDayLongPress(dateStr)}
              />
            ))}
            {Array.from({ length: trailingBlanks }).map((_, i) => (
              <View key={`trail-${i}`} style={styles.blank} />
            ))}
          </View>

          {nemeus && (
            <Entrada orden={2} style={{ gap: 8 }}>
              <View style={styles.legendRow}>
                <LegendItem color={theme.modo === 'dark' ? '#4A4A50' : '#C9C9CF'} label="Hecho" />
                <LegendItem color={theme.boton.backgroundColor as string} label="Hoy" />
                <LegendItem color={theme.backgroundElement} label="Toca" />
                <LegendItem color={theme.warningSoft} label="Enfermo/viaje" />
              </View>
              {!!leyendaLetras && (
                <ThemedText type="small" themeColor="textSecondary">
                  {leyendaLetras}
                </ThemedText>
              )}
            </Entrada>
          )}
          {nemeus && rutinaHoy && year === now.getFullYear() && month === now.getMonth() && statusByDate.get(today) !== 'completed' && (
            <Entrada orden={3} style={[styles.nemeusHoy, { backgroundColor: theme.backgroundElement }]}>
              <ThemedText type="small" themeColor="textSecondary">
                {capitalize(formatHumanWithWeekday(today))}
              </ThemedText>
              <ThemedText style={[styles.nemeusHoyTitulo, { fontFamily: theme.diseno.fuentes.titulo }]}>{rutinaHoy.day.title.toUpperCase()}</ThemedText>
              {rutinaHoy.exercises.slice(0, 3).map((re) => (
                <View key={re.id} style={styles.nemeusFila}>
                  <ThemedText style={{ flex: 1, fontSize: 16 }} numberOfLines={1}>
                    {re.exercise.name}
                  </ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {formatTargetRange(re.exercise.metric, re.targetMin, re.targetMax, re.targetSets)}
                  </ThemedText>
                </View>
              ))}
              {rutinaHoy.exercises.length > 3 && (
                <ThemedText type="small" themeColor="textSecondary">
                  y {rutinaHoy.exercises.length - 3} más
                </ThemedText>
              )}
              <Pulsable
                onPress={async () => {
                  if (statusByDate.get(today) !== 'in_progress') sonar('empezar');
                  await getOrCreateWorkout(db, today, weekdayOf(today), rutinaHoy.day.id);
                  router.navigate(`/workout/${today}`);
                }}
                accessibilityRole="button"
                accessibilityLabel={statusByDate.get(today) === 'in_progress' ? 'Seguir el de hoy' : 'Empezar el de hoy'}
                style={[styles.nemeusBoton, theme.boton]}>
                <Ionicons name={statusByDate.get(today) === 'in_progress' ? 'play-forward' : 'play'} size={18} color={theme.botonTexto.color as string} />
                <ThemedText style={theme.botonTexto}>{statusByDate.get(today) === 'in_progress' ? 'Seguir el de hoy' : 'Empezar el de hoy'}</ThemedText>
              </Pulsable>
            </Entrada>
          )}

          <View style={[styles.legendRow, nemeus && { display: 'none' }]}>
            <LegendItem color={theme.success} label="Hecho" />
            <LegendItem color={theme.warningSoft} borderColor={theme.warning} label="Enfermo/viaje" />
            <LegendItem color={theme.backgroundElement} label="Descanso" />
            <LegendItem color="transparent" borderColor={theme.border} dotColor={theme.danger} label="Sin entrenar" />
          </View>
          <ThemedText type="small" themeColor="textSecondary" style={styles.hint}>
            {nemeus
              ? 'Toca un día para verlo o apuntar uno olvidado; mantenlo pulsado para marcarlo como descanso, enfermedad o viaje.'
              : 'Toca un día para ver lo que hiciste o apuntar un entrenamiento que se te olvidó. Mantén pulsado para marcarlo como descanso, enfermedad, viaje o motivo personal.'}
          </ThemedText>

          <View style={styles.statsGrid}>
            <StatTile label="Hechos este mes" value={`${monthStats.completedAll}`} accent="success" />
            <StatTile label="Previstos este mes" value={`${monthStats.plannedTotal}`} />
          </View>
          <View style={styles.statsGrid}>
            <StatTile label="Constancia" value={`${monthStats.percentage}%`} accent="primary" />
            <StatTile label="Racha actual" value={`${streak.current}`} />
          </View>
          <View style={styles.statsGrid}>
            <StatTile label="Mejor racha" value={`${streak.best}`} />
            <StatTile label="Total de entrenos" value={`${overall.totalCompleted}`} />
          </View>
        </ScrollView>
      </SafeAreaView>

      <Modal visible={!!modalDate} transparent animationType="fade" onRequestClose={() => setModalDate(null)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setModalDate(null)}>
          <Pressable style={[styles.modalCard, { backgroundColor: theme.background }]}>
            <ThemedText type="smallBold" style={{ marginBottom: Spacing.three, fontSize: 17 }}>
              {modalDate ? capitalize(formatHumanWithWeekday(modalDate)) : ''}
            </ThemedText>
            {modalStatus === 'completed' ? (
              <Pressable
                onPress={() => {
                  const d = modalDate;
                  setModalDate(null);
                  if (d) router.push(`/workout/summary/${d}?desde=historial`);
                }}
                style={[styles.modalOption, styles.modalOptionLeft, { borderColor: theme.border }]}>
                <Ionicons name="document-text-outline" size={20} color={theme.primary} />
                <ThemedText type="smallBold">Ver resumen del entrenamiento</ThemedText>
              </Pressable>
            ) : modalStatus === 'in_progress' ? (
              <Pressable
                onPress={() => {
                  const d = modalDate;
                  setModalDate(null);
                  if (d) router.push(`/workout/${d}`);
                }}
                style={[styles.modalOption, styles.modalOptionLeft, { borderColor: theme.border }]}>
                <Ionicons name="barbell-outline" size={20} color={theme.primary} />
                <ThemedText type="smallBold">Abrir el entrenamiento</ThemedText>
              </Pressable>
            ) : (
              <Pressable
                onPress={() => {
                  setPickerDate(modalDate);
                  setModalDate(null);
                }}
                style={[styles.modalOption, styles.modalOptionLeft, { borderColor: theme.border }]}>
                <Ionicons name="add-circle-outline" size={20} color={theme.primary} />
                <ThemedText type="smallBold" themeColor="primary">
                  Registrar un entrenamiento este día
                </ThemedText>
              </Pressable>
            )}
            {modalStatus !== 'completed' && modalStatus !== 'in_progress' && EXCUSED_OPTIONS.map((opt) => (
              <Pressable
                key={opt.value}
                onPress={() => handlePickStatus(opt.value)}
                style={[styles.modalOption, styles.modalOptionRow, { borderColor: theme.border }]}>
                <View style={styles.modalOptionLeft}>
                  <Ionicons
                    name={opt.icon}
                    size={20}
                    color={modalStatus === opt.value ? theme.primary : theme.textSecondary}
                  />
                  <ThemedText style={modalStatus === opt.value ? { color: theme.primary, fontWeight: '700' } : undefined}>
                    {opt.label}
                  </ThemedText>
                </View>
                {modalStatus === opt.value && <Ionicons name="checkmark" size={20} color={theme.primary} />}
              </Pressable>
            ))}
            {modalStatus && modalStatus !== 'completed' && modalStatus !== 'in_progress' && (
              <Pressable onPress={handleClearStatus} style={[styles.modalOption, styles.modalOptionLeft]}>
                <Ionicons name="close-circle-outline" size={20} color={theme.danger} />
                <ThemedText themeColor="danger">Quitar marca</ThemedText>
              </Pressable>
            )}
            <Pressable onPress={() => setModalDate(null)} style={styles.modalOption}>
              <ThemedText themeColor="textSecondary">Cancelar</ThemedText>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      <RoutinePickerModal
        visible={pickerDate != null}
        date={pickerDate ?? today}
        currentRoutineDayId={null}
        title="¿Qué rutina hiciste ese día?"
        subtitle="Se apunta en ese día; después rellenas las series que hiciste."
        onPick={handlePickRoutine}
        onClose={() => setPickerDate(null)}
      />
    </ThemedView>
  );
}

function LegendItem({
  color,
  label,
  borderColor,
  dotColor,
}: {
  color: string;
  label: string;
  borderColor?: string;
  dotColor?: string;
}) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, { backgroundColor: color, borderColor: borderColor ?? 'transparent' }]}>
        {dotColor && <View style={[styles.legendInnerDot, { backgroundColor: dotColor }]} />}
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  nemeusCabeza: { gap: 4 },
  nemeusFila: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  nemeusRedondo: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  nemeusHoy: { borderRadius: 26, padding: 20, gap: 10 },
  nemeusHoyTitulo: { fontSize: 26, lineHeight: 28, letterSpacing: -0.6, marginBottom: 4 },
  nemeusBoton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, marginTop: 6, paddingHorizontal: 20 },
  fill: { flex: 1 },
  scroll: {
    padding: Spacing.four,
    gap: Spacing.three,
    paddingBottom: Spacing.six,
  },
  title: {
    fontSize: 30,
    lineHeight: 36,
  },
  monthNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  navButton: {
    padding: Spacing.two,
  },
  monthLabel: {
    fontSize: 17,
    minWidth: 170,
    textAlign: 'center',
  },
  weekHeader: {
    flexDirection: 'row',
  },
  weekHeaderCell: {
    width: `${100 / 7}%`,
    textAlign: 'center',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  blank: {
    width: `${100 / 7}%`,
    aspectRatio: 1,
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.three,
    marginTop: Spacing.two,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 14,
    height: 14,
    borderRadius: 4,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 2,
  },
  legendInnerDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },
  hint: {
    lineHeight: 18,
  },
  statsGrid: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    borderTopLeftRadius: Spacing.four,
    borderTopRightRadius: Spacing.four,
    padding: Spacing.four,
    paddingBottom: Spacing.six,
  },
  modalOptionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  modalOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalOption: {
    paddingVertical: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
