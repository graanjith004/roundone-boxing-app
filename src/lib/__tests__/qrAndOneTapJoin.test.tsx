// @vitest-environment happy-dom
import React from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QrCodeCard } from '../../components/pilot/QrCodeCard';
import { buildClubJoinLink } from '../clubInvites';
import {
  approvePilotClubAsAdmin,
  createCoachClubForUser,
  createMemoryStoreBackend,
  joinPilotClubOneTap,
  leaveHomeClubAsUser,
  type FirestoreUserDoc,
} from '../firestoreStore';
import { PILOT_CLUB_FULL_MESSAGE } from '../pilotClubs';
import { ClubsScreen } from '../../screens/ClubsScreen';
import { LIMITLESS_BOXING_CLUB } from '../../data/clubs';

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
    ageGroup: 'adult',
    createdAt: '2026-12-20T00:00:00.000Z',
    ...overrides,
  };
}

describe('Part 6: QR invite, one-tap join, full club refusal, and leave confirm', () => {
  it('renders a local QR code SVG/PNG with Download QR (PNG) and Print buttons', async () => {
    const link = buildClubJoinLink('https://roundone.app', 'club-chennai-1');
    expect(link).toBe('https://roundone.app/join?club=club-chennai-1');

    render(<QrCodeCard value={link} title="Chennai Ring QR" testId="test-qr" />);
    await waitFor(() => {
      const svg = screen.queryByTestId('test-qr-svg');
      const img = screen.queryByTestId('test-qr-img');
      expect(Boolean(svg || img)).toBe(true);
    });
    expect(screen.getByTestId('test-qr-download').textContent).toContain('Download QR (PNG)');
    expect(screen.getByTestId('test-qr-print').textContent).toContain('Print');
  });

  it('allows one-tap join on approved pilot club, refuses full (25/25) club, and allows leave', async () => {
    const admin = makeUser('admin-1');
    const backend = createMemoryStoreBackend(false, [{ uid: admin.uid, email: admin.email, active: true }]);
    const coach = makeUser('coach-1', { role: 'coach' });
    await backend.setUser(coach);
    const { club } = await createCoachClubForUser(
      coach,
      { name: 'Adyar Ring', area: 'Adyar', openHours: '6-9', monthlyFeeInr: 1500, tagline: 'Box' },
      backend,
    );
    const approved = await approvePilotClubAsAdmin(admin, club.id, backend);

    const student = makeUser('student-1');
    await backend.setUser(student);
    const joined = await joinPilotClubOneTap(student, approved.id, { joinedVia: 'qr' }, backend);
    expect(joined.primaryClubId).toBe(approved.id);

    // Full club (25/25) refuses 26th student with "This club is full."
    const latestClub = (await backend.getClub(approved.id))!;
    await backend.setClub({ ...latestClub, studentCount: 25 });
    const extra = makeUser('student-26');
    await backend.setUser(extra);
    await expect(joinPilotClubOneTap(extra, approved.id, {}, backend)).rejects.toThrow(PILOT_CLUB_FULL_MESSAGE);

    // Leaving clears primaryClubId (when switch-exempt or after cooldown)
    const exempt = { ...joined, clubSwitchExempt: true };
    await backend.setUser(exempt);
    const left = await leaveHomeClubAsUser(exempt, approved.id, backend);
    expect(left.primaryClubId).toBeNull();
  });

  it('asks for confirmation before leaving a club in ClubsScreen', () => {
    let left = false;
    render(
      <ClubsScreen
        membership={{
          clubId: LIMITLESS_BOXING_CLUB.id,
          clubName: LIMITLESS_BOXING_CLUB.name,
          planId: 'lb-monthly',
          planName: 'Club Access',
          priceInr: 0,
          joinedAt: '2026-12-01T00:00:00.000Z',
        }}
        availableClubs={[LIMITLESS_BOXING_CLUB]}
        clubSwitchExempt
        onLeaveClubInCloud={async () => {
          left = true;
        }}
        onMembershipChange={() => undefined}
      />,
    );

    fireEvent.click(screen.getByTestId('your-club-tab-parts'));
    fireEvent.click(screen.getByTestId('leave-club-btn'));
    expect(screen.getByTestId('leave-club-confirm-box').textContent).toContain(
      'You will stop sharing your progress with',
    );
    expect(left).toBe(false);
    fireEvent.click(screen.getByTestId('leave-club-confirm-btn'));
    expect(left).toBe(true);
  });
});
