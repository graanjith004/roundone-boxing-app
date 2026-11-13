// Local daily reminders (phone only). The web version lives in notifications.web.ts.
// expo-notifications is loaded on demand so it only runs when a reminder is set.

export const remindersSupported = true;

export type ScheduleResult = { ok: true; id: string } | { ok: false; reason: 'denied' | 'failed' };

const CHANNEL = 'reminders';

export async function scheduleDaily(
  hour: number,
  minute: number,
  title: string,
  body: string,
): Promise<ScheduleResult> {
  try {
    const N = await import('expo-notifications');
    N.setNotificationHandler({
      handleNotification: async () => ({
        shouldPlaySound: true,
        shouldSetBadge: false,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });
    // Android only asks for permission once a channel exists.
    await N.setNotificationChannelAsync(CHANNEL, {
      name: 'Reminders',
      importance: N.AndroidImportance.DEFAULT,
    });
    let permission = await N.getPermissionsAsync();
    if (!permission.granted) permission = await N.requestPermissionsAsync();
    if (!permission.granted) return { ok: false, reason: 'denied' };

    const id = await N.scheduleNotificationAsync({
      content: { title, body },
      trigger: { type: N.SchedulableTriggerInputTypes.DAILY, hour, minute, channelId: CHANNEL },
    });
    return { ok: true, id };
  } catch {
    return { ok: false, reason: 'failed' };
  }
}

export async function cancelReminder(id: string | null): Promise<void> {
  if (!id) return;
  try {
    const N = await import('expo-notifications');
    await N.cancelScheduledNotificationAsync(id);
  } catch {
    // Nothing to cancel.
  }
}
