import type { RoundReview } from '../types';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

export interface WorkoutRecord {
  id: string;
  /** Local calendar date in YYYY-MM-DD format */
  date: string;
  /** ISO timestamp when the workout finished */
  finishedAt: string;
  /** Number of segments/rounds completed */
  segmentsDone: number;
  /** Duration in minutes */
  minutes: number;
  /** Average live camera form score (0-100), only set if the camera was used */
  avgFormScore?: number;
}

export interface SaveWorkoutInput {
  date?: string | Date;
  finishedAt?: string;
  segmentsDone: number;
  minutes: number;
  avgFormScore?: number | null;
}

export interface ActivitySummary {
  daysTrained: number;
  currentStreak: number;
  totalWorkouts: number;
  totalMinutes: number;
  thisWeekMinutes: number;
}

export interface WaterState {
  /** Local calendar date in YYYY-MM-DD format that `glasses` applies to */
  date: string;
  /** Glasses logged on `date` */
  glasses: number;
  /** Editable daily glass goal (default 8) */
  goal: number;
  /** History of glasses per local date YYYY-MM-DD */
  byDate: Record<string, number>;
}

export interface DailyActivityPoint {
  date: string;
  dayLabel: string;
  isToday: boolean;
  minutes: number;
  workouts: number;
  waterGlasses: number;
  waterGoal: number;
}

export interface ActivityOptions {
  storage?: StorageLike;
  now?: Date;
}

export const WORKOUTS_STORAGE_KEY = 'roundone_workouts_v1';
export const WATER_STORAGE_KEY = 'roundone_water_v1';
export const DEFAULT_WATER_GOAL = 8;
export const MIN_WATER_GOAL = 1;
export const MAX_WATER_GOAL = 30;
export const MAX_WATER_GLASSES = 50;

const WATER_HISTORY_RETENTION_DAYS = 90;
const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
const SHORT_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

const memoryStore = new Map<string, string>();

const memoryStorage: StorageLike = {
  getItem(key: string): string | null {
    return memoryStore.has(key) ? (memoryStore.get(key) ?? null) : null;
  },
  setItem(key: string, value: string): void {
    memoryStore.set(key, value);
  },
  removeItem(key: string): void {
    memoryStore.delete(key);
  },
};

export function clearFallbackMemoryStorage(): void {
  memoryStore.clear();
}

function readRaw(key: string, storage?: StorageLike): string | null {
  if (storage) {
    try {
      return storage.getItem(key);
    } catch {
      return memoryStorage.getItem(key);
    }
  }
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(key);
    }
  } catch {
    // Fall back to in-memory storage when localStorage is blocked or unavailable
  }
  return memoryStorage.getItem(key);
}

function writeRaw(key: string, value: string, storage?: StorageLike): void {
  if (storage) {
    try {
      storage.setItem(key, value);
      return;
    } catch {
      memoryStorage.setItem(key, value);
      return;
    }
  }
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, value);
      return;
    }
  } catch {
    // Fall back to in-memory storage on quota/security errors
  }
  memoryStorage.setItem(key, value);
}

export function isValidDateKey(value: unknown): value is string {
  if (typeof value !== 'string' || !DATE_KEY_RE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

export function toLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseLocalDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  return toLocalDateKey(new Date(y, m - 1, d + deltaDays));
}

export function getWeekStartKey(now: Date = new Date()): string {
  const todayKey = toLocalDateKey(now);
  const daysSinceMonday = (now.getDay() + 6) % 7;
  return addDaysToDateKey(todayKey, -daysSinceMonday);
}

export function msUntilNextMidnight(now: Date = new Date()): number {
  const nextMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    0,
    0,
    0,
    0,
  );
  return Math.max(0, nextMidnight.getTime() - now.getTime());
}

function roundMinutes(value: number): number {
  return Math.round(value * 10) / 10;
}

function sanitizeWorkout(item: unknown): WorkoutRecord | null {
  if (!item || typeof item !== 'object') return null;
  const obj = item as Record<string, unknown>;
  if (typeof obj.id !== 'string' || !obj.id) return null;
  if (!isValidDateKey(obj.date)) return null;

  const segmentsDone =
    typeof obj.segmentsDone === 'number' && Number.isFinite(obj.segmentsDone) && obj.segmentsDone >= 0
      ? Math.round(obj.segmentsDone)
      : 0;
  const minutes =
    typeof obj.minutes === 'number' && Number.isFinite(obj.minutes) && obj.minutes >= 0
      ? roundMinutes(obj.minutes)
      : 0;
  const finishedAt =
    typeof obj.finishedAt === 'string' && obj.finishedAt.length > 0
      ? obj.finishedAt
      : parseLocalDateKey(obj.date).toISOString();

  const record: WorkoutRecord = {
    id: obj.id,
    date: obj.date,
    finishedAt,
    segmentsDone,
    minutes,
  };

  if (typeof obj.avgFormScore === 'number' && Number.isFinite(obj.avgFormScore)) {
    record.avgFormScore = Math.max(0, Math.min(100, Math.round(obj.avgFormScore)));
  }

  return record;
}

