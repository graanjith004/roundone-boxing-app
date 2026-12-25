import { calculateAngle } from './detectors';
import { PUNCH_MACHINE_CONFIG, REFERENCE, Stance } from './reference';
import { LandmarkList, POSE_INDEX as P } from './types';

export type PunchPhase = 'idle' | 'guard' | 'out' | 'peak' | 'back';
export type PunchKind = 'straight' | 'hook' | 'uppercut';
export type ArmSide = 'L' | 'R';

export interface PunchCandidateMetrics {
  sw2d: number;
  shoulderMidX: number;
  shoulderMidY: number;
  chinY: number;
  handDropL: number;
  handDropR: number;
  elbowAngleL: number;
  elbowAngleR: number;
  ext2dL: number;
  ext2dR: number;
  zThrustL: number;
  zThrustR: number;
  relLX: number;
  relLY: number;
  relRX: number;
  relRY: number;
  wristLX: number;
  wristLY: number;
  wristRX: number;
  wristRY: number;
}

export interface CompletedPunch {
  side: ArmSide;
  kind: PunchKind;
  type: 'jab' | 'cross' | 'hook' | 'uppercut';
  peakExt2d: number;
  peakElbowDeg: number;
  peakTravelSw: number;
  peakSpeedSwPerSec: number;
  durationMs: number;
  peakLandmarks: LandmarkList;
}

export interface PunchMachineStep {
  completed: CompletedPunch | null;
  activeArms: { L: boolean; R: boolean };
  phases: { L: PunchPhase; R: PunchPhase };
  /** Set when a punch came straight at the camera and could not be reliably seen in 2D. */
  unclearViewMessage: string | null;
}

export const UNCLEAR_VIEW_MESSAGE = "I can't see this punch well from here";

const VISIBLE = 0.5;
const isVis = (lm: { visibility?: number } | undefined) =>
  !!lm && (lm.visibility === undefined || lm.visibility >= VISIBLE);

