/**
 * El Inicio de Nemeus (la familia de Elysium con la brasa de Nemeus): la tarjeta grande de
 * «Hoy toca» en color brasa, la semana en fichas con el nombre de cada rutina y las secciones en
 * una rejilla de 2 × 2. Los datos y las acciones los pone la pantalla (app/index.tsx).
 */
import { Ionicons } from '@expo/vector-icons';
import { Platform, StyleSheet, View } from 'react-native';
import Animated, { Easing, FadeIn, ReduceMotion, ZoomIn } from 'react-native-reanimated';

import { Entrada, ms, Pulsable } from '@/components/Movimiento';
import { ThemedText } from '@/components/themed-text';
import { sobre } from '@/constants/disenos';
import type { Workout } from '@/db/types';
import { useTheme } from '@/hooks/use-theme';
import { isPlannedDay } from '@/state/trainingSchedule';
import { addDays, WEEKDAY_SHORT_ES, weekdayOf } from '@/utils/dates';
import type { SonidoUi } from '@/utils/sonidosUi';

type Icono = keyof typeof Ionicons.glyphMap;

const EXCUSAS = new Set(['enfermedad', 'viaje', 'personal', 'descanso']);
const NOMBRE_EXCUSA: Record<string, string> = { enfermedad: 'Enfermo', viaje: 'Viaje', personal: 'Otro', descanso: 'Reposo' };

/** Las curvas de las entradas solo en el móvil: la web de pruebas no las tiene y avisa. */
const conCurva = <T extends { easing: (e: (t: number) => number) => T }>(b: T, curva: (t: number) => number): T =>
  Platform.OS === 'web' ? b : b.easing(curva);

/** El nombre corto de una rutina para su ficha: «Piernas + abdomen» → «Piernas». */
export function nombreCorto(titulo: string): string {
  const primero = titulo.split(/\s+\+\s+|\s+y\s+|\s*\/\s*|\s*·\s*|,\s*/)[0].trim();
  return primero.length > 0 ? primero : titulo;
}

// ── La tarjeta de hoy ────────────────────────────────────────────────────────────────────────

export interface HeroProps {
  etiqueta: string;
  titulo: string;
  meta: string;
  progreso?: { hechas: number; total: number } | null;
  boton: { texto: string; icono: Icono; onPress: () => void; sonido?: SonidoUi };
  enlaces?: { texto: string; icono: Icono; onPress: () => void }[];
  onPress?: () => void;
}

