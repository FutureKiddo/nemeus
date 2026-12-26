import type { SQLiteDatabase } from 'expo-sqlite';
import { Platform } from 'react-native';

import { hasDndAccess, isDndOn, setDnd } from '../../modules/gym-widget';
import { getSetting, setSetting } from '@/db/queries';

// "No molestar" while training (Android). Off unless the user switches it on in Ajustes and grants
// Do Not Disturb access. The app only ever turns off a DND it turned on itself: if the phone was
// already in DND when the workout started, it is left exactly as it was.

const ENABLED_KEY = 'dndDuringWorkout';
const SET_BY_APP_KEY = 'dndSetByApp';

export async function isWorkoutDndEnabled(db: SQLiteDatabase): Promise<boolean> {
  return (await getSetting(db, ENABLED_KEY)) === '1';
}

export async function setWorkoutDndEnabled(db: SQLiteDatabase, enabled: boolean): Promise<void> {
  await setSetting(db, ENABLED_KEY, enabled ? '1' : '0');
  if (!enabled) await leaveWorkoutFocus(db);
}

/** Called when training actually starts (a set or the warm-up). Never throws. */
export async function enterWorkoutFocus(db: SQLiteDatabase): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    if (!(await isWorkoutDndEnabled(db)) || !hasDndAccess()) return;
    if ((await getSetting(db, SET_BY_APP_KEY)) === '1') return; // already ours
    if (isDndOn()) return; // the user had it on already: not ours to manage
    if (setDnd(true)) await setSetting(db, SET_BY_APP_KEY, '1');
  } catch (err) {
    console.warn('enterWorkoutFocus failed', err);
  }
}

/** Called when the workout ends (finished, reset, or found over at launch). Never throws. */
export async function leaveWorkoutFocus(db: SQLiteDatabase): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    if ((await getSetting(db, SET_BY_APP_KEY)) !== '1') return;
    setDnd(false);
    await setSetting(db, SET_BY_APP_KEY, '0');
  } catch (err) {
    console.warn('leaveWorkoutFocus failed', err);
  }
}

/**
 * At launch: if a DND the app turned on is still active but there's no workout going on today
 * (the app was closed mid-workout, or the day changed), give the phone back its normal mode.
 */
export async function releaseStaleWorkoutFocus(db: SQLiteDatabase, workoutInProgressToday: boolean): Promise<void> {
  if (!workoutInProgressToday) await leaveWorkoutFocus(db);
}
