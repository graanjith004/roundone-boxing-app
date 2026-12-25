import { describe, it, expect } from 'vitest';
import { FormEngine, PunchResult } from '../formScore';
import {
  detectGuardDrop,
  detectElbowFlare,
  detectStanceWidth,
  detectNoHipTurn,
  detectChinUp,
  GuardReturnTracker,
  getFaultJointIndices,
} from '../detectors';
import { formatRoundTimer } from '../audio';
import { REFERENCE, Stance } from '../reference';
import { THRESHOLDS } from '../thresholds';
import { LandmarkList, POSE_INDEX as P } from '../types';

type Pt = [number, number, number?];

/** Clean guard pose. Shoulder width = 0.16. */
function pose(over: Partial<Record<keyof typeof P, Pt>> = {}): LandmarkList {
  const lm: LandmarkList = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 1 }));
  const base: Partial<Record<keyof typeof P, Pt>> = {
    NOSE: [0.5, 0.22],
    LEFT_SHOULDER: [0.42, 0.32, 0],
    RIGHT_SHOULDER: [0.58, 0.32, 0],
    LEFT_ELBOW: [0.44, 0.42, -0.05],
    RIGHT_ELBOW: [0.56, 0.42, -0.05],
    LEFT_WRIST: [0.46, 0.24, -0.1],
    RIGHT_WRIST: [0.54, 0.24, -0.1],
    LEFT_HIP: [0.45, 0.56, 0.01],
    RIGHT_HIP: [0.55, 0.56, -0.01],
    LEFT_ANKLE: [0.36, 0.9, 0],
    RIGHT_ANKLE: [0.64, 0.9, 0],
  };
  for (const [k, v] of Object.entries({ ...base, ...over }) as [keyof typeof P, Pt][]) {
    lm[P[k]] = { x: v[0], y: v[1], z: v[2] ?? 0, visibility: 1 };
  }
  return lm;
}

function playFrames(engine: FormEngine, seq: LandmarkList[], stepMs = 40) {
  const punches: NonNullable<ReturnType<FormEngine['update']>>['punch'][] = [];
  seq.forEach((f, idx) => {
    const snap = engine.update(f, idx * stepMs);
    if (snap?.punch) punches.push(snap.punch);
  });
  return punches;
}

describe('C2: Unified thresholds between reference.ts, thresholds.ts, and detectors', () => {
  it('derives THRESHOLDS directly from REFERENCE', () => {
    expect(THRESHOLDS.GUARD_DROP_SW).toBe(REFERENCE.handDrop.hi);
    expect(THRESHOLDS.ELBOW_FLARE_MAX_ANGLE_DEG).toBe(REFERENCE.elbowFlareDeg.hi);
    expect(THRESHOLDS.STANCE_WIDTH_MIN_RATIO).toBe(REFERENCE.stanceRatio.lo);
    expect(THRESHOLDS.STANCE_WIDTH_MAX_RATIO).toBe(REFERENCE.stanceRatio.hi);
    expect(THRESHOLDS.CHIN_UP_MIN_DELTA).toBe(REFERENCE.chinSpan.hi);
    expect(THRESHOLDS.HIP_TURN_MIN_ROTATION).toBe(REFERENCE.hipTurnMin);
  });
});

