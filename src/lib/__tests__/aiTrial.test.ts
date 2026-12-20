import { describe, expect, it } from 'vitest';
import { applyPilotAiTrial, getAiTrialDaysLeft, getAiTrialWindow } from '../aiTrial';
import { MS_PER_DAY, getPlanStatus } from '../plan';
import { getFeatureFlags } from '../featureAccess';
import {
  PILOT_AI_TRIAL_DAYS,
  PILOT_MAX_CLUBS,
  PILOT_MAX_STUDENTS_PER_CLUB,
} from '../../config/pilot';
import { CLUB_PLAN_MAX_STUDENTS } from '../../config/pricing';
import {
  canApproveAnotherClub,
  countApprovedPilotClubs,
  getJoinBlockReason,
  isClubFull,
  isPilotApprovedClub,
} from '../pilotClubs';

const AFTER_CUTOVER = '2027-01-02T08:00:00.000Z';
const BEFORE_CUTOVER = '2026-12-10T08:00:00.000Z';

function plan(trialStartIso: string, nowMs: number, extra: Partial<{ isPro: boolean; simulateDay31: boolean }> = {}) {
  return getPlanStatus(
    { trialStartIso, isPro: extra.isPro ?? false, simulateDay31: extra.simulateDay31 ?? false, region: 'IN' },
    nowMs,
    'IN',
  );
}

describe('14-day AI tracking trial', () => {
  it('gives 14 days from the first sign-in for a new user in every region', () => {
    const start = Date.parse(AFTER_CUTOVER);
    for (const region of ['IN', 'LOW', 'HIGH'] as const) {
      const w = getAiTrialWindow({ trialStartIso: AFTER_CUTOVER, region }, start);
      expect(w.totalDays).toBe(PILOT_AI_TRIAL_DAYS);
      expect(w.endMs - w.startMs).toBe(14 * MS_PER_DAY);
      expect(w.keptLegacyEnd).toBe(false);
    }
  });

  it('counts days left: 14 on day one, 1 on the last day, 0 after', () => {
    const start = Date.parse(AFTER_CUTOVER);
    const w = getAiTrialWindow({ trialStartIso: AFTER_CUTOVER }, start);
    expect(getAiTrialDaysLeft(w, start)).toBe(14);
    expect(getAiTrialDaysLeft(w, start + 13.5 * MS_PER_DAY)).toBe(1);
    expect(getAiTrialDaysLeft(w, start + 14 * MS_PER_DAY)).toBe(0);
    expect(getAiTrialDaysLeft(w, start + 40 * MS_PER_DAY)).toBe(0);
  });

  it('later end date wins: a 30-day trial already running is not cut short', () => {
    const start = Date.parse(BEFORE_CUTOVER);
    const w = getAiTrialWindow({ trialStartIso: BEFORE_CUTOVER, region: 'IN' }, start);
    expect(w.keptLegacyEnd).toBe(true);
    expect(w.endMs - w.startMs).toBe(30 * MS_PER_DAY);
    // Day 20 of an old trial: still running although 14 days have passed.
    expect(getAiTrialDaysLeft(w, start + 20 * MS_PER_DAY)).toBe(10);
  });

  it('later end date wins: when the old trial is shorter, 14 days still apply', () => {
    // LOW region trials were 14 days already: the pilot end date is the same, so no legacy flag.
    const w = getAiTrialWindow({ trialStartIso: BEFORE_CUTOVER, region: 'LOW' }, Date.parse(BEFORE_CUTOVER));
    expect(w.endMs - w.startMs).toBe(14 * MS_PER_DAY);
    expect(w.keptLegacyEnd).toBe(false);
  });

  it('locks camera AI after the trial and unlocks it again for a pilot club member', () => {
    const start = Date.parse(AFTER_CUTOVER);
    const day20 = start + 20 * MS_PER_DAY;
    const ended = applyPilotAiTrial(plan(AFTER_CUTOVER, day20), { trialStartIso: AFTER_CUTOVER, pilotClubMember: false }, day20);
    expect(ended.daysLeft).toBe(0);
    expect(ended.aiTrackingUnlocked).toBe(false);
    expect(getFeatureFlags(ended).aiCameraEnabled).toBe(false);
    // Guided program (no camera) stays free.
    expect(getFeatureFlags(ended).guidedProgramEnabled).toBe(true);

    const member = applyPilotAiTrial(plan(AFTER_CUTOVER, day20), { trialStartIso: AFTER_CUTOVER, pilotClubMember: true }, day20);
    expect(member.aiTrackingUnlocked).toBe(true);
    expect(member.grantedByClubPlan).toBe(true);
    expect(getFeatureFlags(member).aiCameraEnabled).toBe(true);
  });

  it('keeps the trial on during the 14 days and keeps an admin preview Pro', () => {
    const start = Date.parse(AFTER_CUTOVER);
    const day3 = start + 3 * MS_PER_DAY;
    const t = applyPilotAiTrial(plan(AFTER_CUTOVER, day3), { trialStartIso: AFTER_CUTOVER, pilotClubMember: false }, day3);
    expect(t.subscriptionStatus).toBe('trial');
    expect(t.daysLeft).toBe(11);
    const day40 = start + 40 * MS_PER_DAY;
    const pro = applyPilotAiTrial(plan(AFTER_CUTOVER, day40, { isPro: true }), { trialStartIso: AFTER_CUTOVER, pilotClubMember: false }, day40);
    expect(pro.aiTrackingUnlocked).toBe(true);
    expect(pro.subscriptionStatus).toBe('active');
  });

  it('honours the debug "simulate day 31" switch as an ended trial', () => {
    const start = Date.parse(AFTER_CUTOVER);
    const p = applyPilotAiTrial(plan(AFTER_CUTOVER, start, { simulateDay31: true }), { trialStartIso: AFTER_CUTOVER, pilotClubMember: false }, start);
    expect(p.daysLeft).toBe(0);
    expect(p.aiTrackingUnlocked).toBe(false);
  });
});

