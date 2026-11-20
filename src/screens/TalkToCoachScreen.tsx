import React, { useState } from 'react';
import { CalendarCheck, Video, UserRound, Info, ShieldCheck, Check, Ban } from 'lucide-react';
import { coachConfig, isLinkReady } from '../config/coach';
import { RoundReview } from '../types';
import {
  COACH_SHARE_EXCLUDED,
  COACH_SHARE_INCLUDED,
  PLAN_PRICING,
  agreeCoachConsent,
  buildCoachSharePayload,
  canShowCoachLinks,
  createCoachConsentState,
  revokeCoachConsent,
} from '../lib/plan';

interface TalkToCoachScreenProps {
  lastRound?: RoundReview;
}

const card: React.CSSProperties = {
  backgroundColor: '#131317',
  border: '1px solid #23232c',
  borderRadius: '14px',
  padding: '16px',
  marginBottom: '16px',
};

export const TalkToCoachScreen: React.FC<TalkToCoachScreenProps> = ({ lastRound }) => {
  const [consent, setConsent] = useState(() => createCoachConsentState());
  const { coach, bookingUrl, meetUrl, isSample } = coachConfig;
  const bookingReady = isLinkReady(bookingUrl);
  const meetReady = isLinkReady(meetUrl);
  const showCoachLinks = canShowCoachLinks(consent);
  const preview = lastRound ? buildCoachSharePayload(lastRound) : null;

  const linkButton = (label: string, url: string, ready: boolean, icon: React.ReactNode, primary: boolean) => {
    const common: React.CSSProperties = {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: '8px',
      width: '100%',
      minHeight: '48px',
      padding: '14px',
      borderRadius: '12px',
      fontSize: '15px',
      fontWeight: 800,
      textDecoration: 'none',
      boxSizing: 'border-box',
    };
    if (!ready) {
      return (
        <button
          disabled
          data-testid={`link-${label}`}
          style={{ ...common, backgroundColor: '#23232c', color: '#71717a', border: '1px dashed #3a3a44', cursor: 'not-allowed' }}
        >
          {icon} {label} (link not set yet)
        </button>
      );
    }
    return (
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        data-testid={`link-${label}`}
        style={{
          ...common,
          backgroundColor: primary ? '#ff3b30' : '#1a1a24',
          color: '#fff',
          border: primary ? 'none' : '1px solid #3a3a5e',
        }}
      >
        {icon} {label}
      </a>
    );
  };

  return (
    <div style={{ padding: '16px 16px 96px 16px', maxWidth: '480px', margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '4px', flexWrap: 'wrap' }}>
        <h1 style={{ fontSize: '24px', fontWeight: 900, margin: 0 }}>
          COACH <span style={{ color: '#ff3b30' }}>REVIEW</span>
        </h1>
        <span
          style={{
            fontSize: '11px',
            fontWeight: 800,
            color: '#ffb800',
            backgroundColor: '#1f1915',
            border: '1px solid #4a3018',
            borderRadius: '8px',
            padding: '4px 8px',
            whiteSpace: 'nowrap',
          }}
        >
          {PLAN_PRICING.coachReview.reviewLabel} · {PLAN_PRICING.coachReview.liveCallLabel}
        </span>
      </div>
      <p style={{ fontSize: '13px', color: '#8e8e93', margin: '0 0 16px 0' }}>
        Get written notes or book a live Google Meet review with a real boxing coach.
      </p>

      {!showCoachLinks ? (
        <div data-testid="coach-consent-screen">
          <div style={{ ...card, border: '1px solid #2e2e3c' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
              <ShieldCheck size={20} color="#34c759" />
              <h2 style={{ fontSize: '16px', fontWeight: 800, margin: 0 }}>
                Review what is shared before booking
              </h2>
            </div>
            <p style={{ fontSize: '13px', color: '#a1a1aa', margin: '0 0 14px 0', lineHeight: 1.45 }}>
              Nothing is shared with a coach until you tap Agree. Only the summary metrics below go to the coach:
            </p>

            {/* What WILL be shared */}
            <div
              style={{
                backgroundColor: '#101a14',
                border: '1px solid #1e422b',
                borderRadius: '12px',
                padding: '12px',
                marginBottom: '12px',
              }}
            >
              <div style={{ fontSize: '11px', fontWeight: 800, color: '#34c759', letterSpacing: '0.05em', marginBottom: '8px' }}>
                SHARED WITH COACH
              </div>
              <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {COACH_SHARE_INCLUDED.map((item) => (
                  <li key={item} style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', fontSize: '13px', color: '#e4e4e7' }}>
                    <Check size={15} color="#34c759" style={{ flexShrink: 0, marginTop: '2px' }} />
                    <span>
                      <strong>{item}</strong>
                      {item === 'Round scores' && preview ? ` (e.g. latest ${preview.roundScore}/100)` : ''}
                      {item === 'Top 3 fixes' && preview && preview.topFixes.length > 0
                        ? ` (${preview.topFixes.join(', ')})`
                        : ''}
                      {item === 'Workout minutes' && preview ? ` (e.g. ${preview.workoutMinutes} min)` : ''}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            {/* What is NEVER shared */}
            <div
              style={{
                backgroundColor: '#1f1314',
                border: '1px solid #4a1f21',
                borderRadius: '12px',
                padding: '12px',
                marginBottom: '16px',
              }}
            >
              <div style={{ fontSize: '11px', fontWeight: 800, color: '#ff453a', letterSpacing: '0.05em', marginBottom: '6px' }}>
                NEVER SHARED
              </div>
              {COACH_SHARE_EXCLUDED.map((item) => (
                <div key={item} style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', fontSize: '13px', color: '#ffb3b0' }}>
                  <Ban size={15} color="#ff453a" style={{ flexShrink: 0, marginTop: '2px' }} />
                  <span>{item}</span>
                </div>
              ))}
            </div>

            <button
              type="button"
              data-testid="coach-consent-agree"
              onClick={() => setConsent(agreeCoachConsent())}
              className="touch-target"
              style={{
                width: '100%',
                minHeight: '48px',
                backgroundColor: '#ff3b30',
                color: '#fff',
                border: 'none',
                borderRadius: '12px',
                fontSize: '15px',
                fontWeight: 900,
                cursor: 'pointer',
              }}
            >
              Agree &amp; Show Coach Booking
            </button>
          </div>
        </div>
      ) : (
        <div data-testid="coach-booking-section">
          {/* Consent confirmed bar */}
          <div
            data-testid="coach-consent-confirmed"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              backgroundColor: '#101a14',
              border: '1px solid #1e422b',
              borderRadius: '10px',
              padding: '8px 12px',
              marginBottom: '14px',
              fontSize: '12px',
              color: '#a7f3d0',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <ShieldCheck size={15} color="#34c759" style={{ flexShrink: 0 }} />
              <span>Sharing agreed: scores, top 3 fixes &amp; minutes only (never video).</span>
            </div>
            <button
              type="button"
              data-testid="coach-consent-revoke"
              onClick={() => setConsent(revokeCoachConsent())}
              style={{
                background: 'none',
                border: '1px solid #2e5e3f',
                color: '#d1fae5',
                borderRadius: '6px',
                padding: '4px 8px',
                fontSize: '11px',
                fontWeight: 700,
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              Revoke
            </button>
          </div>

          {isSample && (
            <div
              data-testid="sample-banner"
              style={{
                display: 'flex',
                gap: '8px',
                alignItems: 'flex-start',
                backgroundColor: '#2a1f0d',
                border: '1px solid #5a4318',
                color: '#ffb340',
                borderRadius: '10px',
                padding: '10px 12px',
                fontSize: '12px',
                marginBottom: '16px',
              }}
            >
              <Info size={16} style={{ flexShrink: 0, marginTop: '1px' }} />
              <span>
                <b>Sample coach.</b> This profile and the booking links are placeholders for a demo. No real coach is booked
                from this screen yet.
              </span>
            </div>
          )}

          <div style={card}>
            <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
              <div
                style={{
                  width: '56px',
                  height: '56px',
                  borderRadius: '50%',
                  backgroundColor: '#1f1f26',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <UserRound size={28} color="#8e8e93" />
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '18px', fontWeight: 800 }}>{coach.name}</span>
                  {isSample && (
                    <span
                      style={{
                        fontSize: '10px',
                        fontWeight: 800,
                        color: '#ff9500',
                        border: '1px solid #5a4318',
                        borderRadius: '6px',
                        padding: '2px 6px',
                        letterSpacing: '0.04em',
                      }}
                    >
                      SAMPLE COACH
                    </span>
                  )}
                </div>
                <div style={{ fontSize: '13px', color: '#a1a1aa' }}>{coach.title}</div>
                <div style={{ fontSize: '12px', color: '#71717a' }}>{coach.gym}</div>
              </div>
            </div>
            <p style={{ fontSize: '13px', color: '#d1d1d6', margin: '12px 0 8px 0' }}>{coach.bio}</p>
            <div style={{ display: 'flex', gap: '16px', fontSize: '12px', color: '#a1a1aa', flexWrap: 'wrap' }}>
              <span>Languages: <b>{coach.languages.join(', ')}</b></span>
              <span>Session: <b>{coach.sessionMinutes} min</b></span>
              <span><b>{coach.sessionPrice}</b></span>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {linkButton('Book a session', bookingUrl, bookingReady, <CalendarCheck size={18} />, true)}
            {linkButton('Join Google Meet', meetUrl, meetReady, <Video size={18} />, false)}
          </div>

          {(!bookingReady || !meetReady) && (
            <p style={{ fontSize: '12px', color: '#8e8e93', marginTop: '14px' }}>
              Placeholder links: put your real Google Calendar appointment page and Google Meet link in
              <code style={{ color: '#d1d1d6' }}> src/config/coach.config.json</code>, set <code style={{ color: '#d1d1d6' }}>isSample</code> to
              false, then rebuild.
            </p>
          )}
        </div>
      )}
    </div>
  );
};
