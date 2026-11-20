/**
 * Local file-based data store implementation.
 * Reads from data/local/*.json — no BigQuery calls.
 * Used when RUN_MODE=local.
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { DataStore, BoxerRow, SaveRoundData } from './types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
// LOCAL_DATA_DIR lets tests work on a throwaway copy instead of the tracked files.
const DATA_DIR = process.env.LOCAL_DATA_DIR
  ? path.resolve(process.env.LOCAL_DATA_DIR)
  : path.resolve(__dirname, '../../../data/local');

function readJsonFile<T>(filename: string): T {
  const filePath = path.join(DATA_DIR, filename);
  const raw = fs.readFileSync(filePath, 'utf-8');
  return JSON.parse(raw) as T;
}

function writeJsonFile(filename: string, data: unknown): void {
  const filePath = path.join(DATA_DIR, filename);
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
}

interface Gym {
  id: string;
  name: string;
  area: string;
}

interface LocalBoxer {
  id: string;
  gym_id: string;
  name: string;
  level: string;
  joined_date: string;
}

interface LocalSession {
  id: string;
  boxer_id: string;
  started_at: string;
  duration_sec: number;
  punch_count: number;
  total_score: number;
  level: string;
}

interface LocalScorePart {
  id: string;
  session_id: string;
  guard: number;
  stance: number;
  technique: number;
  footwork: number;
  work_rate: number;
}

interface LocalRoundEvent {
  id: string;
  session_id: string;
  ts_sec: number;
  mistake_type: string;
  severity: string;
}

export const localStore: DataStore = {
  async getBoxers(): Promise<BoxerRow[]> {
    const gyms = readJsonFile<Gym[]>('gyms.json');
    const boxers = readJsonFile<LocalBoxer[]>('boxers.json');
    const sessions = readJsonFile<LocalSession[]>('sessions.json');

    const gymMap = new Map(gyms.map((g) => [g.id, g]));

    // Get latest score per boxer (most recent session by started_at)
    const latestScores = new Map<string, number>();
    const latestTimestamps = new Map<string, string>();
    for (const s of sessions) {
      const existing = latestTimestamps.get(s.boxer_id);
      if (!existing || s.started_at > existing) {
        latestTimestamps.set(s.boxer_id, s.started_at);
        latestScores.set(s.boxer_id, s.total_score);
      }
    }

    return boxers
      .map((b) => {
        const gym = gymMap.get(b.gym_id);
        return {
          id: b.id,
          name: b.name,
          level: b.level,
          joined_date: b.joined_date,
          gym_id: b.gym_id,
          gym_name: gym?.name || 'Unknown Gym',
          gym_area: gym?.area || 'Unknown',
          latest_score: latestScores.get(b.id) ?? null,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  },

  async getSessions(boxerId: string): Promise<Record<string, unknown>[]> {
    const sessions = readJsonFile<LocalSession[]>('sessions.json');
    const scoreParts = readJsonFile<LocalScorePart[]>('score_parts.json');

    const spMap = new Map(scoreParts.map((sp) => [sp.session_id, sp]));

    return sessions
      .filter((s) => s.boxer_id === boxerId)
      .sort((a, b) => b.started_at.localeCompare(a.started_at))
      .slice(0, 50)
      .map((s) => {
        const sp = spMap.get(s.id);
        return {
          ...s,
          guard: sp?.guard ?? null,
          stance: sp?.stance ?? null,
          technique: sp?.technique ?? null,
          footwork: sp?.footwork ?? null,
          work_rate: sp?.work_rate ?? null,
        };
      });
  },

  async getLatestScores(): Promise<Array<{ boxer_id: string; latest_score: number }>> {
    const sessions = readJsonFile<LocalSession[]>('sessions.json');

    const latestByBoxer = new Map<string, { started_at: string; total_score: number }>();
    for (const s of sessions) {
      const existing = latestByBoxer.get(s.boxer_id);
      if (!existing || s.started_at > existing.started_at) {
        latestByBoxer.set(s.boxer_id, { started_at: s.started_at, total_score: s.total_score });
      }
    }

    return Array.from(latestByBoxer.entries()).map(([boxer_id, data]) => ({
      boxer_id,
      latest_score: data.total_score,
    }));
  },

  async saveRound(data: SaveRoundData): Promise<void> {
    // Append to local JSON files. Never writes to BigQuery.
    const sessions = readJsonFile<LocalSession[]>('sessions.json');
    sessions.push({
      id: data.sessionId,
      boxer_id: data.boxerId,
      started_at: data.startedAt,
      duration_sec: data.durationSec,
      punch_count: data.punchCount,
      total_score: data.totalScore,
      level: data.level,
    });
    writeJsonFile('sessions.json', sessions);

    const scoreParts = readJsonFile<LocalScorePart[]>('score_parts.json');
    scoreParts.push({
      id: `sp-${data.sessionId}`,
      session_id: data.sessionId,
      guard: data.parts.guard,
      stance: data.parts.stance,
      technique: data.parts.technique,
      footwork: data.parts.footwork,
      work_rate: data.parts.work_rate,
    });
    writeJsonFile('score_parts.json', scoreParts);

    if (data.events.length > 0) {
      const roundEvents = readJsonFile<LocalRoundEvent[]>('round_events.json');
      const newEvents = data.events.map((e, idx) => ({
        id: `evt-${data.sessionId}-${idx + 1}`,
        session_id: data.sessionId,
        ts_sec: e.ts,
        mistake_type: e.type,
        severity: e.severity,
      }));
      roundEvents.push(...newEvents);
      writeJsonFile('round_events.json', roundEvents);
    }

    console.log(`[RoundOne AI] Round ${data.sessionId} saved to local JSON files.`);
  },

  async runAskSql(_sql: string): Promise<Record<string, unknown>[]> {
    // Local mode: do not run SQL. Return clear message.
    throw new Error('Ask your data needs cloud mode.');
  },
};
