import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';

import { MARK_DONE_ACTION, markCurrentSetDone } from '@/state/workoutNotification';

export const BACKGROUND_NOTIFICATION_TASK = 'BACKGROUND-NOTIFICATION-TASK';

TaskManager.defineTask(BACKGROUND_NOTIFICATION_TASK, async ({ data, error }) => {
  if (error || !data) return;
  const isResponse = 'actionIdentifier' in (data as Record<string, unknown>);
  if (!isResponse) return;

  const response = data as unknown as Notifications.NotificationResponse;
  if (response.actionIdentifier !== MARK_DONE_ACTION) return;

  const date = response.notification.request.content.data?.date as string | undefined;
  await markCurrentSetDone(date);
});

export async function registerWorkoutBackgroundTask() {
  await Notifications.registerTaskAsync(BACKGROUND_NOTIFICATION_TASK);
}
