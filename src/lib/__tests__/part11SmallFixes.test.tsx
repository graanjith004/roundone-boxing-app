// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  hasAcceptedHealthDisclaimerToday,
  markHealthDisclaimerAcceptedToday,
} from '../healthDisclaimerDaily';
import { HealthDisclaimer } from '../../components/HealthDisclaimer';
import { AuthGateScreen } from '../../components/AuthGateScreen';

describe('Part 11: Disclaimer once a day and visible sign-in error codes', () => {
  it('saves daily health disclaimer acceptance per user and resets on the next day', () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
    };
    const day1 = new Date(2026, 11, 20, 10, 0, 0);
    const day2 = new Date(2026, 11, 21, 9, 0, 0);

    expect(hasAcceptedHealthDisclaimerToday('u1', day1, storage)).toBe(false);
    markHealthDisclaimerAcceptedToday('u1', day1, storage);
    expect(hasAcceptedHealthDisclaimerToday('u1', day1, storage)).toBe(true);
    expect(hasAcceptedHealthDisclaimerToday('u2', day1, storage)).toBe(false);
    expect(hasAcceptedHealthDisclaimerToday('u1', day2, storage)).toBe(false);
  });

  it('shows "Asked once a day for your safety." in HealthDisclaimer', () => {
    render(<HealthDisclaimer accepted={false} />);
    expect(document.body.textContent).toContain('Asked once a day for your safety.');
  });

  it('keeps Continue with Google disabled until I Understand, and shows & logs real Firebase error code', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const failSignIn = vi.fn().mockRejectedValue({ code: 'auth/internal-error', message: 'internal' });

    const { rerender } = render(
      <AuthGateScreen
        onGoogleSignIn={failSignIn}
        healthAccepted={false}
        onAcceptHealth={() => undefined}
      />,
    );
    expect((screen.getByTestId('google-signin-btn') as HTMLButtonElement).disabled).toBe(true);

    rerender(
      <AuthGateScreen
        onGoogleSignIn={failSignIn}
        healthAccepted
        selectedRole="boxer"
        onAcceptHealth={() => undefined}
      />,
    );
    expect((screen.getByTestId('google-signin-btn') as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(screen.getByTestId('google-signin-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('auth-error-code').textContent).toBe('Code: auth/internal-error');
    });
    expect(errSpy).toHaveBeenCalled();
    errSpy.mockRestore();
  });
});
