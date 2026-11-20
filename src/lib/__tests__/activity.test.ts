import { describe, it, expect, beforeEach } from 'vitest';
import {
  DEFAULT_WATER_GOAL,
  MAX_WATER_GOAL,
  MIN_WATER_GOAL,
  StorageLike,
  WORKOUTS_STORAGE_KEY,
  WATER_STORAGE_KEY,
  adjustWaterGlasses,
  clearFallbackMemoryStorage,
  computeCurrentStreak,
  getActivitySummary,
  getLast7DaysActivity,
  loadActivitySummary,
  loadWaterState,
  loadWorkouts,
  msUntilNextMidnight,
  recordFinishedRound,
  resetWaterIfMidnightPassed,
  saveWorkout,
  setWaterGoal,
  toLocalDateKey,
} from '../activity';
import type { RoundReview } from '../../types';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem(key: string) {
      return map.has(key) ? (map.get(key) ?? null) : null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
    removeItem(key: string) {
      map.delete(key);
    },
  };
}

function createBrokenStorage(): StorageLike {
  return {
    getItem() {
      throw new Error('Storage blocked');
    },
    setItem() {
      throw new Error('QuotaExceededError');
    },
  };
}

function makeReview(withCamera: boolean, durationSec = 180): RoundReview {
  return {
    total_score: 82,
    level: 'Intermediate',
    parts: { guard: 16, stance: 17, technique: 16, footwork: 16, work_rate: 17 },
    punch_count: 48,
    duration_sec: durationSec,
    top_fixes: [],
    encouragement: 'Solid work.',
    ...(withCamera
      ? {
          camera: {
            avg_form_score: 84,
            avg_guard: 82,
            avg_jab: 86,
            avg_cross: 84,
            jab_count: 24,
            cross_count: 16,
            hook_count: 6,
            uppercut_count: 2,
            frames_scored: 320,
            calibrated: true,
            stance: 'orthodox',
            reference: 'reference-standards',
          },
        }
      : {}),
  };
}

beforeEach(() => {
  clearFallbackMemoryStorage();
});

describe('activity.ts: workout persistence and safe fallbacks', () => {
  it('saves workout with date, segmentsDone, minutes, and avgFormScore when camera was used', () => {
    const storage = createMemoryStorage();
    const now = new Date(2026, 10, 20, 18, 30, 0); // 2026-11-20 local

    const savedCamera = recordFinishedRound(makeReview(true, 180), { storage, now, segmentsDone: 3 });
    expect(savedCamera.date).toBe('2026-11-20');
    expect(savedCamera.segmentsDone).toBe(3);
    expect(savedCamera.minutes).toBe(3);
    expect(savedCamera.avgFormScore).toBe(84);

    const savedDemo = recordFinishedRound(makeReview(false, 60), { storage, now });
    expect(savedDemo.date).toBe('2026-11-20');
    expect(savedDemo.segmentsDone).toBe(1);
    expect(savedDemo.minutes).toBe(1);
    expect(savedDemo.avgFormScore).toBeUndefined();

    const loaded = loadWorkouts(storage);
    expect(loaded).toHaveLength(2);
    expect(loaded[0].avgFormScore).toBe(84);
    expect(loaded[1].avgFormScore).toBeUndefined();
  });

  it('falls back safely when browser storage throws or contains corrupted JSON', () => {
    const broken = createBrokenStorage();
    const now = new Date(2026, 10, 20, 10, 0, 0);

    expect(() => saveWorkout({ segmentsDone: 2, minutes: 6, avgFormScore: 79 }, { storage: broken, now })).not.toThrow();
    const loadedFromFallback = loadWorkouts(broken);
    expect(loadedFromFallback).toHaveLength(1);
    expect(loadedFromFallback[0].minutes).toBe(6);

    const corrupt = createMemoryStorage();
    corrupt.setItem(WORKOUTS_STORAGE_KEY, '{not-valid-json');
    corrupt.setItem(WATER_STORAGE_KEY, 'not-json');
    expect(loadWorkouts(corrupt)).toEqual([]);
    expect(loadWaterState({ storage: corrupt, now }).glasses).toBe(0);
    expect(loadWaterState({ storage: corrupt, now }).goal).toBe(DEFAULT_WATER_GOAL);
  });
});

