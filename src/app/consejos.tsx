import { Ionicons } from '@expo/vector-icons';

import { useSQLiteContext } from 'expo-sqlite';
import type { ReactNode } from 'react';
import { useEffect } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { RpeDot } from '@/components/RpeDot';
import { ThemedStackScreen } from '@/components/ThemedStackScreen';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { setSetting } from '@/db/queries';
import type { Rpe } from '@/db/types';
import { useRestBarSpace } from '@/components/RestTimerBar';
import { useTheme } from '@/hooks/use-theme';
import { todayISO } from '@/utils/dates';

type IconName = keyof typeof Ionicons.glyphMap;

function Section({ icon, title, children }: { icon: IconName; title: string; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={[styles.section, theme.tarjeta]}>
      <View style={styles.sectionHeader}>
        <View style={[styles.sectionIcon, { backgroundColor: theme.primarySoft }]}>
          <Ionicons name={icon} size={16} color={theme.primary} />
        </View>
        <ThemedText type="smallBold" style={styles.sectionTitle}>
          {title}
        </ThemedText>
      </View>
      <View style={styles.sectionBody}>{children}</View>
    </View>
  );
}

function P({ children }: { children: ReactNode }) {
  return (
    <ThemedText type="small" themeColor="textSecondary" style={styles.paragraph}>
      {children}
    </ThemedText>
  );
}

function Bullet({
  children,
  tone = 'default',
  rpe,
}: {
  children: ReactNode;
  tone?: 'default' | 'good' | 'bad';
  /** Shows that effort level's colour dot (the one used in summaries) instead of a plain bullet. */
  rpe?: Rpe;
}) {
  const theme = useTheme();
  return (
    <View style={styles.bulletRow}>
      <View style={styles.bulletMark}>
        {tone === 'good' ? (
          <Ionicons name="checkmark-circle" size={16} color={theme.success} />
        ) : tone === 'bad' ? (
          <Ionicons name="close-circle" size={16} color={theme.danger} />
        ) : rpe ? (
          <RpeDot rpe={rpe} size={9} />
        ) : (
          <View style={[styles.bulletDot, { backgroundColor: theme.primary }]} />
        )}
      </View>
      <ThemedText
        type="small"
        themeColor={tone === 'default' ? 'textSecondary' : 'text'}
        style={styles.bulletText}>
        {children}
      </ThemedText>
    </View>
  );
}

function Highlight({ children }: { children: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={[styles.highlight, { backgroundColor: theme.primarySoft }]}>
      <Ionicons name="bulb" size={14} color={theme.primary} />
      <ThemedText type="small" style={styles.highlightText}>
        {children}
      </ThemedText>
    </View>
  );
}

