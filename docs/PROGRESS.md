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
| **Phase 7** | Redeploy & Demo Mode Verification | DONE | Linked active billing account `01A3C8-5A8689-12A98E`, fixed `bigqueryStore.getBoxers()` SQL & `Dockerfile` (`public/` + `RUN_MODE=cloud`), redeployed revision `roundone-00003-ll7`, all 4 live endpoints + BigQuery persistence verified. |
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
- Fixed: tests used to append rounds to the tracked `data/local/*.json`. `test-setup.ts` now gives every test file a temp copy via `LOCAL_DATA_DIR`.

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

### T0: Clean Start (2026-11-20)
- Checked `git status`: tracked working tree clean, `data/local/*.json` matches HEAD (`a4f4e42`). Only `docs/HACKATHON-NOTES.md` and `docs/ANTIGRAVITY-TRAVEL-PROMPT.md` were untracked.
- Verified: `npm test` (76/76 passing across 11 files) and `npm run build:static` (built cleanly in 3.95 s).
- Note on git commits: sandbox restricts writes to `.git/index.lock`; exact commit commands are collected in `docs/USER-STEPS.md` so the autonomous run never stalls waiting for manual approval.

### C1: Robust Real-Phone Camera Tracking (2026-11-20)
- Added `src/live/tracking.ts`: `LandmarkSmoother` (4-frame moving average ignoring visibility < 0.5), `filterLowVisibility`, `PersonPresenceTracker` (pauses scoring & round timer after > 1 s out of frame with "Step back into view"), `checkFraming` (checks nose, shoulders, elbows, wrists + usable pixel/relative shoulder-width limits; speaks "Step back" / "Come closer"), `FpsMonitor` (auto resolution downgrade below 15 FPS: 720p -> 480p -> 240p), `LandmarkRecorder` (debug `?debug=1` JSON landmark-only export), `openBestCameraStream` (720p -> 480p fallback), and `classifyCameraError`.
- Added `src/live/wakeLock.ts`: Screen Wake Lock API wrapper with `visibilitychange` re-acquire and safe fallback.
- Updated `src/live/poseTracker.ts`: added stage/percent progress callback during WASM & model load with silent CPU fallback.
- Updated `src/screens/LiveCoachScreen.tsx`: Switch camera button (front/back with correct mirror toggle), model-load progress bar, SVG body-outline framing guide before calibration, person-lost pause overlay, `?debug=1` FPS corner and Record Test JSON button.
- Verified: `src/live/__tests__/tracking.test.ts` (12 new unit tests), full `npm test`, and `npm run build:static`.
- NOT verified: live camera stream, Wake Lock, mid-stream resolution downgrade, and front/back camera switching on a physical phone (needs real person + device; added to `docs/USER-STEPS.md`).

### C2: Unified Punch & Fault Tracking + Southpaw Support (2026-11-20)
- Unified all thresholds in `src/live/reference.ts`; `src/live/thresholds.ts`, `src/live/detectors.ts`, and `src/live/formScore.ts` all read from the same constants so red skeleton faults and form score never disagree.
- Extended `FormEngine` (`src/live/formScore.ts`) to count `jab`, `cross`, `hook`, and `uppercut` separately using wrist velocity, elbow angle, 3D extension, and toward-camera Z-thrust (`punchZThrust`), with a 250 ms per-arm cooldown.
- Added full `Stance` (`orthodox` / `southpaw`) support persisted via `localStorage` (`roundone_stance`), swapping lead/rear hands in `FormEngine` and `detectNoHipTurn`, plus a Stance toggle on `LiveCoachScreen`.
- Extended live fault detection: feet too narrow AND too wide (`detectStanceWidth`), no hip or shoulder turn on cross (`detectNoHipTurn`), punching-arm guard exemption (`detectGuardDrop`), post-punch guard return check (`GuardReturnTracker`), and `getFaultJointIndices` for targeted joint highlighting.
- Verified: `src/live/__tests__/punchesAndFaults.test.ts` (13 new unit tests across both stances), full `npm test` (101/101), and `npm run build:static`.
- NOT verified: hook/uppercut/toward-camera punch accuracy on real human video (needs real footage tuning; marked as coach estimates).

