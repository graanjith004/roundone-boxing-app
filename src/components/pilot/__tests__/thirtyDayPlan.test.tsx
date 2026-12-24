// @vitest-environment happy-dom
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ALL_MOVE_IDS, MOVE_LIBRARY } from '../../../data/moveLibrary';
import {
  THIRTY_DAY_PLAN,
  getDayDemoFrames,
  getDaySouthpawTip,
  getDaySteps,
} from '../../../data/thirtyDayPlan';
import {
  clearThirtyDayProgressMemoryFallback,
  getNextPlanDay,
  isThirtyDayPlanComplete,
  loadThirtyDayProgress,
  markThirtyDayCompleted,
  resetThirtyDayProgress,
} from '../../../lib/thirtyDayProgress';
import { DrillDemo } from '../../DrillDemo';
import { ThirtyDayPlan } from '../ThirtyDayPlan';
import { TrainScreen } from '../../../screens/TrainScreen';
import { loadStance, saveStance } from '../../../live/reference';

describe('30-day drill plan data & media integrity', () => {
  it('has exactly 30 days numbered 1..30 with no gaps and recovery on days 7, 14, 21, 28', () => {
    expect(THIRTY_DAY_PLAN).toHaveLength(30);
    expect(THIRTY_DAY_PLAN.map((d) => d.day)).toEqual(
      Array.from({ length: 30 }, (_, i) => i + 1),
    );
    const recoveryDays = THIRTY_DAY_PLAN.filter((d) => d.isRecovery).map((d) => d.day);
    expect(recoveryDays).toEqual([7, 14, 21, 28]);
    for (const d of THIRTY_DAY_PLAN) {
      if (d.isRecovery) {
        expect(d.timerPreset).toBeNull();
      } else {
        expect(d.timerPreset).not.toBeNull();
      }
      expect(d.steps).toHaveLength(3);
      expect(d.stepsTa).toHaveLength(3);
      expect(d.titleTa.trim().length).toBeGreaterThan(0);
      expect(d.goalTa.trim().length).toBeGreaterThan(0);
    }
  });

  it('every move id used by a day exists and every mediaReady move picture exists on disk under 80 KB', () => {
    for (const day of THIRTY_DAY_PLAN) {
      for (const moveId of day.moves) {
        expect(MOVE_LIBRARY[moveId]).toBeDefined();
      }
    }
    for (const moveId of ALL_MOVE_IDS) {
      const move = MOVE_LIBRARY[moveId];
      if (move.mediaReady) {
        expect(move.frames.length).toBeGreaterThan(0);
        for (const frame of move.frames) {
          const fullPath = path.resolve(process.cwd(), 'public', frame);
          expect(fs.existsSync(fullPath)).toBe(true);
          const stat = fs.statSync(fullPath);
          expect(stat.size).toBeLessThan(80 * 1024);
        }
      }
    }
  });

  it('swaps left/right cleanly for southpaw without broken phrases and leaves orthodox unchanged', () => {
    const brokenPhrases = [
      /\bleft away\b/i,
      /\bleft now\b/i,
      /\ball left\b/i,
      /\bright over\b/i,
      /\bright behind\b/i,
      /\bleft there\b/i,
    ];
    for (const day of THIRTY_DAY_PLAN) {
      const ortho = getDaySteps(day, 'orthodox', 'en');
      const south = getDaySteps(day, 'southpaw', 'en');
      expect(ortho).toEqual([...day.steps]);
      for (const line of south) {
        for (const pattern of brokenPhrases) {
          expect(line).not.toMatch(pattern);
        }
      }
    }
    // Day 2 explicitly uses left/right feet
    const day2 = THIRTY_DAY_PLAN[1];
    expect(getDaySteps(day2, 'orthodox', 'en')[0]).toContain('left foot forward');
    expect(getDaySteps(day2, 'southpaw', 'en')[0]).toContain('right foot forward');

    // Southpaw tips appear only for southpaw on days 3, 5, 12, 15, 19
    const tipDays = THIRTY_DAY_PLAN.filter((d) => Boolean(getDaySouthpawTip(d, 'southpaw', 'en'))).map(
      (d) => d.day,
    );
    expect(tipDays).toEqual([3, 5, 12, 15, 19]);
    for (const d of THIRTY_DAY_PLAN) {
      expect(getDaySouthpawTip(d, 'orthodox', 'en')).toBeNull();
    }
  });

  it('returns ordered frames for mediaReady days and empty array when a move is not mediaReady', () => {
    const day6 = THIRTY_DAY_PLAN[5]; // jab + cross (both mediaReady)
    expect(getDayDemoFrames(day6).length).toBe(6);
    const day9 = THIRTY_DAY_PLAN[8]; // lead-hook (mediaReady)
    expect(getDayDemoFrames(day9).length).toBe(3);
    const day2 = THIRTY_DAY_PLAN[1]; // step-in-out (mediaReady: false)
    expect(getDayDemoFrames(day2)).toEqual([]);
  });
});

