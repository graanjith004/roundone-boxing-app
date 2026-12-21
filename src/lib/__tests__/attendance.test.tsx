// @vitest-environment happy-dom
import React from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  countMonthAttendanceByStudent,
  createMemoryAttendanceBackend,
  formatStudentAttendanceLine,
} from '../pilotAttendance';
import { CoachAttendanceCard } from '../../components/pilot/CoachAttendanceCard';
import { ProgressScreen } from '../../screens/ProgressScreen';
import type { FirestoreClubMemberDoc } from '../firestoreStore';

describe('Part 7: Coach one-tap attendance and student Progress attendance', () => {
  it('marks present, undoes on second tap, supports past dates, and shows monthly totals', async () => {
    const backend = createMemoryAttendanceBackend();
    const members: FirestoreClubMemberDoc[] = [
      {
        uid: 'st-1',
        clubId: 'club-1',
        name: 'Arjun',
        email: 'arjun@example.com',
        coachShareConsent: true,
        sessionsCompleted: 4,
        lastSessionDate: '2026-12-19',
        programProgressSummary: 'Session 4',
        latestJabCrossScore: 82,
        skipReasons: [],
        ageGroup: 'adult',
        joinedAt: '2026-12-01T00:00:00.000Z',
      },
      {
        uid: 'st-2',
        clubId: 'club-1',
        name: 'Kavi',
        email: 'kavi@example.com',
        coachShareConsent: false,
        sessionsCompleted: 0,
        lastSessionDate: null,
        programProgressSummary: '',
        latestJabCrossScore: null,
        skipReasons: [],
        ageGroup: 'under18',
        joinedAt: '2026-12-05T00:00:00.000Z',
      },
    ];

    render(
      <CoachAttendanceCard
        clubId="club-1"
        members={members}
        backend={backend}
        initialDate="2026-12-20"
      />,
    );

    expect(screen.getByTestId('attendance-meta-st-1').textContent).toContain('AI progress: shared');
    expect(screen.getByTestId('attendance-meta-st-2').textContent).toContain('AI progress: not shared');

    // One tap marks Arjun Present
    fireEvent.click(screen.getByTestId('attendance-toggle-st-1'));
    await waitFor(() => {
      expect(screen.getByTestId('attendance-toggle-st-1').textContent).toContain('Present');
      expect(screen.getByTestId('attendance-meta-st-1').textContent).toContain('Attendance this month: 1');
    });

    // Tap again undoes
    fireEvent.click(screen.getByTestId('attendance-toggle-st-1'));
    await waitFor(() => {
      expect(screen.getByTestId('attendance-toggle-st-1').textContent).toContain('Mark present');
      expect(screen.getByTestId('attendance-meta-st-1').textContent).toContain('Attendance this month: 0');
    });

    // Mark two days in the month and verify ProgressScreen shows student's own total
    const month = new Date().toISOString().slice(0, 7);
    await backend.togglePresent('club-1', `${month}-02`, 'st-1', true);
    await backend.togglePresent('club-1', `${month}-04`, 'st-1', true);
    const days = await backend.listMonthDays('club-1', month);
    expect(countMonthAttendanceByStudent(days)['st-1']).toBe(2);
    expect(formatStudentAttendanceLine(8, 'Limitless Boxing')).toBe('8 sessions this month at Limitless Boxing');

    render(
      <ProgressScreen
        clubId="club-1"
        clubName="Limitless Boxing"
        studentUid="st-1"
        attendanceBackend={backend}
      />,
    );
    await waitFor(() => {
      expect(screen.getByTestId('progress-club-attendance').textContent).toBe(
        '2 sessions this month at Limitless Boxing',
      );
    });
  });
});
