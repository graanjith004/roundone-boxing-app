import { describe, it, expect } from 'vitest';
import {
  CameraReadinessChecker,
  LightingGuard,
  assessLighting,
  estimateCameraAngle,
} from '../cameraReadiness';
import { LandmarkList, POSE_INDEX as P } from '../types';

type Pt = [number, number, number?, number?];

function makePose(over: Partial<Record<keyof typeof P, Pt>> = {}): LandmarkList {
  const lm: LandmarkList = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0.95 }));
  // Default 45-degree orthodox stance upper body (ankles hidden to prove Jab doesn't require full body!)
  const base: Partial<Record<keyof typeof P, Pt>> = {
    NOSE: [0.50, 0.20, -0.05, 0.98],
    LEFT_SHOULDER: [0.44, 0.30, -0.04, 0.98],
    RIGHT_SHOULDER: [0.56, 0.31, 0.04, 0.96],
    LEFT_ELBOW: [0.42, 0.42, -0.08, 0.96],
    RIGHT_ELBOW: [0.55, 0.43, 0.01, 0.95],
    LEFT_WRIST: [0.39, 0.25, -0.12, 0.97],
    RIGHT_WRIST: [0.51, 0.24, -0.04, 0.94],
    LEFT_HIP: [0.46, 0.60, -0.02, 0.92],
    RIGHT_HIP: [0.54, 0.60, 0.02, 0.92],
    LEFT_ANKLE: [0.44, 0.99, 0, 0.1],
    RIGHT_ANKLE: [0.56, 0.99, 0, 0.1],
  };
  for (const [k, v] of Object.entries({ ...base, ...over }) as [keyof typeof P, Pt][]) {
    lm[P[k]] = { x: v[0], y: v[1], z: v[2] ?? 0, visibility: v[3] ?? 0.96 };
  }
  return lm;
}

