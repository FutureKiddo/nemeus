import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { LineChart } from '@/components/LineChart';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { fmtKg, type ExerciseProgress } from '@/utils/progresoEjercicios';

/** One exercise on «Tus ejercicios»: its weight line, where it is now and where it's heading. */
export function TarjetaProgresoEjercicio({ item }: { item: ExerciseProgress }) {
  const theme = useTheme();
  const router = useRouter();
  return (
    <Pressable onPress={() => router.push(`/exercise/${item.key}`)} style={[styles.card, theme.tarjeta]}>
      <View style={styles.cabecera}>
        <ThemedText type="smallBold">{item.name}</ThemedText>
        <Ionicons name="chevron-forward" size={16} color={theme.textSecondary} />
      </View>
      <View style={styles.cuerpo}>
        <View style={styles.grafica}>
          <LineChart values={item.values} color={theme.primary} />
        </View>
        <View style={styles.cifras}>
          <ThemedText type="subtitle" style={styles.peso}>
            {fmtKg(item.lastWeight)} kg
          </ThemedText>
          {item.deltaFromFirst !== 0 && (
            <ThemedText type="small" themeColor={item.deltaFromFirst > 0 ? 'success' : 'textSecondary'}>
              {item.deltaFromFirst > 0 ? '+' : ''}
              {fmtKg(item.deltaFromFirst)} kg
            </ThemedText>
          )}
        </View>
      </View>
      {item.projected != null && (
        <ThemedText type="small" themeColor="textSecondary">
          A este ritmo, en ~4 sesiones podrías estar en {fmtKg(item.projected)}
          {'\u00A0'}kg
        </ThemedText>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: Spacing.three, padding: Spacing.three, gap: Spacing.two },
  cabecera: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cuerpo: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  grafica: { flex: 1 },
  cifras: { alignItems: 'flex-end', minWidth: 70 },
  peso: { fontSize: 20, lineHeight: 24 },
});
