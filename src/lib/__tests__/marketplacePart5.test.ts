import { describe, expect, it } from 'vitest';
import {
  canCoachReplyToReview,
  checkReviewEligibility,
  evaluateCancellation,
  evaluateDisputeResolution,
  evaluateDisputeWindow,
  evaluateStudentRemovalRefund,
  shouldHideCoachFromSearch,
  shouldPauseCoachFromReports,
  validateReviewInput,
} from '../fairRules';

describe('Marketplace v3 Part 5: Fair cancellation, dispute & review rules', () => {
  it('handles every cancellation case accurately', () => {
    // Student cancels 24h+ before -> full refund
    const full = evaluateCancellation({
      cancelledBy: 'student',
      hoursBeforeStart: 24,
      studentPrice: 500,
      coachPrice: 350,
    });
    expect(full.studentRefund).toBe(500);
    expect(full.coachPayout).toBe(0);
    expect(full.coachStrike).toBe(false);

    // Student cancels between 1h and 24h -> 50% refund, coach gets half their price
    const half = evaluateCancellation({
      cancelledBy: 'student',
      hoursBeforeStart: 6,
      studentPrice: 500,
      coachPrice: 350,
    });
    expect(half.studentRefund).toBe(250);
    expect(half.coachPayout).toBe(175);

    // Student cancels under 1h -> no refund, coach paid in full
    const late = evaluateCancellation({
      cancelledBy: 'student',
      hoursBeforeStart: 0.5,
      studentPrice: 500,
      coachPrice: 350,
    });
    expect(late.studentRefund).toBe(0);
    expect(late.coachPayout).toBe(350);

    // Student no-show -> no refund, coach paid in full
    const stuNoShow = evaluateCancellation({
      cancelledBy: 'student',
      isNoShow: true,
      hoursBeforeStart: 0,
      studentPrice: 500,
      coachPrice: 350,
    });
    expect(stuNoShow.studentRefund).toBe(0);
    expect(stuNoShow.coachPayout).toBe(350);

    // Rain / power cut / club closed -> free reschedule
    for (const reason of ['rain', 'power_cut', 'club_closed'] as const) {
      const weather = evaluateCancellation({
        cancelledBy: 'coach',
        reason,
        hoursBeforeStart: 0.5,
        studentPrice: 500,
        coachPrice: 350,
      });
      expect(weather.freeReschedule).toBe(true);
      expect(weather.coachStrike).toBe(false);
    }

    // Coach cancels -> full refund + strike
    const coachCancel = evaluateCancellation({
      cancelledBy: 'coach',
      hoursBeforeStart: 48,
      studentPrice: 500,
      coachPrice: 350,
    });
    expect(coachCancel.studentRefund).toBe(500);
    expect(coachCancel.coachPayout).toBe(0);
    expect(coachCancel.coachStrike).toBe(true);
    expect(coachCancel.studentCredit).toBe(0);

    // Coach no-show -> full refund + ₹100 credit + strike
    const coachNoShow = evaluateCancellation({
      cancelledBy: 'coach',
      isNoShow: true,
      hoursBeforeStart: 0,
      studentPrice: 500,
      coachPrice: 350,
    });
    expect(coachNoShow.studentRefund).toBe(500);
    expect(coachNoShow.studentCredit).toBe(100);
    expect(coachNoShow.coachStrike).toBe(true);
  });

  it('hides coach from search at 3 strikes within 90 days', () => {
    const now = Date.parse('2026-12-23T00:00:00.000Z');
    const twoRecent = ['2026-11-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z'];
    expect(shouldHideCoachFromSearch(twoRecent, now)).toBe(false);

    const threeWithOneOld = [
      '2026-08-01T00:00:00.000Z', // > 90 days old
      '2026-11-01T00:00:00.000Z',
      '2026-12-01T00:00:00.000Z',
    ];
    expect(shouldHideCoachFromSearch(threeWithOneOld, now)).toBe(false);

    const threeRecent = [
      '2026-10-15T00:00:00.000Z',
      '2026-11-15T00:00:00.000Z',
      '2026-12-15T00:00:00.000Z',
    ];
    expect(shouldHideCoachFromSearch(threeRecent, now)).toBe(true);
  });

  it('enforces the 48-hour payout hold / dispute window and false dispute strike', () => {
    const completed = '2026-12-20T10:00:00.000Z';
    const at24h = Date.parse('2026-12-21T10:00:00.000Z');
    const at49h = Date.parse('2026-12-22T11:00:00.000Z');

    const w1 = evaluateDisputeWindow(completed, at24h);
    expect(w1.canOpenDispute).toBe(true);
    expect(w1.payoutReleased).toBe(false);
    expect(w1.hoursRemaining).toBe(24);
    expect(w1.adminSlaHours).toBe(72);

    const w2 = evaluateDisputeWindow(completed, at49h);
    expect(w2.canOpenDispute).toBe(false);
    expect(w2.payoutReleased).toBe(true);

    const falseDispute = evaluateDisputeResolution({
      openedBy: 'student',
      decision: 'false_dispute',
      studentPrice: 500,
      coachPrice: 350,
    });
    expect(falseDispute.strikeTarget).toBe('student');
    expect(falseDispute.coachPayout).toBe(350);
  });

  it('enforces review eligibility, 90-day cooldown, single coach reply, removal refunds & report pause', () => {
    const now = Date.parse('2026-12-23T00:00:00.000Z');
    expect(
      checkReviewEligibility({ hasCompletedBooking: false, clubMemberDays: 10, nowMs: now }).eligible,
    ).toBe(false);
    expect(
      checkReviewEligibility({ hasCompletedBooking: true, clubMemberDays: 0, nowMs: now }).eligible,
    ).toBe(true);
    expect(
      checkReviewEligibility({ hasCompletedBooking: false, clubMemberDays: 30, nowMs: now }).eligible,
    ).toBe(true);
    expect(
      checkReviewEligibility({
        hasCompletedBooking: true,
        clubMemberDays: 40,
        lastReviewAtIso: '2026-11-01T00:00:00.000Z',
        nowMs: now,
      }).eligible,
    ).toBe(false);
    expect(
      checkReviewEligibility({
        hasCompletedBooking: true,
        clubMemberDays: 120,
        lastReviewAtIso: '2026-09-01T00:00:00.000Z',
        nowMs: now,
      }).eligible,
    ).toBe(true);

    expect(validateReviewInput(5, 'Great coach!').ok).toBe(true);
    expect(validateReviewInput(0, 'Bad').ok).toBe(false);
    expect(canCoachReplyToReview(null)).toBe(true);
    expect(canCoachReplyToReview('Thank you!')).toBe(false);

    const fairRem = evaluateStudentRemovalRefund({
      reason: 'unsafe_sparring',
      monthlyFeeInr: 1500,
      daysRemainingInMonth: 15,
    });
    expect(fairRem.isFairReason).toBe(true);
    expect(fairRem.refundMarkedInr).toBe(0);

    const unfairRem = evaluateStudentRemovalRefund({
      reason: 'coach_preference',
      monthlyFeeInr: 1500,
      daysRemainingInMonth: 15,
    });
    expect(unfairRem.isFairReason).toBe(false);
    expect(unfairRem.refundMarkedInr).toBe(750);

    expect(shouldPauseCoachFromReports(2)).toBe(false);
    expect(shouldPauseCoachFromReports(3)).toBe(true);
  });
});
