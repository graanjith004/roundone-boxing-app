# RoundOne AI — Landmark Recording Guide (d20 Calibration)

This guide explains how to record real **landmark-only** JSON files (no video is ever saved or uploaded) so the thresholds in `src/live/reference.ts` (`GATES_CONFIG`, `PUNCH_MACHINE_CONFIG`, `SCORER_CONFIG`, `PASS_CRITERIA_CONFIG`) can be tuned against real phone cameras.

## 1. Open the Debug Recorder
1. Open RoundOne AI on your phone or laptop with `?debug=1` at the end of the URL (for example `http://localhost:5173/?debug=1`).
2. Go to **Train with AI**.
3. Scroll to the dashed **Debug landmarks only (no video)** bar under the camera view.
4. Pick the test case from the dropdown (or type a short label), tap **Start Camera**, then tap **Record test**.
5. After 60 seconds, tap **Stop & Download JSON**. Your browser saves `roundone-landmarks-<case-name>-<timestamp>.json`.

## 2. The 8 Recording Cases (60 seconds each)

| Case name | Setup | What to do for 60 seconds | Expected result |
|---|---|---|---|
| `sitting-still` | Seated at a desk or chair, chin resting on hand, hips out of frame | Stay still; let natural camera noise run | 0 punches, no score |
| `standing-still` | Standing at 45° angle, head to knees visible, good guard | Hold your boxing guard completely still | 0 punches, no score |
| `face-touch-glasses` | Standing or seated, normal light | Slowly touch your face, adjust glasses, scratch cheek/head | 0 punches, no score |
| `walking-in-out` | Standing in room | Walk into frame, step closer, step back, walk out and back in | 0 punches, no score |
| `backlight-window` | Stand with a bright window directly behind you | Hold guard in front of bright backlight | LightGate pauses with `"The light is behind you. Turn to face it."` |
| `10-jabs-10-crosses-45deg-orthodox` | Standing at 45° angle, orthodox stance, head to knees visible | Throw 10 clear jabs and 10 clear crosses with brief pauses | 9–11 jabs, 9–11 crosses, real score shown |
| `10-jabs-10-crosses-45deg-southpaw` | Standing at 45° angle, southpaw stance, head to knees visible | Throw 10 clear jabs and 10 clear crosses with brief pauses | 9–11 jabs, 9–11 crosses, real score shown |
| `good-guard` | Standing at 45° angle, gloves at cheekbones | Hold a high, tight guard for 60s (throw a few clean jabs) | No `"Bring your gloves back to your cheeks."` cue |

## 3. Privacy & Replay
- Every JSON file contains **only** 33 normalized `(x, y, z, visibility)` landmark points per frame and timestamps — **zero video, zero images, zero audio**.
- Place recorded files in `src/live/__tests__/fixtures/` and replay them through `RoundController`, `PunchMachine`, `FormEngine`, and `CueDirector` with `npm test` to tune the estimates in `src/live/reference.ts`.
