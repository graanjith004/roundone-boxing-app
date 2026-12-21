// @vitest-environment happy-dom
import React from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  approvePilotClubAsAdmin,
  createCoachClubForUser,
  createMemoryStoreBackend,
  joinClubAsUser,
  rejectPilotClubAsAdmin,
  setClubVerifiedAsAdmin,
  StoreAuthorizationError,
  type FirestoreUserDoc,
} from '../firestoreStore';
import {
  CLUB_PENDING_JOIN_MESSAGE,
  CLUB_PENDING_MESSAGE,
  PILOT_CLUB_CAP_MESSAGE,
  VERIFIED_BADGE_TEXT,
} from '../pilotClubs';
import { AdminScreen } from '../../screens/AdminScreen';
import { CoachPortalScreen } from '../../screens/CoachPortalScreen';

function makeUser(uid: string, overrides: Partial<FirestoreUserDoc> = {}): FirestoreUserDoc {
  return {
    uid,
    email: `${uid}@example.com`,
    name: uid,
    role: 'boxer',
    clubIds: [],
    ownedClubIds: [],
    primaryClubId: null,
    isSubscribed: false,
    createdAt: '2026-12-20T00:00:00.000Z',
    ...overrides,
  };
}

describe('Part 3: Coach approval, 5-club pilot cap, and Verified badge', () => {
  it('creates new clubs as pending, hides them from students, and blocks joining until approved', async () => {
    const admin = makeUser('admin-1');
    const backend = createMemoryStoreBackend(true, [{ uid: admin.uid, email: admin.email, active: true }]);
    const coach = makeUser('coach-1', { role: 'coach' });
    const student = makeUser('student-1', { isSubscribed: true });
    await backend.setUser(coach);
    await backend.setUser(student);

    const { club } = await createCoachClubForUser(
      coach,
      { name: 'Marina Boxing', area: 'Adyar', openHours: '6 AM - 8 PM', monthlyFeeInr: 1500, tagline: 'Real boxing' },
      backend,
    );

    expect(club.status).toBe('pending');
    expect(club.pilotApproved).toBe(false);
    expect(club.verified).toBe(false);

    // Visible to coach, hidden from student
    const coachClubs = await backend.listClubsForUser(coach);
    expect(coachClubs.some((c) => c.id === club.id)).toBe(true);
    const studentClubs = await backend.listClubsForUser(student);
    expect(studentClubs.some((c) => c.id === club.id)).toBe(false);

    // Student cannot join a pending club
    await expect(joinClubAsUser(student, club.id, backend)).rejects.toThrow(CLUB_PENDING_JOIN_MESSAGE);

    // Non-admin cannot approve or verify
    await expect(approvePilotClubAsAdmin(coach, club.id, backend)).rejects.toThrow(StoreAuthorizationError);
    await expect(setClubVerifiedAsAdmin(coach, club.id, true, backend)).rejects.toThrow(StoreAuthorizationError);

    // Admin approves & verifies
    const approved = await approvePilotClubAsAdmin(admin, club.id, backend);
    expect(approved.status).toBe('active');
    expect(approved.pilotApproved).toBe(true);
    const verified = await setClubVerifiedAsAdmin(admin, club.id, true, backend);
    expect(verified.verified).toBe(true);

    // Now visible to student
    const studentClubsAfter = await backend.listClubsForUser(student);
    expect(studentClubsAfter.some((c) => c.id === club.id)).toBe(true);
  });

  it('blocks approving a 6th pilot club', async () => {
    const admin = makeUser('admin-1');
    const backend = createMemoryStoreBackend(false, [{ uid: admin.uid, email: admin.email, active: true }]);
    const createdIds: string[] = [];

    for (let i = 1; i <= 6; i += 1) {
      const coach = makeUser(`coach-${i}`, { role: 'coach' });
      await backend.setUser(coach);
      const { club } = await createCoachClubForUser(
        coach,
        { name: `Club ${i}`, area: 'Chennai', openHours: '6-9', monthlyFeeInr: 1000, tagline: 'Box' },
        backend,
        Date.now() + i * 1000,
      );
      createdIds.push(club.id);
    }

    for (let i = 0; i < 5; i += 1) {
      await approvePilotClubAsAdmin(admin, createdIds[i], backend);
    }
    expect(await backend.getPilotApprovedCount()).toBe(5);
    await expect(approvePilotClubAsAdmin(admin, createdIds[5], backend)).rejects.toThrow(PILOT_CLUB_CAP_MESSAGE);
  });

  it('blocks joining a rejected club', async () => {
    const admin = makeUser('admin-1');
    const backend = createMemoryStoreBackend(false, [{ uid: admin.uid, email: admin.email, active: true }]);
    const coach = makeUser('coach-r', { role: 'coach' });
    const student = makeUser('student-r', { isSubscribed: true });
    await backend.setUser(coach);
    await backend.setUser(student);

    const { club } = await createCoachClubForUser(
      coach,
      { name: 'Rejected Gym', area: 'Velachery', openHours: '6-9', monthlyFeeInr: 1000, tagline: 'Box' },
      backend,
    );
    const rejected = await rejectPilotClubAsAdmin(admin, club.id, 'Not in pilot area', backend);
    expect(rejected.status).toBe('rejected');
    await expect(joinClubAsUser(student, club.id, backend)).rejects.toThrow(StoreAuthorizationError);
  });

  it('renders Pilot clubs controls in AdminScreen and pending/verified badges in CoachPortalScreen', async () => {
    const admin = makeUser('admin-ui');
    const backend = createMemoryStoreBackend(false, [{ uid: admin.uid, email: admin.email, active: true }]);
    const coach = makeUser('coach-ui', { role: 'coach', name: 'Coach Mani' });
    await backend.setUser(coach);
    const { club, user: updatedCoach } = await createCoachClubForUser(
      coach,
      { name: 'Velachery Ring', area: 'Velachery', openHours: '6-9', monthlyFeeInr: 1200, tagline: 'Box' },
      backend,
    );

    // Coach sees pending message before approval
    const { unmount } = render(
      <CoachPortalScreen
        role="coach"
        section="club"
        coachUser={updatedCoach}
        backend={backend}
        initialClubs={[club]}
        onChangeSection={() => undefined}
      />,
    );
    expect(screen.getByTestId('coach-club-pending-banner').textContent).toContain(CLUB_PENDING_MESSAGE);
    unmount();

    // Admin sees 0 / 5 and approves + verifies
    render(<AdminScreen user={admin} isAdmin backend={backend} initialClubs={[club]} />);
    expect(screen.getByTestId('pilot-approved-count').textContent).toContain('0 / 5 pilot clubs approved');
    fireEvent.click(screen.getByTestId(`admin-approve-club-${club.id}`));
    await waitFor(() => {
      expect(screen.getByTestId('pilot-approved-count').textContent).toContain('1 / 5 pilot clubs approved');
    });
    fireEvent.click(screen.getByTestId(`admin-verify-toggle-${club.id}`));
    await waitFor(() => {
      expect(screen.getByTestId(`admin-verified-badge-${club.id}`).textContent).toContain(VERIFIED_BADGE_TEXT);
    });
  });
});
