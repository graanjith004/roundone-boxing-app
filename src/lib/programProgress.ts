import {
  BOXING_FOUNDATIONS_PROGRAM_ID,
  TrainingProgram,
} from '../data/programs';
import { DAY_1_WORKOUT, WorkoutSegment } from '../data/workouts';

export const PROGRAM_PROGRESS_STORAGE_KEY = 'roundone_program_progress_v1';

/** Baseline completed segments for Day 1 reset: 1/7 (14%). */
export const DAY_1_BASELINE_SEGMENTS: readonly string[] = ['warmup'];

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

export interface ProgramProgressState {
  /** Legacy Day numbers (1..14) that have been fully completed (Day 1 maps to Boxing Foundations session 1). */
  completedDays: number[];
  /** Completed segment IDs mapped by day ID (e.g. 'day-1': ['warmup', 'round-1']). */
  completedSegmentsByDay: Record<string, string[]>;
  /** Completed session numbers (1..6) mapped by program ID. */
  completedSessionsByProgram: Record<string, number[]>;
  /** Completed segment IDs mapped by session workout ID (e.g. 'day-1', 'hooks-and-pivots-s2'). */
  completedSegmentsBySession: Record<string, string[]>;
  /** ISO timestamp of the latest progress update. */
  lastUpdatedAt: string | null;
}

export interface ProgramProgressSummary {
  programId: string;
  completedSessionNumbers: number[];
  completedCount: number;
  totalCount: number;
  nextSessionNumber: number;
  isCompleted: boolean;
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
    completedSessionsByProgram: {},
    completedSegmentsBySession: {},
    lastUpdatedAt: null,
  };
}

