import { LandmarkList, POSE_INDEX as P } from './types';
import { distance, calculateAngle } from './detectors';
import { CALIBRATION, CUE_BELOW, REFERENCE, REFERENCE_SOURCE, Range, WEIGHTS } from './reference';
import { THRESHOLDS } from './thresholds';

/* ---------- helpers ---------- */

export function rangeScore(value: number, r: Range): number {
  if (value >= r.lo && value <= r.hi) return 100;
  const out = value < r.lo ? r.lo - value : value - r.hi;
  return Math.max(0, Math.min(100, 100 * (1 - out / r.falloff)));
}

const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length;

/* ---------- per-frame metrics ---------- */

/**
 * Shoulder-to-wrist distance in shoulder widths, but only when the wrist is at punching
 * height. A hand hanging by the hip is as far from the shoulder as a punch, so it must
 * not count as extension.
 */
function punchExtension(
  shoulder: { x: number; y: number; z?: number },
  wrist: { x: number; y: number; z?: number },
  sw: number,
): number {
  const dy = (wrist.y - shoulder.y) / sw;
  if (dy < REFERENCE.punchHeight.minDy || dy > REFERENCE.punchHeight.maxDy) return 0;
  return distance(shoulder, wrist) / sw;
}

export interface FrameMetrics {
  sw: number; // shoulder width in image units
  handDropL: number;
  handDropR: number;
  chinSpan: number;
  elbowFlareL: number;
  elbowFlareR: number;
  stanceRatio: number | null;
  hipTurn: number; // |z left hip - z right hip| / sw
  extL: number; // shoulder-wrist distance / sw
  extR: number;
}

const VISIBLE = 0.5;
const vis = (lm: { visibility?: number } | undefined) => !!lm && (lm.visibility === undefined || lm.visibility >= VISIBLE);

/** Returns null when the upper body is not reliably visible. */
export function frameMetrics(lm: LandmarkList): FrameMetrics | null {
  const nose = lm[P.NOSE];
  const ls = lm[P.LEFT_SHOULDER];
  const rs = lm[P.RIGHT_SHOULDER];
  const le = lm[P.LEFT_ELBOW];
  const re = lm[P.RIGHT_ELBOW];
  const lw = lm[P.LEFT_WRIST];
  const rw = lm[P.RIGHT_WRIST];
  const lh = lm[P.LEFT_HIP];
  const rh = lm[P.RIGHT_HIP];
  if (![nose, ls, rs, le, re, lw, rw, lh, rh].every(vis)) return null;

  const sw = distance(ls, rs);
  if (sw < 0.04) return null;

  const shoulderMidY = (ls.y + rs.y) / 2;
  const chinY = nose.y + (shoulderMidY - nose.y) * 0.6;

  const la = lm[P.LEFT_ANKLE];
  const ra = lm[P.RIGHT_ANKLE];
  const stanceRatio = vis(la) && vis(ra) ? distance(la, ra) / sw : null;

  return {
    sw,
    handDropL: (lw.y - chinY) / sw,
    handDropR: (rw.y - chinY) / sw,
    chinSpan: (shoulderMidY - nose.y) / sw,
    elbowFlareL: calculateAngle(le, ls, lh),
    elbowFlareR: calculateAngle(re, rs, rh),
    stanceRatio,
    hipTurn: Math.abs((lh.z || 0) - (rh.z || 0)) / sw,
    extL: punchExtension(ls, lw, sw),
    extR: punchExtension(rs, rw, sw),
  };
}

/* ---------- calibration ---------- */

export interface Baseline {
  shoulderWidth: number;
  handDrop: number;
  chinSpan: number;
  hipTurn: number;
  frames: number;
}

export type CalibrationState =
  | { status: 'running'; progress: number; validFrames: number }
  | { status: 'done'; baseline: Baseline }
  | { status: 'failed'; reason: string };

/** Collects the boxer's guard stance for a few seconds and turns it into a personal baseline. */
export class Calibrator {
  private frames: FrameMetrics[] = [];
  private startMs: number | null = null;

  constructor(private readonly durationMs = CALIBRATION.durationMs) {}

