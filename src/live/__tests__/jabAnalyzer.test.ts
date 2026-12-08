import { describe, it, expect } from 'vitest';
import {
  CalibrationSample,
  LiveJabDetector,
  evaluateCalibrationAlignment,
  evaluateJabSequence,
} from '../jabAnalyzer';
import { assessLighting } from '../cameraReadiness';
import { LandmarkList, POSE_INDEX as P } from '../types';
import type { CameraAngle } from '../referenceLibrary';
import type { Stance } from '../reference';

type Pt = [number, number, number?, number?];

/**
 * Generates a realistic 33-landmark boxing pose for Orthodox or Southpaw across camera angles.
 * Torso height = 0.30 (shoulderMid y=0.30, hipMid y=0.60).
 */
function buildFrame(
  opts: {
    stance?: Stance;
    angle?: CameraAngle;
    /** 0 = guard, 1 = full crisp jab extension */
    ext?: number;
    /** Optional pre-punch or mid-punch vertical drop of lead wrist (positive = lower) */
    leadDrop?: number;
    /** Optional rear hand vertical drop below cheek (positive = dropped!) */
    rearDrop?: number;
    /** Optional peak elbow bend reduction (0 = full ~168°, 1 = short ~115°) */
    shortArm?: number;
    /** Optional forward torso lean in image X */
    leanX?: number;
    /** Optional vertical arc/loop deviation */
    arcY?: number;
    /** Optional landmark visibility override */
    vis?: number;
    /** Optional rear wrist visibility override (e.g. side-view occlusion) */
    rearWristVis?: number;
    /** Optional rear arm extension (to simulate throwing a Cross instead of a Jab) */
    rearExt?: number;
    /** Optional hook sweep across centerline */
    hookSweep?: boolean;
  } = {},
): LandmarkList {
  const stance = opts.stance ?? 'orthodox';
  const angle = opts.angle ?? '45-degree';
  const ext = opts.ext ?? 0;
  const leadDrop = opts.leadDrop ?? 0;
  const rearDrop = opts.rearDrop ?? 0;
  const shortArm = opts.shortArm ?? 0;
  const leanX = opts.leanX ?? 0;
  const arcY = opts.arcY ?? 0;
  const vis = opts.vis ?? 0.96;
  const rearWristVis = opts.rearWristVis ?? vis;
  const rearExt = opts.rearExt ?? 0;

  // Direction of punch in image X: Orthodox punches toward -X (viewer's left) or +X depending on angle.
  // For clean symmetry, orthodox lead (left) extends toward -X; southpaw lead (right) extends toward +X.
  const dir = stance === 'orthodox' ? -1 : 1;

  const swHalf = angle === 'front' ? 0.10 : angle === '45-degree' ? 0.065 : 0.02;
  const shoulderMidX = 0.5 + dir * leanX;
  const shoulderMidY = 0.30;
  const hipMidX = 0.5;
  const hipMidY = 0.60;

  const leadSX = shoulderMidX + dir * swHalf;
  const rearSX = shoulderMidX - dir * swHalf;

  // Lead arm geometry
  const maxReachX = angle === 'front' ? 0.08 : (0.31 - shortArm * 0.13);
  const startLeadWristX = leadSX + dir * (angle === 'front' ? -0.02 : 0.05);
  const startLeadWristY = 0.25 + leadDrop;
  const leadWristX = opts.hookSweep
    ? shoulderMidX - dir * 0.14 // sweeps across centerline past rear shoulder!
    : startLeadWristX + dir * ext * maxReachX;
  const leadWristY = startLeadWristY + ext * 0.03 + arcY;
  const leadWristZ = angle === 'front' ? -0.08 - ext * 0.28 : -0.08 - ext * 0.05;

  // Elbow smoothly straightens from ~62° in guard to ~168° at peak (or ~115° when shortArm=1)
  const elbowMidX = (leadSX + leadWristX) / 2;
  const elbowSagY = (1 - ext) * 0.12 + ext * (0.012 + shortArm * 0.085);
  const leadElbowX = opts.hookSweep ? leadSX + dir * 0.08 : elbowMidX;
  const leadElbowY = (shoulderMidY + leadWristY) / 2 + elbowSagY;

  // Rear arm geometry (normally pinned at cheek; drops if rearDrop > 0; extends if rearExt > 0)
  const rearWristX = rearSX + dir * (0.04 + rearExt * 0.30);
  const rearWristY = 0.25 + rearDrop;
  const rearWristZ = angle === 'front' ? -0.06 - rearExt * 0.28 : 0.02;
  const rearElbowX = rearSX + dir * (0.01 + rearExt * 0.15);
  const rearElbowY = 0.42 - rearExt * 0.10;

  const lm: LandmarkList = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: vis }));
  const set = (idx: number, pt: Pt) => {
    lm[idx] = { x: pt[0], y: pt[1], z: pt[2] ?? 0, visibility: pt[3] ?? vis };
  };

  set(P.NOSE, [shoulderMidX + dir * 0.01, 0.20, -0.04, vis]);
  const leadS = stance === 'orthodox' ? P.LEFT_SHOULDER : P.RIGHT_SHOULDER;
  const rearS = stance === 'orthodox' ? P.RIGHT_SHOULDER : P.LEFT_SHOULDER;
  const leadE = stance === 'orthodox' ? P.LEFT_ELBOW : P.RIGHT_ELBOW;
  const rearE = stance === 'orthodox' ? P.RIGHT_ELBOW : P.LEFT_ELBOW;
  const leadW = stance === 'orthodox' ? P.LEFT_WRIST : P.RIGHT_WRIST;
  const rearW = stance === 'orthodox' ? P.RIGHT_WRIST : P.LEFT_WRIST;
  const leadH = stance === 'orthodox' ? P.LEFT_HIP : P.RIGHT_HIP;
  const rearH = stance === 'orthodox' ? P.RIGHT_HIP : P.LEFT_HIP;

  set(leadS, [leadSX, shoulderMidY, -0.04, vis]);
  set(rearS, [rearSX, shoulderMidY + 0.005, 0.04, vis]);
  set(leadE, [leadElbowX, leadElbowY, -0.06, vis]);
  set(rearE, [rearElbowX, rearElbowY, 0.02, vis]);
  set(leadW, [leadWristX, leadWristY, leadWristZ, vis]);
  set(rearW, [rearWristX, rearWristY, rearWristZ, rearWristVis]);
  set(leadH, [hipMidX + dir * 0.04, hipMidY, -0.02, vis]);
  set(rearH, [hipMidX - dir * 0.04, hipMidY, 0.02, vis]);

  return lm;
}

