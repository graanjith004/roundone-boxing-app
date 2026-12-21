import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, Lock, LogIn, RefreshCw, ShieldCheck } from 'lucide-react';
import { HealthDisclaimer } from './HealthDisclaimer';
import {
  FormattedAuthError,
  formatFirebaseAuthError,
  isInAppBrowser,
} from '../lib/firebase';
import type { Language } from '../lib/i18n';

export const SLOW_SIGN_IN_RECOVERY_MS = 5000;

export interface AuthGateScreenProps {
  onGoogleSignIn: () => Promise<void>;
  onGoogleRedirectSignIn?: () => Promise<void>;
  healthAccepted: boolean;
  onAcceptHealth: () => void;
  authError?: unknown;
  language?: Language;
  userAgent?: string;
  /** Delay before showing popup-hang recovery options (Cancel / redirect fallback). */
  slowSignInDelayMs?: number;
}

export const AuthGateScreen: React.FC<AuthGateScreenProps> = ({
  onGoogleSignIn,
  onGoogleRedirectSignIn,
  healthAccepted,
  onAcceptHealth,
  authError = null,
  language = 'en',
  userAgent,
  slowSignInDelayMs = SLOW_SIGN_IN_RECOVERY_MS,
}) => {
  const [busy, setBusy] = useState(false);
  const [showHangRecovery, setShowHangRecovery] = useState(false);
  const [localError, setLocalError] = useState<FormattedAuthError | null>(null);
  const attemptRef = useRef(0);
  const slowTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearSlowTimer = () => {
    if (slowTimerRef.current !== null) {
      clearTimeout(slowTimerRef.current);
      slowTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearSlowTimer();
    };
  }, []);

  const inAppBrowser = isInAppBrowser(userAgent);

  const handleCancelSignIn = () => {
    attemptRef.current += 1;
    clearSlowTimer();
    setBusy(false);
    setShowHangRecovery(false);
  };

  const handleRedirectFallback = async () => {
    if (!healthAccepted || !onGoogleRedirectSignIn) return;
    const attemptId = ++attemptRef.current;
    clearSlowTimer();
    setBusy(true);
    setShowHangRecovery(false);
    setLocalError(null);
    slowTimerRef.current = setTimeout(() => {
      if (attemptRef.current === attemptId) {
        setShowHangRecovery(true);
      }
    }, slowSignInDelayMs);
    try {
      await onGoogleRedirectSignIn();
    } catch (err) {
      if (attemptRef.current === attemptId) {
        const formatted = formatFirebaseAuthError(err, language);
        if (formatted.code !== 'auth/popup-closed-by-user' && formatted.code !== 'auth/cancelled-popup-request') {
          console.error('[RoundOne Auth] Sign-in error:', formatted.code, err);
        }
        setLocalError(formatted.message ? formatted : null);
      }
    } finally {
      if (attemptRef.current === attemptId) {
        clearSlowTimer();
        setBusy(false);
        setShowHangRecovery(false);
      }
    }
  };

  const handleClick = async () => {
    if (!healthAccepted) return;
    const attemptId = ++attemptRef.current;
    clearSlowTimer();
    setBusy(true);
    setShowHangRecovery(false);
    setLocalError(null);
    slowTimerRef.current = setTimeout(() => {
      if (attemptRef.current === attemptId) {
        setShowHangRecovery(true);
      }
    }, slowSignInDelayMs);
    try {
      await onGoogleSignIn();
    } catch (err) {
      if (attemptRef.current === attemptId) {
        const formatted = formatFirebaseAuthError(err, language);
        if (formatted.code !== 'auth/popup-closed-by-user' && formatted.code !== 'auth/cancelled-popup-request') {
          console.error('[RoundOne Auth] Sign-in error:', formatted.code, err);
        }
        setLocalError(formatted.message ? formatted : null);
      }
    } finally {
      if (attemptRef.current === attemptId) {
        clearSlowTimer();
        setBusy(false);
        setShowHangRecovery(false);
      }
    }
  };

  const formattedPropError: FormattedAuthError | null = authError
    ? formatFirebaseAuthError(authError, language)
    : null;
  const errorToShow: FormattedAuthError | null =
    localError ?? (formattedPropError?.message ? formattedPropError : null);

  return (
    <div
      data-testid="auth-gate-screen"
      style={{
        minHeight: '100vh',
        backgroundColor: '#f5f7fb',
        color: '#111318',
        padding: '28px 18px 40px 18px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <div style={{ width: '100%', maxWidth: '420px' }}>
        <div
          style={{
            backgroundColor: '#ffffff',
            border: '1px solid #eceff5',
            borderRadius: '24px',
            padding: '24px 20px',
            marginBottom: '14px',
            boxShadow: '0 12px 30px rgba(15, 23, 42, 0.06)',
            textAlign: 'center',
          }}
        >
          <div
            style={{
              width: '52px',
              height: '52px',
              borderRadius: '16px',
              backgroundColor: '#2557ff',
              color: '#ffffff',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '20px',
              fontWeight: 900,
              marginBottom: '12px',
              boxShadow: '0 8px 20px rgba(37, 87, 255, 0.25)',
            }}
          >
            R1
          </div>

          <h1
            style={{
              margin: '0 0 6px 0',
              fontSize: '26px',
              fontWeight: 900,
              color: '#111318',
              letterSpacing: '-0.02em',
            }}
          >
            RoundOne AI
          </h1>
          <p
            style={{
              margin: '0 0 20px 0',
              fontSize: '14px',
              color: '#64748b',
              lineHeight: 1.45,
            }}
          >
            On-device AI boxing form coach and guided training.
          </p>

          {inAppBrowser && (
            <div
              data-testid="in-app-browser-hint"
              style={{
                backgroundColor: '#fff7ed',
                border: '1px solid #fed7aa',
                color: '#9a3412',
                borderRadius: '12px',
                padding: '10px 12px',
                fontSize: '12px',
                fontWeight: 700,
                marginBottom: '12px',
                textAlign: 'left',
                display: 'flex',
                alignItems: 'flex-start',
                gap: '8px',
                lineHeight: 1.4,
              }}
            >
              <ExternalLink size={15} style={{ flexShrink: 0, marginTop: '2px' }} />
              <span>
                {language === 'ta'
                  ? 'Chrome-இல் திறக்கவும் — Google உள்நுழைவுக்கு மேல் மெனுவில் "Open in Chrome" அல்லது Safari-ஐத் தேர்ந்தெடுக்கவும்.'
                  : 'Open in Chrome — Google sign-in works best in Chrome or Safari. Tap the menu and choose Open in Chrome.'}
              </span>
            </div>
          )}

          {errorToShow?.message && (
            <div
              role="alert"
              data-testid="auth-gate-error"
              style={{
                backgroundColor: '#fff1f2',
                border: '1px solid #fecaca',
                color: '#b91c1c',
                borderRadius: '12px',
                padding: '10px 12px',
                fontSize: '12px',
                fontWeight: 700,
                marginBottom: '12px',
                textAlign: 'left',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }}
            >
              <span>{errorToShow.message}</span>
              {errorToShow.code &&
                errorToShow.code !== 'auth/popup-closed-by-user' &&
                errorToShow.code !== 'auth/cancelled-popup-request' && (
                  <span
                    data-testid="auth-error-code"
                    style={{ fontSize: '10px', fontWeight: 600, color: '#64748b' }}
                  >
                    Code: {errorToShow.code}
                  </span>
                )}
              {errorToShow.canRetry && (
                <button
                  type="button"
                  onClick={handleClick}
                  disabled={!healthAccepted || busy}
                  data-testid="auth-retry-btn"
                  style={{
                    alignSelf: 'flex-start',
                    minHeight: '32px',
                    padding: '4px 12px',
                    borderRadius: '8px',
                    border: '1px solid #fca5a5',
                    backgroundColor: '#ffffff',
                    color: '#b91c1c',
                    fontSize: '11px',
                    fontWeight: 800,
                    cursor: !healthAccepted || busy ? 'not-allowed' : 'pointer',
                    opacity: !healthAccepted ? 0.6 : 1,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                  }}
                >
                  <RefreshCw size={12} />
                  {language === 'ta' ? 'மீண்டும் முயற்சிக்கவும்' : 'Try again'}
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={handleClick}
            disabled={!healthAccepted || busy}
            data-testid="google-signin-btn"
            className="touch-target"
            style={{
              width: '100%',
              minHeight: '50px',
              borderRadius: '14px',
              border: 'none',
              backgroundColor: healthAccepted ? '#111318' : '#cbd5e1',
              color: healthAccepted ? '#ffffff' : '#475569',
              fontSize: '15px',
              fontWeight: 800,
              cursor: !healthAccepted || busy ? 'not-allowed' : 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              boxShadow: healthAccepted ? '0 8px 20px rgba(17, 19, 24, 0.18)' : 'none',
            }}
          >
            {healthAccepted ? <LogIn size={17} /> : <Lock size={16} />}
            {busy ? 'Signing in...' : 'Continue with Google'}
          </button>

          {!healthAccepted && (
            <div
              data-testid="health-check-first-hint"
              style={{
                marginTop: '10px',
                fontSize: '12px',
                fontWeight: 700,
                color: '#b45309',
                backgroundColor: '#fffbeb',
                border: '1px solid #fde68a',
                borderRadius: '10px',
                padding: '8px 10px',
                lineHeight: 1.4,
              }}
            >
              {language === 'ta'
                ? 'உள்நுழைவதற்கு முன் கீழே உள்ள "I Understand" பொத்தானைத் தட்டவும்.'
                : 'Please tap "I Understand" in the health check below before signing in.'}
            </div>
          )}

          {busy && showHangRecovery && (
            <div
              data-testid="signin-hang-recovery"
              style={{
                marginTop: '12px',
                backgroundColor: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '12px',
                padding: '10px 12px',
                textAlign: 'left',
              }}
            >
              <div
                style={{
                  fontSize: '12px',
                  fontWeight: 700,
                  color: '#334155',
                  marginBottom: '8px',
                  lineHeight: 1.4,
                }}
              >
                {language === 'ta'
                  ? 'தாமதமாகிறதா? இந்த உலாவியில் பாப்-அப் தடுக்கப்பட்டிருக்கலாம்.'
                  : 'Taking longer than expected? Popups may be blocked in this browser.'}
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {onGoogleRedirectSignIn && (
                  <button
                    type="button"
                    onClick={handleRedirectFallback}
                    data-testid="google-redirect-signin-btn"
                    style={{
                      minHeight: '34px',
                      padding: '6px 12px',
                      borderRadius: '8px',
                      border: 'none',
                      backgroundColor: '#2557ff',
                      color: '#ffffff',
                      fontSize: '12px',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    {language === 'ta' ? 'பாப்-அப் இன்றி தொடரவும்' : 'Continue without popup'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleCancelSignIn}
                  data-testid="signin-cancel-btn"
                  style={{
                    minHeight: '34px',
                    padding: '6px 12px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#ffffff',
                    color: '#334155',
                    fontSize: '12px',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  {language === 'ta' ? 'ரத்து செய்' : 'Cancel'}
                </button>
              </div>
            </div>
          )}

          <div
            style={{
              marginTop: '12px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              fontSize: '11px',
              color: '#64748b',
              fontWeight: 600,
            }}
          >
            <ShieldCheck size={13} color="#16a34a" />
            Camera video stays on your device.
          </div>
          <p
            data-testid="auth-privacy-note"
            style={{
              margin: '8px 0 0 0',
              fontSize: '11px',
              color: '#64748b',
              lineHeight: 1.4,
            }}
          >
            We record when you open and leave the app and how many minutes you train, to improve RoundOne. Adults only. You can turn it off and delete it in Profile.
          </p>
        </div>

        <HealthDisclaimer
          accepted={healthAccepted}
          onAccept={onAcceptHealth}
        />
      </div>
    </div>
  );
};
