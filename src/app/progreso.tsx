import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Sharing from 'expo-sharing';
import ViewShot, { type ViewShotRef } from 'react-native-view-shot';

import { CabeceraSeccion } from '@/components/CabeceraSeccion';
import { BentoProgresoNemeus } from '@/components/nemeus/ProgresoNemeus';
import { CircularCalendar } from '@/components/CircularCalendar';
import { LineChart } from '@/components/LineChart';
import { ActivityHeatmap } from '@/components/ActivityHeatmap';
import { MuscleRecoveryCard } from '@/components/MuscleRecoveryCard';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import {
  getAllWorkouts,
  getRecentPRs,
  getTonnageBetween,
  getSetting,
  getTotalPRCount,
  getWeeklyVolumeByMuscleGroup,
  setSetting,
  type MuscleGroupVolume,
  type RecentPR,
  getDailyCompletedSets,
  getLastTrainedByMuscle,
  type MuscleLastTrained,
} from '@/db/queries';
import type { Workout } from '@/db/types';
import { useTheme } from '@/hooks/use-theme';
import { useRestBarSpace } from '@/components/RestTimerBar';
import { addDays, capitalize, datesInMonth, formatHuman, MONTH_NAMES_ES, parseISODate, todayISO } from '@/utils/dates';
import { buildMonthDayLevels } from '@/utils/analytics';
import { computeMonthStats, computeStreaks, computeOverallStats, computeWeekStreak } from '@/utils/streaks';
import { computeAchievements, type Achievement } from '@/constants/achievements';
import { mergeByShortGroup, shortMuscleGroup } from '@/utils/muscles';
import { cargarProgresoEjercicios, elQueMasSube, fmtKg, type ExerciseProgress } from '@/utils/progresoEjercicios';

const PR_WINDOW_DAYS = 30;
const PR_PREVIEW = 5;
/** The deload check and the «Tus ejercicios» card look at the routine's first 8 (the page has them all). */
const MAX_PROGRESS_CHARTS = 8;
const VOLUME_WINDOW_DAYS = 7;
/** Once dismissed, the deload suggestion stays hidden this long (it used to come back on every visit). */
const DELOAD_SNOOZE_DAYS = 7;