export default function ConsejosScreen() {
  const theme = useTheme();
  const restBarSpace = useRestBarSpace();
  const db = useSQLiteContext();

  useEffect(() => {
    setSetting(db, 'lastConsejosView', todayISO()).catch(() => {});
  }, [db]);

  return (
    <ThemedView style={styles.fill}>
      <ThemedStackScreen options={{ title: 'Consejos' }} />
      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: Spacing.six + restBarSpace }]} showsVerticalScrollIndicator={false}>
        <ThemedText type="small" themeColor="textSecondary">
          La filosofía y estrategia detrás de tu plan. Vuelve aquí cuando tengas dudas de por qué la
          rutina está montada así.
        </ThemedText>

        <Section icon="flag" title="Objetivo principal">
          <P>
            Perder grasa progresivamente + ganar músculo + ganar fuerza real + mejorar resistencia.
          </P>
          <Bullet>Pecho desarrollado y definido</Bullet>
          <Bullet>Hombros más grandes</Bullet>
          <Bullet>Dorsales/espalda ancha</Bullet>
          <Bullet>Bíceps, tríceps, antebrazos y agarre</Bullet>
          <Bullet>Abdomen/core y piernas fuertes</Bullet>
          <Bullet>Cintura visualmente más pequeña</Bullet>
          <Bullet>Mejor resistencia y fuerza para la vida real</Bullet>
        </Section>

        <Section icon="school" title="Semana 0 — aprender, no demostrar">
          <P>
            Esta primera semana no es para machacarte. Vienes de varias semanas con poca constancia, así
            que el objetivo es otro.
          </P>
          <Bullet tone="good">Aprender las máquinas y la técnica</Bullet>
          <Bullet tone="good">Encontrar pesos adecuados y apuntarlos</Bullet>
          <Bullet tone="good">Descubrir cuánto tardas y cómo recuperas</Bullet>
          <Bullet tone="good">Ver qué ejercicios te gustan o te molestan</Bullet>
          <Bullet tone="bad">Levantar muchísimo</Bullet>
          <Bullet tone="bad">Llegar al fallo o terminar destruido</Bullet>
          <Bullet tone="bad">Quemar 1.000 calorías</Bullet>
        </Section>

        <Section icon="trending-up" title="Cómo subimos los pesos">
          <P>
            No eliges un peso y te quedas ahí para siempre. Ejemplo con curl de bíceps (3×8–12) empezando
            en 4 kg:
          </P>
          <View style={[styles.progressionBox, { borderColor: theme.border }]}>
            <ThemedText type="small">4 kg — 12 / 10 / 9</ThemedText>
            <Ionicons name="arrow-down" size={14} color={theme.textSecondary} style={styles.progressionArrow} />
            <ThemedText type="small">4 kg — 12 / 11 / 10</ThemedText>
            <Ionicons name="arrow-down" size={14} color={theme.textSecondary} style={styles.progressionArrow} />
            <ThemedText type="small">4 kg — 12 / 12 / 12 → sube ligeramente de peso</ThemedText>
          </View>
          <P>
            Y vuelves a empezar el ciclo con el nuevo peso. Así, en unos meses puedes pasar de 4 a 5, 6, 7,
            8 kg sin darte cuenta.
          </P>
        </Section>

        <Section icon="shield-checkmark" title="No entrenes al fallo constantemente">
          <P>
            Deja normalmente 1–3 repeticiones en reserva. Si podrías hacer 12 pero la 13 saldría mal, paras
            en 12.
          </P>
          <Highlight>No queremos que cada entrenamiento sea una batalla.</Highlight>
        </Section>

        <Section icon="clipboard" title="Qué registrar cada entrenamiento">
          <P>
            Esto ya lo hace la app automáticamente en cada serie: peso, reps y dificultad. Los niveles de
            dificultad significan:
          </P>
          <Bullet rpe="facil">Fácil — te sobraban muchas repeticiones</Bullet>
          <Bullet rpe="medio">Medio — te sobraban 3-4 repeticiones</Bullet>
          <Bullet rpe="dificil">Difícil — te sobraban 1-2 repeticiones</Bullet>
          <Bullet rpe="casi_fallo">Casi al fallo — no te sobraba (casi) ninguna</Bullet>
        </Section>

        <Section icon="analytics" title="Cómo medimos el progreso real">
          <P>El número de la báscula no cuenta toda la historia. Fíjate también en:</P>
          <Bullet>Peso corporal — la tendencia, no el día a día</Bullet>
          <Bullet>Cintura y fotos periódicas</Bullet>
          <Bullet>Las cargas que mueves en el gimnasio</Bullet>
          <Bullet>Tu capacidad de correr</Bullet>
          <Bullet>Tu capacidad de cargar/transportar peso</Bullet>
          <Bullet>Cómo te queda la ropa</Bullet>
        </Section>

        <Section icon="walk" title="Cardio y caminatas">
          <P>
            El cardio de la rutina (suave, intervalos, opcional) desarrolla tu resistencia para correr poco
            a poco — no hace falta demostrar nada, si un día 9 km/h es mucho, bajas a 8–8,5.
          </P>
          <P>
            Las caminatas fuera del gimnasio son otra cosa: salir de casa, despejarte, hacer fotos, escuchar
            música, explorar. No son "quemar 400 calorías", son simplemente salir a caminar.
          </P>
        </Section>

        <Section icon="nutrition" title="Sobre la comida">
          <P>La idea no es adelgazar lo más rápido posible, sino aprender poco a poco:</P>
          <Bullet>Qué comidas tienen buena proteína</Bullet>
          <Bullet>Qué alimentos sacian y cómo meter fruta/verdura</Bullet>
          <Bullet>Cómo distribuir las comidas del día</Bullet>
          <Bullet>Cómo mejorar tus comidas favoritas</Bullet>
          <Highlight>
            No necesitas comer perfecto. Si un día comes una hamburguesa no has "fallado" — la siguiente
            comida vuelve a ser normal.
          </Highlight>
        </Section>

        <Section icon="moon" title="Cuando empiece 2º de Bachillerato">
          <P>
            El sueño va primero. Si sales muy pronto y vuelves tarde, no intentes mantener sesiones de 2
            horas + estudiar + dormir poco.
          </P>
          <P>
            Podemos reducir cada sesión a 45–60 min, mantener lo fundamental y quitar accesorios en semanas
            de exámenes.
          </P>
        </Section>

        <Section icon="trophy" title="El objetivo a 1-2 años">
          <P>
            Nadie puede prometer un cuerpo exacto en X meses. Pero sí podemos trabajar hacia menos grasa,
            más músculo, más fuerza y mejor resistencia.
          </P>
          <Highlight>
            Que cuando llegue 2027 puedas decir: "llevo meses entrenando prácticamente todas las semanas".
            Eso es lo que construye el cuerpo que quieres.
          </Highlight>
        </Section>
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  scroll: {
    padding: Spacing.four,
    gap: Spacing.three,
    paddingBottom: Spacing.six,
  },
  section: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  sectionIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitle: {
    flex: 1,
  },
  sectionBody: {
    gap: 6,
  },
  paragraph: {
    lineHeight: 19,
  },
  bulletRow: {
    flexDirection: 'row',
    gap: 6,
  },
  bulletMark: {
    width: 18,
    height: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bulletDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
  },
  bulletText: {
    flex: 1,
    lineHeight: 19,
  },
  highlight: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two,
    borderRadius: Spacing.two,
    padding: Spacing.two,
    marginTop: 2,
  },
  highlightText: {
    flex: 1,
    lineHeight: 18,
  },
  progressionBox: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Spacing.two,
    padding: Spacing.two,
    gap: 2,
    alignItems: 'flex-start',
  },
  progressionArrow: {
    marginVertical: 1,
  },
});
