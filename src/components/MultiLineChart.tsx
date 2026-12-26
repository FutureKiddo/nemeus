import { Fragment } from 'react';
import Svg, { Polyline, Circle } from 'react-native-svg';
import { View } from 'react-native';

export interface MultiLineSeries {
  label: string;
  color: string;
  // One entry per date in chronological order; null where that date has no reading for this field.
  values: (number | null)[];
}

interface MultiLineChartProps {
  series: MultiLineSeries[];
  height?: number;
}

const VIEW_WIDTH = 100;
const VIEW_HEIGHT = 50;
const PADDING = 4;

/**
 * Each series is normalized against its own min/max, not a shared scale — cintura and brazo
 * live on completely different cm ranges, and a shared scale would flatten whichever one
 * varies least. The point is to compare trends (going up/down/flat), not absolute magnitude.
 */
export function MultiLineChart({ series, height = 90 }: MultiLineChartProps) {
  const n = series[0]?.values.length ?? 0;
  if (n === 0) return null;

  return (
    <View style={{ height, width: '100%' }}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`} preserveAspectRatio="none">
        {series.map((s) => {
          const present = s.values
            .map((v, i) => (v == null ? null : { i, v }))
            .filter((p): p is { i: number; v: number } => p !== null);
          if (present.length < 2) return null;

          const min = Math.min(...present.map((p) => p.v));
          const max = Math.max(...present.map((p) => p.v));
          const range = max - min || 1;

          const points = present.map((p) => ({
            x: n > 1 ? (p.i / (n - 1)) * VIEW_WIDTH : VIEW_WIDTH / 2,
            y: PADDING + (VIEW_HEIGHT - PADDING * 2) * (1 - (p.v - min) / range),
          }));

          return (
            <Fragment key={s.label}>
              <Polyline
                points={points.map((p) => `${p.x},${p.y}`).join(' ')}
                fill="none"
                stroke={s.color}
                strokeWidth={1.8}
              />
              <Circle cx={points[points.length - 1].x} cy={points[points.length - 1].y} r={2} fill={s.color} />
            </Fragment>
          );
        })}
      </Svg>
    </View>
  );
}
