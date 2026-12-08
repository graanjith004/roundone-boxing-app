import { LandmarkList, POSE_INDEX as P } from './types';
import { calculateAngle } from './detectors';
import {
  CameraAngle,
  DEFAULT_JAB_CRITERIA,
  JabCriterionSpec,
  MovementPhaseId,
  ReferencePhasePose,
  computeBodyScale,
  getReferenceProfile,
  normalizePoseToBodyFrame,
} from './referenceLibrary';
import type { LightingAssessment } from './cameraReadiness';
import type { Stance } from './reference';

/**
 * RoundOne Centralized Realistic Jab Movement Detection & Scoring Engine
 * (Phases 8, 9, 10, 11, 12, 13).
 *
 * Design guarantees:
 * 1. Temporal multi-phase analysis — NEVER scores a punch from a single frame.
 * 2. Strict rejection of non-punches, wrong arm (rear cross), curved punches (hook/uppercut),
 *    random waving, incomplete motion, or lost tracking — returns no fabricated score.
 * 3. Camera-aware observability — marks unobservable criteria as "Not assessable from this
 *    camera angle" with zero point deduction and clean weight re-normalization.
 * 4. Score and Analysis Confidence are strictly separate; Low confidence blocks scoring.
 * 5. Deterministic, configurable, explainable, and repeatable.
 */

export type JabCriterionId = JabCriterionSpec['id'];

export interface CriterionEvaluation {
  id: JabCriterionId;
  label: string;
  simpleDescription: string;
  baseWeight: number;
  effectiveWeight: number; // re-normalized across observable criteria (0 when not assessable)
  observable: boolean;
  score: number | null; // 0..100 when observable, null when not assessable
  status: 'good' | 'acceptable' | 'needs_improvement' | 'not_assessable';
  reason: string;
  measuredValue: string;
  targetRange: string;
}

export type ConfidenceLevel = 'High' | 'Medium' | 'Low';

export interface AnalysisConfidence {
  score: number; // 0..100
  level: ConfidenceLevel;
  factors: {
    landmarkVisibility: number;
    poseConfidence: number;
    cameraAngleFit: number;
    movementCompleteness: number;
    trackingStability: number;
    referenceQuality: number;
    detectionCertainty: number;
  };
  blockingReason: string | null;
}

export interface JabFeedback {
  good: string[];
  needsImprovement: string[];
  nextAction: string;
}

export interface CapturedPhasePose {
  phase: MovementPhaseId;
  tsMs: number;
  joints: ReferencePhasePose['joints'];
}

export type RejectionReason =
  | 'no_punch'
  | 'wrong_arm'
  | 'wrong_technique'
  | 'incomplete_movement'
  | 'random_movement'
  | 'tracking_lost'
  | 'poor_lighting'
  | 'low_confidence';

export interface JabAssessment {
  /** True ONLY when a valid jab was detected AND confidence is Medium or High. */
  scored: boolean;
  /** Numeric 0..100 score when scored === true; null otherwise (never fabricated). */
  score: number | null;
  confidence: AnalysisConfidence;
  techniqueId: 'jab';
  stance: Stance;
  cameraAngle: CameraAngle;
  /** Non-null when no valid score could be produced. */
  rejectionReason: RejectionReason | null;
  /** Headline message shown when rejected or assessed. */
  headline: string;
  /** Actionable recovery hint when rejected. */
  actionableInstruction: string | null;
  /** Per-criterion explainable breakdown (includes Not assessable items). */
  criteria: CriterionEvaluation[];
  feedback: JabFeedback;
  /** Captured movement phases for side-by-side comparison against the reference profile. */
  phasesCaptured: MovementPhaseId[];
  phasePoses: Partial<Record<MovementPhaseId, CapturedPhasePose>>;
  /** Timing & biomechanical telemetry (optional advanced view). */
  metrics: {
    totalDurationMs: number;
    extensionMs: number;
    retractionMs: number;
    recoveryMs: number | null;
    peakElbowAngleDeg: number | null;
    peakReachTorso: number;
    trajectoryLinearity: number;
    rearHandWorstDropTorso: number | null;
    torsoLeanDeg: number;
    frameCount: number;
  };
}

export interface JabScorerConfig {
  stance: Stance;
  cameraAngle: CameraAngle;
  /** Override default product weights for coach calibration experiments. */
  weights?: Partial<Record<JabCriterionId, number>>;
  /** Minimum confidence score (0..100) required to emit a numeric technique score. */
  minConfidenceToScore?: number;
  /** Live lighting assessment from LightingSampler so poor light never produces unpredictable scores. */
  lighting?: LightingAssessment | null;
}

interface FrameSample {
  tsMs: number;
  lm: LandmarkList;
  torsoHeight: number;
  shoulderMid: { x: number; y: number; z: number };
  hipMid: { x: number; y: number; z: number };
  hipsVisible: boolean;
  chinY: number;
  leadWrist: { x: number; y: number; z: number; vis: number };
  rearWrist: { x: number; y: number; z: number; vis: number };
  leadElbow: { x: number; y: number; z: number; vis: number };
  leadShoulder: { x: number; y: number; z: number; vis: number };
  rearShoulder: { x: number; y: number; z: number; vis: number };
  nose: { x: number; y: number; z: number; vis: number };
  /** 2D shoulder-to-wrist reach normalized by torso height. */
  leadReach2d: number;
  /** 3D shoulder-to-wrist reach normalized by torso height. */
  leadReach3d: number;
  /** Forward Z thrust toward lens normalized by torso height. */
  leadZThrust: number;
  /** Unified extension drive signal adapted to camera angle. */
  leadDrive: number;
  rearDrive: number;
  /** Inner elbow angle (shoulder-elbow-wrist) in degrees. */
  leadElbowDeg: number;
  /** Elbow flare angle (elbow-shoulder-hip) in degrees. */
  leadElbowFlareDeg: number;
  /** Wrist vertical position relative to chin line (in torso heights; <=0 is at/above chin). */
  leadDropTorso: number;
  rearDropTorso: number;
  /** Chin elevation (shoulderMidY - noseY) / torsoHeight. */
  chinSpanTorso: number;
  /** Torso forward/lateral lean from vertical in degrees. */
  torsoLeanDeg: number;
  /** Lateral wrist sweep across torso midline toward opposite shoulder (hook detector). */
  leadAcrossTorso: number;
  /** Mean visibility across required upper-body landmarks. */
  meanVis: number;
  /** Minimum visibility among lead shoulder/elbow/wrist & nose. */
  criticalVis: number;
}

/* ---------- Pure geometric & scoring helpers ---------- */

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function bandScore(value: number, lo: number, hi: number, falloff: number): number {
  if (value >= lo && value <= hi) return 100;
  const dist = value < lo ? lo - value : value - hi;
  return clamp(100 * (1 - dist / falloff), 0, 100);
}

