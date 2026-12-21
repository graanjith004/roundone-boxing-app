import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { collectionGroup, deleteDoc, doc, getDoc, getDocs, setDoc } from 'firebase/firestore';
import {
  approveClubAsOwner,
  clearEmulatorData,
  cleanupPersonaClients,
  createPersonaClient,
  seedAdminDocAsOwner,
} from './emulatorHelpers';
import {
  createCoachClubForUser,
  createClubInviteAsCoach,
  redeemClubInviteByCode,
  setCoachShareConsent,
  syncUserOnSignIn,
} from '../../src/lib/firestoreStore';
import { createEmptyHoursArray, createEmptyScreensMap } from '../../src/lib/usageTimer';

function makeValidUsageDay(uid: string, date = '2026-12-19') {
  const hours = createEmptyHoursArray();
  hours[9] = 15;
  const screens = createEmptyScreensMap();
  screens.home = 15;
  return {
    uid,
    date,
    opens: 1,
    activeMinutes: 15,
    minutesByHour: hours,
    firstOpenAt: '2026-12-19T03:30:00.000Z',
    lastExitAt: '2026-12-19T03:45:00.000Z',
    visits: [
      {
        id: 'visit-1',
        enteredAt: '2026-12-19T03:30:00.000Z',
        exitedAt: '2026-12-19T03:45:00.000Z',
        activeSec: 900,
      },
    ],
    minutesByScreen: screens,
  };
}

