import { describe, it, expect } from 'vitest';
import {
  LandmarkSmoother,
  filterLowVisibility,
  PersonPresenceTracker,
  checkFraming,
  FpsMonitor,
  LandmarkRecorder,
  classifyCameraError,
  RESOLUTION_TIERS,
} from '../tracking';
import { LandmarkList, POSE_INDEX as P } from '../types';

function makePose(over: Partial<Record<keyof typeof P, [number, number, number?, number?]>> = {}): LandmarkList {
  const lm: LandmarkList = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 1 }));
  const base: Partial<Record<keyof typeof P, [number, number, number?, number?]>> = {
    NOSE: [0.5, 0.22, 0, 0.99],
    LEFT_SHOULDER: [0.4, 0.32, 0, 0.99],
    RIGHT_SHOULDER: [0.6, 0.32, 0, 0.99],
    LEFT_ELBOW: [0.42, 0.44, -0.04, 0.98],
    RIGHT_ELBOW: [0.58, 0.44, -0.04, 0.98],
    LEFT_WRIST: [0.46, 0.25, -0.08, 0.95],
    RIGHT_WRIST: [0.54, 0.25, -0.08, 0.95],
    LEFT_HIP: [0.44, 0.58, 0, 0.95],
    RIGHT_HIP: [0.56, 0.58, 0, 0.95],
    LEFT_ANKLE: [0.36, 0.9, 0, 0.9],
    RIGHT_ANKLE: [0.64, 0.9, 0, 0.9],
  };
  for (const [k, v] of Object.entries({ ...base, ...over }) as [keyof typeof P, [number, number, number?, number?]][]) {
    lm[P[k]] = { x: v[0], y: v[1], z: v[2] ?? 0, visibility: v[3] ?? 1 };
  }
  return lm;
}

describe('C1: Landmark smoothing & visibility filter', () => {
  it('reduces jitter across consecutive frames with a moving average', () => {
    const smoother = new LandmarkSmoother(4);
    const f1 = makePose({ NOSE: [0.5, 0.2] });
    const f2 = makePose({ NOSE: [0.54, 0.24] });
    const f3 = makePose({ NOSE: [0.46, 0.16] });
    const f4 = makePose({ NOSE: [0.5, 0.2] });

    smoother.smooth(f1);
    smoother.smooth(f2);
    smoother.smooth(f3);
    const out = smoother.smooth(f4);

    expect(out).toHaveLength(33);
    expect(out[P.NOSE].x).toBeCloseTo(0.5, 3);
    expect(out[P.NOSE].y).toBeCloseTo(0.2, 3);
  });

  it('filters low-visibility landmarks to visibility 0 and does not blend them into valid points', () => {
    const raw = makePose({ LEFT_WRIST: [0.99, 0.99, 0, 0.2] });
    const filtered = filterLowVisibility(raw);
    expect(filtered[P.LEFT_WRIST].visibility).toBe(0);
    expect(filtered[P.RIGHT_WRIST].visibility).toBeGreaterThanOrEqual(0.5);

    const smoother = new LandmarkSmoother(4);
    smoother.smooth(makePose({ LEFT_WRIST: [0.46, 0.25, 0, 0.95] }));
    const hidden = smoother.smooth(makePose({ LEFT_WRIST: [0.99, 0.99, 0, 0.1] }));
    expect(hidden[P.LEFT_WRIST].visibility).toBe(0);
    const recovered = smoother.smooth(makePose({ LEFT_WRIST: [0.48, 0.25, 0, 0.95] }));
    expect(recovered[P.LEFT_WRIST].x).toBeCloseTo(0.47, 2);
  });
});

