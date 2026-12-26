import { Ionicons } from '@expo/vector-icons';
import { reloadAppAsync } from 'expo';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Platform, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';

import { canControlDnd, hasDndAccess, openDndAccessSettings, requestPinWidget, widgetPlacedCount } from '../../modules/gym-widget';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ElysiumCard } from '@/components/ElysiumCard';
import { EcoCard } from '@/components/EcoCard';
import { SelectorDiseno } from '@/components/SelectorDiseno';
import { ThemedStackScreen } from '@/components/ThemedStackScreen';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { sobre } from '@/constants/disenos';
import { Spacing } from '@/constants/theme';
import { sembrarDatosDemo } from '@/dev/demoData';
import { useRestBarSpace } from '@/components/RestTimerBar';
import { useTheme } from '@/hooks/use-theme';
import { ACCENT_PRESETS, TEXT_SCALE_OPTIONS, THEME_MODE_OPTIONS, useSettings } from '@/state/SettingsContext';
import { createRestChannels } from '@/state/restNotification';
import { isWorkoutDndEnabled, setWorkoutDndEnabled } from '@/state/workoutFocus';
import {
  chooseAutoBackupFolder,
  disableAutoBackup,
  getAutoBackupStatus,
  runAutoBackupNow,
  type AutoBackupStatus,
} from '@/utils/autoBackup';
import { formatHuman } from '@/utils/dates';
import { sonar } from '@/utils/sonidosUi';
import { exportDatabaseBackup } from '@/utils/exportBackup';
import { exportarTodo } from '@/utils/exportarTodo';
import { exportSetsCsv } from '@/utils/exportCsv';
import { exportDataReport } from '@/utils/exportReport';
import { applyPickedBackup, pickBackupFile } from '@/utils/restoreBackup';
import { ES_PUENTE, versionApp } from '@/utils/appInfo';
import { PAQUETE_VIEJO } from '@/utils/puenteCore';
import { abrirFichaApp, estaInstalada } from '../../modules/gym-widget/puente';

function formatRest(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m > 0 ? `${m}:${String(s).padStart(2, '0')} min` : `${s} s`;
}

// Fuera del JSX: el plugin de Reanimated toma cualquier `x.value` dentro de un style por un shared value y avisa.
const colorDe = (p: { value: string }) => p.value;

