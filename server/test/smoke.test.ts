import { describe, it, expect } from 'vitest';
import { buildBrowserReview } from '../../src/data';
import { mockBoxers } from '../../src/data/mockData';

describe('Phase 1 Smoke Tests', () => {
  it('computes deterministic browser review with valid parts', () => {
    const review = buildBrowserReview({ durationSec: 60, punchCount: 40, events: [] });
    expect(review.total_score).toBeGreaterThan(0);
    expect(review.parts.guard).toBeGreaterThan(0);
    expect(review.top_fixes.length).toBe(3);
  });

  it('ships no invented sample boxers in static client mockData', () => {
    expect(mockBoxers).toEqual([]);
  });
});
