import { requireOptionalNativeModule } from 'expo';

// Home-screen widget "Entrenamiento de hoy" (Android only). The app pushes a small JSON snapshot
// whenever something changes; the widget itself (GymWidgetProvider.kt) just draws it — it never
// touches React Native, so it can't affect how the app starts.

export interface GymWidgetDay {
  title: string;
  total: number;
}

export interface GymWidgetData {
  /** YYYY-MM-DD the snapshot is for. On a later day the widget falls back to `plan`. */
  date: string;
  status: 'training' | 'completed' | 'rest' | 'excused';
  title: string;
  done: number;
  total: number;
  next: string | null;
  streak: number;
  accent: string;
  /** Weekday (JS getDay: 1 = lunes) → that day's routine, for days the app hasn't been opened. */
  plan: Record<string, GymWidgetDay>;
}

interface GymWidgetNative {
  update(json: string): boolean;
  // Added in 1.3.0: an older native build (or a dev client built before) may not have these.
  placedCount?(): number;
  requestPin?(): boolean;
  hasDndAccess?(): boolean;
  openDndAccessSettings?(): boolean;
  isDndOn?(): boolean;
  setDnd?(on: boolean): boolean;
  // Added in 2.0.0, with Elysium drawing the family's widgets.
  pantallaPedida?(): string | null;
  addListener?(evento: 'onPantallaElysium', escuchar: (e: { pantalla: string }) => void): { remove(): void };
}

const native = requireOptionalNativeModule<GymWidgetNative>('GymWidget');

/** Runs a native call; any failure (missing module, old build, Android refusing) gives `fallback`. */
function safe<T>(call: () => T | undefined, fallback: T): T {
  try {
    return call() ?? fallback;
  } catch (err) {
    console.warn('GymWidget native call failed', err);
    return fallback;
  }
}

export function updateGymWidget(data: GymWidgetData): void {
  safe(() => native?.update(JSON.stringify(data)), false);
}

/** Copies of the widget currently on the home screen (0 when unknown). */
export function widgetPlacedCount(): number {
  return safe(() => native?.placedCount?.(), 0);
}

/** Opens the launcher's "add widget" dialog. False if this phone/launcher can't do it. */
export function requestPinWidget(): boolean {
  return safe(() => native?.requestPin?.(), false);
}

/** Whether "No molestar" can be controlled (native support + access granted by the user). */
export function hasDndAccess(): boolean {
  return safe(() => native?.hasDndAccess?.(), false);
}

export function canControlDnd(): boolean {
  return !!native?.setDnd;
}

export function openDndAccessSettings(): void {
  safe(() => native?.openDndAccessSettings?.(), false);
}

export function isDndOn(): boolean {
  return safe(() => native?.isDndOn?.(), false);
}

export function setDnd(on: boolean): boolean {
  return safe(() => native?.setDnd?.(on), false);
}

/** The screens an Elysium widget can ask for when it opens Nemeus (widgets contract, section 3). */
export type PantallaElysium = 'entreno' | 'inicio';

function comoPantalla(valor: unknown): PantallaElysium | null {
  return valor === 'entreno' || valor === 'inicio' ? valor : null;
}

/** The screen asked for when an Elysium widget opened the app, once (null if none or unknown). */
export function pantallaPedidaPorElysium(): PantallaElysium | null {
  return comoPantalla(safe(() => native?.pantallaPedida?.(), null));
}

/** Calls `alPedir` when an Elysium widget is tapped while Nemeus is already open. Gives the unsubscribe. */
export function escucharPantallaElysium(alPedir: (pantalla: PantallaElysium) => void): () => void {
  const sub = safe(
    () =>
      native?.addListener?.('onPantallaElysium', (e) => {
        const pantalla = comoPantalla(e?.pantalla);
        if (pantalla) alPedir(pantalla);
      }),
    undefined
  );
  return () => sub?.remove();
}
