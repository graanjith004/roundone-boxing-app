import React, { useState } from 'react';
import {
  ExternalLink,
  Crown,
  Lock,
  CheckCircle2,
  ShieldCheck,
  Tag,
} from 'lucide-react';
import { coachConfig, resolveCoachServicePricing } from '../config/coach';
import { resolvePublicUrl } from '../data/workouts';
import { RoundReview } from '../types';
import { PlanStatus } from '../lib/plan';
import { getFeatureFlags } from '../lib/featureAccess';

interface TalkToCoachScreenProps {
  lastRound?: RoundReview;
  planStatus?: PlanStatus;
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
  onOpenPlans,
}) => {
  const features = getFeatureFlags(planStatus);
  const isSubscribed = planStatus ? features.coachSubscriberBenefitsEnabled : true;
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
            {isSubscribed ? 'Subscriber · 20% Off' : 'Standard Rate'}
          </span>
        </div>
        <p style={{ fontSize: '13px', color: '#64748b', margin: 0, lineHeight: 1.45 }}>
          Connect with our boxing coaches for sparring, form reviews, and live calls. Use each coach&apos;s Instagram profile to arrange a session.
        </p>
      </div>

      {/* Subscription Pricing Status Banner */}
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
              ? 'Active Subscription · 20% Discount Applied'
              : 'Subscribe for 20% Off Coaching + Live Calls'}
          </div>
          <div style={{ fontSize: '12px', color: '#334155', lineHeight: 1.45 }}>
            {isSubscribed
              ? 'You pay ₹400/session (Save ₹100 off ₹500/session) and have full access to Live Calls.'
              : 'Non-subscribers pay standard ₹500/session. Active subscribers pay ₹400/session (20% off) and unlock Live Calls.'}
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
              {coach.services.map((service) => {
                const pricing = resolveCoachServicePricing(service, isSubscribed);
                const locked = pricing.requiresSubscription;

                return (
                  <div
                    key={service.id}
                    data-testid={`coach-service-${coach.id}-${service.id}`}
                    style={{
                      backgroundColor: locked ? '#f8fafc' : '#f8fafc',
                      border: `1px solid ${locked ? '#fecaca' : '#e2e8f0'}`,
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
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: '15px', fontWeight: 900, color: '#111318' }}>
                          {service.name}
                        </div>
                        <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px', lineHeight: 1.4 }}>
                          {service.description}
                        </div>
                      </div>

                      {/* Availability Pill */}
                      <span
                        data-testid={`service-availability-${coach.id}-${service.id}`}
                        style={{
                          fontSize: '10px',
                          fontWeight: 800,
                          color: locked ? '#dc2626' : '#15803d',
                          backgroundColor: locked ? '#fee2e2' : '#dcfce7',
                          borderRadius: '999px',
                          padding: '3px 9px',
                          whiteSpace: 'nowrap',
                          flexShrink: 0,
                        }}
                      >
                        {locked ? 'Subscriber Only' : 'Available'}
                      </span>
                    </div>

                    {/* Transparent Pricing Row */}
                    <div
                      data-testid={`service-pricing-${coach.id}-${service.id}`}
                      style={{
                        backgroundColor: '#ffffff',
                        border: '1px solid #e6ebf2',
                        borderRadius: '12px',
                        padding: '9px 12px',
                        marginBottom: '10px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '8px',
                        flexWrap: 'wrap',
                      }}
                    >
                      {isSubscribed ? (
                        <>
                          <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
                            <span style={{ fontSize: '17px', fontWeight: 900, color: '#2557ff' }}>
                              ₹{pricing.subscriberPriceInr}
                              <span style={{ fontSize: '11px', fontWeight: 700, color: '#64748b' }}>
                                /{service.unitLabel}
                              </span>
                            </span>
                            <span
                              style={{
                                fontSize: '12px',
                                fontWeight: 700,
                                color: '#94a3b8',
                                textDecoration: 'line-through',
                              }}
                            >
                              ₹{pricing.standardPriceInr}/{service.unitLabel}
                            </span>
                          </div>
                          <span
                            style={{
                              fontSize: '10px',
                              fontWeight: 800,
                              color: '#15803d',
                              backgroundColor: '#dcfce7',
                              borderRadius: '999px',
                              padding: '3px 8px',
                            }}
                          >
                            {pricing.discountPercent}% Subscriber Discount · Save ₹{pricing.savingsInr}
                          </span>
                        </>
                      ) : (
                        <div>
                          <div style={{ fontSize: '16px', fontWeight: 900, color: locked ? '#64748b' : '#111318' }}>
                            {locked
                              ? `₹${pricing.subscriberPriceInr}/${service.unitLabel}`
                              : `₹${pricing.standardPriceInr}/${service.unitLabel}`}
                            <span
                              style={{
                                fontSize: '11px',
                                fontWeight: 700,
                                color: '#8a94a6',
                                marginLeft: '6px',
                              }}
                            >
                              {locked ? 'Subscriber price' : 'Standard price'}
                            </span>
                          </div>
                          <div style={{ fontSize: '11px', color: '#2557ff', fontWeight: 700, marginTop: '2px' }}>
                            {locked
                              ? `Active subscription required (${pricing.discountPercent}% off ₹${pricing.standardPriceInr})`
                              : `Subscriber price: ₹${pricing.subscriberPriceInr}/${service.unitLabel} (${pricing.discountPercent}% off · Save ₹${pricing.savingsInr})`}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Direct Action Button or Locked Subscription Requirement */}
                    {locked ? (
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button
                          type="button"
                          disabled
                          aria-disabled="true"
                          data-testid={`call-btn-${coach.id}-${service.id}`}
                          style={{
                            flex: 1,
                            minHeight: '42px',
                            borderRadius: '12px',
                            border: '1px dashed #fca5a5',
                            backgroundColor: '#fff1f2',
                            color: '#b91c1c',
                            fontSize: '12px',
                            fontWeight: 800,
                            cursor: 'not-allowed',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '6px',
                          }}
                        >
                          <Lock size={14} />
                          Subscription Required
                        </button>
                        {onOpenPlans && (
                          <button
                            type="button"
                            onClick={onOpenPlans}
                            data-testid={`unlock-service-btn-${coach.id}-${service.id}`}
                            style={{
                              minHeight: '42px',
                              padding: '0 14px',
                              borderRadius: '12px',
                              border: 'none',
                              backgroundColor: '#2557ff',
                              color: '#ffffff',
                              fontSize: '12px',
                              fontWeight: 800,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '5px',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            <Crown size={13} />
                            Subscribe
                          </button>
                        )}
                      </div>
                    ) : (
                      <a
                        href={coach.instagramUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-testid={`call-btn-${coach.id}-${service.id}`}
                        className="touch-target"
                        style={{
                          width: '100%',
                          minHeight: '44px',
                          borderRadius: '12px',
                          border: 'none',
                          backgroundColor: '#2557ff',
                          color: '#ffffff',
                          fontSize: '14px',
                          fontWeight: 800,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '8px',
                          textDecoration: 'none',
                          boxShadow: '0 8px 18px rgba(37, 87, 255, 0.22)',
                        }}
                      >
                        <ExternalLink size={15} />
                        Contact {coach.name} on Instagram
                      </a>
                    )}
                  </div>
                );
              })}
            </div>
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