describe('pilot caps', () => {
  it('uses 5 clubs and 25 students per club (the club plan cap)', () => {
    expect(PILOT_MAX_CLUBS).toBe(5);
    expect(PILOT_MAX_STUDENTS_PER_CLUB).toBe(25);
    expect(CLUB_PLAN_MAX_STUDENTS).toBe(25);
  });

  it('blocks a 6th approval', () => {
    expect(canApproveAnotherClub(4)).toBe(true);
    expect(canApproveAnotherClub(5)).toBe(false);
    const clubs = [1, 2, 3, 4, 5].map((i) => ({ id: `c${i}`, status: 'active', pilotApproved: true }));
    expect(countApprovedPilotClubs([...clubs, { id: 'x', status: 'pending' }])).toBe(5);
    expect(canApproveAnotherClub(countApprovedPilotClubs(clubs))).toBe(false);
  });

  it('refuses joining pending, rejected, disabled, unapproved and full clubs', () => {
    expect(getJoinBlockReason({ status: 'pending' })).toMatch(/waiting/i);
    expect(getJoinBlockReason({ status: 'rejected', pilotApproved: false })).toMatch(/not open/i);
    expect(getJoinBlockReason({ status: 'disabled', pilotApproved: true })).toMatch(/not open/i);
    expect(getJoinBlockReason({ status: 'active' })).toMatch(/not open/i);
    expect(getJoinBlockReason({ status: 'active', pilotApproved: true, studentCount: 25 })).toBe('This club is full.');
    expect(getJoinBlockReason({ status: 'active', pilotApproved: true, studentCount: 24 })).toBeNull();
    expect(isClubFull({ studentCount: 25 })).toBe(true);
    expect(isPilotApprovedClub({ status: 'active', pilotApproved: true })).toBe(true);
  });
});
