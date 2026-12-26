/**
 * Las piezas de la pantalla de Inicio que cambian de forma con el diseño (Ajustes › Diseño):
 * la cabecera y las cifras (racha, mejor racha, el mes y la semana).
 *
 * - Nemeus: el glifo de la melena con la fecha y el botón redondo; cifras en dos paneles lisos
 *   (la racha en brasa y la semana con una barra por día de entreno).
 * - Suizo: el día del mes enorme junto a «día, mes, semana»; cifras en tres columnas bajo un filete.
 * - Expresivo: saludo grande y botón redondo tonal; cifras en dos tarjetas de color asimétricas.
 * - Neón: «// hoy», fecha en una píldora y el saludo como cartel; cifras en filas con el valor en Anton.
 * - Bento: cabecera compacta; cifras en baldosas de colores.
 * - Revista deportiva: cabecera de portada («GYM», número, mes); cifras en columnas con filete.
 */
import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';

import { Entrada } from '@/components/Movimiento';
import { GlifoNemeus } from '@/components/nemeus/Glifo';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { capitalize, MONTH_NAMES_ES, WEEKDAY_LABELS_ES } from '@/utils/dates';

export interface Cifras {
  racha: number;
  mejor: number;
  mes: number;
  semanaHechos: number;
  semanaPlan: number;
}

/** El número de la semana del año (ISO 8601). */
function semanaDelAno(d: Date): number {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dia = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - dia);
  const inicio = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t.getTime() - inicio.getTime()) / 86400000 + 1) / 7);
}

