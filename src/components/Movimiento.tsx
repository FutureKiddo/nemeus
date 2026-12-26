/**
 * El movimiento de la app: cada bloque entra subiendo un poco y apareciendo (escalonado por su
 * orden), y lo que se pulsa se hunde y vuelve con un muelle. Con «Reducir movimiento» del sistema
 * las entradas no viajan (Reanimated lo respeta con ReduceMotion.System).
 */
import * as Haptics from 'expo-haptics';
import type { ReactNode } from 'react';
import { Platform, Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { sonar, type SonidoUi } from '@/utils/sonidosUi';

/**
 * Solo en la vista previa web de desarrollo: `window.__ritmoAnimaciones = 10` (lo pone el guion de
 * fotogramas antes de cargar) alarga todas las animaciones para fotografiarlas paso a paso.
 */
export const RITMO: number =
  __DEV__ && Platform.OS === 'web' && typeof window !== 'undefined' ? Number((window as { __ritmoAnimaciones?: number }).__ritmoAnimaciones) || 1 : 1;
/** Una duración en ms, al ritmo de las pruebas (1 en el móvil). */
export const ms = (x: number) => x * RITMO;

/** El escalón entre un bloque y el siguiente. */
export const ESCALON_MS = 60;

export function Entrada({
  orden = 0,
  children,
  style,
  duracion = 440,
}: {
  orden?: number;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  duracion?: number;
}) {
  return (
    <Animated.View
      entering={(Platform.OS === 'web'
        ? FadeInDown.duration(ms(duracion))
        : FadeInDown.duration(duracion).easing(Easing.out(Easing.cubic))
      )
        .delay(ms(Math.min(orden, 12) * ESCALON_MS))
        .reduceMotion(ReduceMotion.System)}
      style={style}>
      {children}
    </Animated.View>
  );
}

const PressableAnimado = Animated.createAnimatedComponent(Pressable);

type PulsableProps = Omit<PressableProps, 'style'> & {
  style?: StyleProp<ViewStyle>;
  /** Cuánto se hunde (1 = nada). */
  hundir?: number;
  /** Una vibración corta al pulsar (en el móvil). */
  vibrar?: boolean;
  sonido?: SonidoUi;
};

export function Pulsable({ style, hundir = 0.96, vibrar = true, sonido, onPress, onPressIn, onPressOut, children, ...rest }: PulsableProps) {
  const escala = useSharedValue(1);
  const animado = useAnimatedStyle(() => ({ transform: [{ scale: escala.get() }] }));
  return (
    <PressableAnimado
      {...rest}
      onPressIn={(e) => {
        escala.set(withTiming(hundir, { duration: ms(90), easing: Easing.out(Easing.quad) }));
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        escala.set(RITMO === 1 ? withSpring(1, { damping: 13, stiffness: 280, mass: 0.6 }) : withTiming(1, { duration: ms(260) }));
        onPressOut?.(e);
      }}
      onPress={(e) => {
        if (vibrar && Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
        if (sonido) sonar(sonido);
        onPress?.(e);
      }}
      style={[style, animado]}>
      {children}
    </PressableAnimado>
  );
}
