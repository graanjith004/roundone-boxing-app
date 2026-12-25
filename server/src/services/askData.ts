/**
 * RoundOne AI - Ask Your Data (Text-to-SQL Analytics)
 * Updated to use the data store abstraction.
 * In local mode, returns saved demo answers from docs/DEMO.md.
 */

import { store, RUN_MODE } from '../data/index.js';
import { reserveAiCall } from './aiGuard.js';
import { callGemini, errorName } from './geminiClient.js';

const PROJECT_ID = process.env.GOOGLE_CLOUD_PROJECT || 'roundone-ai-1119';
const DATASET = 'roundone';

const SCHEMAS_PROMPT = `
You are an expert BigQuery SQL engineer for RoundOne AI boxing analytics.
Database: \`${PROJECT_ID}.${DATASET}\`

Tables:
- \`${PROJECT_ID}.${DATASET}.gyms\` (id STRING, name STRING, area STRING)
- \`${PROJECT_ID}.${DATASET}.boxers\` (id STRING, gym_id STRING, name STRING, level STRING, joined_date DATE)
- \`${PROJECT_ID}.${DATASET}.sessions\` (id STRING, boxer_id STRING, started_at TIMESTAMP, duration_sec INT64, punch_count INT64, total_score INT64, level STRING)
- \`${PROJECT_ID}.${DATASET}.round_events\` (id STRING, session_id STRING, ts_sec INT64, mistake_type STRING, severity STRING)
- \`${PROJECT_ID}.${DATASET}.score_parts\` (id STRING, session_id STRING, guard INT64, stance INT64, technique INT64, footwork INT64, work_rate INT64)
- \`${PROJECT_ID}.${DATASET}.drills\` (id STRING, mistake_type STRING, name STRING, reps STRING, rest_sec INT64, description STRING)

Mistake types: 'guard_drop', 'elbow_flare', 'stance_width', 'no_hip_turn', 'chin_up'.

Rules:
1. Generate strictly ONE single BigQuery Standard SQL SELECT statement.
2. Never output markdown code blocks (\`\`\`sql), commentary, or semicolons.
3. Absolutely NO DROP, DELETE, INSERT, UPDATE, ALTER, TRUNCATE, or DDL/DML.
4. Always include LIMIT 50 or less.
5. Always use full table path: \`${PROJECT_ID}.${DATASET}.<table_name>\`.
`;

