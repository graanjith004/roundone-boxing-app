// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Auth, UserCredential } from 'firebase/auth';
import { AuthGateScreen } from '../../components/AuthGateScreen';
import {
  EMAIL_LINK_STORAGE_KEY,
  clearPendingAuthRole,
  completeEmailLinkSignIn,
  sendEmailSignInLink,
} from '../firebase';

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  clearPendingAuthRole();
  vi.restoreAllMocks();
});

describe('Marketplace v3 Part 1: Role choice on first screen & email link sign-in', () => {
  it('renders two large role cards ("I want to train" and "I coach a club") and Google + email buttons', () => {
    const onSelectRole = vi.fn();
    render(
      <AuthGateScreen
        onGoogleSignIn={async () => undefined}
        onSendEmailLink={async () => undefined}
        onSelectRole={onSelectRole}
        healthAccepted={true}
        onAcceptHealth={() => undefined}
      />,
    );

    const studentCard = screen.getByTestId('role-card-student');
    const coachCard = screen.getByTestId('role-card-coach');
    expect(studentCard.textContent).toContain('Log in as a student');
    expect(coachCard.textContent).toContain('Log in as a coach');
    expect(screen.getByTestId('google-signin-btn').textContent).toContain('Continue with Google');
    expect(screen.getByTestId('email-signin-toggle-btn').textContent).toContain('Continue with email');

    fireEvent.click(coachCard);
    expect(onSelectRole).toHaveBeenCalledWith('coach');
  });

  it('sends a passwordless email sign-in link and handles other-device confirmation', async () => {
    const fakeAuth = {} as Auth;
    const sendFn = vi.fn().mockResolvedValue(undefined);
    await sendEmailSignInLink('Boxer@Example.com', {
      auth: fakeAuth,
      sendFn,
      continueUrl: 'https://roundone.app/',
    });
    expect(sendFn).toHaveBeenCalledTimes(1);
    expect(window.localStorage.getItem(EMAIL_LINK_STORAGE_KEY)).toBe('boxer@example.com');

    // Same device completion
    const isLinkFn = vi.fn().mockReturnValue(true);
    const signInFn = vi.fn().mockResolvedValue({
      user: { uid: 'u-email-1', email: 'boxer@example.com', displayName: 'Boxer' },
    } as unknown as UserCredential);

    const res = await completeEmailLinkSignIn(undefined, 'https://roundone.app/?oobCode=123', {
      auth: fakeAuth,
      isLinkFn,
      signInFn,
    });
    expect(res.status).toBe('signed_in');

    // Other device (no email in localStorage) returns needs_email
    window.localStorage.removeItem(EMAIL_LINK_STORAGE_KEY);
    const otherDevice = await completeEmailLinkSignIn(undefined, 'https://roundone.app/?oobCode=456', {
      auth: fakeAuth,
      isLinkFn,
      signInFn,
    });
    expect(otherDevice.status).toBe('needs_email');

    // Re-entering email on other device completes sign-in
    const onComplete = vi.fn().mockResolvedValue(undefined);
    render(
      <AuthGateScreen
        onGoogleSignIn={async () => undefined}
        onCompleteEmailLink={onComplete}
        needsEmailLinkConfirmation={true}
        healthAccepted={true}
        onAcceptHealth={() => undefined}
      />,
    );
    fireEvent.change(screen.getByTestId('email-link-confirm-input'), {
      target: { value: 'boxer@example.com' },
    });
    fireEvent.click(screen.getByTestId('email-link-confirm-btn'));
    await waitFor(() => expect(onComplete).toHaveBeenCalledWith('boxer@example.com'));
  });
});
