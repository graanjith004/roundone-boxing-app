import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { resolveFirebaseAuthDomain } from '../firebase';
import {
  FirestoreClubDoc,
  StoreAuthorizationError,
  createMemoryStoreBackend,
  formatFirestoreActionError,
  syncUserOnSignIn,
  updateUserSubscriptionPreview,
} from '../firestoreStore';
import { PlansScreen } from '../../screens/PlansScreen';
import { StorageLike, loadOrInitPlan } from '../plan';

function mem(): StorageLike {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
}

describe('Security, undefined-rejection, error formatting, and BUG 9 authDomain unit checks', () => {
  it('BUG 9: uses hosting domain in production (*.web.app) and keeps env authDomain on localhost', () => {
    expect(
      resolveFirebaseAuthDomain('roundone-ai-live.firebaseapp.com', 'roundone-ai-live.web.app'),
    ).toBe('roundone-ai-live.web.app');
    expect(
      resolveFirebaseAuthDomain('roundone-ai-live.firebaseapp.com', 'localhost'),
    ).toBe('roundone-ai-live.firebaseapp.com');
    expect(
      resolveFirebaseAuthDomain('roundone-ai-live.firebaseapp.com', '127.0.0.1'),
    ).toBe('roundone-ai-live.firebaseapp.com');
    expect(
      resolveFirebaseAuthDomain('roundone-ai-live.firebaseapp.com', ''),
    ).toBe('roundone-ai-live.firebaseapp.com');
  });

  it('BUG 4: memory backend rejects undefined field values just like Firestore', async () => {
    const backend = createMemoryStoreBackend();
    const badClub = {
      id: 'club-bad',
      name: 'Bad',
      area: 'Area',
      city: 'Chennai',
      openHours: '6-9',
      monthlyFeeInr: 0,
      tagline: 'T',
      about: 'A',
      ownerUid: 'u1',
      ownerEmails: [],
      coaches: [],
      schedule: undefined,
      createdAt: new Date().toISOString(),
    } as FirestoreClubDoc;
    await expect(backend.setClub(badClub)).rejects.toThrow(/undefined/i);
  });

  it('BUG 5: PlansScreen hides preview subscribe toggle for non-admins and shows it for admins; updateUserSubscriptionPreview rejects non-admins', async () => {
    const plan = loadOrInitPlan(mem(), Date.parse('2026-12-15T00:00:00.000Z'), 'IN');
    const normalHtml = renderToStaticMarkup(
      <PlansScreen
        planStatus={plan}
        region="IN"
        isAdmin={false}
        pilotMode={false}
        onUnlockPro={() => undefined}
        onOpenCoachReview={() => undefined}
      />,
    );
    expect(normalHtml).not.toContain('data-testid="subscribe-pro-btn"');

    const adminHtml = renderToStaticMarkup(
      <PlansScreen
        planStatus={plan}
        region="IN"
        isAdmin
        pilotMode={false}
        onUnlockPro={() => undefined}
        onOpenCoachReview={() => undefined}
      />,
    );
    expect(adminHtml).toContain('data-testid="subscribe-pro-btn"');

    const backend = createMemoryStoreBackend(true, [{ uid: 'admin-1', active: true }]);
    const normal = await syncUserOnSignIn(
      { uid: 'u-norm', email: 'norm@test.com', displayName: 'Norm' },
      backend,
    );
    await expect(updateUserSubscriptionPreview(normal, true, backend)).rejects.toThrow(
      StoreAuthorizationError,
    );

    const admin = await syncUserOnSignIn(
      { uid: 'admin-1', email: 'admin@test.com', displayName: 'Admin' },
      backend,
    );
    const subbed = await updateUserSubscriptionPreview(admin, true, backend);
    expect(subbed.isSubscribed).toBe(true);
  });

  it('formatFirestoreActionError never leaks raw Firebase error text and returns plain guidance', () => {
    const rawErr = Object.assign(
      new Error('FirebaseError: Missing or insufficient permissions (permission-denied)'),
      { name: 'FirebaseError' },
    );
    for (const ctx of ['invite', 'join', 'claim', 'leave', 'club_edit', 'club_plan'] as const) {
      const msg = formatFirestoreActionError(rawErr, ctx);
      expect(msg.length).toBeGreaterThan(20);
      expect(msg).not.toMatch(/FirebaseError|permission-denied|insufficient permissions/i);
    }
  });
});
