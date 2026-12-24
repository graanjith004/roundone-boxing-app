import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  CLUB_PLAN_MAX_STUDENTS,
  CLUB_PLAN_PRICE_MONTHLY_INR,
  CLUB_PLAN_TRIAL_DAYS,
  getClubPlanPricing,
} from '../../config/pricing';
import { LIMITLESS_BOXING_CLUB, LIMITLESS_BOXING_CLUB_ID } from '../../data/clubs';
import {
  BILLING_PREVIEW_MESSAGE,
  MS_PER_DAY,
  StorageLike,
  applyClubPlanAccess,
  setSubscriptionStatus,
} from '../plan';
import { getFeatureFlags, isProgramSessionUnlocked } from '../featureAccess';
import {
  CLAIM_CODE_EXPIRY_DAYS,
  CLUB_CREATION_COOLDOWN_MS,
  CLUB_FULL_MESSAGE,
  FirestoreAdminDoc,
  FirestoreClaimCodeDoc,
  FirestoreClubDoc,
  FirestoreClubMemberDoc,
  FirestoreInviteDoc,
  FirestoreUserDoc,
  INVALID_CLAIM_CODE_MESSAGE,
  StoreAuthorizationError,
  StoreBackend,
  addLimitlessOwnerEmailAsAdmin,
  createClubClaimCodeAsAdmin,
  createClubInviteAsCoach,
  createCoachClubForUser,
  createMemoryStoreBackend,
  getClubTrialDaysLeft,
  isClubPlanEntitled,
  joinClubAsUser,
  redeemClubClaimCode,
  redeemClubInviteByCode,
  removeLimitlessOwnerEmailAsAdmin,
  removeStudentFromClubAsCoach,
  seedLimitlessBoxingClubAsAdmin,
  setCoachShareConsent,
  syncUserOnSignIn,
  updateClubPlanPreviewAsCoach,
} from '../firestoreStore';
import {
  canCreateClaimCode,
  canCreateClub,
  canCreateClubMember,
  canDeleteClubMember,
  canOwnerOrAdminClearPrimaryClub,
  canReadClub,
  canReadInviteCollectionGroup,
  canRedeemClaimCode,
  canUpdateClubInvite,
  canUpdateUserDoc,
  canWriteAdminDoc,
  canWriteClub,
  clubHasStudentCapacity,
} from '../rulesLogic';
import { AdminScreen } from '../../screens/AdminScreen';
import { CoachPortalScreen } from '../../screens/CoachPortalScreen';
import { ClubsScreen } from '../../screens/ClubsScreen';
import { ProfileScreen } from '../../screens/ProfileScreen';

const T0 = Date.parse('2026-12-15T00:00:00.000Z');
const noop = () => undefined;

function mem(): StorageLike {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
}

describe('Part C: Limitless owner claim fix, zero sign-in writes, and Admin Limitless owners control', () => {
  it('never writes to clubs/limitless-boxing on sign-in and reads owner status from the club document', async () => {
    const base = createMemoryStoreBackend(false, [{ uid: 'admin-1', active: true }]);
    let clubWrites = 0;
    const tracked: StoreBackend = {
      ...base,
      async setClub(club) {
        clubWrites += 1;
        return base.setClub(club);
      },
    };

    // Normal user signing in when Limitless is not seeded does NOT write to clubs/
    const normal = await syncUserOnSignIn(
      { uid: 'u-1', email: 'sanmitra@example.com', displayName: 'Sanmitra' },
      tracked,
    );
    expect(clubWrites).toBe(0);
    expect(normal.role).toBe('boxer');

    // Non-admin cannot seed or modify Limitless owners
    await expect(seedLimitlessBoxingClubAsAdmin(normal, tracked)).rejects.toThrow(StoreAuthorizationError);
    await expect(
      addLimitlessOwnerEmailAsAdmin(normal, 'sanmitra@example.com', tracked),
    ).rejects.toThrow(StoreAuthorizationError);

    // Admin seeds Limitless Boxing and adds/removes owner emails
    const adminUser = await syncUserOnSignIn(
      { uid: 'admin-1', email: 'admin@example.com', displayName: 'Admin' },
      tracked,
    );
    const seeded = await seedLimitlessBoxingClubAsAdmin(adminUser, tracked, T0);
    expect(seeded.id).toBe(LIMITLESS_BOXING_CLUB_ID);
    expect(seeded.planStatus).toBe('trial');
    expect(seeded.pricePerMonthInr).toBe(CLUB_PLAN_PRICE_MONTHLY_INR);

    const withCoach = await addLimitlessOwnerEmailAsAdmin(adminUser, 'Sanmitra@Example.com', tracked);
    expect(withCoach.ownerEmails).toEqual(['sanmitra@example.com']);

    // Now signing in reads the club doc (still zero club writes during sign-in!) and promotes to coach
    const writesBeforeSignIn = clubWrites;
    const coachAfter = await syncUserOnSignIn(
      { uid: 'u-1', email: 'sanmitra@example.com', displayName: 'Sanmitra' },
      tracked,
    );
    expect(clubWrites).toBe(writesBeforeSignIn);
    expect(coachAfter.role).toBe('coach');
    expect(coachAfter.clubIds).toContain(LIMITLESS_BOXING_CLUB_ID);

    // Removing owner email works
    const removed = await removeLimitlessOwnerEmailAsAdmin(adminUser, 'sanmitra@example.com', tracked);
    expect(removed.ownerEmails).toEqual([]);

    // AdminScreen renders Limitless owners section with Seed button
    const adminHtml = renderToStaticMarkup(
      <AdminScreen user={adminUser} isAdmin backend={tracked} initialClubs={[withCoach]} />,
    );
    expect(adminHtml).toContain('Limitless owners');
    expect(adminHtml).toContain('Seed Limitless Boxing');
    expect(adminHtml).toContain('sanmitra@example.com');
  });
});

