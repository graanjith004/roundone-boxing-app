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