  add(lm: LandmarkList | null, nowMs: number): CalibrationState {
    if (this.startMs === null) this.startMs = nowMs;
    const m = lm ? frameMetrics(lm) : null;
    if (m) this.frames.push(m);
    const elapsed = nowMs - this.startMs;
    if (elapsed < this.durationMs) {
      return { status: 'running', progress: Math.min(1, elapsed / this.durationMs), validFrames: this.frames.length };
    }
    return this.finish();
  }

  reset(): void {
    this.frames = [];
    this.startMs = null;
  }

  private finish(): CalibrationState {
    const f = this.frames;
    if (f.length < CALIBRATION.minValidFrames) {
      return { status: 'failed', reason: 'I could not see your upper body. Step back so head to hips is in frame.' };
    }
    const sws = f.map((x) => x.sw);
    const spread = (Math.max(...sws) - Math.min(...sws)) / median(sws);
    if (spread > CALIBRATION.maxShoulderSpread) {
      return { status: 'failed', reason: 'You moved too much. Hold your guard still for 3 seconds.' };
    }
    const handDrop = median(f.map((x) => Math.max(x.handDropL, x.handDropR)));
    if (handDrop > CALIBRATION.maxGuardDrop) {
      return { status: 'failed', reason: 'Hold your hands up by your chin while calibrating.' };
    }
    return {
      status: 'done',
      baseline: {
        shoulderWidth: median(sws),
        handDrop,
        chinSpan: median(f.map((x) => x.chinSpan)),
        hipTurn: median(f.map((x) => x.hipTurn)),
        frames: f.length,
      },
    };
  }
}

/* ---------- live engine ---------- */

export type FixKey =
  | 'hands'
  | 'elbows'
  | 'chin'
  | 'stance'
  | 'jab_reach'
  | 'jab_guard'
  | 'cross_reach'
  | 'cross_hip'
  | 'cross_guard';

export const FIX_TEXT: Record<FixKey, string> = {
  hands: 'Hands up!',
  elbows: 'Elbows in!',
  chin: 'Chin down!',
  stance: 'Widen your stance!',
  jab_reach: 'Extend the jab fully!',
  jab_guard: 'Keep the right hand up on the jab!',
  cross_reach: 'Extend the cross fully!',
  cross_hip: 'Turn your hip on the cross!',
  cross_guard: 'Keep the left hand up on the cross!',
};

export interface PunchResult {
  type: 'jab' | 'cross';
  score: number;
  fix: FixKey | null;
}

export interface FormSnapshot {
  /** Overall 0-100 training-estimate score (smoothed). */
  score: number;
  guard: number;
  stance: number | null;
  /** Average of the last punches, null until the first one. */
  jab: number | null;
  cross: number | null;
  jabs: number;
  crosses: number;
  /** Frame-level sub-scores, used for spoken fixes. */
  parts: { hands: number; elbows: number; chin: number };
  /** Set on the frame a punch finished. */
  punch: PunchResult | null;
}

export interface CameraStats {
  avg_form_score: number;
  avg_guard: number;
  avg_jab: number | null;
  avg_cross: number | null;
  jab_count: number;
  cross_count: number;
  frames_scored: number;
  calibrated: boolean;
  /** Where the reference ranges came from. */
  reference: typeof REFERENCE_SOURCE;
}

interface ArmState {
  extended: boolean;
  peak: number;
  peakMetrics: FrameMetrics | null;
}

const RECENT = 5;

export class FormEngine {
  private ema: { guard: number; stance: number | null; hands: number; elbows: number; chin: number } | null = null;
  private lastMs: number | null = null;
  private arms: Record<'L' | 'R', ArmState> = {
    L: { extended: false, peak: 0, peakMetrics: null },
    R: { extended: false, peak: 0, peakMetrics: null },
  };
  private jabScores: number[] = [];
  private crossScores: number[] = [];
  private scoreSum = 0;
  private guardSum = 0;
  private frames = 0;

  constructor(private readonly baseline: Baseline | null = null) {}

  private handsRange(): Range {
    const b = this.baseline;
    return b ? { ...REFERENCE.handDrop, hi: Math.max(REFERENCE.handDrop.hi, b.handDrop + 0.05) } : REFERENCE.handDrop;
  }
  private chinRange(): Range {
    const b = this.baseline;
    return b ? { ...REFERENCE.chinSpan, hi: Math.max(REFERENCE.chinSpan.hi, b.chinSpan + 0.05) } : REFERENCE.chinSpan;
  }