export default function AjustesScreen() {
  const db = useSQLiteContext();
  const theme = useTheme();
  const restBarSpace = useRestBarSpace();
  const router = useRouter();
  const settings = useSettings();
  const { accentColor, setAccentColor, textScale, setTextScale, themeMode, setThemeMode, disenoId, setDiseno } = settings;
  // Primero los acentos pensados para este diseño, luego los de siempre (sin repetir).
  const acentos = [...theme.diseno.acentos, ...ACCENT_PRESETS.filter((a) => !theme.diseno.acentos.some((b) => b.value.toLowerCase() === a.value.toLowerCase()))];
  const [busy, setBusy] = useState<'pdf' | 'csv' | 'backup' | 'todo' | 'restore' | 'auto' | null>(null);
  const [dndEnabled, setDndEnabled] = useState(false);
  const [dndAccess, setDndAccess] = useState(false);
  const [widgetCount, setWidgetCount] = useState(0);
  const [autoBackup, setAutoBackup] = useState<AutoBackupStatus | null>(null);
  const isAndroid = Platform.OS === 'android';

  const refreshSystemState = useCallback(() => {
    const access = hasDndAccess();
    setDndAccess(access);
    // Just granted «No molestar» access: create the rest-done channel that can break through DND
    // now (Android only honours that flag on a channel created while the app has access).
    if (access) createRestChannels().catch(() => {});
    setWidgetCount(widgetPlacedCount());
    isWorkoutDndEnabled(db).then(setDndEnabled).catch(() => {});
    getAutoBackupStatus(db).then(setAutoBackup).catch(() => {});
  }, [db]);

  // Coming back from Android's settings (DND access) or from placing the widget refreshes them.
  useFocusEffect(
    useCallback(() => {
      refreshSystemState();
      const sub = AppState.addEventListener('change', (s) => {
        if (s === 'active') refreshSystemState();
      });
      return () => sub.remove();
    }, [refreshSystemState])
  );

  const handleDndToggle = async (value: boolean) => {
    if (value && !hasDndAccess()) {
      Alert.alert(
        'Permiso de «No molestar»',
        'Para silenciar el móvil mientras entrenas, Android pide que lo permitas una vez: en la lista que se abre, busca Nemeus y actívalo. Después vuelve aquí.',
        [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: 'Abrir ajustes',
            onPress: async () => {
              await setWorkoutDndEnabled(db, true);
              setDndEnabled(true);
              openDndAccessSettings();
            },
          },
        ]
      );
      return;
    }
    await setWorkoutDndEnabled(db, value);
    setDndEnabled(value);
  };

  const handleAddWidget = () => {
    if (!requestPinWidget()) {
      Alert.alert(
        'Añádelo desde la pantalla de inicio',
        'Mantén pulsado un hueco vacío de la pantalla de inicio → Widgets → busca «Nemeus» y arrástralo.'
      );
    }
  };

  const handleAutoBackup = async () => {
    if (busy) return;
    if (!autoBackup?.folderUri) {
      setBusy('auto');
      try {
        const r = await chooseAutoBackupFolder(db);
        if (r === 'ok') Alert.alert('Copia automática activada', 'Ya hay una primera copia en esa carpeta. Se hará otra cada semana al abrir la app.');
      } catch (err) {
        Alert.alert('No se ha podido guardar ahí', `${err instanceof Error ? err.message : String(err)}\n\nPrueba con otra carpeta (por ejemplo, una nueva dentro de Documentos).`);
      } finally {
        setBusy(null);
        refreshSystemState();
      }
      return;
    }
    Alert.alert('Copia automática semanal', `Carpeta: ${autoBackup.folderName}`, [
      { text: 'Cerrar', style: 'cancel' },
      {
        text: 'Desactivar',
        style: 'destructive',
        onPress: async () => {
          await disableAutoBackup(db);
          refreshSystemState();
        },
      },
      {
        text: 'Copiar ahora',
        onPress: async () => {
          setBusy('auto');
          try {
            await runAutoBackupNow(db);
          } catch (err) {
            Alert.alert('No se ha podido copiar', err instanceof Error ? err.message : String(err));
          } finally {
            setBusy(null);
            refreshSystemState();
          }
        },
      },
    ]);
  };

  const run = async (kind: 'pdf' | 'csv' | 'backup' | 'todo', task: () => Promise<void>) => {
    if (busy) return;
    setBusy(kind);
    try {
      await task();
    } catch (err) {
      console.warn(`Export ${kind} failed`, err);
      Alert.alert('No se ha podido exportar', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(null);
    }
  };

  const handleRestore = async () => {
    if (busy) return;
    setBusy('restore');
    try {
      const picked = await pickBackupFile();
      if (picked.status === 'cancelado') return;
      if (picked.status === 'invalido') {
        Alert.alert('No se puede restaurar', picked.reason);
        return;
      }
      const p = picked.preview;
      const range = p.firstDate && p.lastDate ? `\nDel ${formatHuman(p.firstDate)} al ${formatHuman(p.lastDate)}.` : '';
      Alert.alert(
        '¿Restaurar esta copia?',
        `La copia tiene ${p.completed} entrenamientos completados, ${p.bodyWeights} registros de peso` +
          (p.photos ? ` y ${p.photos === 1 ? '1 foto' : `${p.photos} fotos`} de progreso.` : '.') +
          `${range}\n\n` +
          'Todos tus datos actuales se sustituirán por los de la copia. (Guardamos antes una copia interna de lo que tienes ahora, por si acaso.)',
        [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: 'Restaurar',
            style: 'destructive',
            onPress: async () => {
              setBusy('restore');
              try {
                const fotosFallidas = await applyPickedBackup(db);
                await settings.reload();
                const avisoFotos =
                  fotosFallidas === 0
                    ? ''
                    : fotosFallidas === 1
                      ? ' Una foto de progreso no se ha podido copiar.'
                      : ` ${fotosFallidas} fotos de progreso no se han podido copiar.`;
                Alert.alert('Copia restaurada', `Ya tienes tus datos de vuelta.${avisoFotos} La app se reinicia para cargarlos.`, [
                  {
                    text: 'OK',
                    // A full reload so every screen, the rest timer and the widget start from the restored data.
                    onPress: () => reloadAppAsync('Copia restaurada').catch(() => router.replace('/')),
                  },
                ]);
              } catch (err) {
                console.warn('Restore failed', err);
                Alert.alert('No se ha podido restaurar', err instanceof Error ? err.message : String(err));
              } finally {
                setBusy(null);
              }
            },
          },
        ]
      );
    } catch (err) {
      console.warn('Picking backup failed', err);
      Alert.alert('No se ha podido abrir el archivo', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy((b) => (b === 'restore' ? null : b));
    }
  };

  return (
    <ThemedView style={styles.fill}>
      <ThemedStackScreen options={{ title: 'Ajustes' }} />
      <SafeAreaView style={styles.fill} edges={['bottom']}>
        <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: Spacing.six + restBarSpace }]} keyboardShouldPersistTaps="handled">
          <SectionTitle>Apariencia</SectionTitle>
          <View style={[styles.card, theme.tarjeta]}>
            <ThemedText type="smallBold">Diseño</ThemedText>
            <SelectorDiseno actual={disenoId} onElegir={setDiseno} />

            <ThemedText type="smallBold" style={styles.subTitle}>
              Modo
            </ThemedText>
            <View style={styles.optionsRow}>
              {THEME_MODE_OPTIONS.map((o) => (
                <Option key={o.value} label={o.label} selected={themeMode === o.value} onPress={() => setThemeMode(o.value)} />
              ))}
            </View>

            <ThemedText type="smallBold" style={styles.subTitle}>
              Color de acento
            </ThemedText>
            <View style={styles.swatchRow}>
              {acentos.map((p) => (
                <Pressable key={p.value} onPress={() => setAccentColor(p.value)} style={styles.swatchWrap} accessibilityLabel={p.name}>
                  <View
                    style={[
                      styles.swatch,
                      { backgroundColor: colorDe(p), borderColor: accentColor === p.value ? theme.text : 'transparent' },
                    ]}>
                    {accentColor === p.value && <Ionicons name="checkmark" size={18} color={sobre(p.value)} />}
                  </View>
                  {/* One line, shrinking if needed: with the large text sizes "Turquesa" broke mid-word. */}
                  <ThemedText type="small" themeColor="textSecondary" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
                    {p.name}
                  </ThemedText>
                </Pressable>
              ))}
            </View>

            <ThemedText type="smallBold" style={styles.subTitle}>
              Tamaño del texto
            </ThemedText>
            <View style={styles.optionsRow}>
              {TEXT_SCALE_OPTIONS.map((o) => (
                <Option key={o.value} label={o.label} selected={textScale === o.value} onPress={() => setTextScale(o.value)} />
              ))}
            </View>
          </View>

          <SectionTitle>Entrenamiento</SectionTitle>
          <View style={[styles.card, theme.tarjeta]}>
            <RestStepper
              label="Descanso en ejercicios principales"
              starred
              hint="Los básicos pesados, marcados con estrella en tu rutina"
              seconds={settings.restBigSeconds}
              onChange={(s) => settings.setRestSeconds('big', s)}
            />
            <View style={[styles.divider, { backgroundColor: theme.border }]} />
            <RestStepper
              label="Descanso en el resto"
              hint="Se ajusta solo según lo dura que haya sido la serie"
              seconds={settings.restNormalSeconds}
              onChange={(s) => settings.setRestSeconds('normal', s)}
            />
            <View style={[styles.divider, { backgroundColor: theme.border }]} />
            <View style={styles.row}>
              <View style={[styles.rowIcon, { backgroundColor: theme.primarySoft }]}>
                <Ionicons name="volume-medium" size={17} color={theme.primary} />
              </View>
              <View style={{ flex: 1, gap: 1 }}>
                <ThemedText type="smallBold">Sonidos</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  Hierro al marcar una serie, la brasa al empezar y una campanada al terminar. Tu música solo baja un instante.
                </ThemedText>
              </View>
              <Switch
                value={settings.sonidos}
                onValueChange={(on) => {
                  settings.setSonidos(on);
                  if (on) sonar('serie');
                }}
                trackColor={{ true: theme.primary, false: theme.backgroundSelected }}
                thumbColor="#fff"
                accessibilityLabel="Sonidos"
              />
            </View>
            <View style={[styles.divider, { backgroundColor: theme.border }]} />
            <Row icon="list" title="Mi rutina" subtitle="Ejercicios, series y repeticiones de cada día" onPress={() => router.push('/rutina')} />
            {isAndroid && canControlDnd() && (
              <>
                <View style={[styles.divider, { backgroundColor: theme.border }]} />
                <View style={styles.row}>
                  <View style={[styles.rowIcon, { backgroundColor: theme.primarySoft }]}>
                    <Ionicons name="moon" size={17} color={theme.primary} />
                  </View>
                  <View style={{ flex: 1, gap: 1 }}>
                    <ThemedText type="smallBold">No molestar mientras entrenas</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      {dndEnabled && !dndAccess
                        ? 'Falta permitirlo en Android: toca el interruptor otra vez'
                        : 'Se activa al empezar y se quita al terminar. La alarma del descanso sigue sonando.'}
                    </ThemedText>
                  </View>
                  <Switch
                    value={dndEnabled && dndAccess}
                    onValueChange={handleDndToggle}
                    trackColor={{ true: theme.primary, false: theme.backgroundSelected }}
                    thumbColor="#fff"
                  />
                </View>
              </>
            )}
          </View>

          {isAndroid && (
            <>
              <SectionTitle>Pantalla de inicio</SectionTitle>
              <View style={[styles.card, theme.tarjeta]}>
                <Row
                  icon="apps"
                  title={widgetCount > 0 ? 'Widget puesto' : 'Añadir el widget'}
                  subtitle={
                    widgetCount > 0
                      ? 'Ya está en tu pantalla de inicio. Toca para añadir otro.'
                      : 'Lo que toca hoy, tu progreso y la racha, sin abrir la app'
                  }
                  onPress={handleAddWidget}
                />
              </View>
            </>
          )}

          {isAndroid && !ES_PUENTE && estaInstalada(PAQUETE_VIEJO) && (
            <>
              <SectionTitle>Mudanza</SectionTitle>
              <View style={[styles.card, theme.tarjeta]}>
                <Row
                  icon="trash-outline"
                  title="Desinstalar la app vieja"
                  subtitle="Nemeus 1.7 sigue en el móvil. Si ya están aquí tus entrenos, puedes quitarla."
                  onPress={() => abrirFichaApp(PAQUETE_VIEJO)}
                />
              </View>
            </>
          )}

          <SectionTitle>Elysium (PC)</SectionTitle>
          <View style={[styles.card, theme.tarjeta]}>
            <ElysiumCard />
          </View>

          <SectionTitle>Tu casa (Glaux, Kosmia)</SectionTitle>
          <View style={[styles.card, theme.tarjeta]}>
            <EcoCard />
          </View>

          <SectionTitle>Tus datos</SectionTitle>
          <View style={[styles.card, theme.tarjeta]}>
            <Row
              icon="document-text"
              title="Exportar en PDF"
              subtitle="Entrenamientos, peso y medidas, para leer o imprimir"
              busy={busy === 'pdf'}
              onPress={() => run('pdf', () => exportDataReport(db))}
            />
            <View style={[styles.divider, { backgroundColor: theme.border }]} />
            <Row
              icon="grid-outline"
              title="Exportar series a CSV"
              subtitle="Para abrir en Excel o Google Sheets"
              busy={busy === 'csv'}
              onPress={() => run('csv', () => exportSetsCsv(db))}
            />
            <View style={[styles.divider, { backgroundColor: theme.border }]} />
            <Row
              icon="save-outline"
              title="Hacer copia de seguridad"
              subtitle="Todos tus datos en un archivo: guárdalo en Drive, en tu correo…"
              busy={busy === 'backup'}
              onPress={() => run('backup', () => exportDatabaseBackup(db))}
            />
            <View style={[styles.divider, { backgroundColor: theme.border }]} />
            <Row
              icon="archive-outline"
              title="Exportar todo, con fotos"
              subtitle="Datos y fotos de progreso en un .zip: para otro móvil o para pasarte a la Nemeus nueva"
              busy={busy === 'todo'}
              onPress={() => run('todo', () => exportarTodo(db))}
            />
            <View style={[styles.divider, { backgroundColor: theme.border }]} />
            <Row
              icon="cloud-download-outline"
              title="Restaurar una copia"
              subtitle="Desde una copia (.db) o un «Exportar todo» (.zip): móvil nuevo, reinstalación…"
              busy={busy === 'restore'}
              onPress={handleRestore}
            />
            {isAndroid && (
              <>
                <View style={[styles.divider, { backgroundColor: theme.border }]} />
                <Row
                  icon="sync"
                  title={autoBackup?.folderUri ? 'Copia automática semanal' : 'Activar copia automática'}
                  subtitle={
                    autoBackup?.folderUri
                      ? `En «${autoBackup.folderName}»${autoBackup.lastDate ? ` · última: ${formatHuman(autoBackup.lastDate)}` : ''}`
                      : 'Elige una carpeta del móvil y se guarda una copia cada semana, sola'
                  }
                  busy={busy === 'auto'}
                  onPress={handleAutoBackup}
                />
              </>
            )}
          </View>
          <ThemedText type="small" themeColor="textSecondary" style={styles.footnote}>
            Las fotos de progreso se guardan dentro de la app y no van en la copia de seguridad.
          </ThemedText>

          {__DEV__ && (
            <>
              <SectionTitle>Desarrollo</SectionTitle>
              <View style={[styles.card, theme.tarjeta]}>
                <Row
                  icon="flask-outline"
                  title="Cargar datos de ejemplo"
                  subtitle="Solo en la versión de desarrollo: borra estos datos y pone 8 semanas de prueba"
                  onPress={() =>
                    Alert.alert('¿Cargar datos de ejemplo?', 'Se borran los entrenamientos, pesos y medidas de esta app de desarrollo.', [
                      { text: 'Cancelar', style: 'cancel' },
                      {
                        text: 'Cargar',
                        style: 'destructive',
                        onPress: async () => {
                          await sembrarDatosDemo(db, { reset: true });
                          await reloadAppAsync('Datos de ejemplo').catch(() => router.replace('/'));
                        },
                      },
                    ])
                  }
                />
              </View>
            </>
          )}

          <View style={styles.about}>
            <Ionicons name="barbell" size={22} color={theme.primary} />
            <ThemedText type="smallBold">Nemeus {versionApp()}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Sin cuentas ni nube: todo se guarda solo en este móvil.
            </ThemedText>
          </View>
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

