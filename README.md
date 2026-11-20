# RoundOne AI — Your AI Boxing Coach in Your Pocket

**Entry for Google Startup Buildathon India 2026 (Chennai — Open Innovation)**

RoundOne AI turns any smartphone into a real-time boxing form coach and gym analytics tool. Prop your phone 2–3 metres away, calibrate your guard in 3 seconds, and shadowbox: an on-device skeleton highlights form faults in red and speaks concise corrections at most once every 4 seconds—**without video ever leaving your phone**.

---

## 1. The Problem

- **Solo boxers wire bad habits:** Most amateur boxers train alone on shadowboxing or heavy bags. Dropped hands, flared elbows, lifted chins, and flat-footed crosses become permanent muscle memory long before sparring.
- **Gym coaches are stretched thin:** Local boxing gyms in Chennai and across India often have 1 coach watching 30–50 boxers at once. Coaches cannot track every boxer's guard discipline or weekly progression manually.

## 2. Who Pays

1. **Solo Boxers (B2C Freemium):** Free limited daily rounds; paid monthly Pro subscription for unlimited rounds, full multi-week progress tracking, and personalized drill plans.
2. **Boxing Gyms (B2B SaaS):** Per-seat monthly Gym Coach HQ dashboard showing who improved most, who keeps dropping their guard, and natural-language analytics across all athletes.
3. **Human Coaches (Marketplace Commission):** Verified coaches list 1-on-1 video review slots (Google Calendar + Google Meet) inside **Talk to a Coach**; RoundOne takes a booking commission.

---

## 3. How It Works

1. **Pre-Round Demo:** Plays a 4-frame Jab-Cross drill demo with Gemini TTS voice cues (skippable in 1 tap).
2. **Framing & 3-Second Calibration:** An on-device body outline turns green when head, shoulders, elbows, and wrists are properly framed, then captures the boxer's personal guard baseline.
3. **Live 3-Minute Round:** On-device MediaPipe PoseLandmarker tracks 33 joints, smooths landmarks, counts jabs/crosses/hooks/uppercuts (Orthodox or Southpaw), detects form faults, turns offending joints **red**, flashes the fault label, and speaks fixes (max 1 every 4 seconds).
4. **Deterministic Score & Round Summary:** Application code computes the 0–100 score across Guard, Stance, Technique, Footwork, and Work Rate (Gemini never invents scores). Summary displays the score, Guard/Jab/Cross bars, punch counts by type, top priority fix + drill, and the DrillDemo.
5. **Gym Coach HQ & Talk to a Coach:** Fleet-level roster insights, Ask Your Data (text-to-SQL in cloud mode; 5 verified saved BigQuery answers in static/local mode), and 1-on-1 coach booking via Google Calendar and Meet.

---

## 4. Google Tools Used & Where

| Google Tool | Where It Is Used |
| :--- | :--- |
| **MediaPipe PoseLandmarker** (`@mediapipe/tasks-vision`) | On-device 33-joint pose tracking (`src/live/poseTracker.ts`, WASM + `pose_landmarker_lite.task` served from `public/mediapipe/`). |
| **Gemini API** (`@google/genai`) | Post-round structured coaching review with Zod validation and deterministic fallback (`server/src/services/gemini.ts`); Text-to-SQL generation (`server/src/services/askData.ts`). |
| **Gemini TTS** (`gemini-3.8-flash-tts`) | Generates the 4 spoken Jab-Cross coaching WAV lines (`scripts/generate-voice.ts` → `public/drills/jab-cross/voice-1..4.wav`). |
| **Gemini Image Generation / Nano Banana** (`gemini-3.1-flash-image`) | Generates the 4 consistent Jab-Cross drill coaching frames (`scripts/generate-drill-images.ts` → `public/drills/jab-cross/frame-1..4.png`). |
| **Firebase Hosting** (`firebase.json`) | Free HTTPS static hosting for the camera-enabled PWA (`npm run build:static`). |
| **BigQuery & Cloud Run** (Cloud mode) | 6-table gym telemetry warehouse (`roundone-ai-1119.roundone`, 100 MB query cap) and Express backend (`server/src/data/bigqueryStore.ts`). Currently paused because event billing credit expired; local & static modes work with zero billing. |
| **Google Calendar & Google Meet** | 1-on-1 human coach booking and video review links (`src/screens/TalkToCoachScreen.tsx`, `src/config/coach.config.json`). |
| **Antigravity & Agent Skills** | Built using Antigravity with reusable `SKILL.md` skills in `.agents/skills/` (`roundone-guardrails`, `roundone-release-check`, `roundone-demo`). |