export default function ProgresoScreen() {
  const db = useSQLiteContext();
  const theme = useTheme();
  const restBarSpace = useRestBarSpace();
  const router = useRouter();
  const shareRef = useRef<ViewShotRef>(null);

  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<ExerciseProgress[]>([]);
  const [allWorkouts, setAllWorkouts] = useState<Workout[]>([]);
  const [monthPct, setMonthPct] = useState<{ current: number; previous: number }>({
    current: 0,
    previous: 0,
  });
  const [recentPRs, setRecentPRs] = useState<RecentPR[]>([]);
  const [showAllPRs, setShowAllPRs] = useState(false);
  // Nemeus: kilos movidos en los últimos 7 días y en los 7 de antes.
  const [tonelaje, setTonelaje] = useState<{ ahora: number; antes: number }>({ ahora: 0, antes: 0 });
  const scrollRef = useRef<ScrollView>(null);
  const yRecords = useRef(0);
  // One line per exercise (its best new mark), newest first — several sets breaking the record
  // on the same exercise would otherwise fill the list with near-duplicates.
  const prList = useMemo(() => {
    const best = new Map<number, RecentPR>();
    for (const pr of recentPRs) {
      const cur = best.get(pr.exerciseId);
      if (!cur || pr.weight > cur.weight) best.set(pr.exerciseId, pr);
    }
    return [...best.values()].sort((a, b) => b.date.localeCompare(a.date));
  }, [recentPRs]);
  const [weeklyVolume, setWeeklyVolume] = useState<MuscleGroupVolume[]>([]);
  const [dailySets, setDailySets] = useState<Map<string, number>>(new Map());
  const [lastTrained, setLastTrained] = useState<MuscleLastTrained[]>([]);
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [sharing, setSharing] = useState(false);
  const [deloadExercises, setDeloadExercises] = useState<string[]>([]);
  const [deloadDismissed, setDeloadDismissed] = useState(false);

  const now = new Date();
  const [calView, setCalView] = useState<'month' | 'year'>('month');
  const [calYear, setCalYear] = useState(now.getFullYear());
  const [calMonth, setCalMonth] = useState(now.getMonth());

  const load = useCallback(async () => {
    const { items: results, descarga } = await cargarProgresoEjercicios(db, MAX_PROGRESS_CHARTS);
    setItems(results);
    setDeloadExercises(descarga);
    const snoozedAt = await getSetting(db, 'deloadDismissedAt');
    setDeloadDismissed(
      !!snoozedAt && (Date.now() - parseISODate(snoozedAt).getTime()) / 86400000 < DELOAD_SNOOZE_DAYS
    );

    const today = todayISO();
    const nowDate = new Date();
    const workouts = await getAllWorkouts(db);
    setAllWorkouts(workouts);

    const currentStats = computeMonthStats(workouts, nowDate.getFullYear(), nowDate.getMonth());
    const prevDate = new Date(nowDate.getFullYear(), nowDate.getMonth() - 1, 1);
    const prevStats = computeMonthStats(workouts, prevDate.getFullYear(), prevDate.getMonth());
    setMonthPct({ current: currentStats.percentage, previous: prevStats.percentage });

    setRecentPRs(await getRecentPRs(db, addDays(today, -PR_WINDOW_DAYS)));
    const [ahora, antes] = await Promise.all([
      getTonnageBetween(db, addDays(today, -6), today),
      getTonnageBetween(db, addDays(today, -13), addDays(today, -7)),
    ]);
    setTonelaje({ ahora, antes });
    setWeeklyVolume(mergeByShortGroup(await getWeeklyVolumeByMuscleGroup(db, addDays(today, -VOLUME_WINDOW_DAYS))));
    setDailySets(await getDailyCompletedSets(db, addDays(today, -7 * 27)));
    setLastTrained(await getLastTrainedByMuscle(db));

    const totalPRs = await getTotalPRCount(db);
    const { best } = computeStreaks(workouts);
    const { totalCompleted } = computeOverallStats(workouts);
    setAchievements(
      computeAchievements({ bestStreak: best, totalCompletedWorkouts: totalCompleted, totalPRs })
    );

    setLoading(false);
  }, [db]);

  const todayIso = todayISO();
  const nemeus = theme.diseno.id === 'nemeus';
  const masSube = useMemo(() => elQueMasSube(items), [items]);
  const semanasPlan = useMemo(() => computeWeekStreak(allWorkouts), [allWorkouts]);
  // Ring colours by day level: none, marked (rest/sick/travel), half-done, trained. The soft theme
  // tones were too dark to tell apart from the empty track.
  const ringColors: [string, string, string, string] = [
    theme.backgroundSelected,
    `${theme.warning}B3`,
    `${theme.primary}80`,
    theme.primary,
  ];
  const monthDays = useMemo(
    () => buildMonthDayLevels(allWorkouts, calYear, calMonth, datesInMonth),
    [allWorkouts, calYear, calMonth]
  );
  const trainedDays = monthDays.filter((d) => d.level === 3).length;
  const monthStats = useMemo(() => computeMonthStats(allWorkouts, calYear, calMonth), [allWorkouts, calYear, calMonth]);
  // Built by hand rather than with textTransform: on Android a capitalized label is measured
  // before the transform and ends up clipped and off-centre ("Octubre" instead of "Octubre 2026").
  const calTitle = calView === 'month' ? capitalize(`${MONTH_NAMES_ES[calMonth]} ${calYear}`) : `${calYear}`;
  const canGoNext =
    calView === 'month'
      ? calYear < now.getFullYear() || (calYear === now.getFullYear() && calMonth < now.getMonth())
      : calYear < now.getFullYear();

  // The 12 months of calYear as small rings, for the year view.
  const monthsGrid = useMemo(
    () =>
      MONTH_NAMES_ES.map((name, m) => {
        const days = buildMonthDayLevels(allWorkouts, calYear, m, datesInMonth);
        return { month: m, name, days, trained: days.filter((d) => d.level === 3).length };
      }),
    [allWorkouts, calYear]
  );
  const yearTrainedDays = monthsGrid.reduce((sum, m) => sum + m.trained, 0);

  const goPrev = () => {
    if (calView === 'month') {
      if (calMonth === 0) {
        setCalMonth(11);
        setCalYear((y) => y - 1);
      } else {
        setCalMonth((m) => m - 1);
      }
    } else {
      setCalYear((y) => y - 1);
    }
  };
  const goNext = () => {
    if (!canGoNext) return;
    if (calView === 'month') {
      if (calMonth === 11) {
        setCalMonth(0);
        setCalYear((y) => y + 1);
      } else {
        setCalMonth((m) => m + 1);
      }
    } else {
      setCalYear((y) => y + 1);
    }
  };

  const handleShareCircle = async () => {
    if (sharing || !shareRef.current) return;
    setSharing(true);
    try {
      const uri = await shareRef.current.capture();
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Compartir progreso' });
      }
    } catch (err) {
      console.warn('Failed to share progress circle', err);
    } finally {
      setSharing(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      load().catch((err) => console.warn('No se pudo cargar la pantalla', err));
    }, [load])
  );

  if (loading) {
    return (
      <ThemedView style={styles.centerFill}>
        <ActivityIndicator color={theme.primary} />
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.fill}>
      <SafeAreaView style={styles.fill} edges={['top']}>
        <ScrollView ref={scrollRef} contentContainerStyle={[styles.scroll, { paddingBottom: Spacing.six + restBarSpace }]} showsVerticalScrollIndicator={false}>
          <CabeceraSeccion titulo={nemeus ? 'Tu progreso' : 'Progreso'} estiloTitulo={styles.title} />

          {nemeus && (
            <BentoProgresoNemeus
              semanas={semanasPlan}
              volumen={tonelaje.ahora}
              volumenAntes={tonelaje.antes}
              records={prList.length}
              onRecords={
                prList.length > 0
                  ? () => scrollRef.current?.scrollTo({ y: Math.max(0, yRecords.current - 12), animated: true })
                  : undefined
              }
            />
          )}

          {deloadExercises.length > 0 && !deloadDismissed && (
            <View style={[styles.deloadCard, { backgroundColor: theme.warningSoft }]}>
              <View style={styles.deloadTextCol}>
                <View style={styles.iconLabel}>
                  <Ionicons name="battery-half" size={18} color={theme.warning} />
                  <ThemedText type="smallBold" style={{ color: theme.warning, flexShrink: 1 }}>
                    Quizás toca una semana de descarga
                  </ThemedText>
                </View>
                <ThemedText type="small" themeColor="textSecondary" style={styles.deloadBody}>
                  {deloadExercises.join(', ')} llevan sus últimas sesiones estancadas y con esfuerzo
                  alto. Una semana más suave (menos peso o menos series) puede ayudar a seguir
                  progresando.
                </ThemedText>
              </View>
              <Pressable
                onPress={() => {
                  setDeloadDismissed(true);
                  setSetting(db, 'deloadDismissedAt', todayISO()).catch(() => {});
                }}
                hitSlop={8}>
                <Ionicons name="close" size={18} color={theme.textSecondary} />
              </Pressable>
            </View>
          )}

          {/* «Tus ejercicios» tiene su propia página: aquí, al final, alargaba mucho Progreso. */}
          <Pressable
            onPress={() => router.push('/ejercicios')}
            accessibilityRole="button"
            style={({ pressed }) => [styles.card, styles.entrada, theme.tarjeta, { opacity: pressed ? 0.7 : 1 }]}>
            <View style={[styles.entradaIcono, { backgroundColor: theme.primarySoft }]}>
              <Ionicons name="trending-up" size={22} color={theme.primary} />
            </View>
            <View style={styles.entradaTexto}>
              <ThemedText type="smallBold">Tus ejercicios</ThemedText>
              {/* Los kilos van primero: si el nombre es largo, se corta el nombre y no la cifra. */}
              <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                {masSube ? (
                  <>
                    <ThemedText type="smallBold" themeColor="success">
                      +{fmtKg(masSube.deltaFromFirst)}
                      {'\u00A0'}kg
                    </ThemedText>
                    {'  '}
                    {masSube.name}
                  </>
                ) : items.length > 0 ? (
                  'El peso de cada ejercicio, sesión a sesión'
                ) : (
                  'Aquí verás cómo sube el peso de cada ejercicio'
                )}
              </ThemedText>
            </View>
            {masSube && (
              <View style={styles.entradaGrafica}>
                <LineChart values={masSube.values} color={theme.primary} height={34} />
              </View>
            )}
            <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} />
          </Pressable>

          <View style={[styles.card, theme.tarjeta]}>
            <View style={styles.cardHeader}>
              <View style={styles.viewToggle}>
                {(['month', 'year'] as const).map((v) => (
                  <Pressable
                    key={v}
                    onPress={() => setCalView(v)}
                    style={[
                      styles.viewToggleBtn,
                      { backgroundColor: calView === v ? theme.primary : 'transparent' },
                    ]}>
                    <ThemedText
                      type="small"
                      themeColor={calView === v ? undefined : 'textSecondary'}
                      style={calView === v ? [styles.viewToggleActiveText, { color: theme.sobrePrimario }] : undefined}>
                      {v === 'month' ? 'Mes' : 'Año'}
                    </ThemedText>
                  </Pressable>
                ))}
              </View>
              <Pressable onPress={handleShareCircle} disabled={sharing} hitSlop={8}>
                {sharing ? (
                  <ActivityIndicator size="small" color={theme.primary} />
                ) : (
                  <Ionicons name="share-outline" size={20} color={theme.textSecondary} />
                )}
              </Pressable>
            </View>

            <View style={styles.calNavRow}>
              <Pressable
                onPress={goPrev}
                hitSlop={10}
                accessibilityLabel={calView === 'month' ? 'Mes anterior' : 'Año anterior'}
                style={[styles.calNavArrow, { backgroundColor: theme.backgroundSelected }]}>
                <Ionicons name="chevron-back" size={18} color={theme.text} />
              </Pressable>
              <ThemedText type="smallBold" style={styles.calTitle}>
                {calTitle}
              </ThemedText>
              <Pressable
                onPress={goNext}
                disabled={!canGoNext}
                hitSlop={10}
                accessibilityLabel={calView === 'month' ? 'Mes siguiente' : 'Año siguiente'}
                style={[styles.calNavArrow, { backgroundColor: theme.backgroundSelected, opacity: canGoNext ? 1 : 0.3 }]}>
                <Ionicons name="chevron-forward" size={18} color={theme.text} />
              </Pressable>
            </View>

            <ViewShot
              ref={shareRef}
              options={{ format: 'png', quality: 1 }}
              style={[styles.shareCapture, theme.tarjeta]}>
              {calView === 'month' ? (
                <>
                  <CircularCalendar
                    days={monthDays}
                    size={236}
                    markIndex={monthDays.findIndex((d) => d.date === todayIso)}
                    markColor={theme.text}
                    trackColor={theme.backgroundSelected}
                    levelColors={ringColors}>
                    <ThemedText style={[styles.ringNumber, { color: theme.text }]}>{trainedDays}</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      {trainedDays === 1 ? 'día entrenado' : 'días entrenados'}
                    </ThemedText>
                    {monthStats.plannedSoFar > 0 && (
                      <ThemedText type="smallBold" style={{ color: theme.primary, marginTop: 2 }}>
                        {monthStats.percentage}% constancia
                      </ThemedText>
                    )}
                  </CircularCalendar>
                  <View style={styles.legendRow}>
                    <LegendDot color={ringColors[3]} label="Entrenado" />
                    <LegendDot color={ringColors[2]} label="A medias" />
                    <LegendDot color={ringColors[1]} label="Día marcado" />
                  </View>
                  <ThemedText type="small" themeColor="textSecondary" style={styles.tapHint}>
                    Día 1 arriba · el punto blanco es hoy
                  </ThemedText>
                </>
              ) : (
                <>
                  <View style={styles.yearGrid}>
                    {monthsGrid.map((m) => {
                      const isCurrent = calYear === now.getFullYear() && m.month === now.getMonth();
                      const isFuture = calYear > now.getFullYear() || (calYear === now.getFullYear() && m.month > now.getMonth());
                      return (
                        <Pressable
                          key={m.month}
                          onPress={() => {
                            setCalMonth(m.month);
                            setCalView('month');
                          }}
                          accessibilityLabel={`${m.name}: ${m.trained} días entrenados`}
                          style={({ pressed }) => [styles.yearCell, { opacity: isFuture ? 0.35 : pressed ? 0.6 : 1 }]}>
                          <CircularCalendar
                            days={m.days}
                            size={84}
                            strokeWidth={7}
                            markIndex={isCurrent ? m.days.findIndex((d) => d.date === todayIso) : null}
                            markColor={theme.text}
                            trackColor={theme.backgroundSelected}
                            levelColors={ringColors}>
                            <ThemedText type="smallBold" style={{ fontSize: 17, lineHeight: 22 }}>
                              {m.trained}
                            </ThemedText>
                          </CircularCalendar>
                          <ThemedText
                            type="small"
                            style={{ fontWeight: isCurrent ? '800' : '600', color: isCurrent ? theme.primary : theme.textSecondary }}>
                            {capitalize(m.name.slice(0, 3))}
                          </ThemedText>
                        </Pressable>
                      );
                    })}
                  </View>
                  <ThemedText type="small" themeColor="textSecondary" style={styles.tapHint}>
                    {yearTrainedDays} {yearTrainedDays === 1 ? 'día entrenado' : 'días entrenados'} en {calYear} · toca un mes para verlo
                  </ThemedText>
                </>
              )}
            </ViewShot>
          </View>

          {dailySets.size > 0 && (
            <View style={[styles.card, theme.tarjeta]}>
              <ThemedText type="smallBold" style={{ marginBottom: Spacing.two }}>
                Actividad (últimos 6 meses)
              </ThemedText>
              <ActivityHeatmap counts={dailySets} today={todayIso} />
            </View>
          )}

          <View style={[styles.card, theme.tarjeta]}>
            <ThemedText type="smallBold" style={{ marginBottom: Spacing.two }}>
              Constancia este mes vs. anterior
            </ThemedText>
            <View style={styles.monthCompareRow}>
              <View style={styles.monthCompareCol}>
                <ThemedText type="subtitle" style={styles.weightValue}>
                  {monthPct.current}%
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  Este mes
                </ThemedText>
              </View>
              <Ionicons
                name={
                  monthPct.current > monthPct.previous
                    ? 'trending-up'
                    : monthPct.current < monthPct.previous
                      ? 'trending-down'
                      : 'remove'
                }
                size={20}
                color={
                  monthPct.current > monthPct.previous
                    ? theme.success
                    : monthPct.current < monthPct.previous
                      ? theme.danger
                      : theme.textSecondary
                }
              />
              <View style={styles.monthCompareCol}>
                <ThemedText type="subtitle" style={[styles.weightValue, { color: theme.textSecondary }]}>
                  {monthPct.previous}%
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  Mes anterior
                </ThemedText>
              </View>
            </View>
          </View>

          {recentPRs.length > 0 && (
            <View style={[styles.card, theme.tarjeta]} onLayout={(e) => (yRecords.current = e.nativeEvent.layout.y)}>
              <View style={[styles.iconLabel, { marginBottom: Spacing.two }]}>
                <Ionicons name="trophy" size={16} color={theme.warning} />
                <ThemedText type="smallBold">Récords de los últimos {PR_WINDOW_DAYS} días</ThemedText>
              </View>
              {(showAllPRs ? prList : prList.slice(0, PR_PREVIEW)).map((pr, i) => (
                <Pressable
                  key={`${pr.exerciseId}-${pr.date}-${i}`}
                  onPress={() => pr.exerciseKey && router.push(`/exercise/${pr.exerciseKey}`)}
                  style={[styles.prRow, i > 0 && { borderTopWidth: 1, borderTopColor: theme.border }]}>
                  <View style={{ flex: 1 }}>
                    <ThemedText type="small">{pr.exerciseName}</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      {formatHuman(pr.date)}
                    </ThemedText>
                  </View>
                  <ThemedText type="smallBold" themeColor="primary">
                    {String(pr.weight).replace('.', ',')} kg
                    {pr.value != null ? ` × ${pr.value}` : ''}
                  </ThemedText>
                </Pressable>
              ))}
              {prList.length > PR_PREVIEW && (
                <Pressable onPress={() => setShowAllPRs((v) => !v)} style={styles.showMore}>
                  <ThemedText type="small" themeColor="primary" style={{ fontWeight: '700' }}>
                    {showAllPRs ? 'Ver menos' : `Ver los ${prList.length} récords`}
                  </ThemedText>
                </Pressable>
              )}
            </View>
          )}

          {weeklyVolume.length > 0 && (
            <View style={[styles.card, theme.tarjeta]}>
              <ThemedText type="smallBold" style={{ marginBottom: Spacing.two }}>
                Volumen por músculo (últimos {VOLUME_WINDOW_DAYS} días)
              </ThemedText>
              {weeklyVolume.map((v) => {
                const max = weeklyVolume[0].completedSets;
                return (
                  <View key={v.muscleGroup} style={styles.volumeRow}>
                    <ThemedText type="small" style={styles.volumeLabel} numberOfLines={1}>
                      {shortMuscleGroup(v.muscleGroup)}
                    </ThemedText>
                    <View style={[styles.volumeTrack, { backgroundColor: theme.backgroundSelected }]}>
                      <View
                        style={[
                          styles.volumeFill,
                          { backgroundColor: theme.primary, width: `${(v.completedSets / max) * 100}%` },
                        ]}
                      />
                    </View>
                    <ThemedText type="small" themeColor="textSecondary" style={styles.volumeCount}>
                      {v.completedSets}
                    </ThemedText>
                  </View>
                );
              })}
            </View>
          )}

          {lastTrained.length > 0 && (
            <View style={[styles.card, theme.tarjeta]}>
              <ThemedText type="smallBold" style={{ marginBottom: Spacing.two }}>
                Recuperación muscular
              </ThemedText>
              <MuscleRecoveryCard rows={lastTrained} today={todayIso} />
            </View>
          )}

          {achievements.length > 0 && (
            <View style={[styles.card, theme.tarjeta]}>
              <View style={[styles.cardHeader, { marginBottom: Spacing.two }]}>
                <ThemedText type="smallBold">Logros</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {achievements.filter((a) => a.earned).length} de {achievements.length}
                </ThemedText>
              </View>
              {/* Earned first; the locked ones stay visible (dimmed, with how far you are) as goals. */}
              <View style={styles.achievementsGrid}>
                {[...achievements]
                  .sort((a, b) => Number(b.earned) - Number(a.earned))
                  .map((a) => (
                    <View key={a.id} style={[styles.achievementCell, !a.earned && { opacity: 0.45 }]}>
                      <View
                        style={[
                          styles.achievementBadge,
                          { backgroundColor: a.earned ? theme.primarySoft : theme.backgroundSelected },
                        ]}>
                        <Ionicons
                          name={a.earned ? a.icon : 'lock-closed'}
                          size={24}
                          color={a.earned ? theme.primary : theme.textSecondary}
                        />
                      </View>
                      <ThemedText type="small" style={styles.achievementTitle} numberOfLines={2}>
                        {a.title}
                      </ThemedText>
                      {!a.earned && (
                        <ThemedText type="small" themeColor="textSecondary" style={styles.achievementProgress}>
                          {a.current}/{a.goal}
                        </ThemedText>
                      )}
                    </View>
                  ))}
              </View>
            </View>
          )}

        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  showMore: { alignItems: 'center', paddingTop: Spacing.three },
  fill: { flex: 1 },
  centerFill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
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
  deloadCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two,
    borderRadius: Spacing.three,
    padding: Spacing.three,
  },
  deloadTextCol: {
    flex: 1,
    gap: 4,
  },
  deloadBody: {
    lineHeight: 18,
  },
  viewToggle: {
    flexDirection: 'row',
    gap: 2,
  },
  viewToggleBtn: {
    paddingHorizontal: Spacing.two,
    paddingVertical: 5,
    borderRadius: Spacing.two,
  },
  viewToggleActiveText: {
    fontWeight: '600',
  },
  calNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
  },
  calNavArrow: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calTitle: {
    minWidth: 170,
    textAlign: 'center',
    fontSize: 17,
  },
  ringNumber: {
    fontSize: 44,
    lineHeight: 50,
    fontWeight: '800',
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: Spacing.three,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  yearGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    rowGap: Spacing.three,
  },
  yearCell: {
    width: '33%',
    alignItems: 'center',
    gap: 4,
  },
  shareCapture: {
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.two,
  },
  shareSubtitle: {
    marginTop: -Spacing.one,
  },
  tapHint: {
    textAlign: 'center',
  },
  monthCompareRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.four,
  },
  monthCompareCol: {
    alignItems: 'center',
    gap: 2,
  },
  prRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.two,
  },
  volumeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: 6,
  },
  volumeLabel: {
    width: 92,
  },
  volumeTrack: {
    flex: 1,
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  volumeFill: {
    height: '100%',
    borderRadius: 4,
  },
  volumeCount: {
    width: 24,
    textAlign: 'right',
  },
  achievementsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: Spacing.three,
  },
  achievementCell: {
    alignItems: 'center',
    gap: 4,
    width: '33.33%',
  },
  achievementProgress: {
    fontSize: 12,
    lineHeight: 15,
  },
  achievementBadge: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  achievementTitle: {
    textAlign: 'center',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  entrada: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  entradaIcono: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  entradaTexto: {
    flex: 1,
    gap: 2,
  },
  entradaGrafica: {
    width: 56,
  },
  weightValue: {
    fontSize: 20,
    lineHeight: 24,
  },
});

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, { backgroundColor: color }]} />
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
    </View>
  );
}
