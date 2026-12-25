// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { App } from '../App';
import { CoachPortalScreen } from '../screens/CoachPortalScreen';
import { LIMITLESS_BOXING_CLUB_ID } from '../data/clubs';
import {
  FirestoreClubDoc,
  FirestoreUserDoc,
  buildLimitlessClubSeedDoc,
  createMemoryStoreBackend,
} from '../lib/firestoreStore';
import { MS_PER_DAY, StorageLike, loadOrInitPlan, setSubscriptionStatus } from '../lib/plan';

function mem(): StorageLike {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
}

const NOW = Date.parse('2026-12-15T00:00:00.000Z');

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

function makeUser(overrides: Partial<FirestoreUserDoc> = {}): FirestoreUserDoc {
  return {
    uid: 'u-base',
    name: 'Priya Sharma',
    email: 'priya@example.com',
    role: 'boxer',
    ageGroup: 'adult',
    clubIds: [],
    primaryClubId: null,
    coachShareConsent: null,
    country: 'IN',
    trialStartIso: new Date(NOW).toISOString(),
    isSubscribed: false,
    createdAt: new Date(NOW).toISOString(),
    ...overrides,
  };
}

function assertNotBlank(container: HTMLElement) {
  expect(container.textContent?.trim().length ?? 0).toBeGreaterThan(20);
}

