// @vitest-environment happy-dom
import React from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  canStudentRequestSparring,
  createMemoryRequestBackend,
  isLateCancellation,
  needsSparringWaiver,
  SPARRING_WAIVER_VERSION,
} from '../pilotRequests';
import { StudentRequestsCard } from '../../components/pilot/StudentRequestsCard';
import { CoachRequestsPanel } from '../../components/pilot/CoachRequestsPanel';

describe('Part 9 & 10: Sparring/review requests, late-cancel rule, and waiver tick', () => {
  it('enforces late-cancellation window, under-18 sparring gate, and waiver version check', () => {
    const now = Date.parse('2026-12-20T00:00:00.000Z');
    // 9 hours from now -> inside 12h window -> late cancel
    expect(isLateCancellation('2026-12-20T09:00:00.000Z', 12, now)).toBe(true);
    // 33 hours from now -> outside 12h window -> normal cancel
    expect(isLateCancellation('2026-12-21T09:00:00.000Z', 12, now)).toBe(false);

    expect(canStudentRequestSparring({ ageGroup: 'under18', guardianSparringConsent: false }).allowed).toBe(false);
    expect(canStudentRequestSparring({ ageGroup: 'under18', guardianSparringConsent: true }).allowed).toBe(true);
    expect(needsSparringWaiver(null)).toBe(true);
    expect(needsSparringWaiver(SPARRING_WAIVER_VERSION)).toBe(false);
  });

  it('requires waiver tick for sparring, lets coach confirm/done, and marks inside-window cancel as Late cancel', async () => {
    const backend = createMemoryRequestBackend();
    const fixedNow = Date.parse('2026-12-20T02:00:00.000Z');

    const { unmount } = render(
      <StudentRequestsCard
        clubId="club-1"
        studentUid="st-1"
        studentName="Arjun"
        backend={backend}
        nowMs={fixedNow}
      />,
    );

    fireEvent.click(screen.getByTestId('open-request-sparring-btn'));
    const submitBtn = screen.getByTestId('submit-student-request-btn') as HTMLButtonElement;
    expect(submitBtn.disabled).toBe(true);

    // Tick cancellation rule only -> still disabled until waiver is ticked
    fireEvent.click(screen.getByTestId('request-accept-rule'));
    expect(submitBtn.disabled).toBe(true);

    // Set date to today (inside 12h window) and tick waiver -> enabled
    fireEvent.change(screen.getByTestId('request-sparring-date'), { target: { value: '2026-12-20' } });
    fireEvent.click(screen.getByTestId('request-accept-waiver'));
    expect(submitBtn.disabled).toBe(false);
    fireEvent.click(submitBtn);

    await waitFor(async () => {
      const list = await backend.listClubRequests('club-1');
      expect(list).toHaveLength(1);
      expect(list[0].waiverVersion).toBe(SPARRING_WAIVER_VERSION);
    });

    const [created] = await backend.listClubRequests('club-1');
    // Student cancels inside 12h window -> Late cancel
    fireEvent.click(screen.getByTestId(`student-cancel-req-${created.id}`));
    await waitFor(() => {
      expect(screen.getByTestId(`student-request-status-${created.id}`).textContent).toContain('Late cancel');
    });
    unmount();

    // Coach confirms another request and marks Done
    const req2 = await backend.createRequest({
      id: 'req-coach-flow',
      clubId: 'club-1',
      type: 'review',
      studentUid: 'st-1',
      studentName: 'Arjun',
      videoUrl: 'https://youtu.be/abc',
      note: 'Check my jab',
      status: 'requested',
      createdAt: '2026-12-20T02:00:00.000Z',
      updatedAt: '2026-12-20T02:00:00.000Z',
    });

    render(<CoachRequestsPanel clubId="club-1" backend={backend} />);
    await waitFor(() => {
      expect(screen.getByTestId(`coach-confirm-req-${req2.id}`)).toBeTruthy();
    });
    fireEvent.click(screen.getByTestId(`coach-confirm-req-${req2.id}`));
    await waitFor(() => {
      expect(screen.getByTestId(`coach-request-status-${req2.id}`).textContent).toBe('confirmed');
    });
    fireEvent.click(screen.getByTestId(`coach-done-req-${req2.id}`));
    await waitFor(() => {
      expect(screen.getByTestId(`coach-request-status-${req2.id}`).textContent).toBe('done');
    });
  });
});
