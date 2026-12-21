/**
 * Part 11: Daily per-user health disclaimer persistence in localStorage.
 * After tapping "I Understand" on the sign-in screen, do not ask again in the Guided Plan the same day.
 */

export const HEALTH_DISCLAIMER_KEY_PREFIX = 'roundone_health_disclaimer_date_v1_';

export interface DailyStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function getLocalDateKey(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function resolveStorage(storage?: DailyStorageLike | null): DailyStorageLike | null {
  if (storage) return storage;
  try {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
  } catch {
    // ignore storage errors
  }
  return null;
}

function keyFor(uid?: string | null): string {
  return `${HEALTH_DISCLAIMER_KEY_PREFIX}${uid && uid.trim() ? uid.trim() : 'anon'}`;
}

export function hasAcceptedHealthDisclaimerToday(
  uid?: string | null,
  now: Date = new Date(),
  storage?: DailyStorageLike | null,
): boolean {
  const s = resolveStorage(storage);
  if (!s) return false;
  const today = getLocalDateKey(now);
  try {
    if (s.getItem(keyFor(uid)) === today) return true;
    // Also honor an acceptance made right before sign-in on the same day
    if (uid && s.getItem(keyFor('anon')) === today) return true;
    return false;
  } catch {
    return false;
  }
}

export function markHealthDisclaimerAcceptedToday(
  uid?: string | null,
  now: Date = new Date(),
  storage?: DailyStorageLike | null,
): void {
  const s = resolveStorage(storage);
  if (!s) return;
  const today = getLocalDateKey(now);
  try {
    s.setItem(keyFor(uid), today);
    if (!uid) s.setItem(keyFor('anon'), today);
  } catch {
    // ignore storage quota errors
  }
}
