import type { RoundReview } from '../types';
import { AI_FEATURE_NAMES, formatWorkoutDisplayTitle } from './i18n';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

export type WorkoutCategory = 'guided' | 'live_box' | 'club_video';

export type ActivityPeriod = 'week' | 'month';

export interface SkippedSegmentSummary {
  segmentId: string;
  reason: string;
  timestamp?: string;
}

export interface WorkoutRecord {
  id: string;
  /** Local calendar date in YYYY-MM-DD format */
  date: string;
  /** ISO timestamp when the player pressed Start */
  startedAt: string;
  /** ISO timestamp when the workout finished */
  finishedAt: string;
  /** Number of segments/rounds completed */
  segmentsDone: number;
  /** Duration in minutes */
  minutes: number;
  /** Average live camera form score (0-100), only set if the camera was used */
  avgFormScore?: number;
  /** Honest scoring version ('v2' for d20+); older records without it are labeled 'older scoring'. */
  scoringVersion?: 'v2';
  /** Human-readable name of what was trained (e.g. "Day 1: Boxing Foundations") */
  title?: string;
  /** Type of training activity */
  category?: WorkoutCategory;
  /** Optional program ID for structured program sessions */
  programId?: string;
  /** Optional session number within the program */
  sessionNumber?: number;
  /** Optional club ID when training a club video/drill */
  clubId?: string;
  /** Optional list of segments skipped during the workout */
  skippedSegments?: SkippedSegmentSummary[];
}