### C3: Key Showcase Moment (2026-11-20)
- Updated `src/components/DrillDemo.tsx`: added `playOnce`, `initialVoiceOn`, `onComplete`, and `onSkip` ("Skip demo" button, 44px touch targets) so tapping Start plays the jab-cross demo once with its Gemini TTS voice line before entering framing.
- Added `src/live/audio.ts`: `formatRoundTimer` (`3:00` countdown), Web Audio `playWarningBeep` (10-second warning beep), and `playRoundBell`.
- Updated `src/screens/LiveCoachScreen.tsx`: full flow Start → DrillDemo (with Skip) → Framing guide → 3 s Calibration → 3-minute (3:00) live round with 10-second warning beep → auto Round Summary. Targeted red joint/bone highlighting via `getFaultJointIndices` plus synchronized high-contrast fault-name flash banner when `FixCoach` speaks a correction (max 1 every 4 s). Demo Mode (60 s synthetic replay) preserved as instant jury fallback.
- Verified: unit tests for joint highlighting & timer formatting, full `npm test`, and `npm run build:static`.
- NOT verified: audible 10-second beep and full pre-round DrillDemo → live camera transition with a real boxer (added to `docs/USER-STEPS.md`).

### T2: Drill Images (Nano Banana) (2026-11-20)
- Looked up current native Gemini image model in official Gemini API docs (`ai.google.dev`): `gemini-3.1-flash-image` (Nano Banana 2) with `responseModalities: ['IMAGE']` and `imageConfig: { aspectRatio: '4:3' }`.
- Added `scripts/generate-drill-images.ts` and `"generate-images": "node scripts/generate-drill-images.ts"` in `package.json` (skips existing files unless `--force`; reads `GEMINI_API_KEY` from `.env`, never prints it).
- Ran `npm run generate-images` once in sandbox: script booted cleanly and failed on outbound fetch (`fetch failed` — sandbox blocks external network).
- Generated all 4 consistent 4:3 landscape boxing coaching images via Antigravity's built-in Gemini image generator and converted them to `public/drills/jab-cross/frame-1.png` .. `frame-4.png` (1200×896 PNG). Visually verified all 4 frames (guard, jab, cross with hip/heel pivot, reset to guard; same athlete, plain dark gym, zero text).

### T3: Reference Standards Documentation (2026-11-20)
- Added `docs/REFERENCE-STANDARDS.md` documenting every measured element (guard height, elbow tuck, chin position, stance width, jab/cross extension, toward-camera Z-thrust, hook, uppercut, cross hip/shoulder rotation, guard return, calibration, framing, cadence), its unit (shoulder widths / degrees / ms), and honest status ("coach estimate, to be tuned on real footage"). No invented citations; on-screen "Training estimate" label remains active.

### T4: Mobile-First UI/UX Polish (2026-11-20)
- Updated `src/screens/HomeScreen.tsx`: clear headline ("Your AI boxing coach in your pocket"), big 54px "Start a round" button, three-step strip (`Stand back`, `Calibrate`, `Box`), and dismissible first-run camera setup card (chest height, 2–3 m away, upper body visible, good light).
- Updated `src/screens/RoundSummaryScreen.tsx`: reordered to show Score first & big, then Guard/Jab/Cross bars, then 4-column Punch Counts by Type (Jabs, Crosses, Hooks, Uppercuts), then #1 Priority Fix & Drill (with expandable additional fixes), then `DrillDemo`.
- Updated `src/App.tsx` and `src/components/Navigation.tsx`: moved mode badge into a clean top bar strip so it never overlaps screen headers at 390 × 844; compact non-wrapping 48px nav targets with `overflowX: hidden`.
- Verified: `npx tsc --noEmit`, `npm test`, and `npm run build:static`.
- NOT verified: physical 390 × 844 phone viewport inspection (added to `docs/USER-STEPS.md`).

### T5: Data Story & Gym-Owner Insights (2026-11-20)
- Updated `src/screens/CoachViewScreen.tsx`: added prominent gym-owner spotlight cards ("Most Improved" and "Dropping Guard"), clear "SAMPLE DATA" badges on insights and roster, loading/error states, and `"Answer from a saved BigQuery run"` badge on the 5 tappable saved demo chips in static/local modes.
- Verified: `npx tsc --noEmit`, `npm test`, and `npm run build:static`.

### T6: Agent Skills & Release Check (2026-11-20)
- Added `.agents/skills/roundone-release-check/SKILL.md` + `scripts/release-check.mjs` (runs `npm test`, `npm run build:static`, scans `dist/` for any `.env` or API key leak, audits `dist/` bundle & mediapipe sizes, prints Markdown pass/fail table).
- Added `.agents/skills/roundone-demo/SKILL.md` with timed 3-minute jury runbook and instant no-camera / no-Wi-Fi fallback table.
- Verified: ran release check script and saved passing report to `docs/RELEASE-CHECK.md`.

