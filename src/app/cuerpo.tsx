import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, Keyboard, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CabeceraSeccion } from '@/components/CabeceraSeccion';
import { LineChart } from '@/components/LineChart';
import { ProgressPhotosCard } from '@/components/ProgressPhotosCard';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import {
  addBodyMeasurement,
  addWater,
  deleteBodyMeasurement,
  deleteBodyWeight,
  getSetting,
  getWaterForDate,
  listBodyMeasurements,
  listBodyWeights,
  listSleepLogs,
  setSetting,
  upsertBodyWeight,
  upsertSleepHours,
  type SleepEntry,
} from '@/db/queries';
import type { BodyMeasurementEntry, BodyWeightEntry } from '@/db/types';
import { useTheme } from '@/hooks/use-theme';
import { useRestBarSpace } from '@/components/RestTimerBar';
import { estimateBodyFatPercent } from '@/utils/analytics';
import { addDays, formatHuman, todayISO } from '@/utils/dates';

/** 76.8536 → "76,9" — one decimal, Spanish comma. */
function fmt(n: number): string {
  return String(Math.round(n * 10) / 10).replace('.', ',');
}

/** For each measurement, whether going up is good (arms, chest) or going down is (waist, hips). */
const UP_IS_GOOD: Record<string, boolean> = { waist: false, chest: true, arm: true, thigh: true, hip: false, neck: false };

const MEASUREMENT_FIELDS: { key: keyof Omit<BodyMeasurementEntry, 'id' | 'date'>; label: string }[] = [
  { key: 'waist', label: 'Cintura' },
  { key: 'chest', label: 'Pecho' },
  { key: 'arm', label: 'Brazo' },
  { key: 'thigh', label: 'Muslo' },
  { key: 'hip', label: 'Cadera' },
  { key: 'neck', label: 'Cuello' },
];

const WATER_GOAL_ML = 2000;
const WATER_STEP_ML = 250;

