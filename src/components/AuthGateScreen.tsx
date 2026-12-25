import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, Lock, LogIn, Mail, RefreshCw, ShieldCheck, Users } from 'lucide-react';
import { HealthDisclaimer } from './HealthDisclaimer';
import {
  FormattedAuthError,
  PendingAuthRole,
  formatFirebaseAuthError,
  isInAppBrowser,
} from '../lib/firebase';
import { GUIDED_ONBOARDING_COPY, type Language } from '../lib/i18n';
import { GuidedPointer, GuidedStepHeader, scrollElementIntoViewSafe } from './GuidedStepRing';

export const SLOW_SIGN_IN_RECOVERY_MS = 5000;

export interface AuthGateScreenProps {
  onGoogleSignIn: () => Promise<void>;
  onGoogleRedirectSignIn?: () => Promise<void>;
  onSendEmailLink?: (email: string) => Promise<void>;
  onCompleteEmailLink?: (email: string) => Promise<void>;
  needsEmailLinkConfirmation?: boolean;
  /** Saved or chosen role. Null/undefined means nothing is pre-selected. */
  selectedRole?: PendingAuthRole | null;
  onSelectRole?: (role: PendingAuthRole) => void;
  onClearRole?: () => void;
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
  onSendEmailLink,
  onCompleteEmailLink,
  needsEmailLinkConfirmation = false,
  selectedRole: selectedRoleProp,
  onSelectRole,
  onClearRole,
  healthAccepted,
  onAcceptHealth,
  authError = null,
  language = 'en',
  userAgent,
  slowSignInDelayMs = SLOW_SIGN_IN_RECOVERY_MS,
}) => {
  const copy = GUIDED_ONBOARDING_COPY[language] ?? GUIDED_ONBOARDING_COPY.en;
  const [busy, setBusy] = useState(false);
  const [showHangRecovery, setShowHangRecovery] = useState(false);
  const [localError, setLocalError] = useState<FormattedAuthError | null>(null);
  const [internalRole, setInternalRole] = useState<PendingAuthRole | null>(
    selectedRoleProp ?? null,
  );
  const [editingRole, setEditingRole] = useState(false);
  const [showEmailForm, setShowEmailForm] = useState(false);
  const [emailInput, setEmailInput] = useState('');
  const [emailLinkSentTo, setEmailLinkSentTo] = useState<string | null>(null);
  const [confirmEmailInput, setConfirmEmailInput] = useState('');

  // Controlled when selectedRoleProp is passed (including null), otherwise internal state
  const isControlledRole = selectedRoleProp !== undefined;
  const activeRole: PendingAuthRole | null = isControlledRole ? selectedRoleProp : internalRole;

  const attemptRef = useRef(0);
  const slowTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const step1Ref = useRef<HTMLDivElement | null>(null);
  const step2Ref = useRef<HTMLDivElement | null>(null);
  const step3Ref = useRef<HTMLDivElement | null>(null);

  // Determine the current active guided step (1, 2, or 3)
  const currentStep: 1 | 2 | 3 = !healthAccepted
    ? 1
    : !activeRole || editingRole
      ? 2
      : 3;

  const prevStepRef = useRef<1 | 2 | 3>(currentStep);
  useEffect(() => {
    if (prevStepRef.current !== currentStep) {
      prevStepRef.current = currentStep;
      const target =
        currentStep === 1 ? step1Ref.current : currentStep === 2 ? step2Ref.current : step3Ref.current;
      scrollElementIntoViewSafe(target);
    }
  }, [currentStep]);

  const canSignIn = healthAccepted && activeRole !== null && !editingRole;

  const handleChooseRole = (role: PendingAuthRole) => {
    if (!healthAccepted) return;
    setInternalRole(role);
    setEditingRole(false);
    onSelectRole?.(role);
  };

  const handleChangeRoleClick = () => {
    if (!healthAccepted) return;
    setEditingRole(true);
    setInternalRole(null);
    onClearRole?.();
  };

  const handleSendEmailLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSignIn || busy || !onSendEmailLink) return;
    setBusy(true);
    setLocalError(null);
    setEmailLinkSentTo(null);
    try {
      await onSendEmailLink(emailInput.trim());
      setEmailLinkSentTo(emailInput.trim().toLowerCase());
    } catch (err) {
      const formatted = formatFirebaseAuthError(err, language);
      setLocalError(formatted.message ? formatted : null);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmEmailLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !onCompleteEmailLink) return;
    setBusy(true);
    setLocalError(null);
    try {
      await onCompleteEmailLink(confirmEmailInput.trim());
    } catch (err) {
      const formatted = formatFirebaseAuthError(err, language);
      setLocalError(formatted.message ? formatted : null);
    } finally {
      setBusy(false);
    }
  };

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
    if (!canSignIn || !onGoogleRedirectSignIn) return;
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
    if (!canSignIn) return;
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
      data-current-step={currentStep}
      style={{
        minHeight: '100vh',
        backgroundColor: '#f5f7fb',
        color: '#111318',
        padding: '22px 16px 40px 16px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'flex-start',
      }}
    >
      <div style={{ width: '100%', maxWidth: '420px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {/* Header */}
        <div style={{ textAlign: 'center', padding: '4px 0 2px 0' }}>
          <div
            style={{
              width: '48px',
              height: '48px',
              borderRadius: '14px',
              backgroundColor: '#2557ff',
              color: '#ffffff',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '18px',
              fontWeight: 900,
              marginBottom: '8px',
              boxShadow: '0 8px 20px rgba(37, 87, 255, 0.25)',
            }}
          >
            R1
          </div>
          <h1
            style={{
              margin: '0 0 4px 0',
              fontSize: '24px',
              fontWeight: 900,
              color: '#111318',
              letterSpacing: '-0.02em',
            }}
          >
            RoundOne AI
          </h1>
          <p
            style={{
              margin: 0,
              fontSize: '13px',
              color: '#64748b',
              lineHeight: 1.4,
            }}
          >
            {language === 'ta'
              ? 'உங்கள் போனிலேயே குத்துச்சண்டை வடிவ கண்காணிப்பு மற்றும் வழிகாட்டப்பட்ட பயிற்சி.'
              : 'On-device boxing form tracking and guided training.'}
          </p>
        </div>

        {/* STEP 1: Health check at the top */}
        <div
          ref={step1Ref}
          data-testid="guided-step-1"
          className={currentStep === 1 ? 'guided-ring-active' : undefined}
          style={{
            backgroundColor: '#ffffff',
            border: healthAccepted ? '1.5px solid #86efac' : '1.5px solid #e2e8f0',
            borderRadius: '20px',
            padding: '14px',
            boxShadow: '0 6px 18px rgba(15, 23, 42, 0.04)',
          }}
        >
          {currentStep === 1 && (
            <GuidedPointer label={copy.pointerStep1} testId="guided-pointer-step-1" />
          )}
          <GuidedStepHeader
            stepNumber={1}
            label={copy.step1Label}
            done={healthAccepted}
            active={currentStep === 1}
          />
          <HealthDisclaimer accepted={healthAccepted} onAccept={onAcceptHealth} />
        </div>

        {/* STEP 2: Role choice (nothing pre-selected) */}
        <div
          ref={step2Ref}
          data-testid="guided-step-2"
          className={currentStep === 2 ? 'guided-ring-active' : undefined}
          style={{
            backgroundColor: '#ffffff',
            border:
              activeRole && !editingRole
                ? '1.5px solid #86efac'
                : currentStep === 2
                  ? '2px solid #2557ff'
                  : '1.5px solid #e2e8f0',
            borderRadius: '20px',
            padding: '14px',
            opacity: healthAccepted ? 1 : 0.48,
            transition: 'opacity 180ms ease',
            boxShadow: '0 6px 18px rgba(15, 23, 42, 0.04)',
          }}
        >
          {currentStep === 2 && (
            <GuidedPointer label={copy.pointerStep2} testId="guided-pointer-step-2" />
          )}
          <GuidedStepHeader
            stepNumber={2}
            label={copy.step2Label}
            done={healthAccepted && activeRole !== null && !editingRole}
            active={currentStep === 2}
            rightAction={
              healthAccepted && activeRole !== null && !editingRole ? (
                <button
                  type="button"
                  onClick={handleChangeRoleClick}
                  data-testid="role-change-btn"
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#2557ff',
                    fontSize: '12px',
                    fontWeight: 800,
                    cursor: 'pointer',
                    padding: '4px 6px',
                    textDecoration: 'underline',
                  }}
                >
                  {copy.changeRole}
                </button>
              ) : undefined
            }
          />

          {healthAccepted && activeRole !== null && !editingRole ? (
            <div
              data-testid="selected-role-summary"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                backgroundColor: '#f0fdf4',
                border: '1px solid #bbf7d0',
                borderRadius: '14px',
                padding: '12px 14px',
                fontSize: '14px',
                fontWeight: 800,
                color: '#166534',
              }}
            >
              {activeRole === 'coach' ? <ShieldCheck size={18} /> : <Users size={18} />}
              <span>
                {activeRole === 'coach' ? copy.roleCoachTitle : copy.roleStudentTitle}
              </span>
            </div>
          ) : (
            <div
              data-testid="first-screen-role-cards"
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '10px',
              }}
            >
              <button
                type="button"
                data-testid="role-card-student"
                aria-pressed={activeRole === 'boxer'}
                disabled={!healthAccepted}
                onClick={() => handleChooseRole('boxer')}
                style={{
                  minHeight: '84px',
                  padding: '12px 10px',
                  borderRadius: '16px',
                  border: activeRole === 'boxer' ? '2px solid #2557ff' : '1.5px solid #e2e8f0',
                  backgroundColor: activeRole === 'boxer' ? '#eef2ff' : '#ffffff',
                  color: '#111318',
                  cursor: healthAccepted ? 'pointer' : 'not-allowed',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  textAlign: 'center',
                }}
              >
                <Users size={22} color={activeRole === 'boxer' ? '#2557ff' : '#475569'} />
                <span style={{ fontSize: '14px', fontWeight: 900, lineHeight: 1.25 }}>
                  {copy.roleStudentTitle}
                </span>
              </button>

              <button
                type="button"
                data-testid="role-card-coach"
                aria-pressed={activeRole === 'coach'}
                disabled={!healthAccepted}
                onClick={() => handleChooseRole('coach')}
                style={{
                  minHeight: '84px',
                  padding: '12px 10px',
                  borderRadius: '16px',
                  border: activeRole === 'coach' ? '2px solid #2557ff' : '1.5px solid #e2e8f0',
                  backgroundColor: activeRole === 'coach' ? '#eef2ff' : '#ffffff',
                  color: '#111318',
                  cursor: healthAccepted ? 'pointer' : 'not-allowed',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  textAlign: 'center',
                }}
              >
                <ShieldCheck size={22} color={activeRole === 'coach' ? '#2557ff' : '#475569'} />
                <span style={{ fontSize: '14px', fontWeight: 900, lineHeight: 1.25 }}>
                  {copy.roleCoachTitle}
                </span>
              </button>
            </div>
          )}
        </div>

        {/* STEP 3: Sign in */}
        <div
          ref={step3Ref}
          data-testid="guided-step-3"
          className={currentStep === 3 ? 'guided-ring-active' : undefined}
          style={{
            backgroundColor: '#ffffff',
            border: currentStep === 3 ? '2px solid #2557ff' : '1.5px solid #e2e8f0',
            borderRadius: '20px',
            padding: '16px 14px',
            opacity: canSignIn ? 1 : 0.48,
            transition: 'opacity 180ms ease',
            boxShadow: '0 6px 18px rgba(15, 23, 42, 0.04)',
            textAlign: 'center',
          }}
        >
          {currentStep === 3 && (
            <GuidedPointer label={copy.pointerStep3} testId="guided-pointer-step-3" />
          )}
          <GuidedStepHeader
            stepNumber={3}
            label={copy.step3Label}
            done={false}
            active={currentStep === 3}
          />

          {needsEmailLinkConfirmation && onCompleteEmailLink && (
            <form
              onSubmit={(e) => void handleConfirmEmailLink(e)}
              data-testid="email-link-other-device-form"
              style={{
                backgroundColor: '#eff6ff',
                border: '1px solid #bfdbfe',
                borderRadius: '14px',
                padding: '12px',
                marginBottom: '12px',
                textAlign: 'left',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }}
            >
              <strong style={{ fontSize: '14px', color: '#1e3a8a' }}>
                {language === 'ta'
                  ? 'மின்னஞ்சல் இணைப்பை உறுதிப்படுத்தவும்'
                  : 'Confirm your email to finish sign-in'}
              </strong>
              <p style={{ margin: 0, fontSize: '14px', color: '#334155', lineHeight: 1.4 }}>
                {language === 'ta'
                  ? 'நீங்கள் இந்த இணைப்பை வேறு சாதனத்தில் திறந்தீர்கள். தொடர உங்கள் மின்னஞ்சலை மீண்டும் உள்ளிடவும்.'
                  : 'You opened this sign-in link on another device. Enter the same email address to finish signing in.'}
              </p>
              <input
                type="email"
                required
                value={confirmEmailInput}
                onChange={(e) => setConfirmEmailInput(e.target.value)}
                placeholder="you@example.com"
                data-testid="email-link-confirm-input"
                style={{
                  width: '100%',
                  minHeight: '44px',
                  borderRadius: '10px',
                  border: '1px solid #93c5fd',
                  padding: '0 12px',
                  fontSize: '14px',
                  boxSizing: 'border-box',
                }}
              />
              <button
                type="submit"
                disabled={busy}
                data-testid="email-link-confirm-btn"
                style={{
                  minHeight: '44px',
                  borderRadius: '10px',
                  border: 'none',
                  backgroundColor: '#2557ff',
                  color: '#ffffff',
                  fontSize: '14px',
                  fontWeight: 800,
                  cursor: busy ? 'not-allowed' : 'pointer',
                }}
              >
                {language === 'ta' ? 'உள்நுழைவை முடிக்கவும்' : 'Complete sign-in'}
              </button>
            </form>
          )}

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
                  disabled={!canSignIn || busy}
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
                    cursor: !canSignIn || busy ? 'not-allowed' : 'pointer',
                    opacity: !canSignIn ? 0.6 : 1,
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
            disabled={!canSignIn || busy}
            data-testid="google-signin-btn"
            className="touch-target"
            style={{
              width: '100%',
              minHeight: '50px',
              borderRadius: '14px',
              border: 'none',
              backgroundColor: canSignIn ? '#111318' : '#cbd5e1',
              color: canSignIn ? '#ffffff' : '#475569',
              fontSize: '15px',
              fontWeight: 800,
              cursor: !canSignIn || busy ? 'not-allowed' : 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              boxShadow: canSignIn ? '0 8px 20px rgba(17, 19, 24, 0.18)' : 'none',
            }}
          >
            {canSignIn ? <LogIn size={17} /> : <Lock size={16} />}
            {busy ? 'Signing in...' : 'Continue with Google'}
          </button>

          <button
            type="button"
            onClick={() => {
              if (!canSignIn) return;
              setShowEmailForm((v) => !v);
              setLocalError(null);
            }}
            disabled={!canSignIn || busy}
            data-testid="email-signin-toggle-btn"
            className="touch-target"
            style={{
              width: '100%',
              minHeight: '48px',
              marginTop: '10px',
              borderRadius: '14px',
              border: '1.5px solid #cbd5e1',
              backgroundColor: canSignIn ? '#ffffff' : '#f1f5f9',
              color: canSignIn ? '#111318' : '#64748b',
              fontSize: '15px',
              fontWeight: 800,
              cursor: !canSignIn || busy ? 'not-allowed' : 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
            }}
          >
            <Mail size={17} />
            {language === 'ta' ? 'மின்னஞ்சல் மூலம் தொடரவும்' : 'Continue with email'}
          </button>

          {showEmailForm && canSignIn && (
            <form
              onSubmit={(e) => void handleSendEmailLink(e)}
              data-testid="email-signin-form"
              style={{
                marginTop: '10px',
                backgroundColor: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '14px',
                padding: '12px',
                textAlign: 'left',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }}
            >
              <label style={{ fontSize: '14px', fontWeight: 700, color: '#334155' }}>
                {language === 'ta'
                  ? 'கடவுச்சொல் இல்லாமல் உள்நுழைவு இணைப்பைப் பெற மின்னஞ்சலை உள்ளிடவும்:'
                  : 'Enter your email for a passwordless sign-in link:'}
              </label>
              <input
                type="email"
                required
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="you@example.com"
                data-testid="email-signin-input"
                style={{
                  width: '100%',
                  minHeight: '44px',
                  borderRadius: '10px',
                  border: '1px solid #cbd5e1',
                  padding: '0 12px',
                  fontSize: '14px',
                  boxSizing: 'border-box',
                }}
              />
              <button
                type="submit"
                disabled={!canSignIn || busy || !emailInput.trim()}
                data-testid="email-signin-send-btn"
                style={{
                  minHeight: '44px',
                  borderRadius: '10px',
                  border: 'none',
                  backgroundColor: '#2557ff',
                  color: '#ffffff',
                  fontSize: '14px',
                  fontWeight: 800,
                  cursor: !canSignIn || busy ? 'not-allowed' : 'pointer',
                }}
              >
                {language === 'ta' ? 'உள்நுழைவு இணைப்பை அனுப்பு' : 'Send sign-in link'}
              </button>
              {emailLinkSentTo && (
                <div
                  data-testid="email-signin-sent-msg"
                  style={{
                    fontSize: '14px',
                    fontWeight: 700,
                    color: '#166534',
                    backgroundColor: '#dcfce7',
                    borderRadius: '10px',
                    padding: '8px 10px',
                  }}
                >
                  {language === 'ta'
                    ? `${emailLinkSentTo} என்ற மின்னஞ்சலுக்கு இணைப்பு அனுப்பப்பட்டது. அதைத் தட்டி உள்நுழையவும்.`
                    : `Sign-in link sent to ${emailLinkSentTo}. Open your email and tap the link to sign in.`}
                </div>
              )}
            </form>
          )}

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
                ? 'உள்நுழைவதற்கு முன் மேலே உள்ள "I Understand" பொத்தானைத் தட்டவும்.'
                : 'Complete Step 1 ("I Understand") and Step 2 above before signing in.'}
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
      </div>
    </div>
  );
};
