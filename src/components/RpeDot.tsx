import { View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { RPE_COLOR, RPE_OPTIONS } from '@/constants/rpe';
import type { Rpe } from '@/db/types';

/** How hard a set felt, as a small coloured dot (green = easy … red = near failure). */
export function RpeDot({ rpe, size = 8 }: { rpe: Rpe; size?: number }) {
  const label = RPE_OPTIONS.find((o) => o.value === rpe)?.label ?? rpe;
  return (
    <View
      accessibilityLabel={`Esfuerzo: ${label}`}
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: RPE_COLOR[rpe] }}
    />
  );
}

/** The four dots with their names, so a list of dots can be read at a glance. */
export function RpeLegend() {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 4 }}>
      {RPE_OPTIONS.map((o) => (
        <View key={o.value} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <RpeDot rpe={o.value} />
          <ThemedText type="small" themeColor="textSecondary" style={{ fontSize: 12, lineHeight: 16 }}>
            {o.label}
          </ThemedText>
        </View>
      ))}
    </View>
  );
}
