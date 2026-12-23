// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import {
  evaluateAiReviewLimit,
  evaluateClubJoinLimit,
  getOpenClubDrillBlock,
  validateCoachFreeOffer,
} from '../freeTierAndLimits';
import { AiReviewLimitBanner, OpenClubCard } from '../../components/marketplace/OpenClubAndLimitsPanel';

afterEach(() => cleanup());

describe('Marketplace v3 Part 7: Open Club, coach offers, AI review limits & club limits', () => {
  it('rotates 14-day GIF drill blocks from the 30-day plan in order every 14 days', () => {
    const start = '2026-12-01T00:00:00.000Z';
    const day0 = Date.parse('2026-12-01T00:00:00.000Z');
    const day14 = Date.parse('2026-12-15T00:00:00.000Z');
    const day28 = Date.parse('2026-12-29T00:00:00.000Z');

    const b1 = getOpenClubDrillBlock(start, day0);
    expect(b1.clubName).toBe('RoundOne Open Club');
    expect(b1.blockNumber).toBe(1);
    expect(b1.days).toHaveLength(14);
    expect(b1.days[0].day).toBe(1);
    expect(b1.days[13].day).toBe(14);

    const b2 = getOpenClubDrillBlock(start, day14);
    expect(b2.blockNumber).toBe(2);
    expect(b2.days[0].day).toBe(15);
    expect(b2.days[13].day).toBe(28);

    const b3 = getOpenClubDrillBlock(start, day28);
    expect(b3.blockNumber).toBe(3);
    expect(b3.days[0].day).toBe(29);
    expect(b3.days[1].day).toBe(30);
    expect(b3.days[2].day).toBe(1); // wraps cleanly
  });

  it('validates coach offers for free students (1..60 days, first video review free, or none)', () => {
    expect(validateCoachFreeOffer({ type: 'none' }).ok).toBe(true);
    expect(validateCoachFreeOffer({ type: 'first_video_review_free' }).ok).toBe(true);
    expect(validateCoachFreeOffer({ type: 'videos_free_days', freeDays: 14 }).ok).toBe(true);
    expect(validateCoachFreeOffer({ type: 'videos_free_days', freeDays: 0 }).ok).toBe(false);
    expect(validateCoachFreeOffer({ type: 'videos_free_days', freeDays: 61 }).ok).toBe(false);
  });

  it('enforces AI review limits: trial 3/day, Pro 3/day & 60/month, free 0, extra pack 20', () => {
    expect(evaluateAiReviewLimit({ tier: 'trial', usedToday: 2, usedThisMonth: 10 }).canStart).toBe(true);
    expect(evaluateAiReviewLimit({ tier: 'trial', usedToday: 3, usedThisMonth: 10 }).canStart).toBe(false);

    expect(evaluateAiReviewLimit({ tier: 'pro', usedToday: 2, usedThisMonth: 59 }).canStart).toBe(true);
    expect(evaluateAiReviewLimit({ tier: 'pro', usedToday: 3, usedThisMonth: 20 }).canStart).toBe(false);
    expect(evaluateAiReviewLimit({ tier: 'pro', usedToday: 0, usedThisMonth: 60 }).canStart).toBe(false);

    const freeNoPack = evaluateAiReviewLimit({ tier: 'free', usedToday: 0, usedThisMonth: 0 });
    expect(freeNoPack.canStart).toBe(false);
    expect(freeNoPack.extraPackSize).toBe(20);

    const freeWithPack = evaluateAiReviewLimit({
      tier: 'free',
      usedToday: 0,
      usedThisMonth: 0,
      extraPackRemaining: 5,
    });
    expect(freeWithPack.canStart).toBe(true);

    render(<AiReviewLimitBanner status={freeNoPack} />);
    expect(screen.getByTestId('ai-review-limit-reached')).toBeTruthy();
  });

  it('enforces club membership caps (Pro 3, Free Open+1) and max 2 new joins in 30 days', () => {
    const now = Date.parse('2026-12-23T00:00:00.000Z');
    // Free student already in 1 club -> blocked from joining a 2nd
    const freeFull = evaluateClubJoinLimit({
      isPro: false,
      currentClubIds: ['club-1'],
      joinHistoryTimestampsIso: ['2026-11-01T00:00:00.000Z'],
      targetClubId: 'club-2',
      nowMs: now,
    });
    expect(freeFull.allowed).toBe(false);

    // Pro student with 2 clubs and 1 recent join -> allowed to join 3rd
    const proOk = evaluateClubJoinLimit({
      isPro: true,
      currentClubIds: ['club-1', 'club-2'],
      joinHistoryTimestampsIso: ['2026-12-10T00:00:00.000Z'],
      targetClubId: 'club-3',
      nowMs: now,
    });
    expect(proOk.allowed).toBe(true);

    // Pro student with 3 clubs -> blocked from 4th
    const proFull = evaluateClubJoinLimit({
      isPro: true,
      currentClubIds: ['club-1', 'club-2', 'club-3'],
      joinHistoryTimestampsIso: [],
      targetClubId: 'club-4',
      nowMs: now,
    });
    expect(proFull.allowed).toBe(false);

    // Pro student with 2 joins in last 30 days -> blocked from 3rd join in 30 days
    const rateLimited = evaluateClubJoinLimit({
      isPro: true,
      currentClubIds: ['club-1'],
      joinHistoryTimestampsIso: ['2026-12-01T00:00:00.000Z', '2026-12-15T00:00:00.000Z'],
      targetClubId: 'club-2',
      nowMs: now,
    });
    expect(rateLimited.allowed).toBe(false);
    expect(rateLimited.reason).toContain('2 new clubs');

    // OpenClubCard renders Upgrade to Pro + contact coaches
    const block = getOpenClubDrillBlock('2026-12-01T00:00:00.000Z', now);
    render(<OpenClubCard block={block} onUpgradePro={() => undefined} onContactCoaches={() => undefined} />);
    expect(screen.getByTestId('open-club-upgrade-btn').textContent).toContain('Upgrade to Pro');
  });
});