function getVis(pt: { visibility?: number } | undefined): number {
  if (!pt) return 0;
  return pt.visibility === undefined ? 1 : clamp(pt.visibility, 0, 1);
}

function extractFrameSample(
  lm: LandmarkList,
  tsMs: number,
  stance: Stance,
  cameraAngle: CameraAngle,
): FrameSample | null {
  if (!lm || lm.length < 33) return null;
  const scale = computeBodyScale(lm);
  if (!scale) return null;

  const nose = lm[P.NOSE];
  const ls = lm[P.LEFT_SHOULDER];
  const rs = lm[P.RIGHT_SHOULDER];
  const le = lm[P.LEFT_ELBOW];
  const re = lm[P.RIGHT_ELBOW];
  const lw = lm[P.LEFT_WRIST];
  const rw = lm[P.RIGHT_WRIST];
  if (!nose || !ls || !rs || !le || !re || !lw || !rw) return null;

  const leadS = stance === 'orthodox' ? ls : rs;
  const rearS = stance === 'orthodox' ? rs : ls;
  const leadE = stance === 'orthodox' ? le : re;
  const leadW = stance === 'orthodox' ? lw : rw;
  const rearW = stance === 'orthodox' ? rw : lw;
  const leadH = stance === 'orthodox' ? lm[P.LEFT_HIP] : lm[P.RIGHT_HIP];

  const leadVisList = [getVis(nose), getVis(leadS), getVis(leadE), getVis(leadW)];
  const criticalVis = Math.min(...leadVisList);
  const allVisList = [getVis(nose), getVis(ls), getVis(rs), getVis(le), getVis(re), getVis(lw), getVis(rw)];
  const meanVis = allVisList.reduce((a, b) => a + b, 0) / allVisList.length;

  // Cannot track a jab if the lead arm itself is completely unseen
  if (criticalVis < 0.35) return null;

  const th = scale.torsoHeight;
  const chinY = nose.y + (scale.shoulderMid.y - nose.y) * 0.6;

  const leadReach2d = Math.hypot(leadW.x - leadS.x, leadW.y - leadS.y) / th;
  const leadReach3d = Math.hypot(leadW.x - leadS.x, leadW.y - leadS.y, (leadW.z ?? 0) - (leadS.z ?? 0)) / th;
  const leadZThrust = -((leadW.z ?? 0) - (leadS.z ?? 0)) / th;

  const rearReach2d = Math.hypot(rearW.x - rearS.x, rearW.y - rearS.y) / th;
  const rearZThrust = -((rearW.z ?? 0) - (rearS.z ?? 0)) / th;

  // Angle-adapted extension drive:
  // Side & 45° rely on clean 2D extension; Front blends 2D + Z-thrust so forward punches are detected.
  const leadDrive =
    cameraAngle === 'front'
      ? Math.max(leadReach2d, leadZThrust * 0.92, leadReach3d * 0.85)
      : leadReach2d;
  const rearDrive =
    cameraAngle === 'front'
      ? Math.max(rearReach2d, rearZThrust * 0.92)
      : rearReach2d;

  const leadElbowDeg = calculateAngle(leadS, leadE, leadW);
  const effLeadHip = scale.hipsVisible && leadH ? leadH : { x: leadS.x, y: leadS.y + th };
  const leadElbowFlareDeg = calculateAngle(leadE, leadS, effLeadHip);

  // Torso lean angle from pure vertical (0 deg = upright)
  const dxTorso = scale.shoulderMid.x - scale.hipMid.x;
  const dyTorso = scale.hipMid.y - scale.shoulderMid.y; // positive downward
  const torsoLeanDeg = dyTorso > 0.01 ? (Math.atan2(Math.abs(dxTorso), dyTorso) * 180) / Math.PI : 0;

  // Lateral sweep across midline toward rear side (detects curved hook vs straight jab)
  // In orthodox (left lead), sweeping toward right (+x past shoulderMid) is across midline;
  // in southpaw (right lead), sweeping toward left (-x past shoulderMid) is across midline.
  const leadAcrossTorso =
    stance === 'orthodox'
      ? (leadW.x - scale.shoulderMid.x) / th
      : (scale.shoulderMid.x - leadW.x) / th;

  return {
    tsMs,
    lm,
    torsoHeight: th,
    shoulderMid: scale.shoulderMid,
    hipMid: scale.hipMid,
    hipsVisible: scale.hipsVisible,
    chinY,
    leadWrist: { x: leadW.x, y: leadW.y, z: leadW.z ?? 0, vis: getVis(leadW) },
    rearWrist: { x: rearW.x, y: rearW.y, z: rearW.z ?? 0, vis: getVis(rearW) },
    leadElbow: { x: leadE.x, y: leadE.y, z: leadE.z ?? 0, vis: getVis(leadE) },
    leadShoulder: { x: leadS.x, y: leadS.y, z: leadS.z ?? 0, vis: getVis(leadS) },
    rearShoulder: { x: rearS.x, y: rearS.y, z: rearS.z ?? 0, vis: getVis(rearS) },
    nose: { x: nose.x, y: nose.y, z: nose.z ?? 0, vis: getVis(nose) },
    leadReach2d,
    leadReach3d,
    leadZThrust,
    leadDrive,
    rearDrive,
    leadElbowDeg,
    leadElbowFlareDeg,
    leadDropTorso: (leadW.y - chinY) / th,
    rearDropTorso: (rearW.y - chinY) / th,
    chinSpanTorso: (scale.shoulderMid.y - nose.y) / th,
    torsoLeanDeg,
    leadAcrossTorso,
    meanVis,
    criticalVis,
  };
}

function buildRejectedAssessment(
  config: JabScorerConfig,
  reason: RejectionReason,
  headline: string,
  actionableInstruction: string,
  confidenceScore = 25,
  frameCount = 0,
): JabAssessment {
  const confidenceLevel: ConfidenceLevel = confidenceScore >= 78 ? 'High' : confidenceScore >= 55 ? 'Medium' : 'Low';
  return {
    scored: false,
    score: null,
    confidence: {
      score: Math.round(confidenceScore),
      level: confidenceLevel,
      factors: {
        landmarkVisibility: 0,
        poseConfidence: 0,
        cameraAngleFit: config.cameraAngle === '45-degree' ? 100 : config.cameraAngle === 'side' ? 90 : 72,
        movementCompleteness: 0,
        trackingStability: 0,
        referenceQuality: 85,
        detectionCertainty: 0,
      },
      blockingReason: headline,
    },
    techniqueId: 'jab',
    stance: config.stance,
    cameraAngle: config.cameraAngle,
    rejectionReason: reason,
    headline,
    actionableInstruction,
    criteria: [],
    feedback: {
      good: [],
      needsImprovement: [],
      nextAction: actionableInstruction,
    },
    phasesCaptured: [],
    phasePoses: {},
    metrics: {
      totalDurationMs: 0,
      extensionMs: 0,
      retractionMs: 0,
      recoveryMs: null,
      peakElbowAngleDeg: null,
      peakReachTorso: 0,
      trajectoryLinearity: 0,
      rearHandWorstDropTorso: null,
      torsoLeanDeg: 0,
      frameCount,
    },
  };
}

