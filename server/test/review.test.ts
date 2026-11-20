import { describe, it, expect } from 'vitest';
import { computeScore, RawEvent } from '../src/scoring';
import { getDeterministicFallback, GeminiReviewSchema } from '../src/services/gemini';

describe('Phase 5 Scoring & Gemini Review Tests', () => {
  it('computes high score for clean form and high work rate', () => {
    const result = computeScore(60, 65, []);
    expect(result.total_score).toBeGreaterThanOrEqual(88);
    expect(result.level).toBe('Sparring-ready');
    expect(result.parts.guard).toBe(20);
    expect(result.parts.stance).toBe(20);
    expect(result.parts.work_rate).toBe(20);
  });

  it('penalizes guard and changes level when guard drops repeatedly', () => {
    const events: RawEvent[] = [
      { type: 'guard_drop', severity: 'high', ts: 12 },
      { type: 'guard_drop', severity: 'high', ts: 24 },
      { type: 'guard_drop', severity: 'high', ts: 36 },
      { type: 'guard_drop', severity: 'medium', ts: 48 },
    ];
    const result = computeScore(60, 40, events);
    expect(result.parts.guard).toBeLessThan(12);
    expect(result.total_score).toBeLessThan(88);
    expect(['Developing', 'Beginner', 'Intermediate']).toContain(result.level);
  });

  it('deterministic fallback matches strict Zod schema', () => {
    const events: RawEvent[] = [
      { type: 'guard_drop', severity: 'high', ts: 12 },
      { type: 'elbow_flare', severity: 'medium', ts: 20 },
      { type: 'stance_width', severity: 'low', ts: 28 },
    ];
    const fallback = getDeterministicFallback(events);
    const parsed = GeminiReviewSchema.safeParse(fallback);
    expect(parsed.success).toBe(true);
    expect(fallback.top_fixes.length).toBe(3);
    expect(fallback.top_fixes[0].drill.rest_sec).toBeGreaterThan(0);
    expect(fallback.encouragement.length).toBeGreaterThan(5);
  });
});