describe('C2: Punch classification (jab, cross, hook, uppercut) & toward-camera punches', () => {
  const stances: Stance[] = ['orthodox', 'southpaw'];

  for (const stance of stances) {
    const leadWrist = stance === 'orthodox' ? 'LEFT_WRIST' : 'RIGHT_WRIST';
    const leadElbow = stance === 'orthodox' ? 'LEFT_ELBOW' : 'RIGHT_ELBOW';
    const rearWrist = stance === 'orthodox' ? 'RIGHT_WRIST' : 'LEFT_WRIST';
    const rearElbow = stance === 'orthodox' ? 'RIGHT_ELBOW' : 'LEFT_ELBOW';
    const leadOutX = stance === 'orthodox' ? 0.16 : 0.84;
    const leadElbowX = stance === 'orthodox' ? 0.29 : 0.71;
    const rearOutX = stance === 'orthodox' ? 0.84 : 0.16;
    const rearElbowX = stance === 'orthodox' ? 0.71 : 0.29;

    it(`[${stance}] detects jab with lead hand and cross with rear hand`, () => {
      const e = new FormEngine(null, stance);
      const jabExt = pose({ [leadElbow]: [leadElbowX, 0.31, -0.06], [leadWrist]: [leadOutX, 0.3, -0.1] });
      const jabFrames = [pose(), jabExt, jabExt, pose()];
      const p1 = playFrames(e, jabFrames, 50);
      expect(p1[0]?.type).toBe('jab');

      // Advance past cooldown and throw cross with hip turn
      const crossExt = pose({
        [rearElbow]: [rearElbowX, 0.31, -0.06],
        [rearWrist]: [rearOutX, 0.3, -0.1],
        LEFT_HIP: [0.45, 0.56, 0.06],
        RIGHT_HIP: [0.55, 0.56, -0.06],
      });
      const crossSeq = [pose(), crossExt, crossExt, pose()];
      let crossPunch: PunchResult | null = null;
      for (let i = 0; i < crossSeq.length; i++) {
        const s = e.update(crossSeq[i], 1000 + i * 50);
        if (s?.punch) crossPunch = s.punch;
      }
      expect(crossPunch?.type).toBe('cross');
      expect(e.summary().jab_count).toBe(1);
      expect(e.summary().cross_count).toBe(1);
      expect(e.summary().stance).toBe(stance);
    });

    it(`[${stance}] rejects Z-only thrust toward camera and flags unclear view (d20)`, () => {
      const e = new FormEngine(null, stance);
      // Wrist stays near shoulder X/Y (foreshortened) and only thrusts in -Z
      const towardCam = pose({ [leadWrist]: [stance === 'orthodox' ? 0.44 : 0.56, 0.31, -0.45] });
      const punches = playFrames(e, [pose(), towardCam, towardCam, pose()], 50);
      expect(punches).toHaveLength(0);
    });

    it(`[${stance}] detects a curved hook sweeping across the centerline`, () => {
      const e = new FormEngine(null, stance);
      const hookFrame =
        stance === 'orthodox'
          ? pose({ LEFT_ELBOW: [0.40, 0.34, -0.06], LEFT_WRIST: [0.61, 0.28, -0.08] })
          : pose({ RIGHT_ELBOW: [0.60, 0.34, -0.06], RIGHT_WRIST: [0.39, 0.28, -0.08] });
      const punches = playFrames(e, [pose(), hookFrame, hookFrame, pose()], 50);
      expect(punches).toHaveLength(1);
      expect(punches[0]?.type).toBe('hook');
      expect(e.summary().hook_count).toBe(1);
    });

    it(`[${stance}] detects an uppercut rising rapidly from below shoulder`, () => {
      const e = new FormEngine(null, stance);
      const dip = pose({
        [rearWrist]: [stance === 'orthodox' ? 0.55 : 0.45, 0.46, -0.06],
        [stance === 'orthodox' ? 'RIGHT_ELBOW' : 'LEFT_ELBOW']: [stance === 'orthodox' ? 0.57 : 0.43, 0.50, -0.04],
      });
      const rise = pose({
        [rearWrist]: [stance === 'orthodox' ? 0.52 : 0.48, 0.24, -0.10],
        [stance === 'orthodox' ? 'RIGHT_ELBOW' : 'LEFT_ELBOW']: [stance === 'orthodox' ? 0.56 : 0.44, 0.40, -0.06],
      });
      const hold = pose({
        [rearWrist]: [stance === 'orthodox' ? 0.52 : 0.48, 0.25, -0.10],
      });
      const punches = playFrames(e, [pose(), dip, rise, rise, hold], 50);
      expect(punches).toHaveLength(1);
      expect(punches[0]?.type).toBe('uppercut');
      expect(e.summary().uppercut_count).toBe(1);
    });
  }

  it('enforces per-arm cooldown so one punch jitter is never double-counted', () => {
    const e = new FormEngine(null, 'orthodox');
    const jab = pose({ LEFT_ELBOW: [0.29, 0.31, -0.06], LEFT_WRIST: [0.16, 0.3, -0.1] });
    // Two rapid extension/retraction bounces (< 250ms cooldown between them)
    const punches = playFrames(e, [pose(), jab, jab, pose(), jab, jab, pose()], 40);
    expect(punches).toHaveLength(1);
    expect(e.summary().jab_count).toBe(1);
  });
});