/* ---------- Core Offline / Sequence Evaluator ---------- */

/**
 * Evaluates a complete temporal sequence of landmarks representing one Jab attempt.
 * Completely deterministic, stateless, and repeatable — ideal for both live capture
 * completion and offline unit/calibration testing.
 */
export function evaluateJabSequence(
  frames: Array<{ tsMs: number; landmarks: LandmarkList }>,
  config: JabScorerConfig,
): JabAssessment {
  const minConfToScore = config.minConfidenceToScore ?? 55;

  // Hard lighting gate: never produce unpredictable scores in dark, backlit, or glaring rooms.
  if (config.lighting && !config.lighting.allowScoring) {
    return buildRejectedAssessment(
      config,
      'poor_lighting',
      config.lighting.headline,
      config.lighting.guidance,
      20,
      frames.length,
    );
  }

  if (frames.length < 4) {
    return buildRejectedAssessment(
      config,
      'no_punch',
      'Punch not detected clearly. Try again.',
      'Hold your guard, snap a full lead-hand jab out, and return to guard.',
      20,
      frames.length,
    );
  }

  // Extract valid samples and count tracking drops
  const samples: FrameSample[] = [];
  let droppedOrMissing = 0;
  let maxGapMs = 0;
  let lastValidTs: number | null = null;

  for (const f of frames) {
    const s = extractFrameSample(f.landmarks, f.tsMs, config.stance, config.cameraAngle);
    if (!s) {
      droppedOrMissing++;
      continue;
    }
    if (lastValidTs !== null) {
      maxGapMs = Math.max(maxGapMs, s.tsMs - lastValidTs);
    }
    lastValidTs = s.tsMs;
    samples.push(s);
  }

  if (samples.length < 4 || droppedOrMissing / frames.length > 0.35 || maxGapMs > 450) {
    return buildRejectedAssessment(
      config,
      'tracking_lost',
      'Unable to assess this technique reliably.',
      'Keep your upper body and wrists clearly visible in good lighting and try again.',
      30,
      samples.length,
    );
  }

  const startSample = samples[0];
  const endSample = samples[samples.length - 1];

  // Find peak lead extension and peak rear extension across the sequence
  let peakIdx = 0;
  let maxLeadDrive = samples[0].leadDrive;
  let maxRearDrive = samples[0].rearDrive;
  for (let i = 1; i < samples.length; i++) {
    if (samples[i].leadDrive > maxLeadDrive) {
      maxLeadDrive = samples[i].leadDrive;
      peakIdx = i;
    }
    if (samples[i].rearDrive > maxRearDrive) {
      maxRearDrive = samples[i].rearDrive;
    }
  }

  const peakSample = samples[peakIdx];
  const leadDriveGain = maxLeadDrive - startSample.leadDrive;
  const rearDriveGain = maxRearDrive - startSample.rearDrive;
  const elbowGain = peakSample.leadElbowDeg - startSample.leadElbowDeg;

  // 1. Reject wrong arm (rear cross thrown instead of lead jab)
  if (rearDriveGain > 0.25 && rearDriveGain > leadDriveGain + 0.16) {
    const leadHandWord = config.stance === 'orthodox' ? 'left' : 'right';
    return buildRejectedAssessment(
      config,
      'wrong_arm',
      'Punch not detected clearly. Try again.',
      `Rear hand punch detected. For a ${config.stance} Jab, punch with your lead (${leadHandWord}) hand.`,
      35,
      samples.length,
    );
  }

  // 2. Reject no punch / static guard / tiny twitch
  const minDrivePeak = config.cameraAngle === 'front' ? 0.56 : 0.62;
  const hasRealExtension =
    maxLeadDrive >= minDrivePeak &&
    (leadDriveGain >= 0.20 || (config.cameraAngle !== 'front' && elbowGain >= 28));

  if (!hasRealExtension) {
    return buildRejectedAssessment(
      config,
      'no_punch',
      'Punch not detected clearly. Try again.',
      'Extend your lead fist straight out from your guard and snap it back.',
      30,
      samples.length,
    );
  }

  // 3. Reject hand hanging at hip / waving way overhead (not at punch height)
  const peakWristRelShoulder = (peakSample.leadWrist.y - peakSample.shoulderMid.y) / peakSample.torsoHeight;
  if (peakWristRelShoulder > 0.48 || peakWristRelShoulder < -0.75) {
    return buildRejectedAssessment(
      config,
      'random_movement',
      'Punch not detected clearly. Try again.',
      'Throw your jab straight at shoulder-to-chin height.',
      28,
      samples.length,
    );
  }

  // 4. Reject curved Hook or Uppercut (wrong technique)
  const isHookShape =
    peakSample.leadAcrossTorso > 0.34 &&
    peakSample.leadElbowDeg < 126 &&
    config.cameraAngle !== 'side';
  const startWristLow = (startSample.leadWrist.y - startSample.shoulderMid.y) / startSample.torsoHeight > 0.36;
  const riseRatio = (startSample.leadWrist.y - peakSample.leadWrist.y) / Math.max(0.01, Math.abs(peakSample.leadWrist.x - startSample.leadWrist.x));
  const isUppercutShape = startWristLow && riseRatio > 1.35 && peakSample.leadElbowDeg < 128;

  if (isHookShape || isUppercutShape) {
    return buildRejectedAssessment(
      config,
      'wrong_technique',
      'Punch not detected clearly. Try again.',
      'A curved punch was detected. Shoot your lead hand straight out for a Jab.',
      38,
      samples.length,
    );
  }

  // 5. Identify temporal phase boundaries
  // Initiation: first frame where drive exceeds start + 22% of gain
  let initIdx = 0;
  const initThreshold = startSample.leadDrive + leadDriveGain * 0.22;
  for (let i = 1; i <= peakIdx; i++) {
    if (samples[i].leadDrive >= initThreshold) {
      initIdx = Math.max(0, i - 1);
      break;
    }
  }

  // Check retraction completeness (did wrist pull back at least 50% of its gain?)
  let minPostPeakDrive = maxLeadDrive;
  let recoveryIdx = samples.length - 1;
  const retractedTarget = maxLeadDrive - leadDriveGain * 0.55;
  let foundRetraction = false;
  for (let i = peakIdx + 1; i < samples.length; i++) {
    if (samples[i].leadDrive < minPostPeakDrive) {
      minPostPeakDrive = samples[i].leadDrive;
    }
    if (!foundRetraction && samples[i].leadDrive <= retractedTarget) {
      foundRetraction = true;
      recoveryIdx = i;
    }
  }

  // If punch never retracted (e.g., held extended out or cut off mid-punch)
  if (peakIdx === samples.length - 1 || !foundRetraction) {
    return buildRejectedAssessment(
      config,
      'incomplete_movement',
      'Punch not detected clearly. Try again.',
      'Complete the jab by snapping your lead hand straight back to your chin guard.',
      40,
      samples.length,
    );
  }

  // Timing checks (reject impossibly slow wandering > 2200 ms or 1-frame glitches < 80 ms)
  const extensionMs = Math.max(1, peakSample.tsMs - samples[initIdx].tsMs);
  const retractionMs = Math.max(1, samples[recoveryIdx].tsMs - peakSample.tsMs);
  const totalDurationMs = Math.max(1, samples[recoveryIdx].tsMs - samples[initIdx].tsMs);

  if (totalDurationMs < 75 || totalDurationMs > 2200) {
    return buildRejectedAssessment(
      config,
      'incomplete_movement',
      'Punch not detected clearly. Try again.',
      totalDurationMs > 2200
        ? 'Movement was too slow to register as a punch. Throw a crisp, continuous jab.'
        : 'Movement was too brief. Throw a full jab and return to guard.',
      38,
      samples.length,
    );
  }

  // 6. Compute outgoing trajectory straightness (linearity = net displacement / path length)
  let outPathLen = 0;
  let maxVerticalArc = 0;
  const initW = samples[initIdx].leadWrist;
  const peakW = peakSample.leadWrist;
  const netOutDisp = Math.hypot(
    peakW.x - initW.x,
    peakW.y - initW.y,
    config.cameraAngle === 'front' ? (peakW.z - initW.z) : 0,
  );

  for (let i = initIdx + 1; i <= peakIdx; i++) {
    const a = samples[i - 1].leadWrist;
    const b = samples[i].leadWrist;
    outPathLen += Math.hypot(
      b.x - a.x,
      b.y - a.y,
      config.cameraAngle === 'front' ? (b.z - a.z) : 0,
    );
    // Expected Y on straight line between init and peak
    const frac = peakIdx > initIdx ? (i - initIdx) / (peakIdx - initIdx) : 1;
    const lineY = initW.y + (peakW.y - initW.y) * frac;
    const devY = Math.abs(b.y - lineY) / samples[i].torsoHeight;
    if (devY > maxVerticalArc) maxVerticalArc = devY;
  }

  const linearity = outPathLen > 0.005 ? clamp(netOutDisp / outPathLen, 0, 1) : 1;

  // Reject chaotic random waving (path > 2.4x straight line!)
  if (linearity < 0.42) {
    return buildRejectedAssessment(
      config,
      'random_movement',
      'Punch not detected clearly. Try again.',
      'Random arm motion detected. Keep your jab on a straight, direct line.',
      30,
      samples.length,
    );
  }

  // ---------- Compute Confidence (Phase 12 — Strictly Separate from Technique Score) ----------
  const meanVisAll = samples.reduce((a, s) => a + s.meanVis, 0) / samples.length;
  const minCriticalVis = Math.min(...samples.map((s) => s.criticalVis));
  const landmarkVisibilityFactor = clamp(((meanVisAll - 0.4) / 0.55) * 100, 0, 100);
  const poseConfidenceFactor = clamp(((minCriticalVis - 0.35) / 0.55) * 100, 0, 100);
  const cameraAngleFitFactor =
    config.cameraAngle === '45-degree' ? 100 : config.cameraAngle === 'side' ? 90 : 74;

  const extensionIdx = Math.max(initIdx, Math.floor((initIdx + peakIdx) / 2));
  const retractionMidIdx = Math.min(recoveryIdx, Math.floor((peakIdx + recoveryIdx) / 2));
  const phasesCaptured: MovementPhaseId[] = [
    'starting_guard',
    'initiation',
    'extension',
    'peak_extension',
    'retraction',
    'recovery',
  ];
  const movementCompletenessFactor = samples.length >= 6 ? 100 : 82;
  const trackingStabilityFactor = clamp(
    100 - (droppedOrMissing / frames.length) * 140 - Math.max(0, maxGapMs - 90) * 0.12,
    0,
    100,
  );
  const referenceQualityFactor = 85; // Honest: standardized fundamentals awaiting full coach dataset calibration
  const detectionCertaintyFactor = clamp(
    50 + Math.min(30, leadDriveGain * 70) + Math.min(20, (linearity - 0.42) * 38),
    0,
    100,
  );

  let confidenceScore = Math.round(
    0.22 * landmarkVisibilityFactor +
      0.20 * poseConfidenceFactor +
      0.14 * cameraAngleFitFactor +
      0.14 * movementCompletenessFactor +
      0.14 * trackingStabilityFactor +
      0.06 * referenceQualityFactor +
      0.10 * detectionCertaintyFactor,
  );
  // Apply honest confidence deduction if room lighting is dim
  if (config.lighting && config.lighting.confidencePenalty > 0) {
    confidenceScore = Math.max(0, confidenceScore - config.lighting.confidencePenalty);
  }
  // Hard safety cap: if critical lead-arm landmarks drop below 0.50 visibility
  // or overall upper-body visibility is below 0.55, never report Medium/High confidence.
  if (minCriticalVis < 0.50 || meanVisAll < 0.55) {
    confidenceScore = Math.min(confidenceScore, 48);
  }
  const confidenceLevel: ConfidenceLevel =
    confidenceScore >= 78 ? 'High' : confidenceScore >= minConfToScore ? 'Medium' : 'Low';

  if (confidenceLevel === 'Low') {
    const lowReason =
      config.lighting?.condition === 'dim'
        ? 'Room lighting is too dim for reliable joint tracking.'
        : minCriticalVis < 0.52
          ? 'Your lead arm or hands were partially hidden during the jab.'
          : trackingStabilityFactor < 60
            ? 'Tracking was unstable or too many frames were missed.'
            : 'Camera angle and lighting reduced landmark precision.';
    return {
      ...buildRejectedAssessment(
        config,
        'low_confidence',
        'Unable to assess this technique reliably.',
        `${lowReason} Adjust lighting or camera angle (45-degree or Side recommended) and try again.`,
        confidenceScore,
        samples.length,
      ),
      confidence: {
        score: confidenceScore,
        level: 'Low',
        factors: {
          landmarkVisibility: Math.round(landmarkVisibilityFactor),
          poseConfidence: Math.round(poseConfidenceFactor),
          cameraAngleFit: Math.round(cameraAngleFitFactor),
          movementCompleteness: Math.round(movementCompletenessFactor),
          trackingStability: Math.round(trackingStabilityFactor),
          referenceQuality: referenceQualityFactor,
          detectionCertainty: Math.round(detectionCertaintyFactor),
        },
        blockingReason: 'Unable to assess this technique reliably.',
      },
    };
  }

  // ---------- Evaluate the 7 Camera-Aware Jab Criteria (Phases 9 & 10) ----------
  const profile = getReferenceProfile('jab');
  const criteriaSpecs = profile.criteria.length > 0 ? profile.criteria : DEFAULT_JAB_CRITERIA;

  // 1. Starting Guard (15%) — hand heights, chin tuck, no pre-punch downward wind-up dip
  const startLeadScore = bandScore(startSample.leadDropTorso, -0.55, 0.14, 0.38);
  const startRearVisible = startSample.rearWrist.vis >= 0.55;
  const startRearScore = startRearVisible ? bandScore(startSample.rearDropTorso, -0.55, 0.14, 0.38) : startLeadScore;
  const startChinScore = bandScore(startSample.chinSpanTorso, 0.05, 0.62, 0.35);
  // Telegraphing check: did lead hand dip downward before extending?
  let maxPreDip = 0;
  for (let i = 1; i <= Math.min(peakIdx, initIdx + 2); i++) {
    const dip = (samples[i].leadWrist.y - startSample.leadWrist.y) / startSample.torsoHeight;
    if (dip > maxPreDip) maxPreDip = dip;
  }
  const noDipScore = bandScore(maxPreDip, -0.5, 0.05, 0.16);
  const startingGuardScore = Math.round(0.35 * startLeadScore + 0.25 * startRearScore + 0.15 * startChinScore + 0.25 * noDipScore);
  const startingGuardReason =
    noDipScore < 70
      ? 'Your lead hand dipped down before launching (telegraphing).'
      : startLeadScore < 70 || startRearScore < 70
        ? 'Your starting guard sat below your chin line.'
        : startChinScore < 70
          ? 'Your chin was lifted in the starting guard.'
          : 'Clean, tight starting guard with no telegraphing dip.';

  // 2. Lead-Arm Extension (20%) — observable in 45-degree & side; NOT assessable from Front
  const extensionObservable = config.cameraAngle !== 'front';
  const peakElbowDeg = peakSample.leadElbowDeg;
  const elbowExtScore = bandScore(peakElbowDeg, 156, 177, 36);
  const reachExtScore = bandScore(peakSample.leadReach2d, 0.86, 1.35, 0.34);
  const extensionScore = extensionObservable ? Math.round(0.55 * elbowExtScore + 0.45 * reachExtScore) : null;
  const extensionReason = !extensionObservable
    ? 'Not assessable from this camera angle'
    : peakElbowDeg < 142
      ? `Lead arm stopped short (elbow ~${Math.round(peakElbowDeg)}°; aim for 155°–175°).`
      : peakSample.leadReach2d < 0.78
        ? 'Lead punch reached short of full extension.'
        : `Strong, crisp lead-arm extension (~${Math.round(peakElbowDeg)}°).`;

  // 3. Punch Trajectory (15%) — straight-line linearity, vertical flatness, no elbow flare
  const linearityScore = bandScore(linearity, 0.88, 1.0, 0.38);
  const flatLineScore = bandScore(maxVerticalArc, 0, 0.10, 0.25);
  const initFlareDeg = samples[Math.min(peakIdx, initIdx + 1)].leadElbowFlareDeg;
  const flareScore = config.cameraAngle === 'side' ? 100 : bandScore(initFlareDeg, 0, 44, 38);
  const trajectoryScore = Math.round(
    config.cameraAngle === 'side'
      ? 0.55 * linearityScore + 0.45 * flatLineScore
      : 0.45 * linearityScore + 0.30 * flatLineScore + 0.25 * flareScore,
  );
  const trajectoryReason =
    linearityScore < 70 || flatLineScore < 70
      ? 'Your jab looped or drifted vertically instead of traveling straight.'
      : flareScore < 70
        ? 'Your lead elbow flared outward during the launch.'
        : 'Straight, direct punch trajectory with minimal telegraphing.';

  // 4. Rear-Hand Protection (15%) — observable unless occluded in strict side view
  const activeSamples = samples.slice(initIdx, peakIdx + 1);
  const rearVisMean = activeSamples.reduce((a, s) => a + s.rearWrist.vis, 0) / Math.max(1, activeSamples.length);
  const rearGuardObservable = !(config.cameraAngle === 'side' && rearVisMean < 0.55);
  let rearWorstDrop: number | null = null;
  let rearGuardScore: number | null = null;
  if (rearGuardObservable) {
    const drops = activeSamples.map((s) => s.rearDropTorso);
    rearWorstDrop = Math.max(...drops);
    const meanDrop = drops.reduce((a, b) => a + b, 0) / drops.length;
    const worstScore = bandScore(rearWorstDrop, -0.55, 0.13, 0.32);
    const meanScore = bandScore(meanDrop, -0.55, 0.10, 0.30);
    rearGuardScore = Math.round(0.6 * worstScore + 0.4 * meanScore);
  }
  const rearGuardReason = !rearGuardObservable
    ? 'Not assessable from this camera angle'
    : (rearGuardScore ?? 0) < 70
      ? 'Your rear hand dropped away from your cheek during the jab.'
      : 'Rear hand stayed securely pinned to your cheek throughout the punch.';

  // 5. Retraction (15%) — speed relative to extension + retracing same straight height line
  // Observable in 45-degree & side; NOT reliably assessable from Front
  const retractionObservable = config.cameraAngle !== 'front';
  let retractionDrop = 0;
  for (let i = peakIdx + 1; i <= recoveryIdx; i++) {
    const frac = recoveryIdx > peakIdx ? (i - peakIdx) / (recoveryIdx - peakIdx) : 1;
    const expectedY = peakW.y + (startSample.leadWrist.y - peakW.y) * frac;
    const lowDrop = (samples[i].leadWrist.y - expectedY) / samples[i].torsoHeight;
    if (lowDrop > retractionDrop) retractionDrop = lowDrop;
  }
  const speedRatio = retractionMs / Math.max(40, extensionMs);
  const retractSpeedScore = bandScore(speedRatio, 0.4, 1.25, 1.1);
  const retractLineScore = bandScore(retractionDrop, -0.5, 0.11, 0.28);
  const retractionScore = retractionObservable ? Math.round(0.5 * retractSpeedScore + 0.5 * retractLineScore) : null;
  const retractionReason = !retractionObservable
    ? 'Not assessable from this camera angle'
    : retractLineScore < 70
      ? 'Your lead hand dropped low on the return instead of retracing a straight line.'
      : retractSpeedScore < 70
        ? 'Your retraction was slower than your extension — snap the hand back faster.'
        : 'Fast, disciplined retraction along the same straight track.';

  // 6. Recovery to Guard (10%) — lead hand returns to cheek/chin height cleanly
  const postPeakSlice = samples.slice(recoveryIdx);
  const settledSample = postPeakSlice[postPeakSlice.length - 1] ?? endSample;
  const recoveryMs = settledSample.tsMs - peakSample.tsMs;
  const settledHeightScore = bandScore(settledSample.leadDropTorso, -0.55, 0.15, 0.38);
  const recoveryTimeScore = bandScore(recoveryMs, 60, 560, 520);
  const recoveryScore = Math.round(0.7 * settledHeightScore + 0.3 * recoveryTimeScore);
  const recoveryReason =
    settledHeightScore < 70
      ? 'Your lead hand finished too low instead of returning cleanly to chin guard.'
      : recoveryTimeScore < 70
        ? 'Recovery back to guard took too long.'
        : 'Lead hand recovered cleanly right back into your guard.';

  // 7. Balance & Posture (10%) — minimal forward/lateral torso lean and controlled head position
  const peakLean = peakSample.torsoLeanDeg;
  const leanDelta = Math.abs(peakLean - startSample.torsoLeanDeg);
  const absLeanScore = bandScore(peakLean, 0, 15, 22);
  const deltaLeanScore = bandScore(leanDelta, 0, 10, 18);
  const balanceScore = Math.round(0.6 * absLeanScore + 0.4 * deltaLeanScore);
  const balanceReason =
    absLeanScore < 70 || deltaLeanScore < 70
      ? `You leaned forward (~${Math.round(peakLean)}°) instead of punching with arm reach.`
      : 'Well-balanced upright posture throughout the jab.';

  // Assemble criteria with configurable weights & re-normalization over observable criteria ONLY
  const rawResults: Record<
    JabCriterionId,
    { observable: boolean; score: number | null; reason: string; measuredValue: string }
  > = {
    starting_guard: {
      observable: true,
      score: startingGuardScore,
      reason: startingGuardReason,
      measuredValue: `drop ${startSample.leadDropTorso.toFixed(2)} torso, dip ${maxPreDip.toFixed(2)}`,
    },
    extension: {
      observable: extensionObservable,
      score: extensionScore,
      reason: extensionReason,
      measuredValue: extensionObservable
        ? `elbow ${Math.round(peakElbowDeg)}°, reach ${peakSample.leadReach2d.toFixed(2)} torso`
        : 'Not assessable',
    },
    trajectory: {
      observable: true,
      score: trajectoryScore,
      reason: trajectoryReason,
      measuredValue: `linearity ${Math.round(linearity * 100)}%, arc ${maxVerticalArc.toFixed(2)} torso`,
    },
    rear_hand_protection: {
      observable: rearGuardObservable,
      score: rearGuardScore,
      reason: rearGuardReason,
      measuredValue:
        rearGuardObservable && rearWorstDrop !== null
          ? `worst drop ${rearWorstDrop.toFixed(2)} torso`
          : 'Not assessable',
    },
    retraction: {
      observable: retractionObservable,
      score: retractionScore,
      reason: retractionReason,
      measuredValue: retractionObservable
        ? `ratio ${speedRatio.toFixed(2)}x, drop ${retractionDrop.toFixed(2)} torso`
        : 'Not assessable',
    },
    recovery: {
      observable: true,
      score: recoveryScore,
      reason: recoveryReason,
      measuredValue: `final drop ${settledSample.leadDropTorso.toFixed(2)} torso (${Math.round(recoveryMs)} ms)`,
    },
    balance: {
      observable: true,
      score: balanceScore,
      reason: balanceReason,
      measuredValue: `torso lean ${Math.round(peakLean)}°`,
    },
  };

  let observableWeightSum = 0;
  const resolvedWeights: Record<JabCriterionId, number> = {} as Record<JabCriterionId, number>;
  for (const spec of criteriaSpecs) {
    const w = config.weights?.[spec.id] ?? spec.weight;
    resolvedWeights[spec.id] = w;
    if (rawResults[spec.id].observable) {
      observableWeightSum += w;
    }
  }

  let weightedScoreSum = 0;
  const criteria: CriterionEvaluation[] = criteriaSpecs.map((spec) => {
    const r = rawResults[spec.id];
    const baseWeight = resolvedWeights[spec.id];
    const effectiveWeight = r.observable && observableWeightSum > 0 ? baseWeight / observableWeightSum : 0;
    if (r.observable && r.score !== null) {
      weightedScoreSum += r.score * effectiveWeight;
    }
    const status: CriterionEvaluation['status'] = !r.observable
      ? 'not_assessable'
      : (r.score ?? 0) >= 75
        ? 'good'
        : (r.score ?? 0) >= 58
          ? 'acceptable'
          : 'needs_improvement';
    return {
      id: spec.id,
      label: spec.label,
      simpleDescription: spec.simpleDescription,
      baseWeight,
      effectiveWeight: Number(effectiveWeight.toFixed(4)),
      observable: r.observable,
      score: r.score,
      status,
      reason: r.reason,
      measuredValue: r.measuredValue,
      targetRange: spec.targetSummary,
    };
  });

  const finalScore = Math.round(clamp(weightedScoreSum, 0, 100));

  // ---------- Generate Strictly Evidence-Based Feedback (Phase 13) ----------
  const observableCriteria = criteria.filter((c) => c.observable && c.score !== null);
  const goodCriteria = [...observableCriteria]
    .filter((c) => (c.score ?? 0) >= 76)
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  const weakCriteria = [...observableCriteria]
    .filter((c) => (c.score ?? 0) < 70)
    .sort((a, b) => (a.score ?? 0) - (b.score ?? 0));

  const good = goodCriteria.slice(0, 3).map((c) => c.reason);
  const needsImprovement = weakCriteria.slice(0, 3).map((c) => c.reason);

  const NEXT_ACTION_BY_CRITERION: Record<JabCriterionId, string> = {
    starting_guard: 'Start with both fists at cheekbone height and shoot straight out without dipping first.',
    extension: 'Extend your lead arm fully toward the target while turning your knuckles over at impact.',
    trajectory: 'Drive your fist straight down the pipe from your cheek without flaring your elbow.',
    rear_hand_protection: 'Glue your rear glove tightly to your cheek throughout the entire jab.',
    retraction: 'Pull your lead fist back along the exact same height line as fast as you threw it.',
    recovery: 'Snap your lead hand all the way back to chin guard immediately after retraction.',
    balance: 'Keep your head and chest centered over your hips — punch with your arm reach, not by leaning.',
  };

  const nextAction =
    weakCriteria.length > 0
      ? NEXT_ACTION_BY_CRITERION[weakCriteria[0].id]
      : 'Solid fundamentals! Repeat at a sharper pace while keeping your rear hand glued to your cheek.';

  // ---------- Capture Normalized User Skeleton Poses for Reference Comparison UI (Phase 15) ----------
  const forwardSign: 1 | -1 = peakW.x - peakSample.leadShoulder.x >= 0 ? 1 : -1;
  const phaseFrameMap: Array<[MovementPhaseId, FrameSample]> = [
    ['starting_guard', startSample],
    ['initiation', samples[initIdx]],
    ['extension', samples[extensionIdx]],
    ['peak_extension', peakSample],
    ['retraction', samples[retractionMidIdx]],
    ['recovery', settledSample],
  ];

  const phasePoses: Partial<Record<MovementPhaseId, CapturedPhasePose>> = {};
  for (const [phaseId, samp] of phaseFrameMap) {
    const joints = normalizePoseToBodyFrame(samp.lm, config.stance, forwardSign);
    if (joints) {
      phasePoses[phaseId] = { phase: phaseId, tsMs: samp.tsMs, joints };
    }
  }

  return {
    scored: true,
    score: finalScore,
    confidence: {
      score: confidenceScore,
      level: confidenceLevel,
      factors: {
        landmarkVisibility: Math.round(landmarkVisibilityFactor),
        poseConfidence: Math.round(poseConfidenceFactor),
        cameraAngleFit: Math.round(cameraAngleFitFactor),
        movementCompleteness: Math.round(movementCompletenessFactor),
        trackingStability: Math.round(trackingStabilityFactor),
        referenceQuality: referenceQualityFactor,
        detectionCertainty: Math.round(detectionCertaintyFactor),
      },
      blockingReason: null,
    },
    techniqueId: 'jab',
    stance: config.stance,
    cameraAngle: config.cameraAngle,
    rejectionReason: null,
    headline:
      finalScore >= 85
        ? 'Crisp, technically strong Jab!'
        : finalScore >= 72
          ? 'Good Jab — small tweaks will sharpen it.'
          : finalScore >= 58
            ? 'Acceptable Jab — focus on the key correction below.'
            : 'Needs work — fix the fundamentals below and try again.',
    actionableInstruction: null,
    criteria,
    feedback: {
      good,
      needsImprovement,
      nextAction,
    },
    phasesCaptured,
    phasePoses,
    metrics: {
      totalDurationMs: Math.round(totalDurationMs),
      extensionMs: Math.round(extensionMs),
      retractionMs: Math.round(retractionMs),
      recoveryMs: Math.round(recoveryMs),
      peakElbowAngleDeg: extensionObservable ? Math.round(peakElbowDeg) : null,
      peakReachTorso: Number(peakSample.leadReach2d.toFixed(2)),
      trajectoryLinearity: Number(linearity.toFixed(2)),
      rearHandWorstDropTorso: rearWorstDrop !== null ? Number(rearWorstDrop.toFixed(2)) : null,
      torsoLeanDeg: Math.round(peakLean),
      frameCount: samples.length,
    },
  };
}

