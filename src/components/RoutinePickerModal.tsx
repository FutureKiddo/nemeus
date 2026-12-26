import { Ionicons } from '@expo/vector-icons';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { listRoutineDays } from '@/db/queries';
import type { RoutineDay } from '@/db/types';
import { useTheme } from '@/hooks/use-theme';
import { todayISO, WEEKDAY_LABELS_ES, weekdayOf } from '@/utils/dates';

type DayRow = RoutineDay & { exerciseCount: number; setCount: number };

interface RoutinePickerModalProps {
  visible: boolean;
  /** The date the choice is for — its own weekday's routine is labelled "la de hoy". */
  date: string;
  currentRoutineDayId: number | null;
  title?: string;
  subtitle?: string;
  onPick: (routineDayId: number) => void;
  onClose: () => void;
}

/** Bottom sheet to choose which day of the plan to train on a date (swap days, train on a weekend…). */
export function RoutinePickerModal({ visible, date, currentRoutineDayId, title, subtitle, onPick, onClose }: RoutinePickerModalProps) {
  const db = useSQLiteContext();
  const theme = useTheme();
  const [days, setDays] = useState<DayRow[]>([]);
  const scheduledWeekday = weekdayOf(date);

  useEffect(() => {
    // Routines kept without a day can be done too; they go after the weekly plan.
    if (visible)
      listRoutineDays(db, { includeUnassigned: true })
        .then((list) => setDays([...list.filter((d) => d.weekday >= 0), ...list.filter((d) => d.weekday < 0)]))
        .catch(() => setDays([]));
  }, [db, visible]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={[styles.sheet, { backgroundColor: theme.background, borderColor: theme.border }]}>
          <View style={[styles.handle, { backgroundColor: theme.border }]} />
          <ThemedText type="smallBold" style={styles.title}>
            {title ?? '¿Qué rutina vas a hacer?'}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {subtitle ?? 'Tus series se guardan en el día de hoy, aunque la rutina sea de otro día.'}
          </ThemedText>
          <ScrollView style={styles.list} contentContainerStyle={{ gap: Spacing.two }}>
            {days.map((d) => {
              const selected = d.id === currentRoutineDayId;
              const scheduled = d.weekday === scheduledWeekday;
              const assigned = d.weekday >= 0;
              return (
                <Pressable
                  key={d.id}
                  onPress={() => onPick(d.id)}
                  style={({ pressed }) => [
                    styles.option,
                    {
                      backgroundColor: selected ? theme.primarySoft : theme.backgroundElement,
                      borderColor: selected ? theme.primary : 'transparent',
                      opacity: pressed ? 0.7 : 1,
                    },
                  ]}>
                  <View style={[styles.dayBadge, { backgroundColor: selected ? theme.primary : theme.backgroundSelected }]}>
                    <ThemedText type="smallBold" style={{ color: selected ? theme.background : theme.text }}>
                      {assigned ? WEEKDAY_LABELS_ES[d.weekday].slice(0, 2) : '·'}
                    </ThemedText>
                  </View>
                  <View style={{ flex: 1 }}>
                    <ThemedText type="smallBold">{d.title}</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      {assigned ? WEEKDAY_LABELS_ES[d.weekday] : 'Guardada sin día'}
                      {scheduled ? (date === todayISO() ? ' · la de hoy' : ' · la de ese día') : ''} · {d.exerciseCount} ejercicios · {d.setCount} series
                    </ThemedText>
                  </View>
                  {selected && <Ionicons name="checkmark-circle" size={22} color={theme.primary} />}
                </Pressable>
              );
            })}
          </ScrollView>
          <Pressable onPress={onClose} style={styles.cancel} hitSlop={8}>
            <ThemedText type="smallBold" themeColor="textSecondary">
              Cancelar
            </ThemedText>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: {
    borderTopLeftRadius: Spacing.four,
    borderTopRightRadius: Spacing.four,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.four,
    paddingTop: Spacing.two,
    gap: Spacing.two,
    maxHeight: '85%',
  },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, marginBottom: Spacing.two },
  title: { fontSize: 18, lineHeight: 24 },
  list: { marginTop: Spacing.two },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: Spacing.three,
    borderWidth: 1.5,
  },
  dayBadge: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  cancel: { alignItems: 'center', paddingVertical: Spacing.three },
});
