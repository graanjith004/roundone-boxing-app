import { describe, it, expect } from 'vitest';
import { FormEngine } from '../formScore';
import { PunchMachine, UNCLEAR_VIEW_MESSAGE } from '../punchMachine';
import { LandmarkList, POSE_INDEX as P } from '../types';
import type { Stance } from '../reference';

type Pt = [number, number, number?];

/** Clean standing orthodox guard at ~45-degree angle. Shoulder width = 0.16. */
function makeGuardPose(over: Partial<Record<keyof typeof P, Pt>> = {}, shiftX = 0, scale = 1): LandmarkList {
  const lm: LandmarkList = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0.1 }));
  const cx = 0.5 + shiftX;
  const base: Partial<Record<keyof typeof P, Pt>> = {
    NOSE: [cx, 0.22, -0.05],
    LEFT_SHOULDER: [cx - 0.08 * scale, 0.32, -0.02],
    RIGHT_SHOULDER: [cx + 0.08 * scale, 0.32, 0.02],
    LEFT_ELBOW: [cx - 0.06 * scale, 0.42, -0.05],
    RIGHT_ELBOW: [cx + 0.06 * scale, 0.42, -0.05],
    LEFT_WRIST: [cx - 0.04 * scale, 0.24, -0.08],
    RIGHT_WRIST: [cx + 0.04 * scale, 0.24, -0.08],
    LEFT_HIP: [cx - 0.06 * scale, 0.55, -0.01],
    RIGHT_HIP: [cx + 0.06 * scale, 0.55, 0.01],
    LEFT_KNEE: [cx - 0.07 * scale, 0.74, 0],
    RIGHT_KNEE: [cx + 0.07 * scale, 0.74, 0],
    LEFT_ANKLE: [cx - 0.12 * scale, 0.90, 0],
    RIGHT_ANKLE: [cx + 0.12 * scale, 0.90, 0],
  };
  for (const [k, v] of Object.entries({ ...base, ...over }) as [keyof typeof P, Pt][]) {
    lm[P[k]] = { x: v[0], y: v[1], z: v[2] ?? 0, visibility: 0.95 };
  }
  return lm;
}

/** Smoothly interpolate a 45-degree straight punch (guard -> out -> peak -> back) over ~300ms at 30fps. */
function makeStraightPunchFrames(side: 'L' | 'R'): LandmarkList[] {
  const dir = side === 'L' ? -1 : 1;
  const wristKey = side === 'L' ? 'LEFT_WRIST' : 'RIGHT_WRIST';
  const elbowKey = side === 'L' ? 'LEFT_ELBOW' : 'RIGHT_ELBOW';
  const shoulderX = side === 'L' ? 0.42 : 0.58;
  // Guard -> out -> peak -> hold -> back -> guard (10 frames = 333ms at 30fps)
  const fracs = [0, 0.35, 0.75, 1.0, 1.0, 0.65, 0.25, 0];
  return fracs.map((f) => {
    // At f=0: wrist near chin, elbow tucked. At f=1: arm straight out at 45 deg (~1.55 sw, elbow ~168 deg)
    const wx = shoulderX + dir * (0.04 * (1 - f) + 0.25 * f);
    const wy = 0.24 * (1 - f) + 0.30 * f;
    const ex = shoulderX + dir * (0.02 * (1 - f) + 0.125 * f);
    const ey = 0.42 * (1 - f) + 0.315 * f;
    const hipTurn = side === 'R' ? 0.05 * f : 0.01;
    return makeGuardPose({
      [wristKey]: [wx, wy, -0.08 - 0.05 * f],
      [elbowKey]: [ex, ey, -0.05],
      LEFT_HIP: [0.44, 0.55, hipTurn],
      RIGHT_HIP: [0.56, 0.55, -hipTurn],
    });
  });
}

