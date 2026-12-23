// @vitest-environment happy-dom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CoachMarketplaceSection } from '../../components/marketplace/CoachMarketplaceSection';
import { CoachPortalScreen } from '../../screens/CoachPortalScreen';
import { createMemoryCoachProfileStore } from '../coachProfile';
import { createMemoryBookingStore } from '../marketplaceBookings';
import { LIMITLESS_BOXING_CLUB, LIMITLESS_BOXING_CLUB_ID } from '../../data/clubs';
import type { FirestoreClubDoc, FirestoreUserDoc } from '../firestoreStore';

const noop = () => undefined;

describe('Coach marketplace panels are reachable from the coach portal', () => {
  it('CoachPortalScreen club section mounts the marketplace area', () => {
    const coach: FirestoreUserDoc = {
      uid: 'coach-1',
      name: 'Coach One',
      email: 'coach@example.com',
      role: 'coach',
      clubIds: [LIMITLESS_BOXING_CLUB_ID],
      primaryClubId: LIMITLESS_BOXING_CLUB_ID,
      coachShareConsent: null,
      createdAt: '2026-12-15T00:00:00.000Z',
    };
    const club = {
      ...LIMITLESS_BOXING_CLUB,
      id: LIMITLESS_BOXING_CLUB_ID,
      ownerUid: coach.uid,
      ownerEmails: [coach.email],
      status: 'approved',
    } as unknown as FirestoreClubDoc;
    const html = renderToStaticMarkup(
      <CoachPortalScreen
        role="coach"
        section="club"
        coachUser={coach}
        initialClubs={[club]}
        pilotMode={false}
        onChangeSection={noop}
      />,
    );
    expect(html).toContain('data-testid="coach-marketplace-loading"');
  });

  it('loads plan card, profile editor and calendar editor with in-memory stores', async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    await act(async () => {
      root.render(
        <CoachMarketplaceSection
          coachUid="coach-1"
          clubId="club-1"
          coachName="Coach One"
          profileStore={createMemoryCoachProfileStore()}
          bookingStore={createMemoryBookingStore()}
        />,
      );
    });
    const section = host.querySelector('[data-testid="coach-marketplace-section"]');
    expect(section).not.toBeNull();
    expect(host.textContent).toContain('Pay as you go');
    expect(host.querySelector('[data-testid="coach-marketplace-error"]')).toBeNull();
    await act(async () => root.unmount());
    host.remove();
  });
});
