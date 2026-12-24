// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { PILOT_FAQ_ITEMS } from '../../data/faq';
import { HelpFaqSection } from '../../components/pilot/HelpFaqSection';
import { Under18JoinGate } from '../../components/pilot/Under18JoinGate';
import {
  approvePilotClubAsAdmin,
  createCoachClubForUser,
  createMemoryStoreBackend,
  joinPilotClubOneTap,
  type FirestoreUserDoc,
} from '../firestoreStore';

describe('Part 10: FAQ (EN+TA) and Under-18 join consent gate', () => {
  it('renders all 9 FAQ topics in both English and Tamil', () => {
    expect(PILOT_FAQ_ITEMS.length).toBe(9);
    render(<HelpFaqSection lang="en" />);
    expect(screen.getByTestId('profile-help-faq').textContent).toContain('Help & FAQ');

    fireEvent.click(screen.getByTestId('faq-toggle-camera-privacy'));
    expect(screen.getByTestId('faq-answer-camera-privacy').textContent).toContain('stays on your device');

    // Switch to Tamil
    fireEvent.click(screen.getByTestId('faq-lang-ta'));
    expect(screen.getByTestId('faq-answer-camera-privacy').textContent).toContain('போனிலேயே');
  });

  it('requires guardian agreement, name, and phone for under-18 join and saves it on the member doc', async () => {
    let captured: { ageGroup: string; guardianConsent: unknown } | null = null;
    render(
      <Under18JoinGate
        clubName="Adyar Ring"
        onConfirm={(res) => {
          captured = res;
        }}
      />,
    );

    // Ask once: "Are you 18 or older?" -> choose Under 18
    fireEvent.click(screen.getByTestId('age-gate-under18'));
    fireEvent.click(screen.getByTestId('under18-gate-submit'));
    expect(screen.getByTestId('under18-gate-error').textContent).toContain('Parent or guardian agreement');
    expect(captured).toBeNull();

    // Fill guardian consent + sparring tick
    fireEvent.click(screen.getByTestId('guardian-agree-checkbox'));
    fireEvent.change(screen.getByTestId('guardian-name-input'), { target: { value: 'Ramesh Kumar' } });
    fireEvent.change(screen.getByTestId('guardian-phone-input'), { target: { value: '9876543210' } });
    fireEvent.click(screen.getByTestId('guardian-sparring-checkbox'));
    fireEvent.click(screen.getByTestId('under18-gate-submit'));
    expect(captured).not.toBeNull();

    // Store-level under-18 join gate
    const admin: FirestoreUserDoc = {
      uid: 'admin-u18',
      email: 'admin@example.com',
      name: 'Admin',
      role: 'boxer',
      clubIds: [],
      ownedClubIds: [],
      primaryClubId: null,
      coachShareConsent: null,
      isSubscribed: false,
      createdAt: '2026-12-20T00:00:00.000Z',
    };
    const backend = createMemoryStoreBackend(false, [{ uid: admin.uid, active: true }]);
    const coach: FirestoreUserDoc = { ...admin, uid: 'coach-u18', email: 'c@example.com', role: 'coach' };
    await backend.setUser(coach);
    const { club } = await createCoachClubForUser(
      coach,
      { name: 'Youth Ring', area: 'Adyar', openHours: '6-9', monthlyFeeInr: 1000, tagline: 'Youth' },
      backend,
    );
    await approvePilotClubAsAdmin(admin, club.id, backend);

    const minor: FirestoreUserDoc = { ...admin, uid: 'minor-1', email: 'm@example.com', ageGroup: 'under18' };
    await backend.setUser(minor);
    await expect(joinPilotClubOneTap(minor, club.id, { ageGroup: 'under18' }, backend)).rejects.toThrow(
      'Parent or guardian consent',
    );
    await joinPilotClubOneTap(
      minor,
      club.id,
      {
        ageGroup: 'under18',
        guardianConsent: {
          agreed: true,
          name: 'Ramesh Kumar',
          phone: '9876543210',
          sparring: true,
          agreedAt: '2026-12-20T00:00:00.000Z',
        },
      },
      backend,
    );
    const member = await backend.getClubMember(club.id, minor.uid);
    const gc = member?.guardianConsent;
    expect(gc && typeof gc === 'object' ? gc.name : null).toBe('Ramesh Kumar');
    expect(gc && typeof gc === 'object' ? gc.sparring : null).toBe(true);
  });
});
