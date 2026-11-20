import { BigQuery } from '@google-cloud/bigquery';

export const bigquery = new BigQuery({
  projectId: process.env.GOOGLE_CLOUD_PROJECT || 'roundone-ai-1119',
});

const DATASET = 'roundone';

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

export async function getBoxersWithLatestScore(): Promise<BoxerRow[]> {
  const query = `
    SELECT 
      b.id,
      b.name,
      b.level,
      CAST(b.joined_date AS STRING) as joined_date,
      b.gym_id,
      g.name as gym_name,
      g.area as gym_area,
      (
        SELECT s.total_score 
        FROM \`${DATASET}.sessions\` s 
        WHERE s.boxer_id = b.id 
        ORDER BY s.started_at DESC 
        LIMIT 1
      ) as latest_score
    FROM \`${DATASET}.boxers\` b
    JOIN \`${DATASET}.gyms\` g ON b.gym_id = g.id
    ORDER BY b.name ASC;
  `;

  const [rows] = await bigquery.query({
    query,
    location: 'US',
  });

  return rows as BoxerRow[];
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
}
