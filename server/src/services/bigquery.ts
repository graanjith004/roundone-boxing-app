/**
 * BigQuery service - backward compatibility shim.
 * The actual BigQuery store logic has moved to server/src/data/bigqueryStore.ts.
 * This file re-exports from there to avoid breaking existing imports.
 */

import { bigquery, BoxerRow } from '../data/bigqueryStore.js';
import { store } from '../data/index.js';

export { bigquery, BoxerRow };

// Backward-compatible wrappers that delegate to the store
export async function getBoxersWithLatestScore(): Promise<BoxerRow[]> {
  return store.getBoxers();
}

export async function saveRoundSession(data: {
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
}): Promise<void> {
  return store.saveRound(data);
}