/* ---------- Live Streaming Temporal Jab Detector (Phase 8) ---------- */

export type LiveJabState = 'idle_guard' | 'extending' | 'retracting';

export interface LiveJabTickResult {
  phase: MovementPhaseId;
  state: LiveJabState;
  /** Non-null on the exact frame a Jab attempt finishes (scored OR honestly rejected). */
  completedAttempt: JabAssessment | null;
}

/**
 * Stateful streaming detector that ingests live MediaPipe frames, segments individual
 * Jab attempts across all 6 phases, tolerates dropped frames via timestamp `dt`, and
 * invokes `evaluateJabSequence` once retraction/recovery completes (or times out).
 */
export class LiveJabDetector {
  private preBuffer: Array<{ tsMs: number; landmarks: LandmarkList; sample: FrameSample }> = [];
  private activeFrames: Array<{ tsMs: number; landmarks: LandmarkList }> = [];
  private state: LiveJabState = 'idle_guard';
  private baseLeadDrive = 0.35;
  private peakLeadDrive = 0;
  private startTsMs = 0;
  private peakTsMs = 0;
  private retractReachedTsMs: number | null = null;
  private lastCompletedTsMs = -Infinity;
  private config: JabScorerConfig;

  constructor(config: JabScorerConfig) {
    this.config = { ...config };
  }

