import { describe, it, expect } from 'vitest';
import {
  detectGuardDrop,
  detectElbowFlare,
  detectStanceWidth,
  detectNoHipTurn,
  detectChinUp,
  PunchTracker,
} from '../../src/live/detectors';
import { LandmarkList, POSE_INDEX } from '../../src/live/types';
import fs from 'fs';
import path from 'path';

function createCleanPose(): LandmarkList {
  const lm: LandmarkList = new Array(33).fill(null).map(() => ({ x: 0.5, y: 0.5, z: 0 }));
  lm[POSE_INDEX.NOSE] = { x: 0.5, y: 0.22, z: 0 };
  lm[POSE_INDEX.LEFT_SHOULDER] = { x: 0.42, y: 0.32, z: 0 };
  lm[POSE_INDEX.RIGHT_SHOULDER] = { x: 0.58, y: 0.32, z: 0 };
  lm[POSE_INDEX.LEFT_ELBOW] = { x: 0.44, y: 0.42, z: -0.05 };
  lm[POSE_INDEX.RIGHT_ELBOW] = { x: 0.56, y: 0.42, z: -0.05 };
  lm[POSE_INDEX.LEFT_WRIST] = { x: 0.46, y: 0.24, z: -0.10 };
  lm[POSE_INDEX.RIGHT_WRIST] = { x: 0.54, y: 0.24, z: -0.10 };
  lm[POSE_INDEX.LEFT_HIP] = { x: 0.45, y: 0.56, z: 0.05 };
  lm[POSE_INDEX.RIGHT_HIP] = { x: 0.55, y: 0.56, z: -0.05 };
  lm[POSE_INDEX.LEFT_ANKLE] = { x: 0.36, y: 0.90, z: 0 };
  lm[POSE_INDEX.RIGHT_ANKLE] = { x: 0.64, y: 0.90, z: 0 };
  return lm;
}

describe('Phase 4: Form Mistake Detectors', () => {
  it('clean form emits no faults', () => {
    const cleanPose = createCleanPose();
    expect(detectGuardDrop(cleanPose, 1)).toBeNull();
    expect(detectElbowFlare(cleanPose, 1)).toBeNull();
    expect(detectStanceWidth(cleanPose, 1)).toBeNull();
    expect(detectNoHipTurn(cleanPose, 1)).toBeNull();
    expect(detectChinUp(cleanPose, 1)).toBeNull();
  });

  it('detects guard_drop when wrist drops below chin line', () => {
    const pose = createCleanPose();
    // Drop right wrist to waist height
    pose[POSE_INDEX.RIGHT_WRIST] = { x: 0.55, y: 0.48, z: 0 };
    const fault = detectGuardDrop(pose, 12);
    expect(fault).not.toBeNull();
    expect(fault?.type).toBe('guard_drop');
  });

  it('detects elbow_flare when elbow angle widens', () => {
    const pose = createCleanPose();
    // Flare right elbow away from torso
    pose[POSE_INDEX.RIGHT_ELBOW] = { x: 0.78, y: 0.36, z: 0 };
    const fault = detectElbowFlare(pose, 20);
    expect(fault).not.toBeNull();
    expect(fault?.type).toBe('elbow_flare');
  });

  it('detects stance_width when ankles are too narrow', () => {
    const pose = createCleanPose();
    // Narrow ankles
    pose[POSE_INDEX.LEFT_ANKLE] = { x: 0.49, y: 0.90, z: 0 };
    pose[POSE_INDEX.RIGHT_ANKLE] = { x: 0.51, y: 0.90, z: 0 };
    const fault = detectStanceWidth(pose, 28);
    expect(fault).not.toBeNull();
    expect(fault?.type).toBe('stance_width');
  });

  it('detects no_hip_turn when punch thrown with flat hips', () => {
    const pose = createCleanPose();
    // Extend right punch
    pose[POSE_INDEX.RIGHT_WRIST] = { x: 0.62, y: 0.30, z: -0.40 };
    pose[POSE_INDEX.LEFT_HIP].z = 0;
    pose[POSE_INDEX.RIGHT_HIP].z = 0;
    const fault = detectNoHipTurn(pose, 42);
    expect(fault).not.toBeNull();
    expect(fault?.type).toBe('no_hip_turn');
  });

  it('detects chin_up when nose elevated excessively', () => {
    const pose = createCleanPose();
    // Chin exposed / nose way up
    pose[POSE_INDEX.NOSE] = { x: 0.5, y: 0.10, z: 0 };
    const fault = detectChinUp(pose, 52);
    expect(fault).not.toBeNull();
    expect(fault?.type).toBe('chin_up');
  });

  it('tracks punch count on arm extension cycle', () => {
    const tracker = new PunchTracker();
    const pose = createCleanPose();
    expect(tracker.getCount()).toBe(0);

    // Punch extension
    pose[POSE_INDEX.LEFT_WRIST] = { x: 0.35, y: 0.30, z: -0.40 };
    tracker.update(pose);
    expect(tracker.getCount()).toBe(1);

    // Retract
    pose[POSE_INDEX.LEFT_WRIST] = { x: 0.46, y: 0.24, z: -0.10 };
    tracker.update(pose);
    expect(tracker.getCount()).toBe(1);

    // Second punch
    pose[POSE_INDEX.RIGHT_WRIST] = { x: 0.65, y: 0.30, z: -0.40 };
    tracker.update(pose);
    expect(tracker.getCount()).toBe(2);
  });

  it('replays sample-round.json fixture through detectors and catches injected faults', () => {
    const fixturePath = path.resolve(process.cwd(), 'src/live/__tests__/fixtures/sample-round.json');
    if (!fs.existsSync(fixturePath)) return;
    const raw = fs.readFileSync(fixturePath, 'utf8');
    const frames = JSON.parse(raw);
    expect(frames.length).toBe(60);

    const detectedTypes = new Set<string>();
    for (const frame of frames) {
      const g = detectGuardDrop(frame.landmarks, frame.ts);
      if (g) detectedTypes.add(g.type);

      const e = detectElbowFlare(frame.landmarks, frame.ts);
      if (e) detectedTypes.add(e.type);

      const s = detectStanceWidth(frame.landmarks, frame.ts);
      if (s) detectedTypes.add(s.type);

      const h = detectNoHipTurn(frame.landmarks, frame.ts);
      if (h) detectedTypes.add(h.type);

      const c = detectChinUp(frame.landmarks, frame.ts);
      if (c) detectedTypes.add(c.type);
    }

    expect(detectedTypes.has('guard_drop')).toBe(true);
    expect(detectedTypes.has('elbow_flare')).toBe(true);
    expect(detectedTypes.has('stance_width')).toBe(true);
    expect(detectedTypes.has('no_hip_turn')).toBe(true);
    expect(detectedTypes.has('chin_up')).toBe(true);
  });
});
