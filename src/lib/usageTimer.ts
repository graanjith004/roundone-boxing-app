import { StorageLike, toLocalDateKey } from './activity';

export type UsageScreenKey =
  | 'home'
  | 'train'
  | 'clubs'
  | 'progress'
  | 'coaches'
  | 'profile'
  | 'workout'
  | 'live';

export const USAGE_SCREEN_KEYS: readonly UsageScreenKey[] = [
  'home',
  'train',
  'clubs',
  'progress',
  'coaches',
  'profile',
  'workout',
  'live',
] as const;

export interface UsageVisitEntry {
  id: string;
  enteredAt: string;
  exitedAt: string;
  activeSec: number;
}

export interface UsageDayDoc {
  uid: string;
  date: string;
  opens: number;
  activeMinutes: number;
  minutesByHour: number[];
  firstOpenAt: string;
  lastExitAt: string;
  visits: UsageVisitEntry[];
  minutesByScreen: Record<UsageScreenKey, number>;
}

export interface UsageVisitPayload {
  uid: string;
  date: string;
  visit: UsageVisitEntry;
  activeMinutes: number;
  minutesByHour: number[];
  minutesByScreen: Record<UsageScreenKey, number>;
}

export interface UsageCheckpoint {
  visitId: string;
  uid: string;
  dateKey: string;
  startedAt: string;
  lastActiveAt: string;
  activeSec: number;
  minutesByHour: number[];
  screens: Record<UsageScreenKey, number>;
}

export interface UsageEligibleUser {
  uid: string;
  ageGroup?: 'adult' | 'under18' | '18+' | null;
  usageTrackingEnabled?: boolean;
}

export interface UsageTimerOptions {
  uid: string;
  ageGroup?: 'adult' | 'under18' | '18+' | null;
  usageTrackingEnabled?: boolean;
  initialScreen?: UsageScreenKey;
  storage?: StorageLike;
  onFlushVisit: (payload: UsageVisitPayload) => Promise<void> | void;
  now?: () => number;
  idleTimeoutMs?: number;
  checkpointIntervalMs?: number;
}

export const USAGE_CHECKPOINT_STORAGE_KEY = 'roundone_usage_checkpoint_v1';
export const DEFAULT_IDLE_TIMEOUT_MS = 5 * 60 * 1000; // 5 minutes
export const DEFAULT_CHECKPOINT_INTERVAL_MS = 60 * 1000; // 60 seconds
export const MAX_VISITS_PER_DAY = 50;

export function createEmptyHoursArray(): number[] {
  return Array.from({ length: 24 }, () => 0);
}

export function createEmptyScreensMap(): Record<UsageScreenKey, number> {
  return {
    home: 0,
    train: 0,
    clubs: 0,
    progress: 0,
    coaches: 0,
    profile: 0,
    workout: 0,
    live: 0,
  };
}

export function roundUsageMinutes(value: number): number {
  return Math.round(value * 100) / 100;
}

export function isAdultUsageTrackingAllowed(
  user: Pick<UsageEligibleUser, 'ageGroup' | 'usageTrackingEnabled'> | null | undefined,
): boolean {
  if (!user) return false;
  const isAdult = user.ageGroup === 'adult' || user.ageGroup === '18+';
  if (!isAdult) return false;
  return user.usageTrackingEnabled !== false;
}

function getStorage(storage?: StorageLike): StorageLike | null {
  if (storage) return storage;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // ignore storage access errors
  }
  return null;
}

