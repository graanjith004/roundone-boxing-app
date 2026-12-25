// @vitest-environment happy-dom
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import {
  buildUpdatedStudentSummary,
  deriveStudentFlags,
  filterAndSortStudentSummaries,
} from '../studentProgressSummary';
import { CoachPortalScreen } from '../../screens/CoachPortalScreen';
import { createMemoryStoreBackend, type FirestoreClubDoc, type FirestoreClubMemberDoc } from '../firestoreStore';

describe('d20 Part 6: StudentProgressSummary & Coach Monitor UI', () => {
  it('updates one compact summary doc per finished round and derives needsHelp / inactive7Days flags', () => {
    const s1 = buildUpdatedStudentSummary(null, {
      uid: 'stu-1',
      clubId: 'club-1',
      name: 'Arjun',
      date: '2026-12-10',
      minutes: 6,
      score: 54,
      dayNumber: 1,
      passed: false,
      jabs: 8,
      jabAvg: 62,
      crosses: 6,
      crossAvg: 48,
      weakestPoint: 'Turn your back hip with the cross.',
    });

    expect(s1.sessionsCompleted).toBe(1);
    expect(s1.daysRetried).toEqual([1]);
    expect(s1.punches.jab.count).toBe(8);
    expect(s1.punches.cross.avgScore).toBe(48);

    const flags = deriveStudentFlags(s1, new Date('2026-12-25T00:00:00Z'));
    expect(flags.needsHelp).toBe(true);
    expect(flags.inactive7Days).toBe(true);

    const sorted = filterAndSortStudentSummaries(
      [
        { name: 'Zoya', lastTrainedDate: '2026-12-24', latestScore: 82, daysDone: 10 },
        { name: 'Arjun', lastTrainedDate: '2026-12-10', latestScore: 54, daysDone: 2 },
      ],
      '',
      'score_low',
    );
    expect(sorted[0].name).toBe('Arjun');
  });

  it('shows consented students with detail view and non-consenting members with Has not shared progress + Ask to share', () => {
    const club: FirestoreClubDoc = {
      id: 'club-a',
      name: 'Club Alpha',
      area: 'T Nagar',
      city: 'Chennai',
      openHours: '6am-9pm',
      monthlyFeeInr: 1500,
      tagline: 'Boxing',
      about: 'Neighborhood boxing club',
      ownerUid: 'coach-a',
      ownerEmails: [],
      coaches: [],
      status: 'active',
      createdAt: '2026-12-01T00:00:00Z',
    };
    const members: FirestoreClubMemberDoc[] = [
      {
        uid: 'stu-yes',
        clubId: 'club-a',
        name: 'Meera',
        email: '',
        joinedAt: '2026-12-01T00:00:00Z',
        coachShareConsent: true,
        sessionsCompleted: 4,
        lastSessionDate: '2026-12-10',
        latestJabCrossScore: 55,
        programProgressSummary: '4 sessions',
        skipReasons: [],
      },
      {
        uid: 'stu-no',
        clubId: 'club-a',
        name: 'Kiran',
        email: '',
        joinedAt: '2026-12-02T00:00:00Z',
        coachShareConsent: false,
        sessionsCompleted: 3,
        lastSessionDate: '2026-12-24',
        latestJabCrossScore: 88,
        programProgressSummary: '3 sessions',
        skipReasons: [],
      },
    ];

    render(
      <CoachPortalScreen
        role="coach"
        section="monitor"
        onChangeSection={() => {}}
        initialClubs={[club]}
        initialMembers={members}
        backend={createMemoryStoreBackend()}
      />,
    );

    // Consented student appears with Needs help & Inactive 7 days markers
    expect(screen.getByTestId('monitor-student-stu-yes')).toBeTruthy();
    expect(screen.getByTestId('monitor-needs-help-stu-yes')).toBeTruthy();

    // Expand detail drawer -> private note & send feedback visible
    fireEvent.click(screen.getByTestId('monitor-open-stu-yes'));
    expect(screen.getByTestId('monitor-detail-stu-yes')).toBeTruthy();
    expect(screen.getByTestId('coach-private-note-stu-yes')).toBeTruthy();

    // Non-consenting member shows Has not shared progress + Ask to share (NO score leaked)
    const unshared = screen.getByTestId('monitor-unshared-stu-no');
    expect(unshared.textContent).toContain('Has not shared progress');
    expect(unshared.textContent).not.toContain('88');
    expect(screen.getByTestId('ask-to-share-stu-no')).toBeTruthy();
  });
});
