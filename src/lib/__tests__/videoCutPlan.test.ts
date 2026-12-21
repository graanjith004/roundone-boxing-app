import { describe, expect, it } from 'vitest';
import {
  buildCutPlanFromDetections,
  buildCutPlanFromTimestamps,
  isValidUploadStatusTransition,
  RECORDING_INSTRUCTIONS,
} from '../videoCutPlan';

describe('Part 14A: Server video cut plan, auto-detection merge/cap, and status transitions', () => {
  it('builds a cut plan from timestamp lines', () => {
    const { segments, warnings } = buildCutPlanFromTimestamps(
      '0:00 Warm-up\n0:45 Jab-cross\n2:10 Footwork',
      240,
    );
    expect(warnings).toHaveLength(0);
    expect(segments).toEqual([
      { title: 'Warm-up', startSec: 0, endSec: 45, durationSec: 45 },
      { title: 'Jab-cross', startSec: 45, endSec: 130, durationSec: 85 },
      { title: 'Footwork', startSec: 130, endSec: 240, durationSec: 110 },
    ]);
  });

  it('merges scene/silence pieces shorter than 10s, caps pieces at 3 min (180s), and names Drill 1..N', () => {
    // Cuts at 5s (too short -> merged), 60s, and 500s (run of 440s -> split into 180s, 180s, 80s)
    const segments = buildCutPlanFromDetections([5, 60, 500], 560);
    expect(segments.every((s) => s.durationSec >= 10 && s.durationSec <= 180)).toBe(true);
    expect(segments[0].title).toBe('Drill 1');
    expect(segments[1].title).toBe('Drill 2');
    expect(segments[segments.length - 1].endSec).toBe(560);
  });

  it('validates upload status transitions queued -> processing -> ready / failed', () => {
    expect(isValidUploadStatusTransition('queued', 'processing')).toBe(true);
    expect(isValidUploadStatusTransition('processing', 'ready')).toBe(true);
    expect(isValidUploadStatusTransition('processing', 'failed')).toBe(true);
    expect(isValidUploadStatusTransition('queued', 'ready')).toBe(false);
    expect(isValidUploadStatusTransition('ready', 'processing')).toBe(false);
    expect(RECORDING_INSTRUCTIONS.length).toBeGreaterThanOrEqual(5);
  });
});
