import { describe, it, expect } from 'vitest';
import { Calibrator, FixCoach, FormEngine, frameMetrics, rangeScore } from '../formScore';
import type { LandmarkList } from '../types';
import { POSE_INDEX as P } from '../types';
import sampleFrames from './fixtures/sample-round.json';

type Pt = [number, number, number?];

/** Clean orthodox guard, front view. Shoulder width = 0.16. */
function pose(over: Partial<Record<keyof typeof P, Pt>> = {}): LandmarkList {
  const lm: LandmarkList = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
  const base: Partial<Record<keyof typeof P, Pt>> = {
    NOSE: [0.5, 0.22],
    LEFT_SHOULDER: [0.42, 0.32],
    RIGHT_SHOULDER: [0.58, 0.32],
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

const JAB: Partial<Record<keyof typeof P, Pt>> = {
  LEFT_ELBOW: [0.30, 0.31, -0.08],
  LEFT_WRIST: [0.18, 0.3, -0.1],
}; // extension ~1.5 sw, straight elbow ~176 deg
const CROSS_NO_HIP: Partial<Record<keyof typeof P, Pt>> = {
  RIGHT_ELBOW: [0.70, 0.31, -0.08],
  RIGHT_WRIST: [0.82, 0.3, -0.1],
};
const CROSS_HIP: Partial<Record<keyof typeof P, Pt>> = {
  ...CROSS_NO_HIP,
  LEFT_HIP: [0.45, 0.56, 0.06],
  RIGHT_HIP: [0.55, 0.56, -0.06],
};

describe('rangeScore', () => {
  it('is 100 inside, falls linearly outside, 0 beyond falloff', () => {
    const r = { lo: 1, hi: 2, falloff: 0.5 };
    expect(rangeScore(1.5, r)).toBe(100);
    expect(rangeScore(2.25, r)).toBeCloseTo(50);
    expect(rangeScore(0.4, r)).toBe(0);
  });
});

describe('frameMetrics', () => {
  it('measures a clean guard', () => {
    const m = frameMetrics(pose())!;
    expect(m.sw).toBeCloseTo(0.16);
    expect(m.handDropL).toBeLessThan(0);
    expect(m.chinSpan).toBeCloseTo(0.625, 2);
    expect(m.extL).toBeLessThan(1);
  });
  it('returns null when shoulders are not visible', () => {
    const lm = pose();
    lm[P.LEFT_SHOULDER] = { ...lm[P.LEFT_SHOULDER], visibility: 0.1 };
    expect(frameMetrics(lm)).toBeNull();
  });
  it('still measures upper-body guard when hips are below the camera frame without inflating score', () => {
    const lm = pose();
    lm[P.LEFT_HIP] = { ...lm[P.LEFT_HIP], visibility: 0.1 };
    lm[P.RIGHT_HIP] = { ...lm[P.RIGHT_HIP], visibility: 0.1 };
    const m = frameMetrics(lm);
    expect(m).not.toBeNull();
    expect(m!.hipsVisible).toBe(false);
    const s = new FormEngine().update(lm, 0);
    expect(s).not.toBeNull();
    expect(s!.score).toBeNull(); // < 5 valid punches
    expect(s!.guard).toBeLessThanOrEqual(75);
  });
});

describe('Calibrator', () => {
  const run = (frame: LandmarkList | null, n = 40) => {
    const c = new Calibrator(3000);
    let s = c.add(frame, 0);
    for (let i = 1; i <= n; i++) s = c.add(frame, (i * 3000) / n);
    return s;
  };
  it('succeeds after 3 s of a held guard and stores a baseline', () => {
    const s = run(pose());
    expect(s.status).toBe('done');
    if (s.status === 'done') expect(s.baseline.shoulderWidth).toBeCloseTo(0.16);
  });
  it('is still running before 3 s', () => {
    const c = new Calibrator(3000);
    expect(c.add(pose(), 0).status).toBe('running');
    expect(c.add(pose(), 2900).status).toBe('running');
  });
  it('fails when nobody is visible', () => {
    expect(run(null).status).toBe('failed');
  });
  it('fails when the guard is dropped', () => {
    const s = run(pose({ LEFT_WRIST: [0.44, 0.6], RIGHT_WRIST: [0.56, 0.6] }));
    expect(s).toMatchObject({ status: 'failed' });
  });
});

describe('FormEngine form score', () => {
  it('scores a clean guard high but holds overall score until 5 punches', () => {
    const e = new FormEngine();
    const s = e.update(pose(), 0)!;
    expect(s.guard).toBeGreaterThanOrEqual(90);
    expect(s.score).toBeNull();
    expect(s.jab).toBeNull();
  });
  it('scores a dropped guard clearly lower', () => {
    const e = new FormEngine();
    const s = e.update(pose({ LEFT_WRIST: [0.44, 0.5], RIGHT_WRIST: [0.56, 0.5] }), 0)!;
    expect(s.parts.hands).toBeLessThan(40);
    expect(s.guard).toBeLessThan(75);
  });
  it('penalises a lifted chin and a narrow stance', () => {
    const e = new FormEngine();
    const s = e.update(pose({ NOSE: [0.5, 0.1], LEFT_ANKLE: [0.46, 0.9], RIGHT_ANKLE: [0.54, 0.9] }), 0)!;
    expect(s.parts.chin).toBeLessThan(60);
    expect(s.stance).toBeLessThan(60);
  });
  it('returns null for an unusable frame', () => {
    expect(new FormEngine().update(Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0, visibility: 0 })), 0)).toBeNull();
  });
  it('does not punish the punching arm for leaving the guard', () => {
    const e = new FormEngine();
    e.update(pose(), 0);
    const s = e.update(pose(JAB), 33)!;
    expect(s.parts.hands).toBeGreaterThanOrEqual(90);
  });
  it('a calibrated baseline stops a naturally low guard from being punished', () => {
    const low = pose({ LEFT_WRIST: [0.46, 0.34], RIGHT_WRIST: [0.54, 0.34] }); // handDrop ~0.375
    const generic = new FormEngine().update(low, 0)!;
    const c = new Calibrator(3000);
    let st = c.add(low, 0);
    for (let i = 1; i <= 40; i++) st = c.add(low, i * 75);
    expect(st.status).toBe('done');
    const personal = new FormEngine(st.status === 'done' ? st.baseline : null).update(low, 0)!;
    expect(personal.parts.hands).toBeGreaterThan(generic.parts.hands);
  });
});

