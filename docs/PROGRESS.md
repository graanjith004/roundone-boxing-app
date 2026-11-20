# RoundOne AI - Engineering Progress & Decisions Log

## 🎯 Project Overview
- **Project**: RoundOne AI - Phone Boxing Coach & Gym Analytics
- **Target Deadline**: Working Cloud Run deployment before 08:00 AM (Credit expires 08:46 AM).
- **GCP Project**: `roundone-ai-1119`
- **Region**: `asia-south1`
- **BigQuery Dataset**: `roundone` (Location: `US`)
- **Service Account**: `roundone-run@roundone-ai-1119.iam.gserviceaccount.com`

---

- **Live Deployment URL**: `https://roundone-31525195783.asia-south1.run.app`
- **Health Endpoint**: `https://roundone-31525195783.asia-south1.run.app/api/health`

---

## 🚦 Phase Tracking

| Phase | Description | Status | Notes |
|:---|:---|:---|:---|
| **Phase 1** | App Shell on Mock Data | DONE | Full 5-screen PWA built (Home, Live Coach, Summary, Progress, Coach View) with dark athletic theme. Tests passed. |
| **Phase 2** | Express Server & First Cloud Run Deploy | DONE | Live at https://roundone-31525195783.asia-south1.run.app. /api/health returns ok. |
| **Phase 3** | BigQuery Data Schema & Synthetic Ingestion | DONE | 6 tables created in `roundone` (US). Ingested 3 gyms, 40 boxers, 15 drills, 3,018 sessions, 3,018 score_parts, 10,247 round_events. GET /api/boxers connected. |
| **Phase 4** | Live Pose Tracking & Detectors | DONE | MediaPipe landmark pipeline, 5 fault detectors, PunchTracker, 60s demo-round.json, 11 tests passing. |
| **Phase 5** | Gemini Round Review & Round Persistence | DONE | POST /api/review computes score in code, validates Gemini review with zod, saves to BigQuery sessions/round_events/score_parts. |
| **Phase 6** | Ask Your Data (Text-to-SQL Analytics) | DONE | POST /api/ask implemented with 100MB query cap, single SELECT guardrail. All 5 demo questions verified & saved in docs/DEMO.md. |
| **Phase 7** | Redeploy & Demo Mode Verification | BLOCKED (billing) | Cloud Run redeploy and live-URL smoke tests need active GCP billing. Paused until billing is restored. Local mode (`npm run local`) works without billing. |
| **Local mode** | Local JSON data store, no BigQuery | DONE | See docs/MODES.md. Synthetic data in data/local. |
| **Phase 8** | Gemini Live Audio Voice Cueing (Stretch) | Pending | Live voice WebSocket / Web Audio stream |

---

## 📝 Decisions & Logs

### Phase 3 BigQuery Verified Ingestion (2026-11-20 06:15)
Dataset `roundone-ai-1119.roundone` (Location: `US`):
- `gyms`: 3 rows (Madras Boxing Club, Marina Warriors, Anna Nagar Punchers)
- `boxers`: 40 rows
- `drills`: 15 rows (3 per mistake type)
- `sessions`: 3,018 rows (8 weeks progression)
- `score_parts`: 3,018 rows
- `round_events`: 10,247 rows


### S2: Real camera to MediaPipe PoseLandmarker (2026-11-20)
- `src/live/poseTracker.ts`: `PoseTracker` (init/detect/close) wraps PoseLandmarker (VIDEO mode, 1 pose, GPU delegate with CPU fallback). Dynamic import keeps it out of the main bundle.
- WASM runtime and `pose_landmarker_lite.task` (5.8 MB, one-time download from Google's public MediaPipe bucket) are served from `public/mediapipe/`. No video leaves the device.
- `LiveCoachScreen`: camera rounds run a `requestAnimationFrame` detect loop, draw the skeleton (mirrored, cover-crop aware via `src/live/overlay.ts`) and feed the existing detectors through `FaultGate` (3 consecutive frames, 2 s cooldown per fault). Demo Mode path is unchanged.
- Fixed: camera rounds used to be fed demo frames by the 1 Hz timer, and invented a 52-punch fallback. Camera rounds now report the real punch count and real duration.
- Verified: 36/36 tests, build OK; model and WASM load from localhost (GPU delegate, 0 external requests besides Google Fonts); demo round runs. NOT verified: a live skeleton on a real person, because the in-app browser blocks camera access. Needs a test on the phone or desktop Chrome.
