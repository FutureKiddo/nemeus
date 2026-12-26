import { useSQLiteContext } from 'expo-sqlite';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Appearance, Platform } from 'react-native';

import { DISENO_POR_DEFECTO, DISENOS, esDiseno, type DisenoId } from '@/constants/disenos';
import { getAllSettings, setSetting } from '@/db/queries';
import { activarSonidos } from '@/utils/sonidosUi';

export const ACCENT_PRESETS = [
  { name: 'Naranja', value: '#FF6A33' },
  { name: 'Azul', value: '#3B82F6' },
  { name: 'Verde', value: '#22C55E' },
  { name: 'Morado', value: '#A855F7' },
  { name: 'Rojo', value: '#EF4444' },
  { name: 'Turquesa', value: '#14B8A6' },
  { name: 'Rosa', value: '#EC4899' },
  { name: 'Ámbar', value: '#F59E0B' },
] as const;

export const TEXT_SCALE_OPTIONS = [
  { label: 'Normal', value: 1 },
  { label: 'Grande', value: 1.15 },
  { label: 'Muy grande', value: 1.3 },
] as const;

export type ThemeMode = 'auto' | 'light' | 'dark';
export const THEME_MODE_OPTIONS: { label: string; value: ThemeMode }[] = [
  { label: 'Del diseño', value: 'auto' },
  { label: 'Claro', value: 'light' },
  { label: 'Oscuro', value: 'dark' },
];

const DEFAULT_TEXT_SCALE = 1;
/** Same values the app always used before these became adjustable. */
export const DEFAULT_REST_BIG_SECONDS = 150;
export const DEFAULT_REST_NORMAL_SECONDS = 90;

interface SettingsContextValue {
  /** El diseño de la app (Ajustes › Diseño): nemeus, suizo, expresivo, neon, bento o revista. */
  disenoId: DisenoId;
  setDiseno: (id: DisenoId) => void;
  accentColor: string;
  setAccentColor: (color: string) => void;
  textScale: number;
  setTextScale: (scale: number) => void;
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
  /** Default rest after a set of a main lift (★) / of any other exercise, before RPE adjustments. */
  restBigSeconds: number;
  restNormalSeconds: number;
  setRestSeconds: (kind: 'big' | 'normal', seconds: number) => void;
  /** Sonidos de la interfaz (series, descanso, toques). */
  sonidos: boolean;
  setSonidos: (on: boolean) => void;
  /** Re-reads everything from the database (after restoring a backup). */
  reload: () => Promise<void>;
  hydrated: boolean;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

function applyThemeMode(mode: ThemeMode, disenoId: DisenoId) {
  // Overrides the color scheme app-wide (every useColorScheme). «Automático» = the mode the
  // design was made for (Y2K and Revista light, Pulso and Bento dark).
  try {
    Appearance.setColorScheme?.(mode === 'auto' ? DISENOS[disenoId].modoNatural : mode);
  } catch {
    // Not supported on this platform (web preview) — just follows the system.
  }
}

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const db = useSQLiteContext();
  const [disenoId, setDisenoState] = useState<DisenoId>(DISENO_POR_DEFECTO);
  const [accentColor, setAccentColorState] = useState<string>(DISENOS[DISENO_POR_DEFECTO].acento);
  const [textScale, setTextScaleState] = useState(DEFAULT_TEXT_SCALE);
  const [themeMode, setThemeModeState] = useState<ThemeMode>('auto');
  const [restBigSeconds, setRestBig] = useState(DEFAULT_REST_BIG_SECONDS);
  const [restNormalSeconds, setRestNormal] = useState(DEFAULT_REST_NORMAL_SECONDS);
  const [sonidos, setSonidosState] = useState(true);
  const [hydrated, setHydrated] = useState(false);