export function loadUsageCheckpoint(storage?: StorageLike): UsageCheckpoint | null {
  const store = getStorage(storage);
  if (!store) return null;
  try {
    const raw = store.getItem(USAGE_CHECKPOINT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<UsageCheckpoint>;
    if (
      !parsed ||
      typeof parsed.visitId !== 'string' ||
      typeof parsed.uid !== 'string' ||
      typeof parsed.startedAt !== 'string' ||
      typeof parsed.lastActiveAt !== 'string' ||
      typeof parsed.activeSec !== 'number' ||
      !Array.isArray(parsed.minutesByHour) ||
      parsed.minutesByHour.length !== 24
    ) {
      return null;
    }
    const screens = createEmptyScreensMap();
    if (parsed.screens && typeof parsed.screens === 'object') {
      for (const k of USAGE_SCREEN_KEYS) {
        const val = (parsed.screens as Record<string, unknown>)[k];
        if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
          screens[k] = roundUsageMinutes(val);
        }
      }
    }
    const minutesByHour = parsed.minutesByHour.map((v) =>
      typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.min(60, roundUsageMinutes(v)) : 0,
    );
    const dateKey =
      typeof parsed.dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.dateKey)
        ? parsed.dateKey
        : toLocalDateKey(new Date(parsed.startedAt));
    return {
      visitId: parsed.visitId,
      uid: parsed.uid,
      dateKey,
      startedAt: parsed.startedAt,
      lastActiveAt: parsed.lastActiveAt,
      activeSec: Math.max(0, Math.round(parsed.activeSec)),
      minutesByHour,
      screens,
    };
  } catch {
    return null;
  }
}

export function saveUsageCheckpoint(checkpoint: UsageCheckpoint, storage?: StorageLike): void {
  const store = getStorage(storage);
  if (!store) return;
  try {
    store.setItem(USAGE_CHECKPOINT_STORAGE_KEY, JSON.stringify(checkpoint));
  } catch {
    // ignore quota/security errors
  }
}

export function clearUsageCheckpoint(storage?: StorageLike): void {
  const store = getStorage(storage);
  if (!store) return;
  try {
    if (typeof store.removeItem === 'function') {
      store.removeItem(USAGE_CHECKPOINT_STORAGE_KEY);
    } else {
      store.setItem(USAGE_CHECKPOINT_STORAGE_KEY, '');
    }
  } catch {
    // ignore storage errors
  }
}

/**
 * Splits an active time interval [startMs, endMs] across local hour boundaries
 * and local calendar dates.
 */
export function distributeIntervalAcrossHours(
  startMs: number,
  endMs: number,
): Map<string, { secondsByHour: number[]; totalSec: number; startMs: number; endMs: number }> {
  const byDate = new Map<
    string,
    { secondsByHour: number[]; totalSec: number; startMs: number; endMs: number }
  >();
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return byDate;
  }

  let cursor = startMs;
  while (cursor < endMs) {
    const dt = new Date(cursor);
    const dateKey = toLocalDateKey(dt);
    const hour = dt.getHours();
    const nextHourStart = new Date(
      dt.getFullYear(),
      dt.getMonth(),
      dt.getDate(),
      hour + 1,
      0,
      0,
      0,
    ).getTime();
    const chunkEnd = Math.min(endMs, nextHourStart);
    const deltaSec = Math.max(0, (chunkEnd - cursor) / 1000);

    let bucket = byDate.get(dateKey);
    if (!bucket) {
      bucket = {
        secondsByHour: createEmptyHoursArray(),
        totalSec: 0,
        startMs: cursor,
        endMs: chunkEnd,
      };
      byDate.set(dateKey, bucket);
    }
    bucket.secondsByHour[hour] += deltaSec;
    bucket.totalSec += deltaSec;
    bucket.endMs = Math.max(bucket.endMs, chunkEnd);

    if (chunkEnd <= cursor) break;
    cursor = chunkEnd;
  }

  return byDate;
}

/**
 * Merges a single UsageVisitPayload into an existing UsageDayDoc (or creates a new one).
 * Idempotent by visit.id: writing the same visit twice does not double-count.
 */