describe('activity.ts: streak and summary calculations', () => {
  const today = new Date(2026, 10, 20, 19, 0, 0); // Fri 2026-11-20

  it('returns 0 streak when there are no workouts', () => {
    expect(computeCurrentStreak([], today)).toBe(0);
  });

  it('counts streak of 1 when trained today only', () => {
    expect(computeCurrentStreak([{ date: '2026-11-20' }], today)).toBe(1);
  });

  it('keeps streak alive when trained yesterday but not yet today', () => {
    const workouts = [
      { date: '2026-11-19' },
      { date: '2026-11-18' },
      { date: '2026-11-17' },
    ];
    expect(computeCurrentStreak(workouts, today)).toBe(3);
  });

  it('resets streak to 0 when the last workout was 2 or more days ago', () => {
    const workouts = [
      { date: '2026-11-18' },
      { date: '2026-11-17' },
    ];
    expect(computeCurrentStreak(workouts, today)).toBe(0);
  });

  it('stops counting at a missed day gap and deduplicates multiple workouts on the same day', () => {
    const workouts = [
      { date: '2026-11-20' },
      { date: '2026-11-20' },
      { date: '2026-11-19' },
      // 2026-11-18 missed
      { date: '2026-11-17' },
      { date: '2026-11-16' },
    ];
    expect(computeCurrentStreak(workouts, today)).toBe(2);
  });

  it('handles month, year, and leap-year boundaries cleanly', () => {
    const newYearsDay = new Date(2026, 0, 1, 9, 0, 0);
    expect(
      computeCurrentStreak(
        [{ date: '2026-01-01' }, { date: '2025-12-31' }, { date: '2025-12-30' }],
        newYearsDay,
      ),
    ).toBe(3);

    const marchFirstLeap = new Date(2024, 2, 1, 9, 0, 0);
    expect(
      computeCurrentStreak(
        [{ date: '2024-03-01' }, { date: '2024-02-29' }, { date: '2024-02-28' }],
        marchFirstLeap,
      ),
    ).toBe(3);
  });

  it('ignores future-dated entries for current streak', () => {
    expect(
      computeCurrentStreak([{ date: '2026-11-25' }, { date: '2026-11-20' }], today),
    ).toBe(1);
  });

  it('computes daysTrained, currentStreak, totalWorkouts, totalMinutes, and thisWeekMinutes (Mon-Sun)', () => {
    const storage = createMemoryStorage();
    // Fri 2026-11-20 -> week starts Mon 2026-11-16
    saveWorkout({ date: '2026-11-15', segmentsDone: 1, minutes: 10 }, { storage, now: today }); // Sun (last week)
    saveWorkout({ date: '2026-11-18', segmentsDone: 2, minutes: 6 }, { storage, now: today }); // Wed (this week)
    saveWorkout({ date: '2026-11-19', segmentsDone: 1, minutes: 3 }, { storage, now: today }); // Thu (this week)
    saveWorkout({ date: '2026-11-20', segmentsDone: 1, minutes: 4 }, { storage, now: today }); // Fri (this week)
    saveWorkout({ date: '2026-11-20', segmentsDone: 1, minutes: 2 }, { storage, now: today }); // Fri 2nd workout

    const summary = loadActivitySummary({ storage, now: today });
    expect(summary).toEqual({
      daysTrained: 4,
      currentStreak: 3,
      totalWorkouts: 5,
      totalMinutes: 25,
      thisWeekMinutes: 15,
    });

    // Also verify getActivitySummary directly matches
    expect(getActivitySummary(loadWorkouts(storage), today)).toEqual(summary);
  });
});

