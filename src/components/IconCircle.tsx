import { Ionicons } from '@expo/vector-icons';
import { View, type StyleProp, type ViewStyle } from 'react-native';

/** A vector icon centred in a soft-coloured circle — the app's big "hero" icons. */
export function IconCircle({
  name,
  color,
  background,
  size = 56,
  style,
}: {
  name: keyof typeof Ionicons.glyphMap;
  color: string;
  background: string;
  size?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: background,
          alignItems: 'center',
          justifyContent: 'center',
        },
        style,
      ]}>
      <Ionicons name={name} size={Math.round(size * 0.5)} color={color} />
    </View>
  );
}
