/**
 * BigQuery data store implementation.
 * Moved from server/src/services/bigquery.ts - no behaviour change.
 * Used when RUN_MODE=cloud.
 */

import { BigQuery } from '@google-cloud/bigquery';
import { DataStore, BoxerRow, SaveRoundData } from './types.js';

const bigquery = new BigQuery({
  projectId: process.env.GOOGLE_CLOUD_PROJECT || 'roundone-ai-1119',
});

const DATASET = 'roundone';

export const bigqueryStore: DataStore = {
  async getBoxers(): Promise<BoxerRow[]> {
    const query = `
      WITH latest_sessions AS (
        SELECT boxer_id, total_score
        FROM \`${DATASET}.sessions\`
        QUALIFY ROW_NUMBER() OVER (PARTITION BY boxer_id ORDER BY started_at DESC) = 1
      )
      SELECT 
        b.id,
        b.name,
        b.level,
        CAST(b.joined_date AS STRING) as joined_date,
        b.gym_id,
        g.name as gym_name,
        g.area as gym_area,
        ls.total_score as latest_score
      FROM \`${DATASET}.boxers\` b
      JOIN \`${DATASET}.gyms\` g ON b.gym_id = g.id
      LEFT JOIN latest_sessions ls ON ls.boxer_id = b.id
      ORDER BY b.name ASC;
    `;

    const [rows] = await bigquery.query({ query, location: 'US' });
    return rows as BoxerRow[];
  },

  async getSessions(boxerId: string): Promise<Record<string, unknown>[]> {
    const query = `
      SELECT s.*, p.guard, p.stance, p.technique, p.footwork, p.work_rate
      FROM \`${DATASET}.sessions\` s
      LEFT JOIN \`${DATASET}.score_parts\` p ON s.id = p.session_id
      WHERE s.boxer_id = @boxerId
      ORDER BY s.started_at DESC
      LIMIT 50;
    `;
    const [rows] = await bigquery.query({
      query,
      location: 'US',
      params: { boxerId },
    });
    return rows as Record<string, unknown>[];
  },

  async getLatestScores(): Promise<Array<{ boxer_id: string; latest_score: number }>> {
    const query = `
      SELECT boxer_id, total_score as latest_score
      FROM \`${DATASET}.sessions\`
      QUALIFY ROW_NUMBER() OVER (PARTITION BY boxer_id ORDER BY started_at DESC) = 1;
    `;
    const [rows] = await bigquery.query({ query, location: 'US' });
    return rows as Array<{ boxer_id: string; latest_score: number }>;
  },

  async saveRound(data: SaveRoundData): Promise<void> {
    const dataset = bigquery.dataset(DATASET);

    // 1. Insert session
    await dataset.table('sessions').insert([
      {
        id: data.sessionId,
        boxer_id: data.boxerId,
        started_at: data.startedAt,
        duration_sec: data.durationSec,
        punch_count: data.punchCount,
        total_score: data.totalScore,
        level: data.level,
      },
    ]);

    // 2. Insert score_parts
    await dataset.table('score_parts').insert([
      {
        id: `sp-${data.sessionId}`,
        session_id: data.sessionId,
        guard: data.parts.guard,
        stance: data.parts.stance,
        technique: data.parts.technique,
        footwork: data.parts.footwork,
        work_rate: data.parts.work_rate,
      },
    ]);

    // 3. Insert round_events if any
    if (data.events.length > 0) {
      const eventRows = data.events.map((e, idx) => ({
        id: `evt-${data.sessionId}-${idx + 1}`,
        session_id: data.sessionId,
        ts_sec: e.ts,
        mistake_type: e.type,
        severity: e.severity,
      }));
      await dataset.table('round_events').insert(eventRows);
    }
  },

  async runAskSql(sql: string): Promise<Record<string, unknown>[]> {
    const [rows] = await bigquery.query({
      query: sql,
      location: 'US',
      maximumBytesBilled: '104857600', // 100 MB cap
      maxResults: 50,
    });
    return rows as Record<string, unknown>[];
  },
};

// Re-export for backward compatibility with existing imports
export { bigquery };
export type { BoxerRow };