export function mergeVisitIntoUsageDay(
  existing: UsageDayDoc | null,
  payload: UsageVisitPayload,
): { doc: UsageDayDoc; duplicate: boolean } {
  const existingVisits = Array.isArray(existing?.visits) ? [...existing.visits] : [];
  if (existingVisits.some((v) => v.id === payload.visit.id)) {
    return {
      doc: existing!,
      duplicate: true,
    };
  }

  const nextHours = createEmptyHoursArray();
  for (let h = 0; h < 24; h += 1) {
    const prevVal = existing?.minutesByHour?.[h] ?? 0;
    const addVal = payload.minutesByHour[h] ?? 0;
    nextHours[h] = Math.min(60, Math.max(0, roundUsageMinutes(prevVal + addVal)));
  }

  const nextScreens = createEmptyScreensMap();
  for (const key of USAGE_SCREEN_KEYS) {
    const prevVal = existing?.minutesByScreen?.[key] ?? 0;
    const addVal = payload.minutesByScreen[key] ?? 0;
    nextScreens[key] = Math.max(0, roundUsageMinutes(prevVal + addVal));
  }

  const combinedVisits = [...existingVisits, payload.visit];
  const trimmedVisits =
    combinedVisits.length > MAX_VISITS_PER_DAY
      ? combinedVisits.slice(combinedVisits.length - MAX_VISITS_PER_DAY)
      : combinedVisits;

  const firstOpenAt =
    existing?.firstOpenAt && existing.firstOpenAt < payload.visit.enteredAt
      ? existing.firstOpenAt
      : payload.visit.enteredAt;
  const lastExitAt =
    existing?.lastExitAt && existing.lastExitAt > payload.visit.exitedAt
      ? existing.lastExitAt
      : payload.visit.exitedAt;

  const totalActiveMinutes = Math.min(
    1440,
    Math.max(0, roundUsageMinutes((existing?.activeMinutes ?? 0) + payload.activeMinutes)),
  );

  return {
    duplicate: false,
    doc: {
      uid: payload.uid,
      date: payload.date,
      opens: (existing?.opens ?? 0) + 1,
      activeMinutes: totalActiveMinutes,
      minutesByHour: nextHours,
      firstOpenAt,
      lastExitAt,
      visits: trimmedVisits,
      minutesByScreen: nextScreens,
    },
  };
}

interface ActiveDayAccumulator {
  visitId: string;
  dateKey: string;
  startedAtMs: number;
  lastActiveAtMs: number;
  activeSec: number;
  secondsByHour: number[];
  secondsByScreen: Record<UsageScreenKey, number>;
}

export class UsageTimer {
  private readonly uid: string;
  private readonly enabled: boolean;
  private readonly storage?: StorageLike;
  private readonly onFlushVisit: (payload: UsageVisitPayload) => Promise<void> | void;
  private readonly now: () => number;
  private readonly idleTimeoutMs: number;
  private readonly checkpointIntervalMs: number;

  private currentScreen: UsageScreenKey;
  private running = false;
  private activeDays = new Map<string, ActiveDayAccumulator>();
  private primaryVisitId: string | null = null;
  private lastTickMs = 0;
  private lastActivityMs = 0;
  private isIdle = false;
  private checkpointTimer: ReturnType<typeof setInterval> | null = null;
  private flushedVisitIds = new Set<string>();

  private boundOnVisibilityChange: (() => void) | null = null;
  private boundOnPageHide: (() => void) | null = null;
  private boundOnActivity: (() => void) | null = null;

