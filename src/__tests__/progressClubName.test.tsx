// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from '../App';
import {
  FirestoreClubDoc,
  FirestoreUserDoc,
  buildLimitlessClubSeedDoc,
  createMemoryStoreBackend,
} from '../lib/firestoreStore';
import { StorageLike, loadOrInitPlan } from '../lib/plan';

function mem(): StorageLike {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
}

const NOW = Date.parse('2026-12-15T00:00:00.000Z');

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

describe('Progress screen club name wiring', () => {
  it('passes the real loaded club name to ProgressScreen instead of null', async () => {
    const club: FirestoreClubDoc = {
      ...buildLimitlessClubSeedDoc(),
      id: 'adyar-ring-club',
      name: 'Adyar Ring Boxing Club',
      status: 'active',
      pilotApproved: true,
    };

    const user: FirestoreUserDoc = {
      uid: 'boxer-progress-1',
      name: 'Karthik',
      email: 'karthik@example.com',
      role: 'boxer',
      ageGroup: 'adult',
      clubIds: [club.id],
      ownedClubIds: [],
      primaryClubId: club.id,
      coachShareConsent: true,
      country: 'IN',
      trialStartIso: new Date(NOW).toISOString(),
      isSubscribed: true,
      createdAt: new Date(NOW).toISOString(),
    };

    const backend = createMemoryStoreBackend(true);
    await backend.setClub(club);
    await backend.setUser(user);

    render(
      <App
        initialUser={user}
        initialPlanStatus={loadOrInitPlan(mem(), NOW, 'IN')}
        initialClubDocs={[club]}
        storeBackend={backend}
      />,
    );

    fireEvent.click(screen.getByTestId('nav-tab-progress'));

    await waitFor(() => {
      const banner = screen.getByTestId('progress-club-attendance');
      expect(banner.textContent).toContain('Adyar Ring Boxing Club');
    });
  });
});
