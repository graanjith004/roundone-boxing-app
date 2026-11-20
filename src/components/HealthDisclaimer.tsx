import React, { useState } from 'react';
import { ShieldCheck, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { DEFAULT_USER_NAME, sanitizeUserName } from '../lib/userProfile';

export interface HealthDisclaimerProps {
  /** Boxer display name shown in the health check prompt. */
  userName?: string;
  /**
   * Controlled per-session acceptance state (kept in React memory, NOT localStorage,
   * so every browser refresh asks the health check fresh).
   */
  accepted?: boolean;
  /** Highlight with an explicit alert when the user tries to start a workout before confirming. */
  highlightWarning?: boolean;
  onAccept?: () => void;
}

export const HealthDisclaimer: React.FC<HealthDisclaimerProps> = ({
  userName = DEFAULT_USER_NAME,
  accepted: controlledAccepted,
  highlightWarning = false,
  onAccept,
}) => {
  const [localAccepted, setLocalAccepted] = useState<boolean>(false);
  const isAccepted = controlledAccepted !== undefined ? controlledAccepted : localAccepted;
  const [expanded, setExpanded] = useState<boolean>(() => !isAccepted);

  const displayName = sanitizeUserName(userName);

  const handleAccept = () => {
    if (onAccept) {
      onAccept();
    } else {
      setLocalAccepted(true);
    }
    setExpanded(false);
  };

  if (isAccepted && !expanded) {
    return (
      <div
        data-testid="health-disclaimer-compact"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          backgroundColor: '#101914',
          border: '1px solid #1e3d29',
          borderRadius: '10px',
          padding: '8px 12px',
          marginBottom: '12px',
          fontSize: '12px',
          color: '#a7f3d0',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <CheckCircle2 size={14} color="#34c759" style={{ flexShrink: 0 }} />
          <span>Health check confirmed for {displayName}</span>
        </div>
        <button
          type="button"
          onClick={() => setExpanded(true)}
          style={{
            background: 'none',
            border: 'none',
            color: '#8e8e93',
            fontSize: '11px',
            fontWeight: 700,
            textDecoration: 'underline',
            cursor: 'pointer',
            padding: '2px 4px',
          }}
        >
          Review
        </button>
      </div>
    );
  }

  return (
    <section
      id="pre-session-health-check"
      data-testid="health-disclaimer-card"
      role="region"
      aria-label="Pre-Session Health Disclaimer"
      style={{
        backgroundColor: highlightWarning && !isAccepted ? '#261412' : '#1b1610',
        border: highlightWarning && !isAccepted ? '2px solid #ff453a' : '1px solid #5a4318',
        borderRadius: '14px',
        padding: '14px',
        marginBottom: '14px',
        boxShadow: highlightWarning && !isAccepted ? '0 0 0 3px rgba(255, 69, 58, 0.25)' : 'none',
      }}
    >
      {highlightWarning && !isAccepted && (
        <div
          data-testid="health-disclaimer-required-alert"
          role="alert"
          style={{
            backgroundColor: '#3a1616',
            border: '1px solid #ff453a',
            borderRadius: '8px',
            padding: '7px 10px',
            marginBottom: '10px',
            fontSize: '12px',
            fontWeight: 800,
            color: '#ffb3b0',
          }}
        >
          Please confirm the Pre-Session Health Check below before starting a workout session.
        </div>
      )}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <AlertTriangle size={16} color="#ffb800" style={{ flexShrink: 0 }} />
          <span style={{ fontSize: '12px', fontWeight: 900, color: '#ffd166', letterSpacing: '0.04em' }}>
            PRE-SESSION HEALTH CHECK &bull; {displayName.toUpperCase()}
          </span>
        </div>
      </div>
      <ul
        style={{
          margin: '0 0 12px 0',
          paddingLeft: '18px',
          fontSize: '12px',
          color: '#e4e4e7',
          lineHeight: 1.5,
          display: 'flex',
          flexDirection: 'column',
          gap: '4px',
        }}
      >
        <li>Clear at least 2 m of floor space around you before shadowboxing.</li>
        <li>Complete the 3-minute warm-up (arm circles, shoulder rolls, jumping jacks, light shadow footwork) before throwing punches.</li>
        <li>Stop immediately if you feel pain, dizziness, or shortness of breath. Consult a doctor if you have any injury or health condition.</li>
      </ul>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '11px', color: '#a1a1aa' }}>
          <ShieldCheck size={13} color="#34c759" /> Asked every session for your safety.
        </span>
        <button
          type="button"
          onClick={handleAccept}
          data-testid="health-disclaimer-accept"
          style={{
            minHeight: '36px',
            padding: '6px 14px',
            borderRadius: '8px',
            border: 'none',
            backgroundColor: '#ff9500',
            color: '#0a0a0c',
            fontSize: '12px',
            fontWeight: 900,
            cursor: 'pointer',
          }}
        >
          {isAccepted ? 'Close' : 'I Understand'}
        </button>
      </div>
    </section>
  );
};
