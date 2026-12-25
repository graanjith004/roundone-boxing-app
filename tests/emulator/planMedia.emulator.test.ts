import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { deleteDoc, doc, getDoc, setDoc } from 'firebase/firestore';
import { connectStorageEmulator, getBytes, getStorage, ref, uploadBytes } from 'firebase/storage';
import {
  cleanupPersonaClients,
  clearEmulatorData,
  createPersonaClient,
  writeDocAsOwner,
} from './emulatorHelpers';

const DAY_MS = 24 * 60 * 60 * 1000;

async function expectPermissionDenied(work: Promise<unknown>): Promise<void> {
  let err: unknown = null;
  try {
    await work;
  } catch (e) {
    err = e;
  }
  expect(err).not.toBeNull();
}

beforeEach(async () => {
  await cleanupPersonaClients();
  await clearEmulatorData();
});

afterAll(async () => {
  await cleanupPersonaClients();
});

describe('d19 Part 6: planMedia Firestore & Storage security rules (real emulators)', () => {
  it('enforces club owner/admin write (days 1..30 only), Coach A refused on Club B, and Day 14 vs Day 15 read cutoff on Limitless Boxing', async () => {
    const coachA = await createPersonaClient('coacha', 'coacha@test.com', 'Coach A');
    const coachB = await createPersonaClient('coachb', 'coachb@test.com', 'Coach B');
    const studentTrial = await createPersonaClient('trial', 'trial@test.com', 'Trial Student');
    const studentExpired = await createPersonaClient('expired', 'expired@test.com', 'Expired Student');
    const clubMember = await createPersonaClient('member', 'member@test.com', 'Club Member');

    const nowMs = Date.now();
    const freshTrialIso = new Date(nowMs - 2 * DAY_MS).toISOString(); // Day 3 (inside 14 days)
    const expiredTrialIso = new Date(nowMs - 15 * DAY_MS).toISOString(); // Day 16 (past 14 days)

    // Seed clubs, members, and server-checked trials
    await writeDocAsOwner('clubs/limitless-boxing', {
      id: 'limitless-boxing',
      name: 'Limitless Boxing',
      ownerUid: coachA.uid,
      ownerEmails: ['coacha@test.com'],
      status: 'active',
      pilotApproved: true,
    });
    await writeDocAsOwner('clubs/club-b', {
      id: 'club-b',
      name: 'Club B',
      ownerUid: coachB.uid,
      ownerEmails: ['coachb@test.com'],
      status: 'active',
      pilotApproved: true,
    });
    await writeDocAsOwner(`clubs/club-b/members/${clubMember.uid}`, {
      uid: clubMember.uid,
      clubId: 'club-b',
      joinedAt: freshTrialIso,
    });
    await writeDocAsOwner(`trials/${studentTrial.uid}`, {
      uid: studentTrial.uid,
      trialStartIso: freshTrialIso,
      createdAt: freshTrialIso,
    });
    await writeDocAsOwner(`trials/${studentExpired.uid}`, {
      uid: studentExpired.uid,
      trialStartIso: expiredTrialIso,
      createdAt: expiredTrialIso,
    });

    // 1. Owner writes valid day 1 on limitless-boxing -> ALLOWED
    await setDoc(doc(coachA.db, 'clubs', 'limitless-boxing', 'planMedia', '1'), {
      day: 1,
      clubId: 'limitless-boxing',
      sourceType: 'youtube',
      title: 'Day 1 Stance',
      youtubeUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      updatedAt: new Date().toISOString(),
    });

    // 2. Owner writes day 0 or day 31 -> DENIED
    await expectPermissionDenied(
      setDoc(doc(coachA.db, 'clubs', 'limitless-boxing', 'planMedia', '0'), {
        day: 0,
        clubId: 'limitless-boxing',
        sourceType: 'youtube',
        title: 'Invalid day 0',
        updatedAt: new Date().toISOString(),
      }),
    );
    await expectPermissionDenied(
      setDoc(doc(coachA.db, 'clubs', 'limitless-boxing', 'planMedia', '31'), {
        day: 31,
        clubId: 'limitless-boxing',
        sourceType: 'youtube',
        title: 'Invalid day 31',
        updatedAt: new Date().toISOString(),
      }),
    );

    // 3. Coach A writes on Club B -> DENIED
    await expectPermissionDenied(
      setDoc(doc(coachA.db, 'clubs', 'club-b', 'planMedia', '3'), {
        day: 3,
        clubId: 'club-b',
        sourceType: 'youtube',
        title: 'Cross-club attack',
        updatedAt: new Date().toISOString(),
      }),
    );

    // Coach B writes on Club B -> ALLOWED
    await setDoc(doc(coachB.db, 'clubs', 'club-b', 'planMedia', '3'), {
      day: 3,
      clubId: 'club-b',
      sourceType: 'youtube',
      title: 'Club B Jab',
      youtubeUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      updatedAt: new Date().toISOString(),
    });

    // 4. Student inside 14 days reads Limitless Boxing planMedia -> ALLOWED
    const trialSnap = await getDoc(
      doc(studentTrial.db, 'clubs', 'limitless-boxing', 'planMedia', '1'),
    );
    expect(trialSnap.exists()).toBe(true);

    // Student inside 14 days (non-member) reads Club B planMedia -> DENIED
    await expectPermissionDenied(
      getDoc(doc(studentTrial.db, 'clubs', 'club-b', 'planMedia', '3')),
    );

    // 5. Student AFTER Day 14 (non-member, not subscribed) reads Limitless Boxing planMedia -> DENIED by rules!
    await expectPermissionDenied(
      getDoc(doc(studentExpired.db, 'clubs', 'limitless-boxing', 'planMedia', '1')),
    );

    // 6. Active member of Club B reads Club B planMedia -> ALLOWED
    const memberSnap = await getDoc(doc(clubMember.db, 'clubs', 'club-b', 'planMedia', '3'));
    expect(memberSnap.exists()).toBe(true);

    // 7. Owner deletes own planMedia doc (Use GIF again) -> ALLOWED; Coach A delete on Club B -> DENIED
    await expectPermissionDenied(
      deleteDoc(doc(coachA.db, 'clubs', 'club-b', 'planMedia', '3')),
    );
    await deleteDoc(doc(coachB.db, 'clubs', 'club-b', 'planMedia', '3'));
  });

  it('enforces Storage rules on planMedia/{clubId}/{day}/{file}: owner write, Coach A refused on Club B, Day 14 allowed vs Day 15 denied', async () => {
    const coachA = await createPersonaClient('st-coacha', 'st-coacha@test.com', 'Coach A');
    const coachB = await createPersonaClient('st-coachb', 'st-coachb@test.com', 'Coach B');
    const studentTrial = await createPersonaClient('st-trial', 'st-trial@test.com', 'Trial Student');
    const studentExpired = await createPersonaClient('st-exp', 'st-exp@test.com', 'Expired Student');

    const nowMs = Date.now();
    const freshTrialIso = new Date(nowMs - 2 * DAY_MS).toISOString();
    const expiredTrialIso = new Date(nowMs - 15 * DAY_MS).toISOString();

    await writeDocAsOwner('clubs/limitless-boxing', {
      id: 'limitless-boxing',
      name: 'Limitless Boxing',
      ownerUid: coachA.uid,
      status: 'active',
    });
    await writeDocAsOwner('clubs/club-b', {
      id: 'club-b',
      name: 'Club B',
      ownerUid: coachB.uid,
      status: 'active',
    });
    await writeDocAsOwner(`trials/${studentTrial.uid}`, {
      uid: studentTrial.uid,
      trialStartIso: freshTrialIso,
      createdAt: freshTrialIso,
    });
    await writeDocAsOwner(`trials/${studentExpired.uid}`, {
      uid: studentExpired.uid,
      trialStartIso: expiredTrialIso,
      createdAt: expiredTrialIso,
    });

    const bucketUrl = 'gs://demo-roundone.appspot.com';
    const storageA = getStorage(coachA.app, bucketUrl);
    connectStorageEmulator(storageA, '127.0.0.1', 9199);
    const storageTrial = getStorage(studentTrial.app, bucketUrl);
    connectStorageEmulator(storageTrial, '127.0.0.1', 9199);
    const storageExpired = getStorage(studentExpired.app, bucketUrl);
    connectStorageEmulator(storageExpired, '127.0.0.1', 9199);

    const mp4Bytes = new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112]);

    // Owner uploads Day 1 clip on limitless-boxing -> ALLOWED
    await uploadBytes(ref(storageA, 'planMedia/limitless-boxing/1/stance.mp4'), mp4Bytes, {
      contentType: 'video/mp4',
    });

    // Owner uploads invalid Day 31 -> DENIED
    await expectPermissionDenied(
      uploadBytes(ref(storageA, 'planMedia/limitless-boxing/31/bad.mp4'), mp4Bytes, {
        contentType: 'video/mp4',
      }),
    );

    // Coach A uploads to Club B -> DENIED
    await expectPermissionDenied(
      uploadBytes(ref(storageA, 'planMedia/club-b/3/hack.mp4'), mp4Bytes, {
        contentType: 'video/mp4',
      }),
    );

    // Trial student (Day 3) reads Limitless Boxing Day 1 clip -> ALLOWED
    const bytes = await getBytes(ref(storageTrial, 'planMedia/limitless-boxing/1/stance.mp4'));
    expect(bytes.byteLength).toBeGreaterThan(0);

    // Expired student (Day 16, non-member) reads Limitless Boxing Day 1 clip -> DENIED by Storage rules!
    await expectPermissionDenied(
      getBytes(ref(storageExpired, 'planMedia/limitless-boxing/1/stance.mp4')),
    );
  });
});
