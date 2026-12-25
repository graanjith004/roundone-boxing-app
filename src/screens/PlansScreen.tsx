import React, { useState } from 'react';
import { Check, Crown, ShieldCheck, Sparkles, UserCheck, ArrowRight, Info, Lock, AlertTriangle } from 'lucide-react';
import {
  BILLING_PREVIEW_MESSAGE,
  FREE_FOREVER_FEATURES,
  MAX_MONTHLY_AI_REVIEWS,
  PlanStatus,
  computeTrialEndDate,
  formatBillingDate,
} from '../lib/plan';
import { getFeatureFlags } from '../lib/featureAccess';
import { AI_FEATURE_NAMES } from '../lib/i18n';
import {
  PRO_TRIAL_PRICE_INR,
  PricingRegion,
  formatPrice,
  getPrices,
  priceForUser,
} from '../config/pricing';
import {
  AI_TRIAL_ENDED_MESSAGE,
  PILOT_FREE_FOR_EVERYONE,
  PILOT_FREE_HEADLINE,
  PILOT_JOIN_CLUB_CTA,
  PILOT_MODE,
} from '../config/pilot';
import { MarketplacePlansPanel } from '../components/marketplace/MarketplacePlansPanel';

interface PlansScreenProps {
  planStatus: PlanStatus;
  region?: PricingRegion;
  aiReviewsRemaining?: number;
  creditUsedThisMonth?: boolean;
  accessBlockedMessage?: string | null;
  isAdmin?: boolean;
  pilotMode?: boolean;
  /** When true in pilot mode, displays regional Pro plan tiers with the preview label. */
  showMarketplacePreview?: boolean;
  hasUsedProTrial?: boolean;
  onStartProTrial?: () => Promise<void> | void;
  onCancelPro?: () => Promise<void> | void;
  onUnlockPro: () => void;
  onDeactivatePro?: () => void;
  onOpenCoachReview: () => void;
  /** Pilot: opens Clubs ("Join a club to keep AI tracking"). */
  onOpenClubs?: () => void;
}

type BillingCycle = 'monthly' | 'yearly';

