import notifee, { EventType } from '@notifee/react-native';
import * as Haptics from 'expo-haptics';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import {
  cancelRestNotifications,
  getPersistedRestState,
  REST_ACTION_MINUS_15,
  REST_ACTION_PLUS_15,
  startRestNotification,
} from '@/state/restNotification';
import { useCountdownSound } from '@/utils/useCountdownSound';

interface RestTimerState {
  active: boolean;
  label: string;
  totalSeconds: number;
  remainingSeconds: number;
  finished: boolean;
  /** Seconds elapsed since rest ended — how long the current set has been going. */
  workElapsedSeconds: number;
  /** id of the set this rest leads into, so a card can tell whether it "owns" the active timer. */
  forSetId: number | null;
  paused: boolean;
  /** False until the one-time check for a rest surviving a killed JS process has resolved.
   * Screens that decide their phase from `active`/`forSetId` must wait for this — otherwise
   * they can read the pre-restore defaults and go their own way before the real state lands. */
  hydrated: boolean;
}

interface RestTimerContextValue extends RestTimerState {
  start: (seconds: number, label: string, forSetId?: number | null) => void;
  addSeconds: (delta: number) => void;
  stop: () => void;
  pause: () => void;
  resume: () => void;
}

const RestTimerContext = createContext<RestTimerContextValue | null>(null);