export default function CuerpoScreen() {
  const db = useSQLiteContext();
  const theme = useTheme();
  const restBarSpace = useRestBarSpace();

  const [weights, setWeights] = useState<BodyWeightEntry[]>([]);
  const [measurements, setMeasurements] = useState<BodyMeasurementEntry[]>([]);
  const [weightInput, setWeightInput] = useState('');
  const [showMeasurementForm, setShowMeasurementForm] = useState(false);
  const [measurementInputs, setMeasurementInputs] = useState<Record<string, string>>({});
  const [waterMl, setWaterMl] = useState(0);
  const [sleepLogs, setSleepLogs] = useState<SleepEntry[]>([]);
  const [sleepInput, setSleepInput] = useState('');
  const [heightCm, setHeightCm] = useState<number | null>(null);
  const [heightInput, setHeightInput] = useState('');
  const [editingHeight, setEditingHeight] = useState(false);
  const [goalKg, setGoalKg] = useState<number | null>(null);
  const [goalInput, setGoalInput] = useState('');
  const [editingGoal, setEditingGoal] = useState(false);

  const load = useCallback(async () => {
    const [w, m, water, sleep, height, goal] = await Promise.all([
      listBodyWeights(db),
      listBodyMeasurements(db),
      getWaterForDate(db, todayISO()),
      listSleepLogs(db),
      getSetting(db, 'heightCm'),
      getSetting(db, 'weightGoalKg'),
    ]);
    setGoalKg(goal && Number(goal) > 0 ? Number(goal) : null);
    setWeights(w);
    setMeasurements(m);
    setWaterMl(water);
    setSleepLogs(sleep);
    setHeightCm(height ? Number(height) : null);
  }, [db]);

  async function handleSaveHeight() {
    Keyboard.dismiss();
    const parsed = parseFloat(heightInput.replace(',', '.'));
    if (Number.isNaN(parsed) || parsed <= 0) return;
    await setSetting(db, 'heightCm', String(parsed));
    setHeightCm(parsed);
    setHeightInput('');
    setEditingHeight(false);
  }

  async function handleSaveGoal() {
    Keyboard.dismiss();
    const parsed = parseFloat(goalInput.replace(',', '.'));
    if (goalInput.trim() === '') {
      // Empty = remove the goal.
      await setSetting(db, 'weightGoalKg', '');
      setGoalKg(null);
    } else if (!Number.isNaN(parsed) && parsed > 20 && parsed < 400) {
      await setSetting(db, 'weightGoalKg', String(parsed));
      setGoalKg(parsed);
    } else {
      return;
    }
    setGoalInput('');
    setEditingGoal(false);
  }

  async function handleAddWater(deltaMl: number) {
    setWaterMl(await addWater(db, todayISO(), deltaMl));
  }

  async function handleSaveSleep() {
    Keyboard.dismiss();
    const parsed = parseFloat(sleepInput.replace(',', '.'));
    if (Number.isNaN(parsed) || parsed < 0 || parsed > 24) return;
    await upsertSleepHours(db, todayISO(), parsed);
    setSleepInput('');
    load();
  }

  useFocusEffect(
    useCallback(() => {
      load().catch((err) => console.warn('No se pudo cargar la pantalla', err));
    }, [load])
  );

  async function handleSaveWeight() {
    Keyboard.dismiss();
    const parsed = parseFloat(weightInput.replace(',', '.'));
    if (Number.isNaN(parsed) || parsed <= 0) return;
    await upsertBodyWeight(db, todayISO(), parsed);
    setWeightInput('');
    load();
  }

  async function handleSaveMeasurements() {
    Keyboard.dismiss();
    const parse = (v?: string) => {
      if (!v) return null;
      const n = parseFloat(v.replace(',', '.'));
      return Number.isNaN(n) ? null : n;
    };
    const entry = {
      date: todayISO(),
      waist: parse(measurementInputs.waist),
      chest: parse(measurementInputs.chest),
      arm: parse(measurementInputs.arm),
      thigh: parse(measurementInputs.thigh),
      hip: parse(measurementInputs.hip),
      neck: parse(measurementInputs.neck),
    };
    if (Object.values(entry).every((v, i) => i === 0 || v === null)) return;
    await addBodyMeasurement(db, entry);
    setMeasurementInputs({});
    setShowMeasurementForm(false);
    load();
  }

  const chronological = [...weights].reverse();
  const chartValues = chronological.map((w) => w.weight);
  const latest = weights[0];
  // Goal progress from the first weight ever logged towards the goal (works for losing or gaining).
  const startWeight = chronological[0]?.weight ?? null;
  const goalProgress =
    goalKg != null && latest && startWeight != null && startWeight !== goalKg
      ? Math.max(0, Math.min(1, (startWeight - latest.weight) / (startWeight - goalKg)))
      : null;
  const goalLeft = goalKg != null && latest ? Math.round((goalKg - latest.weight) * 10) / 10 : null;
  const previous = weights[1];
  const trendDelta = latest && previous ? Math.round((latest.weight - previous.weight) * 10) / 10 : null;
  // Against the closest entry from ~30 days ago — a steadier signal than entry-to-entry noise.
  const monthAgo = latest ? weights.find((w) => w.date <= addDays(latest.date, -28)) : undefined;
  const monthDelta = latest && monthAgo ? Math.round((latest.weight - monthAgo.weight) * 10) / 10 : null;

  const measurementTiles = MEASUREMENT_FIELDS.map((f) => {
    const withValue = measurements.filter((m) => m[f.key] != null);
    const current = withValue[0]?.[f.key] ?? null;
    const first = withValue[withValue.length - 1]?.[f.key] ?? null;
    const delta = current != null && first != null && withValue.length > 1 ? Math.round((current - first) * 10) / 10 : null;
    return { ...f, current, delta, good: delta == null || delta === 0 ? null : delta > 0 === UP_IS_GOOD[f.key] };
  }).filter((t) => t.current != null);

  const confirmDeleteWeight = (entry: BodyWeightEntry) => {
    Alert.alert('Borrar registro', `¿Borrar ${fmt(entry.weight)} kg del ${formatHuman(entry.date)}?`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Borrar', style: 'destructive', onPress: () => deleteBodyWeight(db, entry.id).then(load) },
    ]);
  };

  const confirmDeleteMeasurement = (entry: BodyMeasurementEntry) => {
    Alert.alert('Borrar medidas', `¿Borrar las medidas del ${formatHuman(entry.date)}?`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Borrar', style: 'destructive', onPress: () => deleteBodyMeasurement(db, entry.id).then(load) },
    ]);
  };

  const latestMeasurement = measurements[0];
  const bodyFatPercent =
    latestMeasurement?.waist != null && latestMeasurement?.neck != null && heightCm != null
      ? estimateBodyFatPercent(latestMeasurement.waist, latestMeasurement.neck, heightCm)
      : null;

  return (
    <ThemedView style={styles.fill}>
      <SafeAreaView style={styles.fill} edges={['top']}>
        {/* Android draws edge to edge, so the window no longer shrinks for the keyboard by itself:
            without this the sleep/measurement fields end up hidden behind it. */}
        <KeyboardAvoidingView style={styles.fill} behavior="padding">
        <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: Spacing.six + restBarSpace }]} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <CabeceraSeccion titulo="Cuerpo" estiloTitulo={styles.title} />

          <View style={[styles.card, theme.tarjeta]}>
            <View style={styles.cardHeaderRow}>
              <ThemedText type="smallBold">Peso corporal</ThemedText>
              {latest && (
                <ThemedText type="small" themeColor="textSecondary">
                  Última: {formatHuman(latest.date)}
                </ThemedText>
              )}
            </View>

            {latest && (
              <View style={styles.currentWeightRow}>
                <ThemedText type="title" style={styles.currentWeight}>
                  {fmt(latest.weight)} kg
                </ThemedText>
                {trendDelta !== null && trendDelta !== 0 && (
                  <ThemedText type="small" themeColor="textSecondary">
                    {trendDelta > 0 ? '+' : ''}
                    {fmt(trendDelta)} kg desde el registro anterior
                    {monthDelta !== null ? ` · ${monthDelta > 0 ? '+' : ''}${fmt(monthDelta)} kg en un mes` : ''}
                  </ThemedText>
                )}
              </View>
            )}

            {editingGoal ? (
              <View style={styles.addRow}>
                <TextInput
                  value={goalInput}
                  onChangeText={setGoalInput}
                  placeholder="Peso meta (kg) · vacío = quitar"
                  placeholderTextColor={theme.textSecondary}
                  keyboardType="decimal-pad"
                  autoFocus
                  style={[styles.input, { color: theme.text, borderColor: theme.border, flex: 1 }]}
                />
                <Pressable onPress={handleSaveGoal} style={[styles.saveButton, { backgroundColor: theme.primary }]}>
                  <Ionicons name="checkmark" size={20} color={theme.sobrePrimario} />
                </Pressable>
              </View>
            ) : goalKg != null ? (
              <Pressable
                onPress={() => {
                  setGoalInput(fmt(goalKg));
                  setEditingGoal(true);
                }}
                style={styles.goalBox}>
                <View style={styles.goalTop}>
                  <Ionicons name="flag" size={14} color={theme.primary} />
                  <ThemedText type="small" style={{ flex: 1, fontWeight: '600' }}>
                    {goalLeft != null && Math.abs(goalLeft) < 0.05
                      ? `¡Meta de ${fmt(goalKg)} kg alcanzada!`
                      : goalLeft != null
                        ? `Meta ${fmt(goalKg)} kg · ${goalLeft < 0 ? 'te quedan' : 'te faltan'} ${fmt(Math.abs(goalLeft))} kg`
                        : `Meta ${fmt(goalKg)} kg`}
                  </ThemedText>
                  <Ionicons name="pencil" size={13} color={theme.textSecondary} />
                </View>
                {goalProgress != null && (
                  <View style={[styles.goalTrack, { backgroundColor: theme.backgroundSelected }]}>
                    <View style={[styles.goalFill, { backgroundColor: theme.primary, width: `${goalProgress * 100}%` }]} />
                  </View>
                )}
              </Pressable>
            ) : latest ? (
              <Pressable onPress={() => setEditingGoal(true)} style={styles.goalLink} hitSlop={6}>
                <Ionicons name="flag-outline" size={14} color={theme.primary} />
                <ThemedText type="small" themeColor="primary">
                  Ponerme una meta de peso
                </ThemedText>
              </Pressable>
            ) : null}

            {chartValues.length > 1 && (
              <View style={styles.chartWrap}>
                <LineChart values={chartValues} color={theme.primary} height={80} />
              </View>
            )}

            <View style={styles.addRow}>
              <TextInput
                value={weightInput}
                onChangeText={setWeightInput}
                placeholder="Peso de hoy (kg)"
                placeholderTextColor={theme.textSecondary}
                keyboardType="decimal-pad"
                style={[styles.input, { color: theme.text, borderColor: theme.border, flex: 1 }]}
              />
              <Pressable
                onPress={handleSaveWeight}
                style={[styles.saveButton, { backgroundColor: theme.primary }]}>
                <Ionicons name="add" size={20} color={theme.sobrePrimario} />
              </Pressable>
            </View>

            {weights.length > 0 && (
              <View style={styles.historyList}>
                {weights.slice(0, 8).map((w) => (
                  <Pressable key={w.id} onLongPress={() => confirmDeleteWeight(w)} style={styles.historyRow}>
                    <ThemedText type="small" themeColor="textSecondary">
                      {formatHuman(w.date)}
                    </ThemedText>
                    <ThemedText type="small">{fmt(w.weight)} kg</ThemedText>
                  </Pressable>
                ))}
                <ThemedText type="small" themeColor="textSecondary" style={styles.hint}>
                  Mantén pulsado un registro para borrarlo.
                </ThemedText>
              </View>
            )}
          </View>

          <ProgressPhotosCard />

          <View style={[styles.card, theme.tarjeta]}>
            <Pressable
              onPress={() => setShowMeasurementForm((v) => !v)}
              style={styles.cardHeaderRow}>
              <ThemedText type="smallBold">Medidas corporales</ThemedText>
              <View style={styles.headerAction}>
                <ThemedText type="small" themeColor="primary" style={{ fontWeight: '700' }}>
                  {showMeasurementForm ? 'Cerrar' : '+ Añadir'}
                </ThemedText>
                <Ionicons name={showMeasurementForm ? 'chevron-up' : 'chevron-down'} size={16} color={theme.primary} />
              </View>
            </Pressable>

            {showMeasurementForm && (
              <View style={styles.measurementForm}>
                {MEASUREMENT_FIELDS.map((f) => (
                  <View key={f.key} style={styles.measurementInputRow}>
                    <ThemedText type="small" style={styles.measurementLabel}>
                      {f.label}
                    </ThemedText>
                    <TextInput
                      value={measurementInputs[f.key] ?? ''}
                      onChangeText={(t) => setMeasurementInputs((prev) => ({ ...prev, [f.key]: t }))}
                      // Your last value as a guide ("82,2"), so you only type what changed.
                      placeholder={(() => {
                        const last = measurements.find((m) => m[f.key] != null)?.[f.key];
                        return last != null ? fmt(last as number) : 'cm';
                      })()}
                      placeholderTextColor={theme.textSecondary}
                      keyboardType="decimal-pad"
                      style={[styles.input, { color: theme.text, borderColor: theme.border, width: 80 }]}
                    />
                    <ThemedText type="small" themeColor="textSecondary" style={styles.measurementUnit}>
                      cm
                    </ThemedText>
                  </View>
                ))}
                <Pressable
                  onPress={handleSaveMeasurements}
                  style={[styles.primaryButton, { backgroundColor: theme.primary }]}>
                  <ThemedText type="smallBold" themeColor="sobrePrimario">
                    Guardar medidas de hoy
                  </ThemedText>
                </Pressable>
              </View>
            )}

            {measurementTiles.length > 0 && (
              <View style={styles.tilesGrid}>
                {measurementTiles.map((t) => (
                  <View key={t.key} style={[styles.tile, { backgroundColor: theme.backgroundSelected }]}>
                    <ThemedText type="small" themeColor="textSecondary">
                      {t.label}
                    </ThemedText>
                    <ThemedText type="smallBold" style={styles.tileValue}>
                      {fmt(t.current!)} <ThemedText type="small" themeColor="textSecondary">cm</ThemedText>
                    </ThemedText>
                    {t.delta != null && t.delta !== 0 && (
                      <View style={styles.inlineEdit}>
                        <Ionicons
                          name={t.delta > 0 ? 'caret-up' : 'caret-down'}
                          size={12}
                          color={t.good ? theme.success : theme.danger}
                        />
                        <ThemedText type="small" style={{ color: t.good ? theme.success : theme.danger, fontWeight: '700' }}>
                          {t.delta > 0 ? '+' : ''}
                          {fmt(t.delta)}
                        </ThemedText>
                      </View>
                    )}
                  </View>
                ))}
              </View>
            )}
            {measurementTiles.length > 0 && (
              <ThemedText type="small" themeColor="textSecondary">
                Cambio desde tu primera medida.
              </ThemedText>
            )}

            {measurements.length > 0 && (
              <View style={styles.historyList}>
                {measurements.slice(0, 5).map((m) => (
                  <Pressable key={m.id} onLongPress={() => confirmDeleteMeasurement(m)} style={styles.measureEntry}>
                    <ThemedText type="small" style={{ fontWeight: '700' }}>
                      {formatHuman(m.date)}
                    </ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      {MEASUREMENT_FIELDS.filter((f) => m[f.key] != null)
                        .map((f) => `${f.label} ${fmt(m[f.key]!)}`)
                        .join(' · ')}
                    </ThemedText>
                  </Pressable>
                ))}
              </View>
            )}
          </View>

          <View style={[styles.card, theme.tarjeta]}>
            <View style={styles.cardHeaderRow}>
              <ThemedText type="smallBold">% de grasa estimado</ThemedText>
              {heightCm != null && !editingHeight && (
                <Pressable onPress={() => setEditingHeight(true)} hitSlop={8} style={styles.inlineEdit}>
                  <ThemedText type="small" themeColor="textSecondary">
                    Altura: {heightCm} cm
                  </ThemedText>
                  <Ionicons name="pencil" size={13} color={theme.textSecondary} />
                </Pressable>
              )}
            </View>
            {heightCm == null || editingHeight ? (
              <View style={styles.addRow}>
                <TextInput
                  value={heightInput}
                  onChangeText={setHeightInput}
                  placeholder="Tu altura (cm), una vez"
                  placeholderTextColor={theme.textSecondary}
                  keyboardType="decimal-pad"
                  style={[styles.input, { color: theme.text, borderColor: theme.border, flex: 1 }]}
                />
                <Pressable onPress={handleSaveHeight} style={[styles.saveButton, { backgroundColor: theme.primary }]}>
                  <Ionicons name="checkmark" size={20} color={theme.sobrePrimario} />
                </Pressable>
              </View>
            ) : bodyFatPercent != null ? (
              <>
                <ThemedText type="subtitle" style={styles.currentWeight}>
                  {fmt(bodyFatPercent)} %
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  Con tu última cintura, cuello y altura (método Navy). Es una estimación.
                </ThemedText>
              </>
            ) : (
              <ThemedText type="small" themeColor="textSecondary">
                Añade cintura y cuello en Medidas corporales para calcularlo (método Navy, estimado).
              </ThemedText>
            )}
          </View>

          <View style={[styles.card, theme.tarjeta]}>
            <View style={styles.cardHeaderRow}>
              <ThemedText type="smallBold">Agua de hoy</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {waterMl} / {WATER_GOAL_ML} ml
              </ThemedText>
            </View>
            <View style={[styles.waterTrack, { backgroundColor: theme.backgroundSelected }]}>
              <View
                style={[
                  styles.waterFill,
                  { backgroundColor: theme.primary, width: `${Math.min(100, (waterMl / WATER_GOAL_ML) * 100)}%` },
                ]}
              />
            </View>
            <View style={styles.waterButtons}>
              <Pressable
                onPress={() => handleAddWater(-WATER_STEP_ML)}
                style={[styles.waterBtn, { borderColor: theme.border }]}>
                <Ionicons name="remove" size={18} color={theme.text} />
              </Pressable>
              <ThemedText type="small" themeColor="textSecondary">
                vasos de {WATER_STEP_ML} ml
              </ThemedText>
              <Pressable
                onPress={() => handleAddWater(WATER_STEP_ML)}
                style={[styles.waterBtn, { backgroundColor: theme.primary }]}>
                <Ionicons name="add" size={18} color={theme.sobrePrimario} />
              </Pressable>
            </View>
          </View>

          <View style={[styles.card, theme.tarjeta]}>
            <ThemedText type="smallBold">Sueño</ThemedText>
            {sleepLogs.length > 1 && (
              <View style={styles.chartWrap}>
                <LineChart
                  values={[...sleepLogs].reverse().map((s) => s.hours)}
                  color={theme.primary}
                  height={70}
                />
              </View>
            )}
            <View style={styles.addRow}>
              <TextInput
                value={sleepInput}
                onChangeText={setSleepInput}
                placeholder="Horas dormidas hoy"
                placeholderTextColor={theme.textSecondary}
                keyboardType="decimal-pad"
                style={[styles.input, { color: theme.text, borderColor: theme.border, flex: 1 }]}
              />
              <Pressable onPress={handleSaveSleep} style={[styles.saveButton, { backgroundColor: theme.primary }]}>
                <Ionicons name="add" size={20} color={theme.sobrePrimario} />
              </Pressable>
            </View>
            {sleepLogs.length > 0 && (
              <View style={styles.historyList}>
                {sleepLogs.slice(0, 6).map((s) => (
                  <View key={s.date} style={styles.historyRow}>
                    <ThemedText type="small" themeColor="textSecondary">
                      {formatHuman(s.date)}
                    </ThemedText>
                    <ThemedText type="small">{fmt(s.hours)} h</ThemedText>
                  </View>
                ))}
              </View>
            )}
          </View>
        </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  inlineEdit: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  fill: { flex: 1 },
  scroll: {
    padding: Spacing.four,
    gap: Spacing.three,
    paddingBottom: Spacing.six,
  },
  title: {
    fontSize: 30,
    lineHeight: 36,
    marginBottom: Spacing.two,
  },
  card: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  currentWeightRow: {
    gap: 2,
  },
  goalBox: {
    gap: 6,
  },
  goalTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  goalTrack: {
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
  },
  goalFill: {
    height: 6,
    borderRadius: 3,
  },
  goalLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
  },
  currentWeight: {
    fontSize: 32,
    lineHeight: 38,
  },
  chartWrap: {
    marginVertical: Spacing.two,
  },
  addRow: {
    flexDirection: 'row',
    gap: Spacing.two,
    alignItems: 'center',
  },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: 10,
    fontSize: 15,
  },
  saveButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  historyList: {
    marginTop: Spacing.two,
    gap: 6,
  },
  historyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  measurementForm: {
    gap: Spacing.two,
    marginTop: Spacing.two,
  },
  measurementInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  measurementLabel: {
    flex: 1,
  },
  measurementUnit: {
    width: 28,
    textAlign: 'right',
  },
  primaryButton: {
    marginTop: Spacing.two,
    paddingVertical: Spacing.three,
    borderRadius: Spacing.three,
    alignItems: 'center',
  },
  headerAction: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  hint: { marginTop: 2, fontStyle: 'italic' },
  tilesGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two, marginTop: Spacing.two },
  tile: { flexBasis: '31%', flexGrow: 1, borderRadius: Spacing.two, padding: Spacing.two, gap: 1 },
  tileValue: { fontSize: 18, lineHeight: 24 },
  measureEntry: { gap: 1, paddingVertical: 2 },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.three,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  waterTrack: {
    height: 10,
    borderRadius: 5,
    overflow: 'hidden',
  },
  waterFill: {
    height: '100%',
    borderRadius: 5,
  },
  waterButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    marginTop: Spacing.one,
  },
  waterBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
});
