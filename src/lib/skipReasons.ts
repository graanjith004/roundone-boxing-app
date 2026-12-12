import { StorageLike } from './programProgress';

export const SKIP_REASONS_STORAGE_KEY = 'roundone_skip_reasons_v1';

export type SkipReasonId =
  | 'need_break'
  | 'too_difficult'
  | 'no_space_or_equipment'
  | 'pain_or_discomfort'
  | 'something_else';

export type SkipSheetChoice = SkipReasonId | 'keep_going';

export interface SkipReasonEntry {
  reason: SkipReasonId;
  segmentId: string;
  workoutId?: string;
  timestamp: string;
}

export interface SkipActionOutcome {
  action: 'pause' | 'skip' | 'stop_pain' | 'keep_going';
  saveReason: boolean;
  skipSegment: boolean;
  pauseSession: boolean;
  stopSession: boolean;
  showSafetyMessage: boolean;
  markSessionComplete: false;
}

export const SKIP_REASON_ORDER: readonly SkipReasonId[] = [
  'need_break',
  'too_difficult',
  'no_space_or_equipment',
  'pain_or_discomfort',
  'something_else',
];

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

export function clearSkipReasonsMemoryFallback(): void {
  memoryFallback.clear();
}

function getStorage(storage?: StorageLike | null): StorageLike {
  if (storage) return storage;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Fall back to memory storage
  }
  return fallbackStorage;
}

function isValidReason(v: unknown): v is SkipReasonId {
  return (
    v === 'need_break' ||
    v === 'too_difficult' ||
    v === 'no_space_or_equipment' ||
    v === 'pain_or_discomfort' ||
    v === 'something_else'
  );
}

export function loadSkipReasons(storage?: StorageLike | null): SkipReasonEntry[] {
  const store = getStorage(storage);
  try {
    const raw = store.getItem(SKIP_REASONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is SkipReasonEntry => {
      if (!item || typeof item !== 'object') return false;
      const obj = item as Record<string, unknown>;
      return (
        isValidReason(obj.reason) &&
        typeof obj.segmentId === 'string' &&
        obj.segmentId.trim().length > 0 &&
        typeof obj.timestamp === 'string' &&
        obj.timestamp.trim().length > 0
      );
    });
  } catch {
    return [];
  }
}

export function recordSkipReason(
  entry: Omit<SkipReasonEntry, 'timestamp'> & { timestamp?: string },
  storage?: StorageLike | null,
): SkipReasonEntry[] {
  const store = getStorage(storage);
  const existing = loadSkipReasons(store);
  const nextEntry: SkipReasonEntry = {
    reason: entry.reason,
    segmentId: entry.segmentId,
    ...(entry.workoutId ? { workoutId: entry.workoutId } : {}),
    timestamp: entry.timestamp ?? new Date().toISOString(),
  };
  const next = [...existing, nextEntry];
  try {
    store.setItem(SKIP_REASONS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota/security errors
  }
  return next;
}

export function clearSkipReasons(storage?: StorageLike | null): void {
  const store = getStorage(storage);
  try {
    if (store.removeItem) {
      store.removeItem(SKIP_REASONS_STORAGE_KEY);
    } else {
      store.setItem(SKIP_REASONS_STORAGE_KEY, '[]');
    }
  } catch {
    // Ignore storage errors
  }
}

export function resolveSkipAction(choice: SkipSheetChoice): SkipActionOutcome {
  switch (choice) {
    case 'need_break':
      return {
        action: 'pause',
        saveReason: true,
        skipSegment: false,
        pauseSession: true,
        stopSession: false,
        showSafetyMessage: false,
        markSessionComplete: false,
      };
    case 'pain_or_discomfort':
      return {
        action: 'stop_pain',
        saveReason: true,
        skipSegment: false,
        pauseSession: true,
        stopSession: true,
        showSafetyMessage: true,
        markSessionComplete: false,
      };
    case 'keep_going':
      return {
        action: 'keep_going',
        saveReason: false,
        skipSegment: false,
        pauseSession: false,
        stopSession: false,
        showSafetyMessage: false,
        markSessionComplete: false,
      };
    case 'too_difficult':
    case 'no_space_or_equipment':
    case 'something_else':
      return {
        action: 'skip',
        saveReason: true,
        skipSegment: true,
        pauseSession: false,
        stopSession: false,
        showSafetyMessage: false,
        markSessionComplete: false,
      };
  }
}