describe('FormEngine punches', () => {
  const play = (e: FormEngine, frames: LandmarkList[], t0 = 0) => {
    let last = null;
    frames.forEach((f, i) => {
      const s = e.update(f, t0 + i * 33);
      if (s?.punch) last = s;
    });
    return last as ReturnType<FormEngine['update']>;
  };

  it('counts a clean jab with the lead hand and the rear hand up', () => {
    const e = new FormEngine();
    const s = play(e, [pose(), pose(JAB), pose(JAB), pose(JAB), pose()]);
    expect(s?.punch?.type).toBe('jab');
    expect(s?.jabs).toBe(1);
    expect(s?.crosses).toBe(0);
    expect(s?.punch?.score).toBeGreaterThan(80);
  });
  it('does not count a hand hanging by the hip as a punch', () => {
    const e = new FormEngine();
    const s = play(e, [pose(), pose({ RIGHT_WRIST: [0.58, 0.62, 0] }), pose({ RIGHT_WRIST: [0.58, 0.62, 0] })]);
    expect(s).toBeNull();
    expect(e.summary().cross_count).toBe(0);
  });
  it('flags a jab thrown with the rear hand dropped', () => {
    const e = new FormEngine();
    const dropped = { ...JAB, RIGHT_WRIST: [0.56, 0.55, -0.1] as Pt };
    const s = play(e, [pose(), pose(dropped), pose(dropped), pose(dropped), pose()]);
    expect(s?.punch?.fix).toBe('jab_guard');
  });
  it('counts a cross with the rear hand and rewards hip rotation', () => {
    const good = play(new FormEngine(), [pose(), pose(CROSS_HIP), pose(CROSS_HIP), pose(CROSS_HIP), pose()]);
    const flat = play(new FormEngine(), [pose(), pose(CROSS_NO_HIP), pose(CROSS_NO_HIP), pose(CROSS_NO_HIP), pose()]);
    expect(good?.punch?.type).toBe('cross');
    expect(good!.punch!.score).toBeGreaterThan(flat!.punch!.score);
    expect(flat?.punch?.fix).toBe('cross_hip');
  });
  it('shows jab and cross bars only after the first of each', () => {
    const e = new FormEngine();
    const s1 = play(e, [pose(), pose(JAB), pose(JAB), pose(JAB), pose()]);
    expect(s1?.jab).not.toBeNull();
    expect(s1?.cross).toBeNull();
  });
  it('summarises the round for the summary screen', () => {
    const e = new FormEngine();
    play(e, [pose(), pose(JAB), pose(JAB), pose(JAB), pose(), pose(CROSS_HIP), pose(CROSS_HIP), pose(CROSS_HIP), pose()]);
    const sum = e.summary();
    expect(sum.jab_count).toBe(1);
    expect(sum.cross_count).toBe(1);
    expect(sum.avg_form_score).toBeNull(); // < 5 valid punches
    expect(sum.scoring_version).toBe('v2');
    expect(sum.reference).toBe('coach-estimate');
    expect(sum.calibrated).toBe(false);
  });
  it('runs on the sample round fixture without crashing and stays within 0-100', () => {
    const e = new FormEngine();
    for (const [i, f] of sampleFrames.entries()) {
      const s = e.update(f.landmarks as LandmarkList, i * 1000);
      if (s && s.score !== null) {
        expect(s.score).toBeGreaterThanOrEqual(0);
        expect(s.score).toBeLessThanOrEqual(100);
      }
    }
  });
});

