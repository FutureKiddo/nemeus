import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { Entrada, ms } from '@/components/Movimiento';
import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';

/** Un trozo de la barra de arriba: se llena (de izquierda a derecha) según las series hechas. */
function Tramo({ parte, actual }: { parte: number; actual: boolean }) {
  const theme = useTheme();
  const lleno = useSharedValue(0);
  useEffect(() => {
    lleno.set(withTiming(parte, { duration: ms(520) }));
  }, [parte, lleno]);
  const estilo = useAnimatedStyle(() => ({ width: `${lleno.get() * 100}%` }));
  const fondo = actual && /^#[0-9a-f]{6}$/i.test(theme.primary) ? `${theme.primary}4D` : theme.backgroundElement;
  return (
    <View style={[styles.tramo, { backgroundColor: fondo }]}>
      <Animated.View style={[styles.relleno, { backgroundColor: theme.primary }, estilo]} />
    </View>
  );
}

/** Tamaño del nombre en grande: los nombres largos bajan un poco para no pasar de tres líneas. */
function tamanoNombre(nombre: string): number {
  if (nombre.length <= 12) return 46;
  if (nombre.length <= 20) return 38;
  if (nombre.length <= 30) return 32;
  return 28;
}

/**
 * Cabecera del «Entreno en marcha» de Nemeus: la barra de ejercicios del día, «Ejercicio N de M ·
 * serie X de Y» y el nombre del ejercicio en grande. Solo dibuja; los datos los da la pantalla.
 */
export function CabezaEjercicioNemeus({
  partes,
  actual,
  posicion,
  nombre,
  detalle,
}: {
  /** Cuánto lleva hecho cada ejercicio del día (0–1), en el orden de la rutina; null = sin rutina. */
  partes: number[] | null;
  actual: number;
  posicion: string;
  nombre: string;
  /** Línea pequeña bajo el nombre (músculo · objetivo). */
  detalle?: string;
}) {
  const theme = useTheme();
  const tamano = tamanoNombre(nombre);
  return (
    <Entrada orden={0} style={styles.cabeza}>
      {partes && partes.length > 1 && (
        <View style={styles.tramos} accessibilityLabel={posicion}>
          {partes.map((p, i) => (
            <Tramo key={i} parte={p} actual={i === actual} />
          ))}
        </View>
      )}
      <ThemedText type="small" themeColor="textSecondary" style={styles.posicion}>
        {posicion}
      </ThemedText>
      <ThemedText
        accessibilityRole="header"
        style={[
          styles.nombre,
          { fontFamily: theme.diseno.fuentes.titulo, fontSize: tamano, lineHeight: Math.round(tamano * 0.98) },
        ]}>
        {nombre.toUpperCase()}
      </ThemedText>
      {detalle ? (
        <ThemedText type="small" themeColor="textSecondary" style={styles.detalle}>
          {detalle}
        </ThemedText>
      ) : null}
    </Entrada>
  );
}

/** «Después: Peso muerto rumano · 3×8–10»: el siguiente ejercicio que falta. */
export function DespuesNemeus({ nombre, objetivo, orden = 9 }: { nombre: string; objetivo: string; orden?: number }) {
  const theme = useTheme();
  return (
    <Entrada orden={orden} style={[styles.despues, { backgroundColor: theme.backgroundElement }]}>
      <ThemedText type="small" themeColor="textSecondary">
        Después
      </ThemedText>
      <ThemedText type="smallBold" numberOfLines={1} style={styles.despuesNombre}>
        {nombre}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {objetivo}
      </ThemedText>
    </Entrada>
  );
}

export type CifraRutina = { valor: string; unidad?: string; texto: string };

/** Las tres cifras de «Rutina de hoy»: duración, series y días desde la última vez. */
export function CifrasRutinaNemeus({ cifras, orden = 1 }: { cifras: CifraRutina[]; orden?: number }) {
  const theme = useTheme();
  return (
    <View style={styles.cifras}>
      {cifras.map((c, i) => (
        <Entrada key={c.texto} orden={orden + i} style={[styles.cifra, { backgroundColor: theme.backgroundElement }]}>
          <View style={styles.cifraFila}>
            <ThemedText style={[styles.cifraValor, { fontFamily: theme.diseno.fuentes.titulo }]}>{c.valor}</ThemedText>
            {c.unidad ? (
              <ThemedText style={[styles.cifraUnidad, { fontFamily: theme.diseno.fuentes.titulo }]}>
                {c.unidad.toUpperCase()}
              </ThemedText>
            ) : null}
          </View>
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={2} style={styles.cifraTexto}>
            {c.texto}
          </ThemedText>
        </Entrada>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  cifras: { flexDirection: 'row', gap: 8, alignSelf: 'stretch' },
  cifra: { flex: 1, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 14, gap: 2 },
  cifraFila: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  cifraValor: { fontSize: 30, lineHeight: 32, letterSpacing: -1 },
  cifraUnidad: { fontSize: 13, letterSpacing: 0 },
  cifraTexto: { fontSize: 13, lineHeight: 16 },
  cabeza: { gap: 6, alignSelf: 'stretch' },
  tramos: { flexDirection: 'row', gap: 4, marginBottom: 10 },
  tramo: { flex: 1, height: 5, borderRadius: 3, overflow: 'hidden' },
  relleno: { height: '100%', borderRadius: 3 },
  posicion: { fontSize: 15 },
  nombre: { letterSpacing: -1, marginTop: 2 },
  detalle: { fontSize: 15, marginBottom: 4 },
  despues: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 20,
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  despuesNombre: { flex: 1 },
});