describe('activity.ts: water tracker and midnight reset', () => {
  it('supports +, - clamped at 0, and editable daily goal clamped to bounds', () => {
    const storage = createMemoryStorage();
    const now = new Date(2026, 10, 20, 14, 0, 0);

    expect(loadWaterState({ storage, now }).goal).toBe(DEFAULT_WATER_GOAL);
    expect(loadWaterState({ storage, now }).glasses).toBe(0);

    // Decrementing at 0 stays at 0
    expect(adjustWaterGlasses(-1, { storage, now }).glasses).toBe(0);

    // Incrementing works
    adjustWaterGlasses(1, { storage, now });
    adjustWaterGlasses(1, { storage, now });
    expect(adjustWaterGlasses(1, { storage, now }).glasses).toBe(3);
    expect(adjustWaterGlasses(-1, { storage, now }).glasses).toBe(2);

    // Editable daily goal
    expect(setWaterGoal(10, { storage, now }).goal).toBe(10);
    expect(setWaterGoal(0, { storage, now }).goal).toBe(MIN_WATER_GOAL);
    expect(setWaterGoal(99, { storage, now }).goal).toBe(MAX_WATER_GOAL);
  });

  it('resets today glasses to 0 at midnight while preserving daily goal and prior day history', () => {
    const storage = createMemoryStorage();
    const beforeMidnight = new Date(2026, 10, 20, 23, 59, 59);
    const atMidnight = new Date(2026, 10, 21, 0, 0, 0);

    setWaterGoal(10, { storage, now: beforeMidnight });
    adjustWaterGlasses(6, { storage, now: beforeMidnight });

    const preState = loadWaterState({ storage, now: beforeMidnight });
    expect(preState.date).toBe('2026-11-20');
    expect(preState.glasses).toBe(6);
    expect(preState.goal).toBe(10);

    // Right at midnight (00:00:00 next local day)
    const postState = loadWaterState({ storage, now: atMidnight });
    expect(postState.date).toBe('2026-11-21');
    expect(postState.glasses).toBe(0);
    expect(postState.goal).toBe(10);
    expect(postState.byDate['2026-11-20']).toBe(6);
    expect(postState.byDate['2026-11-21']).toBe(0);
  });

  it('resetWaterIfMidnightPassed is a no-op before midnight and resets after midnight', () => {
    const beforeMidnight = new Date(2026, 10, 20, 23, 59, 59);
    const afterMidnight = new Date(2026, 10, 21, 0, 0, 1);

    const state = {
      date: toLocalDateKey(beforeMidnight),
      glasses: 5,
      goal: 9,
      byDate: { '2026-11-20': 5 },
    };

    const sameDay = resetWaterIfMidnightPassed(state, beforeMidnight);
    expect(sameDay.glasses).toBe(5);
    expect(sameDay.date).toBe('2026-11-20');

    const nextDay = resetWaterIfMidnightPassed(state, afterMidnight);
    expect(nextDay.glasses).toBe(0);
    expect(nextDay.date).toBe('2026-11-21');
    expect(nextDay.goal).toBe(9);
    expect(nextDay.byDate['2026-11-20']).toBe(5);
  });

  it('computes exact msUntilNextMidnight for scheduling the live midnight reset', () => {
    const thirtySecondsBefore = new Date(2026, 10, 20, 23, 59, 30, 0);
    expect(msUntilNextMidnight(thirtySecondsBefore)).toBe(30_000);

    const oneMsBefore = new Date(2026, 10, 20, 23, 59, 59, 999);
    expect(msUntilNextMidnight(oneMsBefore)).toBe(1);
  });

  it('returns 7 daily points for Progress screen with both minutes and water per day', () => {
    const storage = createMemoryStorage();
    const day1 = new Date(2026, 10, 19, 12, 0, 0);
    const day2 = new Date(2026, 10, 20, 12, 0, 0);

    saveWorkout({ date: '2026-11-19', segmentsDone: 1, minutes: 3 }, { storage, now: day1 });
    adjustWaterGlasses(7, { storage, now: day1 });

    saveWorkout({ date: '2026-11-20', segmentsDone: 2, minutes: 6 }, { storage, now: day2 });
    saveWorkout({ date: '2026-11-20', segmentsDone: 1, minutes: 3 }, { storage, now: day2 });
    adjustWaterGlasses(4, { storage, now: day2 });

    const points = getLast7DaysActivity({ storage, now: day2 });
    expect(points).toHaveLength(7);
    expect(points[0].date).toBe('2026-11-14');
    expect(points[5]).toMatchObject({ date: '2026-11-19', minutes: 3, workouts: 1, waterGlasses: 7, isToday: false });
    expect(points[6]).toMatchObject({ date: '2026-11-20', minutes: 9, workouts: 2, waterGlasses: 4, isToday: true, dayLabel: 'Today' });
  });
});