  setConfig(next: Partial<JabScorerConfig>): void {
    this.config = { ...this.config, ...next };
  }

  reset(): void {
    this.preBuffer = [];
    this.activeFrames = [];
    this.state = 'idle_guard';
    this.peakLeadDrive = 0;
    this.startTsMs = 0;
    this.peakTsMs = 0;
    this.retractReachedTsMs = null;
  }

  update(landmarks: LandmarkList | null, nowMs: number): LiveJabTickResult {
    const sample = landmarks ? extractFrameSample(landmarks, nowMs, this.config.stance, this.config.cameraAngle) : null;

    if (!sample || !landmarks) {
      // If mid-punch and tracking drops too long, finish and let evaluator reject honestly
      if (this.state !== 'idle_guard' && nowMs - this.startTsMs > 500) {
        const attempt = evaluateJabSequence(this.activeFrames, this.config);
        this.reset();
        this.lastCompletedTsMs = nowMs;
        return { phase: 'starting_guard', state: 'idle_guard', completedAttempt: attempt };
      }
      return { phase: 'starting_guard', state: this.state, completedAttempt: null };
    }

    // Cooldown between attempts so one punch never double-fires
    if (this.state === 'idle_guard') {
      this.preBuffer.push({ tsMs: nowMs, landmarks, sample });
      const cutoff = nowMs - 320;
      while (this.preBuffer.length > 0 && this.preBuffer[0].tsMs < cutoff) {
        this.preBuffer.shift();
      }

      // Compute resting guard baseline from pre-buffer
      if (this.preBuffer.length >= 2) {
        const drives = this.preBuffer.map((b) => b.sample.leadDrive);
        this.baseLeadDrive = Math.min(...drives.slice(0, Math.max(1, drives.length - 1)));
      } else {
        this.baseLeadDrive = sample.leadDrive;
      }

      if (nowMs - this.lastCompletedTsMs < 350) {
        return { phase: 'starting_guard', state: 'idle_guard', completedAttempt: null };
      }

      const startThreshold = Math.max(this.baseLeadDrive + 0.14, this.config.cameraAngle === 'front' ? 0.46 : 0.50);
      const rearThreshold = Math.max(0.54, sample.leadDrive + 0.16);
      const leadInitiated = sample.leadDrive >= startThreshold;
      const rearWrongArmInitiated = sample.rearDrive >= rearThreshold && sample.rearDrive > sample.leadDrive + 0.18;

      if (leadInitiated || rearWrongArmInitiated) {
        this.state = 'extending';
        this.startTsMs = this.preBuffer[0]?.tsMs ?? nowMs;
        this.peakLeadDrive = sample.leadDrive;
        this.peakTsMs = nowMs;
        this.retractReachedTsMs = null;
        this.activeFrames = this.preBuffer.map((b) => ({ tsMs: b.tsMs, landmarks: b.landmarks }));
        return { phase: 'initiation', state: 'extending', completedAttempt: null };
      }

      return { phase: 'starting_guard', state: 'idle_guard', completedAttempt: null };
    }

    // Active punch recording
    this.activeFrames.push({ tsMs: nowMs, landmarks });

    if (this.state === 'extending') {
      if (sample.leadDrive >= this.peakLeadDrive) {
        this.peakLeadDrive = sample.leadDrive;
        this.peakTsMs = nowMs;
      } else if (
        this.peakLeadDrive - sample.leadDrive >= 0.08 ||
        (nowMs - this.peakTsMs > 180 && sample.leadDrive < this.peakLeadDrive)
      ) {
        this.state = 'retracting';
      }

      // Safety timeout if arm stays stuck extended
      if (nowMs - this.startTsMs > 1600) {
        const attempt = evaluateJabSequence(this.activeFrames, this.config);
        this.reset();
        this.lastCompletedTsMs = nowMs;
        return { phase: 'starting_guard', state: 'idle_guard', completedAttempt: attempt };
      }

      return {
        phase: sample.leadDrive >= this.peakLeadDrive * 0.94 ? 'peak_extension' : 'extension',
        state: 'extending',
        completedAttempt: null,
      };
    }

    // Retracting -> wait briefly for hand to settle into recovery guard
    const retractTarget = this.baseLeadDrive + Math.max(0.12, (this.peakLeadDrive - this.baseLeadDrive) * 0.35);
    if (this.retractReachedTsMs === null && sample.leadDrive <= retractTarget) {
      this.retractReachedTsMs = nowMs;
    }

    const settledInGuard =
      this.retractReachedTsMs !== null &&
      (sample.leadDropTorso <= 0.16 || nowMs - this.retractReachedTsMs >= 160);
    const timedOut = nowMs - this.startTsMs > 1700;

    if (settledInGuard || timedOut) {
      const attempt = evaluateJabSequence(this.activeFrames, this.config);
      this.reset();
      this.lastCompletedTsMs = nowMs;
      return { phase: 'recovery', state: 'idle_guard', completedAttempt: attempt };
    }

    return {
      phase: this.retractReachedTsMs !== null ? 'recovery' : 'retraction',
      state: 'retracting',
      completedAttempt: null,
    };
  }
}