// Deterministic SQL queries for the 5 key demo questions
const CANNED_QUERIES: Record<string, string> = {
  'most common mistake this week and in which gym': `
    SELECT 
      g.name as gym_name,
      e.mistake_type,
      COUNT(*) as incident_count
    FROM \`${PROJECT_ID}.${DATASET}.round_events\` e
    JOIN \`${PROJECT_ID}.${DATASET}.sessions\` s ON e.session_id = s.id
    JOIN \`${PROJECT_ID}.${DATASET}.boxers\` b ON s.boxer_id = b.id
    JOIN \`${PROJECT_ID}.${DATASET}.gyms\` g ON b.gym_id = g.id
    WHERE s.started_at >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 7 DAY)
    GROUP BY 1, 2
    ORDER BY incident_count DESC
    LIMIT 5;
  `,
  'top 5 boxers by guard improvement': `
    WITH first_scores AS (
      SELECT boxer_id, AVG(guard) as initial_guard
      FROM \`${PROJECT_ID}.${DATASET}.sessions\` s
      JOIN \`${PROJECT_ID}.${DATASET}.score_parts\` p ON s.id = p.session_id
      WHERE s.started_at <= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 35 DAY)
      GROUP BY boxer_id
    ),
    latest_scores AS (
      SELECT boxer_id, AVG(guard) as current_guard
      FROM \`${PROJECT_ID}.${DATASET}.sessions\` s
      JOIN \`${PROJECT_ID}.${DATASET}.score_parts\` p ON s.id = p.session_id
      WHERE s.started_at >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 14 DAY)
      GROUP BY boxer_id
    )
    SELECT 
      b.name as boxer_name,
      b.level,
      ROUND(f.initial_guard, 1) as start_guard,
      ROUND(l.current_guard, 1) as end_guard,
      ROUND(l.current_guard - f.initial_guard, 1) as guard_gain
    FROM \`${PROJECT_ID}.${DATASET}.boxers\` b
    JOIN first_scores f ON b.id = f.boxer_id
    JOIN latest_scores l ON b.id = l.boxer_id
    ORDER BY guard_gain DESC
    LIMIT 5;
  `,
  'which gym needs the most stance work': `
    SELECT 
      g.name as gym_name,
      g.area,
      ROUND(AVG(p.stance), 1) as avg_stance_score,
      COUNT(DISTINCT s.id) as total_sessions
    FROM \`${PROJECT_ID}.${DATASET}.gyms\` g
    JOIN \`${PROJECT_ID}.${DATASET}.boxers\` b ON g.id = b.gym_id
    JOIN \`${PROJECT_ID}.${DATASET}.sessions\` s ON b.id = s.boxer_id
    JOIN \`${PROJECT_ID}.${DATASET}.score_parts\` p ON s.id = p.session_id
    GROUP BY 1, 2
    ORDER BY avg_stance_score ASC
    LIMIT 3;
  `,
  'average score by level': `
    SELECT 
      level,
      ROUND(AVG(total_score), 1) as avg_score,
      ROUND(AVG(punch_count), 0) as avg_punches,
      COUNT(*) as total_rounds
    FROM \`${PROJECT_ID}.${DATASET}.sessions\`
    GROUP BY level
    ORDER BY avg_score DESC;
  `,
  'average total score per week for the last 8 weeks': `
    SELECT 
      DATE_TRUNC(DATE(started_at), WEEK(MONDAY)) as training_week,
      ROUND(AVG(total_score), 1) as weekly_avg_score,
      COUNT(*) as rounds_recorded
    FROM \`${PROJECT_ID}.${DATASET}.sessions\`
    WHERE started_at >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 56 DAY)
    GROUP BY training_week
    ORDER BY training_week ASC;
  `,
};