### T7: Firebase Hosting Check (2026-11-20)
- Ran `firebase --version` in sandbox: `firebase-tools` `15.28.2` is installed, but sandbox blocks `.config` credentials and outbound network. Did NOT attempt login; added exact copy-paste `firebase login`, `firebase use --add roundone-ai-live`, `npm run build:static`, and `firebase deploy --only hosting` commands to `docs/USER-STEPS.md`.

### T8: README & Submission Pack (2026-11-20)
- Rewrote `README.md` with problem, who pays, architecture, Google tools map, privacy guarantee, run/deploy instructions, training-estimate/synthetic-data transparency, and honest "Who built what" attribution (Founder + Antigravity Gemini + Claude in VS Code).
- Created `docs/SUBMISSION.md` (live link pending deploy, full SPARK answers, business model with prices marked as assumptions, and timed 3-minute demo video script).
- Created `docs/PITCH-POINTS.md` (9 slides aligned with Buildathon dashboard template).

### T9: Stretch — English & Tamil Language Switch (2026-11-20)
- Added `src/lib/i18n.ts` and `src/lib/__tests__/i18n.test.ts` with English (`en-IN`) and Tamil (`ta-IN`) UI copy and spoken coaching fixes for all 11 `FixKey` cues.
- Wired `EN · தமிழ்` toggle pill in `src/App.tsx` (persisted via `localStorage`), passing language to `HomeScreen` and `LiveCoachScreen` (framing, calibration, box/time, and fault voice cues).
- Extended `scripts/generate-voice.ts` with `--lang=ta` to generate Tamil Gemini TTS WAVs (`voice-1-ta.wav`..`4-ta.wav`) when run with network.
- Stretch #2 (Gemini Live API voice coach between rounds) left as Not Done (requires live network/API session outside sandbox).

---

## Final Autonomous Sprint Phase Summary (2026-11-20)

| Phase | Status | Verified | Needs You (`docs/USER-STEPS.md`) |
| :--- | :---: | :--- | :--- |
| **T0: Clean Start** | **Done** | Clean `data/local/*.json`, 76/76 baseline tests, static build OK | Run single `git add -A && git commit` (sandbox blocks `.git/index.lock`) |
| **C1: Real-Phone Camera Tracking** | **Done** | 12 unit tests (`tracking.test.ts`), `tsc --noEmit`, static build | Test on physical phone (`?debug=1`), record landmark JSON, test front/back camera & Wake Lock |
| **C2: Punch & Fault Tracking** | **Done** | 14 unit tests (`punchesAndFaults.test.ts`) across Orthodox & Southpaw, unified `reference.ts` | Tune thresholds on real recorded footage |
| **C3: Key Showcase Moment** | **Done** | Pre-round DrillDemo (`playOnce` + Skip), 3:00 timer + 10 s warning beep, red joint highlight + fault flash, static build | Verify audible beep & live transition on phone |
| **T2: Drill Images (Nano Banana)** | **Done** | `scripts/generate-drill-images.ts` created; all 4 `frame-1..4.png` generated (1200×896) and visually verified | Optional: `npm run generate-images -- --force` with network |
| **T3: Reference Standards** | **Done** | `docs/REFERENCE-STANDARDS.md` written with honest coach-estimate labels | Update after real-footage tuning |
| **T4: UI/UX Polish** | **Done** | Home, Summary, Navigation, 390×844 layout & touch targets, `tsc --noEmit`, static build | Quick visual check on physical phone |
| **T5: Data Story** | **Done** | Gym-owner highlights, Sample Data labels, "Answer from a saved BigQuery run" badge | None |
| **T6: Agent Skills** | **Done** | `roundone-release-check` (`SKILL.md` + script) & `roundone-demo` (`SKILL.md`); passing `docs/RELEASE-CHECK.md` | None |
| **T7: Firebase Hosting** | **Partly** | `firebase-tools 15.28.2` confirmed installed; `firebase.json` & `dist/` ready | Run `firebase login` + `firebase deploy --only hosting` |
| **T8: README & Submission Pack** | **Done** | `README.md`, `docs/SUBMISSION.md`, `docs/PITCH-POINTS.md` complete | Paste live HTTPS URL, export deck PDF (< 10 MB), optional 3-min video, submit before 9:00 AM |
| **T9: Stretch** | **Partly** | EN/தமிழ் UI + spoken Tamil fixes (`i18n.test.ts`), `--lang=ta` in TTS script | Optional: run `npm run generate-voice -- --lang=ta` with network; Gemini Live API between-rounds coach not built |