/* ---------- Phase 11: Coach Calibration Alignment Harness ---------- */

export type CoachRatingLabel =
  | 'Excellent'
  | 'Good'
  | 'Acceptable'
  | 'Needs improvement'
  | 'Incorrect';

export const COACH_LABEL_SCORE_BANDS: Record<CoachRatingLabel, [number, number]> = {
  Excellent: [85, 100],
  Good: [72, 84],
  Acceptable: [58, 71],
  'Needs improvement': [40, 57],
  Incorrect: [0, 39],
};

export interface CalibrationSample {
  id: string;
  coachLabel: CoachRatingLabel;
  experienceLevel: 'beginner' | 'intermediate' | 'experienced' | 'coach';
  config: JabScorerConfig;
  frames: Array<{ tsMs: number; landmarks: LandmarkList }>;
}

export interface CalibrationReport {
  totalSamples: number;
  scoredSamples: number;
  bandAgreementRate: number; // 0..1
  meanAbsoluteError: number; // points vs band midpoint
  falsePositivesOnIncorrect: number;
  perSample: Array<{
    id: string;
    coachLabel: CoachRatingLabel;
    expectedBand: [number, number];
    predictedScore: number | null;
    withinBand: boolean;
    errorPts: number;
  }>;
}

/**
 * Compares automated Jab scores against labeled coach evaluations to verify
 * realism, calibration alignment, and absence of inflated/random scoring.
 */
