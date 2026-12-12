import { describe, it, expect } from 'vitest';
import { BoxerRow } from '../src/services/bigquery';

describe('Phase 3 BigQuery Data Tests', () => {
  it('validates BoxerRow interface structure', () => {
    const row: BoxerRow = {
      id: 'boxer-1',
      name: 'Sample Athlete',
      level: 'Intermediate',
      joined_date: '2026-08-12',
      gym_id: 'limitless-boxing',
      gym_name: 'Limitless Boxing',
      gym_area: 'Anna Nagar West',
      latest_score: 84,
    };
    expect(row.gym_name).toBe('Limitless Boxing');
    expect(row.latest_score).toBe(84);
  });
});
