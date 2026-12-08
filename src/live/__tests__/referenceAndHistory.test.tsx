import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  REFERENCE_LIBRARY,
  canUseReferenceFor,
  extractReferenceProfileFromLandmarks,
} from '../referenceLibrary';
import {
  getAttemptProgressSummary,
  recordTechniqueAttempt,
} from '../attemptHistory';
import {
  AdaptiveLandmarkSmoother,
  PosePerformanceMonitor,
} from '../performanceMonitor';
import { evaluateJabSequence } from '../jabAnalyzer';
import { CameraReadinessChecker, assessLighting } from '../cameraReadiness';
import { CameraReadinessPanel } from '../../components/CameraReadinessPanel';
import { LightingGuidanceOverlay } from '../../components/LightingGuidanceOverlay';
import { JabScorePanel } from '../../components/JabScorePanel';
import { LandmarkList, POSE_INDEX as P } from '../types';
import type { StorageLike } from '../../lib/activity';

function memStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
  };
}

function makeSimplePose(leadX = 0.42, leadY = 0.25): LandmarkList {
  const lm: LandmarkList = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0.96 }));
  lm[P.NOSE] = { x: 0.50, y: 0.20, z: -0.04, visibility: 0.98 };
  lm[P.LEFT_SHOULDER] = { x: 0.44, y: 0.30, z: -0.04, visibility: 0.98 };
  lm[P.RIGHT_SHOULDER] = { x: 0.56, y: 0.30, z: 0.04, visibility: 0.96 };
  lm[P.LEFT_ELBOW] = { x: (0.44 + leadX) / 2, y: 0.36, z: -0.06, visibility: 0.96 };
  lm[P.RIGHT_ELBOW] = { x: 0.56, y: 0.42, z: 0.02, visibility: 0.95 };
  lm[P.LEFT_WRIST] = { x: leadX, y: leadY, z: -0.10, visibility: 0.97 };
  lm[P.RIGHT_WRIST] = { x: 0.52, y: 0.24, z: -0.04, visibility: 0.95 };
  lm[P.LEFT_HIP] = { x: 0.46, y: 0.60, z: -0.02, visibility: 0.94 };
  lm[P.RIGHT_HIP] = { x: 0.54, y: 0.60, z: 0.02, visibility: 0.94 };
  return lm;
}

describe('Phase 3, 4, 5 & 16: Reference Library Governance & Normalization Pipeline', () => {
  it('separates display, analysis, and modelTraining permissions strictly', () => {
    const jab = REFERENCE_LIBRARY.jab;
    expect(canUseReferenceFor(jab, 'display')).toBe(true);
    expect(canUseReferenceFor(jab, 'analysis')).toBe(true);
    expect(canUseReferenceFor(jab, 'modelTraining')).toBe(false);

    // Pending coach uploads cannot be used for anything until authorized
    expect(canUseReferenceFor(REFERENCE_LIBRARY.cross, 'display')).toBe(false);
    expect(canUseReferenceFor(REFERENCE_LIBRARY.cross, 'analysis')).toBe(false);
    expect(canUseReferenceFor(REFERENCE_LIBRARY.cross, 'modelTraining')).toBe(false);
  });

  it('refuses unauthorized reference extraction and succeeds for authorized contributor landmarks', () => {
    const frames = [0.40, 0.32, 0.22, 0.12, 0.24, 0.40].map((x, i) => ({
      tsMs: i * 50,
      landmarks: makeSimplePose(x, 0.26),
    }));

    const blocked = extractReferenceProfileFromLandmarks({
      referenceId: 'unauth-1',
      techniqueId: 'jab',
      creator: 'Public Video',
      stance: 'orthodox',
      cameraAngle: '45-degree',
      permissionStatus: 'research_reference_only',
      permissions: { display: true, analysis: false, modelTraining: false },
      attribution: 'Research only',
      frames,
    });
    expect(blocked.ok).toBe(false);

    const allowed = extractReferenceProfileFromLandmarks({
      referenceId: 'coach-sanmitra-jab-1',
      techniqueId: 'jab',
      creator: 'Coach Sanmitra',
      stance: 'orthodox',
      cameraAngle: '45-degree',
      permissionStatus: 'authorized_contributor',
      permissions: { display: true, analysis: true, modelTraining: false },
      attribution: 'Authorized Coach Upload — Sanmitra (Limitless Boxing)',
      frames,
    });
    expect(allowed.ok).toBe(true);
    if (allowed.ok) {
      expect(allowed.profile.phases).toHaveLength(6);
      expect(allowed.profile.videoMetadata.storedVideoFile).toBe(false);
      expect(allowed.profile.permissions.modelTraining).toBe(false);
    }
  });
});

describe('Phase 14: Real Attempt Score History & Improvement Tracking', () => {
  it('tracks Attempt 1 -> 2 -> 3, Personal Best, and exact +18 improvement without manipulation', () => {
    const storage = memStorage();
    recordTechniqueAttempt(
      { techniqueId: 'jab', stance: 'orthodox', cameraAngle: '45-degree', score: 61, confidenceLevel: 'High', confidenceScore: 86, topGood: null, topImprovement: 'Rear hand dropped' },
      storage,
    );
    recordTechniqueAttempt(
      { techniqueId: 'jab', stance: 'orthodox', cameraAngle: '45-degree', score: 70, confidenceLevel: 'High', confidenceScore: 88, topGood: 'Strong extension', topImprovement: 'Retract faster' },
      storage,
    );
    recordTechniqueAttempt(
      { techniqueId: 'jab', stance: 'orthodox', cameraAngle: '45-degree', score: 79, confidenceLevel: 'High', confidenceScore: 91, topGood: 'Strong extension', topImprovement: null },
      storage,
    );

    const summary = getAttemptProgressSummary('jab', storage);
    expect(summary.totalAttempts).toBe(3);
    expect(summary.latest?.score).toBe(79);
    expect(summary.previous?.score).toBe(70);
    expect(summary.personalBest?.score).toBe(79);
    expect(summary.improvementFromPrevious).toBe(9);
    expect(summary.improvementFromFirst).toBe(18);
  });
});

