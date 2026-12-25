// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AuthGateScreen } from '../components/AuthGateScreen';
import { App } from '../App';
import { createMemoryStoreBackend, type FirestoreUserDoc } from '../lib/firestoreStore';
import { savePendingAuthRole } from '../lib/firebase';
import { recordHealthAcceptedToday } from '../components/HealthDisclaimer';

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.clearAllMocks();
});

function makeUser(overrides: Partial<FirestoreUserDoc> = {}): FirestoreUserDoc {
  return {
    uid: 'u-part2',
    email: 'student@example.com',
    name: 'Asha Student',
    role: 'boxer',
    roleChosenAt: '2026-12-20T00:00:00.000Z',
    ageGroup: 'adult',
    clubIds: [],
    primaryClubId: null,
    ownedClubIds: [],
    trialStartIso: '2026-12-20T00:00:00.000Z',
    isSubscribed: false,
    coachShareConsent: null,
    usageTrackingEnabled: true,
    createdAt: '2026-12-20T00:00:00.000Z',
    updatedAt: '2026-12-20T00:00:00.000Z',
    ...overrides,
  };
}

describe('d19 Part 2: Guided first screen, age gate, landing tabs & walkthrough', () => {
  it('renders steps in order (Health check -> Role -> Sign in) with no role pre-selected', () => {
    const onAcceptHealth = vi.fn();
    const onSelectRole = vi.fn();
    const { container, rerender } = render(
      <AuthGateScreen
        onGoogleSignIn={async () => undefined}
        healthAccepted={false}
        onAcceptHealth={onAcceptHealth}
        selectedRole={null}
        onSelectRole={onSelectRole}
      />,
    );

    const step1 = screen.getByTestId('guided-step-1');
    const step2 = screen.getByTestId('guided-step-2');
    const step3 = screen.getByTestId('guided-step-3');
    // Verify DOM order: step 1 precedes step 2 precedes step 3
    expect(step1.compareDocumentPosition(step2) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(step2.compareDocumentPosition(step3) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    // Step 1 is active with pointer "Tap here first"
    expect(screen.getByTestId('guided-pointer-step-1').textContent).toContain('Tap here first');
    expect(screen.queryByTestId('guided-pointer-step-2')).toBeNull();
    expect(screen.queryByTestId('guided-pointer-step-3')).toBeNull();

    // Nothing is pre-selected
    const studentCard = screen.getByTestId('role-card-student') as HTMLButtonElement;
    const coachCard = screen.getByTestId('role-card-coach') as HTMLButtonElement;
    expect(studentCard.getAttribute('aria-pressed')).toBe('false');
    expect(coachCard.getAttribute('aria-pressed')).toBe('false');
    expect(studentCard.disabled).toBe(true);
    expect(coachCard.disabled).toBe(true);
    expect(studentCard.textContent).toContain('Log in as a student');
    expect(coachCard.textContent).toContain('Log in as a coach');
    expect((screen.getByTestId('google-signin-btn') as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByTestId('email-signin-toggle-btn') as HTMLButtonElement).disabled).toBe(true);

    // Step 1 -> Step 2 after "I Understand"
    fireEvent.click(screen.getByTestId('health-disclaimer-accept'));
    expect(onAcceptHealth).toHaveBeenCalledTimes(1);

    rerender(
      <AuthGateScreen
        onGoogleSignIn={async () => undefined}
        healthAccepted={true}
        onAcceptHealth={onAcceptHealth}
        selectedRole={null}
        onSelectRole={onSelectRole}
      />,
    );
    expect(screen.getByTestId('guided-step-1-tick')).toBeTruthy();
    expect(screen.getByTestId('guided-pointer-step-2').textContent).toContain('Now choose one');
    expect((screen.getByTestId('role-card-student') as HTMLButtonElement).disabled).toBe(false);
    // Sign in is STILL disabled until a role is picked
    expect((screen.getByTestId('google-signin-btn') as HTMLButtonElement).disabled).toBe(true);

    // Step 2 -> Step 3 after picking student
    fireEvent.click(screen.getByTestId('role-card-student'));
    expect(onSelectRole).toHaveBeenCalledWith('boxer');

    rerender(
      <AuthGateScreen
        onGoogleSignIn={async () => undefined}
        healthAccepted={true}
        onAcceptHealth={onAcceptHealth}
        selectedRole="boxer"
        onSelectRole={onSelectRole}
      />,
    );
    expect(screen.getByTestId('guided-step-2-tick')).toBeTruthy();
    expect(screen.getByTestId('guided-pointer-step-3').textContent).toContain('Now sign in');
    expect(screen.getByTestId('role-change-btn')).toBeTruthy();
    expect((screen.getByTestId('google-signin-btn') as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByTestId('email-signin-toggle-btn') as HTMLButtonElement).disabled).toBe(false);
    expect(container.textContent).toContain('Log in as a student');
  });

  it('starts at step 3 with Change link when health check accepted today and role saved on device', () => {
    recordHealthAcceptedToday(null);
    savePendingAuthRole('coach');
    render(<App initialUser={null} storeBackend={createMemoryStoreBackend()} />);

    expect(screen.getByTestId('auth-gate-screen').getAttribute('data-current-step')).toBe('3');
    expect(screen.getByTestId('selected-role-summary').textContent).toContain('Log in as a coach');
    expect(screen.getByTestId('role-change-btn')).toBeTruthy();

    fireEvent.click(screen.getByTestId('role-change-btn'));
    expect(screen.getByTestId('auth-gate-screen').getAttribute('data-current-step')).toBe('2');
    expect(screen.getByTestId('role-card-student')).toBeTruthy();
  });

  it('asks 18+ question once before landing, sends student to Train with first-time guide, and replays from Profile', async () => {
    const backend = createMemoryStoreBackend();
    const user = makeUser({ ageGroup: null });
    await backend.setUser(user);

    render(<App initialUser={user} storeBackend={backend} />);

    // Age gate shown before Train/Home
    expect(screen.getByTestId('age-check-prompt')).toBeTruthy();
    expect(screen.getByTestId('age-prompt-adult-btn').textContent).toBe('I am 18 or older');
    expect(screen.getByTestId('age-prompt-under18-btn').textContent).toBe('I am under 18');

    fireEvent.click(screen.getByTestId('age-prompt-adult-btn'));

    // Lands on Train + shows first-time guide (Train tab, Day 1, Start)
    await waitFor(() => expect(screen.queryByTestId('age-check-prompt')).toBeNull());
    const guide = await screen.findByTestId('first-time-guide');
    expect(guide.textContent).toContain('Train tab');
    expect(guide.textContent).toContain('Day 1');
    expect(guide.textContent).toContain('Start');

    // Skip dismisses guide
    fireEvent.click(screen.getByTestId('guide-skip-btn'));
    expect(screen.queryByTestId('first-time-guide')).toBeNull();

    // Replay from Profile brings it back
    fireEvent.click(screen.getByTestId('open-profile-btn'));
    const replayBtn = await screen.findByTestId('replay-first-time-guide-btn');
    fireEvent.click(replayBtn);
    expect(await screen.findByTestId('first-time-guide')).toBeTruthy();
  });

  it('lands coach on coach portal and shows coach first-time guide (Videos, 30-day plan, Replace GIF)', async () => {
    const backend = createMemoryStoreBackend();
    const coach = makeUser({ uid: 'c-1', role: 'coach', ageGroup: 'adult' });
    await backend.setUser(coach);

    render(<App initialUser={coach} storeBackend={backend} />);

    const guide = await screen.findByTestId('first-time-guide');
    expect(guide.textContent).toContain('Videos');
    expect(guide.textContent).toContain('30-day plan');
    expect(guide.textContent).toContain('Replace GIF');
  });
});
