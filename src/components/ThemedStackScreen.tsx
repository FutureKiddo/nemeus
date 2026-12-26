import { Stack } from 'expo-router';
import type { ComponentProps } from 'react';

import { tituloCabecera } from '@/constants/disenos';
import { useTheme } from '@/hooks/use-theme';

type ScreenOptions = Exclude<NonNullable<ComponentProps<typeof Stack.Screen>['options']>, (...args: never[]) => unknown>;

/**
 * `<Stack.Screen>` with the header in the current theme's colours. The root layout's
 * `screenOptions` are only applied when a screen first mounts, so after switching light/dark
 * (or when the saved theme loads after the system one) headers kept the old colours — a black
 * header on a light screen. Options set from inside the screen do update live.
 */
export function ThemedStackScreen({ options }: { options?: ScreenOptions }) {
  const theme = useTheme();
  return (
    <Stack.Screen
      options={{
        headerStyle: { backgroundColor: theme.background },
        headerTintColor: theme.text,
        headerTitleStyle: tituloCabecera(theme.diseno),
        ...options,
      }}
    />
  );
}
