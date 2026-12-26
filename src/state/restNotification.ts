import notifee, {
  AndroidCategory,
  AndroidImportance,
  AndroidVisibility,
  AndroidNotificationSetting,
  AuthorizationStatus,
  EventType,
  TriggerType,
  type Event as NotifeeEvent,
} from '@notifee/react-native';
import * as Notifications from 'expo-notifications';

import { hasDndAccess } from '../../modules/gym-widget';

export interface PersistedRestState {
  endAt: number;
  label: string;
  totalSeconds: number;
  forSetId: number | null;
}

// Two short, gentle pulses — enough to notice without the startling, drawn-out buzzing of the
// original 5-pulse pattern. Vibration isn't affected by the phone being on silent/vibrate mode,
// unlike the notification sound, so this stays the most reliable channel for "you need to
// notice this now", just toned down.
//
// The leading value is the delay before the first buzz, in ms — it must be > 0. Notifee
// validates "an even number of positive values" literally: a leading 0 (meaning "start
// immediately", valid for Android's own Vibrator API) makes notifee.createChannel() reject the
// whole channel outright. That's a real bug this pattern had for a while: the channel silently
// never got created, so no rest-timer notification ever fired, with nothing to show why. 1ms
// is imperceptible and satisfies the "positive" check.
const DONE_VIBRATION_PATTERN = [1, 250, 200, 250];

// Bumped each time the vibration pattern (or anything else channel-level) changes: Android
// notification channels are immutable after first creation (importance/sound/vibration can
// never be changed by calling createChannel again with the same id, even across app updates) —
// a fresh id guarantees this device gets a channel actually configured with today's settings
// instead of whatever it was first created with, possibly weeks ago.
export const REST_CHANNEL_ID = 'rest-timer-v3';
export const REST_NOTIFICATION_ID = 'rest-timer';

// The "done" alert posts to this separate channel instead of REST_CHANNEL_ID. Only reason it
// exists: it's built through expo-notifications instead of Notifee so it can set AudioAttributes
// usage=ALARM (Notifee's channel API has no way to do this). That's the same native mechanism
// alarm-clock apps use — the sound rides the ALARM volume stream instead of the
// notification/ringer stream, so it plays through connected Bluetooth headphones even when the
// phone is locked and the ringer is on vibrate, with no foreground service or kept-alive JS
// required (the notification still fires from the OS's own AlarmManager, same as before).
//
// Do not try a foreground service for this again without a real device crash log (adb logcat).
// Four attempts — mediaPlayback type, dataSync type, dataSync registered at module-load instead
// of in a useEffect — all crashed the app on the real test device right as a rest started, none
// caught by the global error handler or ErrorBoundary (i.e. native, not JS). This alarm-channel
// approach needs none of that.
export const REST_DONE_CHANNEL_ID = 'rest-timer-alarm-v2';

// The same alarm channel, created only once the app HAS «No molestar» access. Android decides
// whether a channel may break through Do Not Disturb when the channel is CREATED, and silently
// drops `bypassDnd` if the app had no DND access at that moment — so a channel made before the
// user granted access never bypasses DND, even though this app itself switches DND on during a
// workout («No molestar mientras entrenas»). A second id lets the bypass actually take effect.
export const REST_DONE_DND_CHANNEL_ID = 'rest-timer-alarm-v3-dnd';

// The live «Descansando» countdown. It used to share the loud channel (sound + vibration +
// HIGH), so every rest START — and every -15s/+15s, which re-posted it — beeped and buzzed. The
// countdown only needs to be visible; the one alert that matters is «¡Descanso terminado!».
export const REST_TICK_CHANNEL_ID = 'rest-ticking-v1';

/** The «done» channel to use right now (the DND-bypassing one once access is granted). */
export function restDoneChannelId(): string {
  try {
    return hasDndAccess() ? REST_DONE_DND_CHANNEL_ID : REST_DONE_CHANNEL_ID;
  } catch {
    return REST_DONE_CHANNEL_ID;
  }
}

/** Channels + permission prompts (once at launch). */
export async function setupRestChannel() {
  await createRestChannels();
  await requestRestPermissions();
}

/** Only (re)creates the channels — safe to call any time, never opens a settings screen. */
export async function createRestChannels() {
  // Silent: visible in the shade and on the lock screen, never beeps or buzzes.
  await notifee.createChannel({
    id: REST_TICK_CHANNEL_ID,
    name: 'Descanso entre series',
    importance: AndroidImportance.LOW,
    vibration: false,
  });
  // The old loud countdown channel is no longer used: remove it so it doesn't linger in Ajustes.
  await notifee.deleteChannel(REST_CHANNEL_ID).catch(() => {});

  const doneId = restDoneChannelId();
  await Notifications.setNotificationChannelAsync(doneId, {
    name: 'Descanso terminado',
    importance: Notifications.AndroidImportance.HIGH,
    sound: 'rest_done',
    vibrationPattern: DONE_VIBRATION_PATTERN,
    enableVibrate: true,
    enableLights: true,
    bypassDnd: true,
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    audioAttributes: {
      usage: Notifications.AndroidAudioUsage.ALARM,
      contentType: Notifications.AndroidAudioContentType.SONIFICATION,
      flags: { enforceAudibility: true, requestHardwareAudioVideoSynchronization: false },
    },
  });

}