describe('Part D: Atomic coach club creation, cooldown/limits, and one-time claim codes', () => {
  it('creates club, owner member, and coach user atomically; failure leaves user as boxer with no orphaned club', async () => {
    const base = createMemoryStoreBackend();
    const boxer = await syncUserOnSignIn(
      { uid: 'u-box', email: 'coachnew@example.com', displayName: 'Surya' },
      base,
    );

    const failingBackend: StoreBackend = {
      ...base,
      async createClubAtomic() {
        throw new Error('Batch write failed');
      },
    };

    await expect(
      createCoachClubForUser(
        boxer,
        { name: 'Iron Ring', area: 'Velachery', openHours: '6 AM - 9 PM', monthlyFeeInr: 0, tagline: 'Box' },
        failingBackend,
        T0,
      ),
    ).rejects.toThrow('Batch write failed');

    // No club created and user remains a boxer
    expect((await base.listAllClubs()).filter((c) => c.name === 'Iron Ring')).toHaveLength(0);
    expect((await base.getUser('u-box'))?.role).toBe('boxer');

    // When batch succeeds: club, owner member, and user all exist together
    const { user: coach, club } = await createCoachClubForUser(
      boxer,
      { name: 'Iron Ring', area: 'Velachery', openHours: '6 AM - 9 PM', monthlyFeeInr: 0, tagline: 'Box' },
      base,
      T0,
    );
    expect(coach.role).toBe('coach');
    expect(coach.clubIds).toContain(club.id);
    expect(coach.primaryClubId).toBe(club.id);
    expect(club.status).toBe('pending');
    expect(club.planStatus).toBe('trial');
    expect(club.pricePerMonthInr).toBe(500);
    expect(await base.getClubMember(club.id, boxer.uid)).not.toBeNull();
  });

  it('allows becoming a coach during 30-day home-club cooldown, preserves student membership, and enforces 1/hour & max 3 clubs', async () => {
    const backend = createMemoryStoreBackend();
    // Boxer already a student in Limitless Boxing and inside 30-day cooldown
    const studentInCooldown: FirestoreUserDoc = {
      uid: 'u-stud',
      name: 'Deepak',
      email: 'deepak@example.com',
      role: 'boxer',
      clubIds: [LIMITLESS_BOXING_CLUB_ID],
      primaryClubId: LIMITLESS_BOXING_CLUB_ID,
      coachShareConsent: true,
      homeClubChangedAt: new Date(T0).toISOString(),
      homeClubChangedAtMs: T0,
      createdAt: new Date(T0).toISOString(),
    };
    await backend.setUser(studentInCooldown);

    // 2 days into 30-day cooldown -> becoming a coach still succeeds & preserves Limitless membership
    const { user: c1, club: club1 } = await createCoachClubForUser(
      studentInCooldown,
      { name: 'Club 1', area: 'Adyar', openHours: '6-9', monthlyFeeInr: 0, tagline: '1' },
      backend,
      T0 + 2 * MS_PER_DAY,
    );
    expect(c1.role).toBe('coach');
    expect(c1.clubIds).toContain(LIMITLESS_BOXING_CLUB_ID);
    expect(c1.clubIds).toContain(club1.id);

    // Second club within 1 hour -> blocked
    await expect(
      createCoachClubForUser(
        c1,
        { name: 'Club 2', area: 'Adyar', openHours: '6-9', monthlyFeeInr: 0, tagline: '2' },
        backend,
        T0 + 2 * MS_PER_DAY + 15 * 60 * 1000,
      ),
    ).rejects.toThrow(/1 club per hour/i);

    // After 1 hour -> Club 2 succeeds
    const { user: c2 } = await createCoachClubForUser(
      c1,
      { name: 'Club 2', area: 'Adyar', openHours: '6-9', monthlyFeeInr: 0, tagline: '2' },
      backend,
      T0 + 2 * MS_PER_DAY + CLUB_CREATION_COOLDOWN_MS + 1000,
    );
    // After another hour -> Club 3 succeeds
    const { user: c3 } = await createCoachClubForUser(
      c2,
      { name: 'Club 3', area: 'Adyar', openHours: '6-9', monthlyFeeInr: 0, tagline: '3' },
      backend,
      T0 + 2 * MS_PER_DAY + 2 * CLUB_CREATION_COOLDOWN_MS + 2000,
    );
    expect(c3.ownedClubIds).toHaveLength(3);

    // 4th club -> blocked by max 3 clubs limit
    await expect(
      createCoachClubForUser(
        c3,
        { name: 'Club 4', area: 'Adyar', openHours: '6-9', monthlyFeeInr: 0, tagline: '4' },
        backend,
        T0 + 2 * MS_PER_DAY + 3 * CLUB_CREATION_COOLDOWN_MS + 3000,
      ),
    ).rejects.toThrow(/at most 3 clubs/i);
  });

  it('admin creates one-time 14-day claim code; coach redeems it once and reuse/expired fails', async () => {
    const backend = createMemoryStoreBackend(true, [{ uid: 'admin-1', active: true }]);
    const admin = await syncUserOnSignIn(
      { uid: 'admin-1', email: 'admin@example.com', displayName: 'Admin' },
      backend,
    );
    const coachCandidate = await syncUserOnSignIn(
      { uid: 'u-coach2', email: 'bhuvanesh@example.com', displayName: 'Bhuvanesh' },
      backend,
    );

    // Non-admin cannot create claim codes
    await expect(
      createClubClaimCodeAsAdmin(coachCandidate, LIMITLESS_BOXING_CLUB_ID, backend, T0),
    ).rejects.toThrow(StoreAuthorizationError);

    const claim = await createClubClaimCodeAsAdmin(admin, LIMITLESS_BOXING_CLUB_ID, backend, T0);
    expect(claim.code.length).toBeGreaterThanOrEqual(20);
    expect(claim.expiresAtMs - T0).toBe(CLAIM_CODE_EXPIRY_DAYS * MS_PER_DAY);

    // Expired redemption fails
    await expect(
      redeemClubClaimCode(coachCandidate, claim.code, backend, T0 + 15 * MS_PER_DAY),
    ).rejects.toThrow(INVALID_CLAIM_CODE_MESSAGE);

    // Valid redemption makes user owner & coach and marks code 'used'
    const { user: claimedCoach, club: updatedClub, claim: usedClaim } = await redeemClubClaimCode(
      coachCandidate,
      claim.code,
      backend,
      T0 + MS_PER_DAY,
    );
    expect(claimedCoach.role).toBe('coach');
    expect(claimedCoach.clubIds).toContain(LIMITLESS_BOXING_CLUB_ID);
    expect(updatedClub.ownerEmails).toContain('bhuvanesh@example.com');
    expect(usedClaim.status).toBe('used');

    // Reusing the same code fails
    const otherUser = await syncUserOnSignIn(
      { uid: 'u-other', email: 'other@example.com', displayName: 'Other' },
      backend,
    );
    await expect(
      redeemClubClaimCode(otherUser, claim.code, backend, T0 + 2 * MS_PER_DAY),
    ).rejects.toThrow(INVALID_CLAIM_CODE_MESSAGE);

    // ProfileScreen renders both Create your club and Claim a club board
    const profileHtml = renderToStaticMarkup(
      <ProfileScreen
        user={otherUser}
        language="en"
        voiceCoach="female"
        gearMode="bare"
        stance="orthodox"
        onChangeName={noop}
        onChangeVoiceCoach={noop}
        onChangeGearMode={noop}
        onToggleLanguage={noop}
        onChangeStance={noop}
        onChangeConsent={noop}
        onCreateClub={async () => undefined}
        onClaimClub={async () => undefined}
        onSignOut={async () => undefined}
        onDeleteAccount={async () => undefined}
      />,
    );
    expect(profileHtml).toContain('data-testid="create-your-club-card"');
    expect(profileHtml).toContain('data-testid="claim-club-card"');
    expect(profileHtml).toContain('Claim a club board');
  });
});

