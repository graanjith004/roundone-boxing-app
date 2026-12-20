// @vitest-environment happy-dom
import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { PlansScreen } from '../screens/PlansScreen';
import { getPlanStatus, MS_PER_DAY } from '../lib/plan';
import { applyPilotAiTrial } from '../lib/aiTrial';
import { AI_TRIAL_ENDED_MESSAGE, PILOT_FREE_HEADLINE } from '../config/pilot';

afterEach(() => cleanup());

const noop = () => undefined;
const START = '2027-01-02T08:00:00.000Z';

function pilotPlan(daysAfterStart: number, pilotClubMember = false) {
  const now = Date.parse(START) + daysAfterStart * MS_PER_DAY;
  const base = getPlanStatus({ trialStartIso: START, isPro: false, simulateDay31: false, region: 'IN' }, now, 'IN');
  return applyPilotAiTrial(base, { trialStartIso: START, pilotClubMember }, now);
}

describe('Part 1: Plans in pilot mode', () => {
  it('shows "Free during the pilot", days left, the join-a-club button and no prices or buy buttons', () => {
    const { container } = render(
      <PlansScreen planStatus={pilotPlan(4)} region="IN" onUnlockPro={noop} onOpenCoachReview={noop} onOpenClubs={noop} />,
    );
    expect(screen.getByTestId('plans-pilot-headline').textContent).toBe(PILOT_FREE_HEADLINE);
    expect(screen.getByTestId('plans-ai-trial-days-left').textContent).toContain('10 days left');
    expect(screen.getByTestId('plans-join-club-btn').textContent).toContain('Join a club to keep AI tracking');
    const text = container.textContent ?? '';
    expect(text).not.toMatch(/₹\s?\d/);
    expect(text).not.toMatch(/\$\d/);
    expect(screen.queryByTestId('subscribe-pro-btn')).toBeNull();
    expect(screen.queryByTestId('plan-card-pro')).toBeNull();
    expect(screen.queryByTestId('plan-card-coach-review')).toBeNull();
  });

  it('shows the trial-ended message after 14 days', () => {
    render(<PlansScreen planStatus={pilotPlan(15)} region="IN" onUnlockPro={noop} onOpenCoachReview={noop} />);
    expect(screen.getByTestId('plans-ai-trial-ended').textContent).toBe(AI_TRIAL_ENDED_MESSAGE);
  });
});

describe('Part 2: free drills and timer after the trial has ended', () => {
  it('opens Train → Drills and runs the timer for a user whose AI trial ended', async () => {
    const { App } = await import('../App');
    const { createMemoryStoreBackend } = await import('../lib/firestoreStore');
    const { setSubscriptionStatus } = await import('../lib/plan');
    const { fireEvent, act } = await import('@testing-library/react');
    const { vi } = await import('vitest');
    const m = new Map<string, string>();
    const store = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
    const expired = setSubscriptionStatus('expired', store, Date.parse(START), 'IN');
    const user = {
      uid: 'u-expired',
      name: 'Priya',
      email: 'priya@example.com',
      role: 'boxer' as const,
      clubIds: [],
      primaryClubId: null,
      coachShareConsent: null,
      country: 'IN',
      trialStartIso: '2026-10-01T00:00:00.000Z',
      isSubscribed: false,
      ageGroup: 'adult' as const,
      roleChosenAt: '2026-10-01T00:00:00.000Z',
      createdAt: '2026-10-01T00:00:00.000Z',
    };
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    try {
      render(<App initialUser={user} storeBackend={createMemoryStoreBackend()} initialPlanStatus={expired} />);
      fireEvent.click(screen.getByTestId('nav-tab-train'));
      fireEvent.click(screen.getByTestId('train-mode-drills'));
      expect(screen.getByTestId('drills-section')).toBeTruthy();
      expect(screen.getByTestId('drill-card-jab-cross').textContent).toContain('Start timer');
      fireEvent.click(screen.getByTestId('drill-start-timer-jab-cross'));
      expect(screen.getByTestId('timer-clock').textContent).toBe('3:00');
      fireEvent.click(screen.getByTestId('timer-start-btn'));
      act(() => {
        vi.advanceTimersByTime(3000);
      });
      expect(screen.getByTestId('timer-clock').textContent).toBe('2:57');
      expect(screen.getByTestId('timer-phase').textContent).toBe('ROUND 1 OF 3');
    } finally {
      vi.useRealTimers();
    }
  });
});