async function requestRestPermissions() {
  await notifee.requestPermission();

  // Exact-alarm permission (Android 12+) — without it the "done" alert can arrive minutes
  // late once the screen is off, since the OS batches inexact alarms during Doze. This opens
  // the system settings screen once; if the user doesn't grant it the timer still works, just
  // less precisely in the background.
  const settings = await notifee.getNotificationSettings();
  if (settings.android.alarm !== AndroidNotificationSetting.ENABLED) {
    await notifee.openAlarmPermissionSettings().catch(() => {});
  }
}

export type NotificationBlocker = 'permission' | 'alarm' | 'battery' | null;

/**
 * Which single thing is most likely stopping the rest-done alert from showing at all, in
 * priority order: no notification permission (nothing shows, ever — not even the ongoing
 * "Descansando" one) beats exact-alarm (only the scheduled "done" alert is affected) beats
 * battery optimization (Android/Samsung killing the app in the background before it can fire).
 * Returns null once none of these are blocking.
 */
export async function getNotificationBlocker(): Promise<NotificationBlocker> {
  try {
    const settings = await notifee.getNotificationSettings();
    if (settings.authorizationStatus !== AuthorizationStatus.AUTHORIZED) return 'permission';
    if (settings.android.alarm !== AndroidNotificationSetting.ENABLED) return 'alarm';
    const batteryRestricted = await notifee.isBatteryOptimizationEnabled().catch(() => false);
    if (batteryRestricted) return 'battery';
  } catch {
    return null; // can't tell — don't nag on a false negative
  }
  return null;
}

export async function openNotificationPermissionSettings() {
  await notifee.openNotificationSettings().catch(() => {});
}

export async function openAlarmPermissionSettings() {
  await notifee.openAlarmPermissionSettings().catch(() => {});
}

export async function openBatteryRestrictionSettings() {
  // Two prior attempts at this both landed on the wrong screen on a real Samsung phone:
  // openPowerManagerSettings() opened the phone's general Battery dashboard, and
  // Linking.openSettings() opened an "App permissions" sub-page with no battery option at all
  // — this Samsung/One UI build doesn't surface it where either expects. Falling back to
  // Android's own purpose-built system dialog for exactly this ask (Settings.
  // ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS under the hood) instead of any settings PAGE —
  // it's a direct Allow/Deny prompt for this one app, not a page whose layout an OEM can move.
  await notifee.openBatteryOptimizationSettings().catch(() => {});
}

/**
 * Shows a single notification that ticks down live (Android's native chronometer, the same
 * mechanism the stock Clock app's timer uses) from `seconds` to zero, then automatically
 * flips — at the exact scheduled time, even with the screen off — to a "done" alert with
 * sound and vibration. Both posts share one identifier so the second replaces the first
 * instead of stacking.
 */
export const REST_ACTION_MINUS_15 = 'rest-minus-15';
export const REST_ACTION_PLUS_15 = 'rest-plus-15';

