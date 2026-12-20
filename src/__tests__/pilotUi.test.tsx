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
