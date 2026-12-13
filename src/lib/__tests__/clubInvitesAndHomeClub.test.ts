import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  INVALID_INVITE_MESSAGE,
  MIN_INVITE_CODE_LENGTH,
  buildInviteLink,
  buildInviteMessage,
  buildMailtoInviteUrl,
  buildWhatsAppInviteUrl,
  generateInviteCode,
  getHomeClubSwitchStatus,
  normalizePhoneToE164,
  parseJoinInviteFromLocation,
} from '../clubInvites';
import { LIMITLESS_BOXING_CLUB_ID } from '../../data/clubs';
import {
  FirestoreClubDoc,
  FirestoreInviteDoc,
  FirestoreUserDoc,
  StoreAuthorizationError,
  createCoachClubForUser,
  createLimitlessInviteAsCoach,
  createMemoryStoreBackend,
  inviteStudentByEmailAsCoach,
  joinClubAsUser,
  leaveHomeClubAsUser,
  redeemClubInviteByCode,
  revokeClubInviteAsCoach,
  syncUserOnSignIn,
  updateUserCountry,
} from '../firestoreStore';
import { MS_PER_DAY } from '../plan';
import {
  canCreateClubMember,
  canUpdateClubInvite,
  canUpdateUserDoc,
} from '../rulesLogic';

const T0 = Date.parse('2026-12-01T00:00:00.000Z');

describe('Phone E.164 normalization, invite links, and 30-day switch helper', () => {
  it('normalizes phone numbers to E.164 format and rejects invalid numbers', () => {
    expect(normalizePhoneToE164('9876543210')).toBe('+919876543210');
    expect(normalizePhoneToE164('09876543210')).toBe('+919876543210');
    expect(normalizePhoneToE164('919876543210')).toBe('+919876543210');
    expect(normalizePhoneToE164('+91 98765-43210')).toBe('+919876543210');
    expect(normalizePhoneToE164('0091 98765 43210')).toBe('+919876543210');
    expect(normalizePhoneToE164('+1 (415) 555-2671')).toBe('+14155552671');
    expect(normalizePhoneToE164('+44 7700 900077')).toBe('+447700900077');
    expect(normalizePhoneToE164('12345')).toBeNull();
    expect(normalizePhoneToE164('not-a-phone')).toBeNull();
    expect(normalizePhoneToE164('+0123456789')).toBeNull();
    expect(normalizePhoneToE164('')).toBeNull();
  });

  it('builds random >=20-char codes, join URLs, WhatsApp wa.me links, and mailto links', () => {
    const code = generateInviteCode();
    expect(code.length).toBeGreaterThanOrEqual(MIN_INVITE_CODE_LENGTH);

    const link = buildInviteLink('https://roundone-ai-live.web.app/', LIMITLESS_BOXING_CLUB_ID, code);
    expect(link).toBe(`https://roundone-ai-live.web.app/join?club=limitless-boxing&code=${code}`);
    expect(parseJoinInviteFromLocation('/join', `?club=limitless-boxing&code=${code}`)).toEqual({
      clubId: LIMITLESS_BOXING_CLUB_ID,
      code,
    });

    const msg = buildInviteMessage('Limitless Boxing', link);
    const wa = buildWhatsAppInviteUrl('+919876543210', msg);
    expect(wa.startsWith('https://wa.me/919876543210?text=')).toBe(true);
    expect(decodeURIComponent(wa)).toContain(link);

    const mail = buildMailtoInviteUrl('student@example.com', msg);
    expect(mail.startsWith('mailto:student%40example.com?subject=')).toBe(true);
    expect(decodeURIComponent(mail)).toContain(link);
  });
});

