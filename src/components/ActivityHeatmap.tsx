import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { addDays, MONTH_NAMES_ES, parseISODate } from '@/utils/dates';

const WEEKS = 26;
const GAP = 3;
const ROW_LABELS = ['L', '', 'X', '', 'V', '', 'D'];

/** Working sets in a day → colour level 0–4. */
function level(sets: number): number {
  if (sets <= 0) return 0;
  if (sets < 10) return 1;
  if (sets < 18) return 2;
  if (sets < 25) return 3;
  return 4;
}

/**
 * The last six months as a grid of days (columns = weeks, Monday on top), darker the more sets
 * that day — training gaps and good streaks are visible at a glance.
 */
export function ActivityHeatmap({ counts, today }: { counts: Map<string, number>; today: string }) {
  const theme = useTheme();
  const [width, setWidth] = useState(0);

  // Monday of the current week, then WEEKS-1 weeks back.
  const wd = parseISODate(today).getDay();
  const thisMonday = addDays(today, -((wd + 6) % 7));
  const firstMonday = addDays(thisMonday, -7 * (WEEKS - 1));

  const labelWidth = 14;
  const cell = width > 0 ? Math.floor((width - labelWidth - GAP * WEEKS) / WEEKS) : 0;
  const shades = [theme.backgroundSelected, `${theme.primary}55`, `${theme.primary}8C`, `${theme.primary}C4`, theme.primary];

  let activeDays = 0;
  let totalSets = 0;
  const columns: { monday: string; days: { date: string; sets: number; future: boolean }[] }[] = [];
  for (let w = 0; w < WEEKS; w++) {
    const monday = addDays(firstMonday, 7 * w);
    const days = [];
    for (let d = 0; d < 7; d++) {
      const date = addDays(monday, d);
      const sets = counts.get(date) ?? 0;
      if (date <= today && sets > 0) {
        activeDays += 1;
        totalSets += sets;
      }
      days.push({ date, sets, future: date > today });
    }
    columns.push({ monday, days });
  }

  return (
    <View style={{ gap: Spacing.two }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {cell > 0 && (
        <>
          <View style={[styles.monthsRow, { marginLeft: labelWidth + GAP }]}>
            {columns.map((c) => {
              const day = parseISODate(c.monday).getDate();
              // A label only on the week where a month begins.
              const showMonth = day <= 7;
              return (
                <View key={c.monday} style={{ width: cell + GAP }}>
                  {showMonth && (
                    <ThemedText type="small" themeColor="textSecondary" style={styles.monthLabel} numberOfLines={1}>
                      {MONTH_NAMES_ES[parseISODate(c.monday).getMonth()].slice(0, 3)}
                    </ThemedText>
                  )}
                </View>
              );
            })}
          </View>
          <View style={styles.grid}>
            <View style={{ width: labelWidth, gap: GAP }}>
              {ROW_LABELS.map((l, i) => (
                <ThemedText
                  key={i}
                  type="small"
                  themeColor="textSecondary"
                  style={[styles.rowLabel, { height: cell, lineHeight: cell }]}>
                  {l}
                </ThemedText>
              ))}
            </View>
            {columns.map((c) => (
              <View key={c.monday} style={{ gap: GAP, marginLeft: GAP }}>
                {c.days.map((d) => (
                  <View
                    key={d.date}
                    style={{
                      width: cell,
                      height: cell,
                      borderRadius: Math.max(2, cell / 4),
                      backgroundColor: d.future ? 'transparent' : shades[level(d.sets)],
                      borderWidth: d.date === today ? 1.5 : 0,
                      borderColor: theme.text,
                    }}
                  />
                ))}
              </View>
            ))}
          </View>
          <View style={styles.footer}>
            <ThemedText type="small" style={{ flex: 1, fontWeight: '600' }} numberOfLines={1}>
              {activeDays} días · {totalSets} series
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary" style={styles.legendText}>
              Menos
            </ThemedText>
            {shades.map((s) => (
              <View key={s} style={[styles.legendCell, { backgroundColor: s }]} />
            ))}
            <ThemedText type="small" themeColor="textSecondary" style={styles.legendText}>
              Más
            </ThemedText>
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  monthsRow: { flexDirection: 'row' },
  monthLabel: { fontSize: 11, lineHeight: 14, width: 40 },
  grid: { flexDirection: 'row' },
  rowLabel: { fontSize: 10, textAlign: 'center' },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  legendCell: { width: 10, height: 10, borderRadius: 3 },
  legendText: { fontSize: 12, lineHeight: 16 },
});