  /** Feed one frame. Returns null when the upper body is not visible. */
  update(lm: LandmarkList, nowMs: number): FormSnapshot | null {
    const m = frameMetrics(lm);
    if (!m) return null;
    const dt = this.lastMs === null ? Infinity : nowMs - this.lastMs;
    this.lastMs = nowMs;

    const lExt = m.extL > REFERENCE.punchExtend.on || this.arms.L.extended;
    const rExt = m.extR > REFERENCE.punchExtend.on || this.arms.R.extended;

    // Frame-level guard components. The punching arm legitimately leaves the guard.
    const hr = this.handsRange();
    const handScores: number[] = [];
    const elbowScores: number[] = [];
    if (!lExt) {
      handScores.push(rangeScore(m.handDropL, hr));
      elbowScores.push(rangeScore(m.elbowFlareL, REFERENCE.elbowFlareDeg));
    }
    if (!rExt) {
      handScores.push(rangeScore(m.handDropR, hr));
      elbowScores.push(rangeScore(m.elbowFlareR, REFERENCE.elbowFlareDeg));
    }
    const chinNow = rangeScore(m.chinSpan, this.chinRange());
    const raw = {
      hands: handScores.length ? mean(handScores) : this.ema?.hands ?? 100,
      elbows: elbowScores.length ? mean(elbowScores) : this.ema?.elbows ?? 100,
      chin: chinNow,
      stance: m.stanceRatio === null ? null : rangeScore(m.stanceRatio, REFERENCE.stanceRatio),
    };

    const alpha = dt === Infinity ? 1 : 1 - Math.exp(-dt / 400);
    const e = this.ema;
    const sm = (prev: number | undefined, next: number) => (prev === undefined ? next : prev + alpha * (next - prev));
    const hands = sm(e?.hands, raw.hands);
    const elbows = sm(e?.elbows, raw.elbows);
    const chin = sm(e?.chin, raw.chin);
    const stance = raw.stance === null ? (e?.stance ?? null) : sm(e?.stance ?? undefined, raw.stance);
    const guard = 0.5 * hands + 0.25 * elbows + 0.25 * chin;
    this.ema = { guard, stance, hands, elbows, chin };

    // Punches
    let punch: PunchResult | null = null;
    punch = this.trackArm('L', m.extL, m, punch);
    punch = this.trackArm('R', m.extR, m, punch);

    const jab = this.jabScores.length ? mean(this.jabScores.slice(-RECENT)) : null;
    const cross = this.crossScores.length ? mean(this.crossScores.slice(-RECENT)) : null;

    const score = this.overall(guard, stance, jab, cross);
    this.frames++;
    this.scoreSum += score;
    this.guardSum += guard;

    return {
      score: Math.round(score),
      guard: Math.round(guard),
      stance: stance === null ? null : Math.round(stance),
      jab: jab === null ? null : Math.round(jab),
      cross: cross === null ? null : Math.round(cross),
      jabs: this.jabScores.length,
      crosses: this.crossScores.length,
      parts: { hands, elbows, chin },
      punch,
    };
  }

  private overall(guard: number, stance: number | null, jab: number | null, cross: number | null): number {
    const items: [number, number][] = [[guard, WEIGHTS.guard]];
    if (stance !== null) items.push([stance, WEIGHTS.stance]);
    if (jab !== null) items.push([jab, WEIGHTS.jab]);
    if (cross !== null) items.push([cross, WEIGHTS.cross]);
    const w = items.reduce((a, [, x]) => a + x, 0);
    return items.reduce((a, [s, x]) => a + s * x, 0) / w;
  }

  private trackArm(side: 'L' | 'R', ext: number, m: FrameMetrics, prior: PunchResult | null): PunchResult | null {
    const arm = this.arms[side];
    if (!arm.extended) {
      if (ext > REFERENCE.punchExtend.on) {
        arm.extended = true;
        arm.peak = ext;
        arm.peakMetrics = m;
      }
      return prior;
    }
    if (ext > arm.peak) {
      arm.peak = ext;
      arm.peakMetrics = m;
    }
    if (ext < REFERENCE.punchExtend.off) {
      arm.extended = false;
      const result = this.scorePunch(side, arm.peak, arm.peakMetrics ?? m);
      arm.peak = 0;
      arm.peakMetrics = null;
      return result;
    }
    return prior;
  }

