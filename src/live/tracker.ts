import { angle, distance, distanceFromLine, midpoint, rearSide, type Joint, type Point, type Pose, type Side, type Stance } from './pose.ts';
import { LIVE, type LiveThresholds } from './thresholds.ts';

export const MISTAKES = ['guard', 'flare', 'stance', 'rotation', 'chin'] as const;
export type MistakeId = (typeof MISTAKES)[number];

export interface RoundStats {
  seconds: number;
  punches: number;
  /** Foot travel over the round, in body units. */
  travel: number;
  mistakes: Record<MistakeId, number>;
}

export interface Tracker {
  /** Feed one camera frame's pose with its time in seconds. Returns the mistakes that just happened. */
  update(pose: Pose, time: number): MistakeId[];
  stats(): RoundStats;
  reset(): void;
}

const SIDES: Side[] = ['left', 'right'];

function joint(pose: Pose, side: Side, part: 'Shoulder' | 'Elbow' | 'Wrist' | 'Hip' | 'Ankle'): Point {
  return pose[`${side}${part}` as Joint];
}

/** Tracks how long a condition has held and fires once each time it passes the limit. */
function holdTimer() {
  let since: number | null = null;
  let fired = false;
  return {
    /** Returns true on the frame the condition has held for `seconds`. */
    step(active: boolean, time: number, seconds: number): boolean {
      if (!active) {
        since = null;
        fired = false;
        return false;
      }
      if (since === null) since = time;
      if (!fired && time - since >= seconds) {
        fired = true;
        return true;
      }
      return false;
    },
    reset() {
      since = null;
      fired = false;
    },
  };
}

export function createTracker(stance: Stance, limits: LiveThresholds = LIVE): Tracker {
  const rear = rearSide(stance);
  const empty = (): Record<MistakeId, number> => ({ guard: 0, flare: 0, stance: 0, rotation: 0, chin: 0 });

  let mistakes = empty();
  let punches = 0;
  let travel = 0;
  let firstTime: number | null = null;
  let lastTime = 0;
  let lastFeet: Point | null = null;
  let hipHistory: { time: number; width: number }[] = [];
  const extended: Record<Side, boolean> = { left: false, right: false };
  const guardTimers = { left: holdTimer(), right: holdTimer() };
  const flareTimers = { left: holdTimer(), right: holdTimer() };
  const stanceTimer = holdTimer();
  const chinTimer = holdTimer();

  const reset = () => {
    mistakes = empty();
    punches = 0;
    travel = 0;
    firstTime = null;
    lastTime = 0;
    lastFeet = null;
    hipHistory = [];
    extended.left = false;
    extended.right = false;
    for (const timer of [guardTimers.left, guardTimers.right, flareTimers.left, flareTimers.right, stanceTimer, chinTimer]) timer.reset();
  };

  const update = (pose: Pose, time: number): MistakeId[] => {
    const seen = (...points: Point[]) => points.every((p) => p.score >= limits.minJointScore);
    const found: MistakeId[] = [];
    const add = (id: MistakeId) => {
      mistakes[id] += 1;
      found.push(id);
    };

    if (firstTime === null) firstTime = time;
    lastTime = time;

    const shoulders = midpoint(pose.leftShoulder, pose.rightShoulder);
    const hips = midpoint(pose.leftHip, pose.rightHip);
    // Without a visible torso nothing can be measured, so skip the frame.
    if (!seen(shoulders, hips)) return found;
    const unit = distance(shoulders, hips);
    if (unit < 0.02) return found;

    // How wide the hips look from the camera. It changes as the hips turn.
    hipHistory.push({ time, width: Math.abs(pose.leftHip.x - pose.rightHip.x) / unit });
    hipHistory = hipHistory.filter((h) => time - h.time <= limits.rotationWindowSeconds);

    for (const side of SIDES) {
      const shoulder = joint(pose, side, 'Shoulder');
      const elbow = joint(pose, side, 'Elbow');
      const wrist = joint(pose, side, 'Wrist');
      const hip = joint(pose, side, 'Hip');
      if (!seen(shoulder, elbow, wrist)) {
        guardTimers[side].reset();
        flareTimers[side].reset();
        continue;
      }

      const reach = distance(wrist, shoulder) / unit;
      const wasExtended = extended[side];
      const hanging = (wrist.y - shoulder.y) / unit >= limits.punchMaxBelow;
      if (!wasExtended && !hanging && reach >= limits.punchReach && angle(shoulder, elbow, wrist) >= limits.punchElbowAngle) {
        extended[side] = true;
        punches += 1;
        // A cross should turn the hips. If they barely moved in the lead-up, flag it.
        if (side === rear && hipHistory.length >= 3) {
          const widths = hipHistory.map((h) => h.width);
          if (Math.max(...widths) - Math.min(...widths) < limits.rotationMin) add('rotation');
        }
      } else if (wasExtended && reach <= limits.punchReturnReach) {
        extended[side] = false;
      }

      // Guard and elbow checks only apply to a hand that is not mid-punch.
      const resting = !extended[side];
      const low = resting && (wrist.y - shoulder.y) / unit > limits.guardDropBelow;
      if (guardTimers[side].step(low, time, limits.guardDropSeconds)) add('guard');

      const flared = resting && seen(hip) && distanceFromLine(elbow, shoulder, hip) / unit > limits.flareDistance;
      if (flareTimers[side].step(flared, time, limits.flareSeconds)) add('flare');
    }

    if (seen(pose.leftAnkle, pose.rightAnkle)) {
      const width = distance(pose.leftAnkle, pose.rightAnkle) / unit;
      if (stanceTimer.step(width < limits.stanceMin || width > limits.stanceMax, time, limits.stanceSeconds)) add('stance');

      const feet = midpoint(pose.leftAnkle, pose.rightAnkle);
      if (lastFeet) travel += distance(feet, lastFeet) / unit;
      lastFeet = feet;
    } else {
      stanceTimer.reset();
      lastFeet = null;
    }

    const chinUp = seen(pose.nose) && (shoulders.y - pose.nose.y) / unit > limits.chinUpAbove;
    if (chinTimer.step(chinUp, time, limits.chinUpSeconds)) add('chin');

    return found;
  };

  return {
    update,
    reset,
    stats: () => ({ seconds: firstTime === null ? 0 : lastTime - firstTime, punches, travel, mistakes: { ...mistakes } }),
  };
}
