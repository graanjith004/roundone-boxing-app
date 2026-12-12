import { describe, it, expect } from 'vitest';
import {
  BOXING_FOUNDATIONS_PROGRAM_ID,
  TRAINING_PROGRAMS,
  getProgramById,
  groupWorkoutSections,
} from '../../data/programs';
import { DAY_1_WORKOUT } from '../../data/workouts';
import {
  PROGRAM_PROGRESS_STORAGE_KEY,
  StorageLike,
  getProgramProgressSummary,
  getSessionResumeSegmentIndex,
  loadProgramProgress,
  markDayCompleted,
  markProgramSessionCompleted,
  markProgramSessionSegmentCompleted,
  markSegmentCompleted,
  resetDaySegmentProgress,
} from '../programProgress';

function mem(): StorageLike {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
}

const foundations = getProgramById(BOXING_FOUNDATIONS_PROGRAM_ID)!;
const day1Ids = DAY_1_WORKOUT.segments.map((s) => s.id);

describe('Programs structure & Day 1 grouping', () => {
  it('defines 3 structured programs with 6 sessions each', () => {
    expect(TRAINING_PROGRAMS).toHaveLength(3);
    expect(foundations.sessions[0].workout).toBe(DAY_1_WORKOUT);
    const g = groupWorkoutSections(DAY_1_WORKOUT);
    expect(g.warmup.length).toBeGreaterThan(0);
    expect(g.mainWorkout.some((s) => s.kind === 'round')).toBe(true);
    expect(g.cooldown.length).toBeGreaterThan(0);
    expect(g.totalSec).toBe(780);
  });
});

describe('Per-program progress tracking & Day 1 compatibility', () => {
  it('counts existing Day 1 completion as Boxing Foundations session 1 (1/6)', () => {
    const st = mem();
    st.setItem(
      PROGRAM_PROGRESS_STORAGE_KEY,
      JSON.stringify({
        completedDays: [1],
        completedSegmentsByDay: { 'day-1': day1Ids },
        lastUpdatedAt: '2026-12-10T10:00:00.000Z',
      }),
    );

    const prog = loadProgramProgress(st);
    const summary = getProgramProgressSummary(prog, foundations);
    expect(summary.completedCount).toBe(1);
    expect(summary.totalCount).toBe(6);
    expect(summary.completedSessionNumbers).toEqual([1]);
    expect(summary.nextSessionNumber).toBe(2);
  });

  it('tracks segments and sessions independently per program', () => {
    const st = mem();
    const hooks = getProgramById('hooks-and-pivots')!;
    const s1 = hooks.sessions[0].workout;
    const s1Ids = s1.segments.map((s) => s.id);

    markProgramSessionSegmentCompleted(hooks.id, 1, s1.id, s1Ids[0], s1Ids, st);
    let prog = loadProgramProgress(st);
    expect(getSessionResumeSegmentIndex(prog, s1.id, s1.segments)).toBe(1);
    expect(getProgramProgressSummary(prog, hooks).completedCount).toBe(0);

    markProgramSessionCompleted(hooks.id, 1, s1.id, s1Ids, st);
    markProgramSessionCompleted(hooks.id, 2, hooks.sessions[1].workout.id, s1Ids, st);
    prog = loadProgramProgress(st);

    const hooksSummary = getProgramProgressSummary(prog, hooks);
    expect(hooksSummary.completedCount).toBe(2);
    expect(hooksSummary.totalCount).toBe(6);
    expect(hooksSummary.nextSessionNumber).toBe(3);

    // Other programs remain at 0/6
    expect(getProgramProgressSummary(prog, foundations).completedCount).toBe(0);
  });

  it('keeps legacy markSegmentCompleted / markDayCompleted / resetDaySegmentProgress synced', () => {
    const st = mem();
    for (const id of day1Ids) markSegmentCompleted(1, DAY_1_WORKOUT.id, id, day1Ids, st);
    let prog = loadProgramProgress(st);
    expect(prog.completedDays).toEqual([1]);
    expect(getProgramProgressSummary(prog, foundations).completedCount).toBe(1);

    markDayCompleted(1, DAY_1_WORKOUT.id, day1Ids, st);
    resetDaySegmentProgress(DAY_1_WORKOUT.id, st);
    prog = loadProgramProgress(st);
    expect(prog.completedDays).toEqual([1]);
    expect(prog.completedSegmentsByDay[DAY_1_WORKOUT.id]).toBeUndefined();
  });

  it('ignores corrupted storage safely', () => {
    const st = mem();
    st.setItem(PROGRAM_PROGRESS_STORAGE_KEY, '{bad json');
    expect(loadProgramProgress(st).completedDays).toEqual([]);
    st.setItem(PROGRAM_PROGRESS_STORAGE_KEY, JSON.stringify({ completedDays: [1, 99, 'x', 1] }));
    const prog = loadProgramProgress(st);
    expect(prog.completedDays).toEqual([1]);
    expect(getProgramProgressSummary(prog, foundations).completedCount).toBe(1);
  });
});
