import { describe, it, expect } from 'vitest';
import { validateSingleSelect } from '../src/services/askData';

describe('Phase 6 Ask Your Data - SQL Validation & Safety Tests', () => {
  it('accepts clean standard SELECT queries', () => {
    expect(validateSingleSelect('SELECT id, name FROM `roundone-ai-1119.roundone.boxers` LIMIT 10')).toBe(true);
    expect(validateSingleSelect('WITH cte AS (SELECT 1 as x) SELECT * FROM cte')).toBe(true);
  });

  it('rejects destructive operations (DROP, DELETE, TRUNCATE, INSERT, UPDATE)', () => {
    expect(validateSingleSelect('DROP TABLE `roundone-ai-1119.roundone.boxers`')).toBe(false);
    expect(validateSingleSelect('DELETE FROM `roundone-ai-1119.roundone.sessions` WHERE 1=1')).toBe(false);
    expect(validateSingleSelect('TRUNCATE TABLE `roundone-ai-1119.roundone.drills`')).toBe(false);
    expect(validateSingleSelect('INSERT INTO `roundone-ai-1119.roundone.gyms` VALUES ("g4", "test", "area")')).toBe(false);
    expect(validateSingleSelect('UPDATE `roundone-ai-1119.roundone.boxers` SET level="Beginner" WHERE id="1"')).toBe(false);
  });

  it('rejects statement chaining with multiple queries', () => {
    expect(validateSingleSelect('SELECT 1; DROP TABLE gyms;')).toBe(false);
    expect(validateSingleSelect('SELECT * FROM boxers; SELECT * FROM sessions;')).toBe(false);
  });
});