export function CabeceraInicio({ fecha, saludo, onAjustes }: { fecha: string; saludo: string; onAjustes: () => void }) {
  const theme = useTheme();
  const id = theme.diseno.id;
  const hoy = new Date();
  const mes = MONTH_NAMES_ES[hoy.getMonth()];

  if (id === 'nemeus') {
    return (
      <View style={styles.fila}>
        <GlifoNemeus size={24} color={theme.primary} />
        <ThemedText style={{ flex: 1, fontSize: 16, lineHeight: 22, fontWeight: '500' }} themeColor="textSecondary" numberOfLines={1}>
          {fecha}
        </ThemedText>
        <Pressable
          onPress={onAjustes}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Ajustes"
          style={({ pressed }) => [styles.ajustes, { width: 46, height: 46, borderRadius: 23, backgroundColor: theme.backgroundElement, transform: [{ scale: pressed ? 0.92 : 1 }] }]}>
          <Ionicons name="options-outline" size={22} color={theme.text} />
        </Pressable>
      </View>
    );
  }

  if (id === 'suizo') {
    return (
      <View style={styles.suizo}>
        <View style={{ flex: 1, justifyContent: 'space-between', gap: Spacing.two }}>
          <ThemedText style={styles.suizoDatos}>
            {`${WEEKDAY_LABELS_ES[hoy.getDay()]}\n${capitalize(mes)}\nSemana ${semanaDelAno(hoy)}`}
          </ThemedText>
          <Pressable onPress={onAjustes} hitSlop={10} accessibilityRole="button" accessibilityLabel="Ajustes" style={styles.suizoAjustes}>
            <Ionicons name="settings-outline" size={15} color={theme.text} />
            <ThemedText type="small" style={{ fontWeight: '700' }}>
              Ajustes
            </ThemedText>
          </Pressable>
        </View>
        <ThemedText style={[styles.suizoDia, { fontFamily: theme.diseno.fuentes[800] }]} accessibilityLabel={fecha}>
          {hoy.getDate()}
        </ThemedText>
      </View>
    );
  }

  if (id === 'revista') {
    return (
      <View style={{ gap: 6 }}>
        <View style={[styles.portada, { borderBottomColor: theme.text }]}>
          <ThemedText style={[styles.gym, { fontFamily: theme.diseno.fuentes.titulo, color: theme.text }]}>GYM</ThemedText>
          <View style={{ flex: 1 }} />
          <ThemedText type="small" style={{ fontWeight: '800', textAlign: 'right', lineHeight: 16 }}>
            {`Nº ${semanaDelAno(hoy)} · ${mes.toUpperCase()}\n${saludo.toUpperCase()}`}
          </ThemedText>
          <Pressable
            onPress={onAjustes}
            hitSlop={8}
            accessibilityLabel="Ajustes"
            style={[styles.ajustes, { borderRadius: 0, borderWidth: 2, borderColor: theme.text }]}>
            <Ionicons name="settings-outline" size={20} color={theme.text} />
          </Pressable>
        </View>
        <ThemedText type="small" style={{ color: theme.primary, fontWeight: '800', letterSpacing: 2 }}>
          {fecha.toUpperCase()}
        </ThemedText>
      </View>
    );
  }

  if (id === 'neon') {
    const corta = `${WEEKDAY_LABELS_ES[hoy.getDay()].slice(0, 3).toUpperCase()} ${String(hoy.getDate()).padStart(2, '0')}.${String(hoy.getMonth() + 1).padStart(2, '0')}`;
    return (
      <View style={{ gap: 4 }}>
        <View style={styles.fila}>
          <ThemedText type="small" style={{ flex: 1, color: theme.primary, letterSpacing: 2, fontWeight: '500' }}>
            {'// HOY'}
          </ThemedText>
          <View style={[styles.pildora, { borderColor: theme.primary }]} accessibilityLabel={fecha}>
            <ThemedText type="small" style={{ color: theme.primary, fontWeight: '700', letterSpacing: 1 }}>
              {corta}
            </ThemedText>
          </View>
          <Pressable
            onPress={onAjustes}
            hitSlop={8}
            accessibilityLabel="Ajustes"
            style={[styles.ajustes, { borderWidth: 1, borderColor: theme.border }]}>
            <Ionicons name="settings-outline" size={19} color={theme.text} />
          </Pressable>
        </View>
        <ThemedText style={[styles.neonSaludo, { fontFamily: theme.diseno.fuentes.titulo, color: theme.primary }]}>
          {saludo.toUpperCase()}
        </ThemedText>
      </View>
    );
  }

  // Expresivo y Bento: fecha pequeña, saludo grande y el botón de ajustes redondo.
  const expresivo = id === 'expresivo';
  return (
    <View style={styles.fila}>
      <View style={{ flex: 1, gap: 2 }}>
        <ThemedText type="small" themeColor="textSecondary">
          {fecha}
        </ThemedText>
        <ThemedText type="title" style={expresivo ? styles.saludoGrande : styles.saludo}>
          {saludo}
        </ThemedText>
      </View>
      <Pressable
        onPress={onAjustes}
        hitSlop={8}
        accessibilityLabel="Ajustes"
        style={[
          styles.ajustes,
          { backgroundColor: theme.tonal },
          expresivo && { width: 48, height: 48, borderRadius: 24 },
        ]}>
        <Ionicons name="settings-outline" size={21} color={theme.text} />
      </Pressable>
    </View>
  );
}

