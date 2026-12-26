import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import type { HeatmapDay } from '@/utils/analytics';
import { arcPath, polarToCartesian } from '@/utils/radialMath';

interface CircularCalendarProps {
  days: HeatmapDay[]; // in order, one arc segment per day
  levelColors: [string, string, string, string];
  trackColor: string;
  size?: number;
  /** Thinner ring for the small per-month circles of the year view. */
  strokeWidth?: number;
  /** Index into `days` to mark with a dot just outside the ring (today). */
  markIndex?: number | null;
  markColor?: string;
  /** Shown in the middle of the ring (number of days, month name…). */
  children?: ReactNode;
}

/**
 * A ring of one arc segment per day of a month — day 1 at the top, going clockwise — with
 * optional content in the middle and a dot marking today.
 */
export function CircularCalendar({
  days,
  levelColors,
  trackColor,
  size = 220,
  strokeWidth: strokeOverride,
  markIndex = null,
  markColor,
  children,
}: CircularCalendarProps) {
  const n = days.length;
  const strokeWidth = strokeOverride ?? (n > 100 ? 7 : 16);
  const markRadius = Math.max(3, strokeWidth * 0.28);
  // Leaves room outside the ring for today's dot.
  const outer = markIndex != null ? markRadius * 2 + 3 : 2;
  const cx = size / 2;
  const cy = size / 2;
  const r = size / 2 - strokeWidth / 2 - outer;
  const sliceAngle = 360 / Math.max(n, 1);
  const gap = Math.min(sliceAngle * 0.3, n > 100 ? 0.4 : 4);
  const mark =
    markIndex != null && markIndex >= 0 && markIndex < n
      ? polarToCartesian(cx, cy, r + strokeWidth / 2 + markRadius + 2, (markIndex + 0.5) * sliceAngle)
      : null;

  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <Path d={arcPath(cx, cy, r, 0.01, 359.99)} stroke={trackColor} strokeWidth={strokeWidth} fill="none" />
        {days.map((day, i) => {
          if (day.level === 0) return null;
          const start = i * sliceAngle + gap / 2;
          const end = (i + 1) * sliceAngle - gap / 2;
          if (end <= start) return null;
          return (
            <Path
              key={day.date || i}
              d={arcPath(cx, cy, r, start, end)}
              stroke={levelColors[day.level]}
              strokeWidth={strokeWidth}
              strokeLinecap={n > 100 || strokeWidth < 10 ? 'butt' : 'round'}
              fill="none"
            />
          );
        })}
        {mark && <Circle cx={mark.x} cy={mark.y} r={markRadius} fill={markColor ?? levelColors[3]} />}
      </Svg>
      {children != null && <View style={[StyleSheet.absoluteFill, styles.center]}>{children}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
});
