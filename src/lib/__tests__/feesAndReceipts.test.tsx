// @vitest-environment happy-dom
import React from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  buildFeeReminderWhatsAppUrl,
  buildUpiPayLink,
  createMemoryFeeBackend,
  deriveClubCode,
  formatReceiptSerial,
  isValidUpiId,
  RECEIPT_DISCLAIMER,
} from '../pilotFees';
import { CoachFeesPanel } from '../../components/pilot/CoachFeesPanel';
import { StudentFeeCard } from '../../components/pilot/StudentFeeCard';
import type { FirestoreClubDoc, FirestoreClubMemberDoc } from '../firestoreStore';

const club: FirestoreClubDoc = {
  id: 'club-lb',
  name: 'Limitless Boxing',
  area: 'Anna Nagar',
  city: 'Chennai',
  openHours: '6 AM - 9 PM',
  monthlyFeeInr: 1500,
  tagline: 'Boxing',
  about: 'Boxing',
  ownerUid: 'coach-1',
  ownerEmails: ['coach@example.com'],
  coaches: [{ name: 'Sanmitra', role: 'Coach', experience: '10y' }],
  clubCode: 'LBX',
  createdAt: '2026-12-01T00:00:00.000Z',
};

const members: FirestoreClubMemberDoc[] = [
  {
    uid: 'st-1',
    clubId: 'club-lb',
    name: 'Arjun',
    email: 'arjun@example.com',
    coachShareConsent: true,
    sessionsCompleted: 2,
    lastSessionDate: '2026-12-19',
    programProgressSummary: '',
    latestJabCrossScore: 80,
    skipReasons: [],
    joinedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    uid: 'st-2',
    clubId: 'club-lb',
    name: 'Priya',
    email: 'priya@example.com',
    coachShareConsent: false,
    sessionsCompleted: 0,
    lastSessionDate: null,
    programProgressSummary: '',
    latestJabCrossScore: null,
    skipReasons: [],
    joinedAt: '2026-12-02T00:00:00.000Z',
  },
];

describe('Part 8: UPI fee reminder, Mark paid, and numbered receipts', () => {
  it('validates UPI IDs, builds upi:// links, formats serials, and builds bilingual EN+TA WhatsApp reminders', () => {
    expect(isValidUpiId('coach.mani@okaxis')).toBe(true);
    expect(isValidUpiId('sanmitra@upi')).toBe(true);
    expect(isValidUpiId('not-a-upi')).toBe(false);
    expect(isValidUpiId('bad @upi')).toBe(false);

    const link = buildUpiPayLink({
      upiId: 'sanmitra@okaxis',
      payeeName: 'Sanmitra',
      amountInr: 1500,
      clubName: 'Limitless Boxing',
      month: '2026-12',
    });
    expect(link).toBe(
      'upi://pay?pa=sanmitra%40okaxis&pn=Sanmitra&am=1500&cu=INR&tn=Limitless%20Boxing%20fee%202026-12',
    );

    expect(deriveClubCode('Limitless Boxing', 'LBX')).toBe('LBX');
    expect(formatReceiptSerial('LBX', 2026, 1)).toBe('LBX-2026-0001');
    expect(formatReceiptSerial('LBX', 2026, 2)).toBe('LBX-2026-0002');

    const wa = buildFeeReminderWhatsAppUrl({
      studentName: 'Arjun',
      clubName: 'Limitless Boxing',
      amountInr: 1500,
      dueDate: '2026-12-05',
      upiId: 'sanmitra@okaxis',
      clubLink: 'https://roundone.app/join?club=club-lb',
    });
    expect(decodeURIComponent(wa)).toContain('₹1500');
    expect(decodeURIComponent(wa)).toContain('sanmitra@okaxis');
    expect(decodeURIComponent(wa)).toContain('வணக்கம்');
  });

  it('Mark paid creates sequential receipts 0001 then 0002 with disclaimer and StudentFeeCard shows Pay with UPI', async () => {
    const backend = createMemoryFeeBackend();
    await backend.saveFeeSettings('club-lb', {
      monthlyFeeInr: 1500,
      upiId: 'sanmitra@okaxis',
      payeeName: 'Sanmitra',
      dueDay: 5,
    });

    const { unmount } = render(
      <StudentFeeCard clubId="club-lb" clubName="Limitless Boxing" studentUid="st-1" backend={backend} month="2026-12" />,
    );
    await waitFor(() => {
      expect(screen.getByTestId('student-fee-headline').textContent).toContain('Fee for 2026-12: ₹1,500, due 2026-12-05');
    });
    expect(screen.getByTestId('student-pay-upi-link').getAttribute('href')).toContain('upi://pay?');
    fireEvent.click(screen.getByTestId('student-i-have-paid-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('student-i-have-paid-btn').textContent).toContain('Waiting for coach confirmation');
    });
    unmount();

    // Coach marks st-1 paid -> 0001, then st-2 paid -> 0002
    render(
      <CoachFeesPanel
        club={club}
        members={members}
        clubPageLink="https://roundone.app/join?club=club-lb"
        backend={backend}
        initialMonth="2026-12"
      />,
    );
    await waitFor(() => {
      expect(screen.getByTestId('coach-fee-status-st-1').textContent).toBe('Student says paid');
    });

    fireEvent.click(screen.getByTestId('open-mark-paid-st-1'));
    fireEvent.click(screen.getByTestId('mark-paid-confirm-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('receipt-serial').textContent).toBe('LBX-2026-0001');
      expect(screen.getByTestId('receipt-disclaimer').textContent).toBe(RECEIPT_DISCLAIMER);
    });

    fireEvent.click(screen.getByTestId('open-mark-paid-st-2'));
    fireEvent.click(screen.getByTestId('mark-paid-confirm-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('receipt-serial').textContent).toBe('LBX-2026-0002');
    });
  });
});