describe('C1: Person-lost pause tracker', () => {
  it('pauses scoring after person is missing for more than 1 second and resumes on return', () => {
    const tracker = new PersonPresenceTracker(1000);
    expect(tracker.update(true, 0)).toMatchObject({ present: true, paused: false });
    expect(tracker.update(false, 500)).toMatchObject({ present: false, paused: false });
    expect(tracker.update(false, 1000)).toMatchObject({ present: false, paused: false });
    expect(tracker.update(false, 1050)).toMatchObject({ present: false, paused: true });
    expect(tracker.update(true, 1200)).toMatchObject({ present: true, paused: false });
  });
});

describe('C1: Framing check', () => {
  it('turns green when required joints are visible and shoulder width is in range', () => {
    const res = checkFraming(makePose(), 640, 480);
    expect(res.status).toBe('ok');
    expect(res.green).toBe(true);
    expect(res.speech).toBeNull();
  });

  it('asks the boxer to step back when too close', () => {
    const close = makePose({ LEFT_SHOULDER: [0.2, 0.32], RIGHT_SHOULDER: [0.8, 0.32] });
    const res = checkFraming(close, 640, 480);
    expect(res.status).toBe('too_close');
    expect(res.green).toBe(false);
    expect(res.speech).toBe('Step back');
  });

  it('asks the boxer to come closer when too far', () => {
    const far = makePose({ LEFT_SHOULDER: [0.46, 0.32], RIGHT_SHOULDER: [0.54, 0.32] });
    const res = checkFraming(far, 640, 480);
    expect(res.status).toBe('too_far');
    expect(res.green).toBe(false);
    expect(res.speech).toBe('Come closer');
  });

  it('fails framing when a required joint has low visibility', () => {
    const missingWrist = makePose({ RIGHT_WRIST: [0.54, 0.25, 0, 0.2] });
    const res = checkFraming(missingWrist, 640, 480);
    expect(res.status).toBe('missing_joints');
    expect(res.green).toBe(false);
  });
});

describe('C1: FPS monitor & auto resolution drop', () => {
  it('does not downgrade when FPS stays at 30', () => {
    const mon = new FpsMonitor(0, 15, 2000);
    let dropped = false;
    for (let t = 0; t <= 4000; t += 33) {
      if (mon.tick(t).shouldDowngrade) dropped = true;
    }
    expect(dropped).toBe(false);
    expect(mon.currentTier).toEqual(RESOLUTION_TIERS[0]);
  });

  it('downgrades resolution automatically when FPS stays below 15', () => {
    const mon = new FpsMonitor(0, 15, 1500);
    let nextTier = null;
    for (let t = 0; t <= 3000; t += 100) {
      const sample = mon.tick(t);
      if (sample.shouldDowngrade) {
        nextTier = sample.nextTier;
        break;
      }
    }
    expect(nextTier).toEqual(RESOLUTION_TIERS[1]);
    expect(mon.currentTier).toEqual(RESOLUTION_TIERS[1]);
  });

  it('stops downgrading at the lowest resolution tier', () => {
    const mon = new FpsMonitor(RESOLUTION_TIERS.length - 1, 15, 500);
    for (let t = 0; t <= 3000; t += 120) {
      expect(mon.tick(t).shouldDowngrade).toBe(false);
    }
  });
});

describe('C1: LandmarkRecorder & camera error messages', () => {
  it('records landmarks only and serializes valid JSON', () => {
    const rec = new LandmarkRecorder();
    rec.start(1000);
    rec.record(makePose(), 1050);
    rec.record(makePose(), 1100);
    const frames = rec.stop();
    expect(frames).toHaveLength(2);
    expect(frames[0].ts).toBeCloseTo(0.05, 3);
    const parsed = JSON.parse(rec.toJSON());
    expect(parsed).toHaveLength(2);
    expect(parsed[0].landmarks).toHaveLength(33);
  });

  it('classifies permission denied and missing camera errors clearly', () => {
    const denied = new Error('denied');
    denied.name = 'NotAllowedError';
    expect(classifyCameraError(denied)).toContain('permission');

    const missing = new Error('none');
    missing.name = 'NotFoundError';
    expect(classifyCameraError(missing)).toContain('No usable camera');
  });
});
