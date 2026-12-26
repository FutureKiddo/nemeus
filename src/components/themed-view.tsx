import { View, type ViewProps } from 'react-native';

import { ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type ThemedViewProps = ViewProps & {
  lightColor?: string;
  darkColor?: string;
  type?: ThemeColor;
};

export function ThemedView({ style, lightColor, darkColor, type, ...otherProps }: ThemedViewProps) {
  const theme = useTheme();

  // Sin tipo: el fondo del diseño (en Y2K, el degradado plateado).
  return <View style={[type ? { backgroundColor: theme[type] } : theme.fondo, style]} {...otherProps} />;
}