export async function startRestNotification(
  seconds: number,
  label: string,
  forSetId: number | null = null
) {
  const endAt = Date.now() + seconds * 1000;
  const baseData = {
    label,
    totalSeconds: String(seconds),
    forSetId: forSetId != null ? String(forSetId) : '',
    endAt: String(endAt),
  };

  // Only the scheduled «done» alert is replaced; the countdown on screen is updated in place
  // (same id) instead of being cancelled and posted again, which is what made it re-alert.
  await notifee.cancelTriggerNotification(REST_NOTIFICATION_ID).catch(() => {});

  await notifee.displayNotification({
    id: REST_NOTIFICATION_ID,
    title: 'Descansando',
    body: label,
    data: { ...baseData, phase: 'ticking' },
    android: {
      channelId: REST_TICK_CHANNEL_ID,
      importance: AndroidImportance.LOW,
      visibility: AndroidVisibility.PUBLIC,
      ongoing: true,
      autoCancel: false,
      showChronometer: true,
      chronometerDirection: 'down',
      timestamp: endAt,
      pressAction: { id: 'default' },
      // Lets -15s/+15s be tapped straight from the notification shade without unlocking the
      // phone or opening the app — the same adjustment the in-app buttons make, just reachable
      // without leaving whatever else you're doing between sets.
      actions: [
        { title: '-15s', pressAction: { id: REST_ACTION_MINUS_15 } },
        { title: '+15s', pressAction: { id: REST_ACTION_PLUS_15 } },
      ],
      // Updating this notification (e.g. -15s, +15s, pausing/resuming) re-posts it with the
      // same id — without this it re-alerts (buzzes) every single time, not just when the
      // rest actually ends.
      onlyAlertOnce: true,
    },
  });

  await notifee.createTriggerNotification(
    {
      id: REST_NOTIFICATION_ID,
      title: '¡Descanso terminado!',
      body: label,
      data: { ...baseData, phase: 'done' },
      android: {
        // The alarm channel, not the countdown's — see the comment by REST_DONE_CHANNEL_ID.
        // On Android 8+ the channel's own sound/AudioAttributes govern playback, so this is
        // what actually makes the alert ride the ALARM stream instead of notification/ringer.
        channelId: restDoneChannelId(),
        importance: AndroidImportance.HIGH,
        visibility: AndroidVisibility.PUBLIC,
        category: AndroidCategory.ALARM,
        sound: 'rest_done',
        vibrationPattern: DONE_VIBRATION_PATTERN,
        pressAction: { id: 'default' },
      },
    },
    {
      type: TriggerType.TIMESTAMP,
      timestamp: endAt,
      alarmManager: { allowWhileIdle: true },
    }
  );
}

export async function cancelRestNotifications() {
  await notifee.cancelNotification(REST_NOTIFICATION_ID).catch(() => {});
  await notifee.cancelTriggerNotification(REST_NOTIFICATION_ID).catch(() => {});
}

/**
 * Handles a -15s/+15s notification action press purely from the notification's own data —
 * no React, no RestTimerContext — so it works whether the app is backgrounded or fully killed.
 * When the app happens to be open in the foreground too, RestTimerContext's own
 * onForegroundEvent listener (registered in RestTimerContext.tsx) handles the same press
 * through the real `addSeconds`, which notifee delivers the event to instead of this one — the
 * two are mutually exclusive per press, not a double-adjustment.
 */
async function handleRestActionPress(event: NotifeeEvent) {
  if (event.type !== EventType.ACTION_PRESS) return;
  const actionId = event.detail.pressAction?.id;
  if (actionId !== REST_ACTION_MINUS_15 && actionId !== REST_ACTION_PLUS_15) return;
  const data = (event.detail.notification?.data ?? {}) as Record<string, string>;
  const endAt = Number(data.endAt);
  if (!endAt) return;
  const delta = actionId === REST_ACTION_PLUS_15 ? 15 : -15;
  const nextEndAt = Math.max(Date.now(), endAt + delta * 1000);
  const remaining = Math.max(1, Math.round((nextEndAt - Date.now()) / 1000));
  const forSetId = data.forSetId ? Number(data.forSetId) : null;
  await startRestNotification(remaining, data.label ?? '', forSetId);
}

notifee.onBackgroundEvent(handleRestActionPress);

/**
 * Reconstructs in-progress (or just-finished) rest state from the OS-scheduled notification
 * itself. Needed because Android can kill the JS process while the screen is off during a
 * rest — RestTimerContext's state lives only in memory, so on relaunch it would otherwise
 * forget a rest was ever happening, even though the real, OS-level timer kept running.
 */
export async function getPersistedRestState(): Promise<PersistedRestState | null> {
  try {
    const triggerIds = await notifee.getTriggerNotificationIds();
    if (triggerIds.includes(REST_NOTIFICATION_ID)) {
      const triggers = await notifee.getTriggerNotifications();
      const match = triggers.find((t) => t.notification.id === REST_NOTIFICATION_ID);
      if (match && match.trigger.type === TriggerType.TIMESTAMP) {
        const data = (match.notification.data ?? {}) as Record<string, string>;
        return {
          endAt: match.trigger.timestamp,
          label: data.label ?? '',
          totalSeconds: Number(data.totalSeconds ?? 0),
          forSetId: data.forSetId ? Number(data.forSetId) : null,
        };
      }
    }

    const displayed = await notifee.getDisplayedNotifications();
    const done = displayed.find(
      (d) => d.notification.id === REST_NOTIFICATION_ID && d.notification.data?.phase === 'done'
    );
    if (done) {
      const data = (done.notification.data ?? {}) as Record<string, string>;
      return {
        // Already fired while backgrounded — treat it as just having ended.
        endAt: Date.now() - 1000,
        label: data.label ?? '',
        totalSeconds: Number(data.totalSeconds ?? 0),
        forSetId: data.forSetId ? Number(data.forSetId) : null,
      };
    }
  } catch (err) {
    console.warn('Failed to read persisted rest state', err);
  }
  return null;
}