function SectionTitle({ children }: { children: string }) {
  return (
    <ThemedText type="small" themeColor="textSecondary" style={styles.sectionTitle}>
      {children.toUpperCase()}
    </ThemedText>
  );
}

function Option({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable onPress={onPress} style={[styles.optionBtn, { backgroundColor: selected ? theme.primary : theme.backgroundSelected }]}>
      <ThemedText type="small" style={{ color: selected ? theme.sobrePrimario : theme.text, fontWeight: selected ? '700' : '500' }}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

function Row({
  icon,
  title,
  subtitle,
  busy,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle: string;
  busy?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable onPress={onPress} disabled={busy} style={({ pressed }) => [styles.row, { opacity: pressed || busy ? 0.6 : 1 }]}>
      <View style={[styles.rowIcon, { backgroundColor: theme.primarySoft }]}>
        {busy ? <ActivityIndicator size="small" color={theme.primary} /> : <Ionicons name={icon} size={17} color={theme.primary} />}
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <ThemedText type="smallBold">{title}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {subtitle}
        </ThemedText>
      </View>
      <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} />
    </Pressable>
  );
}

function RestStepper({
  label,
  hint,
  seconds,
  onChange,
  starred,
}: {
  label: string;
  hint: string;
  seconds: number;
  onChange: (s: number) => void;
  /** Marked with the same star the main lifts carry in the routine. */
  starred?: boolean;
}) {
  const theme = useTheme();
  return (
    <View style={styles.restRow}>
      <View style={{ flex: 1, gap: 1 }}>
        <ThemedText type="smallBold">
          {label}
          {starred && (
            <>
              {' '}
              <Ionicons name="star" size={13} color={theme.warning} />
            </>
          )}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {hint}
        </ThemedText>
      </View>
      <View style={styles.stepper}>
        <Pressable onPress={() => onChange(seconds - 15)} style={[styles.stepButton, { backgroundColor: theme.backgroundSelected }]} hitSlop={6}>
          <Ionicons name="remove" size={16} color={theme.text} />
        </Pressable>
        <ThemedText type="smallBold" style={styles.stepValue}>
          {formatRest(seconds)}
        </ThemedText>
        <Pressable onPress={() => onChange(seconds + 15)} style={[styles.stepButton, { backgroundColor: theme.backgroundSelected }]} hitSlop={6}>
          <Ionicons name="add" size={16} color={theme.text} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  scroll: { padding: Spacing.four, gap: Spacing.two, paddingBottom: Spacing.six },
  sectionTitle: { letterSpacing: 0.8, fontWeight: '700', marginTop: Spacing.three, marginLeft: Spacing.one },
  card: { borderRadius: Spacing.three, padding: Spacing.three, gap: Spacing.two },
  subTitle: { marginTop: Spacing.two },
  swatchRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  swatchWrap: { alignItems: 'center', gap: 4, width: 70 },
  swatch: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
  optionsRow: { flexDirection: 'row', gap: Spacing.two },
  optionBtn: { flex: 1, paddingVertical: Spacing.two, borderRadius: Spacing.two, alignItems: 'center' },
  divider: { height: StyleSheet.hairlineWidth, marginVertical: Spacing.one },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.one },
  rowIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  restRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stepButton: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  stepValue: { minWidth: 64, textAlign: 'center' },
  footnote: { marginHorizontal: Spacing.one },
  about: { alignItems: 'center', gap: 4, marginTop: Spacing.five },
});
