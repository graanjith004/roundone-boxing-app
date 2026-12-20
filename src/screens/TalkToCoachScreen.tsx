import React, { useState } from 'react';
import {
  ExternalLink,
  Crown,
  CheckCircle2,
  ShieldCheck,
  Tag,
} from 'lucide-react';
import { coachConfig } from '../config/coach';
import {
  COACH_LADDER_ORDER,
  COACH_PAYMENT_TRUST_LINE,
  COMING_SOON_IN_COUNTRY_MESSAGE,
  PricingRegion,
  formatPrice,
  getPrices,
  priceForUser,
} from '../config/pricing';
import {
  BETA_PRICING_HEADLINE,
  BETA_PRICING_NOTICE,
  PILOT_MODE,
} from '../config/pilot';
import { resolvePublicUrl } from '../data/workouts';
import { RoundReview } from '../types';
import { PlanStatus } from '../lib/plan';
import { getFeatureFlags } from '../lib/featureAccess';

interface TalkToCoachScreenProps {
  lastRound?: RoundReview;
  planStatus?: PlanStatus;
  region?: PricingRegion;
  creditUsedThisMonth?: boolean;
  pilotMode?: boolean;
  onOpenPlans?: () => void;
  onBackHome?: () => void;
}

const cardStyle: React.CSSProperties = {
  backgroundColor: '#ffffff',
  border: '1px solid #eceff5',
  borderRadius: '22px',
  padding: '18px',
  marginBottom: '16px',
  boxShadow: '0 10px 26px rgba(15, 23, 42, 0.05)',
};

