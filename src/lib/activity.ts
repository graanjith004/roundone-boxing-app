import type { RoundReview } from '../types';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

export type WorkoutCategory = 'guided' | 'live_box' | 'club_video';

export type ActivityPeriod = 'week' | 'month';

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
  /** Human-readable name of what was trained (e.g. "Day 1: Boxing Foundations") */
  title?: string;
  /** Type of training activity */
  category?: WorkoutCategory;
  /** Optional club ID when training a club video/drill */
  clubId?: string;
}

export interface SaveWorkoutInput {
  date?: string | Date;
  finishedAt?: string;
  segmentsDone: number;
  minutes: number;
  avgFormScore?: number | null;
  title?: string;
  category?: WorkoutCategory;
  clubId?: string;
}

export interface ActivitySummary {
  daysTrained: number;
  currentStreak: number;
  totalWorkouts: number;
  totalMinutes: number;
  thisWeekMinutes: number;
}

export interface TrainedItemSummary {
  title: string;
  category: WorkoutCategory;
  sessions: number;
  totalMinutes: number;
  lastDate: string;
}

export interface PeriodActivitySummary {
  period: ActivityPeriod;
  periodLabel: string;
  currentStreak: number;
  daysTrained: number;
  sessionsCount: number;
  totalMinutes: number;
  trainedItems: TrainedItemSummary[];
}

export interface DailyActivityPoint {
  date: string;
  dayLabel: string;
  isToday: boolean;
  minutes: number;
  workouts: number;
}

export interface ActivityOptions {
  storage?: StorageLike;
  now?: Date;
}

export const WORKOUTS_STORAGE_KEY = 'roundone_workouts_v1';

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

export function getMonthStartKey(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}-01`;
}

export function formatTrainingDuration(minutes: number): string {
  const rounded = Math.max(0, Math.round(minutes));
  if (rounded < 60) {
    return `${rounded} min`;
  }
  const hrs = Math.floor(rounded / 60);
  const rem = rounded % 60;
  return rem === 0 ? `${hrs}h` : `${hrs}h ${rem}m`;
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

  if (typeof obj.title === 'string' && obj.title.trim().length > 0) {
    record.title = obj.title.trim().slice(0, 80);
  }

  if (obj.category === 'guided' || obj.category === 'live_box' || obj.category === 'club_video') {
    record.category = obj.category;
  }

  if (typeof obj.clubId === 'string' && obj.clubId.trim().length > 0) {
    record.clubId = obj.clubId.trim().slice(0, 40);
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

  if (typeof input.title === 'string' && input.title.trim().length > 0) {
    record.title = input.title.trim().slice(0, 80);
  }

  if (input.category === 'guided' || input.category === 'live_box' || input.category === 'club_video') {
    record.category = input.category;
  }

  if (typeof input.clubId === 'string' && input.clubId.trim().length > 0) {
    record.clubId = input.clubId.trim().slice(0, 40);
  }

  const existing = loadWorkouts(options.storage);
  const updated = [...existing, record];
  writeRaw(WORKOUTS_STORAGE_KEY, JSON.stringify(updated), options.storage);
  return record;
}

export function recordFinishedRound(
  review: RoundReview,
  options: ActivityOptions & {
    segmentsDone?: number;
    title?: string;
    category?: WorkoutCategory;
  } = {},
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
      title: options.title ?? (review.camera ? 'Live AI Boxing Round' : 'Boxing Round'),
      category: options.category ?? 'live_box',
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

export function getPeriodActivitySummary(
  workouts: ReadonlyArray<WorkoutRecord>,
  period: ActivityPeriod,
  now: Date = new Date(),
): PeriodActivitySummary {
  const todayKey = toLocalDateKey(now);
  const startKey = period === 'month' ? getMonthStartKey(now) : getWeekStartKey(now);

  const uniqueDays = new Set<string>();
  const itemMap = new Map<string, TrainedItemSummary>();
  let totalMinutes = 0;
  let sessionsCount = 0;

  for (const w of workouts) {
    if (!isValidDateKey(w.date) || w.date < startKey || w.date > todayKey) {
      continue;
    }
    uniqueDays.add(w.date);
    totalMinutes += w.minutes;
    sessionsCount += 1;

    const category: WorkoutCategory = w.category ?? (w.avgFormScore !== undefined ? 'live_box' : 'guided');
    const title = w.title?.trim() || (category === 'live_box' ? 'Live AI Boxing Round' : 'Boxing Training');
    const key = `${category}::${title.toLowerCase()}`;
    const existing = itemMap.get(key);
    if (existing) {
      existing.sessions += 1;
      existing.totalMinutes = roundMinutes(existing.totalMinutes + w.minutes);
      if (w.date > existing.lastDate) existing.lastDate = w.date;
    } else {
      itemMap.set(key, {
        title,
        category,
        sessions: 1,
        totalMinutes: roundMinutes(w.minutes),
        lastDate: w.date,
      });
    }
  }

  const trainedItems = Array.from(itemMap.values()).sort((a, b) => {
    if (b.lastDate !== a.lastDate) return b.lastDate.localeCompare(a.lastDate);
    return b.totalMinutes - a.totalMinutes;
  });

  return {
    period,
    periodLabel: period === 'month' ? 'This Month' : 'This Week',
    currentStreak: computeCurrentStreak(workouts, now),
    daysTrained: uniqueDays.size,
    sessionsCount,
    totalMinutes: roundMinutes(totalMinutes),
    trainedItems,
  };
}

export function loadPeriodActivitySummary(
  period: ActivityPeriod,
  options: ActivityOptions = {},
): PeriodActivitySummary {
  const workouts = loadWorkouts(options.storage);
  return getPeriodActivitySummary(workouts, period, options.now);
}

export function getLast7DaysActivity(
  options: ActivityOptions = {},
): DailyActivityPoint[] {
  const now = options.now ?? new Date();
  const todayKey = toLocalDateKey(now);
  const workouts = loadWorkouts(options.storage);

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
    });
  }

  return points;
}
