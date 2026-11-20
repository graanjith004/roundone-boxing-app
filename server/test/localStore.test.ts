/**
 * Unit tests for localStore - RoundOne AI local-first mode.
 */

import { describe, it, expect, beforeAll } from 'vitest';
import path from 'path';
import fs from 'fs';

// Set RUN_MODE before importing the store
process.env.RUN_MODE = 'local';

describe('localStore Unit Tests', () => {
  const DATA_DIR = path.resolve(process.env.LOCAL_DATA_DIR ?? path.resolve(process.cwd(), 'data/local'));

  beforeAll(() => {
    // Ensure local data files exist
    expect(fs.existsSync(path.join(DATA_DIR, 'boxers.json'))).toBe(true);
    expect(fs.existsSync(path.join(DATA_DIR, 'sessions.json'))).toBe(true);
    expect(fs.existsSync(path.join(DATA_DIR, 'gyms.json'))).toBe(true);
  });

  it('getBoxers returns 40 boxers', async () => {
    // Import dynamically to pick up RUN_MODE
    const { localStore } = await import('../src/data/localStore.js');
    const boxers = await localStore.getBoxers();
    expect(boxers.length).toBe(40);
    // Check shape
    expect(boxers[0]).toHaveProperty('id');
    expect(boxers[0]).toHaveProperty('name');
    expect(boxers[0]).toHaveProperty('gym_name');
    expect(boxers[0]).toHaveProperty('latest_score');
  });

  it('getBoxers returns boxers sorted by name', async () => {
    const { localStore } = await import('../src/data/localStore.js');
    const boxers = await localStore.getBoxers();
    const names = boxers.map((b) => b.name);
    const sortedNames = [...names].sort();
    expect(names).toEqual(sortedNames);
  });

  it('saveRound adds one session', async () => {
    const { localStore } = await import('../src/data/localStore.js');

    // Count sessions before
    const sessionsPath = path.join(DATA_DIR, 'sessions.json');
    const beforeSessions = JSON.parse(fs.readFileSync(sessionsPath, 'utf-8'));
    const countBefore = beforeSessions.length;

    await localStore.saveRound({
      sessionId: `test-sess-${Date.now()}`,
      boxerId: 'boxer-1',
      startedAt: new Date().toISOString(),
      durationSec: 60,
      punchCount: 50,
      totalScore: 78,
      level: 'Intermediate',
      parts: { guard: 16, stance: 15, technique: 17, footwork: 14, work_rate: 16 },
      events: [
        { type: 'guard_drop', ts: 12, severity: 'medium' },
      ],
    });

    // Count sessions after
    const afterSessions = JSON.parse(fs.readFileSync(sessionsPath, 'utf-8'));
    expect(afterSessions.length).toBe(countBefore + 1);

    // Also check round_events was appended
    const eventsPath = path.join(DATA_DIR, 'round_events.json');
    const afterEvents = JSON.parse(fs.readFileSync(eventsPath, 'utf-8'));
    const testEvents = afterEvents.filter((e: any) => e.session_id.startsWith('test-sess-'));
    expect(testEvents.length).toBeGreaterThan(0);

    // Clean up: remove the test session to keep data stable
    const cleanedSessions = afterSessions.filter((s: any) => !s.id.startsWith('test-sess-'));
    fs.writeFileSync(sessionsPath, JSON.stringify(cleanedSessions, null, 2), 'utf-8');

    const cleanedEvents = afterEvents.filter((e: any) => !e.session_id.startsWith('test-sess-'));
    fs.writeFileSync(eventsPath, JSON.stringify(cleanedEvents, null, 2), 'utf-8');

    const spPath = path.join(DATA_DIR, 'score_parts.json');
    const spData = JSON.parse(fs.readFileSync(spPath, 'utf-8'));
    const cleanedSp = spData.filter((sp: any) => !sp.session_id.startsWith('test-sess-'));
    fs.writeFileSync(spPath, JSON.stringify(cleanedSp, null, 2), 'utf-8');
  });

  it('runAskSql throws in local mode', async () => {
    const { localStore } = await import('../src/data/localStore.js');
    await expect(localStore.runAskSql('SELECT 1')).rejects.toThrow('Ask your data needs cloud mode.');
  });

  it('nothing calls BigQuery (no BigQuery import in localStore)', async () => {
    // The localStore module should not import or use the BigQuery client
    const localStorePath = path.resolve(process.cwd(), 'server/src/data/localStore.ts');
    const sourceCode = fs.readFileSync(localStorePath, 'utf-8');
    expect(sourceCode).not.toContain('@google-cloud/bigquery');
    // Verify there's no import of BigQuery class or client
    expect(sourceCode).not.toMatch(/import.*BigQuery/);
    expect(sourceCode).not.toMatch(/new BigQuery/);
    expect(sourceCode).not.toMatch(/bigquery\.(query|dataset)/);
  });

  it('getSessions returns sessions for a given boxer', async () => {
    const { localStore } = await import('../src/data/localStore.js');
    const sessions = await localStore.getSessions('boxer-1');
    expect(sessions.length).toBeGreaterThan(0);
    // All sessions should belong to boxer-1
    for (const s of sessions) {
      expect(s.boxer_id).toBe('boxer-1');
    }
  });

  it('getLatestScores returns scores for all boxers', async () => {
    const { localStore } = await import('../src/data/localStore.js');
    const scores = await localStore.getLatestScores();
    expect(scores.length).toBe(40);
    for (const s of scores) {
      expect(s).toHaveProperty('boxer_id');
      expect(s).toHaveProperty('latest_score');
      expect(typeof s.latest_score).toBe('number');
    }
  });
});
