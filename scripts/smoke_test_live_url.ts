const BASE_URL = process.env.LIVE_URL || 'https://roundone-31525195783.asia-south1.run.app';

async function runSmokeTests() {
  console.log(`[RoundOne AI] Smoke-testing Live URL: ${BASE_URL}\n`);
  const results: Record<string, { status: number; ok: boolean; summary: string }> = {};

  // 1. GET /api/health
  try {
    const res = await fetch(`${BASE_URL}/api/health`);
    const json = await res.json();
    results['GET /api/health'] = {
      status: res.status,
      ok: res.ok && json.status === 'ok',
      summary: `service: ${json.service}, env: ${json.env}`,
    };
  } catch (err: any) {
    results['GET /api/health'] = { status: 500, ok: false, summary: err.message };
  }

  // 2. GET /api/boxers
  try {
    const res = await fetch(`${BASE_URL}/api/boxers`);
    const json = await res.json();
    results['GET /api/boxers'] = {
      status: res.status,
      ok: res.ok && Array.isArray(json) && json.length > 0,
      summary: `retrieved ${json.length} boxers, first: ${json[0]?.name} (${json[0]?.gym_name})`,
    };
  } catch (err: any) {
    results['GET /api/boxers'] = { status: 500, ok: false, summary: err.message };
  }

  // 3. POST /api/review
  try {
    const res = await fetch(`${BASE_URL}/api/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        durationSec: 60,
        punchCount: 55,
        events: [
          { type: 'guard_drop', severity: 'high', ts: 14 },
          { type: 'elbow_flare', severity: 'medium', ts: 22 },
        ],
        language: 'en',
      }),
    });
    const json = await res.json();
    results['POST /api/review'] = {
      status: res.status,
      ok: res.ok && json.total_score > 0 && Array.isArray(json.top_fixes),
      summary: `score: ${json.total_score}/100, level: ${json.level}, top fixes: ${json.top_fixes?.length}`,
    };
  } catch (err: any) {
    results['POST /api/review'] = { status: 500, ok: false, summary: err.message };
  }

  // 4. POST /api/ask
  try {
    const res = await fetch(`${BASE_URL}/api/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        question: 'most common mistake this week and in which gym',
      }),
    });
    const json = await res.json();
    results['POST /api/ask'] = {
      status: res.status,
      ok: res.ok && !!json.answer && Array.isArray(json.rows),
      summary: `answer: "${json.answer?.slice(0, 80)}...", rows: ${json.rows?.length}`,
    };
  } catch (err: any) {
    results['POST /api/ask'] = { status: 500, ok: false, summary: err.message };
  }

  console.log('--- Live Smoke Test Results ---');
  let allPassed = true;
  for (const [endpoint, r] of Object.entries(results)) {
    console.log(`[${r.ok ? 'PASS' : 'FAIL'}] ${endpoint} (HTTP ${r.status}) -> ${r.summary}`);
    if (!r.ok) allPassed = false;
  }

  if (!allPassed) {
    console.error('\nOne or more live smoke tests failed.');
    process.exit(1);
  } else {
    console.log('\nAll 4 live endpoints passed successfully!');
  }
}

runSmokeTests();