/** Synthesizes a complete 6-phase Jab sequence with customizable form flaws and cadence. */
function makeJabSequence(opts: {
  stance?: Stance;
  angle?: CameraAngle;
  stepMs?: number;
  retractStepMs?: number;
  preDip?: number;
  rearDrop?: number;
  shortArm?: number;
  leanX?: number;
  arcY?: number;
  lowRetractDrop?: number;
  finalDrop?: number;
  vis?: number;
  rearWristVis?: number;
} = {}) {
  const stepMs = opts.stepMs ?? 40;
  const retractStepMs = opts.retractStepMs ?? stepMs;
  const base = { stance: opts.stance, angle: opts.angle, vis: opts.vis, rearWristVis: opts.rearWristVis };

  const outExts = [0, 0.05, 0.35, 0.72, 1.0];
  const backExts = [0.68, 0.32, 0.05, 0];

  const frames: Array<{ tsMs: number; landmarks: LandmarkList }> = [];
  let t = 0;

  outExts.forEach((ext, i) => {
    const isInitiation = i === 1;
    const isMid = i === 2 || i === 3;
    frames.push({
      tsMs: t,
      landmarks: buildFrame({
        ...base,
        ext,
        leadDrop: isInitiation ? (opts.preDip ?? 0) : 0,
        rearDrop: i >= 1 ? (opts.rearDrop ?? 0) : 0,
        shortArm: opts.shortArm ?? 0,
        leanX: ext * (opts.leanX ?? 0),
        arcY: isMid ? (opts.arcY ?? 0) : 0,
      }),
    });
    t += stepMs;
  });

  backExts.forEach((ext, i) => {
    const isEnd = i === backExts.length - 1;
    frames.push({
      tsMs: t,
      landmarks: buildFrame({
        ...base,
        ext,
        leadDrop: isEnd ? (opts.finalDrop ?? 0) : (opts.lowRetractDrop ?? 0),
        rearDrop: i < 2 ? (opts.rearDrop ?? 0) * 0.5 : 0,
        shortArm: opts.shortArm ?? 0,
        leanX: ext * (opts.leanX ?? 0),
      }),
    });
    t += retractStepMs;
  });

  return frames;
}

