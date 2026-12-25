import { describe, expect, it } from 'vitest';
import { POSE_INDEX as P, type LandmarkList } from '../types';
import {
  LightGate,
  computePersonBox,
  evaluateLightGate,
  samplePersonLightingFromRgba,
} from '../lightGate';
import { evaluateBodyGate } from '../bodyGate';
import { evaluatePostureGate } from '../postureGate';
import { MotionGate } from '../motionGate';
import { RoundController } from '../roundController';

function makeStandingLandmarks(): LandmarkList {
  const lm: LandmarkList = Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    z: 0,
    visibility: 0.1,
  }));
  const set = (idx: number, x: number, y: number, vis = 0.95) => {
    lm[idx] = { x, y, z: 0, visibility: vis };
  };
  set(P.NOSE, 0.5, 0.18);
  set(P.LEFT_SHOULDER, 0.58, 0.30);
  set(P.RIGHT_SHOULDER, 0.42, 0.30);
  set(P.LEFT_ELBOW, 0.60, 0.42);
  set(P.RIGHT_ELBOW, 0.40, 0.42);
  set(P.LEFT_WRIST, 0.55, 0.28);
  set(P.RIGHT_WRIST, 0.45, 0.28);
  set(P.LEFT_HIP, 0.56, 0.55);
  set(P.RIGHT_HIP, 0.44, 0.55);
  set(P.LEFT_KNEE, 0.56, 0.76);
  set(P.RIGHT_KNEE, 0.44, 0.76);
  set(P.LEFT_ANKLE, 0.57, 0.94);
  set(P.RIGHT_ANKLE, 0.43, 0.94);
  return lm;
}

