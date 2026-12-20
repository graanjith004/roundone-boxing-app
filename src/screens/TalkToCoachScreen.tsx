import React, { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Crown,
  Dumbbell,
  ExternalLink,
  MessageSquare,
  Shield,
  ShieldCheck,
  Tag,
  Video,
} from 'lucide-react';
import { coachConfig } from '../config/coach';
import {
  COACH_LADDER_ORDER,
  COACH_PAYMENT_TRUST_LINE,
  COMING_SOON_IN_COUNTRY_MESSAGE,
  CoachItemId,
  PricingRegion,
  formatPrice,
  getPrices,
  priceForUser,
} from '../config/pricing';
import { BETA_PRICING_NOTICE, PILOT_MODE } from '../config/pilot';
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

const SERVICE_META: Record<
  CoachItemId,
  { subtitle: string; iconBg: string; iconColor: string }
> = {
  coach_tip: {
    subtitle: 'Quick form feedback',
    iconBg: '#eef2ff',
    iconColor: '#2557ff',
  },
  video_review: {
    subtitle: 'Full round breakdown',
    iconBg: '#f5f3ff',
    iconColor: '#7c3aed',
  },
  first_class: {
    subtitle: '1-on-1 intro session',
    iconBg: '#ecfdf5',
    iconColor: '#15803d',
  },
  sparring: {
    subtitle: 'Supervised live rounds',
    iconBg: '#fff7ed',
    iconColor: '#c2410c',
  },
};

