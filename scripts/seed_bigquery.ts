import { BigQuery } from '@google-cloud/bigquery';
import dotenv from 'dotenv';

dotenv.config();

const bigquery = new BigQuery({
  projectId: 'roundone-ai-1119',
});

const DATASET_ID = 'roundone';

async function main() {
  console.log(`[RoundOne AI] Initializing BigQuery dataset: ${DATASET_ID}`);

  // 1. Create Tables DDL
  const ddlStatements = [
    `CREATE TABLE IF NOT EXISTS \`${DATASET_ID}.gyms\` (
      id STRING,
      name STRING,
      area STRING
    );`,
    `CREATE TABLE IF NOT EXISTS \`${DATASET_ID}.boxers\` (
      id STRING,
      gym_id STRING,
      name STRING,
      level STRING,
      joined_date DATE
    );`,
    `CREATE TABLE IF NOT EXISTS \`${DATASET_ID}.sessions\` (
      id STRING,
      boxer_id STRING,
      started_at TIMESTAMP,
      duration_sec INT64,
      punch_count INT64,
      total_score INT64,
      level STRING
    );`,
    `CREATE TABLE IF NOT EXISTS \`${DATASET_ID}.round_events\` (
      id STRING,
      session_id STRING,
      ts_sec INT64,
      mistake_type STRING,
      severity STRING
    );`,
    `CREATE TABLE IF NOT EXISTS \`${DATASET_ID}.score_parts\` (
      id STRING,
      session_id STRING,
      guard INT64,
      stance INT64,
      technique INT64,
      footwork INT64,
      work_rate INT64
    );`,
    `CREATE TABLE IF NOT EXISTS \`${DATASET_ID}.drills\` (
      id STRING,
      mistake_type STRING,
      name STRING,
      reps STRING,
      rest_sec INT64,
      description STRING
    );`
  ];

  for (const ddl of ddlStatements) {
    console.log(`Executing DDL...`);
    await bigquery.query({ query: ddl, location: 'US' });
  }
  console.log('All 6 tables created / verified.');

  // Check if data already seeded
  const [sessionCountRows] = await bigquery.query({
    query: `SELECT COUNT(*) as count FROM \`${DATASET_ID}.sessions\``,
    location: 'US',
  });
  const currentCount = Number(sessionCountRows[0].count);
  if (currentCount >= 2500) {
    console.log(`Dataset already populated with ${currentCount} sessions.`);
    await printCounts();
    return;
  }

  // 2. Gyms Data (3 Chennai gyms)
  const gyms = [
    { id: 'gym-1', name: 'Madras Boxing Club', area: 'Mylapore' },
    { id: 'gym-2', name: 'Marina Warriors', area: 'Santhome' },
    { id: 'gym-3', name: 'Anna Nagar Punchers', area: 'Anna Nagar' },
  ];

  // 3. 15 Drills (3 per mistake type)
  const drills = [
    { id: 'drill-1', mistake_type: 'guard_drop', name: 'Tennis Ball Chin Squeeze', reps: '3 sets x 30 jabs', rest_sec: 30, description: 'Hold a tennis ball between cheek and chin while throwing jabs.' },
    { id: 'drill-2', mistake_type: 'guard_drop', name: 'Touch Cheek Reset Drill', reps: '4 rounds x 60s', rest_sec: 45, description: 'Touch thumb to cheekbone after every single punch before throwing again.' },
    { id: 'drill-3', mistake_type: 'guard_drop', name: 'Slip Rope Guard Anchor', reps: '3 sets x 20 slips', rest_sec: 30, description: 'Maintain high earmuff guard while moving under horizontal slip cord.' },

    { id: 'drill-4', mistake_type: 'elbow_flare', name: 'Wall Shadowboxing', reps: '4 sets x 20 crosses', rest_sec: 45, description: 'Shadowbox with rear elbow 2 inches from a wall to eliminate flaring.' },
    { id: 'drill-5', mistake_type: 'elbow_flare', name: 'Band Resistance Straight Punch', reps: '3 sets x 25 reps', rest_sec: 30, description: 'Use light resistance band around elbows to enforce compact punch channels.' },
    { id: 'drill-6', mistake_type: 'elbow_flare', name: 'Cardboard Underarm Pinch', reps: '3 rounds x 60s', rest_sec: 45, description: 'Pinch folded cardboard in armpit during jab-cross sequences.' },

    { id: 'drill-7', mistake_type: 'stance_width', name: 'Agility Ladder Stance Bounds', reps: '5 passes through ladder', rest_sec: 30, description: 'Maintain 1.5x shoulder width spacing inside ladder rungs.' },
    { id: 'drill-8', mistake_type: 'stance_width', name: 'Resistance Band Ankle Walks', reps: '3 sets x 20 steps', rest_sec: 45, description: 'Strap mini-band above ankles; walk forward and lateral in fighting stance.' },
    { id: 'drill-9', mistake_type: 'stance_width', name: 'Chalk Line Pivot Drill', reps: '4 rounds x 60s', rest_sec: 30, description: 'Straddle a 45-degree chalk line; maintain exact front/rear foot separation.' },

    { id: 'drill-10', mistake_type: 'no_hip_turn', name: 'Rotational Medicine Ball Slam', reps: '4 sets x 15 reps', rest_sec: 45, description: 'Pivot rear foot and drive hips to slam ball into wall on cross motion.' },
    { id: 'drill-11', mistake_type: 'no_hip_turn', name: 'Broomstick Torso Rotation', reps: '3 sets x 30 reps', rest_sec: 30, description: 'Place broomstick behind neck on shoulders; practice full 90-degree hip turns.' },
    { id: 'drill-12', mistake_type: 'no_hip_turn', name: 'Rear Heel Lift Snap', reps: '4 sets x 20 reps', rest_sec: 30, description: 'Lift rear heel and point knee inwards to engage kinetic chain on right hand.' },

    { id: 'drill-13', mistake_type: 'chin_up', name: 'Collarbone Card Pin', reps: '3 rounds x 60s', rest_sec: 30, description: 'Pin a folded playing card between chin and collarbone during shadowboxing.' },
    { id: 'drill-14', mistake_type: 'chin_up', name: 'Eyebrow Browline Eyetrack', reps: '4 sets x 30s checks', rest_sec: 30, description: 'Always look up through eyebrows at partner forehead with chin tucked.' },
    { id: 'drill-15', mistake_type: 'chin_up', name: 'Tuck & Weave Combos', reps: '3 sets x 20 combos', rest_sec: 45, description: 'Duck under coach noodles while keeping chin locked into chest notch.' },
  ];

  // 4. 40 Fictional Boxers across 3 gyms
  const boxerNames = [
    'Karthik Raja', 'Siva Shankar', 'Arun Kumar', 'Priya Sundaram', 'Dinesh Balan',
    'Manoj Prabhakar', 'Vijay Sethu', 'Anitha Raman', 'Suresh Ganesan', 'Divya Krishnan',
    'Rajesh Kannan', 'Goutham Raj', 'Kavitha Murugan', 'Saravanan Velu', 'Meenakshi Iyer',
    'Bala Subramanian', 'Deepak Chandran', 'Naveen Kumar', 'Swetha Sridhar', 'Ramesh Aravind',
    'Harish Narayanan', 'Aravind Swamy', 'Preethi Venkat', 'Vignesh Shivan', 'Shankar Mahadevan',
    'Ashwin Ravichandran', 'Keerthi Suresh', 'Surya Prakash', 'Madhan Karky', 'Rohit Nathan',
    'Akash Murali', 'Nandhini Devi', 'Praveen Gandhi', 'Kamal Hassan', 'Ajith Pandian',
    'Vikram Prabhu', 'Dhanush Raja', 'Simbu Devan', 'Arya Sekar', 'Gokul Krishna'
  ];

  const levels = ['Beginner', 'Developing', 'Intermediate', 'Sparring-ready'];
  const boxers = boxerNames.map((name, i) => {
    const gymId = gyms[i % 3].id;
    // Vary initial levels
    const levelIndex = i < 15 ? 0 : (i < 28 ? 1 : (i < 36 ? 2 : 3));
    const joinedDaysAgo = 60 + Math.floor(Math.random() * 120);
    const joinedDate = new Date(Date.now() - joinedDaysAgo * 86400000).toISOString().split('T')[0];
    return {
      id: `boxer-${i + 1}`,
      gym_id: gymId,
      name,
      level: levels[levelIndex],
      joined_date: joinedDate,
    };
  });

  // 5. Generate ~3,000 Sessions over 8 weeks
  console.log('Generating ~3,000 synthetic sessions across 8 weeks...');
  const sessions: any[] = [];
  const scorePartsList: any[] = [];
  const roundEvents: any[] = [];

  const now = Date.now();
  let sessionIndex = 1;
  let eventIndex = 1;

  for (const boxer of boxers) {
    // Each boxer has 70 to 80 sessions over 56 days
    const numSessions = 72 + Math.floor(Math.random() * 8); // ~75 * 40 = 3000 sessions
    const isBeginner = boxer.level === 'Beginner';
    const isAnnaNagar = boxer.gym_id === 'gym-3'; // Weaker on stance

    for (let s = 0; s < numSessions; s++) {
      // Days ago from 0 (today) to 56 (8 weeks ago)
      const dayOffset = (numSessions - 1 - s) * (56 / numSessions) + (Math.random() * 0.5 - 0.25);
      const sessionDate = new Date(now - Math.max(0, dayOffset) * 86400000);
      const weekNumber = Math.min(8, Math.max(1, Math.floor((56 - dayOffset) / 7) + 1));

      // Progression over weeks: base score goes up
      const progressBonus = (weekNumber - 1) * 2.6; // +18 pts by week 8
      const boxerBase = isBeginner ? 52 : (boxer.level === 'Developing' ? 62 : (boxer.level === 'Intermediate' ? 74 : 85));
      const variation = (Math.random() * 8 - 4);

      // Score components (each /20)
      let guard = Math.min(20, Math.max(8, Math.round((boxerBase / 5) + (progressBonus / 5) + (Math.random() * 2 - 1))));
      let stance = Math.min(20, Math.max(8, Math.round((boxerBase / 5) + (progressBonus / 5) + (Math.random() * 2 - 1))));
      let technique = Math.min(20, Math.max(8, Math.round((boxerBase / 5) + (progressBonus / 5) + (Math.random() * 2 - 1))));
      let footwork = Math.min(20, Math.max(8, Math.round((boxerBase / 5) + (progressBonus / 5) + (Math.random() * 2 - 1))));
      let workRate = Math.min(20, Math.max(8, Math.round((boxerBase / 5) + (progressBonus / 5) + (Math.random() * 2 - 1))));

      // Characteristic traits:
      // 1. Beginners drop their guard most:
      if (isBeginner) {
        guard = Math.max(6, guard - 4);
      }
      // 2. Gym-3 (Anna Nagar) is weaker on stance:
      if (isAnnaNagar) {
        stance = Math.max(6, stance - 3);
      }

      const totalScore = Math.min(100, Math.max(40, guard + stance + technique + footwork + workRate));
      const currentLevel = totalScore >= 88 ? 'Sparring-ready' : (totalScore >= 75 ? 'Intermediate' : (totalScore >= 62 ? 'Developing' : 'Beginner'));
      const punchCount = Math.floor(40 + (totalScore * 0.35) + Math.random() * 10);

      const sessionId = `sess-${sessionIndex++}`;

      sessions.push({
        id: sessionId,
        boxer_id: boxer.id,
        started_at: sessionDate.toISOString(),
        duration_sec: 60,
        punch_count: punchCount,
        total_score: totalScore,
        level: currentLevel,
      });

      scorePartsList.push({
        id: `sp-${sessionId}`,
        session_id: sessionId,
        guard,
        stance,
        technique,
        footwork,
        work_rate: workRate,
      });

      // Generate round events based on mistakes
      // Guard drop events (especially beginners)
      if (guard < 16) {
        const dropCount = isBeginner ? 3 : (guard < 12 ? 2 : 1);
        for (let e = 0; e < dropCount; e++) {
          roundEvents.push({
            id: `evt-${eventIndex++}`,
            session_id: sessionId,
            ts_sec: Math.floor(8 + Math.random() * 45),
            mistake_type: 'guard_drop',
            severity: guard < 11 ? 'high' : 'medium',
          });
        }
      }

      // Stance width events (especially Anna Nagar)
      if (stance < 15) {
        roundEvents.push({
          id: `evt-${eventIndex++}`,
          session_id: sessionId,
          ts_sec: Math.floor(10 + Math.random() * 40),
          mistake_type: 'stance_width',
          severity: stance < 11 ? 'high' : 'medium',
        });
      }

      // Elbow flare occasionally
      if (technique < 15 && Math.random() > 0.4) {
        roundEvents.push({
          id: `evt-${eventIndex++}`,
          session_id: sessionId,
          ts_sec: Math.floor(15 + Math.random() * 35),
          mistake_type: 'elbow_flare',
          severity: 'medium',
        });
      }

      // Hip turn occasionally
      if (technique < 16 && Math.random() > 0.5) {
        roundEvents.push({
          id: `evt-${eventIndex++}`,
          session_id: sessionId,
          ts_sec: Math.floor(20 + Math.random() * 30),
          mistake_type: 'no_hip_turn',
          severity: 'medium',
        });
      }

      // Chin up in last 20 seconds
      if (workRate < 14 || Math.random() > 0.6) {
        roundEvents.push({
          id: `evt-${eventIndex++}`,
          session_id: sessionId,
          ts_sec: Math.floor(40 + Math.random() * 18),
          mistake_type: 'chin_up',
          severity: 'high',
        });
      }
    }
  }

  console.log(`Generated ${sessions.length} sessions, ${scorePartsList.length} score parts, ${roundEvents.length} round events.`);

  // Insert data in batches
  await insertBatch('gyms', gyms);
  await insertBatch('drills', drills);
  await insertBatch('boxers', boxers);
  await insertBatch('sessions', sessions);
  await insertBatch('score_parts', scorePartsList);
  await insertBatch('round_events', roundEvents);

  console.log('Ingestion finished.');
  await printCounts();
}

async function insertBatch(tableName: string, rows: any[]) {
  console.log(`Inserting ${rows.length} rows into ${tableName}...`);
  const table = bigquery.dataset(DATASET_ID).table(tableName);
  const CHUNK_SIZE = 500;
  for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
    const chunk = rows.slice(i, i + CHUNK_SIZE);
    await table.insert(chunk);
  }
  console.log(`Completed ${tableName}.`);
}

async function printCounts() {
  const tables = ['gyms', 'boxers', 'drills', 'sessions', 'score_parts', 'round_events'];
  console.log('\n--- BigQuery Row Counts in roundone-ai-1119.roundone ---');
  for (const t of tables) {
    const [res] = await bigquery.query({
      query: `SELECT COUNT(*) as cnt FROM \`${DATASET_ID}.${t}\``,
      location: 'US',
    });
    console.log(`Table ${t.padEnd(14)}: ${res[0].cnt} rows`);
  }
}

main().catch((err) => {
  console.error('Fatal error during BigQuery seeding:', err);
  process.exit(1);
});
