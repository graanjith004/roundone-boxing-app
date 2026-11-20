# RoundOne AI - Live Pose Scoring: Antigravity Prompts

## Research findings (from the current code)

- `src/screens/LiveCoachScreen.tsx`: the camera opens and the video plays, but `processFrame` only receives frames from `demo-round.json`. Real camera frames never reach the detectors.
- `package.json` already includes `@mediapipe/tasks-vision`, but no file in `src/` imports `PoseLandmarker`. Live pose detection is not connected.
- `src/live/detectors.ts`: guard drop, elbow flare, stance width, hip turn and chin up detectors exist and take 33 MediaPipe landmarks. `PunchTracker` counts arm extension only. It does not tell a jab from a cross and does not score anything.
- Pose runs on the phone, so this feature does not need the Cloud Run backend. It can be built and tested while billing is blocked.

## Prompt 1 (baby step): connect the real camera to pose tracking

Paste this into Antigravity:

> Project: C:\google-hackathon\round-ai. Read docs/PROGRESS.md and src/screens/LiveCoachScreen.tsx first.
>
> Goal: in "Real Camera Mode", draw a live skeleton over the boxer from the phone camera. Do not add scoring yet.
>
> Steps:
> 1. Create src/live/poseTracker.ts. It loads `PoseLandmarker` from `@mediapipe/tasks-vision` (check the installed version's API before writing code), with `runningMode: 'VIDEO'` and `numPoses: 1`. Expose `init()` and `detect(video, timestampMs)` that returns the 33-landmark list or null.
> 2. Serve the WASM and the `pose_landmarker_lite` model from `public/` so video never leaves the device. Do not load video to any external service.
> 3. In LiveCoachScreen.tsx, when `demoMode` is false and the camera is active, run a `requestAnimationFrame` loop that calls `detect` on the video element and passes the result to the existing `drawSkeleton`. Stop the loop when the round ends or the camera stops.
> 4. Keep the demo-frame path unchanged for Demo Mode.
>
> Done when:
> - Pointing a phone camera at a person draws a skeleton that follows their body.
> - Demo Mode still works.
> - `npm test` passes (add one test for poseTracker with a mocked detector).
> - Devtools Network shows no upload of video frames.
>
> Do not change the detectors, the scoring, or the Cloud Run code in this step. Summarize what changed and what you tested.

## Prompt 2 (baby step): stance score and jab/cross counts

Run this only after Prompt 1 is done and working.

> Project: C:\google-hackathon\round-ai. Read docs/LIVE-POSE-SCORING-PROMPTS.md and src/live/detectors.ts first.
>
> Goal: while a camera round runs, show a rough 0-100 STANCE score, a JAB count and a CROSS count. The score is an estimate for coaching, not a judged result.
>
> Steps:
> 1. Create src/live/scoring.ts with pure functions (no React):
>    - `stanceScore(landmarks)`: start at 100. Subtract points for each existing fault: guard drop (30), elbow flare (20), stance width (20), chin up (15), no hip turn (15). Clamp to 0-100. Reuse the detectors in detectors.ts.
>    - `classifyPunch(events)`: a punch is a wrist moving from near the shoulder to far from it (use the same thresholds as PunchTracker, per arm). Assume an orthodox stance: the left wrist is the lead hand, so a lead-hand punch is a JAB, and a rear-hand punch within 300 ms of a hip turn is a CROSS. Return counts.
> 2. Add a stance score and the JAB and CROSS counts to the live overlay in LiveCoachScreen.tsx, next to PUNCHES.
> 3. Add the average stance score, JAB count and CROSS count to the round summary that `submitRoundReview` returns, and show them in RoundSummaryScreen.tsx.
> 4. Write unit tests for `stanceScore` and `classifyPunch` using fixed landmark fixtures (one clean guard, one with the guard dropped, one jab, one cross).
>
> Done when:
> - Tests pass.
> - The overlay shows a score and counts during a real camera round.
> - The summary shows the same numbers.
>
> Label the score "estimate" in the UI. Do not change the Cloud Run backend in this step. Summarize the thresholds you used so they can be tuned.

## Notes for you

- The score and jab/cross split are estimates from a single camera angle. Say so in the demo rather than presenting them as judged scores.
- Thresholds in `thresholds.ts` will need tuning by testing with real footage from the phone.
- I checked the code, not the live MediaPipe documentation. Antigravity should confirm the `PoseLandmarker` API against the installed package version.
