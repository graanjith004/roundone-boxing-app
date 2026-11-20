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
  backgroundColor: '#131317',
  border: '1px solid #242430',
  borderRadius: '16px',
  padding: '16px',
  marginBottom: '16px',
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
      style={{ padding: '14px 16px 96px 16px', maxWidth: '480px', margin: '0 auto' }}
    >
      {/* Header */}
      <div style={{ marginBottom: '12px' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '8px',
            flexWrap: 'wrap',
            marginBottom: '4px',
          }}
        >
          <h1 style={{ fontSize: '24px', fontWeight: 900, margin: 0, letterSpacing: '-0.02em' }}>
            COACH <span style={{ color: '#ff3b30' }}>TALK</span>
          </h1>
          <span
            data-testid="coach-pricing-tier-badge"
            style={{
              fontSize: '11px',
              fontWeight: 800,
              color: isSubscribed ? '#34c759' : '#ffb800',
              backgroundColor: isSubscribed ? '#0d2818' : '#221a0f',
              border: `1px solid ${isSubscribed ? '#1e4a2b' : '#5a4318'}`,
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
        <p style={{ fontSize: '13px', color: '#a1a1aa', margin: 0, lineHeight: 1.45 }}>
          Connect with our boxing coaches for sparring, form reviews, and live calls. Use each coach&apos;s Instagram profile to arrange a session.
        </p>
      </div>

      {/* Subscription Pricing Status Banner */}
      <div
        data-testid="coach-subscription-banner"
        style={{
          backgroundColor: isSubscribed ? '#0d2216' : '#1b1610',
          border: `1px solid ${isSubscribed ? '#1f4d30' : '#5a4318'}`,
          borderRadius: '12px',
          padding: '12px',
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
              color: isSubscribed ? '#34c759' : '#ffd166',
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
          <div style={{ fontSize: '12px', color: '#d1d1d6', lineHeight: 1.4 }}>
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
              padding: '6px 12px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: '#ff3b30',
              color: '#fff',
              fontSize: '12px',
              fontWeight: 900,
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
                borderBottom: '1px solid #22222d',
              }}
            >
              <div
                style={{
                  width: '68px',
                  height: '68px',
                  borderRadius: '50%',
                  overflow: 'hidden',
                  border: '2px solid #ff3b30',
                  backgroundColor: '#1f1f2a',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                {photoFailed ? (
                  <span style={{ fontSize: '20px', fontWeight: 900, color: '#fff' }}>{initials}</span>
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
                    style={{ fontSize: '20px', fontWeight: 900, margin: 0, color: '#fff' }}
                  >
                    {coach.name}
                  </h2>
                  <span
                    style={{
                      fontSize: '10px',
                      fontWeight: 800,
                      color: '#34c759',
                      backgroundColor: '#0d2818',
                      border: '1px solid #1e4a2b',
                      borderRadius: '999px',
                      padding: '2px 7px',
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
                    color: '#f472b6',
                    backgroundColor: '#261422',
                    border: '1px solid #592448',
                    borderRadius: '8px',
                    padding: '4px 10px',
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
                fontWeight: 800,
                color: '#8e8e93',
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
                      backgroundColor: locked ? '#121116' : '#0f0f15',
                      border: `1px solid ${locked ? '#3d2224' : '#252534'}`,
                      borderRadius: '12px',
                      padding: '12px',
                      opacity: locked ? 0.92 : 1,
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        gap: '8px',
                        marginBottom: '6px',
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: '15px', fontWeight: 900, color: '#fff' }}>
                          {service.name}
                        </div>
                        <div style={{ fontSize: '12px', color: '#a1a1aa', marginTop: '2px', lineHeight: 1.4 }}>
                          {service.description}
                        </div>
                      </div>

                      {/* Availability Pill */}
                      <span
                        data-testid={`service-availability-${coach.id}-${service.id}`}
                        style={{
                          fontSize: '10px',
                          fontWeight: 800,
                          color: locked ? '#ff9995' : isSubscribed ? '#34c759' : '#e4e4e7',
                          backgroundColor: locked ? '#2b1414' : isSubscribed ? '#0d2818' : '#1c1c28',
                          border: `1px solid ${locked ? '#632222' : isSubscribed ? '#1e4a2b' : '#323244'}`,
                          borderRadius: '999px',
                          padding: '3px 8px',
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
                        backgroundColor: '#151520',
                        border: '1px solid #242434',
                        borderRadius: '8px',
                        padding: '8px 10px',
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
                            <span style={{ fontSize: '17px', fontWeight: 900, color: '#34c759' }}>
                              ₹{pricing.subscriberPriceInr}
                              <span style={{ fontSize: '11px', fontWeight: 700, color: '#a7f3d0' }}>
                                /{service.unitLabel}
                              </span>
                            </span>
                            <span
                              style={{
                                fontSize: '12px',
                                fontWeight: 700,
                                color: '#71717a',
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
                              color: '#34c759',
                              backgroundColor: '#0d2818',
                              border: '1px solid #1e4a2b',
                              borderRadius: '6px',
                              padding: '2px 7px',
                            }}
                          >
                            {pricing.discountPercent}% Subscriber Discount · Save ₹{pricing.savingsInr}
                          </span>
                        </>
                      ) : (
                        <>
                          <div>
                            <div style={{ fontSize: '16px', fontWeight: 900, color: locked ? '#a1a1aa' : '#fff' }}>
                              {locked
                                ? `₹${pricing.subscriberPriceInr}/${service.unitLabel}`
                                : `₹${pricing.standardPriceInr}/${service.unitLabel}`}
                              <span
                                style={{
                                  fontSize: '11px',
                                  fontWeight: 700,
                                  color: '#8e8e93',
                                  marginLeft: '6px',
                                }}
                              >
                                {locked ? 'Subscriber price' : 'Standard price'}
                              </span>
                            </div>
                            <div style={{ fontSize: '11px', color: '#ffd166', fontWeight: 700, marginTop: '2px' }}>
                              {locked
                                ? `Active subscription required (${pricing.discountPercent}% off ₹${pricing.standardPriceInr})`
                                : `Subscriber price: ₹${pricing.subscriberPriceInr}/${service.unitLabel} (${pricing.discountPercent}% off · Save ₹${pricing.savingsInr})`}
                            </div>
                          </div>
                        </>
                      )}
                    </div>

                    {/* Direct Call Button or Locked Subscription Requirement */}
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
                            borderRadius: '10px',
                            border: '1px dashed #52292b',
                            backgroundColor: '#1b1315',
                            color: '#8e8e93',
                            fontSize: '13px',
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
                              padding: '0 12px',
                              borderRadius: '10px',
                              border: 'none',
                              backgroundColor: '#ff3b30',
                              color: '#fff',
                              fontSize: '12px',
                              fontWeight: 900,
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
                          borderRadius: '10px',
                          border: 'none',
                          backgroundColor: '#16a34a',
                          color: '#fff',
                          fontSize: '14px',
                          fontWeight: 900,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '8px',
                          textDecoration: 'none',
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
          backgroundColor: '#101a14',
          border: '1px solid #1e422b',
          borderRadius: '10px',
          padding: '10px 12px',
          fontSize: '12px',
          color: '#a7f3d0',
        }}
      >
        <ShieldCheck size={16} color="#34c759" style={{ flexShrink: 0 }} />
        <span>Privacy first: your camera video stays on your device and is never shared.</span>
      </div>

    </div>
  );
};
