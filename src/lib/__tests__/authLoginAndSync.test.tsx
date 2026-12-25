// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Auth, UserCredential } from 'firebase/auth';
import {
  POPUP_REDIRECT_FALLBACK_CODES,
  completeGoogleRedirectSignIn,
  formatFirebaseAuthError,
  isInAppBrowser,
  resetRedirectResultCacheForTests,
  signInWithGoogle,
  signInWithGoogleRedirect,
} from '../firebase';
import { AuthGateScreen } from '../../components/AuthGateScreen';
import { App } from '../../App';
import {
  StoreBackend,
  buildFallbackLocalUser,
  createMemoryStoreBackend,
  syncUserOnSignIn,
} from '../firestoreStore';

afterEach(() => {
  cleanup();
  resetRedirectResultCacheForTests();
  vi.restoreAllMocks();
});

describe('Part A: Mobile Google sign-in, redirect fallback, plain EN/TA errors, and in-app browser hint', () => {
  it('signs in with popup first and falls back to signInWithRedirect on mobile/popup error codes', async () => {
    const fakeAuth = {} as Auth;
    const popupOk = vi.fn().mockResolvedValue({
      user: { uid: 'u-pop', email: 'Boxer@Example.com', displayName: 'Arjun' },
    } as unknown as UserCredential);
    const redirectSpy = vi.fn().mockResolvedValue(undefined);

    const summary = await signInWithGoogle({
      auth: fakeAuth,
      popupFn: popupOk,
      redirectFn: redirectSpy,
    });
    expect(summary).toEqual({ uid: 'u-pop', email: 'boxer@example.com', displayName: 'Arjun' });
    expect(redirectSpy).not.toHaveBeenCalled();

    for (const code of POPUP_REDIRECT_FALLBACK_CODES) {
      const popupFail = vi.fn().mockRejectedValue(Object.assign(new Error(`Firebase: Error (${code}).`), { code }));
      const redir = vi.fn().mockResolvedValue(undefined);
      const res = await signInWithGoogle({
        auth: fakeAuth,
        popupFn: popupFail,
        redirectFn: redir,
      });
      expect(res).toBeNull();
      expect(redir).toHaveBeenCalledTimes(1);
    }

    // Non-popup errors (e.g. unauthorized domain) propagate instead of redirecting
    const domainFail = vi.fn().mockRejectedValue(
      Object.assign(new Error('Firebase: Error (auth/unauthorized-domain).'), {
        code: 'auth/unauthorized-domain',
      }),
    );
    const redirNotCalled = vi.fn();
    await expect(
      signInWithGoogle({ auth: fakeAuth, popupFn: domainFail, redirectFn: redirNotCalled }),
    ).rejects.toThrow();
    expect(redirNotCalled).not.toHaveBeenCalled();
  });

  it('completes redirect sign-in on startup via getRedirectResult', async () => {
    const fakeAuth = {} as Auth;
    const redirectResultFn = vi.fn().mockResolvedValue({
      user: { uid: 'u-redir', email: 'Mobile@Example.com', displayName: 'Priya' },
    } as unknown as UserCredential);

    const result = await completeGoogleRedirectSignIn({
      auth: fakeAuth,
      redirectResultFn,
    });
    expect(result).toEqual({ uid: 'u-redir', email: 'mobile@example.com', displayName: 'Priya' });
    expect(redirectResultFn).toHaveBeenCalledTimes(1);
  });

  it('formats Firebase errors in English and Tamil and never exposes "Firebase: Error (...)"', () => {
    const cases = [
      {
        err: { code: 'auth/popup-blocked', message: 'Firebase: Error (auth/popup-blocked).' },
        enContains: 'Open this page in Chrome or Safari and try again',
        taContains: 'Chrome',
        canRetry: true,
      },
      {
        err: { code: 'auth/network-request-failed', message: 'Firebase: Error (auth/network-request-failed).' },
        enContains: 'Network error',
        taContains: 'இணைய',
        canRetry: true,
      },
      {
        err: { code: 'auth/unauthorized-domain', message: 'Firebase: Error (auth/unauthorized-domain).' },
        enContains: 'This site is not allowed to sign in yet. Contact support.',
        taContains: 'அனுமதி இல்லை',
        canRetry: false,
      },
      {
        err: new Error('Firebase: Error (auth/internal-error).'),
        enContains: 'try again',
        taContains: 'முயற்சிக்கவும்',
        canRetry: true,
      },
    ];

    for (const c of cases) {
      const en = formatFirebaseAuthError(c.err, 'en');
      const ta = formatFirebaseAuthError(c.err, 'ta');
      expect(en.message).toBeTruthy();
      expect(ta.message).toBeTruthy();
      expect(en.message!.toLowerCase()).toContain(c.enContains.toLowerCase());
      expect(ta.message!).toContain(c.taContains);
      expect(en.message!).not.toContain('Firebase: Error');
      expect(ta.message!).not.toContain('Firebase: Error');
      expect(en.canRetry).toBe(c.canRetry);
    }

    // Cancelled errors show nothing
    expect(formatFirebaseAuthError({ code: 'auth/popup-closed-by-user' }, 'en')).toEqual({
      message: null,
      canRetry: false,
    });
    expect(formatFirebaseAuthError({ code: 'auth/cancelled-popup-request' }, 'ta')).toEqual({
      message: null,
      canRetry: false,
    });
  });

  it('detects in-app browsers (FBAN, FBAV, Instagram, Line, WhatsApp) and renders Open in Chrome hint before the button', () => {
    for (const ua of [
      'Mozilla/5.0 FBAN/FBIOS',
      'Mozilla/5.0 FBAV/420.0',
      'Mozilla/5.0 Instagram 310.0',
      'Mozilla/5.0 Line/14.0',
      'Mozilla/5.0 WhatsApp/2.24',
    ]) {
      expect(isInAppBrowser(ua)).toBe(true);
    }
    expect(isInAppBrowser('Mozilla/5.0 Chrome/131.0 Safari/537.36')).toBe(false);

    // Clear daily health disclaimer acceptance from prior tests
    window.localStorage.clear();

    render(
      <AuthGateScreen
        onGoogleSignIn={async () => undefined}
        healthAccepted={false}
        onAcceptHealth={() => undefined}
        userAgent="Mozilla/5.0 (Linux; Android 14) WhatsApp/2.24"
      />,
    );
    const hint = screen.getByTestId('in-app-browser-hint');
    const btn = screen.getByTestId('google-signin-btn');
    expect(hint.textContent).toContain('Open in Chrome');
    // Hint must appear before the button in DOM order
    expect(hint.compareDocumentPosition(btn) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('renders plain error message + Try again button on failure, and hides cancelled errors', async () => {
    const failingSignIn = vi.fn().mockRejectedValueOnce(
      Object.assign(new Error('Firebase: Error (auth/network-request-failed).'), {
        code: 'auth/network-request-failed',
      }),
    );

    // Clear daily health disclaimer acceptance from prior tests
    window.localStorage.clear();

    render(
      <AuthGateScreen
        onGoogleSignIn={failingSignIn}
        healthAccepted={true}
        selectedRole="boxer"
        onAcceptHealth={() => undefined}
      />,
    );

    fireEvent.click(screen.getByTestId('google-signin-btn'));
    const alert = await screen.findByTestId('auth-gate-error');
    expect(alert.textContent).toContain('Network error');
    expect(alert.textContent).not.toContain('Firebase: Error');
    expect(screen.getByTestId('auth-retry-btn')).toBeTruthy();

    // Cancelled sign-in shows nothing
    cleanup();
    // Clear daily health disclaimer acceptance from prior tests
    window.localStorage.clear();

    render(
      <AuthGateScreen
        onGoogleSignIn={vi.fn().mockRejectedValue(
          Object.assign(new Error('Firebase: Error (auth/popup-closed-by-user).'), {
            code: 'auth/popup-closed-by-user',
          }),
        )}
        healthAccepted={true}
        selectedRole="boxer"
        onAcceptHealth={() => undefined}
      />,
    );
    fireEvent.click(screen.getByTestId('google-signin-btn'));
    await waitFor(() => expect(screen.queryByTestId('auth-gate-error')).toBeNull());
  });

  it('requires clicking "I Understand" before "Continue with Google" is enabled', () => {
    const onGoogleSignIn = vi.fn().mockResolvedValue(undefined);
    const { rerender } = render(
      <AuthGateScreen
        onGoogleSignIn={onGoogleSignIn}
        healthAccepted={false}
        onAcceptHealth={() => undefined}
      />,
    );

    const btn = screen.getByTestId('google-signin-btn') as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    expect(screen.getByTestId('health-check-first-hint')).toBeTruthy();
    fireEvent.click(btn);
    expect(onGoogleSignIn).not.toHaveBeenCalled();

    rerender(
      <AuthGateScreen
        onGoogleSignIn={onGoogleSignIn}
        healthAccepted={true}
        selectedRole="boxer"
        onAcceptHealth={() => undefined}
      />,
    );
    expect((screen.getByTestId('google-signin-btn') as HTMLButtonElement).disabled).toBe(false);
    expect(screen.queryByTestId('health-check-first-hint')).toBeNull();
    fireEvent.click(screen.getByTestId('google-signin-btn'));
    expect(onGoogleSignIn).toHaveBeenCalledTimes(1);
  });

  it('shows popup hang recovery (Cancel and Continue without popup) when sign-in stalls', async () => {
    const neverResolvingSignIn = vi.fn(() => new Promise<void>(() => undefined));
    const redirectFallback = vi.fn().mockResolvedValue(undefined);

    // Clear daily health disclaimer acceptance from prior tests
    window.localStorage.clear();

    render(
      <AuthGateScreen
        onGoogleSignIn={neverResolvingSignIn}
        onGoogleRedirectSignIn={redirectFallback}
        healthAccepted={true}
        selectedRole="boxer"
        onAcceptHealth={() => undefined}
        slowSignInDelayMs={20}
      />,
    );

    fireEvent.click(screen.getByTestId('google-signin-btn'));
    expect(screen.getByTestId('google-signin-btn').textContent).toContain('Signing in...');

    // Recovery box appears after delay
    await screen.findByTestId('signin-hang-recovery');
    expect(screen.getByTestId('google-redirect-signin-btn')).toBeTruthy();

    // Cancel immediately unlocks the sign-in button
    fireEvent.click(screen.getByTestId('signin-cancel-btn'));
    expect((screen.getByTestId('google-signin-btn') as HTMLButtonElement).disabled).toBe(false);
    expect(screen.getByTestId('google-signin-btn').textContent).toContain('Continue with Google');

    // Re-trigger and click "Continue without popup"
    fireEvent.click(screen.getByTestId('google-signin-btn'));
    await screen.findByTestId('signin-hang-recovery');
    fireEvent.click(screen.getByTestId('google-redirect-signin-btn'));
    await waitFor(() => expect(redirectFallback).toHaveBeenCalledTimes(1));

    // Helper invokes signInWithRedirect directly
    const fakeAuth = {} as Auth;
    const redirectSpy = vi.fn().mockResolvedValue(undefined);
    await signInWithGoogleRedirect({ auth: fakeAuth, redirectFn: redirectSpy });
    expect(redirectSpy).toHaveBeenCalledTimes(1);
  });
});

describe('Part B: Sign-in never strands user on Firestore failure and wraps informational reads', () => {
  it('lets user into the app with a minimal local user and Retry banner when Firestore fails after Google sign-in', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const memory = createMemoryStoreBackend();
    let failGetUser = true;
    const flakyBackend: StoreBackend = {
      ...memory,
      async getUser(uid) {
        if (failGetUser) throw new Error('Firestore unavailable');
        return memory.getUser(uid);
      },
    };

    const mockGoogle = vi.fn().mockResolvedValue({
      uid: 'u-offline',
      email: 'offline@example.com',
      displayName: 'Kavya Rao',
    });

    // Clear daily health disclaimer acceptance from prior tests
    window.localStorage.clear();

    render(
      <App
        initialUser={null}
        storeBackend={flakyBackend}
        googleSignInOverride={mockGoogle}
      />,
    );

    fireEvent.click(screen.getByTestId('health-disclaimer-accept'));
    fireEvent.click(screen.getByTestId('role-card-student'));
    fireEvent.click(screen.getByTestId('google-signin-btn'));

    // Complete 18+ age gate once after sign-in, then enter Train with offline retry banner
    const adultBtn = await screen.findByTestId('age-prompt-adult-btn');
    fireEvent.click(adultBtn);
    await screen.findByTestId('train-hub-screen');
    expect(screen.queryByTestId('auth-gate-screen')).toBeNull();
    const banner = screen.getByTestId('sync-offline-banner');
    expect(banner.textContent).toContain('Could not reach the server. Some features are limited.');
    expect(errSpy).toHaveBeenCalled();

    // Clicking Retry once backend recovers clears the banner
    failGetUser = false;
    fireEvent.click(screen.getByTestId('sync-retry-btn'));
    await waitFor(() => expect(screen.queryByTestId('sync-offline-banner')).toBeNull());
  });

  it('builds a valid fallback local user with boxer role, trial, and detected country', () => {
    const u = buildFallbackLocalUser(
      { uid: 'u-fb', email: 'Boxer@Example.com', displayName: 'Ravi' },
      Date.parse('2026-12-15T00:00:00.000Z'),
    );
    expect(u.uid).toBe('u-fb');
    expect(u.email).toBe('boxer@example.com');
    expect(u.role).toBe('boxer');
    expect(u.trialStartIso).toBe('2026-12-15T00:00:00.000Z');
    expect(u.country).toBeTruthy();
  });

  it('wraps informational reads in syncUserOnSignIn so one failing read never blocks sign-in', async () => {
    const memory = createMemoryStoreBackend();
    const partialFailBackend: StoreBackend = {
      ...memory,
      async getClub() {
        throw new Error('Permission denied on club lookup');
      },
      async findInvitesByEmail() {
        throw new Error('Index not ready');
      },
      async getClubMember() {
        throw new Error('Member lookup failed');
      },
    };

    const synced = await syncUserOnSignIn(
      { uid: 'u-resilient', email: 'resilient@example.com', displayName: 'Vikram' },
      partialFailBackend,
    );
    expect(synced.uid).toBe('u-resilient');
    expect(synced.role).toBe('boxer');
  });

  it('times out a hung Firestore sync and enters the app with local fallback instead of staying stuck on Signing in...', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const memory = createMemoryStoreBackend();
    const hangingBackend: StoreBackend = {
      ...memory,
      async getUser() {
        return new Promise(() => undefined);
      },
    };
    const mockGoogle = vi.fn().mockResolvedValue({
      uid: 'u-timeout',
      email: 'timeout@example.com',
      displayName: 'Meera Nair',
    });

    // Clear daily health disclaimer acceptance from prior tests
    window.localStorage.clear();

    render(
      <App
        initialUser={null}
        storeBackend={hangingBackend}
        googleSignInOverride={mockGoogle}
        syncTimeoutMs={30}
      />,
    );

    // Must accept health check and pick role first
    expect((screen.getByTestId('google-signin-btn') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByTestId('health-disclaimer-accept'));
    expect((screen.getByTestId('google-signin-btn') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByTestId('role-card-student'));
    expect((screen.getByTestId('google-signin-btn') as HTMLButtonElement).disabled).toBe(false);

    fireEvent.click(screen.getByTestId('google-signin-btn'));

    // Complete 18+ age gate once after sign-in, then enter Train with fallback profile & banner
    const adultBtn = await screen.findByTestId('age-prompt-adult-btn');
    fireEvent.click(adultBtn);
    await screen.findByTestId('train-hub-screen');
    expect(screen.queryByTestId('auth-gate-screen')).toBeNull();
    expect(screen.getByTestId('sync-offline-banner')).toBeTruthy();
    expect(errSpy).toHaveBeenCalled();
  });
});
