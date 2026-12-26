import * as Notifications from 'expo-notifications';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, useRootNavigationState, useRouter } from 'expo-router';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { SQLiteProvider, useSQLiteContext } from 'expo-sqlite';
import { useEffect, useRef } from 'react';
import { Alert, AppState } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ErrorBoundary } from '@/components/ErrorBoundary';
import { PuertaMudanza } from '@/components/PuertaMudanza';
import { RestTimerBar } from '@/components/RestTimerBar';
import { APP_FONTS } from '@/constants/fonts';
import { tituloCabecera } from '@/constants/disenos';
import { useTheme } from '@/hooks/use-theme';
import { DATABASE_NAME, migrateDbIfNeeded } from '@/db/database';
import { closeForgottenWorkouts, getWorkoutByDate } from '@/db/queries';
import { sembrarDemo } from '@/dev/demo';
import { RestTimerProvider } from '@/state/RestTimerContext';
import { SettingsProvider } from '@/state/SettingsContext';
import { syncTrainingSchedule } from '@/state/trainingSchedule';
import { syncWidget } from '@/state/widgetSync';
import { releaseStaleWorkoutFocus } from '@/state/workoutFocus';
import { autoBackupIfDue } from '@/utils/autoBackup';
import { convertirClavesViejas, syncToElysium } from '@/utils/elysiumSync';
import { syncEco } from '@/utils/eco';
import { todayISO } from '@/utils/dates';
import { initWorkoutNotifications } from '@/state/workoutNotification';
import { registerWorkoutBackgroundTask } from '@/state/workoutNotificationTask';
import { escucharPantallaElysium, pantallaPedidaPorElysium, type PantallaElysium } from '../../modules/gym-widget';

SplashScreen.preventAutoHideAsync();

// TEMPORARY diagnostic: a crash has survived two rounds of fixes without a way to see what's
// actually throwing (release builds show no red screen). Until we have a real stack trace,
// catch JS errors that would otherwise silently kill the app and show them instead — so the
// next time this happens, the exact error can be read off the screen instead of guessed at.
type RNGlobal = typeof globalThis & {
  ErrorUtils?: {
    setGlobalHandler: (handler: (error: unknown, isFatal?: boolean) => void) => void;
  };
};
const rnGlobal = globalThis as RNGlobal;
if (rnGlobal.ErrorUtils) {
  rnGlobal.ErrorUtils.setGlobalHandler((error, isFatal) => {
    const err = error instanceof Error ? error : new Error(String(error));
    console.error('Global JS error caught', err);
    Alert.alert(
      isFatal ? 'Error grave (no debería cerrarse la app)' : 'Error',
      `${err.name}: ${err.message}\n\n${(err.stack ?? '').slice(0, 800)}`,
      [{ text: 'OK' }]
    );
  });
}

/** Keeps the home-screen widget current: on launch and every time the app goes to the background. */
function WidgetSync() {
  const db = useSQLiteContext();
  useEffect(() => {
    syncWidget(db);
    // Elysium (PC) gets the same snapshot; offline (at the gym) it just tries again next time.
    syncToElysium(db).catch(() => {});
    syncEco(db).catch(() => {});
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        syncWidget(db);
        syncToElysium(db).catch(() => {});
        syncEco(db).catch(() => {});
      } else if (state === 'active') {
        syncToElysium(db).catch(() => {});
        syncEco(db).catch(() => {});
      }
    });
    return () => sub.remove();
  }, [db]);
  return null;
}