describe('Phase 6 & 17: Pose Performance Monitor & Velocity-Adaptive Smoother', () => {
  it('throttles frame rate adaptively when inference latency rises on slow devices', () => {
    const mon = new PosePerformanceMonitor(30, 100);
    mon.recordCameraInit(320);
    mon.recordModelLoad(740);

    // Simulate slow 48 ms inference latency on a budget mobile CPU
    for (let i = 0; i < 10; i++) {
      mon.recordInference(i * 100, 48);
    }
    const snap = mon.snapshot();
    expect(snap.cameraInitMs).toBe(320);
    expect(snap.modelLoadMs).toBe(740);
    expect(snap.avgInferenceMs).toBeCloseTo(48, 0);
    expect(snap.targetIntervalMs).toBeGreaterThan(55);
    // Asking to process only 20 ms after last inference should be cleanly skipped
    expect(mon.shouldProcessFrame(920)).toBe(false);
    expect(mon.snapshot().droppedFrames).toBeGreaterThanOrEqual(1);
  });

  it('AdaptiveLandmarkSmoother dampens idle jitter while preserving fast jab peak reach', () => {
    const smoother = new AdaptiveLandmarkSmoother();
    // Idle jitter around x=0.40
    smoother.smooth(makeSimplePose(0.40), 0);
    const damped = smoother.smooth(makeSimplePose(0.41), 33);
    // High damping on tiny movement: barely moves
    expect(damped[P.LEFT_WRIST].x).toBeLessThan(0.404);

    // Rapid punch extension from x=0.40 -> x=0.14 in 40 ms -> high velocity opens alpha near 0.88!
    const peak = smoother.smooth(makeSimplePose(0.14), 73);
    expect(peak[P.LEFT_WRIST].x).toBeLessThan(0.18);
  });
});

describe('UI Smoke: CameraReadinessPanel & JabScorePanel', () => {
  it('renders readiness checklist and both scored + unscored Jab panels cleanly', () => {
    const checker = new CameraReadinessChecker();
    const report = checker.evaluate({ landmarks: makeSimplePose(), nowMs: 1000, lightingLuma: 130 });
    const readinessHtml = renderToStaticMarkup(
      <CameraReadinessPanel report={report} selectedAngle="45-degree" />,
    );
    expect(readinessHtml).toContain('data-testid="camera-readiness-panel"');
    expect(readinessHtml).toContain('CAMERA READY');

    const unscored = evaluateJabSequence([], { stance: 'orthodox', cameraAngle: '45-degree' });
    const storage = memStorage();
    const unscoredHtml = renderToStaticMarkup(
      <JabScorePanel assessment={unscored} progress={getAttemptProgressSummary('jab', storage)} />,
    );
    expect(unscoredHtml).toContain('data-testid="jab-assessment-unscored"');
    expect(unscoredHtml).toContain('Punch not detected clearly');

    // Front camera scored Jab renders "Not assessable from this camera angle"
    const frontFrames = [0.40, 0.38, 0.36, 0.35, 0.36, 0.38, 0.40].map((x, i) => {
      const lm = makeSimplePose(x, 0.25);
      const zMap = [-0.08, -0.15, -0.28, -0.38, -0.26, -0.14, -0.08];
      lm[P.LEFT_WRIST] = { ...lm[P.LEFT_WRIST], z: zMap[i] };
      return { tsMs: i * 45, landmarks: lm };
    });
    const frontAssessment = evaluateJabSequence(frontFrames, { stance: 'orthodox', cameraAngle: 'front' });
    expect(frontAssessment.scored).toBe(true);
    const scoredHtml = renderToStaticMarkup(
      <JabScorePanel assessment={frontAssessment} progress={getAttemptProgressSummary('jab', storage)} />,
    );
    expect(scoredHtml).toContain('data-testid="jab-assessment-card"');
    expect(scoredHtml).toContain('Not assessable from this camera angle');
    expect(scoredHtml).toContain('MOVEMENT PHASE COMPARISON');

    // LightingGuidanceOverlay renders clear boxing instructions when dark or dim
    const darkLight = assessLighting({ meanLuma: 20, subjectLuma: 18, backgroundLuma: 22, darkPct: 0.9, clippedBrightPct: 0 });
    const pausedLightHtml = renderToStaticMarkup(
      <LightingGuidanceOverlay assessment={darkLight} paused />,
    );
    expect(pausedLightHtml).toContain('data-testid="lighting-paused-overlay"');
    expect(pausedLightHtml).toContain('LOW LIGHT · SCORING PAUSED');
    expect(pausedLightHtml).toContain('HOW TO FIX LIGHTING');

    const dimLight = assessLighting({ meanLuma: 54, subjectLuma: 52, backgroundLuma: 56, darkPct: 0.2, clippedBrightPct: 0 });
    const dimHtml = renderToStaticMarkup(
      <LightingGuidanceOverlay assessment={dimLight} paused={false} />,
    );
    expect(dimHtml).toContain('data-testid="lighting-dim-banner"');
  });
});