export function CifrasInicio({ c }: { c: Cifras }) {
  const theme = useTheme();
  const id = theme.diseno.id;
  const mes = MONTH_NAMES_ES[new Date().getMonth()];

  if (id === 'nemeus') {
    const brasa = theme.primary;
    const plan = Math.max(1, c.semanaPlan);
    return (
      <View style={styles.filaBaldosas}>
        <Entrada orden={7} style={{ flex: 1 }}>
          <View style={[styles.nemeusPanel, { backgroundColor: theme.backgroundElement }]} accessibilityLabel={`Racha: ${c.racha}. Récord: ${c.mejor}`}>
            <ThemedText type="small" themeColor="textSecondary">
              Racha
            </ThemedText>
            <ThemedText style={[styles.nemeusCifra, { color: brasa, fontFamily: theme.diseno.fuentes.titulo }]}>{c.racha}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
              {c.racha === 1 ? 'entreno seguido' : 'entrenos seguidos'} · récord {c.mejor}
            </ThemedText>
          </View>
        </Entrada>
        <Entrada orden={8} style={{ flex: 1 }}>
          <View
            style={[styles.nemeusPanel, { backgroundColor: theme.backgroundElement }]}
            accessibilityLabel={`Esta semana: ${c.semanaHechos} de ${c.semanaPlan}. Constancia en ${mes}: ${c.mes} %`}>
            <ThemedText type="small" themeColor="textSecondary">
              Esta semana
            </ThemedText>
            <ThemedText style={[styles.nemeusCifra, { fontFamily: theme.diseno.fuentes.titulo }]}>
              {c.semanaHechos}
              <ThemedText style={[styles.nemeusDe, { fontFamily: theme.diseno.fuentes.titulo }]} themeColor="textSecondary">
                {` / ${c.semanaPlan}`}
              </ThemedText>
            </ThemedText>
            <View style={styles.nemeusBarra}>
              {Array.from({ length: plan }, (_, i) => (
                <View key={i} style={[styles.nemeusTrozo, { backgroundColor: i < c.semanaHechos ? brasa : theme.border }]} />
              ))}
            </View>
            <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
              {c.mes} % en {mes}
            </ThemedText>
          </View>
        </Entrada>
      </View>
    );
  }

  if (id === 'suizo') {
    const col = (valor: string, texto: string, color: string) => (
      <View style={styles.columna}>
        <ThemedText
          numberOfLines={1}
          adjustsFontSizeToFit
          style={{ fontFamily: theme.diseno.fuentes[800], fontSize: 48, lineHeight: 52, letterSpacing: -2, color }}>
          {valor}
        </ThemedText>
        <ThemedText type="small" style={{ fontWeight: '500', fontSize: 12, lineHeight: 16 }}>
          {texto}
        </ThemedText>
      </View>
    );
    return (
      <View style={[styles.suizoCifras, { borderTopColor: theme.text }]}>
        {col(`${c.racha}`, 'Racha actual', theme.primary)}
        {col(`${c.mejor}`, 'Mejor racha', theme.text)}
        {col(`${c.mes}`, `% de ${mes}`, theme.text)}
      </View>
    );
  }

  if (id === 'expresivo') {
    const oscuro = theme.modo === 'dark';
    const tarjeta = (valor: string, texto: string, fondo: string, color: string, radios: object) => (
      <View style={[styles.expresivoTarjeta, { backgroundColor: fondo }, radios]}>
        <ThemedText style={{ fontFamily: theme.diseno.fuentes[800], fontSize: 40, lineHeight: 44, color }}>{valor}</ThemedText>
        <ThemedText type="small" style={{ color, opacity: 0.9 }}>
          {texto}
        </ThemedText>
      </View>
    );
    return (
      <View style={styles.filaBaldosas}>
        {tarjeta(
          `${c.racha}`,
          `${c.racha === 1 ? 'entreno' : 'entrenos'} de racha · récord ${c.mejor}`,
          oscuro ? '#633B48' : '#FFD8E4',
          oscuro ? '#FFD8E4' : '#31111D',
          { borderBottomLeftRadius: 8 }
        )}
        {tarjeta(
          `${c.mes}%`,
          `constancia en ${mes} · semana ${c.semanaHechos}/${c.semanaPlan}`,
          oscuro ? '#0F5223' : '#C4EED0',
          oscuro ? '#C4EED0' : '#07210F',
          { borderBottomRightRadius: 8 }
        )}
      </View>
    );
  }

  if (id === 'neon') {
    const fila = (titulo: string, valor: string, color: string, ultima: boolean) => (
      <View style={[styles.neonFila, !ultima && { borderBottomWidth: 1, borderBottomColor: theme.border }]}>
        <ThemedText type="small" themeColor="textSecondary" style={{ letterSpacing: 1 }}>
          {titulo}
        </ThemedText>
        <ThemedText style={{ fontFamily: theme.diseno.fuentes.titulo, fontSize: 40, lineHeight: 48, color }}>{valor}</ThemedText>
      </View>
    );
    return (
      <View style={[styles.neonCifras, { borderTopColor: theme.border }]}>
        {fila('RACHA', `${c.racha}`, theme.primary, false)}
        {fila('MEJOR RACHA', `${c.mejor}`, theme.text, false)}
        {fila('ESTA SEMANA', `${c.semanaHechos}/${c.semanaPlan}`, theme.text, false)}
        {fila(`CONSTANCIA · ${mes.slice(0, 3).toUpperCase()}`, `${c.mes}%`, theme.text, true)}
      </View>
    );
  }

  if (id === 'revista') {
    const col = (valor: string, texto: string, color: string, borde: boolean) => (
      <View style={[styles.columna, borde && { borderLeftWidth: 1, borderLeftColor: theme.text, paddingLeft: 10 }]}>
        <ThemedText style={{ fontFamily: theme.diseno.fuentes.titulo, fontSize: 50, lineHeight: 52, color }}>{valor}</ThemedText>
        <ThemedText type="small" style={{ fontWeight: '800', lineHeight: 15 }}>
          {texto}
        </ThemedText>
      </View>
    );
    return (
      <View style={[styles.revista, { borderTopColor: theme.text, borderBottomColor: theme.text }]}>
        {col(`${c.racha}`, 'DE RACHA Y SUMANDO', theme.primary, false)}
        {col(`${c.mejor}`, 'EL RÉCORD A BATIR', theme.text, true)}
        {col(`${c.mes}%`, 'DEL MES CUMPLIDO', theme.text, true)}
      </View>
    );
  }

  // Bento: baldosas de colores.
  const [azul, verde] = theme.diseno.extras;
  const baldosa = (titulo: string, valor: string, fondo: string, texto: string, flex: number) => (
    <View style={[styles.baldosa, { backgroundColor: fondo, flex }]}>
      <ThemedText type="small" style={{ color: texto, opacity: 0.85 }}>
        {titulo}
      </ThemedText>
      <ThemedText style={{ color: texto, fontWeight: '700', fontSize: 34, lineHeight: 38 }}>{valor}</ThemedText>
    </View>
  );
  return (
    <View style={{ gap: Spacing.two }}>
      <View style={styles.filaBaldosas}>
        {baldosa('Racha', `${c.racha}`, azul, '#FFFFFF', 1)}
        {baldosa('Mejor racha', `${c.mejor}`, theme.backgroundElement, theme.text, 1)}
      </View>
      <View style={styles.filaBaldosas}>
        {baldosa('Esta semana', `${c.semanaHechos}/${c.semanaPlan}`, theme.backgroundElement, theme.text, 1.4)}
        {baldosa('Mes', `${c.mes}%`, verde, '#002A1A', 1)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fila: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  saludo: { fontSize: 32, lineHeight: 38 },
  saludoGrande: { fontSize: 32, lineHeight: 38 },
  ajustes: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  // Suizo
  suizo: { flexDirection: 'row', alignItems: 'stretch', gap: Spacing.three, paddingTop: Spacing.two },
  suizoDatos: { fontSize: 14, lineHeight: 19, fontWeight: '500' },
  suizoAjustes: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start' },
  suizoDia: { fontSize: 104, lineHeight: 104, letterSpacing: -5, includeFontPadding: false, marginBottom: -10 },
  suizoCifras: { flexDirection: 'row', gap: Spacing.three, borderTopWidth: 2, paddingTop: Spacing.two },
  // Expresivo
  expresivoTarjeta: { flex: 1, borderRadius: 28, padding: Spacing.three, gap: 4, minWidth: 0 },
  // Neón
  pildora: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  neonSaludo: { fontSize: 58, lineHeight: 62, letterSpacing: -0.5 },
  neonCifras: { borderTopWidth: 1 },
  neonFila: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 4 },
  // Revista
  portada: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, borderBottomWidth: 3, paddingBottom: 6 },
  gym: { fontSize: 64, lineHeight: 60, letterSpacing: 1 },
  revista: { flexDirection: 'row', borderTopWidth: 3, borderBottomWidth: 1, paddingVertical: 8 },
  columna: { flex: 1, gap: 2, minWidth: 0 },
  // Nemeus
  nemeusPanel: { borderRadius: 24, padding: 18, gap: 4, minHeight: 150 },
  nemeusCifra: { fontSize: 46, lineHeight: 50, letterSpacing: -1.5 },
  nemeusDe: { fontSize: 24, lineHeight: 28, letterSpacing: -0.5 },
  nemeusBarra: { flexDirection: 'row', gap: 4, marginTop: 4, marginBottom: 2 },
  nemeusTrozo: { flex: 1, height: 6, borderRadius: 3 },
  // Bento
  filaBaldosas: { flexDirection: 'row', gap: Spacing.two },
  baldosa: { borderRadius: 22, padding: Spacing.three, gap: 2, minWidth: 0, justifyContent: 'space-between', minHeight: 92 },
});
