// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  USAGE_CHECKPOINT_STORAGE_KEY,
  UsageTimer,
  UsageVisitPayload,
  createEmptyHoursArray,
  createEmptyScreensMap,
  loadUsageCheckpoint,
  mergeVisitIntoUsageDay,
  saveUsageCheckpoint,
} from '../usageTimer';
import { createMemoryStoreBackend } from '../firestoreStore';
import type { StorageLike } from '../activity';

function createMockStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => (map.has(k) ? map.get(k)! : null),
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

function setVisibility(state: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    value: state,
  });
  document.dispatchEvent(new Event('visibilitychange'));
}

describe('UsageTimer (adult app time tracker)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible',
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('records 10 active minutes in the correct local hour when visible 10 min then hidden', () => {
    const storage = createMockStorage();
    const flushed: UsageVisitPayload[] = [];
    // 09:10:00 local time
    vi.setSystemTime(new Date(2026, 11, 19, 9, 10, 0, 0));

    const timer = new UsageTimer({
      uid: 'adult-1',
      ageGroup: 'adult',
      usageTrackingEnabled: true,
      initialScreen: 'home',
      storage,
      onFlushVisit: (payload) => {
        flushed.push(payload);
      },
    });
    timer.start();

    // User stays active for 10 minutes with periodic interaction every 3 minutes
    vi.advanceTimersByTime(3 * 60 * 1000);
    window.dispatchEvent(new Event('click'));
    vi.advanceTimersByTime(3 * 60 * 1000);
    window.dispatchEvent(new Event('click'));
    vi.advanceTimersByTime(3 * 60 * 1000);
    window.dispatchEvent(new Event('click'));
    vi.advanceTimersByTime(1 * 60 * 1000);

    // No cloud write while active (checkpoint only in localStorage)
    expect(flushed).toHaveLength(0);
    expect(loadUsageCheckpoint(storage)).not.toBeNull();

    setVisibility('hidden');

    expect(flushed).toHaveLength(1);
    expect(flushed[0].activeMinutes).toBe(10);
    expect(flushed[0].minutesByHour[9]).toBe(10);
    expect(flushed[0].minutesByHour[10]).toBe(0);
    expect(flushed[0].minutesByScreen.home).toBe(10);
    expect(loadUsageCheckpoint(storage)).toBeNull();

    timer.stop(false);
  });

  it('splits a visit that crosses 10:00 between hour 9 and hour 10 bars', () => {
    const storage = createMockStorage();
    const flushed: UsageVisitPayload[] = [];
    // 09:55:00 local time
    vi.setSystemTime(new Date(2026, 11, 19, 9, 55, 0, 0));

    const timer = new UsageTimer({
      uid: 'adult-2',
      ageGroup: 'adult',
      usageTrackingEnabled: true,
      initialScreen: 'train',
      storage,
      onFlushVisit: (payload) => {
        flushed.push(payload);
      },
    });
    timer.start();

    // Advance 4 min (09:59), interact, advance 4 min (10:03), interact, advance 2 min (10:05)
    vi.advanceTimersByTime(4 * 60 * 1000);
    window.dispatchEvent(new Event('click'));
    vi.advanceTimersByTime(4 * 60 * 1000);
    window.dispatchEvent(new Event('click'));
    vi.advanceTimersByTime(2 * 60 * 1000);

    setVisibility('hidden');

    expect(flushed).toHaveLength(1);
    expect(flushed[0].activeMinutes).toBe(10);
    expect(flushed[0].minutesByHour[9]).toBe(5);
    expect(flushed[0].minutesByHour[10]).toBe(5);
    expect(flushed[0].minutesByScreen.train).toBe(10);

    timer.stop(false);
  });

  it('stops counting after 5 minutes idle with no touch, click, or key press', () => {
    const storage = createMockStorage();
    const flushed: UsageVisitPayload[] = [];
    vi.setSystemTime(new Date(2026, 11, 19, 14, 0, 0, 0));

    const timer = new UsageTimer({
      uid: 'adult-3',
      ageGroup: 'adult',
      usageTrackingEnabled: true,
      storage,
      onFlushVisit: (payload) => {
        flushed.push(payload);
      },
    });
    timer.start();

    // 12 minutes pass with ZERO user interactions
    vi.advanceTimersByTime(12 * 60 * 1000);
    setVisibility('hidden');

    expect(flushed).toHaveLength(1);
    expect(flushed[0].activeMinutes).toBe(5);
    expect(flushed[0].visit.activeSec).toBe(300);
    expect(flushed[0].minutesByHour[14]).toBe(5);

    timer.stop(false);
  });

  it('closes an unfinished checkpoint on the next open using lastActiveAt as exit time', () => {
    const storage = createMockStorage();
    const flushed: UsageVisitPayload[] = [];
    const hours = createEmptyHoursArray();
    hours[11] = 4;
    const screens = createEmptyScreensMap();
    screens.live = 4;

    saveUsageCheckpoint(
      {
        visitId: 'v-crash-123',
        uid: 'adult-4',
        dateKey: '2026-12-19',
        startedAt: '2026-12-19T05:30:00.000Z',
        lastActiveAt: '2026-12-19T05:34:00.000Z',
        activeSec: 240,
        minutesByHour: hours,
        screens,
      },
      storage,
    );

    vi.setSystemTime(new Date(2026, 11, 19, 16, 0, 0, 0));

    const timer = new UsageTimer({
      uid: 'adult-4',
      ageGroup: 'adult',
      usageTrackingEnabled: true,
      storage,
      onFlushVisit: (payload) => {
        flushed.push(payload);
      },
    });
    timer.start();

    expect(flushed).toHaveLength(1);
    expect(flushed[0].visit.id).toBe('v-crash-123');
    expect(flushed[0].visit.exitedAt).toBe('2026-12-19T05:34:00.000Z');
    expect(flushed[0].activeMinutes).toBe(4);
    expect(flushed[0].minutesByHour[11]).toBe(4);
    expect(storage.getItem(USAGE_CHECKPOINT_STORAGE_KEY)).toBeNull();

    timer.stop(false);
  });

  it('counts a visit only once even if written twice (idempotent by visit id)', async () => {
    const backend = createMemoryStoreBackend(false);
    const hours = createEmptyHoursArray();
    hours[8] = 6;
    const screens = createEmptyScreensMap();
    screens.home = 6;

    const payload: UsageVisitPayload = {
      uid: 'adult-5',
      date: '2026-12-19',
      visit: {
        id: 'visit-dup-1',
        enteredAt: '2026-12-19T02:30:00.000Z',
        exitedAt: '2026-12-19T02:36:00.000Z',
        activeSec: 360,
      },
      activeMinutes: 6,
      minutesByHour: hours,
      minutesByScreen: screens,
    };

    const first = await backend.recordUsageVisit(payload);
    const second = await backend.recordUsageVisit(payload);

    expect(first?.opens).toBe(1);
    expect(first?.activeMinutes).toBe(6);
    expect(second?.opens).toBe(1);
    expect(second?.activeMinutes).toBe(6);

    const stored = await backend.getUsageDay('adult-5', '2026-12-19');
    expect(stored?.opens).toBe(1);
    expect(stored?.activeMinutes).toBe(6);
    expect(stored?.visits).toHaveLength(1);

    // Pure merge helper also flags duplicate
    const mergedAgain = mergeVisitIntoUsageDay(stored, payload);
    expect(mergedAgain.duplicate).toBe(true);
    expect(mergedAgain.doc.activeMinutes).toBe(6);
  });

  it('does not start or write for under-18 players, unknown age, or when switch is off', () => {
    const storage = createMockStorage();
    const flushed: UsageVisitPayload[] = [];
    vi.setSystemTime(new Date(2026, 11, 19, 10, 0, 0, 0));

    const under18Timer = new UsageTimer({
      uid: 'teen-1',
      ageGroup: 'under18',
      usageTrackingEnabled: true,
      storage,
      onFlushVisit: (p) => { flushed.push(p); },
    });
    const unknownAgeTimer = new UsageTimer({
      uid: 'unknown-1',
      ageGroup: null,
      usageTrackingEnabled: true,
      storage,
      onFlushVisit: (p) => { flushed.push(p); },
    });
    const optedOutAdultTimer = new UsageTimer({
      uid: 'adult-off',
      ageGroup: 'adult',
      usageTrackingEnabled: false,
      storage,
      onFlushVisit: (p) => { flushed.push(p); },
    });

    expect(under18Timer.isEnabled()).toBe(false);
    expect(unknownAgeTimer.isEnabled()).toBe(false);
    expect(optedOutAdultTimer.isEnabled()).toBe(false);

    under18Timer.start();
    unknownAgeTimer.start();
    optedOutAdultTimer.start();

    vi.advanceTimersByTime(3 * 60 * 1000);
    setVisibility('hidden');

    expect(flushed).toHaveLength(0);
    expect(loadUsageCheckpoint(storage)).toBeNull();
  });
});