function renderServiceIcon(itemId: CoachItemId, color: string) {
  switch (itemId) {
    case 'coach_tip':
      return <MessageSquare size={15} color={color} />;
    case 'video_review':
      return <Video size={15} color={color} />;
    case 'first_class':
      return <Dumbbell size={15} color={color} />;
    case 'sparring':
      return <Shield size={15} color={color} />;
  }
}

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
    <div style={{ padding: '12px 16px 104px 16px', maxWidth: '480px', margin: '0 auto' }}>
      {/* Compact Header */}
      <div style={{ marginBottom: '12px' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '8px',
            marginBottom: '4px',
          }}
        >
          <h1
            style={{
              fontSize: '22px',
              fontWeight: 900,
              margin: 0,
              color: '#111318',
              letterSpacing: '-0.02em',
            }}
          >
            COACH <span style={{ color: '#2557ff' }}>TALK</span>
          </h1>
          <span
            data-testid="coach-pricing-tier-badge"
            style={{
              fontSize: '11px',
              fontWeight: 800,
              color: pilotMode ? '#15803d' : isSubscribed ? '#15803d' : '#b45309',
              backgroundColor: pilotMode ? '#dcfce7' : isSubscribed ? '#dcfce7' : '#fef3c7',
              border: `1px solid ${pilotMode ? '#86efac' : isSubscribed ? '#86efac' : '#fde68a'}`,
              borderRadius: '999px',
              padding: '4px 10px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              whiteSpace: 'nowrap',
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
        <p style={{ fontSize: '12px', color: '#64748b', margin: 0, lineHeight: 1.4 }}>
          {pilotMode
            ? `Real boxing coaches for form tips, video reviews & sparring. ${BETA_PRICING_NOTICE}`
            : 'Connect with our boxing coaches for tips, video reviews, and in-person sessions.'}
        </p>
      </div>

      {/* Subscription Pricing Status Banner (non-pilot only) */}
      {!pilotMode && (
        <div
          data-testid="coach-subscription-banner"
          style={{
            backgroundColor: isSubscribed ? '#ecfdf5' : '#eef2ff',
            border: `1px solid ${isSubscribed ? '#a7f3d0' : '#c7d2fe'}`,
            borderRadius: '14px',
            padding: '12px',
            marginBottom: '12px',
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
                marginBottom: '2px',
              }}
            >
              {isSubscribed ? <CheckCircle2 size={14} /> : <Tag size={14} />}
              {isSubscribed
                ? `Active Subscription · ${creditLabel} Monthly Coach Credit`
                : `Subscribe for ${creditLabel}/month Coach Credit`}
            </div>
            <div style={{ fontSize: '11px', color: '#334155', lineHeight: 1.4 }}>
              {isSubscribed
                ? creditUsedThisMonth
                  ? `You have used your ${creditLabel} coach credit this month.`
                  : `Apply your ${creditLabel} credit to one coach item this month.`
                : `Subscribers get ${creditLabel} off one coach item every month.`}
            </div>
          </div>
          {!isSubscribed && onOpenPlans && (
            <button
              type="button"
              onClick={onOpenPlans}
              data-testid="coach-banner-subscribe-btn"
              style={{
                minHeight: '34px',
                padding: '6px 12px',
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

      {/* Compact Single-Shot Coach Cards */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '12px' }}>
        {coachConfig.coaches.map((coach) => {
          const photoUrl = resolvePublicUrl(coach.photo);
          const photoFailed = failedPhotos[coach.id];
          const initials = coach.name.slice(0, 2).toUpperCase();

          return (
            <section
              key={coach.id}
              data-testid={`coach-card-${coach.id}`}
              aria-label={`Coach ${coach.name}`}
              style={{
                backgroundColor: '#ffffff',
                border: '1px solid #eceff5',
                borderRadius: '18px',
                padding: '14px',
                boxShadow: '0 8px 22px rgba(15, 23, 42, 0.05)',
              }}
            >
              {/* Single-row Coach Header */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '10px',
                  marginBottom: '12px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                  <div
                    style={{
                      width: '48px',
                      height: '48px',
                      borderRadius: '50%',
                      overflow: 'hidden',
                      border: '2px solid #2557ff',
                      backgroundColor: '#eef2ff',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {photoFailed ? (
                      <span style={{ fontSize: '16px', fontWeight: 900, color: '#2557ff' }}>
                        {initials}
                      </span>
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
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <h2
                        data-testid={`coach-name-${coach.id}`}
                        style={{
                          fontSize: '17px',
                          fontWeight: 900,
                          margin: 0,
                          color: '#111318',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {coach.name}
                      </h2>
                      <span
                        style={{
                          fontSize: '9px',
                          fontWeight: 800,
                          color: '#2557ff',
                          backgroundColor: '#eef2ff',
                          borderRadius: '999px',
                          padding: '2px 7px',
                          letterSpacing: '0.04em',
                          flexShrink: 0,
                        }}
                      >
                        COACH
                      </span>
                    </div>
                    <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>
                      Limitless Boxing · Chennai
                    </div>
                  </div>
                </div>

                <a
                  href={coach.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid={`coach-instagram-${coach.id}`}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    fontSize: '11px',
                    fontWeight: 800,
                    color: '#2557ff',
                    backgroundColor: '#f8fafc',
                    border: '1px solid #dbe4ff',
                    borderRadius: '999px',
                    padding: '6px 10px',
                    textDecoration: 'none',
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                  }}
                >
                  {coach.instagramHandle}
                  <ExternalLink size={11} />
                </a>
              </div>

              {/* At-a-Glance 2×2 Capabilities Grid */}
              <div
                data-testid={`coach-services-grid-${coach.id}`}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '8px',
                }}
              >
                {COACH_LADDER_ORDER.map((itemId) => {
                  const itemMeta = regionalPrices.coachItems[itemId];
                  const meta = SERVICE_META[itemId];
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
                        border: '1px solid #e6ebf2',
                        borderRadius: '12px',
                        padding: '10px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '4px',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                        <span
                          style={{
                            width: '26px',
                            height: '26px',
                            borderRadius: '8px',
                            backgroundColor: meta.iconBg,
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          {renderServiceIcon(itemId, meta.iconColor)}
                        </span>
                        <div
                          style={{
                            fontSize: '12px',
                            fontWeight: 900,
                            color: '#111318',
                            lineHeight: 1.2,
                          }}
                        >
                          {itemMeta.label}
                        </div>
                      </div>
                      <div style={{ fontSize: '11px', color: '#64748b', lineHeight: 1.3 }}>
                        {fullPricing.comingSoon
                          ? COMING_SOON_IN_COUNTRY_MESSAGE
                          : unavailable
                            ? 'Not available yet'
                            : meta.subtitle}
                      </div>
                      {!pilotMode && !unavailable && (
                        <div style={{ fontSize: '11px', color: '#2557ff', fontWeight: 800, marginTop: '2px' }}>
                          {formatPrice(fullPricing.listPrice, effectiveRegion)}
                          <span style={{ color: '#64748b', fontWeight: 600 }}>
                            {' '}· Sub {formatPrice(subPricing.userPays, effectiveRegion)}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Single Clean Footer Bar */}
              <div
                style={{
                  marginTop: '10px',
                  paddingTop: '8px',
                  borderTop: '1px solid #f1f5f9',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                  fontSize: '11px',
                  color: '#64748b',
                  fontWeight: 700,
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                  <Clock size={12} color="#2557ff" />
                  Booking opens soon
                </span>
                <span>{pilotMode ? 'Beta preview' : COACH_PAYMENT_TRUST_LINE}</span>
              </div>
            </section>
          );
        })}
      </div>

      {/* Compact Privacy Note */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          backgroundColor: '#ecfdf5',
          border: '1px solid #a7f3d0',
          borderRadius: '12px',
          padding: '10px 12px',
          fontSize: '11px',
          fontWeight: 700,
          color: '#15803d',
        }}
      >
        <ShieldCheck size={15} color="#16a34a" style={{ flexShrink: 0 }} />
        <span>Privacy first: camera video stays on your device and is never shared.</span>
      </div>
    </div>
  );
};