  private scorePunch(side: 'L' | 'R', peak: number, at: FrameMetrics): PunchResult {
    const hr = this.handsRange();
    const reach = rangeScore(peak, REFERENCE.punchReach);
    const chin = rangeScore(at.chinSpan, this.chinRange());
    if (side === 'L') {
      // Orthodox: left = lead hand = jab. Rear (right) hand should stay up.
      const rear = rangeScore(at.handDropR, hr);
      const score = 0.4 * reach + 0.3 * rear + 0.3 * chin;
      this.jabScores.push(score);
      return { type: 'jab', score, fix: this.worst([['jab_reach', reach], ['jab_guard', rear], ['chin', chin]]) };
    }
    const hipGain = at.hipTurn - (this.baseline?.hipTurn ?? REFERENCE.defaultHipTurn);
    const hip = rangeScore(hipGain, REFERENCE.hipTurnGain);
    const lead = rangeScore(at.handDropL, hr);
    const score = 0.3 * reach + 0.3 * hip + 0.2 * lead + 0.2 * chin;
    this.crossScores.push(score);
    return {
      type: 'cross',
      score,
      fix: this.worst([['cross_reach', reach], ['cross_hip', hip], ['cross_guard', lead], ['chin', chin]]),
    };
  }

  private worst(items: [FixKey, number][]): FixKey | null {
    const w = items.reduce((a, b) => (b[1] < a[1] ? b : a));
    return w[1] < CUE_BELOW ? w[0] : null;
  }

  /** Round-level numbers for the Round Summary. */
  summary(): CameraStats {
    const avg = (xs: number[]) => (xs.length ? Math.round(mean(xs)) : null);
    return {
      avg_form_score: this.frames ? Math.round(this.scoreSum / this.frames) : 0,
      avg_guard: this.frames ? Math.round(this.guardSum / this.frames) : 0,
      avg_jab: avg(this.jabScores),
      avg_cross: avg(this.crossScores),
      jab_count: this.jabScores.length,
      cross_count: this.crossScores.length,
      frames_scored: this.frames,
      calibrated: this.baseline !== null,
      reference: REFERENCE_SOURCE,
    };
  }
}

/* ---------- spoken fixes ---------- */

/**
 * Picks at most one spoken fix every 4 seconds. A frame-level problem must persist
 * for 600 ms before it is spoken; a punch fix is spoken right after the punch if allowed.
 */
export class FixCoach {
  private lastCueMs = -Infinity;
  private lastKey: FixKey | null = null;
  private badSince: Partial<Record<FixKey, number>> = {};
  private queued: { key: FixKey; atMs: number } | null = null;

  constructor(
    private readonly cooldownMs = THRESHOLDS.VOICE_COOLDOWN_MS,
    private readonly persistMs = 600,
  ) {}

  next(s: FormSnapshot, nowMs: number): { key: FixKey; text: string } | null {
    const frame: [FixKey, number][] = [
      ['hands', s.parts.hands],
      ['elbows', s.parts.elbows],
      ['chin', s.parts.chin],
    ];
    if (s.stance !== null) frame.push(['stance', s.stance]);
    for (const [k, v] of frame) {
      if (v < CUE_BELOW) this.badSince[k] ??= nowMs;
      else delete this.badSince[k];
    }
    if (s.punch?.fix) this.queued = { key: s.punch.fix, atMs: nowMs };

    if (nowMs - this.lastCueMs < this.cooldownMs) return null;

    let pick: FixKey | null = null;
    if (this.queued && nowMs - this.queued.atMs <= 2000) pick = this.queued.key;
    this.queued = null;

    if (!pick) {
      let worst = Infinity;
      for (const [k, v] of frame) {
        const since = this.badSince[k];
        if (since !== undefined && nowMs - since >= this.persistMs && v < worst) {
          worst = v;
          pick = k;
        }
      }
    }
    if (!pick) return null;
    // Do not repeat the same fix back to back unless it has been 2 cooldowns.
    if (pick === this.lastKey && nowMs - this.lastCueMs < this.cooldownMs * 2) return null;
    this.lastCueMs = nowMs;
    this.lastKey = pick;
    return { key: pick, text: FIX_TEXT[pick] };
  }
}