describe('30-day progress store isolation and deduplication', () => {
  beforeEach(() => {
    window.localStorage.clear();
    clearThirtyDayProgressMemoryFallback();
  });

  it('completing a day twice counts once and two users on one device do not share progress', () => {
    markThirtyDayCompleted(1, 'user-a');
    markThirtyDayCompleted(1, 'user-a');
    markThirtyDayCompleted(3, 'user-a');

    const a = loadThirtyDayProgress('user-a');
    const b = loadThirtyDayProgress('user-b');

    expect(a.completedDays).toEqual([1, 3]);
    expect(getNextPlanDay(a)).toBe(2);
    expect(b.completedDays).toEqual([]);
    expect(getNextPlanDay(b)).toBe(1);

    markThirtyDayCompleted(1, 'user-b');
    expect(loadThirtyDayProgress('user-b').completedDays).toEqual([1]);
    expect(loadThirtyDayProgress('user-a').completedDays).toEqual([1, 3]);

    resetThirtyDayProgress('user-a');
    expect(loadThirtyDayProgress('user-a').completedDays).toEqual([]);
    expect(loadThirtyDayProgress('user-b').completedDays).toEqual([1]);
  });

  it('marks plan complete after all 30 days', () => {
    for (let d = 1; d <= 30; d += 1) {
      markThirtyDayCompleted(d, 'user-c');
    }
    const prog = loadThirtyDayProgress('user-c');
    expect(isThirtyDayPlanComplete(prog)).toBe(true);
    expect(prog.completedDays).toHaveLength(30);
  });
});

