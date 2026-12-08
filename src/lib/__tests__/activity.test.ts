import { describe, it, expect, beforeEach } from 'vitest';
import {
  StorageLike,
  WORKOUTS_STORAGE_KEY,
  clearFallbackMemoryStorage,
  computeCurrentStreak,
  formatTrainingDuration,
  getActivitySummary,
  getLast7DaysActivity,
  getPeriodActivitySummary,
  loadActivitySummary,
  loadWorkouts,
  msUntilNextMidnight,
  recordFinishedRound,
  saveWorkout,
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
    const now = new Date(2026, 10, 20, 18, 30, 0);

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
    expect(loadWorkouts(corrupt)).toEqual([]);
  });
});

describe('activity.ts: streak and summary calculations', () => {
  const today = new Date(2026, 10, 20, 19, 0, 0);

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
    saveWorkout({ date: '2026-11-15', segmentsDone: 1, minutes: 10 }, { storage, now: today });
    saveWorkout({ date: '2026-11-18', segmentsDone: 2, minutes: 6 }, { storage, now: today });
    saveWorkout({ date: '2026-11-19', segmentsDone: 1, minutes: 3 }, { storage, now: today });
    saveWorkout({ date: '2026-11-20', segmentsDone: 1, minutes: 4 }, { storage, now: today });
    saveWorkout({ date: '2026-11-20', segmentsDone: 1, minutes: 2 }, { storage, now: today });

    const summary = loadActivitySummary({ storage, now: today });
    expect(summary).toEqual({
      daysTrained: 4,
      currentStreak: 3,
      totalWorkouts: 5,
      totalMinutes: 25,
      thisWeekMinutes: 15,
    });

    expect(getActivitySummary(loadWorkouts(storage), today)).toEqual(summary);
  });

  it('computes exact msUntilNextMidnight and returns 7 daily activity points', () => {
    const thirtySecondsBefore = new Date(2026, 10, 20, 23, 59, 30, 0);
    expect(msUntilNextMidnight(thirtySecondsBefore)).toBe(30_000);

    const oneMsBefore = new Date(2026, 10, 20, 23, 59, 59, 999);
    expect(msUntilNextMidnight(oneMsBefore)).toBe(1);

    const storage = createMemoryStorage();
    const day1 = new Date(2026, 10, 19, 12, 0, 0);
    const day2 = new Date(2026, 10, 20, 12, 0, 0);

    saveWorkout({ date: '2026-11-19', segmentsDone: 1, minutes: 3 }, { storage, now: day1 });
    saveWorkout({ date: '2026-11-20', segmentsDone: 2, minutes: 6 }, { storage, now: day2 });
    saveWorkout({ date: '2026-11-20', segmentsDone: 1, minutes: 3 }, { storage, now: day2 });

    const points = getLast7DaysActivity({ storage, now: day2 });
    expect(points).toHaveLength(7);
    expect(points[0].date).toBe('2026-11-14');
    expect(points[5]).toMatchObject({ date: '2026-11-19', minutes: 3, workouts: 1, isToday: false });
    expect(points[6]).toMatchObject({ date: '2026-11-20', minutes: 9, workouts: 2, isToday: true, dayLabel: 'Today' });
  });

  it('computes weekly and monthly period summaries with what was trained and duration formatting', () => {
    const storage = createMemoryStorage();
    const now = new Date(2026, 10, 20, 18, 0, 0); // Fri Nov 20, 2026 (week starts Mon Nov 16)

    // Earlier in November (month only, not this week)
    saveWorkout(
      { date: '2026-11-05', segmentsDone: 7, minutes: 13, title: 'Day 1: Boxing Foundations', category: 'guided' },
      { storage, now },
    );
    // This week
    saveWorkout(
      { date: '2026-11-19', segmentsDone: 3, minutes: 8, title: 'Madras Boxing Club: High Guard', category: 'club_video', clubId: 'gym-1' },
      { storage, now },
    );
    saveWorkout(
      { date: '2026-11-20', segmentsDone: 1, minutes: 4, title: 'Live AI Boxing Round', category: 'live_box' },
      { storage, now },
    );
    saveWorkout(
      { date: '2026-11-20', segmentsDone: 3, minutes: 8, title: 'Madras Boxing Club: High Guard', category: 'club_video', clubId: 'gym-1' },
      { storage, now },
    );

    const workouts = loadWorkouts(storage);
    const week = getPeriodActivitySummary(workouts, 'week', now);
    const month = getPeriodActivitySummary(workouts, 'month', now);

    expect(week.currentStreak).toBe(2);
    expect(week.daysTrained).toBe(2);
    expect(week.totalMinutes).toBe(20);
    expect(week.trainedItems).toHaveLength(2);
    expect(week.trainedItems[0]).toMatchObject({
      title: 'Madras Boxing Club: High Guard',
      category: 'club_video',
      sessions: 2,
      totalMinutes: 16,
    });

    expect(month.daysTrained).toBe(3);
    expect(month.totalMinutes).toBe(33);
    expect(month.trainedItems).toHaveLength(3);

    expect(formatTrainingDuration(0)).toBe('0 min');
    expect(formatTrainingDuration(45)).toBe('45 min');
    expect(formatTrainingDuration(60)).toBe('1h');
    expect(formatTrainingDuration(95)).toBe('1h 35m');
  });
});
