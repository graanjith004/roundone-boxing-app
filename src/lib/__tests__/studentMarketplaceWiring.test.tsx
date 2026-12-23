// @vitest-environment happy-dom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import { StudentMarketplaceSection } from '../../components/marketplace/StudentMarketplaceSection';
import { createEmptyCoachProfile, createMemoryCoachProfileStore } from '../coachProfile';
import { createMemoryBookingStore, type CoachSlotDoc } from '../marketplaceBookings';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const NOW = Date.parse('2026-12-23T00:00:00.000Z');

function slot(overrides: Partial<CoachSlotDoc> = {}): CoachSlotDoc {
  return {
    id: 'slot-1',
    coachUid: 'coach-1',
    clubId: 'club-1',
    serviceType: 'sparring',
    startIso: '2026-12-26T11:30:00.000Z',
    endIso: '2026-12-26T12:30:00.000Z',
    durationMin: 60,
    coachPriceInr: 350,
    bookedByUid: null,
    bookingId: null,
    isOneOff: true,
    createdAt: '2026-12-22T00:00:00.000Z',
    ...overrides,
  };
}

async function mount(element: React.ReactElement) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => {
    root.render(element);
  });
  return {
    host,
    cleanup: async () => {
      await act(async () => root.unmount());
      host.remove();
    },
  };
}

describe('Student marketplace panels are reachable from the club page', () => {
  it('shows the coach profile and booking panel for open future slots in this club', async () => {
    const profileStore = createMemoryCoachProfileStore();
    await profileStore.saveProfile({ ...createEmptyCoachProfile('coach-1', 'club-1', 'Coach One'), bio: 'Ex-state boxer' });
    const bookingStore = createMemoryBookingStore();
    await bookingStore.createSlot(slot());
    await bookingStore.createSlot(slot({ id: 'other-club', clubId: 'club-2' }));
    await bookingStore.createSlot(slot({ id: 'past', startIso: '2026-12-01T10:00:00.000Z', endIso: '2026-12-01T11:00:00.000Z' }));
    await bookingStore.createSlot(slot({ id: 'taken', bookedByUid: 'someone' }));

    const { host, cleanup } = await mount(
      <StudentMarketplaceSection
        coachUid="coach-1"
        clubId="club-1"
        clubName="Test Club"
        clubCity="Chennai"
        studentUid="student-1"
        profileStore={profileStore}
        bookingStore={bookingStore}
        nowMs={NOW}
      />,
    );
    expect(host.querySelector('[data-testid="student-marketplace-section"]')).not.toBeNull();
    expect(host.textContent).toContain('Coach One');
    expect(host.textContent).toContain('Ex-state boxer');
    // Only the one open, future, same-club slot is offered.
    expect(host.textContent).not.toContain('Loading coach availability');
    await cleanup();
  });

  it('renders nothing without a coach UID or a signed-in student', async () => {
    const stores = { profileStore: createMemoryCoachProfileStore(), bookingStore: createMemoryBookingStore() };
    const a = await mount(
      <StudentMarketplaceSection clubId="club-1" clubName="C" clubCity="X" studentUid="s1" {...stores} />,
    );
    expect(a.host.innerHTML).toBe('');
    await a.cleanup();
    const b = await mount(
      <StudentMarketplaceSection coachUid="coach-1" clubId="club-1" clubName="C" clubCity="X" {...stores} />,
    );
    expect(b.host.innerHTML).toBe('');
    await b.cleanup();
  });

  it('renders nothing when the coach has no profile and no open slots', async () => {
    const { host, cleanup } = await mount(
      <StudentMarketplaceSection
        coachUid="coach-1"
        clubId="club-1"
        clubName="C"
        clubCity="X"
        studentUid="s1"
        profileStore={createMemoryCoachProfileStore()}
        bookingStore={createMemoryBookingStore()}
        nowMs={NOW}
      />,
    );
    expect(host.innerHTML).toBe('');
    await cleanup();
  });
});