export function HeroNemeus({ etiqueta, titulo, meta, progreso, boton, enlaces, onPress }: HeroProps) {
  const theme = useTheme();
  // El relleno grande va con el acento tal cual (el del botón), y la tinta encima: negra sobre la brasa.
  const brasa = theme.boton.backgroundColor as string;
  const tinta = sobre(brasa);
  const suave = tinta === '#FFFFFF' ? 'rgba(255,255,255,0.72)' : 'rgba(0,0,0,0.66)';
  const pct = progreso && progreso.total > 0 ? Math.min(1, progreso.hechas / progreso.total) : 0;
  // Sin onPress, la tarjeta es una vista (en la web no puede haber un botón dentro de otro).
  const Caja = onPress ? Pulsable : View;
  return (
    <Caja
      onPress={onPress}
      hundir={0.985}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${etiqueta}. ${titulo}. ${meta}`}
      style={[styles.hero, { backgroundColor: brasa }]}>
      <ThemedText style={[styles.heroEtiqueta, { color: suave }]}>{etiqueta}</ThemedText>
      <ThemedText
        numberOfLines={3}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
        style={[styles.heroTitulo, { color: tinta, fontFamily: theme.diseno.fuentes.titulo }]}>
        {titulo.toUpperCase()}
      </ThemedText>
      <ThemedText style={[styles.heroMeta, { color: suave }]}>{meta}</ThemedText>

      {progreso && progreso.total > 0 && (
        <View style={styles.heroProgreso} accessibilityLabel={`${progreso.hechas} de ${progreso.total} series`}>
          <View style={[styles.heroPista, { backgroundColor: tinta === '#FFFFFF' ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.16)' }]}>
            <Animated.View
              entering={FadeIn.duration(ms(500)).delay(ms(260)).reduceMotion(ReduceMotion.System)}
              style={[styles.heroRelleno, { backgroundColor: tinta, width: `${Math.max(4, pct * 100)}%` }]}
            />
          </View>
          <ThemedText style={[styles.heroProgresoTexto, { color: tinta }]}>
            {progreso.hechas} de {progreso.total} series
          </ThemedText>
        </View>
      )}

      <Pulsable
        onPress={boton.onPress}
        sonido={boton.sonido}
        hundir={0.95}
        accessibilityRole="button"
        accessibilityLabel={boton.texto}
        style={[styles.heroBoton, { backgroundColor: tinta }]}>
        <Ionicons name={boton.icono} size={18} color={brasa} />
        <ThemedText style={[styles.heroBotonTexto, { color: tinta === '#FFFFFF' ? '#0A0A0A' : '#FFFFFF', fontFamily: theme.diseno.fuentes[700] }]}>
          {boton.texto}
        </ThemedText>
      </Pulsable>

      {!!enlaces?.length && (
        <View style={styles.heroEnlaces}>
          {enlaces.map((e) => (
            <Pulsable
              key={e.texto}
              onPress={e.onPress}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel={e.texto}
              style={[styles.heroEnlace, { backgroundColor: tinta === '#FFFFFF' ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.1)' }]}>
              <Ionicons name={e.icono} size={15} color={tinta} />
              <ThemedText style={[styles.heroEnlaceTexto, { color: tinta }]}>{e.texto}</ThemedText>
            </Pulsable>
          ))}
        </View>
      )}
    </Caja>
  );
}

// ── La semana ────────────────────────────────────────────────────────────────────────────────

export function SemanaNemeus({
  monday,
  today,
  workouts,
  rutinaDe,
  previstaDe,
  onPressDia,
}: {
  monday: string;
  today: string;
  workouts: Workout[];
  /** El nombre de una rutina por su id (las que tiene cada entreno). */
  rutinaDe: Map<number, string>;
  /** La rutina prevista en el plan para cada día de la semana (0–6). */
  previstaDe: Map<number, string>;
  onPressDia: (date: string) => void;
}) {
  const theme = useTheme();
  const brasa = theme.boton.backgroundColor as string;
  const porFecha = new Map(workouts.map((w) => [w.date, w]));
  const dias = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const previstos = dias.filter(isPlannedDay).length;
  const hechos = dias.filter((d) => porFecha.get(d)?.status === 'completed' && porFecha.get(d)?.routineDayId != null).length;

  return (
    <View style={{ gap: 10 }}>
      <View style={styles.filaTitulo}>
        <ThemedText style={styles.tituloBloque}>Esta semana</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {hechos} de {previstos} hechos
        </ThemedText>
      </View>
      <View style={styles.semana}>
        {dias.map((date, i) => {
          const wd = weekdayOf(date);
          const w = porFecha.get(date);
          const esHoy = date === today;
          const hecho = w?.status === 'completed';
          const excusa = !!w && EXCUSAS.has(w.status);
          const libre = !isPlannedDay(date);
          const fallado = date < today && !libre && !w;
          const nombre = w?.routineDayId != null ? rutinaDe.get(w.routineDayId) : previstaDe.get(wd);
          const texto = excusa ? NOMBRE_EXCUSA[w!.status] : libre && !hecho ? 'Libre' : nombre ? nombreCorto(nombre) : '—';
          const fondo = esHoy && !hecho ? brasa : libre && !hecho ? 'transparent' : theme.backgroundElement;
          const tinta = esHoy && !hecho ? sobre(brasa) : theme.text;
          const apagado = (libre && !hecho) || excusa || fallado;
          return (
            <Animated.View
              key={date}
              style={{ flex: 1 }}
              entering={conCurva(ZoomIn.duration(ms(340)).delay(ms(140 + i * 35)), Easing.out(Easing.back(1.6))).reduceMotion(ReduceMotion.System)}>
              <Pulsable
                onPress={() => onPressDia(date)}
                disabled={date > today}
                hundir={0.92}
                accessibilityRole="button"
                accessibilityLabel={`${WEEKDAY_SHORT_ES[wd]}, ${texto}${hecho ? ', hecho' : esHoy ? ', hoy' : fallado ? ', sin entrenar' : ''}`}
                style={[styles.dia, { backgroundColor: fondo }, libre && !hecho && { borderWidth: 0 }]}>
                <ThemedText style={[styles.diaLetra, { color: esHoy && !hecho ? tinta : theme.textSecondary }]}>{WEEKDAY_SHORT_ES[wd]}</ThemedText>
                <ThemedText
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.75}
                  style={[styles.diaNombre, { color: apagado && !esHoy ? theme.textSecondary : tinta, fontFamily: theme.diseno.fuentes[700] }]}>
                  {texto}
                </ThemedText>
                <View style={styles.diaMarca}>
                  {hecho ? (
                    <Ionicons name="checkmark" size={14} color={brasa} />
                  ) : esHoy ? (
                    <View style={[styles.punto, { backgroundColor: tinta }]} />
                  ) : fallado ? (
                    <View style={[styles.punto, { backgroundColor: theme.danger }]} />
                  ) : null}
                </View>
              </Pulsable>
            </Animated.View>
          );
        })}
      </View>
    </View>
  );
}

// ── Los atajos ───────────────────────────────────────────────────────────────────────────────

export function AtajosNemeus({ atajos }: { atajos: { icono: Icono; titulo: string; aviso?: boolean; onPress: () => void }[] }) {
  const theme = useTheme();
  return (
    <View style={styles.atajos}>
      {atajos.map((a) => (
        <Pulsable
          key={a.titulo}
          onPress={a.onPress}
          accessibilityRole="button"
          accessibilityLabel={a.aviso ? `${a.titulo} (hace tiempo que no los lees)` : a.titulo}
          style={[styles.atajo, { backgroundColor: theme.backgroundElement }]}>
          <Ionicons name={a.icono} size={18} color={theme.primary} />
          <ThemedText numberOfLines={1} style={[styles.atajoTexto, { fontFamily: theme.diseno.fuentes[600] }]}>
            {a.titulo}
          </ThemedText>
          {a.aviso && <View style={[styles.punto, { backgroundColor: theme.primary }]} />}
        </Pulsable>
      ))}
    </View>
  );
}

// ── Las secciones ────────────────────────────────────────────────────────────────────────────

export interface Seccion {
  icono: Icono;
  titulo: string;
  dato: string;
  onPress: () => void;
  aviso?: boolean;
}

export function SeccionesNemeus({ secciones, desde = 0 }: { secciones: Seccion[]; desde?: number }) {
  const theme = useTheme();
  return (
    <View style={styles.rejilla} accessibilityRole="menu">
      {secciones.map((s, i) => (
        <Entrada key={s.titulo} orden={desde + i} style={styles.celda}>
          <Pulsable
            onPress={s.onPress}
            accessibilityRole="button"
            accessibilityLabel={`${s.titulo}: ${s.dato}`}
            style={[styles.seccion, { backgroundColor: theme.backgroundElement }]}>
            <View style={styles.filaTitulo}>
              <Ionicons name={s.icono} size={22} color={theme.text} />
              {s.aviso && <View style={[styles.punto, { backgroundColor: theme.primary }]} />}
            </View>
            <View style={{ gap: 2 }}>
              <ThemedText style={[styles.seccionTitulo, { fontFamily: theme.diseno.fuentes[700] }]}>{s.titulo}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
                {s.dato}
              </ThemedText>
            </View>
          </Pulsable>
        </Entrada>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: 30, padding: 22, paddingTop: 20, gap: 6 },
  heroEtiqueta: { fontSize: 15, lineHeight: 20, fontWeight: '600' },
  heroTitulo: { fontSize: 40, lineHeight: 40, letterSpacing: -1.2, paddingTop: 4 },
  heroMeta: { fontSize: 15, lineHeight: 21, fontWeight: '500' },
  heroProgreso: { gap: 6, marginTop: 6 },
  heroPista: { height: 8, borderRadius: 4, overflow: 'hidden' },
  heroRelleno: { height: 8, borderRadius: 4 },
  heroProgresoTexto: { fontSize: 13, lineHeight: 18, fontWeight: '700' },
  heroBoton: {
    marginTop: 12,
    minHeight: 56,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 20,
  },
  heroBotonTexto: { fontSize: 17, lineHeight: 22 },
  heroEnlaces: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4, justifyContent: 'center' },
  heroEnlace: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  heroEnlaceTexto: { fontSize: 14, lineHeight: 18, fontWeight: '600' },
  filaTitulo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  tituloBloque: { fontSize: 15, lineHeight: 20, fontWeight: '600' },
  semana: { flexDirection: 'row', gap: 4 },
  dia: { borderRadius: 14, paddingVertical: 9, paddingHorizontal: 0, alignItems: 'center', gap: 3, minHeight: 72 },
  diaLetra: { fontSize: 13, lineHeight: 16, fontWeight: '600' },
  diaNombre: { fontSize: 11, lineHeight: 15, letterSpacing: -0.2 },
  diaMarca: { height: 14, alignItems: 'center', justifyContent: 'center' },
  punto: { width: 7, height: 7, borderRadius: 4 },
  atajos: { flexDirection: 'row', gap: 8 },
  atajo: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderRadius: 999, minHeight: 48, paddingHorizontal: 10 },
  atajoTexto: { fontSize: 14, lineHeight: 18, flexShrink: 1 },
  rejilla: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  celda: { width: '47%', flexGrow: 1 },
  seccion: { borderRadius: 24, padding: 18, minHeight: 118, justifyContent: 'space-between', gap: 14 },
  seccionTitulo: { fontSize: 17, lineHeight: 22 },
});
