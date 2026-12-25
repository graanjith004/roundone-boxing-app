import { describe, it, expect } from 'vitest';
import {
  computeHonestScore,
  formatBreakdownValue,
  SCORE_NOT_MEASURED,
  SCORE_PLACEHOLDER_DASH,
  SCORE_PROMPT_NEED_PUNCHES,
} from '../scorer';
import { FormEngine } from '../formScore';
import { formatPersonalScoreLine, isPlaceholderUserName } from '../../lib/userProfile';
import { computeCurrentScoringAverage, isLegacyScoreRecord, WorkoutRecord } from '../../lib/activity';
import { LandmarkList, POSE_INDEX as P } from '../types';

type Pt = [number, number, number?];

function makePose(over: Partial<Record<keyof typeof P, Pt>> = {}, hideLowerBody = false): LandmarkList {
  const lm: LandmarkList = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0.1 }));
  const base: Partial<Record<keyof typeof P, Pt>> = {
    NOSE: [0.5, 0.22, -0.05],
    LEFT_SHOULDER: [0.42, 0.32, -0.02],
    RIGHT_SHOULDER: [0.58, 0.32, 0.02],
    LEFT_ELBOW: [0.44, 0.42, -0.05],
    RIGHT_ELBOW: [0.56, 0.42, -0.05],
    LEFT_WRIST: [0.46, 0.24, -0.08],
    RIGHT_WRIST: [0.54, 0.24, -0.08],
    LEFT_HIP: [0.44, 0.55, -0.01],
    RIGHT_HIP: [0.56, 0.55, 0.01],
    LEFT_KNEE: [0.43, 0.74, 0],
    RIGHT_KNEE: [0.57, 0.74, 0],
    LEFT_ANKLE: [0.38, 0.9, 0],
    RIGHT_ANKLE: [0.62, 0.9, 0],
  };
  for (const [k, v] of Object.entries({ ...base, ...over }) as [keyof typeof P, Pt][]) {
    const isLower = k.includes('HIP') || k.includes('KNEE') || k.includes('ANKLE');
    lm[P[k]] = {
      x: v[0],
      y: v[1],
      z: v[2] ?? 0,
      visibility: hideLowerBody && isLower ? 0.05 : 0.95,
    };
  }
  return lm;
}

describe('d20 Part 3: Honest Scorer & History Separation', () => {
  it('returns null score, dash, and prompt before 5 valid punches', () => {
    for (let punches = 0; punches < 5; punches++) {
      const res = computeHonestScore({
        validPunches: punches,
        guard: 95,
        stance: 95,
        jab: 90,
        cross: 90,
      });
      expect(res.score).toBeNull();
      expect(res.displayScore).toBe(SCORE_PLACEHOLDER_DASH);
      expect(res.prompt).toBe(SCORE_PROMPT_NEED_PUNCHES);
    }
  });

  it('never lets missing joints raise the score', () => {
    const withAll = computeHonestScore({
      validPunches: 10,
      guard: 90,
      stance: 40, // poor stance visible
      jab: 85,
      cross: 85,
    });
    const missingStance = computeHonestScore({
      validPunches: 10,
      guard: 90,
      stance: null, // legs hidden
      jab: 85,
      cross: 85,
    });
    expect(withAll.score).not.toBeNull();
    expect(missingStance.score).not.toBeNull();
    // Hiding legs/stance must NEVER produce a higher score than showing a poor stance
    expect(missingStance.score!).toBeLessThanOrEqual(withAll.score!);
    expect(formatBreakdownValue(missingStance.breakdown.stance)).toBe(SCORE_NOT_MEASURED);

    // Also verify FormEngine guard score never rises when hips are missing
    const fullSnap = new FormEngine().update(makePose(), 0)!;
    const noHipsSnap = new FormEngine().update(makePose({}, true), 0)!;
    expect(noHipsSnap.guard).toBeLessThanOrEqual(fullSnap.guard);
    expect(noHipsSnap.stance).toBeNull();
  });

  it('strips placeholder names like precise woodpecker and keeps real first names', () => {
    expect(isPlaceholderUserName('precise woodpecker')).toBe(true);
    expect(isPlaceholderUserName('Guest')).toBe(true);
    expect(isPlaceholderUserName('Priya Sharma')).toBe(false);

    expect(formatPersonalScoreLine('precise woodpecker', 78)).toBe('78%');
    expect(formatPersonalScoreLine('Priya Sharma', 78)).toBe('Priya, 78%');
    expect(formatPersonalScoreLine('Priya', null)).toBe(SCORE_PROMPT_NEED_PUNCHES);
  });

  it('labels legacy scores as older scoring and excludes them from new averages', () => {
    const workouts: WorkoutRecord[] = [
      {
        id: 'old-1',
        date: '2026-12-20',
        startedAt: '2026-12-20T10:00:00.000Z',
        finishedAt: '2026-12-20T10:03:00.000Z',
        segmentsDone: 1,
        minutes: 3,
        avgFormScore: 98, // old inflated score, no scoringVersion
      },
      {
        id: 'new-1',
        date: '2026-12-25',
        startedAt: '2026-12-25T10:00:00.000Z',
        finishedAt: '2026-12-25T10:03:00.000Z',
        segmentsDone: 1,
        minutes: 3,
        avgFormScore: 72,
        scoringVersion: 'v2',
      },
      {
        id: 'new-2',
        date: '2026-12-25',
        startedAt: '2026-12-25T10:10:00.000Z',
        finishedAt: '2026-12-25T10:13:00.000Z',
        segmentsDone: 1,
        minutes: 3,
        avgFormScore: 76,
        scoringVersion: 'v2',
      },
    ];

    expect(isLegacyScoreRecord(workouts[0])).toBe(true);
    expect(isLegacyScoreRecord(workouts[1])).toBe(false);
    // Average must be (72 + 76) / 2 = 74, NOT polluted by legacy 98
    expect(computeCurrentScoringAverage(workouts)).toBe(74);
  });
});