describe('30-day plan UI, mirroring, timer completion, and expired AI trial access', () => {
  beforeEach(() => {
    window.localStorage.clear();
    clearThirtyDayProgressMemoryFallback();
    saveStance('orthodox');
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('mirrors southpaw pictures without mirroring labels in Day page and in DrillDemo', () => {
    const { rerender } = render(
      <ThirtyDayPlan stance="southpaw" userId="u1" frameMs={999999} />,
    );
    // Open overview then Day 3 (Jab — mediaReady: true)
    fireEvent.click(screen.getByTestId('thirty-day-open-overview'));
    expect(screen.getByTestId('thirty-day-row-1')).toBeTruthy();
    expect(screen.getByTestId('thirty-day-row-5')).toBeTruthy();
    fireEvent.click(screen.getByTestId('thirty-day-tile-3'));

    const dayImg = screen.getByTestId('thirty-day-demo-img');
    const dayLabel = screen.getByTestId('thirty-day-demo-label');
    expect(dayImg.style.transform).toBe('scaleX(-1)');
    expect(dayLabel.style.transform).toBe('');
    expect(screen.getByTestId('thirty-day-southpaw-tip')).toBeTruthy();

    // Switch stance to orthodox using the day page switch (saves setting)
    fireEvent.click(screen.getByTestId('stance-btn-orthodox'));
    expect(loadStance()).toBe('orthodox');

    rerender(<ThirtyDayPlan stance="orthodox" userId="u1" frameMs={999999} />);
    expect(screen.getByTestId('thirty-day-demo-img').style.transform).toBe('none');
    expect(screen.queryByTestId('thirty-day-southpaw-tip')).toBeNull();
    cleanup();

    // DrillDemo southpaw mirroring: picture mirrored, caption NOT mirrored
    const { rerender: rerenderDemo } = render(<DrillDemo stance="southpaw" intervalMs={999999} />);
    expect(screen.getByTestId('drill-frame').style.transform).toBe('scaleX(-1)');
    expect(screen.getByTestId('drill-caption').style.transform).toBe('');

    rerenderDemo(<DrillDemo stance="orthodox" intervalMs={999999} />);
    expect(screen.getByTestId('drill-frame').style.transform).toBe('none');
  });

  it('finishing the timer completes the day; closing early does not', () => {
    vi.useFakeTimers();
    render(<ThirtyDayPlan stance="orthodox" userId="timer-user" frameMs={999999} timerTickMs={10} />);

    // Open Day 3 directly via overview
    fireEvent.click(screen.getByTestId('thirty-day-open-overview'));
    fireEvent.click(screen.getByTestId('thirty-day-tile-3'));

    // Start timer, run a few ticks, then close early -> NOT complete
    fireEvent.click(screen.getByTestId('thirty-day-start-day-btn'));
    fireEvent.click(screen.getByTestId('timer-start-btn'));
    act(() => {
      vi.advanceTimersByTime(50);
    });
    fireEvent.click(screen.getByTestId('round-timer-close'));
    expect(loadThirtyDayProgress('timer-user').completedDays).toEqual([]);

    // Now open timer again, set 1 round (60s) and let it finish all 60 ticks -> COMPLETE
    fireEvent.click(screen.getByTestId('thirty-day-start-day-btn'));
    fireEvent.change(screen.getByTestId('timer-rounds-input'), { target: { value: '1' } });
    fireEvent.click(screen.getByTestId('timer-start-btn'));
    act(() => {
      vi.advanceTimersByTime(650);
    });

    expect(loadThirtyDayProgress('timer-user').completedDays).toEqual([3]);
    expect(screen.getByTestId('thirty-day-completed-banner')).toBeTruthy();
  });

  it('allows a user with an expired AI trial to open and finish a day in TrainScreen Drills', () => {
    const expiredPlan = {
      trialStartIso: '2025-01-01T00:00:00.000Z',
      isPro: false,
      simulateDay31: true,
      region: 'IN' as const,
      trialDays: 30,
      daysLeft: 0,
      subscriptionStatus: 'expired' as const,
      proStatus: 'free' as const,
      trialEndsAt: null,
      activeUntil: null,
      trialEndingSoon: false,
      aiTrackingUnlocked: false,
      isDay31Locked: true,
    };

    render(
      <TrainScreen
        initialMode="drills"
        planStatus={expiredPlan}
        aiReviewsRemaining={0}
        userId="expired-user"
        onFinishLiveRound={() => undefined}
      />,
    );

    expect(screen.getByTestId('thirty-day-plan-card')).toBeTruthy();
    fireEvent.click(screen.getByTestId('thirty-day-open-overview'));
    // Open Day 7 (Recovery) and tap Mark done
    fireEvent.click(screen.getByTestId('thirty-day-tile-7'));
    fireEvent.click(screen.getByTestId('thirty-day-mark-done-btn'));

    expect(loadThirtyDayProgress('expired-user').completedDays).toEqual([7]);
    expect(screen.getByTestId('thirty-day-completed-banner')).toBeTruthy();
  });
});