describe('FixCoach', () => {
  const snap = (hands: number, extra: Partial<ReturnType<typeof base>> = {}) => ({ ...base(hands), ...extra });
  function base(hands: number) {
    return {
      score: 50, guard: 50, stance: null as number | null, jab: null, cross: null, jabs: 0, crosses: 0,
      parts: { hands, elbows: 100, chin: 100 }, punch: null as null | { type: 'jab' | 'cross'; score: number; fix: 'jab_reach' | null },
    };
  }
  it('waits for the problem to persist, then speaks once', () => {
    const c = new FixCoach(4000, 600);
    expect(c.next(snap(20), 0)).toBeNull();
    expect(c.next(snap(20), 300)).toBeNull();
    expect(c.next(snap(20), 700)?.text).toBe('Bring your gloves back to your cheeks.');
  });
  it('never speaks more than once every 4 seconds', () => {
    const c = new FixCoach(4000, 600);
    const spoken: number[] = [];
    for (let t = 0; t <= 20000; t += 100) {
      const cue = c.next(snap(10, { parts: { hands: 10, elbows: 10, chin: 10 } }), t);
      if (cue) spoken.push(t);
    }
    expect(spoken.length).toBeGreaterThan(1);
    for (let i = 1; i < spoken.length; i++) expect(spoken[i] - spoken[i - 1]).toBeGreaterThanOrEqual(4000);
  });
  it('speaks a punch fix right after the punch', () => {
    const c = new FixCoach(4000, 600);
    const s = snap(100, { punch: { type: 'jab', score: 40, fix: 'jab_reach' } });
    expect(c.next(s, 1000)?.text).toBe('Send your lead glove all the way out.');
  });
  it('stays silent when form is good', () => {
    const c = new FixCoach(4000, 600);
    for (let t = 0; t < 10000; t += 100) expect(c.next(snap(100), t)).toBeNull();
  });
});
