/**
 * La cabecera de Historial, Progreso y Cuerpo: una flecha para volver al Inicio y el título grande
 * con la letra del diseño. Ya no hay barra de abajo: el Inicio es el centro y estas pantallas se
 * abren desde él (el botón atrás del móvil también vuelve). Una página que cuelga de otra (Tus
 * ejercicios, desde Progreso) pone el nombre de esa en la flecha.
 */
import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { Pressable, StyleSheet, View, type StyleProp, type TextStyle } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';

export function CabeceraSeccion({
  titulo,
  estiloTitulo,
  volverA = 'Inicio',
  destino = '/',
}: {
  titulo: string;
  estiloTitulo?: StyleProp<TextStyle>;
  /** The page the arrow goes back to, and where it goes when nothing is behind. */
  volverA?: string;
  destino?: Href;
}) {
  const theme = useTheme();
  const router = useRouter();
  const id = theme.diseno.id;
  const recto = id === 'suizo' || id === 'revista';

  // Si se abrió directamente (sin nada detrás), vuelve a esa página nueva en vez de cerrar la app.
  const volver = () => (router.canGoBack() ? router.back() : router.replace(destino));

  return (
    <View style={styles.cabecera}>
      <Pressable
        onPress={volver}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel={volverA === 'Inicio' ? 'Volver al inicio' : `Volver a ${volverA}`}
        style={({ pressed }) => [
          styles.volver,
          recto
            ? { borderRadius: 0, borderWidth: id === 'revista' ? 2 : 0, borderColor: theme.text, paddingHorizontal: id === 'suizo' ? 0 : 8 }
            : { backgroundColor: id === 'neon' ? 'transparent' : theme.backgroundElement, borderWidth: id === 'neon' ? 1 : 0, borderColor: theme.border },
          { opacity: pressed ? 0.6 : 1 },
        ]}>
        <Ionicons name="chevron-back" size={20} color={theme.text} />
        <ThemedText type="small" style={{ fontWeight: '700', textTransform: id === 'revista' ? 'uppercase' : 'none' }}>
          {volverA}
        </ThemedText>
      </Pressable>
      <ThemedText type="title" style={estiloTitulo} accessibilityRole="header">
        {titulo}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  cabecera: { gap: 6, alignItems: 'flex-start' },
  volver: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    height: 36,
    paddingLeft: 6,
    paddingRight: 12,
    borderRadius: 18,
  },
});
