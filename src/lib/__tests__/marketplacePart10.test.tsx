// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import {
  isEligibleForFoundingCoach,
  resolveCoachPlanSummary,
  sortCoachesForSearch,
} from '../coachPlans';
import { CoachPlanCard } from '../../components/marketplace/CoachPlanCard';

afterEach(() => cleanup());

describe('Marketplace v3 Part 10: Coach plans (PAYG, Founding Coaches & Club Pro)', () => {
  it('defaults to Pay as you go (₹0/mo, 30% on bookings) and grants Founding Coach status to first 50 approved coaches', () => {
    const payg = resolveCoachPlanSummary({
      approvalOrderIndex: 51,
      approvedAtIso: '2026-12-01T00:00:00.000Z',
      completedBookingsThisMonth: [{ coachPrice: 350 }, { coachPrice: 200 }],
      nowMs: Date.parse('2026-12-23T00:00:00.000Z'),
    });
    expect(payg.tier).toBe('pay_as_you_go');
    expect(payg.monthlyPriceInr).toBe(0);
    expect(payg.platformFeePercent).toBe(30);
    expect(payg.isFoundingCoach).toBe(false);
    expect(payg.previewEarningsThisMonthInr).toBe(550);

    expect(isEligibleForFoundingCoach(1)).toBe(true);
    expect(isEligibleForFoundingCoach(50)).toBe(true);
    expect(isEligibleForFoundingCoach(51)).toBe(false);

    const founding = resolveCoachPlanSummary({
      approvalOrderIndex: 12,
      approvedAtIso: '2026-12-01T00:00:00.000Z',
      completedBookingsThisMonth: [{ coachPrice: 700 }],
      nowMs: Date.parse('2026-12-23T00:00:00.000Z'),
    });
    expect(founding.tier).toBe('founding_club_pro');
    expect(founding.isFoundingCoach).toBe(true);
    expect(founding.hasClubProFeatures).toBe(true);
    expect(founding.freePeriodEndsAtIso).toBe('2027-12-01T00:00:00.000Z');
    expect(founding.previewEarningsThisMonthInr).toBe(700);

    render(<CoachPlanCard summary={founding} />);
    expect(screen.getByTestId('coach-plan-founding-badge').textContent).toContain('Founding Coach');
    expect(screen.getByTestId('coach-preview-earnings').textContent).toContain('₹700');
    expect(screen.getByTestId('coach-plan-free-ends')).toBeTruthy();
  });

  it('ranks Founding Coaches higher in search and excludes hidden/paused coaches', () => {
    const sorted = sortCoachesForSearch([
      { coachUid: 'c1', displayName: 'Regular Top', isFoundingCoach: false, averageRating: 5.0 },
      { coachUid: 'c2', displayName: 'Founding Coach', isFoundingCoach: true, averageRating: 4.5 },
      { coachUid: 'c3', displayName: 'Hidden Coach', isFoundingCoach: true, hiddenFromSearch: true },
      { coachUid: 'c4', displayName: 'Paused Coach', isFoundingCoach: false, pausedForReview: true },
    ]);
    expect(sorted.map((c) => c.coachUid)).toEqual(['c2', 'c1']);
  });
});