export default function RootLayout() {
  const router = useRouter();
  const initRef = useRef(false);
  // Until the app's font is ready nothing renders (the splash stays up); if it ever failed to
  // load, the app still opens with the system font.
  const [fontsLoaded, fontError] = useFonts(APP_FONTS);

  useEffect(() => {
    if (initRef.current) return;
    initRef.current = true;
    initWorkoutNotifications()
      .then(() => registerWorkoutBackgroundTask())
      .catch((error: unknown) => {
        // Not swallowed silently anymore — a failure here previously meant the rest-timer
        // notification channel silently never got created, with nothing on screen to explain
        // why "Terminar serie" produced no notification at all.
        const err = error instanceof Error ? error : new Error(String(error));
        console.error('Failed to initialize notifications', err);
        Alert.alert(
          'No se pudo preparar el aviso de descanso',
          `${err.name}: ${err.message}\n\n${(err.stack ?? '').slice(0, 800)}`,
          [{ text: 'OK' }]
        );
      });

    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      if (response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
      const date = response.notification.request.content.data?.date as string | undefined;
      // `navigate` (not `push`) so re-tapping the notification focuses the existing
      // screen instead of stacking a new copy on top each time.
      if (date) router.navigate(`/workout/${date}`);
    });
    return () => sub.remove();
  }, [router]);

  if (!fontsLoaded && !fontError) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        {/* La mudanza de paquete va antes de abrir la base (src/components/PuertaMudanza.tsx). */}
        <PuertaMudanza>
        <SQLiteProvider
          databaseName={DATABASE_NAME}
          onInit={async (db) => {
            await migrateDbIfNeeded(db);
            // Ajustes con nombres de antes (cristal* → elysium*): una vez, sin perder nada.
            await convertirClavesViejas(db).catch((err) => console.warn('convertirClavesViejas failed', err));
            if (__DEV__) await sembrarDemo(db);
            await syncTrainingSchedule(db).catch((err) => console.warn('syncTrainingSchedule failed', err));
            // Never allowed to block opening the app.
            await closeForgottenWorkouts(db).catch((err) => console.warn('closeForgottenWorkouts failed', err));
            await SplashScreen.hideAsync();
            // Background chores after the app is visible: none of them can delay or break it.
            getWorkoutByDate(db, todayISO())
              .then((w) => releaseStaleWorkoutFocus(db, w?.status === 'in_progress' && !!w.startedAt))
              .catch(() => {});
            autoBackupIfDue(db).catch(() => {});
          }}>
          <WidgetSync />
          <SettingsProvider>
          <RestTimerProvider>
            <Navegacion />
          </RestTimerProvider>
          </SettingsProvider>
        </SQLiteProvider>
        </PuertaMudanza>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

/** La navegación con el diseño elegido (va dentro de SettingsProvider para saberlo). */
function Navegacion() {
  const theme = useTheme();
  const estiloTitulo = tituloCabecera(theme.diseno);
  return (
    <ThemeProvider value={theme.modo === 'dark' ? DarkTheme : DefaultTheme}>
      <ErrorBoundary>
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: theme.background },
            headerTintColor: theme.text,
            headerShadowVisible: false,
            headerTitleStyle: estiloTitulo,
            contentStyle: { backgroundColor: theme.background },
          }}>
          {/* Sin barra de abajo: el Inicio es el centro y abre Historial, Progreso y Cuerpo, que
              llevan su propia cabecera (flecha atrás + título grande del diseño). */}
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen name="historial" options={{ headerShown: false, title: 'Historial' }} />
          <Stack.Screen name="progreso" options={{ headerShown: false, title: 'Progreso' }} />
          <Stack.Screen name="ejercicios" options={{ headerShown: false, title: 'Tus ejercicios' }} />
          <Stack.Screen name="cuerpo" options={{ headerShown: false, title: 'Cuerpo' }} />
          <Stack.Screen name="workout/[date]/index" options={{ title: 'Entrenamiento' }} />
          <Stack.Screen name="workout/[date]/warmup" options={{ title: 'Calentamiento' }} />
          <Stack.Screen name="workout/[date]/cooldown" options={{ title: 'Enfriamiento' }} />
          <Stack.Screen
            name="workout/[date]/exercise/[routineExerciseId]"
            options={{ title: 'Ejercicio' }}
          />
          <Stack.Screen
            name="workout/summary/[date]"
            options={{ title: 'Resumen', headerBackVisible: false, gestureEnabled: false }}
          />
          <Stack.Screen name="exercise/[key]" options={{ title: 'Historial del ejercicio' }} />
          <Stack.Screen name="consejos" options={{ title: 'Consejos' }} />
          <Stack.Screen name="ajustes" options={{ title: 'Ajustes' }} />
          <Stack.Screen name="interval-timer" options={{ title: 'EMOM / Tabata' }} />
          <Stack.Screen name="rutina/index" options={{ title: 'Mi rutina' }} />
          <Stack.Screen name="rutina/[dayId]" options={{ title: 'Editar día' }} />
        </Stack>
        <RestTimerBar />
        <PantallaDeElysium />
      </ErrorBoundary>
    </ThemeProvider>
  );
}

/**
 * Al tocar un widget de Elysium, Nemeus se abre en la pantalla que pide («entreno»: el de hoy,
 * «inicio»). Espera a que la navegación esté montada; si Nemeus ya estaba abierta llega por evento.
 */
function PantallaDeElysium() {
  const router = useRouter();
  const lista = !!useRootNavigationState()?.key;
  useEffect(() => {
    if (!lista) return;
    const ir = (pantalla: PantallaElysium) => {
      if (pantalla === 'entreno') router.navigate(`/workout/${todayISO()}`);
      else router.navigate('/');
    };
    const pedida = pantallaPedidaPorElysium();
    if (pedida) ir(pedida);
    return escucharPantallaElysium(ir);
  }, [lista, router]);
  return null;
}