describe('d20 Part 1: LightGate, BodyGate, PostureGate, Seated mode, MotionGate & RoundController', () => {
  it('LightGate detects dark person with bright window behind head and auto-resumes when cleared', () => {
    const lm = makeStandingLandmarks();
    const box = computePersonBox(lm);
    const W = 24;
    const H = 18;
    const rgba = new Uint8ClampedArray(W * H * 4);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const idx = (y * W + x) * 4;
        const inPerson =
          x >= Math.floor(box.x0 * W) &&
          x < Math.ceil(box.x1 * W) &&
          y >= Math.floor(box.y0 * H) &&
          y < Math.ceil(box.y1 * H);
        // Dark person (luma ~45), bright window background (luma ~230)
        const val = inPerson ? 45 : 230;
        rgba[idx] = val;
        rgba[idx + 1] = val;
        rgba[idx + 2] = val;
        rgba[idx + 3] = 255;
      }
    }
    const sample = samplePersonLightingFromRgba(rgba, W, H, box);
    const evalRes = evaluateLightGate(sample);
    expect(evalRes.pass).toBe(false);
    expect(evalRes.condition).toBe('backlight');
    expect(evalRes.message).toBe('The light is behind you. Turn to face it.');

    // Hysteresis pauses on 2 bad frames and auto-resumes on 2 good frames
    const gate = new LightGate();
    expect(gate.update(sample).pass).toBe(true);
    expect(gate.update(sample).pass).toBe(false);
    const goodSample = { meanLuma: 140, subjectLuma: 145, backgroundLuma: 135, darkPct: 0.05, clippedBrightPct: 0.01 };
    expect(gate.update(goodSample).pass).toBe(false);
    expect(gate.update(goodSample).pass).toBe(true);
  });

  it('BodyGate requires head to knees in standing mode, never invents joints, and names missing knees', () => {
    const lm = makeStandingLandmarks();
    expect(evaluateBodyGate(lm).pass).toBe(true);

    // Hide knees (simulating seated/close framing)
    lm[P.LEFT_KNEE].visibility = 0.1;
    lm[P.RIGHT_KNEE].visibility = 0.1;
    const missingKnees = evaluateBodyGate(lm);
    expect(missingKnees.pass).toBe(false);
    expect(missingKnees.missingParts).toContain('knees');
    expect(missingKnees.message).toBe("I can't see your knees. Step back a little.");

    // Seated mode does NOT require hips or knees
    lm[P.LEFT_HIP].visibility = 0.1;
    lm[P.RIGHT_HIP].visibility = 0.1;
    expect(evaluateBodyGate(lm, { seatedMode: true }).pass).toBe(true);
  });

  it('PostureGate blocks sitting/unsure in standing mode and always passes in seated mode without saying stand up', () => {
    const standing = makeStandingLandmarks();
    expect(evaluatePostureGate(standing).pass).toBe(true);
    expect(evaluatePostureGate(standing).posture).toBe('standing');

    // Sitting: knees at nearly the same Y as hips
    const sitting = makeStandingLandmarks();
    sitting[P.LEFT_KNEE].y = 0.58;
    sitting[P.RIGHT_KNEE].y = 0.58;
    const sitRes = evaluatePostureGate(sitting);
    expect(sitRes.pass).toBe(false);
    expect(sitRes.posture).toBe('sitting');
    expect(sitRes.message).toBe('Please stand in your boxing stance to start.');

    // Unsure (between sitting & standing) -> treated as not ready
    const unsure = makeStandingLandmarks();
    unsure[P.LEFT_KNEE].y = 0.66; // ratio = 0.11 / 0.25 = 0.44 (between 0.38 and 0.52)
    unsure[P.RIGHT_KNEE].y = 0.66;
    const unsureRes = evaluatePostureGate(unsure);
    expect(unsureRes.pass).toBe(false);
    expect(unsureRes.posture).toBe('unsure');

    // Seated mode passes and never says stand up
    const seatedRes = evaluatePostureGate(sitting, { seatedMode: true });
    expect(seatedRes.pass).toBe(true);
    expect(seatedRes.posture).toBe('seated_mode');
    expect(seatedRes.message).toBeNull();
  });

  it('MotionGate pauses scoring at 5s with a single prompt, and pauses timer at 15s until Resume', () => {
    const lm = makeStandingLandmarks();
    const mg = new MotionGate();

    expect(mg.update(lm, 0).status).toBe('active');
    expect(mg.update(lm, 4000).allowScoring).toBe(true);

    // At 5s: still -> pauses scoring, emits prompt ONCE
    const at5s = mg.update(lm, 5100);
    expect(at5s.status).toBe('still');
    expect(at5s.allowScoring).toBe(false);
    expect(at5s.pauseTimer).toBe(false);
    expect(at5s.promptOnce).toBe('Ready when you are. Throw your first jab.');

    // At 7s: still, prompt is NOT repeated
    const at7s = mg.update(lm, 7000);
    expect(at7s.promptOnce).toBeNull();
    expect(at7s.pauseTimer).toBe(false);

    // At 15s: pauses timer
    const at15s = mg.update(lm, 15100);
    expect(at15s.status).toBe('paused_still');
    expect(at15s.pauseTimer).toBe(true);

    // Resume resets timer
    mg.resume(16000);
    expect(mg.update(lm, 16100).status).toBe('active');
  });

  it('RoundController enforces strict gate order (Light > Body > Posture > Motion) and runs during round', () => {
    const ctrl = new RoundController();
    const lm = makeStandingLandmarks();
    const goodLight = { meanLuma: 140, subjectLuma: 145, backgroundLuma: 135, darkPct: 0.05, clippedBrightPct: 0.01 };
    const badLight = { meanLuma: 140, subjectLuma: 40, backgroundLuma: 225, darkPct: 0.1, clippedBrightPct: 0.1 };

    // Setup -> ready
    expect(ctrl.step({ landmarks: lm, lightSample: goodLight, nowMs: 0 }).phase).toBe('ready');

    // Start round -> active
    ctrl.startRound(1000);
    expect(ctrl.step({ landmarks: lm, lightSample: goodLight, nowMs: 1000 }).phase).toBe('active');

    // Mid-round backlight pauses round & timer
    ctrl.step({ landmarks: lm, lightSample: badLight, nowMs: 1300 });
    const paused = ctrl.step({ landmarks: lm, lightSample: badLight, nowMs: 1600 });
    expect(paused.phase).toBe('paused');
    expect(paused.pauseReason).toBe('light');
    expect(paused.pauseTimer).toBe(true);
    expect(paused.allowScoring).toBe(false);
    expect(paused.gateMessage).toBe('The light is behind you. Turn to face it.');
  });
});
