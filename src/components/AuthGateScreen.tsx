import React, { useState } from 'react';
import { ExternalLink, LogIn, RefreshCw, ShieldCheck } from 'lucide-react';
import { HealthDisclaimer } from './HealthDisclaimer';
import {
  FormattedAuthError,
  formatFirebaseAuthError,
  isInAppBrowser,
} from '../lib/firebase';
import type { Language } from '../lib/i18n';

export interface AuthGateScreenProps {
  onGoogleSignIn: () => Promise<void>;
  healthAccepted: boolean;
  onAcceptHealth: () => void;
  authError?: unknown;
  language?: Language;
  userAgent?: string;
}

export const AuthGateScreen: React.FC<AuthGateScreenProps> = ({
  onGoogleSignIn,
  healthAccepted,
  onAcceptHealth,
  authError = null,
  language = 'en',
  userAgent,
}) => {
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<FormattedAuthError | null>(null);

  const inAppBrowser = isInAppBrowser(userAgent);

  const handleClick = async () => {
    setBusy(true);
    setLocalError(null);
    try {
      await onGoogleSignIn();
    } catch (err) {
      const formatted = formatFirebaseAuthError(err, language);
      setLocalError(formatted.message ? formatted : null);
    } finally {
      setBusy(false);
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
              {errorToShow.canRetry && (
                <button
                  type="button"
                  onClick={handleClick}
                  disabled={busy}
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
                    cursor: busy ? 'not-allowed' : 'pointer',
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
            disabled={busy}
            data-testid="google-signin-btn"
            className="touch-target"
            style={{
              width: '100%',
              minHeight: '50px',
              borderRadius: '14px',
              border: 'none',
              backgroundColor: '#111318',
              color: '#ffffff',
              fontSize: '15px',
              fontWeight: 800,
              cursor: busy ? 'not-allowed' : 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              boxShadow: '0 8px 20px rgba(17, 19, 24, 0.18)',
            }}
          >
            <LogIn size={17} />
            {busy ? 'Signing in...' : 'Continue with Google'}
          </button>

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
        </div>

        <HealthDisclaimer
          accepted={healthAccepted}
          onAccept={onAcceptHealth}
        />
      </div>
    </div>
  );
};