describe('Part E & F: Universal invites, club plan (₹500 preview), gym fee label, and member access', () => {
  it('supports email & mobile WhatsApp invites on ANY club without personal subscription and clears consent on removal', async () => {
    const backend = createMemoryStoreBackend();
    const coach = await syncUserOnSignIn(
      { uid: 'c-new', email: 'newcoach@example.com', displayName: 'Karthik Coach' },
      backend,
    );
    const { user: coachUser, club: customClub } = await createCoachClubForUser(
      coach,
      { name: 'Anna Boxing Lab', area: 'Anna Nagar', openHours: '6-9', monthlyFeeInr: 1200, tagline: 'Jab' },
      backend,
      T0,
    );
    await backend.setClub({ ...customClub, status: 'active', pilotApproved: true });

    // Phone/WhatsApp invite works on non-Limitless club
    const phoneInv = await createClubInviteAsCoach(
      coachUser,
      customClub.id,
      { method: 'phone', phone: '9876543210' },
      backend,
      T0,
    );
    expect(phoneInv.phone).toBe('+919876543210');
    expect(phoneInv.code!.length).toBeGreaterThanOrEqual(20);

    // Email invite on non-Limitless club is found by findInvitesByEmail and auto-joins without personal subscription
    await createClubInviteAsCoach(
      coachUser,
      customClub.id,
      { method: 'email', email: 'student1@example.com' },
      backend,
      T0,
    );
    const found = await backend.findInvitesByEmail('student1@example.com');
    expect(found.some((i) => i.clubId === customClub.id)).toBe(true);

    let student1 = await syncUserOnSignIn(
      { uid: 's-1', email: 'student1@example.com', displayName: 'Ananya' },
      backend,
    );
    expect(student1.primaryClubId).toBe(customClub.id);
    expect(student1.isSubscribed).toBe(false);

    // Mobile invite code joins student2 without personal subscription
    const student2 = await syncUserOnSignIn(
      { uid: 's-2', email: 'student2@example.com', displayName: 'Rohan' },
      backend,
    );
    const { user: joined2 } = await redeemClubInviteByCode(
      student2,
      customClub.id,
      phoneInv.code!,
      backend,
      T0 + MS_PER_DAY,
    );
    expect(joined2.primaryClubId).toBe(customClub.id);

    // Consent then remove clears both primaryClubId and coachShareConsent
    student1 = await setCoachShareConsent(student1, true, backend);
    expect(student1.coachShareConsent).toBe(true);
    await removeStudentFromClubAsCoach(
      coachUser,
      customClub.id,
      { uid: student1.uid, email: student1.email },
      backend,
    );
    const afterRemove = await backend.getUser(student1.uid);
    expect(afterRemove?.primaryClubId).toBeNull();
    expect(afterRemove?.coachShareConsent).toBeNull();
  });

  it('pricing.ts defines ₹500/mo club plan, removes ₹1,750 displayed subscription price, and grants/revokes member access based on club planStatus', async () => {
    const clubPricing = getClubPlanPricing();
    expect(clubPricing.pricePerMonthInr).toBe(500);
    expect(clubPricing.trialDays).toBe(CLUB_PLAN_TRIAL_DAYS);
    expect(LIMITLESS_BOXING_CLUB.monthlyFeeInr).toBe(0);

    // ClubsScreen hides fee when 0, and labels "Gym fee (paid to the club)" when set > 0
    const limitlessHtml = renderToStaticMarkup(
      <ClubsScreen membership={null} onMembershipChange={noop} />,
    );
    expect(limitlessHtml).not.toContain('1,750');
    expect(limitlessHtml).not.toContain('1750');
    expect(limitlessHtml).not.toContain('data-testid="club-gym-fee-badge"');

    const withGymFeeHtml = renderToStaticMarkup(
      <ClubsScreen
        membership={null}
        availableClubs={[{ ...LIMITLESS_BOXING_CLUB, monthlyFeeInr: 1200 }]}
        pilotMode={false}
        onMembershipChange={noop}
      />,
    );
    expect(withGymFeeHtml).toContain('Gym fee (paid to the club)');
    expect(withGymFeeHtml).toContain('₹1,200/mo');

    // Club plan entitlement: trial & active -> full subscriber access; past_due & cancelled -> free access
    const expiredPersonal = setSubscriptionStatus('expired', mem(), T0);
    expect(getFeatureFlags(expiredPersonal).allSessionsUnlocked).toBe(false);
    expect(isProgramSessionUnlocked(expiredPersonal, 'boxing-foundations', 2)).toBe(false);

    const trialClub: FirestoreClubDoc = {
      id: 'club-x',
      name: 'Club X',
      area: 'Adyar',
      city: 'Chennai',
      openHours: '6-9',
      monthlyFeeInr: 0,
      tagline: 'Box',
      about: 'Box',
      ownerUid: 'c-1',
      ownerEmails: ['c@example.com'],
      coaches: [],
      status: 'active',
      planStatus: 'trial',
      trialEndsAt: new Date(T0 + 20 * MS_PER_DAY).toISOString(),
      trialEndsAtMs: T0 + 20 * MS_PER_DAY,
      pricePerMonthInr: CLUB_PLAN_PRICE_MONTHLY_INR,
      billingPreview: true,
      createdAt: new Date(T0).toISOString(),
    };
    expect(isClubPlanEntitled(trialClub, T0)).toBe(true);
    expect(getClubTrialDaysLeft(trialClub, T0)).toBe(20);
    const trialEntitledPlan = applyClubPlanAccess(expiredPersonal, isClubPlanEntitled(trialClub, T0));
    expect(getFeatureFlags(trialEntitledPlan).allSessionsUnlocked).toBe(true);
    expect(getFeatureFlags(trialEntitledPlan).aiCameraEnabled).toBe(true);
    expect(isProgramSessionUnlocked(trialEntitledPlan, 'boxing-foundations', 2)).toBe(true);

    const activeClub: FirestoreClubDoc = { ...trialClub, planStatus: 'active' };
    expect(isClubPlanEntitled(activeClub, T0 + 100 * MS_PER_DAY)).toBe(true);

    const pastDueClub: FirestoreClubDoc = { ...trialClub, planStatus: 'past_due' };
    expect(isClubPlanEntitled(pastDueClub, T0)).toBe(false);
    const pastDuePlan = applyClubPlanAccess(expiredPersonal, isClubPlanEntitled(pastDueClub, T0));
    expect(getFeatureFlags(pastDuePlan).allSessionsUnlocked).toBe(false);

    const cancelledClub: FirestoreClubDoc = { ...trialClub, planStatus: 'cancelled' };
    expect(isClubPlanEntitled(cancelledClub, T0)).toBe(false);

    // Coach can preview-subscribe and cancel club plan
    const backend = createMemoryStoreBackend();
    await backend.setClub(trialClub);
    const coachActor: FirestoreUserDoc = {
      uid: 'c-1',
      name: 'Coach',
      email: 'c@example.com',
      role: 'coach',
      clubIds: ['club-x'],
      primaryClubId: 'club-x',
      coachShareConsent: null,
      createdAt: new Date(T0).toISOString(),
    };
    const subbed = await updateClubPlanPreviewAsCoach(coachActor, 'club-x', 'active', backend, T0);
    expect(subbed.planStatus).toBe('active');
    const cancelled = await updateClubPlanPreviewAsCoach(coachActor, 'club-x', 'cancelled', backend, T0);
    expect(cancelled.planStatus).toBe('cancelled');

    // Coach Club tab renders the Club plan card with ₹500, Subscribe (preview), Cancel, and preview note
    const coachHtml = renderToStaticMarkup(
      <CoachPortalScreen
        role="coach"
        section="club"
        coachUser={coachActor}
        initialClubs={[trialClub]}
        pilotMode={false}
        onChangeSection={noop}
      />,
    );
    expect(coachHtml).toContain('data-testid="coach-club-plan-card"');
    expect(coachHtml).toContain('₹500 / month');
    expect(coachHtml).toContain('Subscribe (preview)');
    expect(coachHtml).toContain('Cancel');
    expect(coachHtml).toContain(BILLING_PREVIEW_MESSAGE);
  });
});

