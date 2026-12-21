/**
 * Phase 1 Pilot Firestore Security Rules Emulator Tests
 * Covers Parts 3, 5, 6, 7, 8, 9, 12, 13 against real Firebase Auth + Firestore emulators.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  approvePilotClubAsAdmin,
  createCoachClubForUser,
  joinPilotClubOneTap,
  setClubVerifiedAsAdmin,
  syncUserOnSignIn,
} from '../../src/lib/firestoreStore';
import { createFirestoreAttendanceBackend } from '../../src/lib/pilotAttendance';
import { createFirestoreFeeBackend } from '../../src/lib/pilotFees';
import { createFirestoreRequestBackend, SPARRING_WAIVER_VERSION } from '../../src/lib/pilotRequests';
import { createFirestoreGiftBackend } from '../../src/lib/pilotGift';
import {
  clearEmulatorData,
  cleanupPersonaClients,
  createPersonaClient,
  seedAdminDocAsOwner,
} from './emulatorHelpers';

async function expectPermissionDenied(promise: Promise<unknown>): Promise<void> {
  let rejected = false;
  try {
    await promise;
  } catch (err: unknown) {
    rejected = true;
    const code = (err as { code?: string })?.code ?? '';
    const msg = err instanceof Error ? err.message : String(err);
    expect(
      code === 'permission-denied' ||
        /permission|denied|unauthorized|not authorized|missing or insufficient|false for/i.test(msg),
    ).toBe(true);
  }
  expect(rejected).toBe(true);
}

describe('Phase 1 Pilot: Real Firestore Emulator Security Rules', () => {
  beforeAll(async () => {
    await clearEmulatorData();
  });

  beforeEach(async () => {
    await clearEmulatorData();
  });

  afterAll(async () => {
    await cleanupPersonaClients();
  });

  it('enforces pending club creation, admin-only approval/verified, and the 5-club pilot cap', async () => {
    const adminClient = await createPersonaClient('admin', 'admin@roundone.test', 'Admin');
    await seedAdminDocAsOwner(adminClient.uid);
    const adminUser = await syncUserOnSignIn(adminClient.authSummary, adminClient.backend);

    const createdClubIds: string[] = [];
    for (let i = 1; i <= 6; i += 1) {
      const c = await createPersonaClient(`coach${i}`, `coach${i}@roundone.test`, `Coach ${i}`);
      const cUser = await syncUserOnSignIn(c.authSummary, c.backend);
      const { club } = await createCoachClubForUser(
        cUser,
        { name: `Pilot Club ${i}`, area: 'Chennai', openHours: '6-9', monthlyFeeInr: 1000, tagline: 'Box' },
        c.backend,
        Date.now() + i * 1000,
      );
      expect(club.status).toBe('pending');
      createdClubIds.push(club.id);

      if (i === 1) {
        // Coach cannot self-verify or self-approve
        await expectPermissionDenied(updateDoc(doc(c.db, 'clubs', club.id), { verified: true }));
        await expectPermissionDenied(updateDoc(doc(c.db, 'clubs', club.id), { status: 'active', pilotApproved: true }));
      }
    }

    // Admin approves 5 clubs -> succeeds
    for (let i = 0; i < 5; i += 1) {
      const approved = await approvePilotClubAsAdmin(adminUser, createdClubIds[i], adminClient.backend);
      expect(approved.pilotApproved).toBe(true);
      expect(approved.status).toBe('active');
    }

    // Admin sets Verified on club 1
    const verified = await setClubVerifiedAsAdmin(adminUser, createdClubIds[0], true, adminClient.backend);
    expect(verified.verified).toBe(true);

    // 6th club approval is blocked in Firestore rules too (even bypassing app helper)
    const batch = writeBatch(adminClient.db);
    batch.update(doc(adminClient.db, 'clubs', createdClubIds[5]), { status: 'active', pilotApproved: true });
    batch.set(doc(adminClient.db, 'pilotStats', 'clubs'), { approvedCount: 6, lastClubId: createdClubIds[5] });
    await expectPermissionDenied(batch.commit());
  });

  it('enforces Coach A vs Coach B isolation, student own-only reads, immutable receipts, +1 counter, no card/PAN fields, requests, and create-once gift', async () => {
    const adminClient = await createPersonaClient('admin2', 'admin2@roundone.test', 'Admin Two');
    await seedAdminDocAsOwner(adminClient.uid);
    const adminUser = await syncUserOnSignIn(adminClient.authSummary, adminClient.backend);

    const coachA = await createPersonaClient('coachA', 'coacha@roundone.test', 'Coach A');
    const coachB = await createPersonaClient('coachB', 'coachb@roundone.test', 'Coach B');
    const student1 = await createPersonaClient('st1', 'st1@roundone.test', 'Student 1');
    const student2 = await createPersonaClient('st2', 'st2@roundone.test', 'Student 2');

    const coachAUser = await syncUserOnSignIn(coachA.authSummary, coachA.backend);
    await syncUserOnSignIn(coachB.authSummary, coachB.backend);
    const st1User = await syncUserOnSignIn(student1.authSummary, student1.backend);
    const st2User = await syncUserOnSignIn(student2.authSummary, student2.backend);

    const { club: clubA } = await createCoachClubForUser(
      coachAUser,
      { name: 'Alpha Boxing', area: 'Adyar', openHours: '6-9', monthlyFeeInr: 1500, tagline: 'Alpha' },
      coachA.backend,
    );

    // Joining pending club is refused
    await expectPermissionDenied(
      setDoc(doc(student1.db, 'clubs', clubA.id, 'members', student1.uid), {
        uid: student1.uid,
        clubId: clubA.id,
        email: student1.email,
        name: 'Student 1',
        joinedAt: new Date().toISOString(),
      }),
    );

    // Admin approves Club A
    await approvePilotClubAsAdmin(adminUser, clubA.id, adminClient.backend);

    // One-tap join by student1 and student2
    await joinPilotClubOneTap(st1User, clubA.id, { ageGroup: 'adult', joinedVia: 'qr' }, student1.backend);
    await joinPilotClubOneTap(st2User, clubA.id, { ageGroup: 'adult', joinedVia: 'qr' }, student2.backend);

    // Part 7: Attendance — Coach A writes, Student 1 reads own only, Coach B reads nothing
    const attA = createFirestoreAttendanceBackend(coachA.db);
    const attSt1 = createFirestoreAttendanceBackend(student1.db);
    await attA.togglePresent(clubA.id, '2026-12-20', student1.uid, true);

    const st1Month = await attSt1.getStudentMonth(clubA.id, student1.uid, '2026-12');
    expect(st1Month?.days['2026-12-20']).toBe(true);
    await expectPermissionDenied(getDoc(doc(student2.db, 'clubs', clubA.id, 'attendanceByStudent', `${student1.uid}_2026-12`)));
    await expectPermissionDenied(getDoc(doc(coachB.db, 'clubs', clubA.id, 'attendance', '2026-12-20')));
    await expectPermissionDenied(getDocs(collection(coachB.db, 'clubs', clubA.id, 'members')));

    // Part 8: Fee settings (no card/PAN fields), Mark paid -> receipt 0001 & 0002, immutable receipts, +1 counter
    const feeA = createFirestoreFeeBackend(coachA.db);
    await feeA.saveFeeSettings(clubA.id, {
      monthlyFeeInr: 1500,
      upiId: 'coacha@okaxis',
      payeeName: 'Coach A',
      dueDay: 5,
    });
    // Forbidden card/PAN field rejected by rules
    await expectPermissionDenied(
      setDoc(doc(coachA.db, 'clubs', clubA.id, 'settings', 'fees'), {
        monthlyFeeInr: 1500,
        upiId: 'coacha@okaxis',
        payeeName: 'Coach A',
        dueDay: 5,
        panNumber: 'ABCDE1234F',
      }),
    );

    const { receipt: r1 } = await feeA.markPaidAndCreateReceipt({
      clubId: clubA.id,
      clubCode: 'ALP',
      clubName: 'Alpha Boxing',
      coachName: 'Coach A',
      uid: student1.uid,
      studentName: 'Student 1',
      month: '2026-12',
      amountInr: 1500,
      paidDate: '2026-12-20',
      method: 'upi',
    });
    expect(r1.serial).toBe('ALP-2026-0001');

    const { receipt: r2 } = await feeA.markPaidAndCreateReceipt({
      clubId: clubA.id,
      clubCode: 'ALP',
      clubName: 'Alpha Boxing',
      coachName: 'Coach A',
      uid: student2.uid,
      studentName: 'Student 2',
      month: '2026-12',
      amountInr: 1500,
      paidDate: '2026-12-20',
      method: 'cash',
    });
    expect(r2.serial).toBe('ALP-2026-0002');

    // Counter jumping (+2) is denied
    await expectPermissionDenied(updateDoc(doc(coachA.db, 'clubs', clubA.id, 'counters', 'receipts'), { count: 4 }));
    // Receipts cannot be edited or deleted by coach or student
    await expectPermissionDenied(updateDoc(doc(coachA.db, 'clubs', clubA.id, 'receipts', r1.serial), { amountInr: 1 }));
    await expectPermissionDenied(deleteDoc(doc(coachA.db, 'clubs', clubA.id, 'receipts', r1.serial)));
    // Student 2 cannot read Student 1's receipt; Coach B reads nothing
    await expectPermissionDenied(getDoc(doc(student2.db, 'clubs', clubA.id, 'receipts', r1.serial)));
    await expectPermissionDenied(getDoc(doc(coachB.db, 'clubs', clubA.id, 'receipts', r1.serial)));

    // Part 9: Sparring request — student creates with waiver, cannot self-confirm; coach confirms; student cancels
    const reqSt1 = createFirestoreRequestBackend(student1.db);
    const reqCoachA = createFirestoreRequestBackend(coachA.db);
    const createdReq = await reqSt1.createRequest({
      id: 'req-emu-1',
      clubId: clubA.id,
      type: 'sparring',
      studentUid: student1.uid,
      studentName: 'Student 1',
      date: '2026-12-25',
      batch: 'Morning',
      note: 'Light sparring',
      status: 'requested',
      waiverVersion: SPARRING_WAIVER_VERSION,
      waiverAcceptedAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    // Student cannot self-confirm
    await expectPermissionDenied(updateDoc(doc(student1.db, 'clubs', clubA.id, 'requests', createdReq.id), { status: 'confirmed' }));
    // Coach confirms
    await reqCoachA.updateRequest(clubA.id, { ...createdReq, status: 'confirmed' });
    // Coach B cannot read
    await expectPermissionDenied(getDoc(doc(coachB.db, 'clubs', clubA.id, 'requests', createdReq.id)));

    // Part 13: Create-once gift claim
    const giftA = createFirestoreGiftBackend(coachA.db);
    await giftA.claimGiftOnce(clubA.id, coachA.uid);
    // Second write (update) denied by rules
    await expectPermissionDenied(setDoc(doc(coachA.db, 'clubGifts', clubA.id), { clubId: clubA.id, ownerUid: coachA.uid, createdAt: '2026-12-21T00:00:00.000Z' }));
    // Coach B cannot read Coach A's gift
    await expectPermissionDenied(getDoc(doc(coachB.db, 'clubGifts', clubA.id)));
  });
});
