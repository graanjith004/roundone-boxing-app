# RoundOne — Phase 1 Complete Existing System Audit

**Audit Date:** 2026-11-23  
**Scope:** Full inspection of camera pipeline, MediaPipe pose tracking, landmark extraction, scoring logic, UI feedback, reference data, storage, APIs, and mobile performance prior to making code changes.

---

## 1. Current Implementation & Exact Classification

### Classification Matrix

| Subsystem | Location | Classification | Details |
| :--- | :--- | :--- | :--- |
| **Pose Detection** | `src/live/poseTracker.ts`, `public/mediapipe/` | **On-device local model inference** | `@mediapipe/tasks-vision` `PoseLandmarker` using `pose_landmarker_lite.task` + local WASM. Tries `GPU` delegate, falls back to `CPU`. Video never leaves device. |
| **Live Form Score (`FormEngine`)** | `src/live/formScore.ts` | **Rule-based + landmark-based (frame EMA + 2-state punch peak)** | Deterministic math on MediaPipe landmarks normalized by 3D shoulder width (`sw`). Not random, not hardcoded, not trained ML. |
| **Live Fault Detection** | `src/live/detectors.ts`, `src/live/faultGate.ts` | **Rule-based + landmark-based** | Checks 5 faults (`guard_drop`, `elbow_flare`, `stance_width`, `no_hip_turn`, `chin_up`) + post-punch `GuardReturnTracker` gated by 3-frame persistence. |
| **Round Score (`computeScore`)** | `src/lib/scoring.ts`, `server/src/scoring.ts` | **Rule-based fault-deduction** | Starts at 93/100 (`guard:20, stance:20, technique:20, footwork:18, workRate:15`), subtracts 1–3 pts per fault event, adjusts work-rate by punch rate, clamps to `[20, 100]`. |
| **Round Review Feedback** | `server/src/services/gemini.ts`, `src/data/index.ts` | **AI-generated coaching text with deterministic drill fallback** | Gemini Flash (`gemini-3.8-flash`) receives only event JSON (never video) with strict Zod schema validation; falls back to `DETERMINISTIC_DRILLS`. |
| **Reference Thresholds** | `src/live/reference.ts`, `docs/REFERENCE-STANDARDS.md` | **Coach-estimate ranges (uncalibrated)** | Single source of truth for numeric bands (`handDrop`, `punchExtend`, `punchReach`, etc.), honestly labeled `'coach-estimate'`. No structured reference motion sequences or permission ledger. |
| **Reference Visuals** | `public/drills/jab-cross/`, `src/components/DrillDemo.tsx` | **Static 4-frame illustrations** | Bare-hand and gloved 4-frame image sequences with audio cues. No normalized pose reference trajectories or user-vs-reference skeleton comparison. |
| **Progress / Trends** | `src/screens/ProgressScreen.tsx`, `src/data/mockData.ts` | **Mixed: real 7-day minutes + simulated mock stats** | `last7Days` reads real local workouts (`src/lib/activity.ts`), while `mockTrends`, "Total Rounds: 64", "Sparring Readiness: 82%", and "Detected in 42% of rounds" are hardcoded mock strings. |

### Exact Current Score Calculation

1. **Live Camera Score (`FormEngine.update()`):**
   - `guard = 0.50 * hands + 0.25 * elbows + 0.25 * chin` (exponentially smoothed with 400 ms time constant).
   - `stance = rangeScore(ankleDist / sw, [1.05, 2.20])` (omitted when ankles are out of frame).
   - `jab` (evaluated on a single peak frame once `ext` drops below `0.90` after crossing `1.25`):
     $$\text{jabScore} = 0.40 \cdot \text{reach} + 0.30 \cdot \text{rearHandGuard} + 0.30 \cdot \text{chin}$$
   - `cross`: `0.30 * reach + 0.30 * hipGain + 0.20 * leadHandGuard + 0.20 * chin`.
   - `overall`: weighted mean of `[guard (0.40), stance (0.15), jab (0.225), cross (0.225)]`, re-normalized over non-null items.
2. **Round Summary Score (`computeScore()`):**
   - Independent penalty formula starting at `guard=20, stance=20, technique=20, footwork=18, workRate=12..20`. If a boxer stands motionless for 60 s with 0 faults and 0 punches, `computeScore` returns `90/100` (`Sparring-ready`)!