export function RestTimerProvider({ children }: { children: React.ReactNode }) {
  const [label, setLabel] = useState('');
  const [totalSeconds, setTotalSeconds] = useState(0);
  const [endAt, setEndAt] = useState<number | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [finished, setFinished] = useState(false);
  const [workElapsedSeconds, setWorkElapsedSeconds] = useState(0);
  const [forSetId, setForSetId] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const hasBuzzedRef = useRef(false);
  const labelRef = useRef('');
  const forSetIdRef = useRef<number | null>(null);
  const pausedRef = useRef(false);
  const pauseStartedAtRef = useRef<number | null>(null);
  const playDoneSound = useCountdownSound();

  useEffect(() => {
    if (endAt === null) return;

    const tick = () => {
      if (pausedRef.current) return;
      const remaining = Math.round((endAt - Date.now()) / 1000);
      if (remaining <= 0) {
        setRemainingSeconds(0);
        setFinished(true);
        setWorkElapsedSeconds(Math.max(0, Math.round((Date.now() - endAt) / 1000)));
        if (!hasBuzzedRef.current) {
          hasBuzzedRef.current = true;
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
          // Also play the alert directly through the media stream — the OS notification's
          // sound rides the notification/ringer stream, which stays silent whenever the
          // phone is on vibrate, even though headphone music (a separate stream) plays fine.
          playDoneSound();
        }
      } else {
        setRemainingSeconds(remaining);
      }
    };

    tick();
    const interval = setInterval(tick, 250);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endAt]);

  // Restores an in-progress (or just-finished) rest after the JS process was killed while
  // backgrounded — common during a rest period with the screen off. The OS-scheduled
  // notification is the only thing that keeps running in that window, so it doubles as the
  // durable source of truth for what RestTimerContext would otherwise forget on relaunch.
  useEffect(() => {
    (async () => {
      try {
        const persisted = await getPersistedRestState();
        if (!persisted) return;
        labelRef.current = persisted.label;
        forSetIdRef.current = persisted.forSetId;
        setLabel(persisted.label);
        setForSetId(persisted.forSetId);
        setTotalSeconds(persisted.totalSeconds);
        setEndAt(persisted.endAt);
        if (persisted.endAt <= Date.now()) {
          // Already fired before we could restore it — consume it once so a later cold
          // start (e.g. tomorrow) doesn't replay the same buzz/sound for a stale rest.
          cancelRestNotifications().catch(() => {});
        }
      } finally {
        setHydrated(true);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const start = useCallback((seconds: number, newLabel: string, newForSetId: number | null = null) => {
    hasBuzzedRef.current = false;
    labelRef.current = newLabel;
    forSetIdRef.current = newForSetId;
    pausedRef.current = false;
    pauseStartedAtRef.current = null;
    setPaused(false);
    setFinished(false);
    setWorkElapsedSeconds(0);
    setLabel(newLabel);
    setForSetId(newForSetId);
    setTotalSeconds(seconds);
    setEndAt(Date.now() + seconds * 1000);
    setRemainingSeconds(seconds);
    startRestNotification(seconds, newLabel, newForSetId).catch(() => {});
  }, []);

  const addSeconds = useCallback((delta: number) => {
    // `totalSeconds` deliberately stays fixed at the original duration set by `start()` — it's
    // the denominator the ring/progress bar divide by to draw "how much of the rest is left".
    // It used to shrink/grow by the same delta as the countdown itself, which kept the ratio
    // pinned near 1 (ring reads as "still full") for every -15s/+15s press until enough of
    // them landed to make a visible dent — this is what looked like "the ring doesn't move".
    setEndAt((prev) => {
      if (prev === null) return prev;
      const next = Math.max(Date.now(), prev + delta * 1000);
      const remaining = Math.max(1, Math.round((next - Date.now()) / 1000));
      if (!pausedRef.current) startRestNotification(remaining, labelRef.current, forSetIdRef.current).catch(() => {});
      return next;
    });
    setFinished(false);
  }, []);

  // Mirrors a -15s/+15s notification action press into real state when the app is open to see
  // it happen — notifee only delivers a given press to this (foreground) listener OR to the
  // background one registered in restNotification.ts, never both, so this never double-applies
  // the same press that handler already rescheduled the notification for.
  useEffect(() => {
    return notifee.onForegroundEvent(({ type, detail }) => {
      if (type !== EventType.ACTION_PRESS) return;
      const id = detail.pressAction?.id;
      if (id === REST_ACTION_PLUS_15) addSeconds(15);
      else if (id === REST_ACTION_MINUS_15) addSeconds(-15);
    });
  }, [addSeconds]);

  // A -15s/+15s press handled by the background path (restNotification.ts) while this screen
  // was merely backgrounded — not killed — changes the notification's schedule without this
  // component ever re-rendering, since that path updates the OS notification directly, not this
  // component's state. Re-checking the persisted (notification-backed) state on every return to
  // foreground catches that drift the same way a cold start already does via the hydration
  // effect above, just on resume instead of only on launch.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next !== 'active' || endAt === null) return;
      getPersistedRestState().then((persisted) => {
        // Only `endAt` can have drifted from a background -15s/+15s press — the background
        // handler preserves this same label/forSetId, so only the schedule needs reconciling.
        // Deliberately NOT touching `totalSeconds` here: the notification's stored value is
        // overwritten to "remaining time at last reschedule" on every adjustment (same as the
        // in-app path), not the original duration, so pulling it in here would corrupt the
        // ring's progress ratio exactly like the bug addSeconds' own comment describes avoiding.
        if (!persisted || persisted.endAt === endAt) return;
        setEndAt(persisted.endAt);
        setFinished(false);
      });
    });
    return () => sub.remove();
  }, [endAt]);

  const stop = useCallback(() => {
    setEndAt(null);
    setRemainingSeconds(0);
    setFinished(false);
    setWorkElapsedSeconds(0);
    setTotalSeconds(0);
    setForSetId(null);
    forSetIdRef.current = null;
    pausedRef.current = false;
    pauseStartedAtRef.current = null;
    setPaused(false);
    cancelRestNotifications().catch(() => {});
  }, []);

  // Freezes the countdown/stopwatch (e.g. while reading an exercise's technique tips) and
  // silences the rest-end alert so it doesn't fire while you're not actually resting/lifting.
  const pause = useCallback(() => {
    if (endAt === null || pausedRef.current) return;
    pausedRef.current = true;
    pauseStartedAtRef.current = Date.now();
    setPaused(true);
    cancelRestNotifications().catch(() => {});
  }, [endAt]);

  const resume = useCallback(() => {
    if (!pausedRef.current || pauseStartedAtRef.current === null) return;
    const pausedForMs = Date.now() - pauseStartedAtRef.current;
    pausedRef.current = false;
    pauseStartedAtRef.current = null;
    setPaused(false);
    setEndAt((prev) => {
      if (prev === null) return prev;
      const shifted = prev + pausedForMs;
      const remaining = Math.round((shifted - Date.now()) / 1000);
      if (remaining > 0) startRestNotification(remaining, labelRef.current, forSetIdRef.current).catch(() => {});
      return shifted;
    });
  }, []);

  const value = useMemo<RestTimerContextValue>(
    () => ({
      active: endAt !== null,
      label,
      totalSeconds,
      remainingSeconds,
      finished,
      workElapsedSeconds,
      forSetId,
      paused,
      hydrated,
      start,
      addSeconds,
      stop,
      pause,
      resume,
    }),
    [
      endAt,
      label,
      totalSeconds,
      remainingSeconds,
      finished,
      workElapsedSeconds,
      forSetId,
      paused,
      hydrated,
      start,
      addSeconds,
      stop,
      pause,
      resume,
    ]
  );

  return <RestTimerContext.Provider value={value}>{children}</RestTimerContext.Provider>;
}

export function useRestTimer() {
  const ctx = useContext(RestTimerContext);
  if (!ctx) throw new Error('useRestTimer must be used within RestTimerProvider');
  return ctx;
}
