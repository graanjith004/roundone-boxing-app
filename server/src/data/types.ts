/**
 * Data layer types for RoundOne AI.
 * Shared interface between local and BigQuery stores.
 */

export interface BoxerRow {
  id: string;
  name: string;
  level: string;
  joined_date: string;
  gym_id: string;
  gym_name: string;
  gym_area: string;
  latest_score: number | null;
}

export interface SaveRoundData {
  sessionId: string;
  boxerId: string;
  startedAt: string;
  durationSec: number;
  punchCount: number;
  totalScore: number;
  level: string;
  parts: {
    guard: number;
    stance: number;
    technique: number;
    footwork: number;
    work_rate: number;
  };
  events: Array<{
    type: string;
    ts: number;
    severity: string;
  }>;
}

export interface AskResult {
  answer: string;
  sql: string;
  rows: Record<string, unknown>[];
}

export type RunMode = 'local' | 'cloud';

/**
 * DataStore interface - single abstraction for data access.
 * Two implementations: bigqueryStore (cloud) and localStore (local).
 */
export interface DataStore {
  getBoxers(): Promise<BoxerRow[]>;
  getSessions(boxerId: string): Promise<Record<string, unknown>[]>;
  getLatestScores(): Promise<Array<{ boxer_id: string; latest_score: number }>>;
  saveRound(round: SaveRoundData): Promise<void>;
  runAskSql(sql: string): Promise<Record<string, unknown>[]>;
}
