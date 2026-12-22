/**
 * Per-user 30-day drill plan progress stored on device in localStorage,
 * keyed separately per signed-in user id so two users on one device
 * never share progress. (Kept on device so firestore.rules does not change.)
 */

export const THIRTY_DAY_PROGRESS_KEY_PREFIX = 'roundone_30day_plan_v1:';
export const TOTAL_PLAN_DAYS = 30;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

export interface ThirtyDayProgress {
  completedDays: number[];
  lastUpdatedAt: string | null;
}

const memoryFallback = new Map<string, string>();

const fallbackStorage: StorageLike = {
  getItem: (key) => (memoryFallback.has(key) ? (memoryFallback.get(key) ?? null) : null),
  setItem: (key, value) => {
    memoryFallback.set(key, value);
  },
  removeItem: (key) => {
    memoryFallback.delete(key);
  },
};

export function clearThirtyDayProgressMemoryFallback(): void {
  memoryFallback.clear();
}

export function getThirtyDayStorageKey(userId?: string | null): string {
  const clean = typeof userId === 'string' && userId.trim().length > 0 ? userId.trim() : 'guest';
  return `${THIRTY_DAY_PROGRESS_KEY_PREFIX}${clean}`;
}

function resolveStorage(storage?: StorageLike | null): StorageLike {
  if (storage) return storage;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // ignore restricted storage
  }
  return fallbackStorage;
}

function sanitizeProgress(raw: unknown): ThirtyDayProgress {
  if (!raw || typeof raw !== 'object') {
    return { completedDays: [], lastUpdatedAt: null };
  }
  const obj = raw as Record<string, unknown>;
  const seen = new Set<number>();
  const completedDays: number[] = [];
  if (Array.isArray(obj.completedDays)) {
    for (const item of obj.completedDays) {
      if (
        typeof item === 'number' &&
        Number.isInteger(item) &&
        item >= 1 &&
        item <= TOTAL_PLAN_DAYS &&
        !seen.has(item)
      ) {
        seen.add(item);
        completedDays.push(item);
      }
    }
    completedDays.sort((a, b) => a - b);
  }
  const lastUpdatedAt = typeof obj.lastUpdatedAt === 'string' ? obj.lastUpdatedAt : null;
  return { completedDays, lastUpdatedAt };
}

export function loadThirtyDayProgress(
  userId?: string | null,
  storage?: StorageLike | null,
): ThirtyDayProgress {
  const store = resolveStorage(storage);
  const key = getThirtyDayStorageKey(userId);
  try {
    const raw = store.getItem(key);
    if (!raw) return { completedDays: [], lastUpdatedAt: null };
    return sanitizeProgress(JSON.parse(raw));
  } catch {
    return { completedDays: [], lastUpdatedAt: null };
  }
}

export function saveThirtyDayProgress(
  progress: ThirtyDayProgress,
  userId?: string | null,
  storage?: StorageLike | null,
): ThirtyDayProgress {
  const clean = sanitizeProgress(progress);
  const store = resolveStorage(storage);
  const key = getThirtyDayStorageKey(userId);
  try {
    store.setItem(key, JSON.stringify(clean));
  } catch {
    // ignore quota errors
  }
  return clean;
}

export function markThirtyDayCompleted(
  dayNumber: number,
  userId?: string | null,
  storage?: StorageLike | null,
): ThirtyDayProgress {
  const current = loadThirtyDayProgress(userId, storage);
  if (!Number.isInteger(dayNumber) || dayNumber < 1 || dayNumber > TOTAL_PLAN_DAYS) {
    return current;
  }
  if (current.completedDays.includes(dayNumber)) {
    return current;
  }
  const next: ThirtyDayProgress = {
    completedDays: [...current.completedDays, dayNumber].sort((a, b) => a - b),
    lastUpdatedAt: new Date().toISOString(),
  };
  return saveThirtyDayProgress(next, userId, storage);
}

export function resetThirtyDayProgress(
  userId?: string | null,
  storage?: StorageLike | null,
): ThirtyDayProgress {
  const empty: ThirtyDayProgress = { completedDays: [], lastUpdatedAt: new Date().toISOString() };
  return saveThirtyDayProgress(empty, userId, storage);
}

/**
 * Next day follows strictly from completed days (first incomplete day 1..30),
 * never calendar dates. Returns 30 if all 30 days are complete.
 */
export function getNextPlanDay(progress: ThirtyDayProgress): number {
  for (let d = 1; d <= TOTAL_PLAN_DAYS; d += 1) {
    if (!progress.completedDays.includes(d)) return d;
  }
  return TOTAL_PLAN_DAYS;
}

export function isThirtyDayPlanComplete(progress: ThirtyDayProgress): boolean {
  return progress.completedDays.length >= TOTAL_PLAN_DAYS;
}

export type PlanDayStatus = 'done' | 'today' | 'upcoming';

export function getPlanDayStatus(dayNumber: number, progress: ThirtyDayProgress): PlanDayStatus {
  if (progress.completedDays.includes(dayNumber)) return 'done';
  if (!isThirtyDayPlanComplete(progress) && getNextPlanDay(progress) === dayNumber) return 'today';
  return 'upcoming';
}
