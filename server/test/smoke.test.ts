import { describe, it, expect } from 'vitest';
import { mockLastRound, mockBoxers } from '../../src/data/mockData';

describe('Phase 1 Smoke Tests', () => {
  it('loads mock round review with valid parts', () => {
    expect(mockLastRound.total_score).toBe(82);
    expect(mockLastRound.parts.guard).toBe(14);
    expect(mockLastRound.top_fixes.length).toBe(3);
  });

  it('loads mock boxers dataset', () => {
    expect(mockBoxers.length).toBeGreaterThan(0);
    expect(mockBoxers[0].gym_area).toBe('Mylapore');
  });
});
