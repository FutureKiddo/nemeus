import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedStackScreen } from '@/components/ThemedStackScreen';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { getRoutineDayById, isAssignedWeekday, listRoutineDays, type RoutineDayWithExercises } from '@/db/queries';
import { useRestBarSpace } from '@/components/RestTimerBar';
import { useTheme } from '@/hooks/use-theme';
import { todayISO, WEEKDAY_LABELS_ES, weekdayOf } from '@/utils/dates';

const CARDIO_LABEL: Record<string, string> = { suave: 'Cardio suave', intervalos: 'Intervalos', opcional: 'Cardio opcional' };
const MONDAY_FIRST = [1, 2, 3, 4, 5, 6, 0];

export default function RutinaScreen() {
  const db = useSQLiteContext();
  const theme = useTheme();
  const restBarSpace = useRestBarSpace();
  const router = useRouter();
  const [days, setDays] = useState<RoutineDayWithExercises[]>([]);
  const todayWd = weekdayOf(todayISO());
  const unassigned = days.filter((d) => !isAssignedWeekday(d.day.weekday));

  useFocusEffect(
    useCallback(() => {
      (async () => {
        const list = await listRoutineDays(db, { includeUnassigned: true });
        const full = await Promise.all(list.map((d) => getRoutineDayById(db, d.id)));
        setDays(full.filter((d): d is RoutineDayWithExercises => d != null));
      })().catch((err) => console.warn('No se pudo cargar la rutina', err));
    }, [db])
  );

  return (
    <ThemedView style={styles.fill}>
      <ThemedStackScreen options={{ title: 'Mi rutina' }} />
      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: Spacing.six + restBarSpace }]}>
        <ThemedText themeColor="textSecondary">
          Tu semana: los días con rutina son los que entrenas. Toca un día para cambiar sus ejercicios, series, repeticiones y descansos, o para moverlo a otro día.
        </ThemedText>

        {MONDAY_FIRST.map((weekday) => {
          const found = days.find((d) => d.day.weekday === weekday);
          if (!found) {
            return (
              <View key={`rest-${weekday}`} style={[styles.restRow, { borderColor: theme.border }]}>
                <Ionicons name="bed-outline" size={18} color={theme.textSecondary} />
                <ThemedText type="small" style={{ fontWeight: '700', color: weekday === todayWd ? theme.primary : theme.textSecondary }}>
                  {WEEKDAY_LABELS_ES[weekday].toUpperCase()}
                  {weekday === todayWd ? ' · HOY' : ''}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary" style={{ flex: 1, textAlign: 'right' }}>
                  Descanso
                </ThemedText>
              </View>
            );
          }
          return <DayCard key={found.day.id} data={found} isToday={found.day.weekday === todayWd} onPress={() => router.push(`/rutina/${found.day.id}`)} />;
        })}

        {unassigned.length > 0 && (
          <>
            <ThemedText type="smallBold" style={{ marginTop: Spacing.two }}>
              Guardadas sin día
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              No forman parte de tu semana. Tócala y elige un día para volver a usarla.
            </ThemedText>
            {unassigned.map((d) => (
              <DayCard key={d.day.id} data={d} isToday={false} onPress={() => router.push(`/rutina/${d.day.id}`)} />
            ))}
          </>
        )}

        <View style={[styles.note, theme.tarjeta]}>
          <Ionicons name="information-circle-outline" size={18} color={theme.textSecondary} />
          <ThemedText type="small" themeColor="textSecondary" style={{ flex: 1 }}>
            Los cambios valen desde tu próximo entrenamiento. Lo que ya has registrado no se toca.
          </ThemedText>
        </View>
      </ScrollView>
    </ThemedView>
  );
}

/** One routine in Mi rutina: its day (or "SIN DÍA"), title, size and muscle groups. */
function DayCard({ data, isToday, onPress }: { data: RoutineDayWithExercises; isToday: boolean; onPress: () => void }) {
  const theme = useTheme();
  const { day, exercises } = data;
  const sets = exercises.reduce((sum, re) => sum + re.targetSets, 0);
  const groups = [...new Set(exercises.map((re) => re.exercise.muscleGroup.split(/ \(| \/ /)[0]))];
  const label = isAssignedWeekday(day.weekday) ? WEEKDAY_LABELS_ES[day.weekday].toUpperCase() : 'SIN DÍA';
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        theme.tarjetaChica,
        {
          borderColor: isToday ? theme.primary : 'transparent',
          opacity: pressed ? 0.75 : 1,
        },
        // Revista dibuja sus baldosas sin margen lateral (pegadas al filete): con el borde de «hoy»
        // el texto quedaría tocando la línea.
        isToday && theme.tarjetaChica.paddingHorizontal === 0 && { paddingHorizontal: Spacing.three },
      ]}>
      <View style={styles.cardTop}>
        <ThemedText type="small" style={{ color: isToday ? theme.primary : theme.textSecondary, fontWeight: '700' }}>
          {label}
          {isToday ? ' · HOY' : ''}
        </ThemedText>
        <Ionicons name="create-outline" size={18} color={theme.textSecondary} />
      </View>
      <ThemedText type="smallBold" style={styles.dayTitle}>
        {day.title}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {exercises.length} ejercicios · {sets} series
        {day.cardioType ? ` · ${CARDIO_LABEL[day.cardioType] ?? 'cardio'}` : ''}
      </ThemedText>
      <View style={styles.chips}>
        {groups.slice(0, 5).map((g) => (
          <View key={g} style={[styles.chip, { backgroundColor: theme.backgroundSelected }]}>
            <ThemedText type="small">{g}</ThemedText>
          </View>
        ))}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  scroll: { padding: Spacing.four, gap: Spacing.three, paddingBottom: Spacing.six },
  card: { borderRadius: Spacing.four, padding: Spacing.three + 2, gap: 4, borderWidth: 1.5 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  dayTitle: { fontSize: 18, lineHeight: 24 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: Spacing.two },
  chip: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999 },
  restRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three + 2,
    paddingVertical: Spacing.two + 2,
    borderRadius: Spacing.four,
    borderWidth: StyleSheet.hairlineWidth,
    borderStyle: 'dashed',
  },
  note: { flexDirection: 'row', gap: Spacing.two, padding: Spacing.three, borderRadius: Spacing.three, alignItems: 'center' },
});
