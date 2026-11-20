import dotenv from 'dotenv';
dotenv.config();

import { computeScore } from '../server/src/scoring.js';
import { generateGeminiReview } from '../server/src/services/gemini.js';
import { saveRoundSession } from '../server/src/services/bigquery.js';

async function main() {
  console.log('[RoundOne AI] Testing local round review generation & BigQuery persistence...');

  const durationSec = 60;
  const punchCount = 54;
  const events = [
    { type: 'guard_drop' as const, severity: 'high' as const, ts: 14 },
    { type: 'elbow_flare' as const, severity: 'medium' as const, ts: 22 },
    { type: 'chin_up' as const, severity: 'high' as const, ts: 52 },
  ];

  // 1. Compute Score
  const scoreResult = computeScore(durationSec, punchCount, events);
  console.log('Deterministic Score:', scoreResult);

  // 2. Generate Gemini review
  const review = await generateGeminiReview(punchCount, durationSec, events, 'en');
  console.log('Gemini Coaching Review:', JSON.stringify(review, null, 2));

  // 3. Save to BigQuery
  const sessionId = `sess-live-test-${Date.now()}`;
  await saveRoundSession({
    sessionId,
    boxerId: 'boxer-1',
    startedAt: new Date().toISOString(),
    durationSec,
    punchCount,
    totalScore: scoreResult.total_score,
    level: scoreResult.level,
    parts: scoreResult.parts,
    events,
  });
  console.log(`Saved session ${sessionId} to BigQuery roundone.sessions successfully!`);
}

main().catch((err) => {
  console.error('Error testing local review:', err);
  process.exit(1);
});
