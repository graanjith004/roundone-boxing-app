# RoundOne AI — Biomechanical Reference Standards & Thresholds

All live form scoring (`src/live/formScore.ts`), fault detection (`src/live/detectors.ts`), and legacy threshold aliases (`src/live/thresholds.ts`) read from **one single file**: [`src/live/reference.ts`](../src/live/reference.ts). That guarantees the red skeleton joint highlights and the live 0–100 form score never disagree.

> **Honesty notice:** Every threshold below is currently a **coach estimate, to be tuned on real footage** unless explicitly noted as geometric/UI timing. The app displays a visible `"Training estimate"` label on screen during live rounds and on Round Summary. We do **not** claim clinical or sports-science validation yet.

---

## 1. Measurement Unit & Coordinate System

- **Primary unit:** **Shoulder widths (`sw`)** — Euclidean 3D distance between MediaPipe landmarks `LEFT_SHOULDER` (11) and `RIGHT_SHOULDER` (12). Normalizing by `sw` makes thresholds independent of how tall the boxer is or how far the phone sits from them.
- **Image axes (MediaPipe PoseLandmarker):**
  - `x`: `0` (left) → `1` (right)
  - `y`: `0` (top) → `1` (bottom — downward is positive)
  - `z`: negative toward the camera lens, positive away from the lens (scaled roughly to hip/shoulder width by MediaPipe)
- **Chin approximation:** `chinY = nose.y + (shoulderMidY - nose.y) * 0.6`

---

## 2. Measured Elements & Values

| Element | Key in `src/live/reference.ts` | Ideal Range / Threshold | Unit | Source / Status |
| :--- | :--- | :--- | :--- | :--- |
| **Guard height (hand drop)** | `REFERENCE.handDrop` | Ideal `[-3.0, 0.15]`, falloff `0.60` (fault if `> 0.15` below chin line) | Shoulder widths (`sw`) | Coach estimate, to be tuned on real footage. Calibrator widens `hi` to `max(0.15, personalBaseline + 0.05)`. |
| **Elbow tuck (elbow flare)** | `REFERENCE.elbowFlareDeg` | Ideal `[0, 36]`, falloff `30` (fault if `> 36°` between torso and upper arm) | Degrees (`°`) | Coach estimate, to be tuned on real footage. |
| **Chin position (chin tuck)** | `REFERENCE.chinSpan` | Ideal `[0, 0.85]`, falloff `0.50` (fault if `(shoulderMidY - nose.y) / sw > 0.85`) | Shoulder widths (`sw`) | Coach estimate, to be tuned on real footage. Calibrator widens `hi` to `max(0.85, personalBaseline + 0.05)`. |
| **Stance width** | `REFERENCE.stanceRatio` | Ideal `[1.05, 2.20]`, falloff `0.50` (fault if `< 1.05` too narrow OR `> 2.20` too wide) | Ratio (`ankleDist / sw`) | Coach estimate, to be tuned on real footage. |
| **Jab / Cross trigger & retraction** | `REFERENCE.punchExtend` | Start `> 1.25`, retract `< 0.90` (hysteresis band) | Shoulder widths (`sw`) | Coach estimate, to be tuned on real footage. |
| **Toward-camera punch Z-thrust** | `REFERENCE.punchZThrust` | Start `> 1.35`, retract `< 0.75` (`-(wrist.z - shoulder.z) / sw`) | Shoulder widths (`sw`) | Coach estimate, to be tuned on real footage (compensates for 2D foreshortening when punching straight at the lens). |
| **Punch height gate** | `REFERENCE.punchHeight` | `dy ∈ [-0.90, 0.60]` relative to shoulder Y | Shoulder widths (`sw`) | Coach estimate, to be tuned on real footage (prevents hands resting at hips from counting as punches). |
| **Jab / Cross full extension (reach)** | `REFERENCE.punchReach` | Ideal `[1.45, 4.0]`, falloff `0.50` | Shoulder widths (`sw`) | Coach estimate, to be tuned on real footage. |
| **Hook elbow angle & lateral sweep** | `REFERENCE.hookElbowDeg`, `hookLateralSweepSw` | Apparent 2D elbow angle `[15°, 135°]` + wrist crosses midline by `≥ 0.55` | Degrees (`°`) & `sw` | Coach estimate, to be tuned on real footage. |
| **Uppercut vertical rise & speed** | `REFERENCE.uppercutRiseSw`, `uppercutVelocitySwPerSec` | Rise `≥ 0.55 sw` and upward speed `≥ 1.4 sw/s` from below shoulder | `sw` & `sw/s` | Coach estimate, to be tuned on real footage. |
| **Cross hip / shoulder rotation** | `REFERENCE.hipTurnGain`, `hipTurnMin` | Gain `≥ 0.20` above calibrated baseline (`defaultHipTurn = 0.10`); detector min `0.20` using `max(|Δz_hip|, |Δz_shoulder|) / sw` | Shoulder widths (`sw`) | Coach estimate, to be tuned on real footage. |
| **Guard return after punch** | `REFERENCE.guardReturnWindowMs` | Must return above `handDrop.hi` within `650` | Milliseconds (`ms`) | Coach estimate, to be tuned on real footage. |
| **Per-arm punch cooldown** | `REFERENCE.punchCooldownMs` | `250` | Milliseconds (`ms`) | Engineering anti-double-count debounce, to be tuned on real footage. |

---

## 3. Calibration, Framing & Coaching Cadence

| Parameter | Value | Unit | Notes |
| :--- | :--- | :--- | :--- |
| **Framing shoulder-width band** | `12%–45%` of frame width (`65–540 px`) | Fraction / px | `src/live/tracking.ts` — ensures upper body is neither cut off nor too tiny for MediaPipe. |
| **Landmark visibility cutoff** | `0.50` | MediaPipe confidence (0–1) | Joints below `0.50` are ignored by smoothing, scoring, and skeleton drawing. |
| **Landmark smoothing window** | `4` frames moving average | Frames | Reduces single-frame pose jitter without lagging fast punches. |
| **Calibration duration** | `3000` (`minValidFrames = 12`, `maxShoulderSpread = 0.25`, `maxGuardDrop = 0.45`) | `ms` / `sw` | Captures personal resting guard baseline before the round starts. |
| **Fault persistence & spoken cooldown** | `3` frames persistence, `600 ms` cue persistence, `4000 ms` max spoken rate | Frames / `ms` | Keeps coaching rhythm calm: at most one spoken correction every 4 seconds. |
| **Person-lost pause** | `> 1000` | `ms` | Pauses timer and scoring with `"Step back into view"` when the boxer leaves frame. |

---

## 4. Overall Form Score Weights

`WEIGHTS = { guard: 0.40, stance: 0.15, jab: 0.225, cross: 0.225 }` (missing components such as ankles out of frame or unthrown punches are omitted and remaining weights re-normalize to 100%).

## 5. How to Tune on Real Footage

1. Open the app with `?debug=1` on a phone during real shadowboxing.
2. Tap **Record test** to save a landmark-only JSON file (no video is ever recorded or uploaded).
3. Replay that JSON fixture in Vitest against `FormEngine` and `detectors.ts` to calibrate `src/live/reference.ts` on real boxers, then update this document and flip `REFERENCE_SOURCE` from `'coach-estimate'` to `'reference-standards'`.