describe('Part G: Full App navigation across all 7 user states, expired-trial Session 1, and coach toast clearing', () => {
  it('1. Signed-out state renders Google Auth Gate cleanly', () => {
    const { container } = render(<App initialUser={null} storeBackend={createMemoryStoreBackend()} />);
    expect(screen.getByTestId('auth-gate-screen')).toBeTruthy();
    expect(screen.getByTestId('google-signin-btn')).toBeTruthy();
    assertNotBlank(container);
  });

  it('2. Boxer in trial: clicks every bottom tab and every Home feature card cleanly', () => {
    const trialPlan = loadOrInitPlan(mem(), NOW, 'IN');
    const user = makeUser({ uid: 'u-trial' });
    const { container } = render(
      <App
        initialUser={user}
        initialPlanStatus={trialPlan}
        storeBackend={createMemoryStoreBackend()}
      />,
    );

    expect(screen.getByTestId('train-hub-screen')).toBeTruthy();
    fireEvent.click(screen.getByTestId('nav-tab-home'));
    expect(screen.getByTestId('home-simple-screen')).toBeTruthy();

    // Home feature cards -> Clubs, Train, AI Box, Progress
    fireEvent.click(screen.getByTestId('nav-tab-home'));
    fireEvent.click(screen.getByTestId('home-club-card'));
    expect(screen.getByTestId('club-detail-screen')).toBeTruthy();
    assertNotBlank(container);

    fireEvent.click(screen.getByTestId('nav-tab-home'));
    expect(screen.getByTestId('home-simple-screen')).toBeTruthy();

    fireEvent.click(screen.getByTestId('home-start-training-btn'));
    expect(screen.getByTestId('train-hub-screen')).toBeTruthy();
    assertNotBlank(container);

    fireEvent.click(screen.getByTestId('nav-tab-home'));
    fireEvent.click(screen.getByTestId('home-live-box-btn'));
    expect(screen.getByTestId('box-direct-screen')).toBeTruthy();
    assertNotBlank(container);

    // Every bottom tab: Clubs, Train, Progress, Coaches (Talk), Home + top bar Plans & Profile
    fireEvent.click(screen.getByTestId('nav-tab-clubs'));
    expect(screen.getByTestId('club-detail-screen')).toBeTruthy();

    fireEvent.click(screen.getByTestId('nav-tab-train'));
    expect(screen.getByTestId('train-hub-screen')).toBeTruthy();

    fireEvent.click(screen.getByTestId('nav-tab-progress'));
    expect(container.textContent).toContain('Your progress');

    fireEvent.click(screen.getByTestId('nav-tab-talk'));
    expect(container.textContent).toContain('Sanmitra');

    fireEvent.click(screen.getByTestId('top-plans-btn'));
    // Pilot mode (8a9a42a) hides prices: Plans shows the beta screen, not the Pro price card.
    expect(screen.getByTestId('plans-beta-screen')).toBeTruthy();
    expect(screen.queryByTestId('plan-card-pro')).toBeNull();

    fireEvent.click(screen.getByTestId('open-profile-btn'));
    expect(screen.getByTestId('profile-screen')).toBeTruthy();

    fireEvent.click(screen.getByTestId('nav-tab-home'));
    expect(screen.getByTestId('home-simple-screen')).toBeTruthy();
  });

  it('3. Boxer with expired trial: clicks every bottom tab & Home card; AI Box Session 1 stays accessible while other sessions show Subscribe to continue', () => {
    const expiredPlan = setSubscriptionStatus('expired', mem(), NOW, 'IN');
    const user = makeUser({
      uid: 'u-exp',
      trialStartIso: new Date(NOW - 45 * MS_PER_DAY).toISOString(),
      isSubscribed: false,
    });
    const { container } = render(
      <App
        initialUser={user}
        initialPlanStatus={expiredPlan}
        storeBackend={createMemoryStoreBackend()}
      />,
    );

    expect(screen.getByTestId('train-hub-screen')).toBeTruthy();
    fireEvent.click(screen.getByTestId('nav-tab-home'));
    expect(screen.getByTestId('home-simple-screen')).toBeTruthy();

    // Clicking AI Box on Home opens AI Box Session 1 (NOT blocked!), while 3-Min Free Round shows Subscribe to continue
    fireEvent.click(screen.getByTestId('home-live-box-btn'));
    expect(screen.getByTestId('box-direct-screen')).toBeTruthy();
    expect(screen.getByTestId('box-session1-free-banner')).toBeTruthy();
    expect(screen.getByTestId('mode-free_round').textContent).toContain('Subscribe to continue');

    // Train -> Boxing Foundations: Session 1 unlocked, Session 2 locked ("Subscribe to continue")
    fireEvent.click(screen.getByTestId('nav-tab-train'));
    expect(screen.getByTestId('train-hub-screen')).toBeTruthy();
    fireEvent.click(screen.getByTestId('view-program-boxing-foundations'));
    expect(screen.getByTestId('program-session-row-1').getAttribute('data-locked')).toBe('false');
    expect(screen.getByTestId('program-session-row-2').getAttribute('data-locked')).toBe('true');
    expect(screen.getByTestId('program-session-row-2').textContent).toContain('Subscribe to continue');

    // Other bottom tabs
    fireEvent.click(screen.getByTestId('nav-tab-clubs'));
    expect(screen.getByTestId('club-detail-screen')).toBeTruthy();
    fireEvent.click(screen.getByTestId('nav-tab-progress'));
    assertNotBlank(container);
    fireEvent.click(screen.getByTestId('nav-tab-talk'));
    assertNotBlank(container);
    fireEvent.click(screen.getByTestId('nav-tab-home'));
    expect(screen.getByTestId('home-simple-screen')).toBeTruthy();
  });

  it('4. Subscribed boxer: clicks every bottom tab and Home feature card cleanly', () => {
    const activePlan = setSubscriptionStatus('active', mem(), NOW, 'IN');
    const user = makeUser({ uid: 'u-sub', isSubscribed: true });
    const { container } = render(
      <App
        initialUser={user}
        initialPlanStatus={activePlan}
        storeBackend={createMemoryStoreBackend()}
      />,
    );

    fireEvent.click(screen.getByTestId('nav-tab-home'));
    fireEvent.click(screen.getByTestId('home-club-card'));
    expect(screen.getByTestId('club-detail-screen')).toBeTruthy();
    fireEvent.click(screen.getByTestId('nav-tab-home'));
    fireEvent.click(screen.getByTestId('home-start-training-btn'));
    expect(screen.getByTestId('train-hub-screen')).toBeTruthy();
    fireEvent.click(screen.getByTestId('nav-tab-home'));
    fireEvent.click(screen.getByTestId('home-live-box-btn'));
    expect(screen.getByTestId('box-direct-screen')).toBeTruthy();
    expect(screen.getByTestId('mode-free_round').getAttribute('data-locked')).toBe('false');
    fireEvent.click(screen.getByTestId('nav-tab-progress'));
    assertNotBlank(container);
    fireEvent.click(screen.getByTestId('nav-tab-talk'));
    assertNotBlank(container);
  });

  it('5. Boxer inside a club (with active club plan, expired personal trial): gets full subscriber access & clicks every tab cleanly', () => {
    const expiredPersonal = setSubscriptionStatus('expired', mem(), NOW, 'IN');
    const clubDoc: FirestoreClubDoc = {
      ...buildLimitlessClubSeedDoc(['sanmitra@example.com'], NOW),
      planStatus: 'active',
    };
    const clubBoxer = makeUser({
      uid: 'u-club-mem',
      clubIds: [LIMITLESS_BOXING_CLUB_ID],
      primaryClubId: LIMITLESS_BOXING_CLUB_ID,
      isSubscribed: false,
    });

    const { container } = render(
      <App
        initialUser={clubBoxer}
        initialPlanStatus={expiredPersonal}
        initialClubDocs={[clubDoc]}
        storeBackend={createMemoryStoreBackend()}
      />,
    );

    expect(screen.getByTestId('train-hub-screen')).toBeTruthy();
    // Club plan unlocks all sessions even though personal trial expired
    fireEvent.click(screen.getByTestId('nav-tab-train'));
    fireEvent.click(screen.getByTestId('view-program-boxing-foundations'));
    expect(screen.getByTestId('program-session-row-2').getAttribute('data-locked')).toBe('false');

    fireEvent.click(screen.getByTestId('nav-tab-clubs'));
    assertNotBlank(container);
    fireEvent.click(screen.getByTestId('nav-tab-progress'));
    assertNotBlank(container);
    fireEvent.click(screen.getByTestId('nav-tab-talk'));
    assertNotBlank(container);
    fireEvent.click(screen.getByTestId('nav-tab-home'));
    fireEvent.click(screen.getByTestId('home-live-box-btn'));
    expect(screen.getByTestId('box-direct-screen')).toBeTruthy();
    expect(screen.getByTestId('mode-free_round').getAttribute('data-locked')).toBe('false');
  });

  it('6. Coach state: clicks every coach bottom tab (Club, Videos, Students, Monitor) & Profile cleanly', () => {
    const coachUser = makeUser({
      uid: 'u-coach',
      name: 'Sanmitra',
      email: 'sanmitra@example.com',
      role: 'coach',
      clubIds: [LIMITLESS_BOXING_CLUB_ID],
      primaryClubId: LIMITLESS_BOXING_CLUB_ID,
    });
    const clubDoc = buildLimitlessClubSeedDoc(['sanmitra@example.com'], NOW);
    const backend = createMemoryStoreBackend(true, [], ['sanmitra@example.com']);

    const { container } = render(
      <App
        initialUser={coachUser}
        initialClubDocs={[clubDoc]}
        storeBackend={backend}
      />,
    );

    expect(screen.getByTestId('coach-portal-screen')).toBeTruthy();
    expect(screen.getByTestId('coach-clubs-section')).toBeTruthy();

    fireEvent.click(screen.getByTestId('nav-tab-coach_videos'));
    expect(screen.getByTestId('coach-videos-section')).toBeTruthy();
    assertNotBlank(container);

    fireEvent.click(screen.getByTestId('nav-tab-coach_students'));
    expect(screen.getByTestId('coach-students-section')).toBeTruthy();
    assertNotBlank(container);

    fireEvent.click(screen.getByTestId('nav-tab-coach_monitor'));
    expect(screen.getByTestId('coach-monitor-section')).toBeTruthy();
    assertNotBlank(container);

    fireEvent.click(screen.getByTestId('open-profile-btn'));
    expect(screen.getByTestId('profile-screen')).toBeTruthy();
    assertNotBlank(container);

    fireEvent.click(screen.getByTestId('nav-tab-coach_club'));
    expect(screen.getByTestId('coach-clubs-section')).toBeTruthy();
  });

  it('7. Admin state: opens Admin screen with Limitless owners section, clicks boxer tabs & Home cards cleanly', () => {
    const adminUser = makeUser({ uid: 'admin-1', name: 'Admin User', email: 'admin@example.com' });
    const backend = createMemoryStoreBackend(true, [{ uid: 'admin-1', active: true }]);

    const { container } = render(
      <App
        initialUser={adminUser}
        initialIsAdmin
        storeBackend={backend}
      />,
    );

    expect(screen.getByTestId('train-hub-screen')).toBeTruthy();
    fireEvent.click(screen.getByTestId('open-admin-btn'));
    expect(screen.getByTestId('admin-screen')).toBeTruthy();
    expect(screen.getByTestId('admin-limitless-owners-section')).toBeTruthy();
    expect(screen.getByTestId('admin-seed-limitless-btn')).toBeTruthy();
    assertNotBlank(container);

    fireEvent.click(screen.getByTestId('nav-tab-clubs'));
    expect(screen.getByTestId('club-detail-screen')).toBeTruthy();
    fireEvent.click(screen.getByTestId('nav-tab-train'));
    expect(screen.getByTestId('train-hub-screen')).toBeTruthy();
    fireEvent.click(screen.getByTestId('nav-tab-progress'));
    assertNotBlank(container);
    fireEvent.click(screen.getByTestId('nav-tab-talk'));
    assertNotBlank(container);
    fireEvent.click(screen.getByTestId('nav-tab-home'));
    expect(screen.getByTestId('home-simple-screen')).toBeTruthy();
  });

  it('clears the coach toast message when the coach changes tab', async () => {
    const coachUser = makeUser({
      uid: 'u-coach-toast',
      name: 'Sanmitra',
      email: 'sanmitra@example.com',
      role: 'coach',
      clubIds: [LIMITLESS_BOXING_CLUB_ID],
      primaryClubId: LIMITLESS_BOXING_CLUB_ID,
    });
    const clubDoc = buildLimitlessClubSeedDoc(['sanmitra@example.com'], NOW);
    const backend = createMemoryStoreBackend(true, [], ['sanmitra@example.com']);

    const { rerender } = render(
      <CoachPortalScreen
        role="coach"
        section="club"
        coachUser={coachUser}
        backend={backend}
        initialClubs={[clubDoc]}
        onChangeSection={() => undefined}
      />,
    );

    // Trigger a toast on Club tab by saving the club details (club plan prices are hidden in pilot mode)
    fireEvent.click(screen.getByTestId('coach-save-club-btn'));
    await screen.findByTestId('coach-action-toast');

    // Change coach section tab -> toast is cleared immediately
    rerender(
      <CoachPortalScreen
        role="coach"
        section="videos"
        coachUser={coachUser}
        backend={backend}
        initialClubs={[clubDoc]}
        onChangeSection={() => undefined}
      />,
    );
    expect(screen.queryByTestId('coach-action-toast')).toBeNull();
  });

  it('keeps bundled Limitless Boxing club available when Firestore has no clubs yet', async () => {
    const emptyBackend = createMemoryStoreBackend(false);
    const boxer = makeUser({ uid: 'u-empty-db' });

    render(<App initialUser={boxer} storeBackend={emptyBackend} />);

    fireEvent.click(screen.getByTestId('nav-tab-clubs'));
    const clubScreen = await screen.findByTestId('club-detail-screen');
    expect(clubScreen.textContent).toContain('Limitless Boxing');
  });
});
