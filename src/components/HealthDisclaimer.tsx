import React, { useState } from 'react';
import { ShieldCheck, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { DEFAULT_USER_NAME, sanitizeUserName } from '../lib/userProfile';
import { toLocalDateKey } from '../lib/activity';
import type { StorageLike } from '../lib/plan';

export const HEALTH_DISCLAIMER_STORAGE_PREFIX = 'roundone_health_ack_v1_';

export function getHealthAckStorageKey(uid?: string | null): string {
  return `${HEALTH_DISCLAIMER_STORAGE_PREFIX}${(uid ?? '').trim() || 'anon'}`;
}

function getLocalStorageSafe(storage?: StorageLike | null): StorageLike | null {
  if (storage !== undefined) return storage;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // ignore
  }
  return null;
}

export function hasAcceptedHealthToday(
  uid?: string | null,
  storage?: StorageLike | null,
  now: Date = new Date(),
): boolean {
  const target = getLocalStorageSafe(storage);
  if (!target) return false;
  const today = toLocalDateKey(now);
  try {
    if (uid && target.getItem(getHealthAckStorageKey(uid)) === today) {
      return true;
    }
    // Also honor pre-sign-in acceptance on the same device & day
    if (target.getItem(getHealthAckStorageKey('anon')) === today) {
      return true;
    }
  } catch {
    // ignore
  }
  return false;
}

export function recordHealthAcceptedToday(
  uid?: string | null,
  storage?: StorageLike | null,
  now: Date = new Date(),
): void {
  const target = getLocalStorageSafe(storage);
  if (!target) return;
  const today = toLocalDateKey(now);
  try {
    target.setItem(getHealthAckStorageKey(uid), today);
    target.setItem(getHealthAckStorageKey('anon'), today);
  } catch {
    // ignore
  }
}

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
          backgroundColor: '#ecfdf5',
          border: '1px solid #a7f3d0',
          borderRadius: '14px',
          padding: '10px 14px',
          marginBottom: '14px',
          fontSize: '12px',
          fontWeight: 700,
          color: '#15803d',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <CheckCircle2 size={15} color="#16a34a" style={{ flexShrink: 0 }} />
          <span>Health check confirmed for {displayName}</span>
        </div>
        <button
          type="button"
          onClick={() => setExpanded(true)}
          style={{
            background: 'none',
            border: 'none',
            color: '#2557ff',
            fontSize: '11px',
            fontWeight: 800,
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
        backgroundColor: highlightWarning && !isAccepted ? '#fff1f2' : '#ffffff',
        border: highlightWarning && !isAccepted ? '1.5px solid #ef4444' : '1px solid #eceff5',
        borderRadius: '20px',
        padding: '16px',
        marginBottom: '14px',
        boxShadow:
          highlightWarning && !isAccepted
            ? '0 8px 24px rgba(239, 68, 68, 0.14)'
            : '0 8px 22px rgba(15, 23, 42, 0.05)',
      }}
    >
      {highlightWarning && !isAccepted && (
        <div
          data-testid="health-disclaimer-required-alert"
          role="alert"
          style={{
            backgroundColor: '#fee2e2',
            border: '1px solid #fca5a5',
            borderRadius: '10px',
            padding: '8px 10px',
            marginBottom: '10px',
            fontSize: '12px',
            fontWeight: 800,
            color: '#b91c1c',
          }}
        >
          Please confirm the Pre-Session Health Check below before starting a workout session.
        </div>
      )}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span
            style={{
              width: '28px',
              height: '28px',
              borderRadius: '50%',
              backgroundColor: '#fef3c7',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <AlertTriangle size={14} color="#d97706" />
          </span>
          <span style={{ fontSize: '12px', fontWeight: 900, color: '#111318', letterSpacing: '0.02em' }}>
            PRE-SESSION HEALTH CHECK &bull; {displayName.toUpperCase()}
          </span>
        </div>
      </div>
      <ul
        style={{
          margin: '0 0 14px 0',
          paddingLeft: '18px',
          fontSize: '12px',
          color: '#475569',
          lineHeight: 1.55,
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
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '11px', color: '#64748b', fontWeight: 600 }}>
          <ShieldCheck size={14} color="#16a34a" /> Asked once a day for your safety.
        </span>
        <button
          type="button"
          onClick={handleAccept}
          data-testid="health-disclaimer-accept"
          style={{
            minHeight: '38px',
            padding: '6px 16px',
            borderRadius: '999px',
            border: 'none',
            backgroundColor: '#2557ff',
            color: '#ffffff',
            fontSize: '12px',
            fontWeight: 800,
            cursor: 'pointer',
            boxShadow: '0 6px 14px rgba(37, 87, 255, 0.24)',
          }}
        >
          {isAccepted ? 'Close' : 'I Understand'}
        </button>
      </div>
    </section>
  );
};
