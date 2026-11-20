/**
 * RoundOne AI - Local Synthetic Data Generator
 * Generates data/local/*.json with the same schema as BigQuery tables.
 * Run with: npx tsx scripts/generate-local-data.ts
 *
 * All records are marked as synthetic.
 * Produces: gyms (3), boxers (40), drills (15), sessions (~3000), score_parts, round_events
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '../data/local');

// Ensure output directory exists
fs.mkdirSync(DATA_DIR, { recursive: true });

// --- Deterministic seed for reproducibility ---
let seed = 42;
function seededRandom(): number {
  seed = (seed * 1664525 + 1013904223) & 0x7fffffff;
  return seed / 0x7fffffff;
}

// --- Gyms ---
const gyms = [
  { id: 'gym-1', name: 'Madras Boxing Club', area: 'Mylapore', _synthetic: true },
  { id: 'gym-2', name: 'Marina Warriors', area: 'Santhome', _synthetic: true },
  { id: 'gym-3', name: 'Anna Nagar Punchers', area: 'Anna Nagar', _synthetic: true },
];

// --- Drills (15, 3 per mistake type) ---
const drills = [
  { id: 'drill-1', mistake_type: 'guard_drop', name: 'Tennis Ball Chin Squeeze', reps: '3 sets x 30 jabs', rest_sec: 30, description: 'Hold a tennis ball between cheek and chin while throwing jabs.', _synthetic: true },
  { id: 'drill-2', mistake_type: 'guard_drop', name: 'Touch Cheek Reset Drill', reps: '4 rounds x 60s', rest_sec: 45, description: 'Touch thumb to cheekbone after every single punch before throwing again.', _synthetic: true },
  { id: 'drill-3', mistake_type: 'guard_drop', name: 'Slip Rope Guard Anchor', reps: '3 sets x 20 slips', rest_sec: 30, description: 'Maintain high earmuff guard while moving under horizontal slip cord.', _synthetic: true },
  { id: 'drill-4', mistake_type: 'elbow_flare', name: 'Wall Shadowboxing', reps: '4 sets x 20 crosses', rest_sec: 45, description: 'Shadowbox with rear elbow 2 inches from a wall to eliminate flaring.', _synthetic: true },
  { id: 'drill-5', mistake_type: 'elbow_flare', name: 'Band Resistance Straight Punch', reps: '3 sets x 25 reps', rest_sec: 30, description: 'Use light resistance band around elbows to enforce compact punch channels.', _synthetic: true },
  { id: 'drill-6', mistake_type: 'elbow_flare', name: 'Cardboard Underarm Pinch', reps: '3 rounds x 60s', rest_sec: 45, description: 'Pinch folded cardboard in armpit during jab-cross sequences.', _synthetic: true },
  { id: 'drill-7', mistake_type: 'stance_width', name: 'Agility Ladder Stance Bounds', reps: '5 passes through ladder', rest_sec: 30, description: 'Maintain 1.5x shoulder width spacing inside ladder rungs.', _synthetic: true },
  { id: 'drill-8', mistake_type: 'stance_width', name: 'Resistance Band Ankle Walks', reps: '3 sets x 20 steps', rest_sec: 45, description: 'Strap mini-band above ankles; walk forward and lateral in fighting stance.', _synthetic: true },
  { id: 'drill-9', mistake_type: 'stance_width', name: 'Chalk Line Pivot Drill', reps: '4 rounds x 60s', rest_sec: 30, description: 'Straddle a 45-degree chalk line; maintain exact front/rear foot separation.', _synthetic: true },
  { id: 'drill-10', mistake_type: 'no_hip_turn', name: 'Rotational Medicine Ball Slam', reps: '4 sets x 15 reps', rest_sec: 45, description: 'Pivot rear foot and drive hips to slam ball into wall on cross motion.', _synthetic: true },
  { id: 'drill-11', mistake_type: 'no_hip_turn', name: 'Broomstick Torso Rotation', reps: '3 sets x 30 reps', rest_sec: 30, description: 'Place broomstick behind neck on shoulders; practice full 90-degree hip turns.', _synthetic: true },
  { id: 'drill-12', mistake_type: 'no_hip_turn', name: 'Rear Heel Lift Snap', reps: '4 sets x 20 reps', rest_sec: 30, description: 'Lift rear heel and point knee inwards to engage kinetic chain on right hand.', _synthetic: true },
  { id: 'drill-13', mistake_type: 'chin_up', name: 'Collarbone Card Pin', reps: '3 rounds x 60s', rest_sec: 30, description: 'Pin a folded playing card between chin and collarbone during shadowboxing.', _synthetic: true },
  { id: 'drill-14', mistake_type: 'chin_up', name: 'Eyebrow Browline Eyetrack', reps: '4 sets x 30s checks', rest_sec: 30, description: 'Always look up through eyebrows at partner forehead with chin tucked.', _synthetic: true },
  { id: 'drill-15', mistake_type: 'chin_up', name: 'Tuck & Weave Combos', reps: '3 sets x 20 combos', rest_sec: 45, description: 'Duck under coach noodles while keeping chin locked into chest notch.', _synthetic: true },
];

// --- 40 Boxers ---
const boxerNames = [
  'Karthik Raja', 'Siva Shankar', 'Arun Kumar', 'Priya Sundaram', 'Dinesh Balan',
  'Manoj Prabhakar', 'Vijay Sethu', 'Anitha Raman', 'Suresh Ganesan', 'Divya Krishnan',
  'Rajesh Kannan', 'Goutham Raj', 'Kavitha Murugan', 'Saravanan Velu', 'Meenakshi Iyer',
  'Bala Subramanian', 'Deepak Chandran', 'Naveen Kumar', 'Swetha Sridhar', 'Ramesh Aravind',
  'Harish Narayanan', 'Aravind Swamy', 'Preethi Venkat', 'Vignesh Shivan', 'Shankar Mahadevan',
  'Ashwin Ravichandran', 'Keerthi Suresh', 'Surya Prakash', 'Madhan Karky', 'Rohit Nathan',
  'Akash Murali', 'Nandhini Devi', 'Praveen Gandhi', 'Kamal Hassan', 'Ajith Pandian',
  'Vikram Prabhu', 'Dhanush Raja', 'Simbu Devan', 'Arya Sekar', 'Gokul Krishna',
];

const levels = ['Beginner', 'Developing', 'Intermediate', 'Sparring-ready'];
const baseDate = new Date('2026-11-20T00:00:00Z');

const boxers = boxerNames.map((name, i) => {
  const gymId = gyms[i % 3].id;
  const levelIndex = i < 15 ? 0 : (i < 28 ? 1 : (i < 36 ? 2 : 3));
  const joinedDaysAgo = 60 + Math.floor(seededRandom() * 120);
  const joinedDate = new Date(baseDate.getTime() - joinedDaysAgo * 86400000).toISOString().split('T')[0];
  return {
    id: `boxer-${i + 1}`,
    gym_id: gymId,
    name,
    level: levels[levelIndex],
    joined_date: joinedDate,
    _synthetic: true,
  };
});

// --- Sessions, Score Parts, Round Events ---
console.log('Generating synthetic sessions...');
const sessions: any[] = [];
const scorePartsList: any[] = [];
const roundEvents: any[] = [];

let sessionIndex = 1;
let eventIndex = 1;

for (const boxer of boxers) {
  const numSessions = 72 + Math.floor(seededRandom() * 8);
  const isBeginner = boxer.level === 'Beginner';
  const isAnnaNagar = boxer.gym_id === 'gym-3';

  for (let s = 0; s < numSessions; s++) {
    const dayOffset = (numSessions - 1 - s) * (56 / numSessions) + (seededRandom() * 0.5 - 0.25);
    const sessionDate = new Date(baseDate.getTime() - Math.max(0, dayOffset) * 86400000);
    const weekNumber = Math.min(8, Math.max(1, Math.floor((56 - dayOffset) / 7) + 1));

    const progressBonus = (weekNumber - 1) * 2.6;
    const boxerBase = isBeginner ? 52 : (boxer.level === 'Developing' ? 62 : (boxer.level === 'Intermediate' ? 74 : 85));

    let guard = Math.min(20, Math.max(8, Math.round((boxerBase / 5) + (progressBonus / 5) + (seededRandom() * 2 - 1))));
    let stance = Math.min(20, Math.max(8, Math.round((boxerBase / 5) + (progressBonus / 5) + (seededRandom() * 2 - 1))));
    let technique = Math.min(20, Math.max(8, Math.round((boxerBase / 5) + (progressBonus / 5) + (seededRandom() * 2 - 1))));
    let footwork = Math.min(20, Math.max(8, Math.round((boxerBase / 5) + (progressBonus / 5) + (seededRandom() * 2 - 1))));
    let workRate = Math.min(20, Math.max(8, Math.round((boxerBase / 5) + (progressBonus / 5) + (seededRandom() * 2 - 1))));

    if (isBeginner) guard = Math.max(6, guard - 4);
    if (isAnnaNagar) stance = Math.max(6, stance - 3);

    const totalScore = Math.min(100, Math.max(40, guard + stance + technique + footwork + workRate));
    const currentLevel = totalScore >= 88 ? 'Sparring-ready' : (totalScore >= 75 ? 'Intermediate' : (totalScore >= 62 ? 'Developing' : 'Beginner'));
    const punchCount = Math.floor(40 + (totalScore * 0.35) + seededRandom() * 10);

    const sessionId = `sess-${sessionIndex++}`;

    sessions.push({
      id: sessionId,
      boxer_id: boxer.id,
      started_at: sessionDate.toISOString(),
      duration_sec: 60,
      punch_count: punchCount,
      total_score: totalScore,
      level: currentLevel,
      _synthetic: true,
    });

    scorePartsList.push({
      id: `sp-${sessionId}`,
      session_id: sessionId,
      guard,
      stance,
      technique,
      footwork,
      work_rate: workRate,
      _synthetic: true,
    });

    if (guard < 16) {
      const dropCount = isBeginner ? 3 : (guard < 12 ? 2 : 1);
      for (let e = 0; e < dropCount; e++) {
        roundEvents.push({
          id: `evt-${eventIndex++}`,
          session_id: sessionId,
          ts_sec: Math.floor(8 + seededRandom() * 45),
          mistake_type: 'guard_drop',
          severity: guard < 11 ? 'high' : 'medium',
          _synthetic: true,
        });
      }
    }

    if (stance < 15) {
      roundEvents.push({
        id: `evt-${eventIndex++}`,
        session_id: sessionId,
        ts_sec: Math.floor(10 + seededRandom() * 40),
        mistake_type: 'stance_width',
        severity: stance < 11 ? 'high' : 'medium',
        _synthetic: true,
      });
    }

    if (technique < 15 && seededRandom() > 0.4) {
      roundEvents.push({
        id: `evt-${eventIndex++}`,
        session_id: sessionId,
        ts_sec: Math.floor(15 + seededRandom() * 35),
        mistake_type: 'elbow_flare',
        severity: 'medium',
        _synthetic: true,
      });
    }

    if (technique < 16 && seededRandom() > 0.5) {
      roundEvents.push({
        id: `evt-${eventIndex++}`,
        session_id: sessionId,
        ts_sec: Math.floor(20 + seededRandom() * 30),
        mistake_type: 'no_hip_turn',
        severity: 'medium',
        _synthetic: true,
      });
    }

    if (workRate < 14 || seededRandom() > 0.6) {
      roundEvents.push({
        id: `evt-${eventIndex++}`,
        session_id: sessionId,
        ts_sec: Math.floor(40 + seededRandom() * 18),
        mistake_type: 'chin_up',
        severity: 'high',
        _synthetic: true,
      });
    }
  }
}

console.log(`Generated: ${boxers.length} boxers, ${sessions.length} sessions, ${scorePartsList.length} score_parts, ${roundEvents.length} round_events`);

// --- Write files ---
function writeFile(name: string, data: unknown) {
  const filePath = path.join(DATA_DIR, name);
  const json = JSON.stringify(data, null, 2);
  fs.writeFileSync(filePath, json, 'utf-8');
  const sizeMB = (Buffer.byteLength(json, 'utf-8') / (1024 * 1024)).toFixed(2);
  console.log(`  ${name}: ${sizeMB} MB`);
}

writeFile('gyms.json', gyms);
writeFile('boxers.json', boxers);
writeFile('drills.json', drills);
writeFile('sessions.json', sessions);
writeFile('score_parts.json', scorePartsList);
writeFile('round_events.json', roundEvents);

// Compute total size
const files = ['gyms.json', 'boxers.json', 'drills.json', 'sessions.json', 'score_parts.json', 'round_events.json'];
let totalBytes = 0;
for (const f of files) {
  const stat = fs.statSync(path.join(DATA_DIR, f));
  totalBytes += stat.size;
}
console.log(`\nTotal local data: ${(totalBytes / (1024 * 1024)).toFixed(2)} MB (limit: 5 MB)`);
if (totalBytes > 5 * 1024 * 1024) {
  console.warn('WARNING: Total size exceeds 5 MB limit!');
}
console.log('\nLocal data generation complete.');
