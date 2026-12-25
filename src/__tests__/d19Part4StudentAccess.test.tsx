// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { resolveStudentAccess } from '../lib/studentAccess';
import { LIMITLESS_BOXING_CLUB_ID } from '../data/clubs';
import { MS_PER_DAY } from '../lib/plan';
import { TrainScreen } from '../screens/TrainScreen';
import { HomeScreen } from '../screens/HomeScreen';

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

const START_MS = Date.parse('2026-12-22T00:00:00.000Z');
const START_ISO = new Date(START_MS).toISOString();

describe('d19 Part 4: 14-day Limitless Boxing coach access & unified student access table', () => {
  it('enforces the access table on Day 1, Day 14, and Day 15', () => {
    // Day 1 (right after sign-in)
    const day1 = resolveStudentAccess(
      {
        trialStartIso: START_ISO,
        isSubscribed: false,
        activeApprovedClubId: null,
        pilotMode: true,
      },
      START_MS + 60_000,
    );
    expect(day1.tier).toBe('trial');
    expect(day1.canWatchCoachVideos).toBe(true);
    expect(day1.canWatchGifPlan).toBe(true);
    expect(day1.canUseTrainWithAi).toBe(true);
    expect(day1.coachVideoClubId).toBe(LIMITLESS_BOXING_CLUB_ID);
    expect(day1.trialDaysLeft).toBe(14);
    expect(day1.limitlessAccessBanner).toBe('Limitless Boxing coach access: 14 days left');

    // Day 14 (13 days and 12 hours elapsed -> 1 day left)
    const day14 = resolveStudentAccess(
      {
        trialStartIso: START_ISO,
        isSubscribed: false,
        activeApprovedClubId: null,
        pilotMode: true,
      },
      START_MS + 13.5 * MS_PER_DAY,
    );
    expect(day14.tier).toBe('trial');
    expect(day14.canWatchCoachVideos).toBe(true);
    expect(day14.canUseTrainWithAi).toBe(true);
    expect(day14.coachVideoClubId).toBe(LIMITLESS_BOXING_CLUB_ID);
    expect(day14.trialDaysLeft).toBe(1);
    expect(day14.limitlessAccessBanner).toBe('Limitless Boxing coach access: 1 day left');

    // Day 15 (14 days + 1 minute elapsed -> expired, not subscribed)
    const day15 = resolveStudentAccess(
      {
        trialStartIso: START_ISO,
        isSubscribed: false,
        activeApprovedClubId: null,
        pilotMode: true,
      },
      START_MS + 14 * MS_PER_DAY + 60_000,
    );
    expect(day15.tier).toBe('expired');
    expect(day15.canWatchCoachVideos).toBe(false);
    expect(day15.canWatchGifPlan).toBe(true);
    expect(day15.canUseTrainWithAi).toBe(false);
    expect(day15.coachVideoClubId).toBeNull();
    expect(day15.trialDaysLeft).toBe(0);
    expect(day15.limitlessAccessBanner).toBeNull();
    expect(day15.hiddenAiRecoveryMessage).toBeTruthy();
    // PILOT_MODE: no prices or currency symbols
    expect(day15.hiddenAiRecoveryMessage).not.toMatch(/₹|\$|£|buy|subscribe/i);
  });

  it('gives club members their own club videos and subscribed students Pro access after day 14', () => {
    const memberDay30 = resolveStudentAccess(
      {
        trialStartIso: START_ISO,
        isSubscribed: false,
        activeApprovedClubId: 'club-adyar-1',
        pilotMode: true,
      },
      START_MS + 30 * MS_PER_DAY,
    );
    expect(memberDay30.tier).toBe('club_member');
    expect(memberDay30.canWatchCoachVideos).toBe(true);
    expect(memberDay30.canUseTrainWithAi).toBe(true);
    expect(memberDay30.coachVideoClubId).toBe('club-adyar-1');
    expect(memberDay30.isLimitlessTrialAccess).toBe(false);

    const proDay30 = resolveStudentAccess(
      {
        trialStartIso: START_ISO,
        isSubscribed: true,
        activeApprovedClubId: null,
        pilotMode: true,
      },
      START_MS + 30 * MS_PER_DAY,
    );
    expect(proDay30.tier).toBe('subscribed');
    expect(proDay30.canWatchCoachVideos).toBe(true);
    expect(proDay30.canUseTrainWithAi).toBe(true);
    expect(proDay30.coachVideoClubId).toBe(LIMITLESS_BOXING_CLUB_ID);
  });

  it('does not shorten legacy pre-cutover users with a 30-day India trial', () => {
    const legacyStart = Date.parse('2026-12-10T00:00:00.000Z');
    const day20 = resolveStudentAccess(
      {
        trialStartIso: new Date(legacyStart).toISOString(),
        region: 'IN',
        isSubscribed: false,
        activeApprovedClubId: null,
      },
      legacyStart + 20 * MS_PER_DAY,
    );
    expect(day20.tier).toBe('trial');
    expect(day20.canWatchCoachVideos).toBe(true);
    expect(day20.canUseTrainWithAi).toBe(true);
    expect(day20.trialDaysLeft).toBe(10);
  });

  it('shows Limitless trial banner on Day 1 and hides Train with AI tab & button on Day 15 (no price in PILOT_MODE)', () => {
    const day1 = resolveStudentAccess(
      {
        trialStartIso: START_ISO,
        isSubscribed: false,
        activeApprovedClubId: null,
        pilotMode: true,
      },
      START_MS + 60_000,
    );
    const { rerender } = render(
      <TrainScreen
        onFinishLiveRound={() => undefined}
        studentAccess={day1}
        onOpenClubs={() => undefined}
      />,
    );
    expect(screen.getByTestId('limitless-trial-banner').textContent).toBe(
      'Limitless Boxing coach access: 14 days left',
    );
    expect(screen.getByTestId('train-mode-live')).toBeTruthy();
    expect(screen.queryByTestId('train-ai-hidden-card')).toBeNull();

    const day15 = resolveStudentAccess(
      {
        trialStartIso: START_ISO,
        isSubscribed: false,
        activeApprovedClubId: null,
        pilotMode: true,
      },
      START_MS + 15 * MS_PER_DAY,
    );
    rerender(
      <TrainScreen
        onFinishLiveRound={() => undefined}
        studentAccess={day15}
        onOpenClubs={() => undefined}
      />,
    );
    expect(screen.queryByTestId('limitless-trial-banner')).toBeNull();
    expect(screen.queryByTestId('train-mode-live')).toBeNull();
    expect(screen.getByTestId('train-ai-hidden-card')).toBeTruthy();
    expect(screen.getByTestId('train-ai-hidden-card').textContent).not.toMatch(/₹|\$|buy/i);

    cleanup();
    render(
      <HomeScreen
        userName="Asha"
        onStartTraining={() => undefined}
        onOpenClubs={() => undefined}
        onOpenLiveBox={() => undefined}
        studentAccess={day15}
      />,
    );
    expect(screen.queryByTestId('home-live-box-btn')).toBeNull();
    expect(screen.getByTestId('home-ai-hidden-card')).toBeTruthy();
  });
});