  const reload = useCallback(async () => {
    try {
      const all = await getAllSettings(db);
      // The first time with designs (no «disenoId» yet, or one that no longer exists): Suizo with its own accent, not the
      // old orange.
      let diseno: DisenoId = esDiseno(all.disenoId) ? all.disenoId : DISENO_POR_DEFECTO;
      // Nemeus llega una sola vez a quien ya tenía otro diseño (con su acento y su modo); si luego
      // vuelve al suyo en Ajustes › Diseño, se respeta.
      if (all.nemeusIntroducido !== '1') {
        await setSetting(db, 'nemeusIntroducido', '1');
        if (all.disenoId !== 'nemeus') {
          diseno = 'nemeus';
          await setSetting(db, 'disenoId', 'nemeus');
          await setSetting(db, 'accentColor', DISENOS.nemeus.acento);
          await setSetting(db, 'themeMode', 'auto');
          all.disenoId = 'nemeus';
          all.accentColor = DISENOS.nemeus.acento;
          all.themeMode = 'auto';
        }
      }
      // Solo en la vista previa web de desarrollo: ?diseno=bento&modo=dark (para revisar las pantallas).
      if (__DEV__ && Platform.OS === 'web' && typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        const pedido = params.get('diseno');
        if (esDiseno(pedido) && pedido !== all.disenoId) {
          diseno = pedido;
          await setSetting(db, 'disenoId', pedido);
          await setSetting(db, 'accentColor', DISENOS[pedido].acento);
          all.disenoId = pedido;
          all.accentColor = DISENOS[pedido].acento;
        }
        const modoPedido = params.get('modo');
        if (modoPedido === 'auto' || modoPedido === 'light' || modoPedido === 'dark') {
          await setSetting(db, 'themeMode', modoPedido);
          all.themeMode = modoPedido;
        }
      }
      setDisenoState(diseno);
      if (!esDiseno(all.disenoId)) {
        setSetting(db, 'disenoId', diseno).catch(() => {});
        setSetting(db, 'accentColor', DISENOS[diseno].acento).catch(() => {});
        setAccentColorState(DISENOS[diseno].acento);
      } else {
        setAccentColorState(all.accentColor || DISENOS[diseno].acento);
      }
      setTextScaleState(Number(all.textScale) || DEFAULT_TEXT_SCALE);
      const mode = (['auto', 'light', 'dark'] as const).find((m) => m === all.themeMode) ?? 'auto';
      setThemeModeState(mode);
      applyThemeMode(mode, diseno);
      setRestBig(Number(all.restBigSeconds) || DEFAULT_REST_BIG_SECONDS);
      setRestNormal(Number(all.restNormalSeconds) || DEFAULT_REST_NORMAL_SECONDS);
      setSonidosState(all.sonidos !== '0');
      activarSonidos(all.sonidos !== '0');
    } finally {
      setHydrated(true);
    }
  }, [db]);

  useEffect(() => {
    reload().catch((err) => console.warn('No se pudieron cargar los ajustes', err));
  }, [reload]);

  const setDiseno = useCallback(
    (id: DisenoId) => {
      setDisenoState(id);
      setAccentColorState(DISENOS[id].acento);
      setSetting(db, 'disenoId', id).catch(() => {});
      setSetting(db, 'accentColor', DISENOS[id].acento).catch(() => {});
      applyThemeMode(themeMode, id);
    },
    [db, themeMode]
  );

  const setAccentColor = useCallback(
    (color: string) => {
      setAccentColorState(color);
      setSetting(db, 'accentColor', color).catch(() => {});
    },
    [db]
  );

  const setTextScale = useCallback(
    (scale: number) => {
      setTextScaleState(scale);
      setSetting(db, 'textScale', String(scale)).catch(() => {});
    },
    [db]
  );

  const setThemeMode = useCallback(
    (mode: ThemeMode) => {
      setThemeModeState(mode);
      applyThemeMode(mode, disenoId);
      setSetting(db, 'themeMode', mode).catch(() => {});
    },
    [db, disenoId]
  );

  const setRestSeconds = useCallback(
    (kind: 'big' | 'normal', seconds: number) => {
      const clamped = Math.min(600, Math.max(15, Math.round(seconds)));
      if (kind === 'big') setRestBig(clamped);
      else setRestNormal(clamped);
      setSetting(db, kind === 'big' ? 'restBigSeconds' : 'restNormalSeconds', String(clamped)).catch(() => {});
    },
    [db]
  );

  const setSonidos = useCallback(
    (on: boolean) => {
      setSonidosState(on);
      activarSonidos(on);
      setSetting(db, 'sonidos', on ? '1' : '0').catch(() => {});
    },
    [db]
  );

  return (
    <SettingsContext.Provider
      value={{
        disenoId,
        setDiseno,
        accentColor,
        setAccentColor,
        textScale,
        setTextScale,
        themeMode,
        setThemeMode,
        restBigSeconds,
        restNormalSeconds,
        setRestSeconds,
        sonidos,
        setSonidos,
        reload,
        hydrated,
      }}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used within SettingsProvider');
  return ctx;
}
