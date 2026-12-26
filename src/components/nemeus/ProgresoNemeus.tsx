import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';

import { Entrada, Pulsable } from '@/components/Movimiento';
import { ThemedText } from '@/components/themed-text';
import { sobre } from '@/constants/disenos';
import { useTheme } from '@/hooks/use-theme';

const kilos = (n: number) => Math.round(n).toLocaleString('es-ES');

/**
 * El bento de arriba de «Tu progreso» en Nemeus: las semanas seguidas cumpliendo el plan en brasa,
 * el volumen de los últimos 7 días contra los 7 anteriores y los récords del último mes.
 */
export function BentoProgresoNemeus({
  semanas,
  volumen,
  volumenAntes,
  records,
  onRecords,
}: {
  semanas: number;
  volumen: number;
  volumenAntes: number;
  records: number;
  onRecords?: () => void;
}) {
  const theme = useTheme();
  const brasa = theme.boton.backgroundColor as string;
  const tinta = sobre(brasa);
  const suave = tinta === '#FFFFFF' ? 'rgba(255,255,255,0.72)' : 'rgba(0,0,0,0.66)';
  const cambio = volumenAntes > 0 ? Math.round(((volumen - volumenAntes) / volumenAntes) * 100) : null;
  const titulo = theme.diseno.fuentes.titulo;

  return (
    <View style={styles.bento}>
      <Entrada orden={1} style={[styles.grande, { backgroundColor: brasa }]}>
        <ThemedText style={[styles.etiqueta, { color: suave }]}>Cumpliendo el plan</ThemedText>
        <View style={styles.fila}>
          <ThemedText style={[styles.cifraGrande, { color: tinta, fontFamily: titulo }]}>{semanas}</ThemedText>
          <ThemedText style={[styles.unidadGrande, { color: tinta, fontFamily: titulo }]}>
            {semanas === 1 ? 'SEMANA SEGUIDA' : 'SEMANAS SEGUIDAS'}
          </ThemedText>
        </View>
        <ThemedText style={[styles.nota, { color: suave }]}>
          {semanas === 0
            ? 'Completa los días de esta semana y empieza la racha.'
            : 'Todos los días de entreno hechos (o marcados) cada semana.'}
        </ThemedText>
      </Entrada>

      <View style={styles.dos}>
        <Entrada orden={2} style={[styles.chica, { backgroundColor: theme.backgroundElement }]}>
          <ThemedText type="small" themeColor="textSecondary">
            Volumen, 7 días
          </ThemedText>
          <ThemedText style={[styles.cifra, { fontFamily: titulo }]} numberOfLines={1} adjustsFontSizeToFit>
            {kilos(volumen)}
            <ThemedText style={[styles.unidad, { fontFamily: titulo }]}> KG</ThemedText>
          </ThemedText>
          {cambio != null && (
            <View style={styles.fila}>
              <Ionicons
                name={cambio >= 0 ? 'trending-up' : 'trending-down'}
                size={15}
                color={cambio >= 0 ? theme.success : theme.textSecondary}
              />
              <ThemedText type="smallBold" style={{ color: cambio >= 0 ? theme.success : theme.textSecondary }}>
                {cambio >= 0 ? '+' : ''}
                {cambio} % vs. anterior
              </ThemedText>
            </View>
          )}
        </Entrada>

        <Entrada orden={3} style={styles.flex}>
          <Pulsable
            onPress={onRecords}
            disabled={!onRecords}
            accessibilityRole="button"
            accessibilityLabel={`${records} récords en 30 días`}
            style={[styles.chica, styles.flex, { backgroundColor: theme.backgroundElement }]}>
            <ThemedText type="small" themeColor="textSecondary">
              Récords, 30 días
            </ThemedText>
            <View style={styles.fila}>
              <ThemedText style={[styles.cifra, { fontFamily: titulo, color: records > 0 ? brasa : theme.text }]}>
                {records}
              </ThemedText>
              <Ionicons name="trophy" size={20} color={records > 0 ? brasa : theme.textSecondary} />
            </View>
            <ThemedText type="small" themeColor="textSecondary">
              {records === 0 ? 'ninguno aún' : records === 1 ? 'nuevo' : 'nuevos'}
            </ThemedText>
          </Pulsable>
        </Entrada>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bento: { gap: 10, alignSelf: 'stretch' },
  grande: { borderRadius: 26, padding: 20, gap: 4 },
  etiqueta: { fontSize: 15, fontWeight: '600' },
  fila: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  cifraGrande: { fontSize: 64, lineHeight: 64, letterSpacing: -2 },
  unidadGrande: { fontSize: 18, lineHeight: 20, flexShrink: 1 },
  nota: { fontSize: 14, lineHeight: 19, marginTop: 4 },
  dos: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
  chica: { flex: 1, borderRadius: 22, padding: 16, gap: 4 },
  cifra: { fontSize: 32, lineHeight: 36, letterSpacing: -1 },
  unidad: { fontSize: 15, letterSpacing: 0 },
});
