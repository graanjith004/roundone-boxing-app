// Run with: npm run test:live
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createCoach, scoreRound } from './coach.ts';
import type { Joint, Pose } from './pose.ts';
import { createTracker, type MistakeId } from './tracker.ts';

type Move = Partial<Record<Joint, { x?: number; y?: number; score?: number }>>;

/** A boxer facing the camera in a tidy guard. Torso length is 0.3 of the picture. */
function guardPose(move: Move = {}): Pose {
  const base: Record<Joint, [number, number]> = {
    nose: [0.5, 0.2],
    leftShoulder: [0.55, 0.3], rightShoulder: [0.45, 0.3],
    leftElbow: [0.57, 0.4], rightElbow: [0.43, 0.4],
    leftWrist: [0.54, 0.24], rightWrist: [0.46, 0.24],
    leftHip: [0.53, 0.6], rightHip: [0.47, 0.6],
    leftKnee: [0.56, 0.78], rightKnee: [0.44, 0.78],
    leftAnkle: [0.58, 0.95], rightAnkle: [0.42, 0.95],
  };
  const pose = {} as Pose;
  for (const key of Object.keys(base) as Joint[]) {
    pose[key] = { x: move[key]?.x ?? base[key][0], y: move[key]?.y ?? base[key][1], score: move[key]?.score ?? 0.9 };
  }
  return pose;
}

const RIGHT_CROSS: Move = { rightWrist: { x: 0.2, y: 0.3 }, rightElbow: { x: 0.325, y: 0.3 } };

/** Plays the same pose for a while at 20 frames a second and collects the mistakes. */
function hold(tracker: ReturnType<typeof createTracker>, pose: Pose, from: number, seconds: number): MistakeId[] {
  const found: MistakeId[] = [];
  for (let t = from; t <= from + seconds + 1e-9; t += 0.05) found.push(...tracker.update(pose, t));
  return found;
}

test('a tidy guard produces no mistakes', () => {
  const tracker = createTracker('orthodox');
  assert.deepEqual(hold(tracker, guardPose(), 0, 3), []);
  assert.equal(tracker.stats().punches, 0);
});

test('a dropped hand is flagged once, after 0.4 seconds', () => {
  const tracker = createTracker('orthodox');
  const dropped = guardPose({ leftWrist: { y: 0.5 } });
  assert.deepEqual(hold(tracker, dropped, 0, 0.3), []);
  assert.deepEqual(hold(tracker, dropped, 0.35, 2), ['guard']);
  // Bringing it back up and dropping it again counts a second time.
  hold(tracker, guardPose(), 2.4, 0.2);
  assert.deepEqual(hold(tracker, dropped, 2.65, 1), ['guard']);
});

test('a punch is counted and the punching hand is not called a dropped guard', () => {
  const tracker = createTracker('southpaw'); // right is the lead hand, so no rotation check
  hold(tracker, guardPose(), 0, 0.5);
  assert.deepEqual(hold(tracker, guardPose(RIGHT_CROSS), 0.55, 1), []);
  assert.equal(tracker.stats().punches, 1);
});

test('a cross with still hips is flagged, a cross with turning hips is not', () => {
  const still = createTracker('orthodox');
  hold(still, guardPose(), 0, 0.5);
  assert.deepEqual(still.update(guardPose(RIGHT_CROSS), 0.55), ['rotation']);

  const turning = createTracker('orthodox');
  hold(turning, guardPose(), 0, 0.3);
  // The hips look narrower as they turn side-on.
  turning.update(guardPose({ leftHip: { x: 0.52 }, rightHip: { x: 0.48 } }), 0.35);
  turning.update(guardPose({ leftHip: { x: 0.51 }, rightHip: { x: 0.49 } }), 0.4);
  assert.deepEqual(turning.update(guardPose({ ...RIGHT_CROSS, leftHip: { x: 0.51 }, rightHip: { x: 0.49 } }), 0.45), []);
});

test('feet too close together are flagged after a second', () => {
  const tracker = createTracker('orthodox');
  const narrow = guardPose({ leftAnkle: { x: 0.52 }, rightAnkle: { x: 0.48 } });
  assert.deepEqual(hold(tracker, narrow, 0, 0.8), []);
  assert.deepEqual(hold(tracker, narrow, 0.85, 1), ['stance']);
});

test('a lifted chin and a flared elbow are flagged', () => {
  const chin = createTracker('orthodox');
  assert.deepEqual(hold(chin, guardPose({ nose: { y: 0.1 } }), 0, 1), ['chin']);

  const flare = createTracker('orthodox');
  assert.deepEqual(hold(flare, guardPose({ leftElbow: { x: 0.75, y: 0.32 } }), 0, 1), ['flare']);
});

test('joints the model is unsure about are ignored', () => {
  const tracker = createTracker('orthodox');
  assert.deepEqual(hold(tracker, guardPose({ leftWrist: { y: 0.5, score: 0.1 } }), 0, 2), []);
});

test('the coach speaks only when a mistake repeats and at most once every 4 seconds', () => {
  const coach = createCoach();
  assert.equal(coach.hear(['guard'], 0), null);
  assert.equal(coach.hear(['guard'], 1), 'guard');
  assert.equal(coach.hear(['stance', 'stance'], 2), null);
  assert.equal(coach.hear([], 4.9), null);
  assert.equal(coach.hear([], 5), 'stance');
});

test('a round is scored out of 100 from the counts', () => {
  const clean = scoreRound({ seconds: 60, punches: 60, travel: 6, mistakes: { guard: 0, flare: 0, stance: 0, rotation: 0, chin: 0 } });
  assert.equal(clean.total, 100);

  const sloppy = scoreRound({ seconds: 60, punches: 30, travel: 3, mistakes: { guard: 3, flare: 1, stance: 0, rotation: 1, chin: 0 } });
  assert.deepEqual(sloppy, { guard: 11, stance: 20, technique: 14, footwork: 10, workRate: 10, total: 65 });
});

test('a hand hanging straight down is a dropped guard, not a punch', () => {
  const tracker = createTracker('orthodox');
  const hanging: Move = { leftWrist: { x: 0.56, y: 0.58 }, leftElbow: { x: 0.555, y: 0.44 } };
  const found = hold(tracker, guardPose(hanging), 0, 1);
  assert.ok(found.includes('guard'));
  assert.equal(tracker.stats().punches, 0);
});
