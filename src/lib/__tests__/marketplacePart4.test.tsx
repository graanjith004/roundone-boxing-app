// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import {
  calculateBookingPrice,
  createMemoryBookingStore,
  type CoachSlotDoc,
} from '../marketplaceBookings';
import { CoachCalendarEditor } from '../../components/marketplace/CoachCalendarEditor';
import { StudentBookingPanel } from '../../components/marketplace/StudentBookingPanel';

afterEach(() => cleanup());

describe('Marketplace v3 Part 4: Coach calendar & 70/30 bookings', () => {
  it('rounds student price UP to next ₹10 so coach never gets less than their price', () => {
    for (const coachPrice of [100, 150, 200, 250, 300, 350, 499, 700, 1000]) {
      const p = calculateBookingPrice(coachPrice);
      expect(p.baseStudentPrice % 10).toBe(0);
      expect(p.baseStudentPrice).toBeGreaterThanOrEqual(coachPrice / 0.7 - 1e-6);
      expect(p.coachPrice).toBe(coachPrice);
      expect(p.platformShare).toBe(p.studentPrice - coachPrice);
      expect(p.platformShare).toBeGreaterThanOrEqual(0);
      expect(p.coachPreviewLine).toBe(`You take home ₹${coachPrice}. Students see ₹${p.baseStudentPrice}.`);
    }
    // Concrete check: 350 / 0.7 = 500 -> ₹500
    expect(calculateBookingPrice(350).baseStudentPrice).toBe(500);
    // 200 / 0.7 = 285.71 -> rounds UP to ₹290
    expect(calculateBookingPrice(200).baseStudentPrice).toBe(290);
  });

  it('takes Pro 10% first-session discount strictly from RoundOne share, never from coach', () => {
    const regular = calculateBookingPrice(350, { isProStudent: false, isFirstSessionWithCoach: true });
    const proFirst = calculateBookingPrice(350, { isProStudent: true, isFirstSessionWithCoach: true });
    const proSecond = calculateBookingPrice(350, { isProStudent: true, isFirstSessionWithCoach: false });

    expect(regular.studentPrice).toBe(500);
    expect(regular.discount).toBe(0);
    expect(proFirst.coachPrice).toBe(350); // Coach share untouched!
    expect(proFirst.discount).toBe(50); // 10% of 500
    expect(proFirst.studentPrice).toBe(450);
    expect(proFirst.platformShare).toBe(100); // 150 - 50
    expect(proSecond.discount).toBe(0);
    expect(proSecond.studentPrice).toBe(500);
  });

  it('prevents double-booking the same slot, enforces sparring prerequisites, and tracks status timeline', async () => {
    const store = createMemoryBookingStore();
    const slot: CoachSlotDoc = {
      id: 'slot-1',
      coachUid: 'coach-1',
      clubId: 'club-1',
      serviceType: 'sparring',
      startIso: '2026-12-28T11:00:00.000Z',
      endIso: '2026-12-28T12:00:00.000Z',
      durationMin: 60,
      coachPriceInr: 350,
      bookedByUid: null,
      bookingId: null,
      isOneOff: true,
      createdAt: '2026-12-23T00:00:00.000Z',
    };
    await store.createSlot(slot);

    // Missing waiver fails
    await expect(
      store.bookSlotAtomic({
        slotId: 'slot-1',
        studentUid: 'stu-1',
        studentName: 'Arjun',
        isProStudent: true,
        isFirstSessionWithCoach: true,
        indiaCheckConfirmed: true,
      }),
    ).rejects.toThrow(/waiver/i);

    // Missing India check fails
    await expect(
      store.bookSlotAtomic({
        slotId: 'slot-1',
        studentUid: 'stu-1',
        studentName: 'Arjun',
        isProStudent: true,
        isFirstSessionWithCoach: true,
        waiverAcceptedAt: '2026-12-23T01:00:00.000Z',
        indiaCheckConfirmed: false,
      }),
    ).rejects.toThrow(/India/i);

    // Valid booking succeeds
    const booking = await store.bookSlotAtomic({
      slotId: 'slot-1',
      studentUid: 'stu-1',
      studentName: 'Arjun',
      isProStudent: true,
      isFirstSessionWithCoach: true,
      waiverAcceptedAt: '2026-12-23T01:00:00.000Z',
      indiaCheckConfirmed: true,
    });
    expect(booking.status).toBe('requested');
    expect(booking.coachPrice).toBe(350);
    expect(booking.studentPrice).toBe(450);
    expect(booking.discount).toBe(50);
    expect(booking.platformShare).toBe(100);
    expect(booking.timeline).toHaveLength(1);

    // Second student cannot book the same slot
    await expect(
      store.bookSlotAtomic({
        slotId: 'slot-1',
        studentUid: 'stu-2',
        studentName: 'Karthik',
        isProStudent: false,
        isFirstSessionWithCoach: true,
        waiverAcceptedAt: '2026-12-23T01:05:00.000Z',
        indiaCheckConfirmed: true,
      }),
    ).rejects.toThrow(/already been booked/i);

    // Preview flow: requested -> confirmed -> completed
    const confirmed = await store.updateBookingStatus({
      bookingId: booking.id,
      nextStatus: 'confirmed',
      actorUid: 'coach-1',
    });
    const completed = await store.updateBookingStatus({
      bookingId: booking.id,
      nextStatus: 'completed',
      actorUid: 'coach-1',
    });
    expect(confirmed.status).toBe('confirmed');
    expect(completed.status).toBe('completed');
    expect(completed.timeline.map((t) => t.status)).toEqual(['requested', 'confirmed', 'completed']);
  });

  it('renders coach preview line and student booking protection line', () => {
    render(<CoachCalendarEditor coachUid="c1" clubId="club-1" />);
    expect(screen.getByTestId('coach-price-preview-sparring').textContent).toBe(
      'You take home ₹350. Students see ₹500.',
    );
    expect(screen.getByTestId('coach-calendar-preview-label').textContent).toContain(
      'Preview: no payment is taken',
    );
    cleanup();

    render(
      <StudentBookingPanel
        slots={[
          {
            id: 's1',
            coachUid: 'c1',
            clubId: 'club-1',
            serviceType: 'video_review',
            startIso: '2026-12-28T11:00:00.000Z',
            endIso: '2026-12-28T11:20:00.000Z',
            durationMin: 20,
            coachPriceInr: 200,
            bookedByUid: null,
            bookingId: null,
            isOneOff: true,
            createdAt: '2026-12-23T00:00:00.000Z',
          },
        ]}
        clubName="Limitless Boxing"
        clubCity="Chennai"
        onConfirmBooking={async () => undefined}
      />,
    );
    expect(screen.getByTestId('booking-price-summary').textContent).toContain(
      'Includes booking protection and refunds',
    );
    expect(screen.getByTestId('booking-price-summary').textContent).toContain('₹290');
  });
});