describe('Phase 7 & 18: Camera Readiness Preflight System', () => {
  it('passes Jab readiness with upper body only (does NOT unnecessarily require full body / ankles)', () => {
    const checker = new CameraReadinessChecker();
    const report = checker.evaluate({
      landmarks: makePose(),
      nowMs: 1000,
      techniqueId: 'jab',
      stance: 'orthodox',
      selectedAngle: '45-degree',
      lightingLuma: 135,
    });
    expect(report.ready).toBe(true);
    expect(report.readinessScore).toBeGreaterThanOrEqual(90);
    expect(report.items.some((i) => i.id === 'lower_body')).toBe(false);
  });

  it('requires full body (ankles) when evaluating Stance technique', () => {
    const checker = new CameraReadinessChecker();
    const report = checker.evaluate({
      landmarks: makePose(), // ankles have visibility 0.1
      nowMs: 1000,
      techniqueId: 'stance_orthodox',
      stance: 'orthodox',
      selectedAngle: '45-degree',
      lightingLuma: 135,
    });
    expect(report.ready).toBe(false);
    expect(report.items.find((i) => i.id === 'lower_body')?.status).toBe('fail');
  });

  it('flags poor lighting with actionable instruction and passes in normal/bright lighting', () => {
    const checker = new CameraReadinessChecker();
    const dark = checker.evaluate({
      landmarks: makePose(),
      nowMs: 1000,
      techniqueId: 'jab',
      selectedAngle: '45-degree',
      lightingLuma: 28,
    });
    expect(dark.ready).toBe(false);
    expect(dark.items.find((i) => i.id === 'lighting')?.status).toBe('fail');
    expect(dark.instructions.some((m) => m.includes('Lighting is insufficient'))).toBe(true);

    const normal = checker.evaluate({
      landmarks: makePose(),
      nowMs: 1500,
      techniqueId: 'jab',
      selectedAngle: '45-degree',
      lightingLuma: 140,
    });
    expect(normal.ready).toBe(true);
    expect(normal.items.find((i) => i.id === 'lighting')?.status).toBe('pass');
  });

  it('reports exact missing joint for wrists, elbows, and shoulders', () => {
    const checker = new CameraReadinessChecker();

    const missingRightWrist = checker.evaluate({
      landmarks: makePose({ RIGHT_WRIST: [0.51, 0.24, 0, 0.2] }),
      nowMs: 1000,
      selectedAngle: '45-degree',
      lightingLuma: 130,
    });
    expect(missingRightWrist.ready).toBe(false);
    expect(missingRightWrist.instructions.some((m) => m.includes('right wrist is not visible'))).toBe(true);

    const missingLeftElbow = checker.evaluate({
      landmarks: makePose({ LEFT_ELBOW: [0.42, 0.42, 0, 0.15] }),
      nowMs: 1200,
      selectedAngle: '45-degree',
      lightingLuma: 130,
    });
    expect(missingLeftElbow.ready).toBe(false);
    expect(missingLeftElbow.instructions.some((m) => m.includes('left elbow is not visible'))).toBe(true);

    const missingShoulder = checker.evaluate({
      landmarks: makePose({ LEFT_SHOULDER: [0.44, 0.30, 0, 0.1] }),
      nowMs: 1400,
      selectedAngle: '45-degree',
      lightingLuma: 130,
    });
    expect(missingShoulder.ready).toBe(false);
    expect(missingShoulder.instructions.some((m) => m.includes('left shoulder is not visible'))).toBe(true);
  });

  it('detects too-close and too-far camera distances and works reliably in Side camera angle', () => {
    const checker = new CameraReadinessChecker();

    const tooClose = checker.evaluate({
      landmarks: makePose({
        LEFT_SHOULDER: [0.35, 0.15],
        RIGHT_SHOULDER: [0.65, 0.15],
        LEFT_HIP: [0.38, 0.85],
        RIGHT_HIP: [0.62, 0.85],
      }),
      nowMs: 1000,
      selectedAngle: '45-degree',
      lightingLuma: 120,
    });
    expect(tooClose.ready).toBe(false);
    expect(tooClose.instructions.some((m) => m.includes('Move farther from the camera'))).toBe(true);

    // Side view: shoulders nearly overlap in 2D (sw2d = 0.04) but torso height is healthy (0.30)!
    const sidePose = makePose({
      LEFT_SHOULDER: [0.48, 0.30, -0.08, 0.96],
      RIGHT_SHOULDER: [0.52, 0.31, 0.08, 0.90],
      LEFT_HIP: [0.49, 0.60, -0.06, 0.94],
      RIGHT_HIP: [0.51, 0.60, 0.06, 0.90],
      RIGHT_WRIST: [0.52, 0.25, 0.06, 0.35], // far-side wrist partially occluded in strict side view
    });
    expect(estimateCameraAngle(sidePose)).toBe('side');
    const sideReport = checker.evaluate({
      landmarks: sidePose,
      nowMs: 1500,
      selectedAngle: 'side',
      lightingLuma: 120,
    });
    expect(sideReport.ready).toBe(true);
    expect(sideReport.items.find((i) => i.id === 'framing_distance')?.status).toBe('pass');
  });

  it('warns with recommended angle when Front camera is selected for Jab', () => {
    const checker = new CameraReadinessChecker();
    const frontPose = makePose({
      LEFT_SHOULDER: [0.40, 0.30],
      RIGHT_SHOULDER: [0.60, 0.30],
    });
    expect(estimateCameraAngle(frontPose)).toBe('front');
    const report = checker.evaluate({
      landmarks: frontPose,
      nowMs: 1000,
      techniqueId: 'jab',
      selectedAngle: 'front',
      lightingLuma: 130,
    });
    expect(report.ready).toBe(true);
    expect(report.items.find((i) => i.id === 'camera_angle')?.status).toBe('warn');
    expect(report.instructions.some((m) => m.includes('Recommended camera angle for Jab analysis: Side or 45-degree'))).toBe(true);
  });

  it('fails camera stability during rapid shake and auto-recovers once held steady', () => {
    const checker = new CameraReadinessChecker();
    // Simulate erratic handheld shake
    const shakyPositions = [0.40, 0.56, 0.38, 0.58, 0.39, 0.57];
    let last = checker.evaluate({ landmarks: makePose(), nowMs: 0, lightingLuma: 120 });
    shakyPositions.forEach((x, idx) => {
      last = checker.evaluate({
        landmarks: makePose({ LEFT_SHOULDER: [x - 0.05, 0.30], RIGHT_SHOULDER: [x + 0.05, 0.30] }),
        nowMs: 100 + idx * 80,
        lightingLuma: 120,
      });
    });
    expect(last.ready).toBe(false);
    expect(last.items.find((i) => i.id === 'stability')?.status).toBe('fail');

    // Hold steady for > 700 ms -> auto-recheck passes!
    for (let t = 1200; t <= 2000; t += 100) {
      last = checker.evaluate({ landmarks: makePose(), nowMs: t, lightingLuma: 120 });
    }
    expect(last.ready).toBe(true);
    expect(last.items.find((i) => i.id === 'stability')?.status).toBe('pass');
  });

  it('classifies dark rooms, strong backlighting, direct glare, dim rooms, and good lighting accurately', () => {
    const dark = assessLighting({ meanLuma: 22, subjectLuma: 18, backgroundLuma: 26, darkPct: 0.9, clippedBrightPct: 0 });
    expect(dark.condition).toBe('too_dark');
    expect(dark.allowScoring).toBe(false);
    expect(dark.tips.length).toBeGreaterThanOrEqual(2);
    expect(dark.speechCue).toContain('Not enough light');

    // Backlight: bright window behind boxer (bg 215 vs boxer 58) even though mean looks normal!
    const backlit = assessLighting({ meanLuma: 128, subjectLuma: 58, backgroundLuma: 215, darkPct: 0.25, clippedBrightPct: 0.1 });
    expect(backlit.condition).toBe('backlight');
    expect(backlit.allowScoring).toBe(false);
    expect(backlit.guidance).toContain('Turn around');
    expect(backlit.speechCue).toContain('face the light');

    // Glare / overexposure
    const glare = assessLighting({ meanLuma: 246, subjectLuma: 244, backgroundLuma: 248, darkPct: 0, clippedBrightPct: 0.62 });
    expect(glare.condition).toBe('overexposed');
    expect(glare.allowScoring).toBe(false);
    expect(glare.guidance).toContain('glare');

    // Dim room: usable with warning + honest confidence penalty
    const dim = assessLighting({ meanLuma: 54, subjectLuma: 52, backgroundLuma: 56, darkPct: 0.3, clippedBrightPct: 0 });
    expect(dim.condition).toBe('dim');
    expect(dim.allowScoring).toBe(true);
    expect(dim.confidencePenalty).toBe(15);

    // Good lighting
    const good = assessLighting({ meanLuma: 132, subjectLuma: 126, backgroundLuma: 138, darkPct: 0.04, clippedBrightPct: 0.01 });
    expect(good.condition).toBe('good');
    expect(good.allowScoring).toBe(true);
    expect(good.confidencePenalty).toBe(0);
  });

  it('LightingGuard pauses scoring after sustained bad lighting and auto-resumes once lighting clears', () => {
    const guard = new LightingGuard(2, 2);
    const dark = assessLighting({ meanLuma: 20, subjectLuma: 18, backgroundLuma: 22, darkPct: 0.92, clippedBrightPct: 0 });
    const good = assessLighting({ meanLuma: 130, subjectLuma: 128, backgroundLuma: 132, darkPct: 0.02, clippedBrightPct: 0 });

    // Single brief shadow frame should not flicker-pause immediately
    expect(guard.update(dark).paused).toBe(false);
    // Second consecutive dark reading pauses live scoring
    expect(guard.update(dark).paused).toBe(true);
    // One good frame isn't enough yet; two consecutive good frames auto-resume cleanly
    expect(guard.update(good).paused).toBe(true);
    expect(guard.update(good).paused).toBe(false);
  });
});
