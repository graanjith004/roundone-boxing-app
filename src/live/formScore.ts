import { LandmarkList, POSE_INDEX as P } from './types';
import { calculateAngle } from './detectors';
import { PunchMachine, dist2d } from './punchMachine';
import { computeHonestScore } from './scorer';
import {
  CALIBRATION,
  CUE_BELOW,
  PunchType,
  REFERENCE,
  REFERENCE_SOURCE,
  Range,
  SCORER_CONFIG,
  Stance,
} from './reference';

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
 * Shoulder-to-wrist 2D distance in shoulder widths, only when the wrist is at punching
 * height. Uses 2D XY only so camera depth (`z`) jitter can never inflate reach or count a punch.
 */
function punchExtension(
  shoulder: { x: number; y: number; z?: number },
  wrist: { x: number; y: number; z?: number },
  sw: number,
): number {
  const dy = (wrist.y - shoulder.y) / sw;
  if (dy < REFERENCE.punchHeight.minDy || dy > REFERENCE.punchHeight.maxDy) return 0;
  return dist2d(shoulder, wrist) / sw;
}

/**
 * Forward Z thrust toward the camera (positive = wrist moving in front of shoulder toward lens).
 * Combined with 2D forearm foreshortening / wrist proximity to shoulder line, this detects
 * straight punches thrown directly toward the phone camera.
 */
function forwardZThrust(
  shoulder: { x: number; y: number; z?: number },
  wrist: { x: number; y: number; z?: number },
  sw: number,
): number {
  const dy = (wrist.y - shoulder.y) / sw;
  if (dy < REFERENCE.punchHeight.minDy || dy > REFERENCE.punchHeight.maxDy) return 0;
  return -((wrist.z || 0) - (shoulder.z || 0)) / sw;
}

export interface FrameMetrics {
  sw: number; // shoulder width in image units
  shoulderMidX: number;
  shoulderMidY: number;
  handDropL: number;
  handDropR: number;
  chinSpan: number;
  elbowFlareL: number | null;
  elbowFlareR: number | null;
  hipsVisible: boolean;
  /** Inner elbow angle (shoulder-elbow-wrist) in degrees. */
  elbowAngleL: number;
  elbowAngleR: number;
  stanceRatio: number | null;
  hipTurn: number; // max(|zLhip-zRhip|, |zLsh-zRsh|) / sw
  extL: number; // 3D shoulder-wrist distance / sw
  extR: number;
  zThrustL: number; // toward-camera Z thrust / sw
  zThrustR: number;
  wristLX: number;
  wristLY: number;
  wristRX: number;
  wristRY: number;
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
  if (![nose, ls, rs, le, re, lw, rw].every(vis)) return null;

  const sw = dist2d(ls, rs);
  if (sw < 0.04) return null;

  const shoulderMidX = (ls.x + rs.x) / 2;
  const shoulderMidY = (ls.y + rs.y) / 2;
  const chinY = nose.y + (shoulderMidY - nose.y) * 0.6;

  const la = lm[P.LEFT_ANKLE];
  const ra = lm[P.RIGHT_ANKLE];
  const stanceRatio = vis(la) && vis(ra) ? dist2d(la, ra) / sw : null;

  // Never invent hip joints when hips are out of frame (d20).
  const hipsVisible = vis(lh) && vis(rh);

  const hipZ = hipsVisible ? Math.abs((lh.z || 0) - (rh.z || 0)) / sw : 0;
  const shoulderZ = Math.abs((ls.z || 0) - (rs.z || 0)) / sw;

