import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
} from 'firebase/firestore';
import {
  cleanupPersonaClients,
  clearEmulatorData,
  createPersonaClient,
  seedAdminDocAsOwner,
} from './emulatorHelpers';
import { createFirestoreBookingStore, type CoachSlotDoc } from '../../src/lib/marketplaceBookings';
import { incrementServerAiReviewCounter } from '../../src/lib/freeTierAndLimits';

beforeEach(async () => {
  await clearEmulatorData();
});

afterAll(async () => {
  await cleanupPersonaClients();
});

describe('Marketplace v3: Firestore Emulator Security Rules & Transactions', () => {
  it('enforces admin-only coach badges, private coach certificates/ID docs, and Coach A vs Coach B isolation', async () => {
    const admin = await createPersonaClient('admin', 'admin@r1.test', 'Admin');
    await seedAdminDocAsOwner(admin.uid);
    const coachA = await createPersonaClient('coachA', 'coacha@r1.test', 'Coach A');
    const coachB = await createPersonaClient('coachB', 'coachb@r1.test', 'Coach B');
    const studentA = await createPersonaClient('stuA', 'stua@r1.test', 'Student A');

    // Coach A creates profile with empty badges
    await setDoc(doc(coachA.db, 'coachProfiles', coachA.uid), {
      coachUid: coachA.uid,
      displayName: 'Coach A',
      badges: [],
      checkedCertificates: [],
      isFoundingCoach: false,
      updatedAt: new Date().toISOString(),
    });

    // Coach A CANNOT self-assign badges
    await expect(
      updateDoc(doc(coachA.db, 'coachProfiles', coachA.uid), {
        badges: ['id_verified'],
      }),
    ).rejects.toThrow();

    // Admin CAN assign badges
    await updateDoc(doc(admin.db, 'coachProfiles', coachA.uid), {
      badges: ['id_verified', 'certificate_checked', 'club_visited'],
    });
    const profSnap = await getDoc(doc(studentA.db, 'coachProfiles', coachA.uid));
    expect(profSnap.data()?.badges).toEqual(['id_verified', 'certificate_checked', 'club_visited']);

    // Coach A uploads an ID certificate
    await setDoc(doc(coachA.db, 'coachCertificates', 'cert-1'), {
      id: 'cert-1',
      coachUid: coachA.uid,
      clubId: 'club-a',
      type: 'police_verification',
      year: 2026,
      storagePath: `coachCertificates/${coachA.uid}/cert-1/id.pdf`,
      fileName: 'id.pdf',
      contentType: 'application/pdf',
      sizeBytes: 250000,
      isIdDocument: true,
      status: 'pending',
      createdAt: new Date().toISOString(),
    });

    // Student A and Coach B CANNOT read Coach A's certificate/ID doc
    await expect(getDoc(doc(studentA.db, 'coachCertificates', 'cert-1'))).rejects.toThrow();
    await expect(getDoc(doc(coachB.db, 'coachCertificates', 'cert-1'))).rejects.toThrow();

    // Coach A CANNOT mark their own certificate checked
    await expect(
      updateDoc(doc(coachA.db, 'coachCertificates', 'cert-1'), { status: 'checked' }),
    ).rejects.toThrow();

    // Admin CAN read and mark checked
    const adminCert = await getDoc(doc(admin.db, 'coachCertificates', 'cert-1'));
    expect(adminCert.exists()).toBe(true);
    await updateDoc(doc(admin.db, 'coachCertificates', 'cert-1'), {
      status: 'checked',
      adminNote: 'Verified',
    });
  });

  it('prevents double-booking a slot via Firestore transaction and isolates bookings, disputes, chat & join codes', async () => {
    const admin = await createPersonaClient('admin2', 'admin2@r1.test', 'Admin');
    await seedAdminDocAsOwner(admin.uid);
    const coachA = await createPersonaClient('coachA2', 'coacha2@r1.test', 'Coach A');
    const coachB = await createPersonaClient('coachB2', 'coachb2@r1.test', 'Coach B');
    const studentA = await createPersonaClient('stuA2', 'stua2@r1.test', 'Student A');
    const studentB = await createPersonaClient('stuB2', 'stub2@r1.test', 'Student B');

    const coachAStore = createFirestoreBookingStore(coachA.db);
    const stuAStore = createFirestoreBookingStore(studentA.db);
    const stuBStore = createFirestoreBookingStore(studentB.db);

    const slot: CoachSlotDoc = {
      id: 'slot-em-1',
      coachUid: coachA.uid,
      clubId: 'club-a',
      serviceType: 'video_review',
      startIso: '2026-12-28T10:00:00.000Z',
      endIso: '2026-12-28T10:20:00.000Z',
      durationMin: 20,
      coachPriceInr: 200,
      bookedByUid: null,
      bookingId: null,
      isOneOff: true,
      createdAt: new Date().toISOString(),
    };
    await coachAStore.createSlot(slot);

    // Student A books the slot atomically
    const booking = await stuAStore.bookSlotAtomic({
      slotId: 'slot-em-1',
      studentUid: studentA.uid,
      studentName: 'Student A',
      isProStudent: true,
      isFirstSessionWithCoach: true,
      indiaCheckConfirmed: true,
    });
    expect(booking.status).toBe('requested');

    // Student B CANNOT double-book the same slot
    await expect(
      stuBStore.bookSlotAtomic({
        slotId: 'slot-em-1',
        studentUid: studentB.uid,
        studentName: 'Student B',
        isProStudent: false,
        isFirstSessionWithCoach: true,
        indiaCheckConfirmed: true,
      }),
    ).rejects.toThrow(/already been booked/i);

    // Student B and Coach B CANNOT read Student A's booking
    await expect(getDoc(doc(studentB.db, 'bookings', booking.id))).rejects.toThrow();
    await expect(getDoc(doc(coachB.db, 'bookings', booking.id))).rejects.toThrow();

    // Dispute: Student A opens; Coach B cannot read; only Admin can decide
    await setDoc(doc(studentA.db, 'disputes', 'disp-1'), {
      id: 'disp-1',
      bookingId: booking.id,
      coachUid: coachA.uid,
      studentUid: studentA.uid,
      openedBy: 'student',
      openedByUid: studentA.uid,
      reasonText: 'Session never started',
      photoUrls: [],
      status: 'open',
      createdAt: new Date().toISOString(),
    });
    await expect(getDoc(doc(coachB.db, 'disputes', 'disp-1'))).rejects.toThrow();
    await expect(
      updateDoc(doc(coachA.db, 'disputes', 'disp-1'), { status: 'resolved', decision: 'coach' }),
    ).rejects.toThrow();
    await updateDoc(doc(admin.db, 'disputes', 'disp-1'), {
      status: 'resolved',
      decision: 'student',
    });

    // Chat thread: Student B and Coach B CANNOT read Student A <-> Coach A thread or messages
    const threadId = `${coachA.uid}__${studentA.uid}`;
    await setDoc(doc(studentA.db, 'chatThreads', threadId), {
      coachUid: coachA.uid,
      studentUid: studentA.uid,
      createdAt: new Date().toISOString(),
    });
    await setDoc(doc(studentA.db, 'chatThreads', threadId, 'messages', 'm1'), {
      id: 'm1',
      threadId,
      coachUid: coachA.uid,
      studentUid: studentA.uid,
      senderUid: studentA.uid,
      text: 'Hello coach!',
      createdAt: new Date().toISOString(),
    });
    await expect(getDoc(doc(studentB.db, 'chatThreads', threadId))).rejects.toThrow();
    await expect(
      getDoc(doc(studentB.db, 'chatThreads', threadId, 'messages', 'm1')),
    ).rejects.toThrow();
    await expect(
      getDoc(doc(coachB.db, 'chatThreads', threadId, 'messages', 'm1')),
    ).rejects.toThrow();

    // Gym join code: Student A creates, Coach A marks used, Student B cannot read
    await setDoc(doc(studentA.db, 'gymJoinCodes', 'R1-CLUB-1234'), {
      code: 'R1-CLUB-1234',
      clubId: 'club-a',
      coachUid: coachA.uid,
      studentUid: studentA.uid,
      studentName: 'Student A',
      discountPercent: 15,
      status: 'issued',
      createdAt: new Date().toISOString(),
    });
    await expect(getDoc(doc(studentB.db, 'gymJoinCodes', 'R1-CLUB-1234'))).rejects.toThrow();
    await updateDoc(doc(coachA.db, 'gymJoinCodes', 'R1-CLUB-1234'), {
      status: 'used',
      usedAt: new Date().toISOString(),
    });
  });

  it('prevents coach from editing/deleting reviews, isolates coach-only student ratings, and enforces +1 AI review counters', async () => {
    const admin = await createPersonaClient('admin3', 'admin3@r1.test', 'Admin');
    await seedAdminDocAsOwner(admin.uid);
    const coachA = await createPersonaClient('coachA3', 'coacha3@r1.test', 'Coach A');
    const coachB = await createPersonaClient('coachB3', 'coachb3@r1.test', 'Coach B');
    const studentA = await createPersonaClient('stuA3', 'stua3@r1.test', 'Student A');

    // Student A posts a review
    await setDoc(doc(studentA.db, 'reviews', 'rev-1'), {
      id: 'rev-1',
      coachUid: coachA.uid,
      clubId: 'club-a',
      studentUid: studentA.uid,
      studentName: 'Student A',
      stars: 4,
      text: 'Solid pad work!',
      coachReply: null,
      createdAt: new Date().toISOString(),
    });

    // Coach A CANNOT edit review stars or text
    await expect(
      updateDoc(doc(coachA.db, 'reviews', 'rev-1'), { stars: 5, text: 'Changed!' }),
    ).rejects.toThrow();

    // Coach A CAN reply once
    await updateDoc(doc(coachA.db, 'reviews', 'rev-1'), {
      coachReply: 'Thanks for training hard!',
      coachRepliedAt: new Date().toISOString(),
    });

    // Coach A CANNOT reply a second time or delete the review
    await expect(
      updateDoc(doc(coachA.db, 'reviews', 'rev-1'), {
        coachReply: 'Edited reply',
        coachRepliedAt: new Date().toISOString(),
      }),
    ).rejects.toThrow();
    await expect(deleteDoc(doc(coachA.db, 'reviews', 'rev-1'))).rejects.toThrow();

    // Admin CAN delete review
    await deleteDoc(doc(admin.db, 'reviews', 'rev-1'));

    // Coach-only student rating: Student A and Coach B CANNOT read
    await setDoc(doc(coachA.db, 'studentRatings', 'sr-1'), {
      coachUid: coachA.uid,
      studentUid: studentA.uid,
      tag: 'late',
      createdAt: new Date().toISOString(),
    });
    await expect(getDoc(doc(studentA.db, 'studentRatings', 'sr-1'))).rejects.toThrow();
    await expect(getDoc(doc(coachB.db, 'studentRatings', 'sr-1'))).rejects.toThrow();

    // Server-side AI review counter: +1 succeeds, decrement/reset is DENIED
    const c1 = await incrementServerAiReviewCounter(
      studentA.db,
      studentA.uid,
      Date.parse('2026-12-23T10:00:00.000Z'),
    );
    expect(c1).toEqual({ usedToday: 1, usedThisMonth: 1 });
    const c2 = await incrementServerAiReviewCounter(
      studentA.db,
      studentA.uid,
      Date.parse('2026-12-23T10:05:00.000Z'),
    );
    expect(c2).toEqual({ usedToday: 2, usedThisMonth: 2 });

    await expect(
      setDoc(doc(studentA.db, 'users', studentA.uid, 'aiReviewCounters', 'day-2026-12-23'), {
        count: 0,
        period: 'day-2026-12-23',
        updatedAt: new Date().toISOString(),
      }),
    ).rejects.toThrow();
  });
});
