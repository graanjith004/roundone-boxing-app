import {
  PROGRAM_TOTAL_DAYS,
  TRAINING_PROGRAM_14_DAYS,
  TrainingProgramDay,
  getProgramDay,
} from '../data/program';

export const PROGRAM_PROGRESS_STORAGE_KEY = 'roundone_program_progress_v1';

/** Baseline completed segments for Day 1 reset: 1/7 (14%). */
export const DAY_1_BASELINE_SEGMENTS: readonly string[] = ['warmup'];

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

export interface ProgramProgressState {
  /** Day numbers (1..14) that have been fully completed. */
  completedDays: number[];
  /** Completed segment IDs mapped by day ID (e.g. 'day-1': ['warmup', 'round-1']). */
  completedSegmentsByDay: Record<string, string[]>;
  /** ISO timestamp of the latest progress update. */
  lastUpdatedAt: string | null;
}

export interface DayProgressSummary {
  dayId: string;
  dayNumber: number;
  completedSegments: string[];
  completedCount: number;
  totalCount: number;
  percent: number;
  isCompleted: boolean;
  isInProgress: boolean;
  /** Next incomplete segment index to resume from (0 if fresh or completed). */
  resumeSegmentIndex: number;
}

export interface ProgramOverviewStats {
  currentDay: TrainingProgramDay;
  nextDay: TrainingProgramDay | null;
  completedDaysCount: number;
  totalDays: number;
  overallPercent: number;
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

export function clearProgramProgressMemoryFallback(): void {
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

export function createEmptyProgramProgress(): ProgramProgressState {
  return {
    completedDays: [],
    completedSegmentsByDay: {},
    lastUpdatedAt: null,
  };
}

function sanitizeProgress(raw: unknown): ProgramProgressState {
  if (!raw || typeof raw !== 'object') return createEmptyProgramProgress();
  const obj = raw as Record<string, unknown>;

  const completedDays: number[] = [];
  if (Array.isArray(obj.completedDays)) {
    const seen = new Set<number>();
    for (const item of obj.completedDays) {
      if (
        typeof item === 'number' &&
        Number.isInteger(item) &&
        item >= 1 &&
        item <= PROGRAM_TOTAL_DAYS &&
        !seen.has(item)
      ) {
        seen.add(item);
        completedDays.push(item);
      }
    }
    completedDays.sort((a, b) => a - b);
  }

  const completedSegmentsByDay: Record<string, string[]> = {};
  if (obj.completedSegmentsByDay && typeof obj.completedSegmentsByDay === 'object') {
    for (const [dayId, segs] of Object.entries(obj.completedSegmentsByDay as Record<string, unknown>)) {
      if (typeof dayId === 'string' && Array.isArray(segs)) {
        const cleanSegs = Array.from(
          new Set(segs.filter((s): s is string => typeof s === 'string' && s.trim().length > 0)),
        );
        if (cleanSegs.length > 0) {
          completedSegmentsByDay[dayId] = cleanSegs;
        }
      }
    }
  }

  const lastUpdatedAt =
    typeof obj.lastUpdatedAt === 'string' && obj.lastUpdatedAt.length > 0
      ? obj.lastUpdatedAt
      : null;

  return {
    completedDays,
    completedSegmentsByDay,
    lastUpdatedAt,
  };
}

export function loadProgramProgress(storage?: StorageLike | null): ProgramProgressState {
  const store = getStorage(storage);
  try {
    const raw = store.getItem(PROGRAM_PROGRESS_STORAGE_KEY);
    if (!raw) return createEmptyProgramProgress();
    return sanitizeProgress(JSON.parse(raw));
  } catch {
    return createEmptyProgramProgress();
  }
}

export function saveProgramProgress(
  state: ProgramProgressState,
  storage?: StorageLike | null,
): void {
  const store = getStorage(storage);
  try {
    store.setItem(PROGRAM_PROGRESS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota/security errors
  }
}

/**
 * Records completion of a single workout segment for a training day and persists it.
 * Automatically marks the day completed when every segment in `allSegmentIds` is complete.
 */
export function markSegmentCompleted(
  dayNumber: number,
  dayId: string,
  segmentId: string,
  allSegmentIds: readonly string[],
  storage?: StorageLike | null,
  nowIso: string = new Date().toISOString(),
): ProgramProgressState {
  const current = loadProgramProgress(storage);
  const existingSegs = current.completedSegmentsByDay[dayId] ?? [];
  const nextSegs = existingSegs.includes(segmentId) ? existingSegs : [...existingSegs, segmentId];

  const allDone =
    allSegmentIds.length > 0 && allSegmentIds.every((id) => nextSegs.includes(id));

  const nextCompletedDays =
    allDone && !current.completedDays.includes(dayNumber)
      ? [...current.completedDays, dayNumber].sort((a, b) => a - b)
      : current.completedDays;

  const next: ProgramProgressState = {
    completedDays: nextCompletedDays,
    completedSegmentsByDay: {
      ...current.completedSegmentsByDay,
      [dayId]: nextSegs,
    },
    lastUpdatedAt: nowIso,
  };

  saveProgramProgress(next, storage);
  return next;
}

/**
 * Marks a full training day completed and records all its segments as done.
 */
export function markDayCompleted(
  dayNumber: number,
  dayId: string,
  allSegmentIds: readonly string[],
  storage?: StorageLike | null,
  nowIso: string = new Date().toISOString(),
): ProgramProgressState {
  const current = loadProgramProgress(storage);
  const nextCompletedDays = current.completedDays.includes(dayNumber)
    ? current.completedDays
    : [...current.completedDays, dayNumber].sort((a, b) => a - b);

  const next: ProgramProgressState = {
    completedDays: nextCompletedDays,
    completedSegmentsByDay: {
      ...current.completedSegmentsByDay,
      [dayId]: [...allSegmentIds],
    },
    lastUpdatedAt: nowIso,
  };

  saveProgramProgress(next, storage);
  return next;
}

/** Clears completed segments for a single day (e.g. when re-running Day 1 from segment 1). */
export function resetDaySegmentProgress(
  dayId: string,
  storage?: StorageLike | null,
  nowIso: string = new Date().toISOString(),
): ProgramProgressState {
  const current = loadProgramProgress(storage);
  const rest = { ...current.completedSegmentsByDay };
  delete rest[dayId];
  const next: ProgramProgressState = {
    ...current,
    completedSegmentsByDay: rest,
    lastUpdatedAt: nowIso,
  };
  saveProgramProgress(next, storage);
  return next;
}

/** Fully resets a day's progress (both segments and day-completed flag) back to Step 1 (Warm-up). */
export function resetDayFullProgress(
  dayNumber: number,
  dayId: string,
  storage?: StorageLike | null,
  nowIso: string = new Date().toISOString(),
): ProgramProgressState {
  const current = loadProgramProgress(storage);
  const rest = { ...current.completedSegmentsByDay };
  delete rest[dayId];
  const next: ProgramProgressState = {
    completedDays: current.completedDays.filter((d) => d !== dayNumber),
    completedSegmentsByDay: rest,
    lastUpdatedAt: nowIso,
  };
  saveProgramProgress(next, storage);
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.removeItem(PROGRAM_PROGRESS_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
  return next;
}

/** Removes a single segment's completion record (used by Reset Segment control). */
export function unmarkSegmentCompleted(
  dayNumber: number,
  dayId: string,
  segmentId: string,
  storage?: StorageLike | null,
  nowIso: string = new Date().toISOString(),
): ProgramProgressState {
  const current = loadProgramProgress(storage);
  const existingSegs = current.completedSegmentsByDay[dayId] ?? [];
  const filtered = existingSegs.filter((id) => id !== segmentId);
  const rest = { ...current.completedSegmentsByDay };
  if (filtered.length > 0) {
    rest[dayId] = filtered;
  } else {
    delete rest[dayId];
  }
  const next: ProgramProgressState = {
    completedDays: current.completedDays.filter((d) => d !== dayNumber),
    completedSegmentsByDay: rest,
    lastUpdatedAt: nowIso,
  };
  saveProgramProgress(next, storage);
  return next;
}

export function getDayProgress(
  progress: ProgramProgressState,
  day: TrainingProgramDay,
): DayProgressSummary {
  const segments = day.workout?.segments ?? [];
  const totalCount = segments.length;
  const completedSegments = (progress.completedSegmentsByDay[day.id] ?? []).filter((id) =>
    segments.some((s) => s.id === id),
  );
  const isCompleted =
    progress.completedDays.includes(day.dayNumber) ||
    (totalCount > 0 && completedSegments.length >= totalCount);
  const completedCount = isCompleted ? totalCount : completedSegments.length;
  const percent = totalCount > 0 ? Math.min(100, Math.round((completedCount / totalCount) * 100)) : 0;

  let resumeSegmentIndex = 0;
  if (!isCompleted && totalCount > 0) {
    const firstIncomplete = segments.findIndex((s) => !completedSegments.includes(s.id));
    resumeSegmentIndex = firstIncomplete >= 0 ? firstIncomplete : 0;
  }

  return {
    dayId: day.id,
    dayNumber: day.dayNumber,
    completedSegments,
    completedCount,
    totalCount,
    percent,
    isCompleted,
    isInProgress: !isCompleted && completedCount > 0,
    resumeSegmentIndex,
  };
}

export function getProgramOverviewStats(progress: ProgramProgressState): ProgramOverviewStats {
  const day1 = getProgramDay(1) ?? TRAINING_PROGRAM_14_DAYS[0];
  const day2 = getProgramDay(2) ?? TRAINING_PROGRAM_14_DAYS[1] ?? null;
  const completedDaysCount = progress.completedDays.length;
  const overallPercent = Math.min(100, Math.round((completedDaysCount / PROGRAM_TOTAL_DAYS) * 100));

  return {
    currentDay: day1,
    nextDay: day2,
    completedDaysCount,
    totalDays: PROGRAM_TOTAL_DAYS,
    overallPercent,
  };
}