export function dist2d(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function extractPunchMetrics(lm: LandmarkList): PunchCandidateMetrics | null {
  const nose = lm[P.NOSE];
  const ls = lm[P.LEFT_SHOULDER];
  const rs = lm[P.RIGHT_SHOULDER];
  const le = lm[P.LEFT_ELBOW];
  const re = lm[P.RIGHT_ELBOW];
  const lw = lm[P.LEFT_WRIST];
  const rw = lm[P.RIGHT_WRIST];
  if (![nose, ls, rs, le, re, lw, rw].every(isVis)) return null;

  const sw2d = dist2d(ls, rs);
  if (sw2d < 0.04) return null;

  const shoulderMidX = (ls.x + rs.x) / 2;
  const shoulderMidY = (ls.y + rs.y) / 2;
  const chinY = nose.y + (shoulderMidY - nose.y) * 0.6;

  const ext2d = (s: { x: number; y: number }, w: { x: number; y: number }) => {
    const dy = (w.y - s.y) / sw2d;
    if (dy < REFERENCE.punchHeight.minDy || dy > REFERENCE.punchHeight.maxDy) return 0;
    return dist2d(s, w) / sw2d;
  };

  const zThrust = (s: { y: number; z?: number }, w: { y: number; z?: number }) => {
    const dy = (w.y - s.y) / sw2d;
    if (dy < REFERENCE.punchHeight.minDy || dy > REFERENCE.punchHeight.maxDy) return 0;
    return -((w.z ?? 0) - (s.z ?? 0)) / sw2d;
  };

  return {
    sw2d,
    shoulderMidX,
    shoulderMidY,
    chinY,
    handDropL: (lw.y - chinY) / sw2d,
    handDropR: (rw.y - chinY) / sw2d,
    elbowAngleL: calculateAngle(ls, le, lw),
    elbowAngleR: calculateAngle(rs, re, rw),
    ext2dL: ext2d(ls, lw),
    ext2dR: ext2d(rs, rw),
    zThrustL: zThrust(ls, lw),
    zThrustR: zThrust(rs, rw),
    relLX: (lw.x - shoulderMidX) / sw2d,
    relLY: (lw.y - shoulderMidY) / sw2d,
    relRX: (rw.x - shoulderMidX) / sw2d,
    relRY: (rw.y - shoulderMidY) / sw2d,
    wristLX: lw.x,
    wristLY: lw.y,
    wristRX: rw.x,
    wristRY: rw.y,
  };
}

interface ArmTracker {
  phase: PunchPhase;
  kind: PunchKind | null;
  guardRelX: number;
  guardRelY: number;
  guardElbowDeg: number;
  guardSeenAtMs: number;
  startMs: number;
  startRelY: number;
  minRelY: number;
  peakExt2d: number;
  peakElbowDeg: number;
  peakTravelSw: number;
  peakSpeedSwPerSec: number;
  peakAcrossSw: number;
  peakUpVel: number;
  peakLandmarks: LandmarkList | null;
  lastPunchEndMs: number;
  /** Tracks a potential front-view Z-only thrust that never showed enough 2D evidence. */
  zOnlyActive: boolean;
  zOnlyPeak: number;
}

/**
 * Stage 5: Pure 2D Punch State Machine (`guard -> out -> peak -> back = 1 punch`).
 *
 * Straight punches require ALL 5 in order:
 * 1) Hand starts near guard
 * 2) Hand travels clearly in 2D (relative to shoulders)
 * 3) Hand moves fast enough in 2D
 * 4) 2D inner elbow angle straightens
 * 5) Hand returns toward guard within a sensible time
 *
 * Camera depth (`z`) alone can NEVER start, finish, or score a punch.
 */
export class PunchMachine {
  private prev: PunchCandidateMetrics | null = null;
  private lastMs: number | null = null;
  private lastUnclearNoticeMs = -Infinity;
  private arms: Record<ArmSide, ArmTracker> = {
    L: this.freshArm(),
    R: this.freshArm(),
  };

  constructor(public readonly stance: Stance = 'orthodox') {}

  private freshArm(): ArmTracker {
    return {
      phase: 'idle',
      kind: null,
      guardRelX: 0,
      guardRelY: 0,
      guardElbowDeg: 75,
      guardSeenAtMs: -Infinity,
      startMs: 0,
      startRelY: 0,
      minRelY: 1,
      peakExt2d: 0,
      peakElbowDeg: 0,
      peakTravelSw: 0,
      peakSpeedSwPerSec: 0,
      peakAcrossSw: 0,
      peakUpVel: 0,
      peakLandmarks: null,
      lastPunchEndMs: -Infinity,
      zOnlyActive: false,
      zOnlyPeak: 0,
    };
  }

  reset(): void {
    this.prev = null;
    this.lastMs = null;
    this.arms.L = this.freshArm();
    this.arms.R = this.freshArm();
  }

  update(lm: LandmarkList, nowMs: number): PunchMachineStep {
    const m = extractPunchMetrics(lm);
    if (!m) {
      return {
        completed: null,
        activeArms: { L: false, R: false },
        phases: { L: this.arms.L.phase, R: this.arms.R.phase },
        unclearViewMessage: null,
      };
    }

    const dtMs = this.lastMs === null ? 33 : Math.max(1, nowMs - this.lastMs);
    const dtSec = dtMs / 1000;

    // Reject walking / rapid body translation or camera approach/retreat
    let bodyUnstable = false;
    if (this.prev && dtSec > 0 && dtSec < 0.5) {
      const torsoMoveSw =
        Math.hypot(m.shoulderMidX - this.prev.shoulderMidX, m.shoulderMidY - this.prev.shoulderMidY) /
        m.sw2d;
      const torsoSpeed = torsoMoveSw / dtSec;
      const swScaleRate = Math.abs(m.sw2d - this.prev.sw2d) / Math.max(this.prev.sw2d, 0.04) / dtSec;
      if (
        torsoSpeed > PUNCH_MACHINE_CONFIG.timing.maxTorsoMoveSwPerSec ||
        swScaleRate > PUNCH_MACHINE_CONFIG.timing.maxSwScaleRatePerSec
      ) {
        bodyUnstable = true;
      }
    }

    if (bodyUnstable) {
      for (const side of ['L', 'R'] as const) {
        if (this.arms[side].phase !== 'idle') {
          this.cancelArm(this.arms[side]);
        }
      }
      this.prev = m;
      this.lastMs = nowMs;
      return {
        completed: null,
        activeArms: { L: false, R: false },
        phases: { L: this.arms.L.phase, R: this.arms.R.phase },
        unclearViewMessage: null,
      };
    }

    let completed: CompletedPunch | null = null;
    let unclearViewMessage: string | null = null;

    for (const side of ['L', 'R'] as const) {
      const res = this.stepArm(side, m, lm, dtSec, nowMs);
      if (res.completed && !completed) completed = res.completed;
      if (res.unclear && !unclearViewMessage) unclearViewMessage = res.unclear;
    }

    this.prev = m;
    this.lastMs = nowMs;

    return {
      completed,
      activeArms: {
        L: this.arms.L.phase === 'out' || this.arms.L.phase === 'peak' || this.arms.L.phase === 'back',
        R: this.arms.R.phase === 'out' || this.arms.R.phase === 'peak' || this.arms.R.phase === 'back',
      },
      phases: { L: this.arms.L.phase, R: this.arms.R.phase },
      unclearViewMessage,
    };
  }

  private cancelArm(arm: ArmTracker): void {
    arm.phase = 'idle';
    arm.kind = null;
    arm.peakExt2d = 0;
    arm.peakElbowDeg = 0;
    arm.peakTravelSw = 0;
    arm.peakSpeedSwPerSec = 0;
    arm.peakAcrossSw = 0;
    arm.peakUpVel = 0;
    arm.peakLandmarks = null;
    arm.zOnlyActive = false;
    arm.zOnlyPeak = 0;
  }

  private isNearGuard(handDrop: number, elbowDeg: number, ext2d: number): boolean {
    const g = PUNCH_MACHINE_CONFIG.guard;
    return (
      handDrop <= g.maxHandDropSw &&
      handDrop >= g.minHandDropSw &&
      elbowDeg <= g.maxElbowDeg &&
      ext2d <= g.maxExt2dSw
    );
  }

  private stepArm(
    side: ArmSide,
    m: PunchCandidateMetrics,
    lm: LandmarkList,
    dtSec: number,
    nowMs: number,
  ): { completed: CompletedPunch | null; unclear: string | null } {
    const arm = this.arms[side];
    const handDrop = side === 'L' ? m.handDropL : m.handDropR;
    const elbowDeg = side === 'L' ? m.elbowAngleL : m.elbowAngleR;
    const ext2d = side === 'L' ? m.ext2dL : m.ext2dR;
    const zThrust = side === 'L' ? m.zThrustL : m.zThrustR;
    const relX = side === 'L' ? m.relLX : m.relRX;
    const relY = side === 'L' ? m.relLY : m.relRY;

    const prevRelX = this.prev ? (side === 'L' ? this.prev.relLX : this.prev.relRX) : relX;
    const prevRelY = this.prev ? (side === 'L' ? this.prev.relLY : this.prev.relRY) : relY;

    const relSpeed = dtSec > 0 ? Math.hypot(relX - prevRelX, relY - prevRelY) / dtSec : 0;
    const upVel = dtSec > 0 ? (prevRelY - relY) / dtSec : 0; // positive when rising up
    const acrossSw = side === 'L' ? relX : -relX; // positive when sweeping past torso midline
    const atHeight = relY >= REFERENCE.punchHeight.minDy && relY <= REFERENCE.punchHeight.maxDy;
    const nearGuard = this.isNearGuard(handDrop, elbowDeg, ext2d);

    const cfgS = PUNCH_MACHINE_CONFIG.straight;
    const cfgH = PUNCH_MACHINE_CONFIG.hook;
    const cfgU = PUNCH_MACHINE_CONFIG.uppercut;
    const cfgT = PUNCH_MACHINE_CONFIG.timing;

    // 1) IDLE / GUARD
    if (arm.phase === 'idle' || arm.phase === 'guard') {
      // Detect unclear front-view Z-only thrust when 2D never starts a real punch
      let unclear: string | null = null;
      if (zThrust >= PUNCH_MACHINE_CONFIG.unclearView.minZThrustSw && ext2d < cfgS.minPeakExt2dSw) {
        arm.zOnlyActive = true;
        arm.zOnlyPeak = Math.max(arm.zOnlyPeak, zThrust);
      } else if (arm.zOnlyActive && zThrust < REFERENCE.punchZThrust.off) {
        arm.zOnlyActive = false;
        arm.zOnlyPeak = 0;
        if (nowMs - this.lastUnclearNoticeMs >= PUNCH_MACHINE_CONFIG.unclearView.noticeCooldownMs) {
          this.lastUnclearNoticeMs = nowMs;
          unclear = UNCLEAR_VIEW_MESSAGE;
        }
      }

      // Check uppercut launch BEFORE nearGuard return, because an uppercut drives
      // from below shoulder up into chin height (which overlaps the guard Y zone).
      const cooldownOkPre = nowMs - arm.lastPunchEndMs >= cfgT.cooldownMs;
      if (
        cooldownOkPre &&
        arm.guardSeenAtMs !== -Infinity &&
        nowMs - arm.guardSeenAtMs <= 700 &&
        elbowDeg <= REFERENCE.hookElbowDeg.max &&
        upVel >= cfgU.minUpVelSwPerSec &&
        relSpeed >= cfgU.minUpVelSwPerSec &&
        prevRelY > 0.2 &&
        relY < 0.35
      ) {
        this.beginPunch(arm, 'uppercut', nowMs, relX, relY, prevRelY, ext2d, elbowDeg, relSpeed, acrossSw, upVel, lm);
        return { completed: null, unclear: null };
      }

      if (nearGuard) {
        arm.phase = 'guard';
        // Only update guard anchor when hand is relatively calm (not already mid-launch)
        if (relSpeed < cfgS.minSpeedSwPerSec * 0.85 || arm.guardSeenAtMs === -Infinity) {
          arm.guardRelX = relX;
          arm.guardRelY = relY;
          arm.guardElbowDeg = elbowDeg;
        }
        arm.guardSeenAtMs = nowMs;
        return { completed: null, unclear };
      }

      // Can only launch a punch if we recently started from guard and cooldown passed
      const recentlyInGuard = arm.phase === 'guard' && nowMs - arm.guardSeenAtMs <= 400;
      const cooldownOk = nowMs - arm.lastPunchEndMs >= cfgT.cooldownMs;
      if (!recentlyInGuard || !cooldownOk) {
        // Check uppercut dip: hand may dip below guard briefly before driving up
        if (
          cooldownOk &&
          arm.guardSeenAtMs !== -Infinity &&
          nowMs - arm.guardSeenAtMs <= 700 &&
          elbowDeg <= REFERENCE.hookElbowDeg.max &&
          upVel >= cfgU.minUpVelSwPerSec &&
          relSpeed >= cfgU.minUpVelSwPerSec &&
          prevRelY > 0.2 &&
          relY < 0.35
        ) {
          this.beginPunch(arm, 'uppercut', nowMs, relX, relY, prevRelY, ext2d, elbowDeg, relSpeed, acrossSw, upVel, lm);
          return { completed: null, unclear: null };
        }
        if (nowMs - arm.guardSeenAtMs > 700) {
          arm.phase = 'idle';
        }
        return { completed: null, unclear };
      }

      const travelFromGuard = Math.hypot(relX - arm.guardRelX, relY - arm.guardRelY);

      // Check uppercut launch
      if (
        elbowDeg <= REFERENCE.hookElbowDeg.max &&
        upVel >= cfgU.minUpVelSwPerSec &&
        relSpeed >= cfgU.minUpVelSwPerSec &&
        prevRelY > 0.2 &&
        relY < 0.35
      ) {
        this.beginPunch(arm, 'uppercut', nowMs, relX, relY, prevRelY, ext2d, elbowDeg, relSpeed, acrossSw, upVel, lm);
        return { completed: null, unclear: null };
      }

      // Check hook launch (bent elbow sweeping across midline with speed)
      const elbowBent = elbowDeg >= REFERENCE.hookElbowDeg.min && elbowDeg <= REFERENCE.hookElbowDeg.max;
      if (
        atHeight &&
        elbowBent &&
        acrossSw >= cfgH.minAcrossSw * 0.7 &&
        travelFromGuard >= cfgH.minTravelSw * 0.6 &&
        relSpeed >= cfgH.minSpeedSwPerSec
      ) {
        this.beginPunch(arm, 'hook', nowMs, relX, relY, prevRelY, ext2d, elbowDeg, relSpeed, acrossSw, upVel, lm);
        return { completed: null, unclear: null };
      }

      // Check straight punch launch (2D travel/extension + 2D speed + elbow opening)
      if (
        atHeight &&
        (travelFromGuard >= cfgS.startTravelSw || ext2d >= cfgS.startExt2dSw) &&
        relSpeed >= cfgS.minSpeedSwPerSec &&
        (elbowDeg >= arm.guardElbowDeg + 10 || elbowDeg >= 110)
      ) {
        this.beginPunch(arm, 'straight', nowMs, relX, relY, prevRelY, ext2d, elbowDeg, relSpeed, acrossSw, upVel, lm);
        return { completed: null, unclear: null };
      }

      return { completed: null, unclear };
    }

    // 2) ACTIVE PHASES: OUT -> PEAK -> BACK
    const elapsedMs = nowMs - arm.startMs;
    if (elapsedMs > cfgT.maxDurationMs) {
      this.cancelArm(arm);
      return { completed: null, unclear: null };
    }

    const travelFromGuard = Math.hypot(relX - arm.guardRelX, relY - arm.guardRelY);
    if (travelFromGuard > arm.peakTravelSw) arm.peakTravelSw = travelFromGuard;
    if (relSpeed > arm.peakSpeedSwPerSec) arm.peakSpeedSwPerSec = relSpeed;
    if (elbowDeg > arm.peakElbowDeg) arm.peakElbowDeg = elbowDeg;
    if (ext2d > arm.peakExt2d) {
      arm.peakExt2d = ext2d;
      if (arm.kind === 'straight') arm.peakLandmarks = lm;
    }
    if (acrossSw > arm.peakAcrossSw) {
      arm.peakAcrossSw = acrossSw;
      if (arm.kind === 'hook') arm.peakLandmarks = lm;
    }
    if (relY < arm.minRelY) {
      arm.minRelY = relY;
      if (arm.kind === 'uppercut') arm.peakLandmarks = lm;
    }
    if (upVel > arm.peakUpVel) arm.peakUpVel = upVel;

    // Check if peak criteria are met
    const reachedPeak = this.meetsPeak(arm);
    if (arm.phase === 'out' && reachedPeak) {
      arm.phase = 'peak';
    }

    // Check retraction toward guard
    const retractedStraight =
      ext2d <= cfgS.retractExt2dSw ||
      travelFromGuard <= cfgS.returnToGuardSw ||
      nearGuard;
    const retractedHook = acrossSw < cfgH.retractAcrossSw && (travelFromGuard <= cfgS.returnToGuardSw + 0.15 || nearGuard);
    const retractedUppercut = (upVel <= 0.25 && relY >= arm.minRelY) || nearGuard;

    const isRetracting =
      (arm.kind === 'straight' && retractedStraight) ||
      (arm.kind === 'hook' && retractedHook) ||
      (arm.kind === 'uppercut' && retractedUppercut);

    if (arm.phase === 'peak' && isRetracting) {
      arm.phase = 'back';
    }

    if (arm.phase === 'back') {
      // Wait for at least minDurationMs so 1-frame glitches never count
      if (elapsedMs < cfgT.minDurationMs) {
        return { completed: null, unclear: null };
      }

      const isLead = this.stance === 'orthodox' ? side === 'L' : side === 'R';
      const type: CompletedPunch['type'] =
        arm.kind === 'hook'
          ? 'hook'
          : arm.kind === 'uppercut'
            ? 'uppercut'
            : isLead
              ? 'jab'
              : 'cross';

      const completed: CompletedPunch = {
        side,
        kind: arm.kind ?? 'straight',
        type,
        peakExt2d: arm.peakExt2d,
        peakElbowDeg: arm.peakElbowDeg,
        peakTravelSw: arm.peakTravelSw,
        peakSpeedSwPerSec: arm.peakSpeedSwPerSec,
        durationMs: elapsedMs,
        peakLandmarks: arm.peakLandmarks ?? lm,
      };

      this.cancelArm(arm);
      arm.lastPunchEndMs = nowMs;
      if (nearGuard) {
        arm.phase = 'guard';
        arm.guardRelX = relX;
        arm.guardRelY = relY;
        arm.guardElbowDeg = elbowDeg;
        arm.guardSeenAtMs = nowMs;
      }
      return { completed, unclear: null };
    }

    // If hand returned to guard from 'out' WITHOUT ever reaching peak, cancel (not a real punch)
    if (arm.phase === 'out' && nearGuard && elapsedMs > 40) {
      this.cancelArm(arm);
      arm.phase = 'guard';
      arm.guardSeenAtMs = nowMs;
    }

    return { completed: null, unclear: null };
  }

  private beginPunch(
    arm: ArmTracker,
    kind: PunchKind,
    nowMs: number,
    relX: number,
    relY: number,
    prevRelY: number,
    ext2d: number,
    elbowDeg: number,
    relSpeed: number,
    acrossSw: number,
    upVel: number,
    lm: LandmarkList,
  ): void {
    arm.phase = 'out';
    arm.kind = kind;
    arm.startMs = nowMs;
    arm.startRelY = prevRelY;
    arm.minRelY = relY;
    arm.peakExt2d = ext2d;
    arm.peakElbowDeg = elbowDeg;
    arm.peakTravelSw = Math.hypot(relX - arm.guardRelX, relY - arm.guardRelY);
    arm.peakSpeedSwPerSec = relSpeed;
    arm.peakAcrossSw = acrossSw;
    arm.peakUpVel = upVel;
    arm.peakLandmarks = lm;
    arm.zOnlyActive = false;
    arm.zOnlyPeak = 0;

    // If peak is already reached on launch frame (e.g. fast 30fps snap), advance to 'peak'
    if (this.meetsPeak(arm)) {
      arm.phase = 'peak';
    }
  }

  private meetsPeak(arm: ArmTracker): boolean {
    const cfgS = PUNCH_MACHINE_CONFIG.straight;
    const cfgH = PUNCH_MACHINE_CONFIG.hook;
    const cfgU = PUNCH_MACHINE_CONFIG.uppercut;
    if (arm.kind === 'straight') {
      return (
        arm.peakTravelSw >= cfgS.minPeakTravelSw &&
        arm.peakExt2d >= cfgS.minPeakExt2dSw &&
        arm.peakElbowDeg >= cfgS.minPeakElbowDeg &&
        arm.peakSpeedSwPerSec >= cfgS.minSpeedSwPerSec
      );
    }
    if (arm.kind === 'hook') {
      return (
        arm.peakAcrossSw >= cfgH.minAcrossSw &&
        arm.peakTravelSw >= cfgH.minTravelSw &&
        arm.peakSpeedSwPerSec >= cfgH.minSpeedSwPerSec
      );
    }
    if (arm.kind === 'uppercut') {
      const riseSw = arm.startRelY - arm.minRelY;
      return riseSw >= cfgU.minRiseSw && arm.peakUpVel >= cfgU.minUpVelSwPerSec;
    }
    return false;
  }
}
