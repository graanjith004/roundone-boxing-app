// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  chooseUserRole,
  createMemoryStoreBackend,
  setCoachAlsoTrains,
  StoreAuthorizationError,
  type FirestoreUserDoc,
} from '../firestoreStore';
import { createMemoryGiftBackend } from '../pilotGift';
import { RoleChooserScreen } from '../../components/pilot/RoleChooserScreen';
import { CoachGiftCard } from '../../components/pilot/CoachGiftCard';
import { GIFT_ENABLED, GIFT_PLACEHOLDER_TEXT } from '../../config/pilot';

function makeUser(uid: string, overrides: Partial<FirestoreUserDoc> = {}): FirestoreUserDoc {
  return {
    uid,
    email: `${uid}@example.com`,
    name: uid,
    role: 'boxer',
    clubIds: [],
    ownedClubIds: [],
    primaryClubId: null,
    coachShareConsent: null,
    isSubscribed: false,
    roleChosenAt: null,
    createdAt: '2026-12-20T00:00:00.000Z',
    ...overrides,
  };
}

describe('Part 12, 13 & 15: Post-sign-in role chooser, coach-also-trains, and create-once gift', () => {
  it('lets a user choose student or coach, blocks switching off coach when owning a club, and toggles coachAlsoTrains', async () => {
    const backend = createMemoryStoreBackend();
    const user = makeUser('u-role');
    await backend.setUser(user);

    const asCoach = await chooseUserRole(user, 'coach', backend);
    expect(asCoach.role).toBe('coach');
    expect(asCoach.roleChosenAt).toBeTruthy();

    const trainingCoach = await setCoachAlsoTrains(asCoach, true, backend);
    expect(trainingCoach.coachAlsoTrains).toBe(true);

    // Coach with no owned club can still switch back to student
    const backToStudent = await chooseUserRole(trainingCoach, 'boxer', backend);
    expect(backToStudent.role).toBe('boxer');

    // Coach WITH an owned club cannot switch back to student
    const coachWithClub = makeUser('u-owner', { role: 'coach', ownedClubIds: ['club-1'] });
    await backend.setUser(coachWithClub);
    await expect(chooseUserRole(coachWithClub, 'boxer', backend)).rejects.toThrow(StoreAuthorizationError);
  });

  it('renders RoleChooserScreen with I am a student and I am a coach buttons', () => {
    let picked: string | null = null;
    render(<RoleChooserScreen userName="Arjun" onChoose={(r) => { picked = r; }} />);
    expect(screen.getByTestId('choose-role-student').textContent).toContain('I am a student');
    expect(screen.getByTestId('choose-role-coach').textContent).toContain('I am a coach');
    fireEvent.click(screen.getByTestId('choose-role-coach'));
    expect(picked).toBe('coach');
  });

  it('shows Gift card by default with placeholder text and records claim once only', async () => {
    expect(GIFT_ENABLED).toBe(true);
    const giftBackend = createMemoryGiftBackend();

    render(<CoachGiftCard clubId="club-new" ownerUid="coach-1" backend={giftBackend} />);
    expect(screen.getByTestId('coach-gift-card').textContent).toContain(GIFT_PLACEHOLDER_TEXT);

    fireEvent.click(screen.getByTestId('coach-gift-claim-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('coach-gift-claimed')).toBeTruthy();
    });

    // Second claim is rejected (create-once)
    await expect(giftBackend.claimGiftOnce('club-new', 'coach-1')).rejects.toThrow('already been claimed');
  });
});