// Saved demo answers for local mode (from docs/DEMO.md)
export const CANNED_ANSWERS: Record<string, { answer: string; sql: string; rows: Record<string, unknown>[] }> = {
  'most common mistake this week and in which gym': {
    answer: 'The most frequent fault detected this week is guard_drop with 166 incidents recorded at Madras Boxing Club.',
    sql: CANNED_QUERIES['most common mistake this week and in which gym'].trim(),
    rows: [
      { gym_name: 'Madras Boxing Club', mistake_type: 'guard_drop', incident_count: 166 },
      { gym_name: 'Marina Warriors', mistake_type: 'guard_drop', incident_count: 152 },
      { gym_name: 'Anna Nagar Punchers', mistake_type: 'guard_drop', incident_count: 152 },
      { gym_name: 'Anna Nagar Punchers', mistake_type: 'stance_width', incident_count: 88 },
      { gym_name: 'Anna Nagar Punchers', mistake_type: 'chin_up', incident_count: 69 },
    ],
  },
  'top 5 boxers by guard improvement': {
    answer: 'Top 5 boxers showing highest guard discipline gains over 8 weeks: Karthik Raja (+3.6 pts), Keerthi Suresh (+3.4 pts), Manoj Prabhakar (+3.3 pts), Harish Narayanan (+3.2 pts), Kavitha Murugan (+3.2 pts).',
    sql: CANNED_QUERIES['top 5 boxers by guard improvement'].trim(),
    rows: [
      { boxer_name: 'Karthik Raja', level: 'Beginner', start_guard: 6.8, end_guard: 10.3, guard_gain: 3.6 },
      { boxer_name: 'Keerthi Suresh', level: 'Developing', start_guard: 12.7, end_guard: 16.1, guard_gain: 3.4 },
      { boxer_name: 'Manoj Prabhakar', level: 'Beginner', start_guard: 6.7, end_guard: 10, guard_gain: 3.3 },
      { boxer_name: 'Harish Narayanan', level: 'Developing', start_guard: 12.7, end_guard: 15.9, guard_gain: 3.2 },
      { boxer_name: 'Kavitha Murugan', level: 'Beginner', start_guard: 6.9, end_guard: 10.1, guard_gain: 3.2 },
    ],
  },
  'which gym needs the most stance work': {
    answer: 'Anna Nagar Punchers (Anna Nagar) recorded the lowest average stance score of 11.4/20 across 985 rounds. Priority: stance width drills.',
    sql: CANNED_QUERIES['which gym needs the most stance work'].trim(),
    rows: [
      { gym_name: 'Anna Nagar Punchers', area: 'Anna Nagar', avg_stance_score: 11.4, total_sessions: 985 },
      { gym_name: 'Madras Boxing Club', area: 'Mylapore', avg_stance_score: 14.4, total_sessions: 1068 },
      { gym_name: 'Marina Warriors', area: 'Santhome', avg_stance_score: 14.4, total_sessions: 967 },
    ],
  },
  'average score by level': {
    answer: 'Average score distribution by level: Sparring-ready: 93.2/100 (77 punches) | Intermediate: 80.2/100 (72 punches) | Developing: 67.4/100 (68 punches) | Beginner: 54.1/100 (64 punches).',
    sql: CANNED_QUERIES['average score by level'].trim(),
    rows: [
      { level: 'Sparring-ready', avg_score: 93.2, avg_punches: 77, total_rounds: 379 },
      { level: 'Intermediate', avg_score: 80.2, avg_punches: 72, total_rounds: 736 },
      { level: 'Developing', avg_score: 67.4, avg_punches: 68, total_rounds: 971 },
      { level: 'Beginner', avg_score: 54.1, avg_punches: 64, total_rounds: 934 },
    ],
  },
  'average total score per week for the last 8 weeks': {
    answer: 'Fleet average score advanced from 60.7/100 in Week 1 to 78.4/100 in Week 8, showing consistent technical form progression.',
    sql: CANNED_QUERIES['average total score per week for the last 8 weeks'].trim(),
    rows: [
      { training_week: '2026-09-21', weekly_avg_score: 60.7, rounds_recorded: 142 },
      { training_week: '2026-09-28', weekly_avg_score: 61.6, rounds_recorded: 377 },
      { training_week: '2026-10-05', weekly_avg_score: 64.1, rounds_recorded: 371 },
      { training_week: '2026-10-12', weekly_avg_score: 66.8, rounds_recorded: 381 },
      { training_week: '2026-10-19', weekly_avg_score: 69.3, rounds_recorded: 379 },
    ],
  },
};

function matchCannedQuery(question: string): string | null {
  const q = question.toLowerCase();
  for (const [key, sql] of Object.entries(CANNED_QUERIES)) {
    if (q.includes(key) || key.split(' ').every((word) => q.includes(word))) {
      return sql.trim();
    }
  }
  return null;
}

function matchCannedAnswer(question: string): { answer: string; sql: string; rows: Record<string, unknown>[] } | null {
  const q = question.toLowerCase();
  for (const [key, result] of Object.entries(CANNED_ANSWERS)) {
    if (q.includes(key) || key.split(' ').every((word) => q.includes(word))) {
      return result;
    }
  }
  return null;
}

export function validateSingleSelect(sql: string): boolean {
  const cleaned = sql.trim().replace(/\s+/g, ' ');
  // Must start with SELECT or WITH
  if (!/^(SELECT|WITH)\b/i.test(cleaned)) return false;
  // Must NOT contain destructive or DDL/DML keywords
  if (/\b(DROP|DELETE|TRUNCATE|ALTER|INSERT|UPDATE|CREATE|MERGE|EXEC|GRANT|REVOKE)\b/i.test(cleaned)) {
    return false;
  }
  // Must not have statement chaining
  const statements = cleaned.split(';').map((s) => s.trim()).filter(Boolean);
  if (statements.length > 1) return false;

  return true;
}