  constructor(options: UsageTimerOptions) {
    this.uid = options.uid;
    this.enabled = isAdultUsageTrackingAllowed({
      ageGroup: options.ageGroup,
      usageTrackingEnabled: options.usageTrackingEnabled,
    });
    this.storage = options.storage;
    this.onFlushVisit = options.onFlushVisit;
    this.now = options.now ?? (() => Date.now());
    this.idleTimeoutMs = options.idleTimeoutMs ?? DEFAULT_IDLE_TIMEOUT_MS;
    this.checkpointIntervalMs = options.checkpointIntervalMs ?? DEFAULT_CHECKPOINT_INTERVAL_MS;
    this.currentScreen = options.initialScreen ?? 'home';
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public start(): void {
    if (!this.enabled || this.running) return;
    this.running = true;

    // Recover any unfinished checkpoint from a previous unclosed session
    this.recoverUnfinishedCheckpoint();

    if (typeof document !== 'undefined') {
      this.boundOnVisibilityChange = () => {
        if (document.visibilityState === 'hidden') {
          this.handleHide();
        } else if (document.visibilityState === 'visible') {
          this.handleShow();
        }
      };
      document.addEventListener('visibilitychange', this.boundOnVisibilityChange);
    }

    if (typeof window !== 'undefined') {
      this.boundOnPageHide = () => {
        this.handleHide();
      };
      this.boundOnActivity = () => {
        this.recordInteraction();
      };
      window.addEventListener('pagehide', this.boundOnPageHide);
      window.addEventListener('pointerdown', this.boundOnActivity, { passive: true });
      window.addEventListener('touchstart', this.boundOnActivity, { passive: true });
      window.addEventListener('click', this.boundOnActivity, { passive: true });
      window.addEventListener('keydown', this.boundOnActivity);
    }

    const initiallyVisible =
      typeof document === 'undefined' || document.visibilityState !== 'hidden';
    if (initiallyVisible) {
      this.handleShow();
    }
  }

  public stop(flushActive = true): void {
    if (!this.running) return;
    if (flushActive) {
      this.handleHide();
    } else {
      this.stopCheckpointInterval();
      this.activeDays.clear();
      this.primaryVisitId = null;
    }
    this.running = false;

    if (typeof document !== 'undefined' && this.boundOnVisibilityChange) {
      document.removeEventListener('visibilitychange', this.boundOnVisibilityChange);
      this.boundOnVisibilityChange = null;
    }
    if (typeof window !== 'undefined') {
      if (this.boundOnPageHide) {
        window.removeEventListener('pagehide', this.boundOnPageHide);
        this.boundOnPageHide = null;
      }
      if (this.boundOnActivity) {
        window.removeEventListener('pointerdown', this.boundOnActivity);
        window.removeEventListener('touchstart', this.boundOnActivity);
        window.removeEventListener('click', this.boundOnActivity);
        window.removeEventListener('keydown', this.boundOnActivity);
        this.boundOnActivity = null;
      }
    }
  }

  public setScreen(screen: UsageScreenKey): void {
    if (!this.enabled || !this.running) {
      this.currentScreen = screen;
      return;
    }
    if (this.primaryVisitId) {
      this.advanceTime(this.now());
    }
    this.currentScreen = screen;
  }

  public recordInteraction(): void {
    if (!this.enabled || !this.running) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    const nowMs = this.now();
    if (!this.primaryVisitId) {
      this.beginVisit(nowMs);
      return;
    }
    this.advanceTime(nowMs);
    this.lastActivityMs = nowMs;
    if (this.isIdle) {
      this.isIdle = false;
      this.lastTickMs = nowMs;
    }
  }

  private recoverUnfinishedCheckpoint(): void {
    const cp = loadUsageCheckpoint(this.storage);
    if (!cp || cp.uid !== this.uid) return;
    clearUsageCheckpoint(this.storage);
    if (cp.activeSec <= 0) return;

    const payload: UsageVisitPayload = {
      uid: cp.uid,
      date: cp.dateKey,
      visit: {
        id: cp.visitId,
        enteredAt: cp.startedAt,
        exitedAt: cp.lastActiveAt,
        activeSec: Math.round(cp.activeSec),
      },
      activeMinutes: roundUsageMinutes(cp.activeSec / 60),
      minutesByHour: cp.minutesByHour,
      minutesByScreen: cp.screens,
    };
    this.dispatchFlush(payload);
  }

  private handleShow(): void {
    if (!this.enabled || !this.running) return;
    if (this.primaryVisitId) return;
    this.beginVisit(this.now());
  }

  private beginVisit(nowMs: number): void {
    const visitId = `v-${nowMs}-${Math.random().toString(36).slice(2, 8)}`;
    const dateKey = toLocalDateKey(new Date(nowMs));
    this.primaryVisitId = visitId;
    this.lastTickMs = nowMs;
    this.lastActivityMs = nowMs;
    this.isIdle = false;
    this.activeDays.clear();
    this.activeDays.set(dateKey, {
      visitId,
      dateKey,
      startedAtMs: nowMs,
      lastActiveAtMs: nowMs,
      activeSec: 0,
      secondsByHour: createEmptyHoursArray(),
      secondsByScreen: createEmptyScreensMap(),
    });
    this.startCheckpointInterval();
  }

  private handleHide(): void {
    if (!this.primaryVisitId) return;
    const nowMs = this.now();
    this.advanceTime(nowMs);
    this.stopCheckpointInterval();
    clearUsageCheckpoint(this.storage);

    const daysToFlush = Array.from(this.activeDays.values());
    this.activeDays.clear();
    this.primaryVisitId = null;
    this.isIdle = false;

    for (const acc of daysToFlush) {
      const roundedSec = Math.round(acc.activeSec);
      if (roundedSec <= 0) continue;
      const minutesByHour = acc.secondsByHour.map((s) => Math.min(60, roundUsageMinutes(s / 60)));
      const minutesByScreen = createEmptyScreensMap();
      for (const k of USAGE_SCREEN_KEYS) {
        minutesByScreen[k] = roundUsageMinutes(acc.secondsByScreen[k] / 60);
      }
      const payload: UsageVisitPayload = {
        uid: this.uid,
        date: acc.dateKey,
        visit: {
          id: acc.visitId,
          enteredAt: new Date(acc.startedAtMs).toISOString(),
          exitedAt: new Date(acc.lastActiveAtMs).toISOString(),
          activeSec: roundedSec,
        },
        activeMinutes: Math.min(1440, roundUsageMinutes(roundedSec / 60)),
        minutesByHour,
        minutesByScreen,
      };
      this.dispatchFlush(payload);
    }
  }

  private advanceTime(nowMs: number): void {
    if (!this.primaryVisitId || this.isIdle) return;
    const idleDeadlineMs = this.lastActivityMs + this.idleTimeoutMs;
    const effectiveEndMs = Math.min(nowMs, idleDeadlineMs);

    if (effectiveEndMs > this.lastTickMs) {
      const chunks = distributeIntervalAcrossHours(this.lastTickMs, effectiveEndMs);
      for (const [dateKey, chunk] of chunks.entries()) {
        let acc = this.activeDays.get(dateKey);
        if (!acc) {
          acc = {
            visitId: `${this.primaryVisitId}-${dateKey}`,
            dateKey,
            startedAtMs: chunk.startMs,
            lastActiveAtMs: chunk.endMs,
            activeSec: 0,
            secondsByHour: createEmptyHoursArray(),
            secondsByScreen: createEmptyScreensMap(),
          };
          this.activeDays.set(dateKey, acc);
        }
        acc.activeSec += chunk.totalSec;
        acc.lastActiveAtMs = Math.max(acc.lastActiveAtMs, chunk.endMs);
        acc.secondsByScreen[this.currentScreen] += chunk.totalSec;
        for (let h = 0; h < 24; h += 1) {
          acc.secondsByHour[h] += chunk.secondsByHour[h];
        }
      }
      this.lastTickMs = effectiveEndMs;
    }

    if (nowMs >= idleDeadlineMs) {
      this.isIdle = true;
    }
  }

  private writeCheckpoint(): void {
    if (!this.primaryVisitId) return;
    const nowMs = this.now();
    this.advanceTime(nowMs);

    // Save the latest active day bucket as checkpoint (no cloud write)
    const entries = Array.from(this.activeDays.values());
    const latest = entries[entries.length - 1];
    if (!latest || latest.activeSec <= 0) return;

    const minutesByHour = latest.secondsByHour.map((s) => Math.min(60, roundUsageMinutes(s / 60)));
    const screens = createEmptyScreensMap();
    for (const k of USAGE_SCREEN_KEYS) {
      screens[k] = roundUsageMinutes(latest.secondsByScreen[k] / 60);
    }

    saveUsageCheckpoint(
      {
        visitId: latest.visitId,
        uid: this.uid,
        dateKey: latest.dateKey,
        startedAt: new Date(latest.startedAtMs).toISOString(),
        lastActiveAt: new Date(latest.lastActiveAtMs).toISOString(),
        activeSec: Math.round(latest.activeSec),
        minutesByHour,
        screens,
      },
      this.storage,
    );
  }

  private startCheckpointInterval(): void {
    this.stopCheckpointInterval();
    this.checkpointTimer = setInterval(() => {
      this.writeCheckpoint();
    }, this.checkpointIntervalMs);
  }

  private stopCheckpointInterval(): void {
    if (this.checkpointTimer !== null) {
      clearInterval(this.checkpointTimer);
      this.checkpointTimer = null;
    }
  }

  private dispatchFlush(payload: UsageVisitPayload): void {
    if (this.flushedVisitIds.has(payload.visit.id)) return;
    this.flushedVisitIds.add(payload.visit.id);
    try {
      const res = this.onFlushVisit(payload);
      if (res && typeof (res as Promise<void>).catch === 'function') {
        void (res as Promise<void>).catch(() => undefined);
      }
    } catch {
      // ignore sync flush errors
    }
  }
}
