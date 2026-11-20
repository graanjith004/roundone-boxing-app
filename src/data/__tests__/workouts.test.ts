import { describe, expect, it } from 'vitest';
import { JAB_CROSS_FRAMES } from '../../components/DrillDemo';
import {
  DAY_1_WORKOUT,
  WORKOUT_CUES,
  getCurrentMove,
  getWorkoutTotalSeconds,
} from '../workouts';

describe('DAY_1_WORKOUT segment order and structure', () => {
  it('follows the exact Day 1 segment order and durations', () => {
    const summary = DAY_1_WORKOUT.segments.map((s) => ({
      id: s.id,
      kind: s.kind,
      durationSec: s.durationSec,
      supportsCamera: s.supportsCamera,
    }));

    expect(summary).toEqual([
      { id: 'warmup', kind: 'warmup', durationSec: 180, supportsCamera: false },
      { id: 'round-1', kind: 'round', durationSec: 120, supportsCamera: true },
      { id: 'rest-1', kind: 'rest', durationSec: 30, supportsCamera: false },
      { id: 'round-2', kind: 'round', durationSec: 120, supportsCamera: true },
      { id: 'rest-2', kind: 'rest', durationSec: 30, supportsCamera: false },
      { id: 'round-3', kind: 'round', durationSec: 120, supportsCamera: true },
      { id: 'cooldown', kind: 'cooldown', durationSec: 180, supportsCamera: false },
    ]);

    expect(getWorkoutTotalSeconds(DAY_1_WORKOUT)).toBe(780);
  });

  it('includes the 4 required warm-up moves and stretches for cool-down without camera', () => {
    const warmup = DAY_1_WORKOUT.segments[0];
    expect(warmup.supportsCamera).toBe(false);
    expect(warmup.demo.type).toBe('card');
    if (warmup.demo.type === 'card') {
      const names = warmup.demo.moves.map((m) => m.name.toLowerCase());
      expect(names).toEqual([
        'arm circles',
        'shoulder rolls',
        'jumping jacks',
        'shadow footwork',
      ]);
      const sum = warmup.demo.moves.reduce((acc, m) => acc + m.durationSec, 0);
      expect(sum).toBe(warmup.durationSec);
    }

    const cooldown = DAY_1_WORKOUT.segments[6];
    expect(cooldown.supportsCamera).toBe(false);
    expect(cooldown.demo.type).toBe('card');
    if (cooldown.demo.type === 'card') {
      expect(cooldown.demo.moves.length).toBeGreaterThanOrEqual(3);
      expect(cooldown.demo.moves.some((m) => m.name.toLowerCase().includes('stretch'))).toBe(true);
      const sum = cooldown.demo.moves.reduce((acc, m) => acc + m.durationSec, 0);
      expect(sum).toBe(cooldown.durationSec);
    }
  });

  it('focuses rounds on jab, cross, jab-cross combos and reuses all 4 jab-cross frames', () => {
    const rounds = DAY_1_WORKOUT.segments.filter((s) => s.kind === 'round');
    expect(rounds).toHaveLength(3);
    expect(rounds[0].name.toLowerCase()).toContain('jab');
    expect(rounds[1].name.toLowerCase()).toContain('cross');
    expect(rounds[2].name.toLowerCase()).toContain('jab-cross');

    for (const round of rounds) {
      expect(round.supportsCamera).toBe(true);
      expect(round.demo.type).toBe('frames');
      if (round.demo.type === 'frames') {
        expect(round.demo.frames).toEqual(JAB_CROSS_FRAMES);
        expect(round.demo.frames).toHaveLength(4);
      }
    }
  });

  it('provides instructions and voice cues for every segment and workout milestones', () => {
    for (const seg of DAY_1_WORKOUT.segments) {
      expect(seg.name.trim().length).toBeGreaterThan(0);
      expect(seg.instructions.trim().length).toBeGreaterThan(0);
      expect(seg.voiceStart.audio).toMatch(/\.wav$/);
      expect(seg.voiceStart.text.trim().length).toBeGreaterThan(0);
    }

    expect(WORKOUT_CUES.tenSeconds.text.toLowerCase()).toContain('10 seconds');
    expect(WORKOUT_CUES.greatWork.text.toLowerCase()).toContain('great work');
  });

  it('tracks the active move across elapsed seconds for card segments', () => {
    const warmup = DAY_1_WORKOUT.segments[0];
    expect(getCurrentMove(warmup, 0)?.move.name).toBe('Arm circles');
    expect(getCurrentMove(warmup, 45)?.move.name).toBe('Shoulder rolls');
    expect(getCurrentMove(warmup, 90)?.move.name).toBe('Jumping jacks');
    expect(getCurrentMove(warmup, 140)?.move.name).toBe('Shadow footwork');

    const round1 = DAY_1_WORKOUT.segments[1];
    expect(getCurrentMove(round1, 10)).toBeNull();
  });
});