export async function askYourData(question: string, authHeader?: string): Promise<{
  answer: string;
  sql: string;
  rows: Record<string, unknown>[];
}> {
  // In local mode: return canned answers for demo questions,
  // or a clear message for other questions.
  if (RUN_MODE === 'local') {
    const canned = matchCannedAnswer(question);
    if (canned) {
      return canned;
    }
    return {
      answer: 'Ask your data needs cloud mode. Switch to RUN_MODE=cloud with billing enabled to run live BigQuery queries.',
      sql: '',
      rows: [],
    };
  }

  // Cloud mode: generate and run SQL
  let sqlToRun = matchCannedQuery(question);

  if (!sqlToRun) {
    // Same age gate and caps as round reviews. If denied, the default query below is used.
    if (process.env.GEMINI_API_KEY && (await reserveAiCall(authHeader, null)).status === 'allowed') {
      try {
        const prompt = `${SCHEMAS_PROMPT}\n\nUser Question: "${question}"\nWrite the BigQuery SQL:`;
        let generated = (await callGemini('ask', prompt, false)).trim();
        generated = generated.replace(/^```(sql)?/i, '').replace(/```$/g, '').trim();

        if (validateSingleSelect(generated)) {
          sqlToRun = generated;
        }
      } catch (err) {
        console.warn(`[RoundOne AI] Gemini text-to-sql failed (${errorName(err)}), falling back.`);
      }
    }
  }

  if (!sqlToRun) {
    // Default safe analytical query
    sqlToRun = CANNED_QUERIES['average score by level'].trim();
  }

  // Safety enforcement
  if (!validateSingleSelect(sqlToRun)) {
    throw new Error('Rejected: Generated SQL is not a safe single SELECT query.');
  }

  // Run query via store
  const rows = await store.runAskSql(sqlToRun);

  // Synthesize executive answer
  const answer = synthesizeAnswer(question, rows);

  return {
    answer,
    sql: sqlToRun,
    rows: rows as Record<string, unknown>[],
  };
}

function synthesizeAnswer(question: string, rows: any[]): string {
  if (!rows || rows.length === 0) {
    return 'No matching records found in the RoundOne database.';
  }

  const q = question.toLowerCase();
  if (q.includes('mistake') && q.includes('gym')) {
    const top = rows[0];
    return `The most frequent fault detected this week is ${top.mistake_type} with ${top.incident_count} incidents recorded at ${top.gym_name}.`;
  }

  if (q.includes('guard improvement')) {
    const names = rows.map((r: any) => `${r.boxer_name} (+${r.guard_gain} pts)`).join(', ');
    return `Top 5 boxers showing highest guard discipline gains over 8 weeks: ${names}.`;
  }

  if (q.includes('stance work')) {
    const weakest = rows[0];
    return `${weakest.gym_name} (${weakest.area}) recorded the lowest average stance score of ${weakest.avg_stance_score}/20 across ${weakest.total_sessions} rounds. Priority: stance width drills.`;
  }

  if (q.includes('level')) {
    const breakdown = rows.map((r: any) => `${r.level}: ${r.avg_score}/100 (${r.avg_punches} punches)`).join(' | ');
    return `Average score distribution by level: ${breakdown}.`;
  }

  if (q.includes('week') || q.includes('trend')) {
    const start = rows[0]?.weekly_avg_score;
    const end = rows[rows.length - 1]?.weekly_avg_score;
    return `Fleet average score advanced from ${start}/100 in Week 1 to ${end}/100 in Week 8, showing consistent technical form progression.`;
  }

  return `Analysis completed across ${rows.length} BigQuery telemetry rows. First result: ${JSON.stringify(rows[0])}.`;
}