export function loadWorkouts(storage?: StorageLike): WorkoutRecord[] {
  const raw = readRaw(WORKOUTS_STORAGE_KEY, storage);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const records: WorkoutRecord[] = [];
    for (const item of parsed) {
      const clean = sanitizeWorkout(item);
      if (clean) records.push(clean);
    }
    return records;
  } catch {
    return [];
  }
}

export function saveWorkout(
  input: SaveWorkoutInput,
  options: ActivityOptions = {},
): WorkoutRecord {
  const now = options.now ?? new Date();
  const dateKey =
    typeof input.date === 'string' && isValidDateKey(input.date)
      ? input.date
      : input.date instanceof Date
        ? toLocalDateKey(input.date)
        : toLocalDateKey(now);

  const segmentsDone = Math.max(0, Math.round(Number.isFinite(input.segmentsDone) ? input.segmentsDone : 0));
  const minutes = Math.max(0, roundMinutes(Number.isFinite(input.minutes) ? input.minutes : 0));

  const record: WorkoutRecord = {
    id: `w-${now.getTime()}-${Math.random().toString(36).slice(2, 8)}`,
    date: dateKey,
    finishedAt: input.finishedAt ?? now.toISOString(),
    segmentsDone,
    minutes,
  };

  if (typeof input.avgFormScore === 'number' && Number.isFinite(input.avgFormScore)) {
    record.avgFormScore = Math.max(0, Math.min(100, Math.round(input.avgFormScore)));
  }

  const existing = loadWorkouts(options.storage);
  const updated = [...existing, record];
  writeRaw(WORKOUTS_STORAGE_KEY, JSON.stringify(updated), options.storage);
  return record;
}

export function recordFinishedRound(
  review: RoundReview,
  options: ActivityOptions & { segmentsDone?: number } = {},
): WorkoutRecord {
  const minutes = Math.max(1, Math.round(Math.max(1, review.duration_sec) / 60));
  const avgFormScore =
    review.camera && review.camera.frames_scored > 0
      ? review.camera.avg_form_score
      : undefined;

  return saveWorkout(
    {
      segmentsDone: options.segmentsDone ?? 1,
      minutes,
      avgFormScore,
    },
    options,
  );
}

export function computeCurrentStreak(
  workouts: ReadonlyArray<Pick<WorkoutRecord, 'date'>>,
  now: Date = new Date(),
): number {
  const todayKey = toLocalDateKey(now);
  const trainedDates = new Set<string>();
  for (const w of workouts) {
    if (isValidDateKey(w.date) && w.date <= todayKey) {
      trainedDates.add(w.date);
    }
  }
  if (trainedDates.size === 0) return 0;

  const yesterdayKey = addDaysToDateKey(todayKey, -1);
  let cursor: string;
  if (trainedDates.has(todayKey)) {
    cursor = todayKey;
  } else if (trainedDates.has(yesterdayKey)) {
    cursor = yesterdayKey;
  } else {
    return 0;
  }

  let streak = 0;
  while (trainedDates.has(cursor)) {
    streak += 1;
    cursor = addDaysToDateKey(cursor, -1);
  }
  return streak;
}

export function getActivitySummary(
  workouts: ReadonlyArray<WorkoutRecord>,
  now: Date = new Date(),
): ActivitySummary {
  const todayKey = toLocalDateKey(now);
  const weekStartKey = getWeekStartKey(now);

  const uniqueDays = new Set<string>();
  let totalMinutes = 0;
  let thisWeekMinutes = 0;

  for (const w of workouts) {
    if (isValidDateKey(w.date)) {
      uniqueDays.add(w.date);
      if (w.date >= weekStartKey && w.date <= todayKey) {
        thisWeekMinutes += w.minutes;
      }
    }
    totalMinutes += w.minutes;
  }

  return {
    daysTrained: uniqueDays.size,
    currentStreak: computeCurrentStreak(workouts, now),
    totalWorkouts: workouts.length,
    totalMinutes: roundMinutes(totalMinutes),
    thisWeekMinutes: roundMinutes(thisWeekMinutes),
  };
}

export function loadActivitySummary(options: ActivityOptions = {}): ActivitySummary {
  const workouts = loadWorkouts(options.storage);
  return getActivitySummary(workouts, options.now);
}

function clampGoal(goal: number): number {
  if (!Number.isFinite(goal)) return DEFAULT_WATER_GOAL;
  return Math.max(MIN_WATER_GOAL, Math.min(MAX_WATER_GOAL, Math.round(goal)));
}

function clampGlasses(glasses: number): number {
  if (!Number.isFinite(glasses)) return 0;
  return Math.max(0, Math.min(MAX_WATER_GLASSES, Math.round(glasses)));
}

function pruneWaterHistory(
  byDate: Record<string, number>,
  todayKey: string,
): Record<string, number> {
  const cutoff = addDaysToDateKey(todayKey, -WATER_HISTORY_RETENTION_DAYS);
  const next: Record<string, number> = {};
  for (const [key, val] of Object.entries(byDate)) {
    if (isValidDateKey(key) && key >= cutoff) {
      next[key] = clampGlasses(val);
    }
  }
  return next;
}

