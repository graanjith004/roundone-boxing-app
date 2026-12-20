import { describe, expect, it } from 'vitest';
import { FREE_DRILLS, getDrillSteps, getDrillTransform, swapLeftRight } from '../drills';
import {
  clampTimerConfig,
  formatClock,
  getTimerCues,
  getTimerState,
  getTotalTimerSec,
} from '../roundTimer';
import fs from 'node:fs';
import path from 'node:path';

describe('free drills', () => {
  it('every drill frame exists in public/', () => {
    for (const d of FREE_DRILLS) {
      expect(d.steps).toHaveLength(3);
      for (const f of d.frames) {
        expect(fs.existsSync(path.resolve(process.cwd(), 'public', f))).toBe(true);
      }
    }
  });

  it('covers warm-up, jab-cross, jab-cross gloves, rest and cool-down', () => {
    const ids = FREE_DRILLS.map((d) => d.id).join(' ');
    for (const k of ['warmup', 'jab-cross', 'jab-cross-gloves', 'rest', 'cooldown']) {
      expect(ids).toContain(k);
    }
  });

  it('southpaw swaps left and right in the steps and mirrors the animation', () => {
    expect(swapLeftRight('Step with the left foot, then the Right foot.')).toBe('Step with the right foot, then the Left foot.');
    const jab = FREE_DRILLS.find((d) => d.id === 'jab-cross')!;
    expect(getDrillSteps(jab, 'orthodox')[1]).toContain('left hand');
    expect(getDrillSteps(jab, 'southpaw')[1]).toContain('right hand');
    expect(getDrillTransform('southpaw')).toBe('scaleX(-1)');
    expect(getDrillTransform('orthodox')).toBe('none');
  });
});

describe('round timer', () => {
  it('clamps rounds 1-12, round 1-3 min and rest 15-60 s', () => {
    expect(clampTimerConfig({ rounds: 0, roundSec: 10, restSec: 5 })).toEqual({ rounds: 1, roundSec: 60, restSec: 15 });
    expect(clampTimerConfig({ rounds: 20, roundSec: 999, restSec: 999 })).toEqual({ rounds: 12, roundSec: 180, restSec: 60 });
  });

  it('walks through rounds and rests', () => {
    const c = { rounds: 2, roundSec: 60, restSec: 30 };
    expect(getTotalTimerSec(c)).toBe(150);
    expect(getTimerState(c, 0)).toEqual({ phase: 'round', round: 1, remainingSec: 60 });
    expect(getTimerState(c, 59)).toEqual({ phase: 'round', round: 1, remainingSec: 1 });
    expect(getTimerState(c, 60)).toEqual({ phase: 'rest', round: 2, remainingSec: 30 });
    expect(getTimerState(c, 90)).toEqual({ phase: 'round', round: 2, remainingSec: 60 });
    expect(getTimerState(c, 150).phase).toBe('done');
  });

  it('cues at the start, 10 s left and the end', () => {
    const c = { rounds: 2, roundSec: 60, restSec: 30 };
    expect(getTimerCues(c, 0)).toEqual(['round_start']);
    expect(getTimerCues(c, 50)).toEqual(['ten_seconds']);
    expect(getTimerCues(c, 60)).toEqual(['round_end']);
    expect(getTimerCues(c, 90)).toEqual(['rest_end', 'round_start']);
    expect(getTimerCues(c, 150)).toEqual(['workout_done']);
    expect(getTimerCues(c, 30)).toEqual([]);
    expect(formatClock(125)).toBe('2:05');
  });
});