export interface SaveWorkoutInput {
  id?: string;
  date?: string | Date;
  startedAt?: string;
  finishedAt?: string;
  segmentsDone: number;
  minutes: number;
  avgFormScore?: number | null;
  scoringVersion?: 'v2';
  title?: string;
  category?: WorkoutCategory;
  programId?: string;
  sessionNumber?: number;
  clubId?: string;
  skippedSegments?: SkippedSegmentSummary[];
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

function sanitizeSkippedSegments(raw: unknown): SkippedSegmentSummary[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const out: SkippedSegmentSummary[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const o = item as Record<string, unknown>;
    if (typeof o.segmentId !== 'string' || !o.segmentId.trim()) continue;
    const reason = typeof o.reason === 'string' && o.reason.trim() ? o.reason.trim().slice(0, 60) : 'skipped';
    const entry: SkippedSegmentSummary = {
      segmentId: o.segmentId.trim().slice(0, 60),
      reason,
    };
    if (typeof o.timestamp === 'string' && o.timestamp.length > 0) {
      entry.timestamp = o.timestamp;
    }
    out.push(entry);
  }
  return out.length > 0 ? out : undefined;
}

function deriveStartedAt(startedAt: unknown, finishedAt: string, minutes: number): string {
  if (typeof startedAt === 'string' && startedAt.length > 0 && !Number.isNaN(Date.parse(startedAt))) {
    return startedAt;
  }
  const endMs = Date.parse(finishedAt);
  if (Number.isFinite(endMs)) {
    return new Date(Math.max(0, endMs - Math.max(0, minutes) * 60_000)).toISOString();
  }
  return finishedAt;
}

export function sanitizeWorkout(item: unknown): WorkoutRecord | null {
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
  const startedAt = deriveStartedAt(obj.startedAt, finishedAt, minutes);

  const record: WorkoutRecord = {
    id: obj.id,
    date: obj.date,
    startedAt,
    finishedAt,
    segmentsDone,
    minutes,
  };

  if (typeof obj.avgFormScore === 'number' && Number.isFinite(obj.avgFormScore)) {
    record.avgFormScore = Math.max(0, Math.min(100, Math.round(obj.avgFormScore)));
  }

  if (obj.scoringVersion === 'v2') {
    record.scoringVersion = 'v2';
  }

  if (typeof obj.title === 'string' && obj.title.trim().length > 0) {
    record.title = obj.title.trim().slice(0, 80);
  }

  if (obj.category === 'guided' || obj.category === 'live_box' || obj.category === 'club_video') {
    record.category = obj.category;
  }

  if (typeof obj.programId === 'string' && obj.programId.trim().length > 0) {
    record.programId = obj.programId.trim().slice(0, 60);
  }

  if (typeof obj.sessionNumber === 'number' && Number.isFinite(obj.sessionNumber) && obj.sessionNumber > 0) {
    record.sessionNumber = Math.round(obj.sessionNumber);
  }

  if (typeof obj.clubId === 'string' && obj.clubId.trim().length > 0) {
    record.clubId = obj.clubId.trim().slice(0, 40);
  }

  const skipped = sanitizeSkippedSegments(obj.skippedSegments);
  if (skipped) {
    record.skippedSegments = skipped;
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

export function saveWorkoutsList(
  workouts: ReadonlyArray<WorkoutRecord>,
  storage?: StorageLike,
): WorkoutRecord[] {
  const deduped = mergeWorkoutsById([], workouts);
  writeRaw(WORKOUTS_STORAGE_KEY, JSON.stringify(deduped), storage);
  return deduped;
}

export function mergeWorkoutsById(
  local: ReadonlyArray<WorkoutRecord>,
  cloud: ReadonlyArray<WorkoutRecord>,
): WorkoutRecord[] {
  const byId = new Map<string, WorkoutRecord>();
  for (const w of local) {
    const clean = sanitizeWorkout(w);
    if (clean) byId.set(clean.id, clean);
  }
  for (const w of cloud) {
    const clean = sanitizeWorkout(w);
    if (clean) byId.set(clean.id, clean);
  }
  return Array.from(byId.values()).sort((a, b) => a.finishedAt.localeCompare(b.finishedAt));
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
  const finishedAt = input.finishedAt ?? now.toISOString();
  const startedAt = deriveStartedAt(input.startedAt, finishedAt, minutes);

  const record: WorkoutRecord = {
    id: input.id && input.id.trim().length > 0
      ? input.id.trim()
      : `w-${now.getTime()}-${Math.random().toString(36).slice(2, 8)}`,
    date: dateKey,
    startedAt,
    finishedAt,
    segmentsDone,
    minutes,
  };

  if (typeof input.avgFormScore === 'number' && Number.isFinite(input.avgFormScore)) {
    record.avgFormScore = Math.max(0, Math.min(100, Math.round(input.avgFormScore)));
  }

  if (input.scoringVersion === 'v2') {
    record.scoringVersion = 'v2';
  }

  if (typeof input.title === 'string' && input.title.trim().length > 0) {
    record.title = input.title.trim().slice(0, 80);
  }

  if (input.category === 'guided' || input.category === 'live_box' || input.category === 'club_video') {
    record.category = input.category;
  }

  if (typeof input.programId === 'string' && input.programId.trim().length > 0) {
    record.programId = input.programId.trim().slice(0, 60);
  }

  if (typeof input.sessionNumber === 'number' && Number.isFinite(input.sessionNumber) && input.sessionNumber > 0) {
    record.sessionNumber = Math.round(input.sessionNumber);
  }

  if (typeof input.clubId === 'string' && input.clubId.trim().length > 0) {
    record.clubId = input.clubId.trim().slice(0, 40);
  }

  const skipped = sanitizeSkippedSegments(input.skippedSegments);
  if (skipped) {
    record.skippedSegments = skipped;
  }

  const existing = loadWorkouts(options.storage);
  const updated = mergeWorkoutsById(existing, [record]);
  writeRaw(WORKOUTS_STORAGE_KEY, JSON.stringify(updated), options.storage);
  return record;
}

export function recordFinishedRound(
  review: RoundReview,
  options: ActivityOptions & {
    segmentsDone?: number;
    title?: string;
    category?: WorkoutCategory;
    startedAt?: string;
    programId?: string;
    sessionNumber?: number;
    clubId?: string;
    skippedSegments?: SkippedSegmentSummary[];
  } = {},
): WorkoutRecord {
  const now = options.now ?? new Date();
  const minutes = Math.max(1, Math.round(Math.max(1, review.duration_sec) / 60));
  const avgFormScore =
    review.camera && review.camera.frames_scored > 0 && typeof review.camera.avg_form_score === 'number'
      ? review.camera.avg_form_score
      : undefined;
  const scoringVersion = review.camera?.scoring_version === 'v2' ? 'v2' : undefined;
  const startedAt =
    options.startedAt ??
    new Date(Math.max(0, now.getTime() - Math.max(1, review.duration_sec) * 1000)).toISOString();

  return saveWorkout(
    {
      startedAt,
      finishedAt: now.toISOString(),
      segmentsDone: options.segmentsDone ?? 1,
      minutes,
      avgFormScore,
      scoringVersion,
      title: options.title ?? (review.camera ? AI_FEATURE_NAMES.en.historyTitle : 'Boxing Round'),
      category: options.category ?? 'live_box',
      programId: options.programId,
      sessionNumber: options.sessionNumber,
      clubId: options.clubId,
      skippedSegments: options.skippedSegments,
    },
    options,
  );
}

/** True when a stored workout has a numeric score from before d20 honest scoring. */
export function isLegacyScoreRecord(w: Pick<WorkoutRecord, 'avgFormScore' | 'scoringVersion'>): boolean {
  return typeof w.avgFormScore === 'number' && w.scoringVersion !== 'v2';
}

/**
 * Averages ONLY current-version (`scoringVersion === 'v2'`) numeric scores so
 * legacy scores are never mixed into new averages.
 */
export function computeCurrentScoringAverage(
  workouts: ReadonlyArray<Pick<WorkoutRecord, 'avgFormScore' | 'scoringVersion'>>,
): number | null {
  const valid = workouts
    .filter((w) => w.scoringVersion === 'v2' && typeof w.avgFormScore === 'number')
    .map((w) => w.avgFormScore as number);
  if (valid.length === 0) return null;
  return Math.round(valid.reduce((a, b) => a + b, 0) / valid.length);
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
    const title = formatWorkoutDisplayTitle(w.title, category);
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
  options: ActivityOptions & { workouts?: ReadonlyArray<WorkoutRecord> } = {},
): DailyActivityPoint[] {
  const now = options.now ?? new Date();
  const todayKey = toLocalDateKey(now);
  const workouts = options.workouts ?? loadWorkouts(options.storage);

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
