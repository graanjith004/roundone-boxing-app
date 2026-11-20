import { describe, it, expect } from 'vitest';
import {
  PROGRAM_TOTAL_DAYS,
  TRAINING_PROGRAM_14_DAYS,
  canStartProgramDay,
  getProgramDay,
  groupWorkoutSections,
} from '../../data/program';
import {
  StorageLike,
  getDayProgress,
  getProgramOverviewStats,
  loadProgramProgress,
  markDayCompleted,
  markSegmentCompleted,
  resetDaySegmentProgress,
} from '../programProgress';

function mem(): StorageLike {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
}

const day1 = getProgramDay(1)!;
const ids = day1.workout!.segments.map((s) => s.id);

describe('14-day program structure', () => {
  it('defines exactly 14 sequential days', () => {
    expect(PROGRAM_TOTAL_DAYS).toBe(14);
    expect(TRAINING_PROGRAM_14_DAYS.map((d) => d.dayNumber)).toEqual(Array.from({ length: 14 }, (_, i) => i + 1));
  });

  it('Day 1 is available with warm-up, main workout, and cool-down', () => {
    expect(canStartProgramDay(day1)).toBe(true);
    const g = groupWorkoutSections(day1.workout!);
    expect(g.warmup.length).toBeGreaterThan(0);
    expect(g.mainWorkout.some((s) => s.kind === 'round')).toBe(true);
    expect(g.cooldown.length).toBeGreaterThan(0);
    expect(g.totalSec).toBe(780);
  });

  it('Day 2 is Coming Soon and Days 2–14 cannot be started', () => {
    const day2 = getProgramDay(2)!;
    expect(day2.status).toBe('coming_soon');
    expect(day2.availabilityLabel).toBe('Coming Soon');
    for (const d of TRAINING_PROGRAM_14_DAYS.slice(1)) {
      expect(canStartProgramDay(d)).toBe(false);
    }
    expect(canStartProgramDay(undefined)).toBe(false);
  });
});

describe('Day progress tracking & persistence', () => {
  it('updates progress per completed segment and persists across reload', () => {
    const st = mem();
    markSegmentCompleted(1, day1.id, 'warmup', ids, st);
    const p = getDayProgress(loadProgramProgress(st), day1);
    expect(p.completedCount).toBe(1);
    expect(p.totalCount).toBe(7);
    expect(p.percent).toBe(14);
    expect(p.isInProgress).toBe(true);
    expect(p.resumeSegmentIndex).toBe(1);
  });

  it('marks Day 1 complete after all segments and updates overview', () => {
    const st = mem();
    for (const id of ids) markSegmentCompleted(1, day1.id, id, ids, st);
    const prog = loadProgramProgress(st);
    expect(prog.completedDays).toEqual([1]);
    expect(getDayProgress(prog, day1).isCompleted).toBe(true);
    const ov = getProgramOverviewStats(prog);
    expect(ov.completedDaysCount).toBe(1);
    expect(ov.nextDay?.dayNumber).toBe(2);
  });

  it('markDayCompleted and reset behave correctly; day completion survives segment reset', () => {
    const st = mem();
    markDayCompleted(1, day1.id, ids, st);
    resetDaySegmentProgress(day1.id, st);
    const prog = loadProgramProgress(st);
    expect(prog.completedDays).toEqual([1]);
    expect(prog.completedSegmentsByDay[day1.id]).toBeUndefined();
  });

  it('ignores corrupted storage safely', () => {
    const st = mem();
    st.setItem('roundone_program_progress_v1', '{bad json');
    expect(loadProgramProgress(st).completedDays).toEqual([]);
    st.setItem('roundone_program_progress_v1', JSON.stringify({ completedDays: [1, 99, 'x', 1] }));
    expect(loadProgramProgress(st).completedDays).toEqual([1]);
  });
});
