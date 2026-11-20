import React from 'react';
import { CalendarCheck, Video, UserRound, Info } from 'lucide-react';
import { coachConfig, isLinkReady } from '../config/coach';

const card: React.CSSProperties = {
  backgroundColor: '#131317',
  border: '1px solid #23232c',
  borderRadius: '14px',
  padding: '16px',
  marginBottom: '16px',
};

export const TalkToCoachScreen: React.FC = () => {
  const { coach, bookingUrl, meetUrl, isSample } = coachConfig;
  const bookingReady = isLinkReady(bookingUrl);
  const meetReady = isLinkReady(meetUrl);

  const linkButton = (label: string, url: string, ready: boolean, icon: React.ReactNode, primary: boolean) => {
    const common: React.CSSProperties = {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: '8px',
      width: '100%',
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
    <div style={{ padding: '20px 16px 90px 16px', maxWidth: '480px', margin: '0 auto' }}>
      <h1 style={{ fontSize: '24px', fontWeight: 800, margin: '0 0 4px 0' }}>
        TALK TO A <span style={{ color: '#ff3b30' }}>COACH</span>
      </h1>
      <p style={{ fontSize: '13px', color: '#8e8e93', margin: '0 0 16px 0' }}>
        Book a short video session and go through your rounds with a real coach.
      </p>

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
  );
};
