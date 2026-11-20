import { describe, it, expect } from 'vitest';
import { BoxerRow } from '../src/services/bigquery';

describe('Phase 3 BigQuery Data Tests', () => {
  it('validates BoxerRow interface and mock format', () => {
    const mockBoxer: BoxerRow = {
      id: 'boxer-1',
      name: 'Karthik Raja',
      level: 'Intermediate',
      joined_date: '2026-08-12',
      gym_id: 'gym-1',
      gym_name: 'Madras Boxing Club',
      gym_area: 'Mylapore',
      latest_score: 84,
    };
    expect(mockBoxer.name).toBe('Karthik Raja');
    expect(mockBoxer.gym_area).toBe('Mylapore');
    expect(mockBoxer.latest_score).toBe(84);
  });
});