---

## 2. What Is Genuinely Working

- **100% On-device MediaPipe PoseLandmarker**: Bundled locally in `public/mediapipe/` (WASM + `pose_landmarker_lite.task`), GPU-first with CPU fallback, zero video upload.
- **Camera permission & error handling**: `openBestCameraStream()` cascades `1280x720 -> 640x480 -> default` and `classifyCameraError()` maps browser DOM exceptions clearly.
- **Subscription & privacy guardrails**: `openSubscriptionGuardedCameraStream`, local-only `LandmarkRecorder` (`?debug=1`), wake lock, and strict TypeScript build.
- **Stance support**: Orthodox and Southpaw toggle persisted via `localStorage` and respected across jab/cross assignment and hip-turn checks.
- **Unified threshold source**: `src/live/reference.ts` keeps `detectors.ts`, `thresholds.ts`, and `formScore.ts` aligned.
- **Rolling FPS monitor & resolution downgrade**: `FpsMonitor` steps down `720p -> 480p -> 240p` if FPS stays below 15 for 2 seconds.
- **Solid test baseline**: 22 Vitest files / 170 passing tests.

---

## 3. What Is Simulated or Incomplete

- **No multi-phase movement verification**: A Jab is never verified across `starting guard -> initiation -> extension -> peak -> retraction -> recovery`. A single noisy spike frame crossing `1.25 sw` followed by a frame `< 0.90 sw` produces a scored punch.
- **No separate Analysis Confidence**: Marginal landmark visibility (`~0.51`), bad lighting, unstable handheld camera, or occluded joints still produce a full 0–100 score.
- **No Reference Library or Permission Governance**: No structured reference schema tracking source, creator, permissions (display vs analysis vs model training), normalized phase keyframes, or coach validation.
- **Simulated Progress KPIs**: `ProgressScreen` shows hardcoded `"Total Rounds: 64"`, `"Sparring Readiness: 82%"`, and `"Detected in 42% of rounds"`.
- **No per-attempt technique history**: Users cannot compare Attempt 1 vs Attempt 2 vs Personal Best on a specific technique.

---

## 4. Current Limitations

1. **Missing Jab Fundamentals**: Current Jab scoring ignores **starting guard**, **punch trajectory straightness / telegraphing (wind-up dip)**, **retraction speed & path**, **recovery back to guard**, and **torso balance / forward leaning**.
2. **No invalid-movement rejection**: Random arm waves, adjusting the phone, or incomplete reaches can trigger scores instead of returning `"Punch not detected clearly. Try again."`.
3. **Disconnected Round vs Form Scores**: Standing still with hands up yields 90+ on both `FormEngine` (since `jab` is `null` and omitted from weights) and `computeScore`.
4. **No lighting or camera-stability preflight**: `checkFraming()` only checks 7 joints and shoulder width; it does not check lighting brightness, camera shake, or tell the user *which* joint is missing (e.g., `"Your right wrist is not visible"`).

---

## 5. Why Some Camera Angles Produce Poor or Missing Scores

1. **Side View Collapse**: `sw = distance(LEFT_SHOULDER, RIGHT_SHOULDER)`. From a side view, left and right shoulders overlap in image `(x, y)`, so 2D shoulder width shrinks below `12%` of frame width. `checkFraming()` falsely tells the boxer `"Too far away. Come closer"` and blocks calibration! Even if calibrated, dividing all distances by a tiny or Z-noisy `sw` wildly distorts `handDrop`, `chinSpan`, and `punchReach`.
2. **Front View Foreshortening**: In a direct front view, a straight jab moves along the camera's Z-axis (depth). MediaPipe's monocular Z estimate has much higher variance than 2D `(x, y)` coordinates, so `punchReach` scores fluctuate substantially depending on lighting and clothing contrast.
3. **No Camera-Angle Observability Rules**: Every angle currently attempts to evaluate the same metrics, unfairly penalizing unobservable criteria (such as far-side rear hand occlusion from a strict side angle, or depth extension from a direct front angle).

---

## 6. Why Scores May Be Inconsistent

