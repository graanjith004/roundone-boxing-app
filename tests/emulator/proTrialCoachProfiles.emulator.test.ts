import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  createCoachClubForUser,
  getBillingAdapterForBackend,
  joinClubAsUser,
  syncUserOnSignIn,
} from '../../src/lib/firestoreStore';
import { MS_PER_DAY } from '../../src/lib/plan';
import {
  cleanupPersonaClients,
  clearEmulatorData,
  createPersonaClient,
  seedAdminDocAsOwner,
  writeDocAsOwner,
} from './emulatorHelpers';

beforeEach(async () => {
  await cleanupPersonaClients();
  await clearEmulatorData();
});

afterEach(async () => {
  await cleanupPersonaClients();
});

describe('Firebase Emulator: Part E & F — Privacy, Pro Billing, Coach Profiles, PublicClubs & 70/30 Payouts', () => {
  it('P1 & P2: Coach A cannot read Coach B members (get/list/collectionGroup), users/{uid}, usageDays, or proBilling', async () => {
    const coachA = await createPersonaClient('coachA', 'coacha@test.com', 'Coach A');
    const coachB = await createPersonaClient('coachB', 'coachb@test.com', 'Coach B');
    const studB = await createPersonaClient('studB', 'studb@test.com', 'Student B');

    const userA = await syncUserOnSignIn(coachA.authSummary, coachA.backend);
    const userB = await syncUserOnSignIn(coachB.authSummary, coachB.backend);
    const userStudB = await syncUserOnSignIn(studB.authSummary, studB.backend);

    await createCoachClubForUser(
      userA,
      { name: 'Club A', area: 'Adyar', openHours: '6-9', monthlyFeeInr: 1000, tagline: 'A' },
      coachA.backend,
    );
    const { club: clubB } = await createCoachClubForUser(
      userB,
      { name: 'Club B', area: 'Velachery', openHours: '6-9', monthlyFeeInr: 1000, tagline: 'B' },
      coachB.backend,
    );

    // Approve Club B so it is open for pilot joining under v3's stricter rules
    await writeDocAsOwner(`clubs/${clubB.id}`, { ...clubB, status: 'active', pilotApproved: true });

    // Student B joins Club B without Pro
    await joinClubAsUser(userStudB, clubB.id, studB.backend);

    // Seed usageDays & proBilling for Student B
    const nowMs = Date.now();
    await writeDocAsOwner(`users/${studB.uid}/usageDays/2026-12-20`, {
      uid: studB.uid,
      date: '2026-12-20',
      activeMinutes: 15,
      minutesByHour: Array(24).fill(0),
      visits: [],
    });
    await writeDocAsOwner(`proBilling/${studB.uid}`, {
      uid: studB.uid,
      proStatus: 'trial',
      trialStartIso: new Date(nowMs).toISOString(),
      trialEndsAt: new Date(nowMs + 30 * MS_PER_DAY).toISOString(),
      trialEndsAtMs: nowMs + 30 * MS_PER_DAY,
    });

    // Coach A cannot get, list, or collectionGroup-query Coach B's members
    await expect(getDoc(doc(coachA.db, 'clubs', clubB.id, 'members', studB.uid))).rejects.toThrow();
    await expect(getDocs(collection(coachA.db, 'clubs', clubB.id, 'members'))).rejects.toThrow();
    await expect(getDocs(collectionGroup(coachA.db, 'members'))).rejects.toThrow();

    // Coach A cannot read Student B's users/{uid}, usageDays, or proBilling
    await expect(getDoc(doc(coachA.db, 'users', studB.uid))).rejects.toThrow();
    await expect(getDoc(doc(coachA.db, 'users', studB.uid, 'usageDays', '2026-12-20'))).rejects.toThrow();
    await expect(getDoc(doc(coachA.db, 'proBilling', studB.uid))).rejects.toThrow();

    // Coach B CAN read their own club's member
    const snap = await getDoc(doc(coachB.db, 'clubs', clubB.id, 'members', studB.uid));
    expect(snap.exists()).toBe(true);
  });

  it('P7: User cannot give themselves Pro, a trial, a second ₹1 trial, extend trialEndsAt, or delete proBilling', async () => {
    const stud = await createPersonaClient('pro-u1', 'prou1@test.com', 'Pro Boxer');
    await syncUserOnSignIn(stud.authSummary, stud.backend);
    const nowMs = Date.now();

    // Cannot create with proStatus = 'active' (self-grant Pro)
    await expect(
      setDoc(doc(stud.db, 'proBilling', stud.uid), {
        uid: stud.uid,
        proStatus: 'active',
        trialEndsAtMs: nowMs + 30 * MS_PER_DAY,
      }),
    ).rejects.toThrow();

    // Cannot create with proStatus = 'trial' (self-grant ₹1 trial)
    await expect(
      setDoc(doc(stud.db, 'proBilling', stud.uid), {
        uid: stud.uid,
        proStatus: 'trial',
        trialStartIso: new Date(nowMs).toISOString(),
        trialEndsAt: new Date(nowMs + 30 * MS_PER_DAY).toISOString(),
        trialEndsAtMs: nowMs + 30 * MS_PER_DAY,
        activeUntil: null,
        updatedAt: new Date(nowMs).toISOString(),
      }),
    ).rejects.toThrow();

    // Cannot create with extended 60-day trial
    await expect(
      setDoc(doc(stud.db, 'proBilling', stud.uid), {
        uid: stud.uid,
        proStatus: 'trial',
        trialEndsAtMs: nowMs + 60 * MS_PER_DAY,
      }),
    ).rejects.toThrow();

    // Admin/server grants the first ₹1 30-day trial
    await writeDocAsOwner(`proBilling/${stud.uid}`, {
      uid: stud.uid,
      proStatus: 'trial',
      trialStartIso: new Date(nowMs).toISOString(),
      trialEndsAt: new Date(nowMs + 30 * MS_PER_DAY).toISOString(),
      trialEndsAtMs: nowMs + 30 * MS_PER_DAY,
      activeUntil: null,
      updatedAt: new Date(nowMs).toISOString(),
    });

    // Cannot extend trialEndsAt or set active on update
    await expect(
      updateDoc(doc(stud.db, 'proBilling', stud.uid), {
        proStatus: 'active',
      }),
    ).rejects.toThrow();
    await expect(
      updateDoc(doc(stud.db, 'proBilling', stud.uid), {
        trialEndsAtMs: nowMs + 90 * MS_PER_DAY,
      }),
    ).rejects.toThrow();

    // Cancel is allowed, then cannot restart a second ₹1 trial or delete doc to reset
    await updateDoc(doc(stud.db, 'proBilling', stud.uid), {
      proStatus: 'cancelled',
      updatedAt: new Date().toISOString(),
    });
    await expect(
      updateDoc(doc(stud.db, 'proBilling', stud.uid), {
        proStatus: 'trial',
        trialEndsAtMs: Date.now() + 30 * MS_PER_DAY,
      }),
    ).rejects.toThrow();
    await expect(deleteDoc(doc(stud.db, 'proBilling', stud.uid))).rejects.toThrow();
  });

  it('P7a: First ₹1 Pro trial via app billing flow is refused for a normal student and allowed only for admin/server', async () => {
    const stud = await createPersonaClient('pro-first-stud', 'profirststud@test.com', 'First Trial Student');
    const admin = await createPersonaClient('pro-first-adm', 'profirstadm@test.com', 'Pro Admin');
    await seedAdminDocAsOwner(admin.uid);
    await syncUserOnSignIn(stud.authSummary, stud.backend);

    const studentBilling = getBillingAdapterForBackend(stud.backend);
    const adminBilling = getBillingAdapterForBackend(admin.backend);

    // Precondition: normal student starts with no proBilling doc
    expect(await studentBilling.getProPlan(stud.uid)).toBeNull();

    // App code path (handleStartProTrial -> getBillingAdapterForBackend(backend).startProTrial) is refused for student
    await expect(studentBilling.startProTrial(stud.uid)).rejects.toThrow();
    expect(await studentBilling.getProPlan(stud.uid)).toBeNull();

    // Only admin/server can create the first 30-day ₹1 Pro trial doc
    const granted = await adminBilling.startProTrial(stud.uid);
    expect(granted.proStatus).toBe('trial');
    expect(granted.trialPriceInr).toBe(1);
    expect(granted.trialStartIso).toBeTruthy();
    expect(granted.trialEndsAtMs).toBe(Date.parse(granted.trialStartIso!) + 30 * MS_PER_DAY);

    // Student can now read their own trial doc, and still cannot start a second trial via app flow
    const readByStudent = await studentBilling.getProPlan(stud.uid);
    expect(readByStudent?.proStatus).toBe('trial');
    expect(readByStudent?.trialPriceInr).toBe(1);
    await expect(studentBilling.startProTrial(stud.uid)).rejects.toThrow();
  });

  it('P3, P4, P6: Coach cannot self-verify or edit planStatus; student cannot read clubBilling; publicClubs rejects extra keys', async () => {
    const coach = await createPersonaClient('c-sec', 'csec@test.com', 'Coach Sec');
    const stud = await createPersonaClient('s-sec', 'ssec@test.com', 'Stud Sec');
    const coachUser = await syncUserOnSignIn(coach.authSummary, coach.backend);
    await syncUserOnSignIn(stud.authSummary, stud.backend);

    const { club } = await createCoachClubForUser(
      coachUser,
      { name: 'Sec Club', area: 'Adyar', openHours: '6-9', monthlyFeeInr: 1500, tagline: 'Safe' },
      coach.backend,
    );

    const nowMs = Date.now();
    await writeDocAsOwner(`clubBilling/${club.id}`, {
      clubId: club.id,
      ownerUid: coach.uid,
      planStatus: 'trial',
      pricePerMonthInr: 500,
      maxStudents: 25,
      trialEndsAtMs: nowMs + 30 * MS_PER_DAY,
    });

    // Student cannot read clubBilling
    await expect(getDoc(doc(stud.db, 'clubBilling', club.id))).rejects.toThrow();
    // Coach owner CAN read clubBilling, but CANNOT update planStatus
    expect((await getDoc(doc(coach.db, 'clubBilling', club.id))).exists()).toBe(true);
    await expect(
      updateDoc(doc(coach.db, 'clubBilling', club.id), { planStatus: 'active' }),
    ).rejects.toThrow();
    await expect(
      updateDoc(doc(coach.db, 'clubs', club.id), { planStatus: 'active' }),
    ).rejects.toThrow();

    // Coach cannot self-verify or self-grant badges on v3 coachProfiles
    await expect(
      setDoc(doc(coach.db, 'coachProfiles', coach.uid), {
        coachUid: coach.uid,
        clubId: club.id,
        displayName: 'Coach Sec',
        photoUrl: 'https://example.com/a.jpg',
        bio: '',
        yearsCoaching: 5,
        badges: ['id_verified'],
        checkedCertificates: [],
        updatedAt: new Date().toISOString(),
      }),
    ).rejects.toThrow();
    await expect(
      setDoc(doc(coach.db, 'coachProfiles', coach.uid), {
        coachUid: coach.uid,
        clubId: club.id,
        displayName: 'Coach Sec',
        photoUrl: 'https://example.com/a.jpg',
        bio: '',
        yearsCoaching: 5,
        badges: [],
        checkedCertificates: [],
        verified: true,
        updatedAt: new Date().toISOString(),
      }),
    ).rejects.toThrow();

    // publicClubs rejects extra private keys (e.g., email, phone, planStatus)
    await expect(
      setDoc(doc(coach.db, 'publicClubs', club.id), {
        clubId: club.id,
        name: club.name,
        area: club.area,
        city: 'Chennai',
        openHours: club.openHours,
        monthlyFeeInr: club.monthlyFeeInr,
        tagline: club.tagline,
        ownerUid: coach.uid,
        coachName: 'Coach Sec',
        coachPhotoUrl: '',
        coachHeadline: 'Head Coach',
        yearsCoaching: 5,
        topQualification: 'NIS',
        verified: false,
        specialities: ['Beginners'],
        firstAchievement: '',
        level: 'All Levels',
        studentCount: 0,
        maxStudents: 25,
        isListed: true,
        isLimitless: false,
        updatedAt: new Date().toISOString(),
        email: 'leak@test.com',
      }),
    ).rejects.toThrow();
  });

  it('P5: Join past the 25-student cap is refused, and join into cancelled or expired club is refused', async () => {
    const coach = await createPersonaClient('c-cap', 'ccap@test.com', 'Coach Cap');
    const stud = await createPersonaClient('s-cap', 'scap@test.com', 'Stud Cap');
    const coachUser = await syncUserOnSignIn(coach.authSummary, coach.backend);
    const studUser = await syncUserOnSignIn(stud.authSummary, stud.backend);

    const { club } = await createCoachClubForUser(
      coachUser,
      { name: 'Full Gym', area: 'Adyar', openHours: '6-9', monthlyFeeInr: 1000, tagline: 'Full' },
      coach.backend,
    );

    // Set studentCount = 25 (at cap)
    await writeDocAsOwner(`clubs/${club.id}`, { ...club, studentCount: 25 });
    await expect(
      setDoc(doc(stud.db, 'clubs', club.id, 'members', stud.uid), {
        uid: stud.uid,
        clubId: club.id,
        email: studUser.email,
        name: studUser.name,
        coachShareConsent: true,
        sessionsCompleted: 0,
        lastSessionDate: null,
        programProgressSummary: '0/6',
        latestJabCrossScore: null,
        skipReasons: [],
        joinedAt: new Date().toISOString(),
      }),
    ).rejects.toThrow();

    // Cancelled club refuses join
    await writeDocAsOwner(`clubs/${club.id}`, { ...club, studentCount: 0, planStatus: 'cancelled' });
    await expect(
      setDoc(doc(stud.db, 'clubs', club.id, 'members', stud.uid), {
        uid: stud.uid,
        clubId: club.id,
        email: studUser.email,
        name: studUser.name,
        coachShareConsent: true,
        sessionsCompleted: 0,
        lastSessionDate: null,
        programProgressSummary: '0/6',
        latestJabCrossScore: null,
        skipReasons: [],
        joinedAt: new Date().toISOString(),
      }),
    ).rejects.toThrow();

    // Expired trial club refuses join
    await writeDocAsOwner(`clubs/${club.id}`, {
      ...club,
      studentCount: 0,
      planStatus: 'trial',
      trialEndsAtMs: Date.now() - 10_000,
    });
    await expect(
      setDoc(doc(stud.db, 'clubs', club.id, 'members', stud.uid), {
        uid: stud.uid,
        clubId: club.id,
        email: studUser.email,
        name: studUser.name,
        coachShareConsent: true,
        sessionsCompleted: 0,
        lastSessionDate: null,
        programProgressSummary: '0/6',
        latestJabCrossScore: null,
        skipReasons: [],
        joinedAt: new Date().toISOString(),
      }),
    ).rejects.toThrow();
  });

  it('G7: Coach A cannot read Coach B payouts or studentPayments; student cannot read payouts; no client can write them', async () => {
    const admin = await createPersonaClient('adm-pay', 'admpay@test.com', 'Admin');
    await seedAdminDocAsOwner(admin.uid);
    const coachA = await createPersonaClient('ca-pay', 'capay@test.com', 'Coach A');
    const coachB = await createPersonaClient('cb-pay', 'cbpay@test.com', 'Coach B');
    const stud = await createPersonaClient('st-pay', 'stpay@test.com', 'Student');

    await writeDocAsOwner(`coachPayouts/${coachB.uid}`, {
      coachUid: coachB.uid,
      linkedAccountId: 'acc_123',
      kycStatus: 'verified',
      updatedAt: new Date().toISOString(),
    });
    await writeDocAsOwner('studentPayments/pay-1', {
      id: 'pay-1',
      clubId: 'club-b',
      coachUid: coachB.uid,
      studentUid: stud.uid,
      studentFirstName: 'Student',
      amountPaise: 100_000,
      coachSharePaise: 70_000,
      platformSharePaise: 30_000,
      status: 'paid',
      billingMode: 'preview',
      createdAt: new Date().toISOString(),
    });

    // Coach A denied on Coach B's payout and payment
    await expect(getDoc(doc(coachA.db, 'coachPayouts', coachB.uid))).rejects.toThrow();
    await expect(getDoc(doc(coachA.db, 'studentPayments', 'pay-1'))).rejects.toThrow();

    // Student denied on any payout, allowed on own studentPayment
    await expect(getDoc(doc(stud.db, 'coachPayouts', coachB.uid))).rejects.toThrow();
    expect((await getDoc(doc(stud.db, 'studentPayments', 'pay-1'))).exists()).toBe(true);

    // Coach B allowed on own payout and own club's payment
    expect((await getDoc(doc(coachB.db, 'coachPayouts', coachB.uid))).exists()).toBe(true);
    expect((await getDoc(doc(coachB.db, 'studentPayments', 'pay-1'))).exists()).toBe(true);

    // No non-admin client can write coachPayouts or studentPayments
    await expect(
      setDoc(doc(coachB.db, 'coachPayouts', coachB.uid), {
        coachUid: coachB.uid,
        linkedAccountId: 'acc_hacked',
        kycStatus: 'verified',
        updatedAt: new Date().toISOString(),
      }),
    ).rejects.toThrow();
    await expect(
      setDoc(doc(stud.db, 'studentPayments', 'pay-fake'), {
        id: 'pay-fake',
        clubId: 'club-b',
        coachUid: coachB.uid,
        studentUid: stud.uid,
        amountPaise: 100,
        coachSharePaise: 70,
        platformSharePaise: 30,
        status: 'paid',
        billingMode: 'preview',
        createdAt: new Date().toISOString(),
      }),
    ).rejects.toThrow();
  });
});