export const PlansScreen: React.FC<PlansScreenProps> = ({
  planStatus,
  region,
  aiReviewsRemaining = MAX_MONTHLY_AI_REVIEWS,
  creditUsedThisMonth = false,
  accessBlockedMessage,
  isAdmin = false,
  pilotMode = PILOT_MODE,
  showMarketplacePreview = false,
  hasUsedProTrial = false,
  onStartProTrial,
  onCancelPro,
  onUnlockPro,
  onDeactivatePro,
  onOpenCoachReview,
  onOpenClubs,
}) => {
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('monthly');
  const [noticeShown, setNoticeShown] = useState(false);
  const [trialBusy, setTrialBusy] = useState(false);
  const [trialError, setTrialError] = useState<string | null>(null);

  const features = getFeatureFlags(planStatus);
  const effectiveRegion: PricingRegion = region ?? planStatus.region ?? 'IN';
  const isIndia = effectiveRegion === 'IN';
  const prices = getPrices(effectiveRegion);
  const freeLabel = formatPrice(0, effectiveRegion);
  const monthlyLabel = formatPrice(prices.subscriptionMonthly, effectiveRegion);
  const yearlyLabel = formatPrice(prices.subscriptionYearly, effectiveRegion);
  const creditLabel = formatPrice(prices.monthlyCoachCredit, effectiveRegion);
  const trialPriceLabel = formatPrice(prices.trialPrice || PRO_TRIAL_PRICE_INR, effectiveRegion);

  const future30DateLabel = formatBillingDate(computeTrialEndDate(Date.now(), prices.trialDays));
  const activeTrialEndDateLabel = planStatus.trialEndsAt
    ? formatBillingDate(planStatus.trialEndsAt)
    : future30DateLabel;

  const isOnTrial = !planStatus.isPro && planStatus.daysLeft > 0;
  const trialAlreadyUsed = hasUsedProTrial || Boolean(planStatus.trialStartIso);

  const tipWithCredit = priceForUser({
    item: 'coach_tip',
    region: effectiveRegion,
    isSubscriber: true,
    creditUsedThisMonth: false,
  });
  const reviewWithCredit = priceForUser({
    item: 'video_review',
    region: effectiveRegion,
    isSubscriber: true,
    creditUsedThisMonth: false,
  });

  const handleSubscribe = () => {
    if (!isAdmin) return;
    setNoticeShown(true);
    onUnlockPro();
  };

  const handleStartProTrial = async () => {
    if (!onStartProTrial) return;
    setTrialError(null);
    setTrialBusy(true);
    try {
      await onStartProTrial();
      setNoticeShown(true);
    } catch (err) {
      setTrialError(err instanceof Error ? err.message : 'Could not start Pro trial.');
    } finally {
      setTrialBusy(false);
    }
  };

  const handleCancelPro = async () => {
    setTrialError(null);
    setNoticeShown(false);
    if (onCancelPro) {
      await onCancelPro();
    } else if (onDeactivatePro) {
      onDeactivatePro();
    }
  };

  if (pilotMode) {
    const aiUnlocked = planStatus.aiTrackingUnlocked;
    const keptByClub = planStatus.grantedByClubPlan === true;
    return (
      <div
        data-testid="plans-beta-screen"
        style={{ padding: '12px 16px 144px 16px', maxWidth: '480px', margin: '0 auto' }}
      >
        <div style={{ marginBottom: '14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
            <Sparkles size={20} color="#34c759" />
            <h1 data-testid="plans-pilot-headline" style={{ fontSize: '24px', fontWeight: 900, margin: 0 }}>
              {PILOT_FREE_HEADLINE}
            </h1>
          </div>
          <p style={{ margin: 0, fontSize: '13px', color: '#8e8e93', lineHeight: 1.45 }}>
            RoundOne sells nothing during the pilot. Club fees are paid straight to your coach.
          </p>
        </div>

        <div
          data-testid="plans-ai-trial-status"
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: '8px',
            backgroundColor: aiUnlocked ? '#102418' : '#2b1414',
            border: aiUnlocked ? '1px solid #1f5133' : '1px solid #632222',
            color: aiUnlocked ? '#a7f3d0' : '#ffb3b0',
            borderRadius: '12px',
            padding: '12px 14px',
            marginBottom: '14px',
            fontSize: '13px',
            fontWeight: 700,
            lineHeight: 1.45,
          }}
        >
          <Info size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
          <div>
            {keptByClub ? (
              <span>AI tracking is on while you are in your pilot club.</span>
            ) : aiUnlocked ? (
              <span data-testid="plans-ai-trial-days-left">
                AI tracking trial: {planStatus.daysLeft} {planStatus.daysLeft === 1 ? 'day' : 'days'} left
              </span>
            ) : (
              <span data-testid="plans-ai-trial-ended">{AI_TRIAL_ENDED_MESSAGE}</span>
            )}
          </div>
        </div>

        {accessBlockedMessage && !features.allSessionsUnlocked && (
          <div
            data-testid="plans-access-blocked-notice"
            role="alert"
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: '8px',
              backgroundColor: '#2b1414',
              border: '1px solid #632222',
              borderRadius: '12px',
              padding: '10px 14px',
              marginBottom: '14px',
              fontSize: '12px',
              color: '#ffb3b0',
              lineHeight: 1.45,
            }}
          >
            <Lock size={15} color="#ff453a" style={{ flexShrink: 0, marginTop: '2px' }} />
            <span>{accessBlockedMessage}</span>
          </div>
        )}

        {showMarketplacePreview && (
          <MarketplacePlansPanel region={effectiveRegion} pilotMode={pilotMode} />
        )}

        <section
          data-testid="plan-card-free"
          style={{
            backgroundColor: '#131317',
            border: '1px solid #23232c',
            borderRadius: '16px',
            padding: '18px 16px',
            marginBottom: '14px',
          }}
        >
          <h2 style={{ fontSize: '18px', fontWeight: 900, margin: '0 0 6px 0' }}>
            Free for everyone
          </h2>
          <p style={{ margin: 0, marginBottom: '12px', fontSize: '12px', color: '#a1a1aa', lineHeight: 1.45 }}>
            Camera AI scoring is free for 14 days from your first sign-in. Camera video never leaves your phone.
          </p>
          <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            {PILOT_FREE_FOR_EVERYONE.map((label) => (
              <li
                key={label}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  fontSize: '12px',
                  color: '#d1d1d6',
                }}
              >
                <Check size={14} color="#34c759" style={{ flexShrink: 0 }} />
                <span>{label}</span>
              </li>
            ))}
          </ul>
        </section>

        {onOpenClubs && (
          <button
            type="button"
            onClick={onOpenClubs}
            data-testid="plans-join-club-btn"
            className="touch-target"
            style={{
              width: '100%',
              minHeight: '48px',
              backgroundColor: '#34c759',
              border: 'none',
              borderRadius: '12px',
              color: '#0a0a0c',
              fontSize: '14px',
              fontWeight: 900,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              marginBottom: '10px',
            }}
          >
            {PILOT_JOIN_CLUB_CTA} <ArrowRight size={16} />
          </button>
        )}
        {!onOpenClubs && (
          <p data-testid="plans-join-club-text" style={{ fontSize: '13px', color: '#a7f3d0', fontWeight: 800, margin: '0 0 10px 0' }}>
            {PILOT_JOIN_CLUB_CTA}
          </p>
        )}

        <button
          type="button"
          onClick={onOpenCoachReview}
          data-testid="open-coach-review-btn"
          className="touch-target"
          style={{
            width: '100%',
            minHeight: '48px',
            backgroundColor: '#1c1c28',
            border: '1px solid #3a3a5e',
            borderRadius: '12px',
            color: '#fff',
            fontSize: '14px',
            fontWeight: 800,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
          }}
        >
          Meet Our Coaches <ArrowRight size={16} />
        </button>
      </div>
    );
  }

  return (
    <div style={{ padding: '12px 16px 144px 16px', maxWidth: '480px', margin: '0 auto' }}>
      {/* Header */}
      <div style={{ marginBottom: '14px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
          <Crown size={20} color="#ffb800" />
          <h1 style={{ fontSize: '24px', fontWeight: 900, margin: 0 }}>
            PLANS &amp; <span style={{ color: '#ff3b30' }}>PRICING</span>
          </h1>
        </div>
        <p style={{ margin: 0, fontSize: '13px', color: '#8e8e93' }}>
          {isIndia
            ? `Try RoundOne Pro for ${trialPriceLabel} for ${prices.trialDays} days, then ${monthlyLabel}/month for all programs, one home club, ${creditLabel} monthly coach credit, and ${AI_FEATURE_NAMES.en.featureName}.`
            : `Start with a ${prices.trialDays}-day free trial of ${AI_FEATURE_NAMES.en.featureName}, then subscribe for all programs, one home club, and a monthly coach credit.`}
        </p>
      </div>

      {/* Billing Preview Banner */}
      <div
        data-testid="billing-preview-banner"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          backgroundColor: '#1a2216',
          border: '1px solid #2b4a26',
          color: '#a7f3d0',
          borderRadius: '10px',
          padding: '8px 12px',
          marginBottom: '12px',
          fontSize: '12px',
          fontWeight: 700,
        }}
      >
        <Info size={15} style={{ flexShrink: 0 }} />
        <span>{BILLING_PREVIEW_MESSAGE}</span>
      </div>

      {/* 3-day-before-expiry Trial Warning Banner (India) */}
      {isIndia && isOnTrial && planStatus.trialEndingSoon && (
        <div
          data-testid="pro-trial-ending-banner"
          role="status"
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: '8px',
            backgroundColor: '#2a1f0d',
            border: '1px solid #d97706',
            color: '#fde68a',
            borderRadius: '12px',
            padding: '10px 14px',
            marginBottom: '12px',
            fontSize: '12px',
            fontWeight: 700,
            lineHeight: 1.45,
          }}
        >
          <AlertTriangle size={15} color="#fbbf24" style={{ flexShrink: 0, marginTop: '2px' }} />
          <span>
            Your ₹1 Pro trial ends on {activeTrialEndDateLabel}. {monthlyLabel} will be charged then.
          </span>
        </div>
      )}

      {/* Access Blocked Notice */}
      {accessBlockedMessage && !features.allSessionsUnlocked && (
        <div
          data-testid="plans-access-blocked-notice"
          role="alert"
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: '8px',
            backgroundColor: '#2b1414',
            border: '1px solid #632222',
            borderRadius: '12px',
            padding: '10px 14px',
            marginBottom: '14px',
            fontSize: '12px',
            color: '#ffb3b0',
            lineHeight: 1.45,
          }}
        >
          <Lock size={15} color="#ff453a" style={{ flexShrink: 0, marginTop: '2px' }} />
          <span>{accessBlockedMessage}</span>
        </div>
      )}

      {/* Current Plan Status Pill */}
      <div
        data-testid="plans-current-status"
        style={{
          backgroundColor: planStatus.isPro
            ? '#0d2818'
            : isOnTrial
              ? '#2a1f0d'
              : '#1b1b24',
          border: `1px solid ${
            planStatus.isPro
              ? '#1e4a2b'
              : isOnTrial
                ? '#5a4318'
                : '#2f2f3d'
          }`,
          borderRadius: '12px',
          padding: '12px 14px',
          marginBottom: '16px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '8px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Sparkles
              size={16}
              color={
                planStatus.isPro
                  ? '#34c759'
                  : isOnTrial
                    ? '#ffb340'
                    : '#9ca3af'
              }
            />
            <span
              style={{
                fontSize: '13px',
                fontWeight: 800,
                color: planStatus.isPro
                  ? '#34c759'
                  : isOnTrial
                    ? '#ffb340'
                    : '#e4e4e7',
              }}
            >
              {planStatus.isPro
                ? 'RoundOne Pro · Active'
                : isOnTrial
                  ? isIndia
                    ? `Pro trial: ${planStatus.daysLeft} days left. ${monthlyLabel}/month from ${activeTrialEndDateLabel}.`
                    : `Free trial: ${planStatus.daysLeft} days left (of ${prices.trialDays})`
                  : isIndia
                    ? 'Free Plan · Session 1 Free'
                    : 'Trial Expired · Session 1 Free'}
            </span>
          </div>
          {isOnTrial && (onCancelPro || onDeactivatePro) && (
            <button
              type="button"
              onClick={handleCancelPro}
              data-testid="cancel-pro-trial-link"
              style={{
                background: 'none',
                border: 'none',
                color: '#fca5a5',
                fontSize: '12px',
                fontWeight: 800,
                textDecoration: 'underline',
                cursor: 'pointer',
                padding: '2px 4px',
              }}
            >
              Cancel
            </button>
          )}
        </div>
        <div
          data-testid="plans-feature-flags"
          style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', fontSize: '11px', fontWeight: 700 }}
        >
          <span
            data-testid="plans-ai-reviews-remaining"
            style={{
              padding: '2px 8px',
              borderRadius: '999px',
              backgroundColor: features.allSessionsUnlocked ? '#12331f' : '#331515',
              color: features.allSessionsUnlocked ? '#34c759' : '#ff8a84',
            }}
          >
            AI reviews left this month: {aiReviewsRemaining}
          </span>
          <span
            style={{
              padding: '2px 8px',
              borderRadius: '999px',
              backgroundColor: '#12331f',
              color: '#34c759',
            }}
          >
            Clubs: Join any club anytime
          </span>
          <span
            style={{
              padding: '2px 8px',
              borderRadius: '999px',
              backgroundColor: features.coachCreditEligible ? '#12331f' : '#2a1f0d',
              color: features.coachCreditEligible ? '#34c759' : '#ffb800',
            }}
          >
            Coach Credit: {features.coachCreditEligible ? (creditUsedThisMonth ? 'Used this month' : `${creditLabel}/mo`) : 'Pro members'}
          </span>
        </div>
      </div>

      {/* 1. RoundOne Pro Card (Headline card first for India) */}
      <section
        data-testid="plan-card-pro"
        style={{
          background: 'linear-gradient(155deg, #1b1417 0%, #131319 100%)',
          border: '2px solid #ff3b30',
          borderRadius: '16px',
          padding: '18px 16px',
          marginBottom: '14px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', marginBottom: '10px' }}>
          <div>
            <span
              data-testid="plans-trial-badge"
              style={{
                display: 'inline-block',
                fontSize: '10px',
                fontWeight: 800,
                letterSpacing: '0.06em',
                color: '#ff9500',
                backgroundColor: '#2a1f0d',
                border: '1px solid #5a4318',
                borderRadius: '6px',
                padding: '2px 7px',
                marginBottom: '6px',
              }}
            >
              {isIndia
                ? billingCycle === 'monthly'
                  ? `₹${PRO_TRIAL_PRICE_INR} FOR ${prices.trialDays} DAYS`
                  : 'YEARLY PLAN'
                : `${prices.trialDays}-DAY FREE TRIAL`}
            </span>
            <h2 style={{ fontSize: '20px', fontWeight: 900, margin: 0 }}>
              {isIndia && billingCycle === 'monthly'
                ? '₹1 for 30 days of Pro'
                : 'RoundOne Pro'}
            </h2>
            {isIndia && billingCycle === 'monthly' && (
              <p
                data-testid="plans-india-trial-subline"
                style={{ margin: '6px 0 0 0', fontSize: '12px', color: '#d1d1d6', lineHeight: 1.45 }}
              >
                Then {monthlyLabel}/month. Cancel any time before {future30DateLabel} and you will not be charged {monthlyLabel}.
              </p>
            )}
            {isIndia && billingCycle === 'yearly' && (
              <p style={{ margin: '6px 0 0 0', fontSize: '12px', color: '#d1d1d6', lineHeight: 1.45 }}>
                Straight yearly plan ({yearlyLabel}/year). No ₹1 trial on yearly.
              </p>
            )}
          </div>
          <div style={{ textAlign: 'right' }}>
            <div data-testid="plans-active-price" style={{ fontSize: '26px', fontWeight: 900, lineHeight: 1, color: '#fff' }}>
              {billingCycle === 'monthly'
                ? isIndia
                  ? trialPriceLabel
                  : monthlyLabel
                : yearlyLabel}
            </div>
            <div style={{ fontSize: '11px', color: '#a1a1aa', marginTop: '2px' }}>
              {billingCycle === 'monthly'
                ? isIndia
                  ? `for 30 days, then ${monthlyLabel}/mo`
                  : 'per month'
                : 'per year'}
            </div>
          </div>
        </div>

        {/* Billing Cycle Toggle showing both regional prices */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '8px',
            marginBottom: '14px',
          }}
        >
          <button
            type="button"
            onClick={() => setBillingCycle('monthly')}
            data-testid="billing-monthly"
            style={{
              minHeight: '44px',
              padding: '8px 10px',
              borderRadius: '10px',
              border: billingCycle === 'monthly' ? '1px solid #ff3b30' : '1px solid #2e2e3a',
              backgroundColor: billingCycle === 'monthly' ? '#2c1414' : '#181822',
              color: billingCycle === 'monthly' ? '#fff' : '#a1a1aa',
              fontSize: '13px',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            {isIndia ? `₹1 trial · ${monthlyLabel}/mo` : `${monthlyLabel} / month`}
          </button>
          <button
            type="button"
            onClick={() => setBillingCycle('yearly')}
            data-testid="billing-yearly"
            style={{
              minHeight: '44px',
              padding: '8px 10px',
              borderRadius: '10px',
              border: billingCycle === 'yearly' ? '1px solid #ff3b30' : '1px solid #2e2e3a',
              backgroundColor: billingCycle === 'yearly' ? '#2c1414' : '#181822',
              color: billingCycle === 'yearly' ? '#fff' : '#a1a1aa',
              fontSize: '13px',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            {yearlyLabel}/year
          </button>
        </div>

        <ul style={{ listStyle: 'none', padding: 0, margin: '0 0 14px 0', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {[
            'All boxing programs and sessions unlocked',
            `${AI_FEATURE_NAMES.en.featureName}: live camera pose tracking & form score`,
            `Up to ${MAX_MONTHLY_AI_REVIEWS} AI round reviews per month`,
            'One home boxing club included',
            `${creditLabel} monthly coach credit (1 coach item/month, no rollover)`,
            'On-device only — camera video never leaves your phone',
          ].map((line) => (
            <li key={line} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: '#e4e4e7' }}>
              <Check size={15} color="#ff3b30" style={{ flexShrink: 0 }} />
              <span>{line}</span>
            </li>
          ))}
        </ul>

        {trialError && (
          <div
            role="alert"
            data-testid="pro-trial-error"
            style={{
              marginBottom: '10px',
              padding: '8px 12px',
              borderRadius: '10px',
              backgroundColor: '#2b1414',
              border: '1px solid #632222',
              color: '#ffb3b0',
              fontSize: '12px',
              fontWeight: 700,
            }}
          >
            {trialError}
          </div>
        )}

        {/* Primary CTA: India ₹1 trial button (works for any user in preview mode) */}
        {isIndia && billingCycle === 'monthly' && !planStatus.isPro && !isOnTrial && (
          <button
            type="button"
            onClick={handleStartProTrial}
            disabled={trialBusy || (trialAlreadyUsed && !isAdmin)}
            data-testid="start-pro-trial-btn"
            className="touch-target"
            style={{
              width: '100%',
              minHeight: '48px',
              backgroundColor: trialAlreadyUsed && !isAdmin ? '#2e2e3a' : '#ff3b30',
              color: '#fff',
              border: 'none',
              borderRadius: '12px',
              fontSize: '15px',
              fontWeight: 900,
              cursor: trialBusy || (trialAlreadyUsed && !isAdmin) ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              marginBottom: '10px',
            }}
          >
            <Crown size={18} />
            {trialBusy
              ? 'Starting Pro trial...'
              : trialAlreadyUsed && !isAdmin
                ? '₹1 Pro trial already used'
                : 'Start Pro for ₹1'}
          </button>
        )}

        {isAdmin ? (
          <>
            <button
              type="button"
              onClick={handleSubscribe}
              data-testid="subscribe-pro-btn"
              className="touch-target"
              style={{
                width: '100%',
                minHeight: '48px',
                backgroundColor: planStatus.isPro ? '#1a3824' : '#2557ff',
                color: '#fff',
                border: planStatus.isPro ? '1px solid #34c759' : 'none',
                borderRadius: '12px',
                fontSize: '14px',
                fontWeight: 900,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
              }}
            >
              <Crown size={18} />
              {planStatus.isPro
                ? 'Pro Active (Admin Preview)'
                : `Mark Pro Active (Admin Preview) — ${billingCycle === 'monthly' ? `${monthlyLabel}/mo` : `${yearlyLabel}/yr`}`}
            </button>

            {(noticeShown || planStatus.isPro) && (
              <div
                data-testid="billing-preview-notice"
                style={{
                  marginTop: '10px',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '8px',
                  backgroundColor: '#1a2216',
                  border: '1px solid #2b4a26',
                  color: '#a7f3d0',
                  borderRadius: '10px',
                  padding: '10px 12px',
                  fontSize: '12px',
                  fontWeight: 700,
                }}
              >
                <Info size={16} style={{ flexShrink: 0, marginTop: '1px' }} />
                <span>{BILLING_PREVIEW_MESSAGE}.</span>
              </div>
            )}

            {(planStatus.isPro || isOnTrial) && (onCancelPro || onDeactivatePro) && (
              <button
                type="button"
                onClick={handleCancelPro}
                data-testid="cancel-pro-btn"
                style={{
                  marginTop: '10px',
                  width: '100%',
                  minHeight: '42px',
                  backgroundColor: '#181822',
                  border: '1px solid #3a3a4c',
                  borderRadius: '10px',
                  color: '#a1a1aa',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Cancel Subscription
              </button>
            )}
          </>
        ) : (
          <div
            data-testid="billing-preview-notice"
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: '8px',
              backgroundColor: '#1a2216',
              border: '1px solid #2b4a26',
              color: '#a7f3d0',
              borderRadius: '10px',
              padding: '10px 12px',
              fontSize: '12px',
              fontWeight: 700,
            }}
          >
            <Info size={16} style={{ flexShrink: 0, marginTop: '1px' }} />
            <span>
              {BILLING_PREVIEW_MESSAGE}. {isIndia ? 'Tap "Start Pro for ₹1" to preview the 30-day Pro trial.' : 'Online payments are coming soon.'}
            </span>
          </div>
        )}
      </section>

      {/* 2. Free Plan Card */}
      <section
        data-testid="plan-card-free"
        style={{
          backgroundColor: '#131317',
          border: '1px solid #23232c',
          borderRadius: '16px',
          padding: '18px 16px',
          marginBottom: '14px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '10px', gap: '8px' }}>
          <div>
            <h2 style={{ fontSize: '18px', fontWeight: 900, margin: 0 }}>Free Access</h2>
            <div style={{ fontSize: '12px', color: '#34c759', fontWeight: 700, marginTop: '2px' }}>
              {isIndia
                ? 'Always free — upgrade to Pro anytime'
                : `After your ${prices.trialDays}-day free trial`}
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '28px', fontWeight: 900, lineHeight: 1 }}>{freeLabel}</div>
            <div style={{ fontSize: '11px', color: '#8e8e93', marginTop: '2px' }}>no card needed</div>
          </div>
        </div>

        <ul style={{ listStyle: 'none', padding: 0, margin: '12px 0 0 0', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
          {[
            'Session 1 of Boxing Foundations',
            'Live tracking on Session 1',
            'All drill GIF demos',
            'Shareable score card',
            ...FREE_FOREVER_FEATURES.slice(1, 3).map((f) => f.label),
          ].map((label) => (
            <li
              key={label}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '12px',
                color: '#d1d1d6',
              }}
            >
              <Check size={14} color="#34c759" style={{ flexShrink: 0 }} />
              <span>{label}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* 3. Monthly Coach Credit Summary Card */}
      <section
        data-testid="plan-card-coach-review"
        style={{
          backgroundColor: '#131317',
          border: '1px solid #2b2b3a',
          borderRadius: '16px',
          padding: '18px 16px',
          marginBottom: '14px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
          <UserCheck size={18} color="#5e9eff" />
          <h2 style={{ fontSize: '18px', fontWeight: 900, margin: 0 }}>Monthly Coach Credit ({creditLabel})</h2>
        </div>
        <p style={{ margin: '0 0 12px 0', fontSize: '13px', color: '#a1a1aa', lineHeight: 1.4 }}>
          Pro members get {creditLabel} off one coach item each calendar month. Your coach always receives their full payout.
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '12px' }}>
          <div
            style={{
              backgroundColor: '#181822',
              border: '1px solid #2b2b3a',
              borderRadius: '12px',
              padding: '12px',
            }}
          >
            <div style={{ fontSize: '20px', fontWeight: 900, color: '#34c759' }}>
              {formatPrice(tipWithCredit.userPays, effectiveRegion)}
            </div>
            <div style={{ fontSize: '12px', fontWeight: 700, color: '#5e9eff', marginTop: '2px' }}>
              Coach tip with credit
            </div>
            <div style={{ fontSize: '11px', color: '#8e8e93', marginTop: '4px' }}>
              Full price {formatPrice(tipWithCredit.listPrice, effectiveRegion)} &bull; Coach gets {formatPrice(tipWithCredit.coachGets, effectiveRegion)}
            </div>
          </div>

          <div
            style={{
              backgroundColor: '#181822',
              border: '1px solid #2b2b3a',
              borderRadius: '12px',
              padding: '12px',
            }}
          >
            <div style={{ fontSize: '20px', fontWeight: 900, color: '#fff' }}>
              {formatPrice(reviewWithCredit.userPays, effectiveRegion)}
            </div>
            <div style={{ fontSize: '12px', fontWeight: 700, color: '#ffb800', marginTop: '2px' }}>
              Video review with credit
            </div>
            <div style={{ fontSize: '11px', color: '#8e8e93', marginTop: '4px' }}>
              Full price {formatPrice(reviewWithCredit.listPrice, effectiveRegion)} &bull; Coach gets {formatPrice(reviewWithCredit.coachGets, effectiveRegion)}
            </div>
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: '8px',
            backgroundColor: '#101a14',
            border: '1px solid #1e422b',
            borderRadius: '10px',
            padding: '10px 12px',
            fontSize: '12px',
            color: '#a7f3d0',
            marginBottom: '12px',
          }}
        >
          <ShieldCheck size={16} color="#34c759" style={{ flexShrink: 0, marginTop: '1px' }} />
          <span>
            Before anything is shared, you review and agree to share only round scores, top 3 fixes, and workout minutes. Never video.
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenCoachReview}
          data-testid="open-coach-review-btn"
          className="touch-target"
          style={{
            width: '100%',
            minHeight: '48px',
            backgroundColor: '#1c1c28',
            border: '1px solid #3a3a5e',
            borderRadius: '12px',
            color: '#fff',
            fontSize: '14px',
            fontWeight: 800,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
          }}
        >
          Open Coach Review <ArrowRight size={16} />
        </button>
      </section>
    </div>
  );
};
