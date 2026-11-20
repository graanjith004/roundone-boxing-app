import React, { useState } from 'react';
import { Check, Crown, ShieldCheck, Sparkles, UserCheck, ArrowRight, Info, Lock } from 'lucide-react';
import {
  BILLING_PREVIEW_MESSAGE,
  FREE_FOREVER_FEATURES,
  PLAN_PRICING,
  PlanStatus,
} from '../lib/plan';
import { getFeatureFlags } from '../lib/featureAccess';

interface PlansScreenProps {
  planStatus: PlanStatus;
  accessBlockedMessage?: string | null;
  onUnlockPro: () => void;
  onDeactivatePro?: () => void;
  onOpenCoachReview: () => void;
}

type BillingCycle = 'monthly' | 'yearly';

export const PlansScreen: React.FC<PlansScreenProps> = ({
  planStatus,
  accessBlockedMessage,
  onUnlockPro,
  onDeactivatePro,
  onOpenCoachReview,
}) => {
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('monthly');
  const [noticeShown, setNoticeShown] = useState(false);
  const features = getFeatureFlags(planStatus);

  const handleSubscribe = () => {
    setNoticeShown(true);
    onUnlockPro();
  };

  return (
    <div style={{ padding: '12px 16px 96px 16px', maxWidth: '480px', margin: '0 auto' }}>
      {/* Header */}
      <div style={{ marginBottom: '14px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
          <Crown size={20} color="#ffb800" />
          <h1 style={{ fontSize: '24px', fontWeight: 900, margin: 0 }}>
            PLANS &amp; <span style={{ color: '#ff3b30' }}>PRICING</span>
          </h1>
        </div>
        <p style={{ margin: 0, fontSize: '13px', color: '#8e8e93' }}>
          Core training is free forever. AI camera scoring includes a 30-day free trial.
        </p>
      </div>

      {/* Access Blocked Notice (when redirected from locked Box or Talk while subscription is OFF) */}
      {accessBlockedMessage && (!features.boxDirectTrainingEnabled || !features.talkToCoachEnabled) && (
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
            : planStatus.daysLeft > 0
              ? '#2a1f0d'
              : '#2b1414',
          border: `1px solid ${
            planStatus.isPro
              ? '#1e4a2b'
              : planStatus.daysLeft > 0
                ? '#5a4318'
                : '#632222'
          }`,
          borderRadius: '12px',
          padding: '12px 14px',
          marginBottom: '16px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Sparkles
              size={16}
              color={
                planStatus.isPro
                  ? '#34c759'
                  : planStatus.daysLeft > 0
                    ? '#ffb340'
                    : '#ff453a'
              }
            />
            <span
              style={{
                fontSize: '13px',
                fontWeight: 800,
                color: planStatus.isPro
                  ? '#34c759'
                  : planStatus.daysLeft > 0
                    ? '#ffb340'
                    : '#ff9995',
              }}
            >
              {planStatus.isPro
                ? 'AI Coach Pro · Active'
                : planStatus.daysLeft > 0
                  ? `AI Coach trial: ${planStatus.daysLeft} days left`
                  : 'Subscription Expired · Free Guided Training Active'}
            </span>
          </div>
        </div>
        <div
          data-testid="plans-feature-flags"
          style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', fontSize: '11px', fontWeight: 700 }}
        >
          <span
            style={{
              padding: '2px 8px',
              borderRadius: '999px',
              backgroundColor: features.aiCameraEnabled ? '#12331f' : '#331515',
              color: features.aiCameraEnabled ? '#34c759' : '#ff8a84',
            }}
          >
            AI Camera: {features.aiCameraEnabled ? 'Enabled' : 'Disabled'}
          </span>
          <span
            style={{
              padding: '2px 8px',
              borderRadius: '999px',
              backgroundColor: features.boxDirectTrainingEnabled ? '#12331f' : '#331515',
              color: features.boxDirectTrainingEnabled ? '#34c759' : '#ff8a84',
            }}
          >
            Box: {features.boxDirectTrainingEnabled ? 'Available' : 'Locked'}
          </span>
          <span
            style={{
              padding: '2px 8px',
              borderRadius: '999px',
              backgroundColor: features.coachSubscriberBenefitsEnabled ? '#12331f' : '#2a1f0d',
              color: features.coachSubscriberBenefitsEnabled ? '#34c759' : '#ffb800',
            }}
          >
            Coach Talk: {features.coachSubscriberBenefitsEnabled ? '20% Off + Live Calls' : 'Standard Rate'}
          </span>
        </div>
      </div>

      {/* 1. Free Forever Card */}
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
            <h2 style={{ fontSize: '18px', fontWeight: 900, margin: 0 }}>{PLAN_PRICING.free.name}</h2>
            <div style={{ fontSize: '12px', color: '#34c759', fontWeight: 700, marginTop: '2px' }}>
              {PLAN_PRICING.free.cadence}
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '28px', fontWeight: 900, lineHeight: 1 }}>{PLAN_PRICING.free.priceLabel}</div>
            <div style={{ fontSize: '11px', color: '#8e8e93', marginTop: '2px' }}>no card needed</div>
          </div>
        </div>

        <ul style={{ listStyle: 'none', padding: 0, margin: '12px 0 0 0', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
          {FREE_FOREVER_FEATURES.map((feat) => (
            <li
              key={feat.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '12px',
                color: '#d1d1d6',
              }}
            >
              <Check size={14} color="#34c759" style={{ flexShrink: 0 }} />
              <span>{feat.label}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* 2. AI Coach Pro Card */}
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
              30-DAY FREE TRIAL
            </span>
            <h2 style={{ fontSize: '20px', fontWeight: 900, margin: 0 }}>{PLAN_PRICING.pro.name}</h2>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '26px', fontWeight: 900, lineHeight: 1, color: '#fff' }}>
              {billingCycle === 'monthly' ? '₹199' : '₹1,499'}
            </div>
            <div style={{ fontSize: '11px', color: '#a1a1aa', marginTop: '2px' }}>
              {billingCycle === 'monthly' ? 'per month' : 'per year (save 37%)'}
            </div>
          </div>
        </div>

        {/* Billing Cycle Toggle showing both prices clearly */}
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
            ₹199 / month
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
            ₹1,499 / year
          </button>
        </div>

        <ul style={{ listStyle: 'none', padding: 0, margin: '0 0 14px 0', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {[
            'Everything in Free forever',
            'Live AI camera pose tracking & form score',
            'Real-time red-joint fault alerts & spoken fixes',
            'On-device only — camera video never leaves your phone',
          ].map((line) => (
            <li key={line} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: '#e4e4e7' }}>
              <Check size={15} color="#ff3b30" style={{ flexShrink: 0 }} />
              <span>{line}</span>
            </li>
          ))}
        </ul>

        <button
          type="button"
          onClick={handleSubscribe}
          data-testid="subscribe-pro-btn"
          className="touch-target"
          style={{
            width: '100%',
            minHeight: '48px',
            backgroundColor: planStatus.isPro ? '#1a3824' : '#ff3b30',
            color: '#fff',
            border: planStatus.isPro ? '1px solid #34c759' : 'none',
            borderRadius: '12px',
            fontSize: '15px',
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
            ? 'AI Coach Pro Unlocked on This Device'
            : `Subscribe — ${billingCycle === 'monthly' ? '₹199/mo' : '₹1,499/yr'}`}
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
            <span>
              {BILLING_PREVIEW_MESSAGE}. AI Coach Pro is active on this device.
            </span>
          </div>
        )}

        {planStatus.isPro && onDeactivatePro && (
          <button
            type="button"
            onClick={() => {
              setNoticeShown(false);
              onDeactivatePro();
            }}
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
      </section>

      {/* 3. Coach Review Card */}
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
          <h2 style={{ fontSize: '18px', fontWeight: 900, margin: 0 }}>{PLAN_PRICING.coachReview.name}</h2>
        </div>
        <p style={{ margin: '0 0 12px 0', fontSize: '13px', color: '#a1a1aa', lineHeight: 1.4 }}>
          Get personalized feedback from a real boxing coach on your round metrics.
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
            <div style={{ fontSize: '20px', fontWeight: 900, color: '#34c759' }}>₹400</div>
            <div style={{ fontSize: '12px', fontWeight: 700, color: '#5e9eff', marginTop: '2px' }}>Subscriber / session</div>
            <div style={{ fontSize: '11px', color: '#8e8e93', marginTop: '4px' }}>
              20% off Sparring, Review &amp; Live Calls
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
            <div style={{ fontSize: '20px', fontWeight: 900, color: '#fff' }}>₹500</div>
            <div style={{ fontSize: '12px', fontWeight: 700, color: '#ffb800', marginTop: '2px' }}>Standard / session</div>
            <div style={{ fontSize: '11px', color: '#8e8e93', marginTop: '4px' }}>
              1-Hour Sparring &amp; 1-Hour Review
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
