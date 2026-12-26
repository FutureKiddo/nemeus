import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CabeceraSeccion } from '@/components/CabeceraSeccion';
import { useRestBarSpace } from '@/components/RestTimerBar';
import { TarjetaProgresoEjercicio } from '@/components/TarjetaProgresoEjercicio';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { cargarProgresoEjercicios, type ExerciseProgress } from '@/utils/progresoEjercicios';

/**
 * «Tus ejercicios»: how the weight of each exercise of the routine has moved. It used to be the end
 * of Progreso, which made that page very long; now Progreso has one card that opens this, and here
 * every exercise with history fits (Progreso only had room for 8).
 */
export default function EjerciciosScreen() {
  const db = useSQLiteContext();
  const theme = useTheme();
  const restBarSpace = useRestBarSpace();
  const [items, setItems] = useState<ExerciseProgress[] | null>(null);

  useFocusEffect(
    useCallback(() => {
      cargarProgresoEjercicios(db)
        .then(({ items }) => setItems(items))
        .catch((err) => {
          console.warn('No se pudo cargar Tus ejercicios', err);
          setItems([]);
        });
    }, [db])
  );

  return (
    <ThemedView style={styles.fill}>
      <SafeAreaView style={styles.fill} edges={['top']}>
        <ScrollView
          contentContainerStyle={[styles.scroll, { paddingBottom: Spacing.six + restBarSpace }]}
          showsVerticalScrollIndicator={false}>
          <CabeceraSeccion titulo="Tus ejercicios" volverA="Progreso" destino="/progreso" estiloTitulo={styles.title} />

          {items == null ? (
            <View style={styles.cargando}>
              <ActivityIndicator color={theme.primary} />
            </View>
          ) : items.length === 0 ? (
            <View style={[styles.vacio, theme.tarjeta]}>
              <ThemedText type="smallBold" style={{ marginBottom: 4 }}>
                Todavía no hay datos
              </ThemedText>
              <ThemedText themeColor="textSecondary">
                En cuanto completes tus primeras series de los ejercicios de tu rutina, verás aquí cómo evoluciona su peso.
              </ThemedText>
            </View>
          ) : (
            <>
              <ThemedText type="small" themeColor="textSecondary">
                El peso más alto de cada sesión, en las últimas 12. Toca uno para ver todo su historial.
              </ThemedText>
              {items.map((item) => (
                <TarjetaProgresoEjercicio key={item.key} item={item} />
              ))}
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  scroll: { padding: Spacing.four, gap: Spacing.three },
  title: { fontSize: 30, lineHeight: 36, marginBottom: Spacing.two },
  cargando: { paddingVertical: Spacing.six, alignItems: 'center' },
  vacio: { borderRadius: Spacing.three, padding: Spacing.four },
});