1. **4-Frame Unweighted Moving Average Lag**: `LandmarkSmoother(4)` averages the last 4 frames equally. On a fast 200–300 ms jab at 30 fps (6–9 frames total), averaging 4 frames attenuates peak wrist extension by 15–30%, making fast crisp jabs score *lower* on reach than slow robotic punches!
2. **No Torso-Height Normalization**: Shoulder width varies dramatically with torso yaw/blading (especially in boxing where the stance is bladed 30–45°). Torso height (`shoulderMid -> hipMid`) is far more stable across camera angles and rotation.
3. **Single-Frame Peak Sensitivity**: Measuring rear-hand guard and chin only on the single peak frame makes the score sensitive to 1-frame landmark jitter.
4. **Calibrator Widening Loophole**: `Calibrator` widens `handDrop.hi` to `max(0.15, baseline + 0.05)`, allowing a boxer who calibrates with a mediocre guard (`0.40 sw`) to receive 100/100 on guard during the round.

---

## 7. Performance Bottlenecks

1. **Excessive React Re-renders During Framing**: `LiveCoachScreen` calls `setFraming(f)` on *every* `requestAnimationFrame` (~30–60 times/sec) during the framing phase.
2. **No Adaptive Frame Budget Scheduler**: `poseTracker.detect()` runs synchronously on the main thread every RAF tick without checking if inference time exceeded the frame budget; low-end phones can choke UI responsiveness before `FpsMonitor` takes 2 full seconds to step down resolution.
3. **No Inference Latency / Drop Telemetry**: Only coarse FPS is tracked (and only under `?debug=1`), with no measurement of camera init time, model load time, per-frame inference latency, or dropped frames.
4. **Canvas Redraw Allocations**: `drawSkeleton` allocates new arrays and sets every frame; lightweight optimization keeps GC pauses minimal on mobile.

---

## 8. Recommended Improvements (Implemented Incrementally)

1. **Camera Readiness Preflight (`src/live/cameraReadiness.ts`)**: Technique-specific joint visibility (no full-body requirement for Jab), joint-specific instructions, lighting brightness check, camera stability check, angle-aware distance check (using torso height / shoulder width), and camera angle recommendation (`45-degree` or `Side` for Jab).
2. **Torso-Normalized, Velocity-Adaptive Tracking (`src/live/performanceMonitor.ts`, `src/live/jabAnalyzer.ts`)**: Combine torso height & shoulder scale so side/45°/front views stay stable; use velocity-adaptive smoothing so fast jabs do not lose peak extension; add adaptive frame-budget skipping and performance metrics.
3. **6-Phase Temporal Jab Detector & Realistic Scoring Engine (`src/live/jabAnalyzer.ts`)**: Track `starting_guard -> initiation -> extension -> peak_extension -> retraction -> recovery`, reject non-punches / wrong hand / wrong punch / incomplete movements, enforce camera-angle observability (`"Not assessable from this camera angle"`), score 7 configurable Jab criteria, separate **Score** from **Analysis Confidence**, and produce evidence-based feedback.
4. **Standardized Reference Library (`src/live/referenceLibrary.ts`)**: Scalable reference data model with strict permission separation (display vs analysis vs model training), standardized RoundOne Stance/Guard/Jab profiles across camera angles, normalized comparison keyframes, and a reference extraction pipeline for future authorized coach videos.
5. **Attempt History, Comparison UI & Calibration Harness (`src/live/attemptHistory.ts`, `src/components/JabScorePanel.tsx`, `src/components/CameraReadinessPanel.tsx`)**: Real attempt-by-attempt tracking, personal best & improvement delta, side-by-side phase skeleton comparison, and coach-alignment calibration tests.

---

## 9. Existing Components Preserved

- `src/live/poseTracker.ts` (extended with latency/init telemetry & adaptive frame budget, backward-compatible API)
- `src/live/formScore.ts`, `src/live/detectors.ts`, `src/live/faultGate.ts`, `src/live/reference.ts`, `src/live/thresholds.ts`, `src/live/tracking.ts` (all existing exports & behavior preserved for Free Round and all 170 existing tests)
- `src/lib/scoring.ts` & `server/src/scoring.ts` (server parity preserved)
- `src/screens/LiveCoachScreen.tsx`, `RoundSummaryScreen.tsx`, `ProgressScreen.tsx`, `WorkoutScreen.tsx`, `HomeScreen.tsx` (enhanced non-destructively without removing any features, subscription gates, health disclaimers, or i18n)