describe('Firestore Rules — Usage Days & Workouts Security (Emulator)', () => {
  beforeEach(async () => {
    await clearEmulatorData();
  });

  afterEach(async () => {
    await cleanupPersonaClients();
  });

  it('enforces usageDays isolation: player self-only, coach denied, admin allowed, invalid writes refused', async () => {
    const admin = await createPersonaClient('admin', 'admin@roundone.test', 'Admin User');
    await seedAdminDocAsOwner(admin.uid);
    await syncUserOnSignIn(admin.authSummary, admin.backend);

    const coach = await createPersonaClient('coach', 'coach@roundone.test', 'Coach Ravi');
    const initialCoachUser = await syncUserOnSignIn(coach.authSummary, coach.backend);
    const { club, user: coachUser } = await createCoachClubForUser(
      initialCoachUser,
      {
        name: 'Iron Fist Club',
        area: 'Adyar',
        openHours: '6 AM - 9 PM',
        monthlyFeeInr: 1500,
        tagline: 'Boxing fundamentals',
      },
      coach.backend,
    );
    await approveClubAsOwner(club as unknown as Record<string, unknown> & { id: string });

    const studentA = await createPersonaClient('studentA', 'studenta@roundone.test', 'Student A');
    let studentAUser = await syncUserOnSignIn(studentA.authSummary, studentA.backend);
    const invite = await createClubInviteAsCoach(
      coachUser,
      club.id,
      { method: 'email', email: studentA.email },
      coach.backend,
    );
    const joined = await redeemClubInviteByCode(studentAUser, club.id, invite.code!, studentA.backend);
    studentAUser = await setCoachShareConsent(joined.user, true, studentA.backend);

    const studentB = await createPersonaClient('studentB', 'studentb@roundone.test', 'Student B');
    await syncUserOnSignIn(studentB.authSummary, studentB.backend);

    // 1. Student A can write & read their own valid usageDays doc
    const validUsage = makeValidUsageDay(studentA.uid);
    await setDoc(doc(studentA.db, 'users', studentA.uid, 'usageDays', '2026-12-19'), validUsage);
    const selfSnap = await getDoc(doc(studentA.db, 'users', studentA.uid, 'usageDays', '2026-12-19'));
    expect(selfSnap.exists()).toBe(true);
    expect(selfSnap.data()?.activeMinutes).toBe(15);

    // 2. Student B CANNOT read Student A's usageDays
    await expect(
      getDoc(doc(studentB.db, 'users', studentA.uid, 'usageDays', '2026-12-19')),
    ).rejects.toMatchObject({ code: 'permission-denied' });

    // 3. Coach CANNOT read Student A's usageDays (even though Student A consented & is in Coach's club)
    await expect(
      getDoc(doc(coach.db, 'users', studentA.uid, 'usageDays', '2026-12-19')),
    ).rejects.toMatchObject({ code: 'permission-denied' });

    // 4. Admin CAN read Student A's usageDays (direct & collectionGroup)
    const adminDirect = await getDoc(doc(admin.db, 'users', studentA.uid, 'usageDays', '2026-12-19'));
    expect(adminDirect.exists()).toBe(true);
    const adminGroup = await getDocs(collectionGroup(admin.db, 'usageDays'));
    expect(adminGroup.docs.length).toBe(1);

    // 5. Validation: 25 hours is refused
    await expect(
      setDoc(doc(studentA.db, 'users', studentA.uid, 'usageDays', '2026-12-20'), {
        ...validUsage,
        date: '2026-12-20',
        minutesByHour: Array.from({ length: 25 }, () => 1),
      }),
    ).rejects.toMatchObject({ code: 'permission-denied' });

    // 6. Validation: 2000 activeMinutes is refused
    await expect(
      setDoc(doc(studentA.db, 'users', studentA.uid, 'usageDays', '2026-12-20'), {
        ...validUsage,
        date: '2026-12-20',
        activeMinutes: 2000,
      }),
    ).rejects.toMatchObject({ code: 'permission-denied' });

    // 7. Validation: an hour > 60 min is refused
    const badHour = createEmptyHoursArray();
    badHour[5] = 65;
    await expect(
      setDoc(doc(studentA.db, 'users', studentA.uid, 'usageDays', '2026-12-20'), {
        ...validUsage,
        date: '2026-12-20',
        minutesByHour: badHour,
      }),
    ).rejects.toMatchObject({ code: 'permission-denied' });

    // 8. Validation: > 50 visits is refused
    const tooManyVisits = Array.from({ length: 51 }, (_, i) => ({
      id: `v-${i}`,
      enteredAt: '2026-12-20T01:00:00.000Z',
      exitedAt: '2026-12-20T01:01:00.000Z',
      activeSec: 60,
    }));
    await expect(
      setDoc(doc(studentA.db, 'users', studentA.uid, 'usageDays', '2026-12-20'), {
        ...validUsage,
        date: '2026-12-20',
        visits: tooManyVisits,
      }),
    ).rejects.toMatchObject({ code: 'permission-denied' });

    // 9. Workouts: Student A writes workout with clubId; Coach can read because student consented; Student B cannot; Admin can
    const workoutDoc = {
      id: 'w-1',
      uid: studentA.uid,
      clubId: club.id,
      date: '2026-12-19',
      startedAt: '2026-12-19T04:00:00.000Z',
      finishedAt: '2026-12-19T04:15:00.000Z',
      minutes: 15,
      segmentsDone: 5,
      title: 'Day 1: Boxing Foundations',
      category: 'guided',
    };
    await setDoc(doc(studentA.db, 'users', studentA.uid, 'workouts', 'w-1'), workoutDoc);

    const coachWorkoutRead = await getDoc(doc(coach.db, 'users', studentA.uid, 'workouts', 'w-1'));
    expect(coachWorkoutRead.exists()).toBe(true);

    await expect(
      getDoc(doc(studentB.db, 'users', studentA.uid, 'workouts', 'w-1')),
    ).rejects.toMatchObject({ code: 'permission-denied' });

    const adminWorkouts = await getDocs(collectionGroup(admin.db, 'workouts'));
    expect(adminWorkouts.docs.length).toBe(1);

    // 10. Student A can delete their own usage history
    await deleteDoc(doc(studentA.db, 'users', studentA.uid, 'usageDays', '2026-12-19'));
    const afterDelete = await getDoc(doc(studentA.db, 'users', studentA.uid, 'usageDays', '2026-12-19'));
    expect(afterDelete.exists()).toBe(false);
  });
});