---

## 5. Privacy First

- **Video never leaves the phone.** Camera frames are processed strictly in-browser via WebAssembly/WebGL MediaPipe.
- No video is recorded, stored, or uploaded. The optional `?debug=1` test recorder saves **only** normalized numeric landmark coordinates to a local JSON file on the user's device.
- API keys (`GEMINI_API_KEY`) live only in `.env` on the server/scripts and are never bundled into `dist/`. Verified automatically by `.agents/skills/roundone-release-check/scripts/release-check.mjs`.

---

## 6. How to Run

### Static Mode (No Server, Free Firebase Hosting)
```bash
npm install
npm run build:static
npm run preview:static
# Open http://localhost:4173
```

### Local Mode (Express API + Local Synthetic JSON Data, No BigQuery Billing)
```bash
# Set RUN_MODE=local in .env (default)
npm run local
# Open http://localhost:8080
```

### Deploy to Firebase Hosting (Free HTTPS for Phone Camera)
```bash
firebase login
firebase use --add
npm run build:static
firebase deploy --only hosting
```

### Tests & Pre-Release Check
```bash
npm test
node .agents/skills/roundone-release-check/scripts/release-check.mjs
```

See [docs/MODES.md](docs/MODES.md) and [docs/STATIC-HOSTING.md](docs/STATIC-HOSTING.md) for mode switching and cloud re-enablement details.

---

## 7. Transparency: Estimates, Synthetic Data & Who Built What

### Training Estimates & Synthetic Data
- **Live Form Thresholds (`src/live/reference.ts`, [docs/REFERENCE-STANDARDS.md](docs/REFERENCE-STANDARDS.md)):** All biomechanical ranges (guard height, elbow flare, chin tuck, stance width, punch reach, hip turn) are **coach estimates to be tuned on real footage**, not clinically validated standards. The UI displays a visible *"Training estimate"* label during rounds and on Round Summary.
- **Gym Roster & Analytics (`data/local/*.json`, `src/data/static-bundle.json`):** The 3 Chennai gyms, 40 boxers, ~3,000 sessions, and saved BigQuery demo answers are **synthetic sample data** created for demonstration and clearly labelled *"Sample data"* / *"Answer from a saved BigQuery run"* in the UI.
- **Talk to a Coach (`src/config/coach.config.json`):** Currently shows a clearly badged **SAMPLE COACH** with placeholder links until a real coach's Google Calendar and Meet URLs are added.

### Who Built What
- **Founder (Raanjith):** Product vision, boxing domain coaching cues and drills, architecture decisions, hackathon pitch, gym-owner requirements, and real-world phone testing.
- **Antigravity Agent (Google Gemini):** Core app scaffolding, BigQuery schema & ingestion, Express + local/cloud data layer, C1–C3 real-phone camera tracking/framing/smoothing/punch & fault unification/Southpaw/showcase flow, Nano Banana drill assets & script, UI/UX polish, agent skills (`SKILL.md`), tests, and documentation.
- **Claude in VS Code** *(explicitly permitted by Buildathon mentors while Google credits were pending)*: Initial on-device MediaPipe wiring (S2), first live form score & calibration engine (S4), static hosting mode, Talk to a Coach screen (S6), Gemini TTS voice script (S5), and temp-copy test isolation.