describe('Phase 8-13 & 18: Realistic Jab Detection, Camera-Aware Scoring & Confidence', () => {
  it('scores a clean Orthodox and Southpaw Jab realistically high with High confidence and exact repeatability', () => {
    const orthoFrames = makeJabSequence({ stance: 'orthodox', angle: '45-degree' });
    const res1 = evaluateJabSequence(orthoFrames, { stance: 'orthodox', cameraAngle: '45-degree' });
    const res2 = evaluateJabSequence(orthoFrames, { stance: 'orthodox', cameraAngle: '45-degree' });

    // Exact repeatability — zero randomness
    expect(res1.scored).toBe(true);
    expect(res1.score).toBe(res2.score);
    expect(res1.score!).toBeGreaterThanOrEqual(86);
    expect(res1.confidence.level).toBe('High');
    expect(res1.criteria).toHaveLength(7);
    expect(res1.criteria.every((c) => c.observable)).toBe(true);
    expect(res1.feedback.good.length).toBeGreaterThan(0);
    expect(res1.feedback.needsImprovement).toHaveLength(0);

    // Symmetric Southpaw Jab produces identical realistic score!
    const spFrames = makeJabSequence({ stance: 'southpaw', angle: '45-degree' });
    const spRes = evaluateJabSequence(spFrames, { stance: 'southpaw', cameraAngle: '45-degree' });
    expect(spRes.scored).toBe(true);
    expect(Math.abs(spRes.score! - res1.score!)).toBeLessThanOrEqual(2);
    expect(spRes.confidence.level).toBe('High');
  });

  it('camera-aware scoring: Front view marks depth-dependent criteria Not assessable without deducting points', () => {
    const frontFrames = makeJabSequence({ stance: 'orthodox', angle: 'front' });
    const res = evaluateJabSequence(frontFrames, { stance: 'orthodox', cameraAngle: 'front' });
    expect(res.scored).toBe(true);

    const ext = res.criteria.find((c) => c.id === 'extension')!;
    const ret = res.criteria.find((c) => c.id === 'retraction')!;
    expect(ext.observable).toBe(false);
    expect(ext.score).toBeNull();
    expect(ext.reason).toBe('Not assessable from this camera angle');
    expect(ret.observable).toBe(false);
    expect(ret.reason).toBe('Not assessable from this camera angle');

    // Remaining observable weights cleanly re-normalize to 1.0
    const weightSum = res.criteria.reduce((acc, c) => acc + c.effectiveWeight, 0);
    expect(weightSum).toBeCloseTo(1.0, 2);
    // Clean front jab still gets a fair high score on observable criteria!
    expect(res.score!).toBeGreaterThanOrEqual(85);
  });

  it('camera-aware scoring: Side view marks occluded rear hand Not assessable without deducting points', () => {
    const sideOccluded = makeJabSequence({ stance: 'orthodox', angle: 'side', rearWristVis: 0.35 });
    const res = evaluateJabSequence(sideOccluded, { stance: 'orthodox', cameraAngle: 'side' });
    expect(res.scored).toBe(true);
    const rear = res.criteria.find((c) => c.id === 'rear_hand_protection')!;
    expect(rear.observable).toBe(false);
    expect(rear.reason).toBe('Not assessable from this camera angle');
    expect(res.criteria.find((c) => c.id === 'extension')!.observable).toBe(true);
    expect(res.score!).toBeGreaterThanOrEqual(85);
  });

  it('detects specific mistakes (dropped rear hand, short extension, pre-dip, low retraction, lean) and explains them', () => {
    const flawedFrames = makeJabSequence({
      stance: 'orthodox',
      angle: '45-degree',
      rearDrop: 0.16, // rear hand dropped well below chin
      shortArm: 0.95, // short elbow extension
      preDip: 0.08, // telegraphing dip
      lowRetractDrop: 0.14, // lazy low retraction
      leanX: 0.14, // forward lunge
    });
    const res = evaluateJabSequence(flawedFrames, { stance: 'orthodox', cameraAngle: '45-degree' });
    expect(res.scored).toBe(true);
    expect(res.score!).toBeLessThan(60);
    expect(res.feedback.needsImprovement.length).toBeGreaterThanOrEqual(2);
    expect(res.criteria.find((c) => c.id === 'rear_hand_protection')!.score!).toBeLessThan(50);
    expect(res.criteria.find((c) => c.id === 'extension')!.score!).toBeLessThan(65);
    expect(res.criteria.find((c) => c.id === 'balance')!.score!).toBeLessThan(65);

    // Improving actual technique genuinely improves the score!
    const improvedFrames = makeJabSequence({
      stance: 'orthodox',
      angle: '45-degree',
      rearDrop: 0.0,
      shortArm: 0.2,
    });
    const improvedRes = evaluateJabSequence(improvedFrames, { stance: 'orthodox', cameraAngle: '45-degree' });
    expect(improvedRes.score!).toBeGreaterThan(res.score! + 25);
  });

  it('rejects invalid movements (no punch, guard bounce, incomplete jab, wrong arm, curved hook, random wave) with NO score', () => {
    // 1. No punch (standing still in guard)
    const idle = Array.from({ length: 10 }, (_, i) => ({ tsMs: i * 40, landmarks: buildFrame({ ext: 0 }) }));
    const idleRes = evaluateJabSequence(idle, { stance: 'orthodox', cameraAngle: '45-degree' });
    expect(idleRes.scored).toBe(false);
    expect(idleRes.score).toBeNull();
    expect(idleRes.headline).toContain('Punch not detected clearly');

    // 2. Guard bounce / tiny twitch
    const guardBounce = [0, 0.05, 0.12, 0.06, 0].map((ext, i) => ({
      tsMs: i * 40,
      landmarks: buildFrame({ ext }),
    }));
    expect(evaluateJabSequence(guardBounce, { stance: 'orthodox', cameraAngle: '45-degree' }).scored).toBe(false);

    // 3. Incomplete jab (extends and stays stuck out without retracting)
    const incomplete = [0, 0.3, 0.7, 1.0, 0.98, 0.95].map((ext, i) => ({
      tsMs: i * 50,
      landmarks: buildFrame({ ext }),
    }));
    const incRes = evaluateJabSequence(incomplete, { stance: 'orthodox', cameraAngle: '45-degree' });
    expect(incRes.scored).toBe(false);
    expect(incRes.rejectionReason).toBe('incomplete_movement');

    // 4. Wrong arm (rear Cross thrown during Jab drill)
    const rearCross = [0, 0.3, 0.8, 1.0, 0.5, 0].map((rearExt, i) => ({
      tsMs: i * 40,
      landmarks: buildFrame({ stance: 'orthodox', angle: '45-degree', rearExt }),
    }));
    const wrongArmRes = evaluateJabSequence(rearCross, { stance: 'orthodox', cameraAngle: '45-degree' });
    expect(wrongArmRes.scored).toBe(false);
    expect(wrongArmRes.rejectionReason).toBe('wrong_arm');

    // 5. Wrong punch (curved Hook sweeping across midline)
    const hookFrames = [
      { tsMs: 0, landmarks: buildFrame({ ext: 0 }) },
      { tsMs: 40, landmarks: buildFrame({ ext: 0.4 }) },
      { tsMs: 80, landmarks: buildFrame({ ext: 0.8, hookSweep: true, shortArm: 0.9 }) },
      { tsMs: 120, landmarks: buildFrame({ ext: 0.9, hookSweep: true, shortArm: 0.9 }) },
      { tsMs: 160, landmarks: buildFrame({ ext: 0.3 }) },
      { tsMs: 200, landmarks: buildFrame({ ext: 0 }) },
    ];
    const hookRes = evaluateJabSequence(hookFrames, { stance: 'orthodox', cameraAngle: '45-degree' });
    expect(hookRes.scored).toBe(false);
    expect(hookRes.rejectionReason).toBe('wrong_technique');

    // 6. Random erratic waving (zig-zag path with poor linearity)
    const randomWave = [
      { tsMs: 0, landmarks: buildFrame({ ext: 0, arcY: 0 }) },
      { tsMs: 40, landmarks: buildFrame({ ext: 0.3, arcY: -0.25 }) },
      { tsMs: 80, landmarks: buildFrame({ ext: 0.2, arcY: 0.25 }) },
      { tsMs: 120, landmarks: buildFrame({ ext: 0.5, arcY: -0.25 }) },
      { tsMs: 160, landmarks: buildFrame({ ext: 0.4, arcY: 0.25 }) },
      { tsMs: 200, landmarks: buildFrame({ ext: 0.9, arcY: -0.20 }) },
      { tsMs: 240, landmarks: buildFrame({ ext: 0.3, arcY: 0.1 }) },
      { tsMs: 280, landmarks: buildFrame({ ext: 0, arcY: 0 }) },
    ];
    const waveRes = evaluateJabSequence(randomWave, { stance: 'orthodox', cameraAngle: '45-degree' });
    expect(waveRes.scored).toBe(false);
    expect(waveRes.rejectionReason).toBe('random_movement');
  });

  it('refuses to fabricate a score when landmark confidence is Low', () => {
    const lowVisFrames = makeJabSequence({ stance: 'orthodox', angle: 'front', vis: 0.41 });
    const res = evaluateJabSequence(lowVisFrames, { stance: 'orthodox', cameraAngle: 'front' });
    expect(res.scored).toBe(false);
    expect(res.score).toBeNull();
    expect(res.confidence.level).toBe('Low');
    expect(res.headline).toBe('Unable to assess this technique reliably.');
  });

  it('handles both fast jabs and slow jabs reliably even with dropped frames (15 fps)', () => {
    const fastJab = makeJabSequence({ stepMs: 25 }); // ~200 ms total
    const slowJab = makeJabSequence({ stepMs: 90 }); // ~720 ms total
    // Simulate dropped frames (every other frame skipped -> ~15 fps)
    const droppedFramesJab = makeJabSequence({ stepMs: 35 }).filter((_, i) => i % 2 === 0 || i === 4);

    const fastRes = evaluateJabSequence(fastJab, { stance: 'orthodox', cameraAngle: '45-degree' });
    const slowRes = evaluateJabSequence(slowJab, { stance: 'orthodox', cameraAngle: '45-degree' });
    const droppedRes = evaluateJabSequence(droppedFramesJab, { stance: 'orthodox', cameraAngle: '45-degree' });

    expect(fastRes.scored).toBe(true);
    expect(slowRes.scored).toBe(true);
    expect(droppedRes.scored).toBe(true);
    expect(fastRes.score!).toBeGreaterThanOrEqual(85);
    expect(slowRes.score!).toBeGreaterThanOrEqual(85);
    expect(droppedRes.score!).toBeGreaterThanOrEqual(80);
  });

  it('streams live frames through LiveJabDetector and emits one clean assessment on completion', () => {
    const detector = new LiveJabDetector({ stance: 'orthodox', cameraAngle: '45-degree' });
    const guardLeadIn = [0, 40, 80].map((tsMs) => ({ tsMs, landmarks: buildFrame({ ext: 0 }) }));
    const jab = makeJabSequence({ stepMs: 40 }).map((f) => ({ tsMs: f.tsMs + 120, landmarks: f.landmarks }));
    const guardTail = [520, 560, 600].map((tsMs) => ({ tsMs, landmarks: buildFrame({ ext: 0 }) }));

    const completed = [];
    for (const f of [...guardLeadIn, ...jab, ...guardTail]) {
      const tick = detector.update(f.landmarks, f.tsMs);
      if (tick.completedAttempt) completed.push(tick.completedAttempt);
    }

    expect(completed).toHaveLength(1);
    expect(completed[0].scored).toBe(true);
    expect(completed[0].score!).toBeGreaterThanOrEqual(85);
    expect(completed[0].phasesCaptured).toHaveLength(6);
  });

  it('Phase 11 calibration harness aligns automated scores with coach tiers across skill levels', () => {
    const cfg = { stance: 'orthodox' as Stance, cameraAngle: '45-degree' as CameraAngle };
    const samples: CalibrationSample[] = [
      {
        id: 'coach-excellent',
        coachLabel: 'Excellent',
        experienceLevel: 'coach',
        config: cfg,
        frames: makeJabSequence({}),
      },
      {
        id: 'intermediate-good',
        coachLabel: 'Good',
        experienceLevel: 'intermediate',
        config: cfg,
        frames: makeJabSequence({ rearDrop: 0.11, shortArm: 0.45, lowRetractDrop: 0.07 }),
      },
      {
        id: 'beginner-acceptable',
        coachLabel: 'Acceptable',
        experienceLevel: 'beginner',
        config: cfg,
        frames: makeJabSequence({ rearDrop: 0.14, shortArm: 0.72, preDip: 0.07, lowRetractDrop: 0.10, leanX: 0.10 }),
      },
      {
        id: 'beginner-needs-improvement',
        coachLabel: 'Needs improvement',
        experienceLevel: 'beginner',
        config: cfg,
        frames: makeJabSequence({ rearDrop: 0.19, shortArm: 0.95, preDip: 0.11, lowRetractDrop: 0.15, finalDrop: 0.14, leanX: 0.15, arcY: 0.08 }),
      },
      {
        id: 'invalid-incorrect',
        coachLabel: 'Incorrect',
        experienceLevel: 'beginner',
        config: cfg,
        frames: [0, 40, 80, 120, 160].map((tsMs) => ({ tsMs, landmarks: buildFrame({ ext: 0 }) })),
      },
    ];

    const report = evaluateCalibrationAlignment(samples);
    expect(report.falsePositivesOnIncorrect).toBe(0);
    expect(report.bandAgreementRate).toBeGreaterThanOrEqual(0.8);
    expect(report.meanAbsoluteError).toBeLessThanOrEqual(6);
  });

  it('refuses to generate unpredictable scores in dark or backlit conditions and lowers confidence in dim light', () => {
    const cleanFrames = makeJabSequence({ stance: 'orthodox', angle: '45-degree' });
    const darkLight = assessLighting({ meanLuma: 24, subjectLuma: 20, backgroundLuma: 28, darkPct: 0.88, clippedBrightPct: 0 });
    const darkRes = evaluateJabSequence(cleanFrames, {
      stance: 'orthodox',
      cameraAngle: '45-degree',
      lighting: darkLight,
    });
    expect(darkRes.scored).toBe(false);
    expect(darkRes.score).toBeNull();
    expect(darkRes.rejectionReason).toBe('poor_lighting');
    expect(darkRes.actionableInstruction).toContain('brighter location');

    const backlit = assessLighting({ meanLuma: 130, subjectLuma: 55, backgroundLuma: 220, darkPct: 0.2, clippedBrightPct: 0.1 });
    const backlitRes = evaluateJabSequence(cleanFrames, {
      stance: 'orthodox',
      cameraAngle: '45-degree',
      lighting: backlit,
    });
    expect(backlitRes.scored).toBe(false);
    expect(backlitRes.score).toBeNull();
    expect(backlitRes.rejectionReason).toBe('poor_lighting');

    const goodLight = assessLighting({ meanLuma: 135, subjectLuma: 130, backgroundLuma: 140, darkPct: 0.02, clippedBrightPct: 0 });
    const dimLight = assessLighting({ meanLuma: 54, subjectLuma: 52, backgroundLuma: 56, darkPct: 0.25, clippedBrightPct: 0 });
    const goodRes = evaluateJabSequence(cleanFrames, { stance: 'orthodox', cameraAngle: '45-degree', lighting: goodLight });
    const dimRes = evaluateJabSequence(cleanFrames, { stance: 'orthodox', cameraAngle: '45-degree', lighting: dimLight });
    expect(goodRes.scored).toBe(true);
    expect(dimRes.scored).toBe(true);
    expect(dimRes.confidence.score).toBeLessThan(goodRes.confidence.score);
  });
});
