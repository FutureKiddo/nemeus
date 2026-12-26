/**
 * Ajustes › Diseño: los cinco diseños en miniatura (su fondo, una tarjeta con su letra y su
 * botón), para elegir uno con un toque. Cada muestra se pinta con el propio diseño, en su modo
 * natural y con su acento, aunque ahora mismo uses otro.
 */
import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { LISTA_DISENOS, superficies, type Diseno, type DisenoId } from '@/constants/disenos';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

function Muestra({ d, elegido, onPress }: { d: Diseno; elegido: boolean; onPress: () => void }) {
  const theme = useTheme();
  const p = d.paletas[d.modoNatural];
  const s = superficies(d, d.modoNatural, p, d.acento);
  const revista = d.id === 'revista';
  const recto = revista || d.id === 'suizo';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: elegido }}
      accessibilityLabel={`Diseño ${d.nombre}`}
      style={({ pressed }) => [styles.muestra, { opacity: pressed ? 0.85 : 1 }]}>
      <View style={[styles.pantalla, s.fondo, { borderColor: elegido ? theme.primary : theme.border, borderWidth: elegido ? 3 : 1 }]}>
        <View style={[styles.tarjeta, s.tarjeta, revista && { paddingTop: 6 }]}>
          <Text
            numberOfLines={1}
            style={{
              fontFamily: d.fuentes.titulo,
              fontSize: revista ? 22 : d.id === 'neon' ? 19 : 15,
              color: p.text,
              textTransform: d.titulo.mayusculas ? 'uppercase' : 'none',
              letterSpacing: d.id === 'suizo' ? -0.6 : 0,
            }}>
            Torso A
          </Text>
          <Text numberOfLines={1} style={{ fontFamily: d.fuentes[500], fontSize: 10, color: p.textSecondary }}>
            7 ejercicios · 55 min
          </Text>
          <View style={[styles.boton, s.boton, { minHeight: 0 }]}>
            <Text numberOfLines={1} style={[s.botonTexto, { fontSize: revista ? 14 : d.id === 'neon' ? 12 : 10, letterSpacing: 0 }]}>
              Empezar
            </Text>
          </View>
        </View>
        <View style={styles.fichas}>
          {[d.acento, ...d.extras.slice(0, 2)].map((c) => (
            <View key={c} style={[styles.ficha, { backgroundColor: c, borderRadius: recto ? 0 : 6 }]} />
          ))}
        </View>
        {elegido && (
          <View style={[styles.marca, { backgroundColor: theme.primary }]}>
            <Ionicons name="checkmark" size={14} color={theme.sobrePrimario} />
          </View>
        )}
      </View>
      <ThemedText type="smallBold" numberOfLines={1}>
        {d.nombre}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
        {d.descripcion}
      </ThemedText>
    </Pressable>
  );
}

export function SelectorDiseno({ actual, onElegir }: { actual: DisenoId; onElegir: (id: DisenoId) => void }) {
  return (
    <View style={styles.rejilla}>
      {LISTA_DISENOS.map((d) => (
        <Muestra key={d.id} d={d} elegido={d.id === actual} onPress={() => onElegir(d.id)} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  rejilla: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
  muestra: { width: '47%', flexGrow: 1, gap: 2 },
  pantalla: { height: 150, borderRadius: 18, padding: 10, overflow: 'hidden', justifyContent: 'space-between' },
  tarjeta: { padding: 10, gap: 2 },
  boton: { marginTop: 6, paddingVertical: 5, alignItems: 'center', justifyContent: 'center' },
  fichas: { flexDirection: 'row', gap: 5 },
  ficha: { width: 18, height: 18 },
  marca: { position: 'absolute', top: 8, right: 8, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
});
