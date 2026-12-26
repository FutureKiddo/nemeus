/** El glifo de Nemeus: la cara del león con su melena de ocho rayos (el de la familia de Elysium). */
import Svg, { Circle, Path } from 'react-native-svg';

export function GlifoNemeus({ size = 22, color }: { size?: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <Circle cx={12} cy={12} r={4.8} />
      <Path d="M19 12h3M16.95 16.95l2.12 2.12M12 19v3M7.05 16.95l-2.12 2.12M5 12H2M7.05 7.05 4.93 4.93M12 5V2M16.95 7.05l2.12-2.12" />
      <Path d="M10.6 13.2 12 14.4l1.4-1.2" />
    </Svg>
  );
}
