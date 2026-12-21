import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { deleteDoc, doc, getDoc, increment, setDoc, updateDoc } from 'firebase/firestore';
import { LIMITLESS_BOXING_CLUB_ID } from '../../src/data/clubs';
import {
  addClubVideoAsCoach,
  addLimitlessOwnerEmailAsAdmin,
  createClubClaimCodeAsAdmin,
  createClubInviteAsCoach,
  createCoachClubForUser,
  deleteUserAccountData,
  disableClub,
  enableClub,
  getConsentedStudentMonitorRows,
  inviteStudentByEmailAsCoach,
  joinClubAsUser,
  leaveHomeClubAsUser,
  recordConsentedSessionSummary,
  redeemClubClaimCode,
  redeemClubInviteByCode,
  removeStudentFromClubAsCoach,
  seedLimitlessBoxingClubAsAdmin,
  setCoachShareConsent,
  syncUserOnSignIn,
  updateClubPlanPreviewAsCoach,
  updateOwnedClub,
} from '../../src/lib/firestoreStore';
import {
  approveClubAsOwner,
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

describe('Firebase Emulator: Bugs 1-8 & Acceptance Checklist (real firestore.rules)', () => {
  it('Checklist 1: Admin seeds Limitless, adds coach email; coach signs in as coach and adds a video', async () => {
    const adminClient = await createPersonaClient('admin', 'admin@test.com', 'Admin');
    await seedAdminDocAsOwner(adminClient.uid);
    const adminUser = await syncUserOnSignIn(adminClient.authSummary, adminClient.backend);
    expect(await adminClient.backend.isAdmin(adminUser.uid)).toBe(true);

    await seedLimitlessBoxingClubAsAdmin(adminUser, adminClient.backend);
    await addLimitlessOwnerEmailAsAdmin(adminUser, 'limcoach@test.com', adminClient.backend);

    const coachClient = await createPersonaClient('limcoach', 'limcoach@test.com', 'Coach Sanmitra');
    const coachUser = await syncUserOnSignIn(coachClient.authSummary, coachClient.backend);
    expect(coachUser.role).toBe('coach');
    expect(coachUser.clubIds).toContain(LIMITLESS_BOXING_CLUB_ID);

    const video = await addClubVideoAsCoach(
      coachUser,
      LIMITLESS_BOXING_CLUB_ID,
      {
        title: 'Jab Mechanics',
        url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        level: 'Beginner',
        category: 'Technique',
        durationMin: 6,
      },
      coachClient.backend,
    );
    expect(video.title).toBe('Jab Mechanics');

    const videos = await coachClient.backend.listClubVideos(LIMITLESS_BOXING_CLUB_ID);
    expect(videos.some((v) => v.id === video.id)).toBe(true);
  });

  it('BUG 4 & Checklist 2: New user creates a club, reopens app as coach, edits club details without undefined error, adds video', async () => {
    const coachClient = await createPersonaClient('newcoach', 'newcoach@test.com', 'Coach Arjun');
    const signedIn = await syncUserOnSignIn(coachClient.authSummary, coachClient.backend);
    expect(signedIn.role).toBe('boxer');

    const { user: coachUser, club } = await createCoachClubForUser(
      signedIn,
      {
        name: 'Iron Fist Gym',
        area: 'Adyar',
        openHours: '6:00 AM - 8:00 PM',
        monthlyFeeInr: 1500,
        tagline: 'Old tagline',
      },
      coachClient.backend,
    );
    expect(coachUser.role).toBe('coach');
    expect(club.planStatus).toBe('trial');

    // Reopen app (re-sync) -> still a coach
    const reopened = await syncUserOnSignIn(coachClient.authSummary, coachClient.backend);
    expect(reopened.role).toBe('coach');
    expect(reopened.ownedClubIds).toContain(club.id);

    // Edit club details (club has no schedule field -> must not fail with undefined)
    const edited = await updateOwnedClub(
      reopened,
      club.id,
      { tagline: 'Updated elite boxing tagline' },
      coachClient.backend,
    );
    expect(edited.tagline).toBe('Updated elite boxing tagline');

    // Add video
    const vid = await addClubVideoAsCoach(
      reopened,
      club.id,
      {
        title: 'Footwork Basics',
        url: 'https://youtu.be/dQw4w9WgXcQ',
        level: 'All Levels',
        category: 'Footwork',
        durationMin: 8,
      },
      coachClient.backend,
    );
    expect(vid.clubId).toBe(club.id);
  });

  it('BUG 1 & Checklist 3: New coach invites by email -> brand-new student AND existing student both join on sign-in', async () => {
    const coachClient = await createPersonaClient('coach1', 'coach1@test.com', 'Coach One');
    const coachUser0 = await syncUserOnSignIn(coachClient.authSummary, coachClient.backend);
    const { user: coachUser, club } = await createCoachClubForUser(
      coachUser0,
      {
        name: 'Metro Boxing',
        area: 'Velachery',
        openHours: '6 AM - 9 PM',
        monthlyFeeInr: 1000,
        tagline: 'Train sharp',
      },
      coachClient.backend,
    );
    await approveClubAsOwner(club as unknown as Record<string, unknown> & { id: string });

    // Existing student signs in BEFORE being invited
    const existingStudentClient = await createPersonaClient('stud-existing', 'existing@test.com', 'Existing Boxer');
    const beforeInvite = await syncUserOnSignIn(existingStudentClient.authSummary, existingStudentClient.backend);
    expect(beforeInvite.primaryClubId).toBeNull();

    // Coach invites both a brand-new student and the existing student by email
    await inviteStudentByEmailAsCoach(coachUser, club.id, 'brandnew@test.com', coachClient.backend);
    await inviteStudentByEmailAsCoach(coachUser, club.id, 'existing@test.com', coachClient.backend);

    // Brand-new student signs in -> lands in the club automatically
    const newStudentClient = await createPersonaClient('stud-new', 'brandnew@test.com', 'Brand New');
    const newSynced = await syncUserOnSignIn(newStudentClient.authSummary, newStudentClient.backend);
    expect(newSynced.primaryClubId).toBe(club.id);
    expect(newSynced.clubIds).toEqual([club.id]);
    const newMember = await newStudentClient.backend.getClubMember(club.id, newStudentClient.uid);
    expect(newMember).not.toBeNull();

    // Existing student signs in again -> lands in the club automatically
    const existingSynced = await syncUserOnSignIn(
      existingStudentClient.authSummary,
      existingStudentClient.backend,
    );
    expect(existingSynced.primaryClubId).toBe(club.id);
    expect(existingSynced.clubIds).toEqual([club.id]);
    const existingMember = await existingStudentClient.backend.getClubMember(
      club.id,
      existingStudentClient.uid,
    );
    expect(existingMember).not.toBeNull();

    const updatedClub = await coachClient.backend.getClub(club.id);
    expect(updatedClub?.studentCount).toBe(2);
  });

  it('BUG 1 & BUG 2 & Checklist 4: New coach invites by WhatsApp -> student opens link and joins atomically', async () => {
    const coachClient = await createPersonaClient('coach-wa', 'coachwa@test.com', 'Coach WA');
    const coach0 = await syncUserOnSignIn(coachClient.authSummary, coachClient.backend);
    const { user: coachUser, club } = await createCoachClubForUser(
      coach0,
      {
        name: 'Southpaw Studio',
        area: 'T Nagar',
        openHours: '7 AM - 9 PM',
        monthlyFeeInr: 1200,
        tagline: 'Precision boxing',
      },
      coachClient.backend,
    );
    await approveClubAsOwner(club as unknown as Record<string, unknown> & { id: string });

    const waInvite = await createClubInviteAsCoach(
      coachUser,
      club.id,
      { method: 'phone', phone: '+919876543210' },
      coachClient.backend,
    );

    const studentClient = await createPersonaClient('stud-wa', 'studwa@test.com', 'WA Student');
    const student0 = await syncUserOnSignIn(studentClient.authSummary, studentClient.backend);

    const { user: joined, invite: accepted } = await redeemClubInviteByCode(
      student0,
      club.id,
      waInvite.code!,
      studentClient.backend,
    );
    expect(joined.primaryClubId).toBe(club.id);
    expect(joined.clubIds).toEqual([club.id]);
    expect(accepted.status).toBe('accepted');

    const memberDoc = await studentClient.backend.getClubMember(club.id, studentClient.uid);
    expect(memberDoc).not.toBeNull();
    const clubAfter = await coachClient.backend.getClub(club.id);
    expect(clubAfter?.studentCount).toBe(1);
  });

  it('BUG 2 & Checklist 5: Email invite, WhatsApp invite, and subscribed direct join all succeed atomically for Limitless Boxing', async () => {
    const adminClient = await createPersonaClient('admin5', 'admin5@test.com', 'Admin');
    await seedAdminDocAsOwner(adminClient.uid);
    const adminUser = await syncUserOnSignIn(adminClient.authSummary, adminClient.backend);
    await seedLimitlessBoxingClubAsAdmin(adminUser, adminClient.backend);
    await addLimitlessOwnerEmailAsAdmin(adminUser, 'lim5@test.com', adminClient.backend);

    const limCoach = await createPersonaClient('lim5', 'lim5@test.com', 'Sanmitra');
    const limCoachUser = await syncUserOnSignIn(limCoach.authSummary, limCoach.backend);

    // 1) Email invite to Limitless
    await inviteStudentByEmailAsCoach(
      limCoachUser,
      LIMITLESS_BOXING_CLUB_ID,
      'lim-email-stud@test.com',
      limCoach.backend,
    );
    const emailStud = await createPersonaClient('lim-email', 'lim-email-stud@test.com', 'Email Stud');
    const emailJoined = await syncUserOnSignIn(emailStud.authSummary, emailStud.backend);
    expect(emailJoined.primaryClubId).toBe(LIMITLESS_BOXING_CLUB_ID);
    expect(await emailStud.backend.getClubMember(LIMITLESS_BOXING_CLUB_ID, emailStud.uid)).not.toBeNull();

    // 2) WhatsApp invite to Limitless
    const waInv = await createClubInviteAsCoach(
      limCoachUser,
      LIMITLESS_BOXING_CLUB_ID,
      { method: 'phone', phone: '9876543211' },
      limCoach.backend,
    );
    const waStud = await createPersonaClient('lim-wa', 'lim-wa-stud@test.com', 'WA Stud');
    const waStud0 = await syncUserOnSignIn(waStud.authSummary, waStud.backend);
    const { user: waJoined } = await redeemClubInviteByCode(
      waStud0,
      LIMITLESS_BOXING_CLUB_ID,
      waInv.code!,
      waStud.backend,
    );
    expect(waJoined.primaryClubId).toBe(LIMITLESS_BOXING_CLUB_ID);
    expect(await waStud.backend.getClubMember(LIMITLESS_BOXING_CLUB_ID, waStud.uid)).not.toBeNull();

    // 3) Subscribed boxer taps "Join club" on Limitless (subscription granted by server/owner)
    const subStud = await createPersonaClient('lim-sub', 'lim-sub-stud@test.com', 'Sub Stud');
    const subStud0 = await syncUserOnSignIn(subStud.authSummary, subStud.backend);
    await writeDocAsOwner(`users/${subStud.uid}`, { ...subStud0, isSubscribed: true });
    const subStudSynced = await syncUserOnSignIn(subStud.authSummary, subStud.backend);
    expect(subStudSynced.isSubscribed).toBe(true);

    const subJoined = await joinClubAsUser(subStudSynced, LIMITLESS_BOXING_CLUB_ID, subStud.backend);
    expect(subJoined.primaryClubId).toBe(LIMITLESS_BOXING_CLUB_ID);
    expect(await subStud.backend.getClubMember(LIMITLESS_BOXING_CLUB_ID, subStud.uid)).not.toBeNull();

    const limClub = await limCoach.backend.getClub(LIMITLESS_BOXING_CLUB_ID);
    expect(limClub?.studentCount).toBe(3);
  });

  it('BUG 2 healing: user left with primaryClubId and accepted invite but missing member doc heals on sign-in', async () => {
    const adminClient = await createPersonaClient('admin-heal', 'adminheal@test.com', 'Admin');
    await seedAdminDocAsOwner(adminClient.uid);
    const adminUser = await syncUserOnSignIn(adminClient.authSummary, adminClient.backend);
    await seedLimitlessBoxingClubAsAdmin(adminUser, adminClient.backend);
    await addLimitlessOwnerEmailAsAdmin(adminUser, 'limheal@test.com', adminClient.backend);

    const limCoach = await createPersonaClient('limheal', 'limheal@test.com', 'Coach');
    const limCoachUser = await syncUserOnSignIn(limCoach.authSummary, limCoach.backend);
    const invite = await createClubInviteAsCoach(
      limCoachUser,
      LIMITLESS_BOXING_CLUB_ID,
      { method: 'phone', phone: '9876500000' },
      limCoach.backend,
    );

    const brokenStud = await createPersonaClient('broken', 'broken@test.com', 'Broken Stud');
    const broken0 = await syncUserOnSignIn(brokenStud.authSummary, brokenStud.backend);
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    // Simulate exact broken state left by Bug 2:
    // invite is accepted by student, user doc has primaryClubId = limitless-boxing and recent homeClubChangedAtMs,
    // but NO member doc exists.
    await writeDocAsOwner(`clubs/${LIMITLESS_BOXING_CLUB_ID}/invites/${invite.id}`, {
      ...invite,
      status: 'accepted',
      acceptedByUid: brokenStud.uid,
      acceptedAt: nowIso,
    });
    await writeDocAsOwner(`users/${brokenStud.uid}`, {
      ...broken0,
      primaryClubId: LIMITLESS_BOXING_CLUB_ID,
      clubIds: [LIMITLESS_BOXING_CLUB_ID],
      homeClubChangedAt: nowIso,
      homeClubChangedAtMs: nowMs,
      lastClubJoinedAt: nowIso,
      joinedInviteCode: invite.code,
    });

    const healed = await syncUserOnSignIn(brokenStud.authSummary, brokenStud.backend);
    expect(healed.primaryClubId).toBe(LIMITLESS_BOXING_CLUB_ID);
    expect(healed.clubIds).toEqual([LIMITLESS_BOXING_CLUB_ID]);
    expect(healed.pendingClubNotice).toBeNull();

    const memberDoc = await brokenStud.backend.getClubMember(LIMITLESS_BOXING_CLUB_ID, brokenStud.uid);
    expect(memberDoc).not.toBeNull();
  });

  it('BUG 3 & Checklist 6: Admin creates claim code; second coach claims a private club without prior club read', async () => {
    const adminClient = await createPersonaClient('admin6', 'admin6@test.com', 'Admin');
    await seedAdminDocAsOwner(adminClient.uid);
    const adminUser = await syncUserOnSignIn(adminClient.authSummary, adminClient.backend);

    const coach1 = await createPersonaClient('c1-claim', 'c1claim@test.com', 'Coach One');
    const c1User = await syncUserOnSignIn(coach1.authSummary, coach1.backend);
    const { club } = await createCoachClubForUser(
      c1User,
      {
        name: 'Claimable Gym',
        area: 'Anna Nagar',
        openHours: '6 AM - 9 PM',
        monthlyFeeInr: 900,
        tagline: 'Box smart',
      },
      coach1.backend,
    );

    const claimCode = await createClubClaimCodeAsAdmin(adminUser, club.id, adminClient.backend);

    const coach2 = await createPersonaClient('c2-claim', 'c2claim@test.com', 'Coach Two');
    const c2User = await syncUserOnSignIn(coach2.authSummary, coach2.backend);

    const redeemed = await redeemClubClaimCode(c2User, claimCode.code, coach2.backend);
    expect(redeemed.user.role).toBe('coach');
    expect(redeemed.user.ownedClubIds).toContain(club.id);
    expect(redeemed.club.ownerEmails).toContain('c2claim@test.com');
    expect(redeemed.claim.status).toBe('used');

    // Second coach can now edit / add videos to the claimed club
    const vid = await addClubVideoAsCoach(
      redeemed.user,
      club.id,
      {
        title: 'Coach 2 Combo',
        url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        level: 'Intermediate',
        category: 'Technique',
        durationMin: 5,
      },
      coach2.backend,
    );
    expect(vid.clubId).toBe(club.id);
  });

  it('Checklist 7: Student turns on sharing, finishes a session, coach sees it in Monitor', async () => {
    const coachClient = await createPersonaClient('coach7', 'coach7@test.com', 'Coach Seven');
    const coach0 = await syncUserOnSignIn(coachClient.authSummary, coachClient.backend);
    const { user: coachUser, club } = await createCoachClubForUser(
      coach0,
      {
        name: 'Monitor Gym',
        area: 'Mylapore',
        openHours: '6 AM - 8 PM',
        monthlyFeeInr: 1000,
        tagline: 'Track progress',
      },
      coachClient.backend,
    );
    await approveClubAsOwner(club as unknown as Record<string, unknown> & { id: string });
    await inviteStudentByEmailAsCoach(coachUser, club.id, 'monstud@test.com', coachClient.backend);

    const studClient = await createPersonaClient('stud7', 'monstud@test.com', 'Monitor Student');
    const studUser = await syncUserOnSignIn(studClient.authSummary, studClient.backend);
    expect(studUser.primaryClubId).toBe(club.id);

    const consentedUser = await setCoachShareConsent(studUser, true, studClient.backend);
    await recordConsentedSessionSummary(
      consentedUser,
      {
        date: '2026-12-16',
        finishedAt: new Date().toISOString(),
        programId: 'boxing-foundations',
        programName: 'Boxing Foundations',
        sessionNumber: 1,
        minutes: 15,
        cameraScoreSummary: { avgScore: 84, punches: 42 },
        skipReasons: [],
      },
      studClient.backend,
    );

    const rows = await getConsentedStudentMonitorRows(coachUser, club.id, coachClient.backend);
    expect(rows.length).toBe(1);
    expect(rows[0].uid).toBe(studClient.uid);
    expect(rows[0].sessionsCompleted).toBe(1);
    expect(rows[0].latestJabCrossScore).toBe(84);
  });

  it('Checklist 8: Coach removes a student; student sees notice once and can join another club immediately', async () => {
    const coachA = await createPersonaClient('coacha', 'coacha@test.com', 'Coach A');
    const coachA0 = await syncUserOnSignIn(coachA.authSummary, coachA.backend);
    const { user: coachAUser, club: clubA } = await createCoachClubForUser(
      coachA0,
      { name: 'Club A', area: 'Area A', openHours: '6-9', monthlyFeeInr: 500, tagline: 'A' },
      coachA.backend,
    );
    await approveClubAsOwner(clubA as unknown as Record<string, unknown> & { id: string });

    const coachB = await createPersonaClient('coachb', 'coachb@test.com', 'Coach B');
    const coachB0 = await syncUserOnSignIn(coachB.authSummary, coachB.backend);
    const { user: coachBUser, club: clubB } = await createCoachClubForUser(
      coachB0,
      { name: 'Club B', area: 'Area B', openHours: '6-9', monthlyFeeInr: 500, tagline: 'B' },
      coachB.backend,
    );
    await approveClubAsOwner(clubB as unknown as Record<string, unknown> & { id: string });

    await inviteStudentByEmailAsCoach(coachAUser, clubA.id, 'mover@test.com', coachA.backend);
    const stud = await createPersonaClient('mover', 'mover@test.com', 'Mover');
    const joinedA = await syncUserOnSignIn(stud.authSummary, stud.backend);
    expect(joinedA.primaryClubId).toBe(clubA.id);

    // Coach A removes student
    await removeStudentFromClubAsCoach(
      coachAUser,
      clubA.id,
      { uid: stud.uid, email: stud.email },
      coachA.backend,
    );
    const clubAAfterRemove = await coachA.backend.getClub(clubA.id);
    expect(clubAAfterRemove?.studentCount).toBe(0);

    // Student opens app -> sees removed notice ONCE, primaryClubId cleared, exempt from cooldown
    const afterRemove1 = await syncUserOnSignIn(stud.authSummary, stud.backend);
    expect(afterRemove1.primaryClubId).toBeNull();
    expect(afterRemove1.clubSwitchExempt).toBe(true);
    expect(afterRemove1.pendingClubNotice?.type).toBe('removed');

    // Second open -> notice does NOT repeat
    const afterRemove2 = await syncUserOnSignIn(stud.authSummary, stud.backend);
    expect(afterRemove2.pendingClubNotice).toBeNull();

    // Student can join Club B immediately despite recent Club A join
    const invB = await createClubInviteAsCoach(
      coachBUser,
      clubB.id,
      { method: 'phone', phone: '9876543299' },
      coachB.backend,
    );
    const { user: joinedB } = await redeemClubInviteByCode(
      afterRemove2,
      clubB.id,
      invB.code!,
      stud.backend,
    );
    expect(joinedB.primaryClubId).toBe(clubB.id);
    expect(await stud.backend.getClubMember(clubB.id, stud.uid)).not.toBeNull();
  });

  it('Checklist 9: Coach disables and re-enables their club', async () => {
    const coach = await createPersonaClient('coach9', 'coach9@test.com', 'Coach Nine');
    const coach0 = await syncUserOnSignIn(coach.authSummary, coach.backend);
    const { user: coachUser, club } = await createCoachClubForUser(
      coach0,
      { name: 'Toggle Gym', area: 'OMR', openHours: '6-9', monthlyFeeInr: 700, tagline: 'Toggle' },
      coach.backend,
    );
    await approveClubAsOwner(club as unknown as Record<string, unknown> & { id: string });

    const disabled = await disableClub(
      coachUser,
      club.id,
      { reason: 'Renovation', asRole: 'owner' },
      coach.backend,
    );
    expect(disabled.status).toBe('disabled');
    expect(disabled.disabledBy).toBe('owner');

    const enabled = await enableClub(coachUser, club.id, coach.backend);
    expect(enabled.status).toBe('active');
  });

  it('BUG 5 & Checklist 10a: Self-subscribe on update and create is DENIED by firestore.rules', async () => {
    const attacker = await createPersonaClient('attacker', 'attacker@test.com', 'Attacker');
    const attackerUser = await syncUserOnSignIn(attacker.authSummary, attacker.backend);
    await expect(
      updateDoc(doc(attacker.db, 'users', attacker.uid), { isSubscribed: true }),
    ).rejects.toThrow();

    const attacker2 = await createPersonaClient('attacker2', 'attacker2@test.com', 'Attacker Two');
    await expect(
      setDoc(doc(attacker2.db, 'users', attacker2.uid), {
        ...attackerUser,
        uid: attacker2.uid,
        email: attacker2.email,
        isSubscribed: true,
      }),
    ).rejects.toThrow();
  });

  it('BUG 6 & Checklist 10b: Student count inflation by member and decrement by non-member are DENIED', async () => {
    const adminClient = await createPersonaClient('sec6-admin', 'sec6admin@test.com', 'Admin');
    await seedAdminDocAsOwner(adminClient.uid);
    const adminUser = await syncUserOnSignIn(adminClient.authSummary, adminClient.backend);
    await seedLimitlessBoxingClubAsAdmin(adminUser, adminClient.backend);
    await addLimitlessOwnerEmailAsAdmin(adminUser, 'sec6coach@test.com', adminClient.backend);

    const limCoach = await createPersonaClient('sec6-lim', 'sec6coach@test.com', 'Lim Coach');
    const limCoachUser = await syncUserOnSignIn(limCoach.authSummary, limCoach.backend);
    const inv = await createClubInviteAsCoach(
      limCoachUser,
      LIMITLESS_BOXING_CLUB_ID,
      { method: 'phone', phone: '9876511111' },
      limCoach.backend,
    );

    const memberClient = await createPersonaClient('sec6-mem', 'sec6mem@test.com', 'Member');
    const memberUser = await syncUserOnSignIn(memberClient.authSummary, memberClient.backend);
    await redeemClubInviteByCode(memberUser, LIMITLESS_BOXING_CLUB_ID, inv.code!, memberClient.backend);

    // Existing member trying to inflate studentCount without creating a new member doc -> DENIED
    await expect(
      updateDoc(doc(memberClient.db, 'clubs', LIMITLESS_BOXING_CLUB_ID), {
        studentCount: increment(1),
        updatedAt: new Date().toISOString(),
      }),
    ).rejects.toThrow();

    // Non-member trying to decrement studentCount -> DENIED
    const outsider = await createPersonaClient('sec6-out', 'sec6out@test.com', 'Outsider');
    await syncUserOnSignIn(outsider.authSummary, outsider.backend);
    await expect(
      updateDoc(doc(outsider.db, 'clubs', LIMITLESS_BOXING_CLUB_ID), {
        studentCount: increment(-1),
        updatedAt: new Date().toISOString(),
      }),
    ).rejects.toThrow();
  });

  it('BUG 7 & Checklist 10c: Coach setting own club planStatus/price/trialEnd is DENIED', async () => {
    const rogueCoach = await createPersonaClient('rogue-coach', 'rogue@test.com', 'Rogue Coach');
    const rogueUser = await syncUserOnSignIn(rogueCoach.authSummary, rogueCoach.backend);
    const { user: rogueCoachUser, club: rogueClub } = await createCoachClubForUser(
      rogueUser,
      { name: 'Rogue Club', area: 'Guindy', openHours: '6-9', monthlyFeeInr: 1000, tagline: 'Rogue' },
      rogueCoach.backend,
    );
    await expect(
      updateClubPlanPreviewAsCoach(rogueCoachUser, rogueClub.id, 'active', rogueCoach.backend),
    ).rejects.toThrow();
    await expect(
      updateDoc(doc(rogueCoach.db, 'clubs', rogueClub.id), {
        planStatus: 'active',
        updatedAt: new Date().toISOString(),
      }),
    ).rejects.toThrow();
    await expect(
      updateDoc(doc(rogueCoach.db, 'clubs', rogueClub.id), {
        trialEndsAtMs: Date.now() + 365 * 86400 * 1000,
        updatedAt: new Date().toISOString(),
      }),
    ).rejects.toThrow();
    // Creating a club directly with planStatus: 'active' -> DENIED
    await expect(
      setDoc(doc(rogueCoach.db, 'clubs', 'club-fake-active'), {
        ...rogueClub,
        id: 'club-fake-active',
        planStatus: 'active',
      }),
    ).rejects.toThrow();
  });

  it('BUG 8 & Checklist 10d: Trial reset via deleting user doc is DENIED and original trialStartIso persists while account deletion works', async () => {
    const trialUserClient = await createPersonaClient('trial-abuser', 'trial@test.com', 'Trial User');
    const firstSignIn = await syncUserOnSignIn(trialUserClient.authSummary, trialUserClient.backend);
    const originalTrialStart = firstSignIn.trialStartIso!;
    expect(originalTrialStart).toBeTruthy();

    // Attempting to delete or modify trials/{uid} must be DENIED
    await expect(deleteDoc(doc(trialUserClient.db, 'trials', trialUserClient.uid))).rejects.toThrow();
    await expect(
      updateDoc(doc(trialUserClient.db, 'trials', trialUserClient.uid), {
        trialStartIso: new Date(Date.now() + 86400 * 1000).toISOString(),
      }),
    ).rejects.toThrow();

    // Account deletion of user data MUST still work
    await deleteUserAccountData(firstSignIn, trialUserClient.backend);
    const afterDeleteSnap = await getDoc(doc(trialUserClient.db, 'users', trialUserClient.uid));
    expect(afterDeleteSnap.exists()).toBe(false);

    // Direct attempt to recreate users/{uid} with a newer trialStartIso -> DENIED by rules
    await expect(
      setDoc(doc(trialUserClient.db, 'users', trialUserClient.uid), {
        ...firstSignIn,
        trialStartIso: new Date(Date.now() + 60_000).toISOString(),
      }),
    ).rejects.toThrow();

    // Signing in again via syncUserOnSignIn restores the ORIGINAL trialStartIso (not reset to today)
    await new Promise((r) => setTimeout(r, 25));
    const secondSignIn = await syncUserOnSignIn(trialUserClient.authSummary, trialUserClient.backend);
    expect(secondSignIn.trialStartIso).toBe(originalTrialStart);
  });

  it('BUG 2 leave flow: leaving home club atomically deletes membership, decrements studentCount, and updates user doc', async () => {
    const coach = await createPersonaClient('coach-leave', 'coachleave@test.com', 'Coach Leave');
    const coach0 = await syncUserOnSignIn(coach.authSummary, coach.backend);
    const { user: coachUser, club } = await createCoachClubForUser(
      coach0,
      { name: 'Leave Gym', area: 'Porur', openHours: '6-9', monthlyFeeInr: 800, tagline: 'Leave' },
      coach.backend,
    );
    await approveClubAsOwner(club as unknown as Record<string, unknown> & { id: string });
    await inviteStudentByEmailAsCoach(coachUser, club.id, 'leaver@test.com', coach.backend);

    const stud = await createPersonaClient('leaver', 'leaver@test.com', 'Leaver');
    const joined = await syncUserOnSignIn(stud.authSummary, stud.backend);
    expect(joined.primaryClubId).toBe(club.id);

    // Fast-forward past 30-day cooldown via owner doc patch so student is allowed to leave
    const pastMs = Date.now() - 35 * 86400 * 1000;
    await writeDocAsOwner(`users/${stud.uid}`, {
      ...joined,
      homeClubChangedAt: new Date(pastMs).toISOString(),
      homeClubChangedAtMs: pastMs,
      lastClubJoinedAt: new Date(pastMs).toISOString(),
    });
    const eligible = await syncUserOnSignIn(stud.authSummary, stud.backend);

    const left = await leaveHomeClubAsUser(eligible, club.id, stud.backend);
    expect(left.primaryClubId).toBeNull();
    expect(left.clubIds).toEqual([]);
    expect(await stud.backend.getClubMember(club.id, stud.uid)).toBeNull();
    const clubAfter = await coach.backend.getClub(club.id);
    expect(clubAfter?.studentCount).toBe(0);
  });
});
