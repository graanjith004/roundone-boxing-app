// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { buildMarketplacePlansView, evaluateIndiaInPersonCheck } from '../regionPricing';
import { MarketplacePlansPanel } from '../../components/marketplace/MarketplacePlansPanel';
import {
  COACH_PLAN_CONFIG,
  COACH_SHARE_RATIO,
  PLATFORM_SHARE_RATIO,
  REGIONAL_PRO_PRICING,
} from '../../config/marketplace';
import {
  CLUB_PLAN_PRICE_MONTHLY_INR,
  COACH_REVENUE_SHARE,
  PLATFORM_REVENUE_SHARE,
  PRO_TRIAL_PRICE_INR,
  getPrices,
} from '../../config/pricing';

afterEach(() => cleanup());

describe('Marketplace v3 Part 6: Region pricing & India in-person check', () => {
  it('returns exact regional Pro pricing in yearly-first order with per-month prices', () => {
    const inView = buildMarketplacePlansView('IN');
    expect(inView.tiers.map((t) => t.interval)).toEqual([
      'yearly',
      'six_months',
      'three_months',
      'monthly',
    ]);
    expect(inView.tiers.map((t) => t.totalPrice)).toEqual([1999, 1199, 649, 249]);
    expect(inView.tiers[0].badgeEn).toBe('Best value: 4 months free');
    expect(inView.outsideIndiaFreeTrialLabel).toBeNull();

    const highView = buildMarketplacePlansView('US');
    expect(highView.region).toBe('HIGH');
    expect(highView.tiers.map((t) => t.totalPrice)).toEqual([59.99, 34.99, 19.99, 9.99]);
    expect(highView.outsideIndiaFreeTrialLabel).toBe('Free 14-day trial');

    const lowView = buildMarketplacePlansView('BR');
    expect(lowView.region).toBe('LOW');
    expect(lowView.tiers.map((t) => t.totalPrice)).toEqual([29.99, 13.99, 7.99, 3.99]);
    expect(lowView.outsideIndiaFreeTrialLabel).toBe('Free 14-day trial');

    // Single source of truth: marketplace.ts and pricing.ts must never disagree
    expect(REGIONAL_PRO_PRICING.IN.introFirst30DaysPrice).toBe(PRO_TRIAL_PRICE_INR);
    expect(REGIONAL_PRO_PRICING.IN.trialDays).toBe(getPrices('IN').trialDays);
    expect(COACH_SHARE_RATIO).toBe(COACH_REVENUE_SHARE);
    expect(PLATFORM_SHARE_RATIO).toBe(PLATFORM_REVENUE_SHARE);
    expect(COACH_PLAN_CONFIG.clubPro.monthlyInr).toBe(CLUB_PLAN_PRICE_MONTHLY_INR);
  });

  it('blocks in-person sparring when student cannot attend in India and explains online services', () => {
    const denied = evaluateIndiaInPersonCheck({
      countryCode: 'US',
      canAttendInPerson: false,
      clubName: 'Limitless Boxing',
      clubCity: 'Chennai',
      dateLabel: '28 Dec 2026',
    });
    expect(denied.allowed).toBe(false);
    expect(denied.countryQuestion).toBe('Which country are you in?');
    expect(denied.attendanceQuestion).toContain('Limitless Boxing, Chennai, India on 28 Dec 2026');
    expect(denied.blockedMessage).toContain('Online services');

    const ok = evaluateIndiaInPersonCheck({
      countryCode: 'IN',
      canAttendInPerson: true,
      clubName: 'Limitless Boxing',
      clubCity: 'Chennai',
      dateLabel: '28 Dec 2026',
    });
    expect(ok.allowed).toBe(true);
    expect(ok.blockedMessage).toBeNull();
  });

  it('shows preview label instead of buy buttons in pilot mode', () => {
    render(<MarketplacePlansPanel region="HIGH" pilotMode={true} />);
    expect(screen.getByTestId('plans-preview-no-payment-label').textContent).toContain(
      'Preview: no payment is taken',
    );
    expect(screen.getByTestId('pro-tier-badge-yearly').textContent).toContain(
      'Best value: 4 months free',
    );
    expect(screen.getByTestId('outside-india-trial-badge').textContent).toContain(
      'Free 14-day trial',
    );
    expect(screen.queryByTestId('select-pro-tier-yearly')).toBeNull();
  });
});