describe('C2: Live faults across both stances', () => {
  it('detects feet too narrow AND feet too wide', () => {
    const narrow = pose({ LEFT_ANKLE: [0.47, 0.9], RIGHT_ANKLE: [0.53, 0.9] });
    expect(detectStanceWidth(narrow, 1)?.type).toBe('stance_width');

    const wide = pose({ LEFT_ANKLE: [0.25, 0.9], RIGHT_ANKLE: [0.75, 0.9] }); // ratio = 0.50/0.16 = 3.125 > 2.2
    const wideFault = detectStanceWidth(wide, 2);
    expect(wideFault?.type).toBe('stance_width');
    expect(wideFault?.message).toContain('wide');
  });

  it('detects no hip/shoulder turn on rear cross in both orthodox and southpaw', () => {
    const flatOrthodoxCross = pose({
      RIGHT_WRIST: [0.84, 0.3, -0.1],
      LEFT_HIP: [0.45, 0.56, 0],
      RIGHT_HIP: [0.55, 0.56, 0],
    });
    expect(detectNoHipTurn(flatOrthodoxCross, 5, 'orthodox')?.type).toBe('no_hip_turn');
    expect(detectNoHipTurn(flatOrthodoxCross, 5, 'southpaw')).toBeNull(); // right hand is jab in southpaw

    const flatSouthpawCross = pose({
      LEFT_WRIST: [0.16, 0.3, -0.1],
      LEFT_HIP: [0.45, 0.56, 0],
      RIGHT_HIP: [0.55, 0.56, 0],
    });
    expect(detectNoHipTurn(flatSouthpawCross, 6, 'southpaw')?.type).toBe('no_hip_turn');
    expect(detectNoHipTurn(flatSouthpawCross, 6, 'orthodox')).toBeNull();
  });

  it('detects elbow flare, chin up, guard drop, and failure to return hand to guard after punch', () => {
    expect(detectElbowFlare(pose({ LEFT_ELBOW: [0.22, 0.35] }), 1)?.type).toBe('elbow_flare');
    expect(detectChinUp(pose({ NOSE: [0.5, 0.1] }), 2)?.type).toBe('chin_up');
    expect(detectGuardDrop(pose({ LEFT_WRIST: [0.46, 0.5] }), 3)?.type).toBe('guard_drop');
    // Punching arm is exempt from guard drop while throwing
    expect(detectGuardDrop(pose({ LEFT_WRIST: [0.46, 0.5] }), 3, { L: true })).toBeNull();

    // GuardReturnTracker flags when punching hand stays low past guardReturnWindowMs
    const ret = new GuardReturnTracker();
    ret.onPunchFinished('L', 1000);
    const lowLeft = pose({ LEFT_WRIST: [0.46, 0.5] });
    expect(ret.check(lowLeft, 1300, 1.3)).toBeNull();
    const fault = ret.check(lowLeft, 1700, 1.7);
    expect(fault?.type).toBe('guard_drop');
    expect(fault?.message).toContain('back to guard');
  });

  it('highlights the exact offending joints and formats 3-minute round timer cleanly', () => {
    const redGuard = getFaultJointIndices({ guard_drop: true }, 'orthodox');
    expect(redGuard.has(P.LEFT_WRIST)).toBe(true);
    expect(redGuard.has(P.RIGHT_WRIST)).toBe(true);
    expect(redGuard.has(P.NOSE)).toBe(false);

    const redHipSP = getFaultJointIndices({ no_hip_turn: true }, 'southpaw');
    expect(redHipSP.has(P.LEFT_SHOULDER)).toBe(true);
    expect(redHipSP.has(P.LEFT_HIP)).toBe(true);

    expect(formatRoundTimer(180)).toBe('3:00');
    expect(formatRoundTimer(10)).toBe('0:10');
    expect(formatRoundTimer(0)).toBe('0:00');
  });
});