export const TalkToCoachScreen: React.FC<TalkToCoachScreenProps> = ({
  planStatus,
  region,
  creditUsedThisMonth = false,
  pilotMode = PILOT_MODE,
  onOpenPlans,
}) => {
  const features = getFeatureFlags(planStatus);
  const isSubscribed = planStatus ? features.coachCreditEligible : false;
  const effectiveRegion: PricingRegion = region ?? planStatus?.region ?? 'IN';
  const regionalPrices = getPrices(effectiveRegion);
  const creditLabel = formatPrice(regionalPrices.monthlyCoachCredit, effectiveRegion);
  const [failedPhotos, setFailedPhotos] = useState<Record<string, boolean>>({});

  return (
    <div
      data-testid="talk-to-coach-screen"
      style={{ padding: '12px 18px 104px 18px', maxWidth: '480px', margin: '0 auto', color: '#111318' }}
    >
      {/* Header */}
      <div style={{ marginBottom: '14px' }}>
        <span style={{ fontSize: '12px', fontWeight: 700, color: '#64748b' }}>1-on-1 Coaching</span>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '8px',
            flexWrap: 'wrap',
            marginTop: '2px',
            marginBottom: '6px',
          }}
        >
          <h1 style={{ fontSize: '23px', fontWeight: 900, margin: 0, color: '#111318', letterSpacing: '-0.02em' }}>
            COACH <span style={{ color: '#2557ff' }}>TALK</span>
          </h1>
          <span
            data-testid="coach-pricing-tier-badge"
            style={{
              fontSize: '11px',
              fontWeight: 800,
              color: isSubscribed ? '#15803d' : '#b45309',
              backgroundColor: isSubscribed ? '#dcfce7' : '#fef3c7',
              border: `1px solid ${isSubscribed ? '#86efac' : '#fde68a'}`,
              borderRadius: '999px',
              padding: '4px 10px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
            }}
          >
            <Crown size={12} />
            {pilotMode
              ? 'Beta Testing'
              : isSubscribed
                ? `Subscriber · ${creditLabel} Credit`
                : 'Standard Rate'}
          </span>
        </div>
        <p style={{ fontSize: '13px', color: '#64748b', margin: 0, lineHeight: 1.45 }}>
          Connect with our boxing coaches for tips, video reviews, and in-person sessions.
        </p>
      </div>

      {/* Subscription Pricing Status Banner (hidden in beta/pilot mode) */}
      {pilotMode ? (
        <div
          data-testid="coach-beta-pricing-banner"
          style={{
            backgroundColor: '#ecfdf5',
            border: '1px solid #a7f3d0',
            borderRadius: '16px',
            padding: '14px',
            marginBottom: '16px',
          }}
        >
          <div style={{ fontSize: '12px', fontWeight: 900, color: '#15803d', marginBottom: '3px' }}>
            {BETA_PRICING_HEADLINE}
          </div>
          <div style={{ fontSize: '12px', color: '#334155', lineHeight: 1.45 }}>
            {BETA_PRICING_NOTICE}
          </div>
        </div>
      ) : (
      <div
        data-testid="coach-subscription-banner"
        style={{
          backgroundColor: isSubscribed ? '#ecfdf5' : '#eef2ff',
          border: `1px solid ${isSubscribed ? '#a7f3d0' : '#c7d2fe'}`,
          borderRadius: '16px',
          padding: '14px',
          marginBottom: '16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
        }}
      >
        <div style={{ minWidth: 0 }}>
          <div
            style={{
              fontSize: '12px',
              fontWeight: 900,
              color: isSubscribed ? '#15803d' : '#2557ff',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              marginBottom: '3px',
            }}
          >
            {isSubscribed ? <CheckCircle2 size={14} /> : <Tag size={14} />}
            {isSubscribed
              ? `Active Subscription · ${creditLabel} Monthly Coach Credit`
              : `Subscribe for ${creditLabel}/month Coach Credit`}
          </div>
          <div style={{ fontSize: '12px', color: '#334155', lineHeight: 1.45 }}>
            {isSubscribed
              ? creditUsedThisMonth
                ? `You have used your ${creditLabel} coach credit this month. It refreshes next calendar month.`
                : `Apply your ${creditLabel} monthly credit to one coach item this calendar month.`
              : `Subscribers get ${creditLabel} off one coach item every month. Unused credit does not carry over.`}
          </div>
        </div>
        {!isSubscribed && onOpenPlans && (
          <button
            type="button"
            onClick={onOpenPlans}
            data-testid="coach-banner-subscribe-btn"
            style={{
              minHeight: '36px',
              padding: '6px 14px',
              borderRadius: '999px',
              border: 'none',
              backgroundColor: '#2557ff',
              color: '#ffffff',
              fontSize: '12px',
              fontWeight: 800,
              cursor: 'pointer',
              flexShrink: 0,
              whiteSpace: 'nowrap',
            }}
          >
            Subscribe
          </button>
        )}
      </div>
      )}

      {/* Coach Cards */}
      {coachConfig.coaches.map((coach) => {
        const photoUrl = resolvePublicUrl(coach.photo);
        const photoFailed = failedPhotos[coach.id];
        const initials = coach.name.slice(0, 2).toUpperCase();

        return (
          <section
            key={coach.id}
            data-testid={`coach-card-${coach.id}`}
            aria-label={`Coach ${coach.name}`}
            style={cardStyle}
          >
            {/* Coach Profile Header */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '14px',
                marginBottom: '14px',
                paddingBottom: '14px',
                borderBottom: '1px solid #f1f5f9',
              }}
            >
              <div
                style={{
                  width: '66px',
                  height: '66px',
                  borderRadius: '50%',
                  overflow: 'hidden',
                  border: '2.5px solid #2557ff',
                  backgroundColor: '#eef2ff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  boxShadow: '0 6px 16px rgba(37, 87, 255, 0.16)',
                }}
              >
                {photoFailed ? (
                  <span style={{ fontSize: '20px', fontWeight: 900, color: '#2557ff' }}>{initials}</span>
                ) : (
                  <img
                    src={photoUrl}
                    alt={`Coach ${coach.name}`}
                    data-testid={`coach-photo-${coach.id}`}
                    onError={() => setFailedPhotos((prev) => ({ ...prev, [coach.id]: true }))}
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                )}
              </div>

              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <h2
                    data-testid={`coach-name-${coach.id}`}
                    style={{ fontSize: '19px', fontWeight: 900, margin: 0, color: '#111318' }}
                  >
                    {coach.name}
                  </h2>
                  <span
                    style={{
                      fontSize: '10px',
                      fontWeight: 800,
                      color: '#2557ff',
                      backgroundColor: '#eef2ff',
                      borderRadius: '999px',
                      padding: '2px 8px',
                      letterSpacing: '0.04em',
                    }}
                  >
                    COACH
                  </span>
                </div>

                {/* Instagram Profile Link */}
                <a
                  href={coach.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid={`coach-instagram-${coach.id}`}
                  style={{
                    marginTop: '6px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    fontSize: '12px',
                    fontWeight: 800,
                    color: '#2557ff',
                    backgroundColor: '#f8fafc',
                    border: '1px solid #dce3ee',
                    borderRadius: '999px',
                    padding: '4px 11px',
                    textDecoration: 'none',
                  }}
                >
                  <span>Instagram · {coach.instagramHandle}</span>
                  <ExternalLink size={12} />
                </a>
              </div>
            </div>

            {/* Available Coaching Services */}
            <div
              style={{
                fontSize: '11px',
                fontWeight: 900,
                color: '#8a94a6',
                letterSpacing: '0.05em',
                marginBottom: '10px',
              }}
            >
              COACHING SERVICES
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {COACH_LADDER_ORDER.map((itemId) => {
                const itemMeta = regionalPrices.coachItems[itemId];
                const fullPricing = priceForUser({
                  item: itemId,
                  region: effectiveRegion,
                  isSubscriber: false,
                  creditUsedThisMonth: false,
                });
                const subPricing = priceForUser({
                  item: itemId,
                  region: effectiveRegion,
                  isSubscriber: true,
                  creditUsedThisMonth: false,
                });
                const unavailable = !fullPricing.available && !fullPricing.comingSoon;

                return (
                  <div
                    key={itemId}
                    data-testid={`coach-service-${coach.id}-${itemId}`}
                    style={{
                      backgroundColor: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      borderRadius: '16px',
                      padding: '13px',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        gap: '8px',
                        marginBottom: '8px',
                      }}
                    >
                      <div style={{ fontSize: '15px', fontWeight: 900, color: '#111318' }}>
                        {itemMeta.label}
                      </div>
                      <span
                        style={{
                          fontSize: '10px',
                          fontWeight: 800,
                          color: fullPricing.comingSoon ? '#b45309' : unavailable ? '#64748b' : '#15803d',
                          backgroundColor: fullPricing.comingSoon ? '#fef3c7' : unavailable ? '#e2e8f0' : '#dcfce7',
                          borderRadius: '999px',
                          padding: '3px 9px',
                          whiteSpace: 'nowrap',
                          flexShrink: 0,
                        }}
                      >
                        {fullPricing.comingSoon
                          ? COMING_SOON_IN_COUNTRY_MESSAGE
                          : unavailable
                            ? 'Not available yet'
                            : 'Booking opens soon'}
                      </span>
                    </div>

                    {!pilotMode && !unavailable && (
                      <div
                        style={{
                          backgroundColor: '#ffffff',
                          border: '1px solid #e6ebf2',
                          borderRadius: '12px',
                          padding: '9px 12px',
                          marginBottom: '10px',
                          fontSize: '12px',
                          color: '#334155',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '3px',
                        }}
                      >
                        <div>
                          Full price: <strong>{formatPrice(fullPricing.listPrice, effectiveRegion)}</strong>
                        </div>
                        <div style={{ color: '#2557ff', fontWeight: 700 }}>
                          Subscriber with credit: <strong>{formatPrice(subPricing.userPays, effectiveRegion)}</strong>
                        </div>
                        <div style={{ color: '#15803d', fontWeight: 700 }}>
                          Coach gets {formatPrice(fullPricing.coachGets, effectiveRegion)}
                        </div>
                      </div>
                    )}

                    <button
                      type="button"
                      disabled
                      style={{
                        width: '100%',
                        minHeight: '40px',
                        borderRadius: '12px',
                        border: '1px solid #dce3ee',
                        backgroundColor: '#f1f5f9',
                        color: '#64748b',
                        fontSize: '13px',
                        fontWeight: 800,
                        cursor: 'not-allowed',
                      }}
                    >
                      Booking opens soon
                    </button>
                  </div>
                );
              })}
            </div>
            {!pilotMode && (
              <p style={{ margin: '10px 0 0 0', fontSize: '11px', color: '#64748b', fontWeight: 700 }}>
                {COACH_PAYMENT_TRUST_LINE}
              </p>
            )}
          </section>
        );
      })}

      {/* Privacy assurance note */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          backgroundColor: '#ecfdf5',
          border: '1px solid #a7f3d0',
          borderRadius: '14px',
          padding: '12px 14px',
          fontSize: '12px',
          fontWeight: 700,
          color: '#15803d',
        }}
      >
        <ShieldCheck size={16} color="#16a34a" style={{ flexShrink: 0 }} />
        <span>Privacy first: your camera video stays on your device and is never shared.</span>
      </div>
    </div>
  );
};
