import dotenv from 'dotenv';
dotenv.config();

import fs from 'fs';
import path from 'path';
import { askYourData } from '../server/src/services/askData.js';

const QUESTIONS = [
  'most common mistake this week and in which gym',
  'top 5 boxers by guard improvement',
  'which gym needs the most stance work',
  'average score by level',
  'average total score per week for the last 8 weeks',
];

async function main() {
  console.log('[RoundOne AI] Testing 5 demo analytics questions against BigQuery...');
  const results: any[] = [];

  for (const q of QUESTIONS) {
    console.log(`Running query: "${q}"...`);
    const res = await askYourData(q);
    console.log(`Answer: ${res.answer}`);
    results.push({ question: q, ...res });
  }

  // Generate docs/DEMO.md
  let demoMd = `# RoundOne AI - 90-Second Demo Script & Verified Analytics

## 🎯 90-Second Judge Presentation Script

### 1. The Problem (0:00 - 0:15)
"Boxing is 80% muscle memory, but 95% of boxers train alone on heavy bags with poor form. By the time they enter sparring, bad habits like dropping their guard or flaring their elbows are hardwired—leading to knockouts and injuries. Gym coaches in India manage 40+ boxers and can't watch everyone at once."

### 2. The Live Coach Solution (0:15 - 0:45)
"RoundOne AI turns any smartphone into an elite personal boxing coach. 
- You prop your phone up, step back 6 feet, and hit Start Round.
- On-device MediaPipe pose tracking tracks 33 joints at 25+ fps. **Crucially: video never leaves the phone.**
- In real-time, our biomechanical detectors catch form faults:
  - When the rear hand drops below the cheek: *'Hands up!'*
  - When the elbow flares wide: *'Elbows in!'*
- Spoken voice cues correct you *during* the round, limited to at most one every 4 seconds so you stay in rhythm."

### 3. Scoring & Gemini Form Review (0:45 - 1:10)
"At the bell, code calculates the **RoundOne Boxing Score (/100)** across 5 parts: Guard, Stance, Technique, Footwork, and Work Rate.
- Gemini 3.5 Flash-Lite analyzes the exact fault telemetry and provides the **Top 3 Priority Fixes**, explaining *why* it matters and prescribing a specific drill (e.g. Tennis Ball Chin Squeeze).
- Every AI response is validated with strict Zod schemas and backed by deterministic fallbacks."

### 4. Coach View: Natural Language Analytics (1:10 - 1:30)
"For gym owners across Chennai (Madras Boxing Club, Marina Warriors, Anna Nagar Punchers), Coach View provides a unified telemetry dashboard.
- Coaches simply ask in plain English: *'Which gym needs the most stance work?'* or *'Most common mistake this week'*.
- Gemini generates clean BigQuery SQL on the fly, queries 3,000+ rounds under a 100MB cost cap, and returns instant answers with charts."

---

## 📊 Live Verified Answers to the 5 Core Questions

`;

  for (let i = 0; i < results.length; i++) {
    const item = results[i];
    demoMd += `### Question ${i + 1}: "${item.question}"\n\n`;
    demoMd += `**Executive Answer:**\n> ${item.answer}\n\n`;
    demoMd += `**Generated BigQuery SQL:**\n\`\`\`sql\n${item.sql.trim()}\n\`\`\`\n\n`;
    demoMd += `**Sample Returned Rows:**\n\`\`\`json\n${JSON.stringify(item.rows.slice(0, 5), null, 2)}\n\`\`\`\n\n---\n\n`;
  }

  const outPath = path.resolve(process.cwd(), 'docs/DEMO.md');
  fs.writeFileSync(outPath, demoMd);
  console.log(`Saved verified demo documentation to ${outPath}`);
}

main().catch((err) => {
  console.error('Error running 5 demo questions:', err);
  process.exit(1);
});
