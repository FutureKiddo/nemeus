import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import type { Workout } from '@/db/types';
import { useTheme } from '@/hooks/use-theme';
import { isPlannedDay } from '@/state/trainingSchedule';
import { addDays, WEEKDAY_SHORT_ES, weekdayOf } from '@/utils/dates';

const EXCUSED = new Set(['enfermedad', 'viaje', 'personal', 'descanso']);

interface WeekStripProps {
  monday: string;
  today: string;
  workouts: Workout[];
  onPressDay?: (date: string) => void;
}

/** Monday→Sunday of the current week: what's done, what's left, where today is. */
export function WeekStrip({ monday, today, workouts, onPressDay }: WeekStripProps) {
  const theme = useTheme();
  const byDate = new Map(workouts.map((w) => [w.date, w]));
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const planned = days.filter(isPlannedDay).length;
  const done = days.filter((d) => byDate.get(d)?.status === 'completed' && byDate.get(d)?.routineDayId != null).length;

  return (
    <View style={[styles.card, theme.tarjeta]}>
      <View style={styles.headerRow}>
        <ThemedText type="smallBold">Esta semana</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {done} de {planned} entrenamientos
        </ThemedText>
      </View>
      <View style={styles.row}>
        {days.map((date) => {
          const wd = weekdayOf(date);
          // A rest day of the plan (not just Saturday/Sunday): dimmed, never "missed".
          const weekend = !isPlannedDay(date);
          const w = byDate.get(date);
          const isToday = date === today;
          const completed = w?.status === 'completed';
          const excused = !!w && EXCUSED.has(w.status);
          const past = date < today;
          const missed = past && !weekend && !w;

          let fill: string = 'transparent';
          let border: string = theme.border;
          let content: React.ReactNode = (
            <ThemedText type="smallBold" style={{ color: weekend ? theme.textSecondary : theme.text }}>
              {Number(date.slice(8))}
            </ThemedText>
          );
          if (completed) {
            fill = theme.success;
            border = theme.success;
            content = <Ionicons name="checkmark" size={18} color={theme.background} />;
          } else if (excused) {
            fill = theme.backgroundSelected;
            border = theme.backgroundSelected;
            content = <Ionicons name="remove" size={16} color={theme.textSecondary} />;
          } else if (w?.status === 'in_progress' && !weekend) {
            border = theme.primary;
          }
          if (isToday && !completed) border = theme.primary;

          return (
            <Pressable
              key={date}
              onPress={onPressDay ? () => onPressDay(date) : undefined}
              disabled={!onPressDay || date > today}
              style={styles.day}
              accessibilityLabel={`${date}${completed ? ', entrenado' : ''}`}>
              <ThemedText
                type="small"
                style={[styles.dayLabel, { color: isToday ? theme.primary : theme.textSecondary }]}>
                {WEEKDAY_SHORT_ES[wd]}
              </ThemedText>
              <View
                style={[
                  styles.circle,
                  {
                    // Revista: cuadrados (como sus esquinas rectas).
                    borderRadius: theme.diseno.id === 'revista' || theme.diseno.id === 'suizo' ? 0 : 19,
                    backgroundColor: fill,
                    borderColor: border,
                    borderWidth: isToday ? 2 : 1.5,
                    opacity: weekend && !completed ? 0.6 : 1,
                  },
                ]}>
                {content}
              </View>
              <View style={[styles.dot, { backgroundColor: missed ? theme.danger : 'transparent' }]} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: Spacing.four, padding: Spacing.three, gap: Spacing.three },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  day: { alignItems: 'center', gap: 6, flex: 1 },
  dayLabel: { fontWeight: '700' },
  circle: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 5, height: 5, borderRadius: 3 },
});
