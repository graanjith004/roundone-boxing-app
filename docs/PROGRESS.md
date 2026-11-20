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

### S4: Calibration, live 0-100 form score, spoken fixes (2026-11-20)
- `src/live/reference.ts`: all reference ranges, in shoulder widths. **Coach-estimate values, labelled as estimates** (`REFERENCE_SOURCE = 'coach-estimate'`, `REFERENCE_LABEL`). Replace with docs/REFERENCE-STANDARDS.md values when it exists; only this file changes.
- `src/live/formScore.ts` (pure, no React): `Calibrator` (3 s of held guard -> personal baseline; fails with a spoken/visible reason if nobody is visible, the boxer moves, or the guard is low), `FormEngine` (per-frame Guard score from hands/elbows/chin, stance, jab and cross scoring, overall 0-100), `FixCoach` (at most one spoken fix every 4 s, problem must persist 600 ms, punch fixes spoken right after the punch).
- Punch detection ignores a hand hanging by the hip (wrist must be at punching height). Orthodox stance assumed: left = jab, right = cross. Southpaw is not supported yet.
- UI: calibration overlay, live score + Guard/Jab/Cross bars, "FORM - ESTIMATE" and the training-estimate label on screen. Round Summary shows a "Camera results, training estimate" card (average form score, three bars, jab/cross counts, calibrated or not) for real camera rounds only. Demo rounds show the HUD but no camera card.
- Verified: 60/60 tests (31 new, incl. fixtures for clean guard, dropped guard, jab, cross, hip turn, calibration pass and fail, 4 s cue limit). Browser: demo round shows live score/bars/cue; camera path with a stubbed video feed loads the model, runs calibration, and correctly reports "could not see your upper body".
- NOT verified: calibration success and a full scored round with a real person; the Summary camera card in a browser. Thresholds are guesses and need tuning on real footage (jab/cross detection is the least certain, especially punches thrown toward the lens).
- Known gap: the older fault detectors (which feed the server review events and turn the skeleton red) and the new form score use different thresholds, so they can disagree.
- Known issue: `npm test` appends rounds to the tracked `data/local/*.json` (localStore test and /api/review smoke test). I restore them with `git checkout data/local` before commits.

### Static mode for free hosting (2026-11-20)
- App now runs with no API server. `src/data/mode.ts` detects `local` / `cloud` / `static` (health check must return JSON; a static host's index.html fallback counts as "no server"). `npm run build:static` sets `VITE_STATIC_MODE=true` and never calls `/api`.
- Browser-side scoring: `src/lib/scoring.ts` mirrors `server/src/scoring.ts`; parity tests compare both (and the drill fallback) on many inputs. Bundled data in `src/data/static-bundle.json` (40 boxers, 5 saved Ask answers, drill library), generated by `npm run generate-static-data` from the compiled server.
- Gemini-only features show clear messages: Round Summary notice ("Gemini features are off in static mode...") and the Ask Your Data message for custom questions. Header badge shows "Static demo".
- `firebase.json` added (public `dist`, SPA rewrite, cache headers). No `.firebaserc`, nothing deployed. Steps in docs/STATIC-HOSTING.md.
- Behaviour change: when the API is down in non-static builds, a round is now scored in the browser instead of showing the old mock round.
- Verified: 74/74 tests; static build previewed with the API server stopped: badge "Static demo", 40 boxers, saved Ask answers, custom-question message, demo round to Summary with browser-scored result, 0 `/api` requests. NOT verified: an actual Firebase deploy, and the camera on a hosted HTTPS URL.

### S6: Talk to a Coach screen (2026-11-20)
- New "Talk" tab (`src/screens/TalkToCoachScreen.tsx`). All content comes from `src/config/coach.config.json`: sample coach profile, Google Calendar booking-page link, Google Meet link. Typed loader and `isLinkReady()` in `src/config/coach.ts`.
- The coach is shown as **SAMPLE COACH** (badge plus a banner) while `isSample` is true. Links still containing `REPLACE_ME` render as disabled buttons ("link not set yet") with instructions; real https links render as new-tab links (`noopener noreferrer`).
- Nothing about the user's rounds is sent to the coach automatically.
- Verified: 76/76 tests, build OK, screen checked in the browser (banner, badge, both buttons disabled). NOT verified visually: the enabled-link state (covered by unit tests of `isLinkReady`); no real booking page or Meet link exists yet.

### S5: DrillDemo and Gemini voice script (2026-11-20)
- `src/components/DrillDemo.tsx`: timer component cycling 4 frames from `public/drills/jab-cross/` (`frame-1..4.png`, to be added), play/pause, jump bars, shown on Round Summary. Missing images show a clear placeholder. Voice is off until the user taps the speaker; it plays `voice-N.wav` and falls back to the browser voice if the file is missing.
- `scripts/generate-voice.ts` (`npm run generate-voice`): uses `@google/genai` and `GEMINI_API_KEY` from `.env`. Model looked up in the docs: `gemini-3.8-flash-tts` (Interactions API, returns a ready WAV). Ran it: 4 WAV files written to `public/drills/jab-cross/`. Key is never printed; a scan of the repo (excluding .env) found no copy of it.
- Verified: 76/76 tests, build OK, in the browser the frames cycle every 3 s through all four captions with placeholders, and `voice-2.wav` loads (6.3 s). NOT verified: how the real images look (none added yet), audible playback and the browser-voice fallback (the in-app browser can't be listened to), and voice quality.
- See docs/DRILL-DEMO.md.