  return {
    sw,
    shoulderMidX,
    shoulderMidY,
    handDropL: (lw.y - chinY) / sw,
    handDropR: (rw.y - chinY) / sw,
    chinSpan: (shoulderMidY - nose.y) / sw,
    elbowFlareL: hipsVisible ? calculateAngle(le, ls, lh) : null,
    elbowFlareR: hipsVisible ? calculateAngle(re, rs, rh) : null,
    hipsVisible,
    elbowAngleL: calculateAngle(ls, le, lw),
    elbowAngleR: calculateAngle(rs, re, rw),
    stanceRatio,
    hipTurn: Math.max(hipZ, shoulderZ),
    extL: punchExtension(ls, lw, sw),
    extR: punchExtension(rs, rw, sw),
    zThrustL: forwardZThrust(ls, lw, sw),
    zThrustR: forwardZThrust(rs, rw, sw),
    wristLX: lw.x,
    wristLY: lw.y,
    wristRX: rw.x,
    wristRY: rw.y,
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
  | 'jab_elbow'
  | 'cross_reach'
  | 'cross_hip'
  | 'cross_guard'
  | 'guard_return';

export const FIX_TEXT: Record<FixKey, string> = {
  hands: 'Bring your gloves back to your cheeks.',
  elbows: 'Keep your elbows close to your ribs.',
  chin: 'Tuck your chin a little.',
  stance: 'Set your feet a little wider than your shoulders.',
  jab_reach: 'Send your lead glove all the way out.',
  jab_guard: 'Keep your back glove near your cheek on the jab.',
  jab_elbow: 'Keep your lead elbow close on the jab.',
  cross_reach: 'Send your glove all the way to the target.',
  cross_hip: 'Turn your back hip with the cross.',
  cross_guard: 'Keep your lead glove near your cheek on the cross.',
  guard_return: 'Nice reach. Now bring it straight back.',
};

export interface PunchResult {
  type: PunchType;
  side: 'L' | 'R';
  score: number;
  fix: FixKey | null;
}

export interface FormSnapshot {
  /** Overall 0-100 honest score, or null until 5 valid punches are counted. */
  score: number | null;
  /** Helper prompt shown before 5 valid punches. */
  scorePrompt: string | null;
  guard: number;
  stance: number | null;
  /** Average of the last punches, null until the first one. */
  jab: number | null;
  cross: number | null;
  jabs: number;
  crosses: number;
  hooks: number;
  uppercuts: number;
  /** Frame-level sub-scores, used for spoken fixes. */
  parts: { hands: number; elbows: number | null; chin: number };
  /** Set on the frame a punch finished. */
  punch: PunchResult | null;
  /** Arms currently mid-punch (used by detectors to skip guard drop on punching arm). */
  activeArms: { L: boolean; R: boolean };
  /** Non-null when a punch came straight toward the camera and could not be seen clearly in 2D. */
  unclearViewMessage?: string | null;
}

export interface CameraStats {
  avg_form_score: number | null;
  avg_guard: number;
  avg_stance?: number | null;
  avg_jab: number | null;
  avg_cross: number | null;
  jab_count: number;
  cross_count: number;
  hook_count: number;
  uppercut_count: number;
  frames_scored: number;
  calibrated: boolean;
  stance: Stance;
  /** Honest scoring version ('v2' for d20+). */
  scoring_version?: 'v2';
  /** True if the round was run in Seated mode (arms & guard only). */
  seated_mode?: boolean;
  /** Where the reference ranges came from. */
  reference: typeof REFERENCE_SOURCE;
  /** Selected camera angle during the session (Phase 9). */
  camera_angle?: 'front' | '45-degree' | 'side';
  /** Mean analysis confidence across evaluated Jab attempts (Phase 12). */
  avg_confidence?: number | null;
  /** Confidence tier label for the session. */
  confidence_level?: 'High' | 'Medium' | 'Low';
}

interface ReturnTracker {
  returnDueMs: number | null;
}

const RECENT = 5;

export class FormEngine {
  private ema: { guard: number; stance: number | null; hands: number; elbows: number | null; chin: number } | null = null;
  private lastMs: number | null = null;
  private punchMachine: PunchMachine;
  private returns: Record<'L' | 'R', ReturnTracker> = {
    L: { returnDueMs: null },
    R: { returnDueMs: null },
  };
  private jabScores: number[] = [];
  private crossScores: number[] = [];
  private hookCount = 0;
  private uppercutCount = 0;
  private scoreSum = 0;
  private scoredFrames = 0;
  private guardSum = 0;
  private stanceSum = 0;
  private stanceFrames = 0;
  private frames = 0;

  constructor(
    private readonly baseline: Baseline | null = null,
    public readonly stance: Stance = 'orthodox',
    public readonly seatedMode: boolean = false,
  ) {
    this.punchMachine = new PunchMachine(stance);
  }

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
    const dt = this.lastMs === null ? Infinity : Math.max(1, nowMs - this.lastMs);
    this.lastMs = nowMs;

    // Stage 5: 2D Punch state machine (`guard -> out -> peak -> back = 1 punch`)
    const pmStep = this.punchMachine.update(lm, nowMs);
    const lExt = pmStep.activeArms.L || m.extL > REFERENCE.punchExtend.on;
    const rExt = pmStep.activeArms.R || m.extR > REFERENCE.punchExtend.on;

    // Frame-level guard components. The punching arm legitimately leaves the guard.
    const hr = this.handsRange();
    const handScores: number[] = [];
    const elbowScores: number[] = [];
    if (!lExt) {
      handScores.push(rangeScore(m.handDropL, hr));
      if (m.elbowFlareL !== null) {
        elbowScores.push(rangeScore(m.elbowFlareL, REFERENCE.elbowFlareDeg));
      }
    }
    if (!rExt) {
      handScores.push(rangeScore(m.handDropR, hr));
      if (m.elbowFlareR !== null) {
        elbowScores.push(rangeScore(m.elbowFlareR, REFERENCE.elbowFlareDeg));
      }
    }
    const chinNow = rangeScore(m.chinSpan, this.chinRange());
    const raw = {
      hands: handScores.length ? mean(handScores) : this.ema?.hands ?? 100,
      elbows: elbowScores.length ? mean(elbowScores) : null,
      chin: chinNow,
      stance: m.stanceRatio === null ? null : rangeScore(m.stanceRatio, REFERENCE.stanceRatio),
    };

    const alpha = dt === Infinity ? 1 : 1 - Math.exp(-dt / 400);
    const e = this.ema;
    const sm = (prev: number | undefined, next: number) => (prev === undefined ? next : prev + alpha * (next - prev));
    const hands = sm(e?.hands, raw.hands);
    const elbows = raw.elbows === null ? (e?.elbows ?? null) : sm(e?.elbows ?? undefined, raw.elbows);
    const chin = sm(e?.chin, raw.chin);
    const stance = raw.stance === null ? (e?.stance ?? null) : sm(e?.stance ?? undefined, raw.stance);
    // Missing elbow-flare (hips out of frame) must NEVER inflate guard by re-normalizing.
    const guard =
      elbows !== null
        ? 0.5 * hands + 0.25 * elbows + 0.25 * chin
        : 0.5 * hands + 0.25 * chin;
    this.ema = { guard, stance, hands, elbows, chin };

    // Score completed punch from PunchMachine
    let punch: PunchResult | null = null;
    if (pmStep.completed) {
      const peakM = frameMetrics(pmStep.completed.peakLandmarks) ?? m;
      punch = this.scorePunch(
        pmStep.completed.side,
        pmStep.completed.kind,
        pmStep.completed.peakExt2d,
        peakM,
      );
      this.returns[pmStep.completed.side].returnDueMs = nowMs + REFERENCE.guardReturnWindowMs;
    }

    // Check post-punch guard return fault
    const returnFault = this.checkGuardReturn(m, nowMs);
    if (returnFault && !punch) {
      // Lower hands score sharply when failing to return to guard
      this.ema.hands = Math.min(this.ema.hands, 35);
    }

    const jab = this.jabScores.length ? mean(this.jabScores.slice(-RECENT)) : null;
    const cross = this.crossScores.length ? mean(this.crossScores.slice(-RECENT)) : null;
    const validPunches = this.jabScores.length + this.crossScores.length + this.hookCount + this.uppercutCount;

    const honest = computeHonestScore({
      validPunches,
      guard,
      stance,
      jab,
      cross,
      seatedMode: this.seatedMode,
    });

    this.frames++;
    this.guardSum += guard;
    if (stance !== null) {
      this.stanceSum += stance;
      this.stanceFrames++;
    }
    if (honest.score !== null) {
      this.scoreSum += honest.score;
      this.scoredFrames++;
    }

    return {
      score: honest.score,
      scorePrompt: honest.prompt,
      guard: Math.round(guard),
      stance: this.seatedMode ? null : stance === null ? null : Math.round(stance),
      jab: jab === null ? null : Math.round(jab),
      cross: cross === null ? null : Math.round(cross),
      jabs: this.jabScores.length,
      crosses: this.crossScores.length,
      hooks: this.hookCount,
      uppercuts: this.uppercutCount,
      parts: { hands: this.ema.hands, elbows, chin },
      punch,
      activeArms: pmStep.activeArms,
      unclearViewMessage: pmStep.unclearViewMessage,
    };
  }

  private checkGuardReturn(m: FrameMetrics, nowMs: number): boolean {
    const hr = this.handsRange();
    let fault = false;
    for (const side of ['L', 'R'] as const) {
      const arm = this.returns[side];
      if (arm.returnDueMs === null) continue;
      const drop = side === 'L' ? m.handDropL : m.handDropR;
      if (drop <= hr.hi) {
        arm.returnDueMs = null;
      } else if (nowMs >= arm.returnDueMs) {
        arm.returnDueMs = null;
        fault = true;
      }
    }
    return fault;
  }

  private scorePunch(
    side: 'L' | 'R',
    kind: 'straight' | 'hook' | 'uppercut',
    peak: number,
    at: FrameMetrics,
  ): PunchResult {
    const hr = this.handsRange();
    const chin = rangeScore(at.chinSpan, this.chinRange());
    const isLead = this.stance === 'orthodox' ? side === 'L' : side === 'R';
    const otherDrop = side === 'L' ? at.handDropR : at.handDropL;
    const otherGuard = rangeScore(otherDrop, hr);

    if (kind === 'hook') {
      this.hookCount++;
      const hipGain = at.hipTurn - (this.baseline?.hipTurn ?? REFERENCE.defaultHipTurn);
      const hip = rangeScore(hipGain, REFERENCE.hipTurnGain);
      const score = 0.4 * otherGuard + 0.3 * hip + 0.3 * chin;
      return {
        type: 'hook',
        side,
        score,
        fix: this.worst([
          [isLead ? 'jab_guard' : 'cross_guard', otherGuard],
          ['cross_hip', hip],
          ['chin', chin],
        ]),
      };
    }

    if (kind === 'uppercut') {
      this.uppercutCount++;
      const score = 0.5 * otherGuard + 0.5 * chin;
      return {
        type: 'uppercut',
        side,
        score,
        fix: this.worst([
          [isLead ? 'jab_guard' : 'cross_guard', otherGuard],
          ['chin', chin],
        ]),
      };
    }

    // Straight punch: lead = jab, rear = cross (respects Orthodox & Southpaw!)
    const reach = rangeScore(peak, REFERENCE.punchReach);
    if (isLead) {
      const score = 0.4 * reach + 0.3 * otherGuard + 0.3 * chin;
      this.jabScores.push(score);
      return {
        type: 'jab',
        side,
        score,
        fix: this.worst([
          ['jab_reach', reach],
          ['jab_guard', otherGuard],
          ['chin', chin],
        ]),
      };
    }

    const hipGain = at.hipTurn - (this.baseline?.hipTurn ?? REFERENCE.defaultHipTurn);
    const hip = rangeScore(hipGain, REFERENCE.hipTurnGain);
    const score = 0.3 * reach + 0.3 * hip + 0.2 * otherGuard + 0.2 * chin;
    this.crossScores.push(score);
    return {
      type: 'cross',
      side,
      score,
      fix: this.worst([
        ['cross_reach', reach],
        ['cross_hip', hip],
        ['cross_guard', otherGuard],
        ['chin', chin],
      ]),
    };
  }

  private worst(items: [FixKey, number][]): FixKey | null {
    const w = items.reduce((a, b) => (b[1] < a[1] ? b : a));
    return w[1] < CUE_BELOW ? w[0] : null;
  }

  /** Round-level numbers for the Round Summary. */
  summary(): CameraStats {
    const avg = (xs: number[]) => (xs.length ? Math.round(mean(xs)) : null);
    const validPunches = this.jabScores.length + this.crossScores.length + this.hookCount + this.uppercutCount;
    const avgGuard = this.frames ? Math.round(this.guardSum / this.frames) : 0;
    const avgStance = this.seatedMode
      ? null
      : this.stanceFrames
        ? Math.round(this.stanceSum / this.stanceFrames)
        : null;
    const avgJab = avg(this.jabScores);
    const avgCross = avg(this.crossScores);
    const finalHonest = computeHonestScore({
      validPunches,
      guard: this.frames ? avgGuard : null,
      stance: avgStance,
      jab: avgJab,
      cross: avgCross,
      seatedMode: this.seatedMode,
    });
    return {
      avg_form_score: finalHonest.score,
      avg_guard: avgGuard,
      avg_stance: avgStance,
      avg_jab: avgJab,
      avg_cross: avgCross,
      jab_count: this.jabScores.length,
      cross_count: this.crossScores.length,
      hook_count: this.hookCount,
      uppercut_count: this.uppercutCount,
      frames_scored: this.frames,
      calibrated: this.baseline !== null,
      stance: this.stance,
      scoring_version: SCORER_CONFIG.scoringVersion,
      seated_mode: this.seatedMode,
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
    private readonly cooldownMs = REFERENCE.voiceCooldownMs,
    private readonly persistMs = 600,
  ) {}

  next(
    s: Pick<FormSnapshot, 'stance' | 'parts'> & { punch: { fix: FixKey | null } | null },
    nowMs: number,
  ): { key: FixKey; text: string } | null {
    const frame: [FixKey, number][] = [
      ['hands', s.parts.hands],
      ['chin', s.parts.chin],
    ];
    if (s.parts.elbows !== null) frame.push(['elbows', s.parts.elbows]);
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