describe('d20 Part 2: PunchMachine & FormEngine honest punch counting', () => {
  it('counts 0 punches in the 60-second still-seated-person simulation across all 4 depth-jitter levels', () => {
    const configs: [number, number][] = [
      [0, -0.3],
      [0.05, -0.4],
      [0.1, -0.4],
      [0.15, -0.4],
    ];

    for (const [zNoise, zBase] of configs) {
      let seed = 7;
      const r = () => {
        seed = (seed * 16807) % 2147483647;
        return seed / 2147483647;
      };
      const g = () => Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(6.2832 * r());

      const engine = new FormEngine(null, 'orthodox');
      let z = 0;
      for (let i = 0; i < 30 * 60; i++) {
        const t = i * 33.3;
        z = 0.9 * z + 0.436 * g() * zNoise;
        const lm: LandmarkList = Array.from({ length: 33 }, () => ({ x: 0.5, y: 1.4, z: 0, visibility: 0.1 }));
        const p = (k: number, x: number, y: number, zz = 0) => {
          lm[k] = { x: x + g() * 0.002, y: y + g() * 0.002, z: zz, visibility: 0.95 };
        };
        p(0, 0.51, 0.65, -0.3);
        p(11, 0.7, 0.78);
        p(12, 0.34, 0.84);
        p(13, 0.93, 0.99, -0.1);
        p(14, 0.32, 0.98, -0.15);
        p(15, 0.9, 0.99, -0.2);
        p(16, 0.43, 0.81, zBase + z);
        engine.update(lm, t);
      }

      const sum = engine.summary();
      expect(sum.jab_count).toBe(0);
      expect(sum.cross_count).toBe(0);
      expect(sum.hook_count).toBe(0);
      expect(sum.uppercut_count).toBe(0);
      expect(sum.avg_form_score).toBeNull();
    }
  });

  it('counts 0 punches when standing in guard completely still for 60 seconds', () => {
    const engine = new FormEngine(null, 'orthodox');
    for (let i = 0; i < 30 * 60; i++) {
      engine.update(makeGuardPose(), i * 33.3);
    }
    const sum = engine.summary();
    expect(sum.jab_count + sum.cross_count + sum.hook_count + sum.uppercut_count).toBe(0);
    expect(sum.avg_form_score).toBeNull();
  });

  it('counts 0 punches when touching face, fixing glasses, or scratching slowly for 60 seconds', () => {
    const engine = new FormEngine(null, 'orthodox');
    for (let i = 0; i < 30 * 60; i++) {
      const t = i * 33.3;
      const phase = (i % 90) / 90; // slow 3-second cycle
      const offset = Math.sin(phase * Math.PI * 2) * 0.03; // small face-touch/glasses motion
      const lm = makeGuardPose({
        RIGHT_WRIST: [0.52 + offset, 0.21 + offset * 0.5, -0.12],
        RIGHT_ELBOW: [0.57, 0.40, -0.05],
      });
      engine.update(lm, t);
    }
    const sum = engine.summary();
    expect(sum.jab_count + sum.cross_count + sum.hook_count + sum.uppercut_count).toBe(0);
    expect(sum.avg_form_score).toBeNull();
  });

  it('counts 0 punches when walking in and out of view for 60 seconds', () => {
    const engine = new FormEngine(null, 'orthodox');
    for (let i = 0; i < 30 * 60; i++) {
      const t = i * 33.3;
      const cyc = (i % 150) / 150;
      const shiftX = Math.sin(cyc * Math.PI * 2) * 0.25;
      const scale = 0.75 + 0.35 * Math.sin(cyc * Math.PI);
      const lm = makeGuardPose({}, shiftX, scale);
      engine.update(lm, t);
    }
    const sum = engine.summary();
    expect(sum.jab_count + sum.cross_count + sum.hook_count + sum.uppercut_count).toBe(0);
    expect(sum.avg_form_score).toBeNull();
  });

  it('counts 9 to 11 jabs and 9 to 11 crosses in a 60-second round at 45 degrees (both stances)', () => {
    const stances: Stance[] = ['orthodox', 'southpaw'];
    for (const stance of stances) {
      const engine = new FormEngine(null, stance);
      const leadSide: 'L' | 'R' = stance === 'orthodox' ? 'L' : 'R';
      const rearSide: 'L' | 'R' = stance === 'orthodox' ? 'R' : 'L';
      const jabFrames = makeStraightPunchFrames(leadSide);
      const crossFrames = makeStraightPunchFrames(rearSide);

      let frameIdx = 0;
      const push = (lm: LandmarkList) => {
        engine.update(lm, frameIdx * 33.3);
        frameIdx++;
      };

      // Initial guard frames
      for (let i = 0; i < 30; i++) push(makeGuardPose());

      // 10 jabs and 10 crosses spaced across 60 seconds
      for (let k = 0; k < 10; k++) {
        for (const f of jabFrames) push(f);
        for (let g = 0; g < 30; g++) push(makeGuardPose());
        for (const f of crossFrames) push(f);
        for (let g = 0; g < 30; g++) push(makeGuardPose());
      }

      // Pad remainder to 60s (1800 frames)
      while (frameIdx < 1800) push(makeGuardPose());

      const sum = engine.summary();
      expect(sum.jab_count).toBeGreaterThanOrEqual(9);
      expect(sum.jab_count).toBeLessThanOrEqual(11);
      expect(sum.cross_count).toBeGreaterThanOrEqual(9);
      expect(sum.cross_count).toBeLessThanOrEqual(11);
      expect(sum.avg_form_score).not.toBeNull();
      expect(sum.avg_form_score!).toBeGreaterThan(0);
    }
  });

  it('does not count a Z-only front-view thrust and reports unclear view message', () => {
    const pm = new PunchMachine('orthodox');
    const guard = makeGuardPose();
    const zThrust = makeGuardPose({ LEFT_WRIST: [0.46, 0.25, -0.45] }); // z jumps forward, XY barely moves

    pm.update(guard, 0);
    pm.update(guard, 33);
    const mid = pm.update(zThrust, 66);
    const back = pm.update(guard, 133);

    expect(mid.completed).toBeNull();
    expect(back.completed).toBeNull();
    expect(back.unclearViewMessage).toBe(UNCLEAR_VIEW_MESSAGE);
  });
});