export function evaluateCalibrationAlignment(samples: CalibrationSample[]): CalibrationReport {
  let withinCount = 0;
  let totalError = 0;
  let scoredSamples = 0;
  let falsePositivesOnIncorrect = 0;
  const perSample: CalibrationReport['perSample'] = [];

  for (const s of samples) {
    const res = evaluateJabSequence(s.frames, s.config);
    const band = COACH_LABEL_SCORE_BANDS[s.coachLabel];
    const midpoint = (band[0] + band[1]) / 2;

    if (s.coachLabel === 'Incorrect') {
      const within = !res.scored || (res.score !== null && res.score <= band[1]);
      if (!within) falsePositivesOnIncorrect++;
      const err = res.score === null ? 0 : Math.max(0, res.score - band[1]);
      if (within) withinCount++;
      totalError += err;
      perSample.push({
        id: s.id,
        coachLabel: s.coachLabel,
        expectedBand: band,
        predictedScore: res.score,
        withinBand: within,
        errorPts: Math.round(err),
      });
      continue;
    }

    if (res.scored && res.score !== null) {
      scoredSamples++;
      const within = res.score >= band[0] && res.score <= band[1];
      const err = within ? 0 : Math.abs(res.score - midpoint);
      if (within) withinCount++;
      totalError += err;
      perSample.push({
        id: s.id,
        coachLabel: s.coachLabel,
        expectedBand: band,
        predictedScore: res.score,
        withinBand: within,
        errorPts: Math.round(err),
      });
    } else {
      totalError += midpoint;
      perSample.push({
        id: s.id,
        coachLabel: s.coachLabel,
        expectedBand: band,
        predictedScore: null,
        withinBand: false,
        errorPts: Math.round(midpoint),
      });
    }
  }

  return {
    totalSamples: samples.length,
    scoredSamples,
    bandAgreementRate: samples.length > 0 ? Number((withinCount / samples.length).toFixed(3)) : 0,
    meanAbsoluteError: samples.length > 0 ? Number((totalError / samples.length).toFixed(1)) : 0,
    falsePositivesOnIncorrect,
    perSample,
  };
}
