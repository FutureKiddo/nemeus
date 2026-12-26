import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import type { MuscleLastTrained } from '@/db/queries';
import { useTheme } from '@/hooks/use-theme';
import { daysBetweenISO } from '@/utils/dates';
import { shortMuscleGroup } from '@/utils/muscles';

type State = 'fatigado' | 'recuperando' | 'listo';

/** A muscle needs ~48–72 h after a hard session; with dates only, that's 0–1 / 2 / 3+ days. */
function stateFor(days: number): State {
  if (days <= 1) return 'fatigado';
  if (days === 2) return 'recuperando';
  return 'listo';
}

function ago(days: number): string {
  if (days <= 0) return 'hoy';
  if (days === 1) return 'ayer';
  return `hace ${days} días`;
}

const LABEL: Record<State, string> = { fatigado: 'Fatigado', recuperando: 'Recuperando', listo: 'Listo' };

/** How rested each muscle group is, from the last day it was trained. Most tired first. */
export function MuscleRecoveryCard({ rows, today }: { rows: MuscleLastTrained[]; today: string }) {
  const theme = useTheme();
  const color: Record<State, string> = { fatigado: theme.danger, recuperando: theme.warning, listo: theme.success };

  // Groups sharing a short label ("Bíceps" and "Bíceps / antebrazo") keep the most recent day.
  const byLabel = new Map<string, MuscleLastTrained>();
  for (const r of rows) {
    const label = shortMuscleGroup(r.muscleGroup);
    const prev = byLabel.get(label);
    if (!prev || r.lastDate > prev.lastDate) byLabel.set(label, { ...r, muscleGroup: label });
  }
  const list = [...byLabel.values()]
    .map((r) => ({ ...r, days: Math.max(0, daysBetweenISO(r.lastDate, today)) }))
    .sort((a, b) => a.days - b.days || a.muscleGroup.localeCompare(b.muscleGroup));

  if (list.length === 0) return null;
  const ready = list.filter((r) => stateFor(r.days) === 'listo').length;

  return (
    <View style={{ gap: Spacing.two }}>
      <View style={styles.legend}>
        {(['fatigado', 'recuperando', 'listo'] as State[]).map((s) => (
          <View key={s} style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: color[s] }]} />
            <ThemedText type="small" themeColor="textSecondary" style={styles.small}>
              {LABEL[s]}
            </ThemedText>
          </View>
        ))}
      </View>
      {list.map((r) => {
        const s = stateFor(r.days);
        return (
          <View key={r.muscleGroup} style={styles.row}>
            <View style={[styles.dot, { backgroundColor: color[s] }]} />
            <ThemedText type="small" style={styles.name} numberOfLines={1}>
              {r.muscleGroup}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary" style={styles.small}>
              {ago(r.days)} · {r.sets} {r.sets === 1 ? 'serie' : 'series'}
            </ThemedText>
            <View style={[styles.chip, { backgroundColor: `${color[s]}26` }]}>
              <ThemedText type="small" style={[styles.chipText, { color: color[s] }]}>
                {LABEL[s]}
              </ThemedText>
            </View>
          </View>
        );
      })}
      <ThemedText type="small" themeColor="textSecondary" style={styles.small}>
        {ready === list.length
          ? 'Todo descansado: buen momento para apretar.'
          : `${ready} de ${list.length} grupos listos. Un músculo suele necesitar 2–3 días entre sesiones duras.`}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  legend: { flexDirection: 'row', gap: Spacing.three },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingVertical: 3 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  name: { flex: 1, fontWeight: '600' },
  small: { fontSize: 12, lineHeight: 16 },
  chip: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, minWidth: 84, alignItems: 'center' },
  chipText: { fontSize: 11, lineHeight: 15, fontWeight: '700' },
});