function sanitizeSegmentsMap(rawMap: unknown): Record<string, string[]> {
  const result: Record<string, string[]> = {};
  if (!rawMap || typeof rawMap !== 'object') return result;
  for (const [key, segs] of Object.entries(rawMap as Record<string, unknown>)) {
    if (typeof key === 'string' && Array.isArray(segs)) {
      const cleanSegs = Array.from(
        new Set(segs.filter((s): s is string => typeof s === 'string' && s.trim().length > 0)),
      );
      if (cleanSegs.length > 0) {
        result[key] = cleanSegs;
      }
    }
  }
  return result;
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
        item <= 14 &&
        !seen.has(item)
      ) {
        seen.add(item);
        completedDays.push(item);
      }
    }
    completedDays.sort((a, b) => a - b);
  }

  const completedSegmentsByDay = sanitizeSegmentsMap(obj.completedSegmentsByDay);
  const completedSegmentsBySession = sanitizeSegmentsMap(obj.completedSegmentsBySession);

  // Sync legacy Day 1 segments into session map if not present
  if (completedSegmentsByDay[DAY_1_WORKOUT.id] && !completedSegmentsBySession[DAY_1_WORKOUT.id]) {
    completedSegmentsBySession[DAY_1_WORKOUT.id] = [...completedSegmentsByDay[DAY_1_WORKOUT.id]];
  }

  const completedSessionsByProgram: Record<string, number[]> = {};
  if (obj.completedSessionsByProgram && typeof obj.completedSessionsByProgram === 'object') {
    for (const [programId, nums] of Object.entries(
      obj.completedSessionsByProgram as Record<string, unknown>,
    )) {
      if (typeof programId === 'string' && Array.isArray(nums)) {
        const cleanNums = Array.from(
          new Set(
            nums.filter(
              (n): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 6,
            ),
          ),
        ).sort((a, b) => a - b);
        if (cleanNums.length > 0) {
          completedSessionsByProgram[programId] = cleanNums;
        }
      }
    }
  }

  // Existing Day 1 completion counts as Boxing Foundations session 1
  if (completedDays.includes(1)) {
    const bf = completedSessionsByProgram[BOXING_FOUNDATIONS_PROGRAM_ID] ?? [];
    if (!bf.includes(1)) {
      completedSessionsByProgram[BOXING_FOUNDATIONS_PROGRAM_ID] = [...bf, 1].sort((a, b) => a - b);
    }
  }

  const lastUpdatedAt =
    typeof obj.lastUpdatedAt === 'string' && obj.lastUpdatedAt.length > 0
      ? obj.lastUpdatedAt
      : null;

  return {
    completedDays,
    completedSegmentsByDay,
    completedSessionsByProgram,
    completedSegmentsBySession,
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

export function markProgramSessionSegmentCompleted(
  programId: string,
  sessionNumber: number,
  sessionId: string,
  segmentId: string,
  allSegmentIds: readonly string[],
  storage?: StorageLike | null,
  nowIso: string = new Date().toISOString(),
): ProgramProgressState {
  const current = loadProgramProgress(storage);
  const existingSegs = current.completedSegmentsBySession[sessionId] ?? [];
  const nextSegs = existingSegs.includes(segmentId) ? existingSegs : [...existingSegs, segmentId];

  const allDone =
    allSegmentIds.length > 0 && allSegmentIds.every((id) => nextSegs.includes(id));

  const existingProgSessions = current.completedSessionsByProgram[programId] ?? [];
  const nextProgSessions =
    allDone && !existingProgSessions.includes(sessionNumber)
      ? [...existingProgSessions, sessionNumber].sort((a, b) => a - b)
      : existingProgSessions;

  const isDay1 = programId === BOXING_FOUNDATIONS_PROGRAM_ID && sessionNumber === 1;
  const nextCompletedDays =
    isDay1 && allDone && !current.completedDays.includes(1)
      ? [...current.completedDays, 1].sort((a, b) => a - b)
      : current.completedDays;

  const nextCompletedSegmentsByDay = isDay1
    ? { ...current.completedSegmentsByDay, [sessionId]: nextSegs }
    : current.completedSegmentsByDay;

  const next: ProgramProgressState = {
    completedDays: nextCompletedDays,
    completedSegmentsByDay: nextCompletedSegmentsByDay,
    completedSessionsByProgram: {
      ...current.completedSessionsByProgram,
      ...(nextProgSessions.length > 0 ? { [programId]: nextProgSessions } : {}),
    },
    completedSegmentsBySession: {
      ...current.completedSegmentsBySession,
      [sessionId]: nextSegs,
    },
    lastUpdatedAt: nowIso,
  };

  saveProgramProgress(next, storage);
  return next;
}

export function markProgramSessionCompleted(
  programId: string,
  sessionNumber: number,
  sessionId: string,
  allSegmentIds: readonly string[],
  storage?: StorageLike | null,
  nowIso: string = new Date().toISOString(),
): ProgramProgressState {
  const current = loadProgramProgress(storage);
  const existingProgSessions = current.completedSessionsByProgram[programId] ?? [];
  const nextProgSessions = existingProgSessions.includes(sessionNumber)
    ? existingProgSessions
    : [...existingProgSessions, sessionNumber].sort((a, b) => a - b);

  const isDay1 = programId === BOXING_FOUNDATIONS_PROGRAM_ID && sessionNumber === 1;
  const nextCompletedDays =
    isDay1 && !current.completedDays.includes(1)
      ? [...current.completedDays, 1].sort((a, b) => a - b)
      : current.completedDays;

  const nextCompletedSegmentsByDay = isDay1
    ? { ...current.completedSegmentsByDay, [sessionId]: [...allSegmentIds] }
    : current.completedSegmentsByDay;

  const next: ProgramProgressState = {
    completedDays: nextCompletedDays,
    completedSegmentsByDay: nextCompletedSegmentsByDay,
    completedSessionsByProgram: {
      ...current.completedSessionsByProgram,
      [programId]: nextProgSessions,
    },
    completedSegmentsBySession: {
      ...current.completedSegmentsBySession,
      [sessionId]: [...allSegmentIds],
    },
    lastUpdatedAt: nowIso,
  };

  saveProgramProgress(next, storage);
  return next;
}

export function unmarkProgramSessionSegmentCompleted(
  programId: string,
  sessionNumber: number,
  sessionId: string,
  segmentId: string,
  storage?: StorageLike | null,
  nowIso: string = new Date().toISOString(),
): ProgramProgressState {
  const current = loadProgramProgress(storage);
  const existingSegs = current.completedSegmentsBySession[sessionId] ?? [];
  const filtered = existingSegs.filter((id) => id !== segmentId);

  const nextSegsBySession = { ...current.completedSegmentsBySession };
  if (filtered.length > 0) {
    nextSegsBySession[sessionId] = filtered;
  } else {
    delete nextSegsBySession[sessionId];
  }

  const nextProgSessions = (current.completedSessionsByProgram[programId] ?? []).filter(
    (n) => n !== sessionNumber,
  );
  const nextSessionsByProgram = { ...current.completedSessionsByProgram };
  if (nextProgSessions.length > 0) {
    nextSessionsByProgram[programId] = nextProgSessions;
  } else {
    delete nextSessionsByProgram[programId];
  }

  const isDay1 = programId === BOXING_FOUNDATIONS_PROGRAM_ID && sessionNumber === 1;
  const nextSegsByDay = { ...current.completedSegmentsByDay };
  if (isDay1) {
    if (filtered.length > 0) {
      nextSegsByDay[sessionId] = filtered;
    } else {
      delete nextSegsByDay[sessionId];
    }
  }

  const next: ProgramProgressState = {
    completedDays: isDay1
      ? current.completedDays.filter((d) => d !== 1)
      : current.completedDays,
    completedSegmentsByDay: nextSegsByDay,
    completedSessionsByProgram: nextSessionsByProgram,
    completedSegmentsBySession: nextSegsBySession,
    lastUpdatedAt: nowIso,
  };

  saveProgramProgress(next, storage);
  return next;
}

export function resetProgramSessionSegmentProgress(
  sessionId: string,
  storage?: StorageLike | null,
  nowIso: string = new Date().toISOString(),
): ProgramProgressState {
  const current = loadProgramProgress(storage);
  const nextSegsBySession = { ...current.completedSegmentsBySession };
  delete nextSegsBySession[sessionId];
  const nextSegsByDay = { ...current.completedSegmentsByDay };
  delete nextSegsByDay[sessionId];

  const next: ProgramProgressState = {
    ...current,
    completedSegmentsByDay: nextSegsByDay,
    completedSegmentsBySession: nextSegsBySession,
    lastUpdatedAt: nowIso,
  };
  saveProgramProgress(next, storage);
  return next;
}

/**
 * Legacy helper: records completion of a single workout segment for a training day and persists it.
 */
export function markSegmentCompleted(
  dayNumber: number,
  dayId: string,
  segmentId: string,
  allSegmentIds: readonly string[],
  storage?: StorageLike | null,
  nowIso: string = new Date().toISOString(),
): ProgramProgressState {
  if (dayNumber === 1) {
    return markProgramSessionSegmentCompleted(
      BOXING_FOUNDATIONS_PROGRAM_ID,
      1,
      dayId,
      segmentId,
      allSegmentIds,
      storage,
      nowIso,
    );
  }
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
    ...current,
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
 * Legacy helper: marks a full training day completed and records all its segments as done.
 */
export function markDayCompleted(
  dayNumber: number,
  dayId: string,
  allSegmentIds: readonly string[],
  storage?: StorageLike | null,
  nowIso: string = new Date().toISOString(),
): ProgramProgressState {
  if (dayNumber === 1) {
    return markProgramSessionCompleted(
      BOXING_FOUNDATIONS_PROGRAM_ID,
      1,
      dayId,
      allSegmentIds,
      storage,
      nowIso,
    );
  }
  const current = loadProgramProgress(storage);
  const nextCompletedDays = current.completedDays.includes(dayNumber)
    ? current.completedDays
    : [...current.completedDays, dayNumber].sort((a, b) => a - b);

  const next: ProgramProgressState = {
    ...current,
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

/** Clears completed segments for a single day. */
export function resetDaySegmentProgress(
  dayId: string,
  storage?: StorageLike | null,
  nowIso: string = new Date().toISOString(),
): ProgramProgressState {
  return resetProgramSessionSegmentProgress(dayId, storage, nowIso);
}

/** Fully resets a day's progress (both segments and day-completed flag). */
export function resetDayFullProgress(
  dayNumber: number,
  dayId: string,
  storage?: StorageLike | null,
  nowIso: string = new Date().toISOString(),
): ProgramProgressState {
  const current = loadProgramProgress(storage);
  const restDay = { ...current.completedSegmentsByDay };
  delete restDay[dayId];
  const restSession = { ...current.completedSegmentsBySession };
  delete restSession[dayId];

  const nextSessionsByProgram = { ...current.completedSessionsByProgram };
  if (dayNumber === 1 && nextSessionsByProgram[BOXING_FOUNDATIONS_PROGRAM_ID]) {
    const filtered = nextSessionsByProgram[BOXING_FOUNDATIONS_PROGRAM_ID].filter((n) => n !== 1);
    if (filtered.length > 0) {
      nextSessionsByProgram[BOXING_FOUNDATIONS_PROGRAM_ID] = filtered;
    } else {
      delete nextSessionsByProgram[BOXING_FOUNDATIONS_PROGRAM_ID];
    }
  }

  const next: ProgramProgressState = {
    completedDays: current.completedDays.filter((d) => d !== dayNumber),
    completedSegmentsByDay: restDay,
    completedSessionsByProgram: nextSessionsByProgram,
    completedSegmentsBySession: restSession,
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

/** Removes a single segment's completion record. */
export function unmarkSegmentCompleted(
  dayNumber: number,
  dayId: string,
  segmentId: string,
  storage?: StorageLike | null,
  nowIso: string = new Date().toISOString(),
): ProgramProgressState {
  if (dayNumber === 1) {
    return unmarkProgramSessionSegmentCompleted(
      BOXING_FOUNDATIONS_PROGRAM_ID,
      1,
      dayId,
      segmentId,
      storage,
      nowIso,
    );
  }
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
    ...current,
    completedDays: current.completedDays.filter((d) => d !== dayNumber),
    completedSegmentsByDay: rest,
    lastUpdatedAt: nowIso,
  };
  saveProgramProgress(next, storage);
  return next;
}

export function getProgramProgressSummary(
  progress: ProgramProgressState,
  program: TrainingProgram,
): ProgramProgressSummary {
  const fromProgram = progress.completedSessionsByProgram[program.id] ?? [];
  const validSet = new Set<number>(
    fromProgram.filter((n) => program.sessions.some((s) => s.sessionNumber === n)),
  );

  // Existing Day 1 completion counts as Boxing Foundations session 1
  if (program.id === BOXING_FOUNDATIONS_PROGRAM_ID && progress.completedDays.includes(1)) {
    validSet.add(1);
  }

  const completedSessionNumbers = Array.from(validSet).sort((a, b) => a - b);
  const totalCount = program.sessions.length;
  const completedCount = completedSessionNumbers.length;
  const isCompleted = totalCount > 0 && completedCount >= totalCount;

  const nextIncomplete = program.sessions.find(
    (s) => !validSet.has(s.sessionNumber),
  );
  const nextSessionNumber = nextIncomplete
    ? nextIncomplete.sessionNumber
    : (program.sessions[0]?.sessionNumber ?? 1);

  return {
    programId: program.id,
    completedSessionNumbers,
    completedCount,
    totalCount,
    nextSessionNumber,
    isCompleted,
  };
}

export function getSessionResumeSegmentIndex(
  progress: ProgramProgressState,
  sessionId: string,
  segments: readonly WorkoutSegment[],
): number {
  if (segments.length === 0) return 0;
  const doneSegs = progress.completedSegmentsBySession[sessionId] ?? [];
  if (doneSegs.length === 0) return 0;
  const firstIncomplete = segments.findIndex((s) => !doneSegs.includes(s.id));
  return firstIncomplete >= 0 ? firstIncomplete : 0;
}