describe('One home club, 30-day switch cooldown, and Limitless Boxing free invites', () => {
  it('enforces one home club, requires active subscription to join without invite, and enforces 30-day switch/leave limit', async () => {
    const backend = createMemoryStoreBackend();
    const otherCoach = await syncUserOnSignIn(
      { uid: 'c-other', email: 'othercoach@example.com', displayName: 'Other Coach' },
      backend,
      [],
    );
    const { club: otherClub } = await createCoachClubForUser(
      otherCoach,
      {
        name: 'South Ring',
        area: 'Adyar',
        openHours: '6 AM - 9 PM',
        monthlyFeeInr: 1800,
        tagline: 'Technical boxing',
      },
      backend,
    );

    // Non-subscriber (even during free trial) CANNOT join a club without subscribing
    const trialBoxer = await syncUserOnSignIn(
      { uid: 'u-boxer', email: 'boxer@example.com', displayName: 'Boxer' },
      backend,
      [],
    );
    expect(trialBoxer.isSubscribed).toBe(false);
    expect(trialBoxer.trialStartIso).toBeTruthy();

    await expect(
      joinClubAsUser(trialBoxer, LIMITLESS_BOXING_CLUB_ID, backend, new Date(T0)),
    ).rejects.toThrow('Subscribe to join this club');

    // Active subscriber CAN join Limitless Boxing (1 home club)
    const subscriber: FirestoreUserDoc = { ...trialBoxer, isSubscribed: true };
    await backend.setUser(subscriber);
    const joined = await joinClubAsUser(
      subscriber,
      LIMITLESS_BOXING_CLUB_ID,
      backend,
      new Date(T0),
    );
    expect(joined.primaryClubId).toBe(LIMITLESS_BOXING_CLUB_ID);
    expect(joined.clubIds).toEqual([LIMITLESS_BOXING_CLUB_ID]);
    expect(joined.homeClubChangedAt).toBe(new Date(T0).toISOString());

    // Trying to leave or switch clubs within 30 days is blocked with next allowed date
    expect(getHomeClubSwitchStatus(joined.homeClubChangedAt, T0 + 10 * MS_PER_DAY).allowed).toBe(false);
    await expect(
      leaveHomeClubAsUser(joined, LIMITLESS_BOXING_CLUB_ID, backend, new Date(T0 + 10 * MS_PER_DAY)),
    ).rejects.toThrow(StoreAuthorizationError);
    await expect(
      joinClubAsUser(joined, otherClub.id, backend, new Date(T0 + 15 * MS_PER_DAY)),
    ).rejects.toThrow(StoreAuthorizationError);

    // After 30 days, switching to another club succeeds and keeps ONLY ONE home club
    const switched = await joinClubAsUser(
      joined,
      otherClub.id,
      backend,
      new Date(T0 + 31 * MS_PER_DAY),
    );
    expect(switched.primaryClubId).toBe(otherClub.id);
    expect(switched.clubIds).toEqual([otherClub.id]);
    expect(await backend.getClubMember(LIMITLESS_BOXING_CLUB_ID, subscriber.uid)).toBeNull();
    expect(await backend.getClubMember(otherClub.id, subscriber.uid)).not.toBeNull();

    // Changing country NEVER resets or extends trialStartIso
    const originalTrialStart = switched.trialStartIso;
    const countryChanged = await updateUserCountry(switched, 'US', backend);
    expect(countryChanged.country).toBe('US');
    expect(countryChanged.trialStartIso).toBe(originalTrialStart);
  });

  it('handles Limitless Boxing free join invites: valid code, reuse blocked, expired blocked, revoked blocked, other club still requires subscription', async () => {
    const backend = createMemoryStoreBackend();
    const limitlessOwner = await syncUserOnSignIn(
      { uid: 'c-lb', email: 'sanmitra@example.com', displayName: 'Sanmitra' },
      backend,
      ['sanmitra@example.com'],
    );

    // 1. Phone invite with E.164 normalization & >= 20-char random code & 14-day expiry
    const phoneInvite = await createLimitlessInviteAsCoach(
      limitlessOwner,
      { method: 'phone', phone: '98765 43210' },
      backend,
      T0,
    );
    expect(phoneInvite.clubId).toBe(LIMITLESS_BOXING_CLUB_ID);
    expect(phoneInvite.method).toBe('phone');
    expect(phoneInvite.phone).toBe('+919876543210');
    expect(phoneInvite.code!.length).toBeGreaterThanOrEqual(20);
    expect(phoneInvite.status).toBe('pending');
    expect(Date.parse(phoneInvite.expiresAt!) - Date.parse(phoneInvite.createdAt)).toBe(14 * MS_PER_DAY);

    // Joining Limitless Boxing with valid code succeeds WITHOUT subscribing (club access only)
    const freeStudent = await syncUserOnSignIn(
      { uid: 's-1', email: 'free1@example.com', displayName: 'Student One' },
      backend,
      ['sanmitra@example.com'],
    );
    expect(freeStudent.isSubscribed).toBe(false);

    const { user: joinedUser, invite: usedInvite } = await redeemClubInviteByCode(
      freeStudent,
      LIMITLESS_BOXING_CLUB_ID,
      phoneInvite.code!,
      backend,
      T0 + 2 * MS_PER_DAY,
    );
    expect(joinedUser.primaryClubId).toBe(LIMITLESS_BOXING_CLUB_ID);
    expect(joinedUser.clubIds).toEqual([LIMITLESS_BOXING_CLUB_ID]);
    // Club access only: NOT subscribed, no coach credit granted
    expect(joinedUser.isSubscribed).toBe(false);
    expect(usedInvite.status).toBe('accepted');
    expect(usedInvite.acceptedByUid).toBe('s-1');

    // 2. Reusing the same code fails with exact message
    const secondStudent = await syncUserOnSignIn(
      { uid: 's-2', email: 'free2@example.com', displayName: 'Student Two' },
      backend,
      ['sanmitra@example.com'],
    );
    await expect(
      redeemClubInviteByCode(
        secondStudent,
        LIMITLESS_BOXING_CLUB_ID,
        phoneInvite.code!,
        backend,
        T0 + 3 * MS_PER_DAY,
      ),
    ).rejects.toThrow(INVALID_INVITE_MESSAGE);

    // 3. Expired code (14+ days old) fails with exact message
    const expiringInvite = await createLimitlessInviteAsCoach(
      limitlessOwner,
      { method: 'email', email: 'late@example.com' },
      backend,
      T0,
    );
    await expect(
      redeemClubInviteByCode(
        secondStudent,
        LIMITLESS_BOXING_CLUB_ID,
        expiringInvite.code!,
        backend,
        T0 + 14 * MS_PER_DAY + 1000,
      ),
    ).rejects.toThrow(INVALID_INVITE_MESSAGE);

    // 4. Revoked code fails with exact message
    const revocableInvite = await createLimitlessInviteAsCoach(
      limitlessOwner,
      { method: 'phone', phone: '+919999888877' },
      backend,
      T0,
    );
    const revoked = await revokeClubInviteAsCoach(
      limitlessOwner,
      LIMITLESS_BOXING_CLUB_ID,
      revocableInvite.id,
      backend,
    );
    expect(revoked.status).toBe('revoked');
    await expect(
      redeemClubInviteByCode(
        secondStudent,
        LIMITLESS_BOXING_CLUB_ID,
        revocableInvite.code!,
        backend,
        T0 + 1 * MS_PER_DAY,
      ),
    ).rejects.toThrow(INVALID_INVITE_MESSAGE);

    // 5. Invite from ANOTHER club still needs an active subscription
    const otherCoach = await syncUserOnSignIn(
      { uid: 'c-other', email: 'coach2@example.com', displayName: 'Coach Two' },
      backend,
      [],
    );
    const { user: otherCoachUser, club: otherClub } = await createCoachClubForUser(
      otherCoach,
      {
        name: 'East Gym',
        area: 'Velachery',
        openHours: '6 AM - 9 PM',
        monthlyFeeInr: 1500,
        tagline: 'Sparring',
      },
      backend,
    );
    const otherInvite = await inviteStudentByEmailAsCoach(
      otherCoachUser,
      otherClub.id,
      secondStudent.email,
      backend,
      T0,
    );
    await expect(
      redeemClubInviteByCode(
        secondStudent,
        otherClub.id,
        otherInvite.code!,
        backend,
        T0 + 1 * MS_PER_DAY,
      ),
    ).rejects.toThrow('Subscribe to join this club');

    // Once subscribed, redeeming the other club's invite succeeds
    const subscribedSecond: FirestoreUserDoc = { ...secondStudent, isSubscribed: true };
    await backend.setUser(subscribedSecond);
    const { user: joinedOther } = await redeemClubInviteByCode(
      subscribedSecond,
      otherClub.id,
      otherInvite.code!,
      backend,
      T0 + 1 * MS_PER_DAY,
    );
    expect(joinedOther.primaryClubId).toBe(otherClub.id);
  });

  it('enforces one home club, 30-day switch, Limitless-only free invite, and expiry in rulesLogic.ts and firestore.rules', () => {
    const limitlessClub: FirestoreClubDoc = {
      id: LIMITLESS_BOXING_CLUB_ID,
      name: 'Limitless Boxing',
      area: 'Anna Nagar West',
      city: 'Chennai',
      openHours: '7 AM - 9:30 PM',
      monthlyFeeInr: 1750,
      tagline: 'Boxing',
      about: 'Boxing',
      ownerUid: 'c-lb',
      ownerEmails: ['sanmitra@example.com'],
      coaches: [],
      status: 'active',
      createdAt: '2026-12-01T00:00:00.000Z',
    };
    const otherClub: FirestoreClubDoc = {
      ...limitlessClub,
      id: 'club-other',
      name: 'Other Gym',
      ownerUid: 'c-other',
      ownerEmails: ['other@example.com'],
    };

    const validCode = 'AbCdEfGhJkMnPqRsTuVwXy23';
    const pendingLimitlessInvite: FirestoreInviteDoc = {
      id: validCode,
      clubId: LIMITLESS_BOXING_CLUB_ID,
      method: 'phone',
      phone: '+919876543210',
      code: validCode,
      invitedByUid: 'c-lb',
      status: 'pending',
      createdAt: new Date(T0).toISOString(),
      expiresAt: new Date(T0 + 14 * MS_PER_DAY).toISOString(),
      expiresAtMs: T0 + 14 * MS_PER_DAY,
    };

    const boxerAuth = { uid: 'u-1', email: 'boxer@example.com' };

    // Valid pending Limitless code invite can be accepted by an unsubscribed user
    expect(
      canUpdateClubInvite(
        boxerAuth,
        limitlessClub,
        validCode,
        pendingLimitlessInvite,
        { ...pendingLimitlessInvite, status: 'accepted', acceptedByUid: 'u-1' },
        [],
        { nowMs: T0 + 2 * MS_PER_DAY, actorUser: { isSubscribed: false } },
      ),
    ).toBe(true);

    // Expired Limitless code invite is rejected
    expect(
      canUpdateClubInvite(
        boxerAuth,
        limitlessClub,
        validCode,
        pendingLimitlessInvite,
        { ...pendingLimitlessInvite, status: 'accepted', acceptedByUid: 'u-1' },
        [],
        { nowMs: T0 + 15 * MS_PER_DAY, actorUser: { isSubscribed: false } },
      ),
    ).toBe(false);

    // Revoked or already-accepted invite is rejected
    expect(
      canUpdateClubInvite(
        boxerAuth,
        limitlessClub,
        validCode,
        { ...pendingLimitlessInvite, status: 'revoked' },
        { ...pendingLimitlessInvite, status: 'accepted', acceptedByUid: 'u-1' },
        [],
        { nowMs: T0 + 2 * MS_PER_DAY, actorUser: { isSubscribed: false } },
      ),
    ).toBe(false);
    expect(
      canUpdateClubInvite(
        boxerAuth,
        limitlessClub,
        validCode,
        { ...pendingLimitlessInvite, status: 'accepted', acceptedByUid: 'u-0' },
        { ...pendingLimitlessInvite, status: 'accepted', acceptedByUid: 'u-1' },
        [],
        { nowMs: T0 + 2 * MS_PER_DAY, actorUser: { isSubscribed: false } },
      ),
    ).toBe(false);

    // Non-Limitless club invite requires active subscription
    const otherClubInvite: FirestoreInviteDoc = {
      id: 'boxer@example.com',
      clubId: otherClub.id,
      method: 'email',
      email: 'boxer@example.com',
      invitedByUid: 'c-other',
      status: 'pending',
      createdAt: new Date(T0).toISOString(),
      expiresAtMs: T0 + 14 * MS_PER_DAY,
    };
    expect(
      canUpdateClubInvite(
        boxerAuth,
        otherClub,
        'boxer@example.com',
        otherClubInvite,
        { ...otherClubInvite, status: 'accepted', acceptedByUid: 'u-1' },
        [],
        { nowMs: T0 + 1 * MS_PER_DAY, actorUser: { isSubscribed: false } },
      ),
    ).toBe(false);
    expect(
      canCreateClubMember(
        boxerAuth,
        otherClub,
        'u-1',
        { uid: 'u-1', clubId: otherClub.id, email: 'boxer@example.com' },
        [otherClubInvite],
        { nowMs: T0 + 1 * MS_PER_DAY, actorUser: { isSubscribed: false } },
      ),
    ).toBe(false);
    expect(
      canCreateClubMember(
        boxerAuth,
        otherClub,
        'u-1',
        { uid: 'u-1', clubId: otherClub.id, email: 'boxer@example.com' },
        [otherClubInvite],
        { nowMs: T0 + 1 * MS_PER_DAY, actorUser: { isSubscribed: true } },
      ),
    ).toBe(true);

    // Limitless Boxing accepted code invite allows unsubscribed member creation
    const acceptedLimitlessInvite: FirestoreInviteDoc = {
      ...pendingLimitlessInvite,
      status: 'accepted',
      acceptedByUid: 'u-1',
    };
    expect(
      canCreateClubMember(
        boxerAuth,
        limitlessClub,
        'u-1',
        { uid: 'u-1', clubId: LIMITLESS_BOXING_CLUB_ID, email: 'boxer@example.com', inviteCode: validCode },
        [acceptedLimitlessInvite],
        { nowMs: T0 + 2 * MS_PER_DAY, actorUser: { isSubscribed: false } },
      ),
    ).toBe(true);

    // User doc update rules: enforce trialStartIso immutability, single home club, and 30-day switch cooldown
    const baseUser: FirestoreUserDoc = {
      uid: 'u-1',
      name: 'Boxer',
      email: 'boxer@example.com',
      role: 'boxer',
      clubIds: [LIMITLESS_BOXING_CLUB_ID],
      primaryClubId: LIMITLESS_BOXING_CLUB_ID,
      coachShareConsent: null,
      trialStartIso: new Date(T0).toISOString(),
      isSubscribed: true,
      homeClubChangedAt: new Date(T0).toISOString(),
      homeClubChangedAtMs: T0,
      createdAt: new Date(T0).toISOString(),
    };
    // Cannot reset trialStartIso
    expect(
      canUpdateUserDoc(
        boxerAuth,
        baseUser,
        { ...baseUser, trialStartIso: new Date(T0 + 5 * MS_PER_DAY).toISOString() },
        [],
        T0 + 5 * MS_PER_DAY,
      ),
    ).toBe(false);
    // Cannot hold 2 home clubs
    expect(
      canUpdateUserDoc(
        boxerAuth,
        baseUser,
        { ...baseUser, clubIds: [LIMITLESS_BOXING_CLUB_ID, otherClub.id] },
        [],
        T0 + 35 * MS_PER_DAY,
      ),
    ).toBe(false);
    // Cannot switch clubs before 30 days
    expect(
      canUpdateUserDoc(
        boxerAuth,
        baseUser,
        { ...baseUser, primaryClubId: otherClub.id, clubIds: [otherClub.id] },
        [],
        T0 + 10 * MS_PER_DAY,
      ),
    ).toBe(false);
    // Can switch clubs after 30 days
    expect(
      canUpdateUserDoc(
        boxerAuth,
        baseUser,
        { ...baseUser, primaryClubId: otherClub.id, clubIds: [otherClub.id] },
        [],
        T0 + 31 * MS_PER_DAY,
      ),
    ).toBe(true);

    // Verify firestore.rules contains the server-side guards
    const rulesText = readFileSync(resolve(process.cwd(), 'firestore.rules'), 'utf8');
    expect(rulesText).toContain('function canSelfUpdateUserDoc()');
    expect(rulesText).toContain('function hasAcceptedLimitlessCodeInvite(');
    expect(rulesText).toContain('function isInviteUnexpired(');
    expect(rulesText).toContain('2592000000');
  });
});