export function resetWaterIfMidnightPassed(
  state: WaterState,
  now: Date = new Date(),
): WaterState {
  const todayKey = toLocalDateKey(now);
  const pruned = pruneWaterHistory(state.byDate, todayKey);
  if (state.date === todayKey) {
    const glasses = clampGlasses(pruned[todayKey] ?? state.glasses);
    return {
      date: todayKey,
      glasses,
      goal: clampGoal(state.goal),
      byDate: { ...pruned, [todayKey]: glasses },
    };
  }
  // Midnight has passed: preserve prior day totals in `byDate`, reset today's glasses to 0
  const preservedPrev =
    isValidDateKey(state.date) && state.glasses > 0 && pruned[state.date] === undefined
      ? { ...pruned, [state.date]: clampGlasses(state.glasses) }
      : pruned;
  const todayGlasses = clampGlasses(preservedPrev[todayKey] ?? 0);
  return {
    date: todayKey,
    glasses: todayGlasses,
    goal: clampGoal(state.goal),
    byDate: { ...preservedPrev, [todayKey]: todayGlasses },
  };
}

function persistWaterState(state: WaterState, storage?: StorageLike): void {
  writeRaw(WATER_STORAGE_KEY, JSON.stringify(state), storage);
}

export function loadWaterState(options: ActivityOptions = {}): WaterState {
  const now = options.now ?? new Date();
  const todayKey = toLocalDateKey(now);
  const defaultState: WaterState = {
    date: todayKey,
    glasses: 0,
    goal: DEFAULT_WATER_GOAL,
    byDate: { [todayKey]: 0 },
  };

  const raw = readRaw(WATER_STORAGE_KEY, options.storage);
  if (!raw) return defaultState;

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return defaultState;
    const obj = parsed as Record<string, unknown>;

    const goal = typeof obj.goal === 'number' ? clampGoal(obj.goal) : DEFAULT_WATER_GOAL;
    const storedDate = isValidDateKey(obj.date) ? obj.date : todayKey;
    const storedGlasses = typeof obj.glasses === 'number' ? clampGlasses(obj.glasses) : 0;

    const byDate: Record<string, number> = {};
    if (obj.byDate && typeof obj.byDate === 'object') {
      for (const [k, v] of Object.entries(obj.byDate as Record<string, unknown>)) {
        if (isValidDateKey(k) && typeof v === 'number') {
          byDate[k] = clampGlasses(v);
        }
      }
    }
    if (byDate[storedDate] === undefined) {
      byDate[storedDate] = storedGlasses;
    }

    const rolled = resetWaterIfMidnightPassed(
      {
        date: storedDate,
        glasses: storedGlasses,
        goal,
        byDate,
      },
      now,
    );

    if (storedDate !== todayKey) {
      persistWaterState(rolled, options.storage);
    }
    return rolled;
  } catch {
    return defaultState;
  }
}

export function adjustWaterGlasses(
  delta: number,
  options: ActivityOptions = {},
): WaterState {
  const current = loadWaterState(options);
  const nextGlasses = clampGlasses(current.glasses + delta);
  const next: WaterState = {
    ...current,
    glasses: nextGlasses,
    byDate: {
      ...current.byDate,
      [current.date]: nextGlasses,
    },
  };
  persistWaterState(next, options.storage);
  return next;
}

export function setWaterGoal(
  goal: number,
  options: ActivityOptions = {},
): WaterState {
  const current = loadWaterState(options);
  const next: WaterState = {
    ...current,
    goal: clampGoal(goal),
  };
  persistWaterState(next, options.storage);
  return next;
}

export function getLast7DaysActivity(
  options: ActivityOptions = {},
): DailyActivityPoint[] {
  const now = options.now ?? new Date();
  const todayKey = toLocalDateKey(now);
  const workouts = loadWorkouts(options.storage);
  const water = loadWaterState(options);

  const minutesByDate = new Map<string, number>();
  const workoutsByDate = new Map<string, number>();

  for (const w of workouts) {
    if (!isValidDateKey(w.date)) continue;
    minutesByDate.set(w.date, roundMinutes((minutesByDate.get(w.date) ?? 0) + w.minutes));
    workoutsByDate.set(w.date, (workoutsByDate.get(w.date) ?? 0) + 1);
  }

  const points: DailyActivityPoint[] = [];
  for (let offset = -6; offset <= 0; offset += 1) {
    const dateKey = addDaysToDateKey(todayKey, offset);
    const dt = parseLocalDateKey(dateKey);
    const isToday = offset === 0;
    points.push({
      date: dateKey,
      dayLabel: isToday ? 'Today' : SHORT_WEEKDAYS[dt.getDay()],
      isToday,
      minutes: minutesByDate.get(dateKey) ?? 0,
      workouts: workoutsByDate.get(dateKey) ?? 0,
      waterGlasses: water.byDate[dateKey] ?? 0,
      waterGoal: water.goal,
    });
  }

  return points;
}
