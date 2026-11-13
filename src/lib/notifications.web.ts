// Web has no local scheduled notifications, so reminders are switched off here.

export const remindersSupported = false;

export type ScheduleResult = { ok: true; id: string } | { ok: false; reason: 'denied' | 'failed' };

export async function scheduleDaily(
  _hour: number,
  _minute: number,
  _title: string,
  _body: string,
): Promise<ScheduleResult> {
  return { ok: false, reason: 'failed' };
}

export async function cancelReminder(_id: string | null): Promise<void> {}
