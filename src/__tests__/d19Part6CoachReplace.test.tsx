// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CoachPlanMediaManager } from '../components/pilot/CoachPlanMediaManager';
import {
  createMemoryStoreBackend,
  revertClubPlanMediaToGifAsCoach,
  saveClubPlanMediaAsCoach,
  type FirestoreClubDoc,
  type FirestoreUserDoc,
} from '../lib/firestoreStore';

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

function makeCoach(uid: string, email: string, clubId: string): FirestoreUserDoc {
  return {
    uid,
    email,
    name: `Coach ${uid}`,
    role: 'coach',
    roleChosenAt: '2026-12-20T00:00:00.000Z',
    ageGroup: 'adult',
    clubIds: [clubId],
    primaryClubId: clubId,
    ownedClubIds: [clubId],
    trialStartIso: '2026-12-20T00:00:00.000Z',
    isSubscribed: false,
    coachShareConsent: null,
    createdAt: '2026-12-20T00:00:00.000Z',
  };
}

function makeClub(id: string, ownerUid: string, ownerEmail: string): FirestoreClubDoc {
  return {
    id,
    name: `Club ${id}`,
    area: 'Adyar',
    city: 'Chennai',
    tagline: 'Train hard',
    about: 'Boxing gym',
    monthlyFeeInr: 1500,
    openHours: '6 AM - 9 PM',
    ownerUid,
    ownerEmails: [ownerEmail],
    coaches: [],
    status: 'active',
    pilotApproved: true,
    createdAt: '2026-12-20T00:00:00.000Z',
    updatedAt: '2026-12-20T00:00:00.000Z',
  };
}

describe('d19 Part 6: Coach replaces GIF with video per club & Coach A refused on Club B', () => {
  it('lets a coach replace a GIF with a YouTube video (with preview), revert with Use GIF again, and isolates clubs', async () => {
    const backend = createMemoryStoreBackend(false);
    const coachA = makeCoach('coach-a', 'coacha@example.com', 'club-a');
    const coachB = makeCoach('coach-b', 'coachb@example.com', 'club-b');
    await backend.setUser(coachA);
    await backend.setUser(coachB);
    await backend.setClub(makeClub('club-a', coachA.uid, coachA.email));
    await backend.setClub(makeClub('club-b', coachB.uid, coachB.email));

    render(
      <CoachPlanMediaManager
        clubId="club-a"
        coachUser={coachA}
        coachName={coachA.name}
        clubVideos={[]}
        backend={backend}
        uploadFunctionDeployed={false}
      />,
    );

    // Day 3 starts as Built-in GIF
    expect(screen.getByTestId('coach-plan-day-row-3').textContent).toContain('Built-in GIF');
    fireEvent.click(screen.getByTestId('coach-replace-gif-btn-3'));

    // Upload tab clearly says upload function is not deployed yet
    fireEvent.click(screen.getByTestId('source-tab-upload'));
    expect(screen.getByTestId('coach-plan-upload-notice').textContent).toContain(
      'not deployed',
    );

    // Switch to YouTube, paste URL + start/end, see Student Preview, and save
    fireEvent.click(screen.getByTestId('source-tab-youtube'));
    fireEvent.change(screen.getByTestId('coach-plan-youtube-input'), {
      target: { value: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' },
    });
    fireEvent.change(screen.getByTestId('coach-plan-start-sec'), { target: { value: '12' } });
    fireEvent.change(screen.getByTestId('coach-plan-end-sec'), { target: { value: '45' } });

    expect(screen.getByTestId('coach-plan-student-preview')).toBeTruthy();

    fireEvent.click(screen.getByTestId('coach-plan-save-btn'));
    await waitFor(() =>
      expect(screen.getByTestId('coach-plan-day-row-3').textContent).toContain('Coach video'),
    );

    // Saved for Club A only; Club B is untouched
    const clubAMedia = await backend.listClubPlanMedia!('club-a');
    const clubBMedia = await backend.listClubPlanMedia!('club-b');
    expect(clubAMedia).toHaveLength(1);
    expect(clubAMedia[0].day).toBe(3);
    expect(clubAMedia[0].startSec).toBe(12);
    expect(clubAMedia[0].endSec).toBe(45);
    expect(clubBMedia).toHaveLength(0);

    // Revert Day 3 back to GIF
    expect(screen.getByTestId('coach-change-video-btn-3')).toBeTruthy();
    fireEvent.click(screen.getByTestId('coach-use-gif-btn-3'));
    await waitFor(() =>
      expect(screen.getByTestId('coach-plan-day-row-3').textContent).toContain('Built-in GIF'),
    );
    expect(await backend.listClubPlanMedia!('club-a')).toHaveLength(0);
  });

  it('refuses Coach A writing or reverting on Club B', async () => {
    const backend = createMemoryStoreBackend(false);
    const coachA = makeCoach('coach-a', 'coacha@example.com', 'club-a');
    const coachB = makeCoach('coach-b', 'coachb@example.com', 'club-b');
    await backend.setClub(makeClub('club-a', coachA.uid, coachA.email));
    await backend.setClub(makeClub('club-b', coachB.uid, coachB.email));

    await expect(
      saveClubPlanMediaAsCoach(
        coachA,
        'club-b',
        {
          day: 3,
          sourceType: 'youtube',
          title: 'Unauthorized',
          youtubeUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        },
        backend,
      ),
    ).rejects.toThrow(/owner|admin/i);

    await expect(revertClubPlanMediaToGifAsCoach(coachA, 'club-b', 3, backend)).rejects.toThrow(
      /owner|admin/i,
    );
  });
});
