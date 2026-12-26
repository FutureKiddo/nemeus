import { Circle, Polyline } from 'react-native-svg';
import Svg from 'react-native-svg';
import { View } from 'react-native';

interface LineChartProps {
  values: number[];
  color: string;
  height?: number;
}

const VIEW_WIDTH = 100;
const VIEW_HEIGHT = 36;
const PADDING = 4;

export function LineChart({ values, color, height = 56 }: LineChartProps) {
  if (values.length === 0) return null;

  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;

  const points = values.map((v, i) => {
    const x = values.length > 1 ? (i / (values.length - 1)) * VIEW_WIDTH : VIEW_WIDTH / 2;
    const y = PADDING + (VIEW_HEIGHT - PADDING * 2) * (1 - (v - min) / range);
    return { x, y };
  });

  const polylinePoints = points.map((p) => `${p.x},${p.y}`).join(' ');

  return (
    <View style={{ height, width: '100%' }}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`} preserveAspectRatio="none">
        <Polyline points={polylinePoints} fill="none" stroke={color} strokeWidth={1.8} />
        {points.map((p, i) => (
          <Circle key={i} cx={p.x} cy={p.y} r={i === points.length - 1 ? 2.2 : 1.2} fill={color} />
        ))}
      </Svg>
    </View>
  );
}