describe('Part H: Comprehensive Firestore rules & rulesLogic checks', () => {
  it('verifies every security invariant in rulesLogic.ts and firestore.rules', () => {
    const admins: FirestoreAdminDoc[] = [{ uid: 'admin-1', active: true }];
    const adminAuth = { uid: 'admin-1', email: 'admin@example.com' };
    const normalAuth = { uid: 'u-normal', email: 'normal@example.com' };
    const coach1Auth = { uid: 'coach-1', email: 'coach1@example.com' };
    const coach2Auth = { uid: 'coach-2', email: 'coach2@example.com' };

    const limitlessClub: FirestoreClubDoc = {
      id: LIMITLESS_BOXING_CLUB_ID,
      name: 'Limitless Boxing',
      area: 'Anna Nagar West',
      city: 'Chennai',
      openHours: '7-9',
      monthlyFeeInr: 0,
      tagline: 'Box',
      about: 'Box',
      ownerUid: 'limitless-owner',
      ownerEmails: ['coach1@example.com'],
      coaches: [],
      status: 'active',
      createdAt: new Date(T0).toISOString(),
    };
    const club2: FirestoreClubDoc = {
      ...limitlessClub,
      id: 'club-two',
      name: 'Club Two',
      ownerUid: 'coach-2',
      ownerEmails: ['coach2@example.com'],
    };

    // 1. Normal user cannot create or claim clubs/limitless-boxing; admin can seed it
    expect(canCreateClub(normalAuth, LIMITLESS_BOXING_CLUB_ID, { ownerUid: normalAuth.uid }, { admins })).toBe(false);
    expect(canCreateClub(adminAuth, LIMITLESS_BOXING_CLUB_ID, { ownerUid: 'limitless-owner' }, { admins })).toBe(true);

    // 2. User cannot add themselves to ownerEmails (or change Limitless ownerEmails without admin/claim code)
    expect(
      canWriteClub(normalAuth, limitlessClub, { ownerEmails: ['coach1@example.com', 'normal@example.com'] }, admins),
    ).toBe(false);
    expect(
      canWriteClub(coach1Auth, limitlessClub, { ownerEmails: ['coach1@example.com', 'other@example.com'] }, admins),
    ).toBe(false);
    expect(
      canWriteClub(adminAuth, limitlessClub, { ownerEmails: ['coach1@example.com', 'other@example.com'] }, admins),
    ).toBe(true);

    // 3. User in 30-day home-club cooldown can still become a coach
    const userInCooldown: FirestoreUserDoc = {
      uid: normalAuth.uid,
      name: 'Normal',
      email: normalAuth.email,
      role: 'boxer',
      clubIds: [LIMITLESS_BOXING_CLUB_ID],
      primaryClubId: LIMITLESS_BOXING_CLUB_ID,
      coachShareConsent: null,
      homeClubChangedAt: new Date(T0).toISOString(),
      homeClubChangedAtMs: T0,
      createdAt: new Date(T0).toISOString(),
    };
    expect(
      canUpdateUserDoc(
        normalAuth,
        userInCooldown,
        {
          ...userInCooldown,
          role: 'coach',
          clubIds: [LIMITLESS_BOXING_CLUB_ID, 'club-new'],
          ownedClubIds: ['club-new'],
          primaryClubId: 'club-new',
          lastClubCreatedAtMs: T0 + MS_PER_DAY,
        },
        [],
        T0 + MS_PER_DAY,
      ),
    ).toBe(true);

    // 4. 3-club limit and 1-per-hour creation limit
    expect(
      canCreateClub(
        coach2Auth,
        'club-fourth',
        { ownerUid: coach2Auth.uid, ownerEmails: [coach2Auth.email] },
        { admins, actorUser: { ownedClubIds: ['c1', 'c2', 'c3'], lastClubCreatedAtMs: null }, nowMs: T0 },
      ),
    ).toBe(false);
    expect(
      canCreateClub(
        coach2Auth,
        'club-fast',
        { ownerUid: coach2Auth.uid, ownerEmails: [coach2Auth.email] },
        { admins, actorUser: { ownedClubIds: ['c1'], lastClubCreatedAtMs: T0 }, nowMs: T0 + 10 * 60 * 1000 },
      ),
    ).toBe(false);
    expect(
      canCreateClub(
        coach2Auth,
        'club-later',
        { ownerUid: coach2Auth.uid, ownerEmails: [coach2Auth.email] },
        { admins, actorUser: { ownedClubIds: ['c1'], lastClubCreatedAtMs: T0 }, nowMs: T0 + CLUB_CREATION_COOLDOWN_MS + 1000 },
      ),
    ).toBe(true);

    // 5. Coach cannot read or edit another coach's private club
    expect(canReadClub(coach1Auth, club2, [], [], admins)).toBe(false);
    expect(canWriteClub(coach1Auth, club2, { status: 'active' }, admins)).toBe(false);

    // 6. Collection-group invites readable only by the matching email; reused/expired/revoked rejected
    const inv: FirestoreInviteDoc = {
      id: 'AbCdEfGhJkMnPqRsTuVwXy23',
      clubId: club2.id,
      method: 'email',
      email: normalAuth.email,
      code: 'AbCdEfGhJkMnPqRsTuVwXy23',
      invitedByUid: coach2Auth.uid,
      status: 'pending',
      createdAt: new Date(T0).toISOString(),
      expiresAtMs: T0 + 14 * MS_PER_DAY,
    };
    expect(canReadInviteCollectionGroup(normalAuth, inv)).toBe(true);
    expect(canReadInviteCollectionGroup(coach1Auth, inv)).toBe(false);
    expect(
      canCreateClubMember(
        normalAuth,
        club2,
        normalAuth.uid,
        { uid: normalAuth.uid, clubId: club2.id, email: normalAuth.email },
        [inv],
        { nowMs: T0 + MS_PER_DAY, actorUser: { isSubscribed: false } },
      ),
    ).toBe(true);
    expect(
      canUpdateClubInvite(normalAuth, club2, inv.id, { ...inv, status: 'revoked' }, { ...inv, status: 'accepted' }, admins, { nowMs: T0 + MS_PER_DAY }),
    ).toBe(false);
    expect(
      canUpdateClubInvite(normalAuth, club2, inv.id, { ...inv, status: 'accepted' }, { ...inv, status: 'accepted' }, admins, { nowMs: T0 + MS_PER_DAY }),
    ).toBe(false);
    expect(
      canUpdateClubInvite(normalAuth, club2, inv.id, inv, { ...inv, status: 'accepted' }, admins, { nowMs: T0 + 15 * MS_PER_DAY }),
    ).toBe(false);

    // 7. Claim codes work once; non-admin cannot write admins/ or create claim codes
    const pendingClaim: FirestoreClaimCodeDoc = {
      code: 'ClaimCode123456789012345',
      clubId: LIMITLESS_BOXING_CLUB_ID,
      clubName: 'Limitless Boxing',
      createdByUid: adminAuth.uid,
      status: 'pending',
      createdAt: new Date(T0).toISOString(),
      expiresAt: new Date(T0 + 14 * MS_PER_DAY).toISOString(),
      expiresAtMs: T0 + 14 * MS_PER_DAY,
    };
    expect(canWriteAdminDoc(normalAuth, normalAuth.uid)).toBe(false);
    expect(canCreateClaimCode(normalAuth, admins)).toBe(false);
    expect(canCreateClaimCode(adminAuth, admins)).toBe(true);
    expect(
      canRedeemClaimCode(
        normalAuth,
        pendingClaim,
        { ...pendingClaim, status: 'used', usedByUid: normalAuth.uid },
        admins,
        T0 + MS_PER_DAY,
      ),
    ).toBe(true);
    expect(
      canRedeemClaimCode(
        normalAuth,
        { ...pendingClaim, status: 'used', usedByUid: 'someone' },
        { ...pendingClaim, status: 'used', usedByUid: normalAuth.uid },
        admins,
        T0 + MS_PER_DAY,
      ),
    ).toBe(false);
    expect(
      canWriteClub(
        normalAuth,
        limitlessClub,
        {
          ownerUid: normalAuth.uid,
          ownerEmails: ['coach1@example.com', normalAuth.email],
          claimedWithCode: pendingClaim.code,
        },
        admins,
        { claimCode: pendingClaim, nowMs: T0 + MS_PER_DAY },
      ),
    ).toBe(true);

    // 8. Owner & admin member removal (including clearing primaryClubId and coachShareConsent)
    expect(canDeleteClubMember(coach2Auth, club2, normalAuth.uid, admins)).toBe(true);
    expect(canDeleteClubMember(adminAuth, club2, normalAuth.uid, admins)).toBe(true);
    expect(
      canOwnerOrAdminClearPrimaryClub(
        coach1Auth,
        userInCooldown,
        { ...userInCooldown, primaryClubId: null, clubIds: [], coachShareConsent: null },
        limitlessClub,
        admins,
      ),
    ).toBe(true);

    // 9. Owner disable & re-enable; admin-disabled cannot be re-enabled by owner
    const ownerDisabled = { ...club2, status: 'disabled' as const, disabledBy: 'owner' as const, disabledByUid: coach2Auth.uid };
    const adminDisabled = { ...club2, status: 'disabled' as const, disabledBy: 'admin' as const, disabledByUid: adminAuth.uid };
    expect(canWriteClub(coach2Auth, club2, { status: 'disabled', disabledBy: 'owner', disabledByUid: coach2Auth.uid }, admins)).toBe(true);
    expect(canWriteClub(coach2Auth, ownerDisabled, { status: 'active' }, admins)).toBe(true);
    expect(canWriteClub(coach2Auth, adminDisabled, { status: 'active' }, admins)).toBe(false);
    expect(canWriteClub(adminAuth, adminDisabled, { status: 'active' }, admins)).toBe(true);

    // 10. Sync verification on firestore.rules and firestore.indexes.json
    const rulesText = readFileSync(resolve(process.cwd(), 'firestore.rules'), 'utf8');
    expect(rulesText).toContain('match /{path=**}/invites/{inviteId}');
    expect(rulesText).toContain('match /clubClaimCodes/{code}');
    expect(rulesText).toContain('canCreateAnotherClub(');
    expect(rulesText).toContain('isClaimingClubWithValidCode(');
    expect(rulesText).toContain('clubHasStudentCapacity(');
    expect(rulesText).toContain('data.studentCount < 25');
    expect(rulesText).toContain('3600000');

    const indexesText = readFileSync(resolve(process.cwd(), 'firestore.indexes.json'), 'utf8');
    expect(indexesText).toContain('"collectionGroup": "invites"');
    expect(indexesText).toContain('"queryScope": "COLLECTION_GROUP"');
  });

  it('enforces the 25-student cap per club in pricing.ts, app store, UI, rulesLogic.ts, and firestore.rules', async () => {
    expect(CLUB_PLAN_MAX_STUDENTS).toBe(25);
    expect(getClubPlanPricing().maxStudents).toBe(25);

    const backend = createMemoryStoreBackend();
    const coachBase = await syncUserOnSignIn(
      { uid: 'c-cap', email: 'capcoach@example.com', displayName: 'Cap Coach' },
      backend,
    );
    const { user: coach, club } = await createCoachClubForUser(
      coachBase,
      { name: 'Cap Boxing Club', area: 'Adyar', openHours: '6-9', monthlyFeeInr: 0, tagline: 'Cap' },
      backend,
      T0,
    );
    await backend.setClub({ ...club, status: 'active', pilotApproved: true });
    expect(club.studentCount).toBe(0);

    // Fill 25 student slots (owner member doc does NOT consume a student slot)
    for (let i = 1; i <= 25; i += 1) {
      const inv = await createClubInviteAsCoach(
        coach,
        club.id,
        { method: 'email', email: `student${i}@example.com` },
        backend,
        T0,
      );
      const st = await syncUserOnSignIn(
        { uid: `st-${i}`, email: `student${i}@example.com`, displayName: `Student ${i}` },
        backend,
      );
      // Auto-joined via email invite during sign-in (or redeem if not yet joined)
      if (st.primaryClubId !== club.id) {
        await redeemClubInviteByCode(st, club.id, inv.code!, backend, T0 + 1000);
      }
    }

    const fullClub = (await backend.getClub(club.id))!;
    expect(fullClub.studentCount).toBe(25);
    expect(clubHasStudentCapacity(fullClub)).toBe(false);

    // 26th student via invite link is rejected with exact message
    const inv26 = await createClubInviteAsCoach(
      coach,
      club.id,
      { method: 'phone', phone: '+919876543299' },
      backend,
      T0,
    );
    const student26 = await syncUserOnSignIn(
      { uid: 'st-26', email: 'student26@example.com', displayName: 'Student 26' },
      backend,
    );
    await expect(
      redeemClubInviteByCode(student26, club.id, inv26.code!, backend, T0 + 2000),
    ).rejects.toThrow(CLUB_FULL_MESSAGE);
    // Invite remains pending (not burned) when club is full
    expect((await backend.getInvite(club.id, inv26.id))?.status).toBe('pending');

    // 26th student via direct join is also rejected with waitlist message
    const sub26: FirestoreUserDoc = { ...student26, isSubscribed: true };
    await backend.setUser(sub26);
    await expect(joinClubAsUser(sub26, club.id, backend, new Date(T0 + 3000))).rejects.toThrow(
      'This club is full (25/25). Join the waitlist?',
    );

    // 26th student via email invite auto-join on sign-in is blocked and receives the full-club notice
    await createClubInviteAsCoach(
      coach,
      club.id,
      { method: 'email', email: 'student27@example.com' },
      backend,
      T0,
    );
    const student27 = await syncUserOnSignIn(
      { uid: 'st-27', email: 'student27@example.com', displayName: 'Student 27' },
      backend,
    );
    expect(student27.primaryClubId).toBeNull();
    expect(student27.pendingClubNotice?.message).toBe('This club is full. Ask your coach.');

    // rulesLogic rejects creating a 26th member (both student self-join and owner adding student)
    const st26Auth = { uid: 'st-26', email: 'student26@example.com' };
    expect(
      canCreateClubMember(
        st26Auth,
        fullClub,
        'st-26',
        { uid: 'st-26', clubId: club.id, email: 'student26@example.com' },
        [],
        { nowMs: T0 + 2000, actorUser: { isSubscribed: true } },
      ),
    ).toBe(false);
    expect(
      canCreateClubMember(
        { uid: coach.uid, email: coach.email },
        fullClub,
        'st-26',
        { uid: 'st-26', clubId: club.id, email: 'student26@example.com' },
        [],
        { nowMs: T0 + 2000 },
      ),
    ).toBe(false);

    // Coach UI renders "Students: N / 25" (excluding owner) and ClubsScreen renders full notice
    const allMembers = await backend.listClubMembers(club.id);
    const coachStudentsHtml = renderToStaticMarkup(
      <CoachPortalScreen
        role="coach"
        section="students"
        coachUser={coach}
        initialClubs={[fullClub]}
        initialMembers={allMembers as FirestoreClubMemberDoc[]}
        onChangeSection={noop}
      />,
    );
    expect(coachStudentsHtml).toContain('Students: 25 / 25');

    const fullClubScreenHtml = renderToStaticMarkup(
      <ClubsScreen
        membership={null}
        isSubscriber
        availableClubs={[{ ...LIMITLESS_BOXING_CLUB, id: fullClub.id, name: fullClub.name, studentCount: 25 }]}
        onMembershipChange={noop}
      />,
    );
    expect(fullClubScreenHtml).toContain('This club is full (25/25). Join the waitlist?');

    // Removing 1 student frees a slot (24 / 25), allowing student26 to join
    await removeStudentFromClubAsCoach(
      coach,
      club.id,
      { uid: 'st-1', email: 'student1@example.com' },
      backend,
    );
    const clubAfterRemove = (await backend.getClub(club.id))!;
    expect(clubAfterRemove.studentCount).toBe(24);
    expect(clubHasStudentCapacity(clubAfterRemove)).toBe(true);

    const { user: joined26 } = await redeemClubInviteByCode(
      student26,
      club.id,
      inv26.code!,
      backend,
      T0 + 4000,
    );
    expect(joined26.primaryClubId).toBe(club.id);
    expect((await backend.getClub(club.id))?.studentCount).toBe(25);
  });
});
