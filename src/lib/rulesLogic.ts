import { LIMITLESS_BOXING_CLUB_ID } from '../data/clubs';
import {
  FirestoreAdminDoc,
  FirestoreClubDoc,
  FirestoreClubMemberDoc,
  FirestoreInviteDoc,
  FirestoreSessionSummaryDoc,
  FirestoreUserDoc,
  isClubOwner,
  normalizeEmail,
} from './firestoreStore';
import {
  MIN_INVITE_CODE_LENGTH,
  getHomeClubSwitchStatus,
} from './clubInvites';

export interface RuleAuthContext {
  uid: string;
  email?: string | null;
}

export const LIMITLESS_RULE_OWNER_EMAILS: readonly string[] = [];

function actorToUserLike(auth: RuleAuthContext | null): Pick<FirestoreUserDoc, 'uid' | 'email'> | null {
  if (!auth) return null;
  return { uid: auth.uid, email: normalizeEmail(auth.email) };
}

export function isRoundOneAdmin(
  auth: RuleAuthContext | null,
  admins: readonly FirestoreAdminDoc[] = [],
): boolean {
  if (!auth) return false;
  return admins.some((a) => a.uid === auth.uid && a.active === true);
}

export function canReadAdminDoc(auth: RuleAuthContext | null, targetUid: string): boolean {
  return Boolean(auth && auth.uid === targetUid);
}

export function canWriteAdminDoc(_auth: RuleAuthContext | null, _targetUid: string): boolean {
  return false;
}

export function isClubDataActive(club: Pick<FirestoreClubDoc, 'status'> | null | undefined): boolean {
  return Boolean(club && club.status !== 'disabled');
}

export function isLimitlessRuleOwner(
  auth: RuleAuthContext | null,
  limitlessOwnerEmails: readonly string[] = LIMITLESS_RULE_OWNER_EMAILS,
): boolean {
  if (!auth) return false;
  const email = normalizeEmail(auth.email);
  if (!email) return false;
  return limitlessOwnerEmails.map(normalizeEmail).includes(email);
}

export function isInviteUnexpired(
  invite: Pick<FirestoreInviteDoc, 'expiresAt' | 'expiresAtMs'>,
  nowMs: number = Date.now(),
): boolean {
  if (typeof invite.expiresAtMs === 'number' && Number.isFinite(invite.expiresAtMs)) {
    return nowMs < invite.expiresAtMs;
  }
  if (invite.expiresAt) {
    const parsed = Date.parse(invite.expiresAt);
    if (Number.isFinite(parsed)) {
      return nowMs < parsed;
    }
  }
  return true;
}

export function hasOwnerInvite(
  auth: RuleAuthContext | null,
  clubId: string,
  invites: readonly FirestoreInviteDoc[],
  nowMs: number = Date.now(),
): boolean {
  if (!auth) return false;
  const email = normalizeEmail(auth.email);
  if (!email) return false;
  return invites.some(
    (inv) =>
      inv.clubId === clubId &&
      normalizeEmail(inv.id) === email &&
      normalizeEmail(inv.email) === email &&
      inv.status === 'pending' &&
      isInviteUnexpired(inv, nowMs),
  );
}

export function hasAcceptedLimitlessCodeInvite(
  auth: RuleAuthContext | null,
  inviteCode: string | null | undefined,
  invites: readonly FirestoreInviteDoc[],
): boolean {
  if (!auth || !inviteCode || inviteCode.length < MIN_INVITE_CODE_LENGTH) return false;
  return invites.some(
    (inv) =>
      inv.clubId === LIMITLESS_BOXING_CLUB_ID &&
      (inv.id === inviteCode || inv.code === inviteCode) &&
      inv.status === 'accepted' &&
      inv.acceptedByUid === auth.uid,
  );
}

export function canUpdateUserDoc(
  auth: RuleAuthContext | null,
  existingUser: FirestoreUserDoc,
  nextUser: FirestoreUserDoc,
  invites: readonly FirestoreInviteDoc[] = [],
  nowMs: number = Date.now(),
): boolean {
  if (!auth || auth.uid !== existingUser.uid || nextUser.uid !== existingUser.uid) return false;

  // trialStartIso cannot be reset or extended once set
  if (existingUser.trialStartIso && nextUser.trialStartIso !== existingUser.trialStartIso) {
    return false;
  }

  const isCoach = nextUser.role === 'coach';
  if (!isCoach) {
    if (nextUser.clubIds.length > 1) return false;
    if (
      nextUser.primaryClubId !== null &&
      (nextUser.clubIds.length !== 1 || nextUser.clubIds[0] !== nextUser.primaryClubId)
    ) {
      return false;
    }
  }

  const changingClub = nextUser.primaryClubId !== existingUser.primaryClubId;
  if (changingClub && existingUser.clubSwitchExempt !== true) {
    const changedAt = existingUser.homeClubChangedAt ?? existingUser.lastClubJoinedAt ?? null;
    if (!getHomeClubSwitchStatus(changedAt, nowMs).allowed) {
      return false;
    }
  }

  const joiningNewClub = changingClub && nextUser.primaryClubId !== null;
  if (joiningNewClub && !isCoach) {
    const subscribed = nextUser.isSubscribed === true;
    const isLimitlessFreeInvite =
      nextUser.primaryClubId === LIMITLESS_BOXING_CLUB_ID &&
      (hasOwnerInvite(auth, LIMITLESS_BOXING_CLUB_ID, invites, nowMs) ||
        hasAcceptedLimitlessCodeInvite(auth, nextUser.joinedInviteCode, invites));
    if (!subscribed && !isLimitlessFreeInvite) {
      return false;
    }
  }

  return true;
}

export function canReadUserDoc(auth: RuleAuthContext | null, targetUid: string): boolean {
  return Boolean(auth && auth.uid === targetUid);
}

export function canWriteUserDoc(auth: RuleAuthContext | null, targetUid: string): boolean {
  return Boolean(auth && auth.uid === targetUid);
}

export function canReadUserSession(
  auth: RuleAuthContext | null,
  targetUser: FirestoreUserDoc | null,
  session: FirestoreSessionSummaryDoc,
  club: FirestoreClubDoc | null,
  members?: readonly FirestoreClubMemberDoc[],
): boolean {
  if (!auth) return false;
  if (auth.uid === session.uid) return true;
  if (!targetUser || targetUser.coachShareConsent !== true) return false;
  if (!session.clubId || !club || club.id !== session.clubId) return false;
  if (!isClubOwner(club, actorToUserLike(auth))) return false;
  if (members) {
    return members.some((m) => m.uid === targetUser.uid && m.clubId === club.id);
  }
  return targetUser.clubIds.includes(club.id);
}

export function canReadClub(
  auth: RuleAuthContext | null,
  club: FirestoreClubDoc,
  members: readonly FirestoreClubMemberDoc[],
  invites: readonly FirestoreInviteDoc[],
  admins: readonly FirestoreAdminDoc[] = [],
): boolean {
  if (!auth) return false;
  if (isRoundOneAdmin(auth, admins)) return true;
  if (isClubOwner(club, actorToUserLike(auth))) return true;
  if (members.some((m) => m.uid === auth.uid)) return true;
  if (!isClubDataActive(club)) return false;
  if (club.id === LIMITLESS_BOXING_CLUB_ID) return true;
  return hasOwnerInvite(auth, club.id, invites);
}

export function canCreateClub(
  auth: RuleAuthContext | null,
  clubId: string,
  requestData: Pick<FirestoreClubDoc, 'ownerUid'> &
    Partial<Pick<FirestoreClubDoc, 'ownerEmails' | 'status'>>,
  limitlessOwnerEmails: readonly string[] = LIMITLESS_RULE_OWNER_EMAILS,
): boolean {
  if (!auth) return false;
  if (requestData.status && requestData.status !== 'active') return false;
  if (clubId === LIMITLESS_BOXING_CLUB_ID) {
    return isLimitlessRuleOwner(auth, limitlessOwnerEmails);
  }
  return requestData.ownerUid === auth.uid;
}

export function canWriteClub(
  auth: RuleAuthContext | null,
  club: FirestoreClubDoc,
  nextClub?: Partial<Pick<FirestoreClubDoc, 'status' | 'disabledBy' | 'disabledByUid'>>,
  admins: readonly FirestoreAdminDoc[] = [],
): boolean {
  if (!auth) return false;
  if (isRoundOneAdmin(auth, admins)) return true;
  if (!isClubOwner(club, actorToUserLike(auth))) return false;

  if (isClubDataActive(club)) {
    if (!nextClub || !nextClub.status || nextClub.status === 'active') return true;
    return (
      nextClub.status === 'disabled' &&
      nextClub.disabledBy === 'owner' &&
      nextClub.disabledByUid === auth.uid
    );
  }

  // Disabled club: owner may re-enable ONLY if the owner disabled it (not if admin disabled it)
  return Boolean(
    club.disabledBy === 'owner' &&
      nextClub &&
      nextClub.status === 'active',
  );
}

export function canWriteClubVideoOrInvite(
  auth: RuleAuthContext | null,
  club: FirestoreClubDoc,
): boolean {
  if (!auth || !isClubDataActive(club)) return false;
  return isClubOwner(club, actorToUserLike(auth));
}

export function canCreateClubInvite(
  auth: RuleAuthContext | null,
  club: FirestoreClubDoc | null,
): boolean {
  return Boolean(auth && club && isClubDataActive(club) && isClubOwner(club, actorToUserLike(auth)));
}

export function canUpdateClubInvite(
  auth: RuleAuthContext | null,
  club: FirestoreClubDoc | null,
  inviteId: string,
  existingInvite: FirestoreInviteDoc | null,
  nextInvite: FirestoreInviteDoc,
  admins: readonly FirestoreAdminDoc[] = [],
  options: { nowMs?: number; actorUser?: Pick<FirestoreUserDoc, 'isSubscribed'> | null } = {},
): boolean {
  if (!auth || !club || !existingInvite) return false;
  if (isRoundOneAdmin(auth, admins)) return true;
  if (isClubOwner(club, actorToUserLike(auth))) {
    if (isClubDataActive(club)) return true;
    return existingInvite.status === 'pending' && nextInvite.status === 'revoked';
  }
  if (!isClubDataActive(club)) return false;

  const nowMs = options.nowMs ?? Date.now();
  if (existingInvite.status !== 'pending' || nextInvite.status !== 'accepted') return false;
  if (!isInviteUnexpired(existingInvite, nowMs)) return false;

  const immutableFieldsUnchanged =
    nextInvite.id === existingInvite.id &&
    nextInvite.clubId === existingInvite.clubId &&
    nextInvite.email === existingInvite.email &&
    nextInvite.phone === existingInvite.phone &&
    nextInvite.method === existingInvite.method &&
    nextInvite.code === existingInvite.code &&
    nextInvite.invitedByUid === existingInvite.invitedByUid &&
    nextInvite.createdAt === existingInvite.createdAt &&
    nextInvite.expiresAt === existingInvite.expiresAt &&
    nextInvite.expiresAtMs === existingInvite.expiresAtMs;
  if (!immutableFieldsUnchanged) return false;

  if (nextInvite.acceptedByUid && nextInvite.acceptedByUid !== auth.uid) return false;

  const email = normalizeEmail(auth.email);

  if (club.id === LIMITLESS_BOXING_CLUB_ID) {
    const validCodeInvite =
      inviteId.length >= MIN_INVITE_CODE_LENGTH && existingInvite.code === inviteId;
    const validEmailInvite =
      Boolean(email) && inviteId === email && normalizeEmail(existingInvite.email) === email;
    return validCodeInvite || validEmailInvite;
  }

  // Non-Limitless clubs ALWAYS require an active subscription when actorUser is evaluated
  if (options.actorUser && options.actorUser.isSubscribed !== true) {
    return false;
  }

  return Boolean(email && inviteId === email && normalizeEmail(existingInvite.email) === email);
}

export function canDeleteClubInvite(
  auth: RuleAuthContext | null,
  club: FirestoreClubDoc | null,
): boolean {
  return Boolean(auth && club && isClubDataActive(club) && isClubOwner(club, actorToUserLike(auth)));
}

export function canCreateClubMember(
  auth: RuleAuthContext | null,
  club: FirestoreClubDoc | null,
  memberUid: string,
  newMember: Pick<FirestoreClubMemberDoc, 'uid' | 'clubId' | 'email' | 'inviteCode'>,
  invites: readonly FirestoreInviteDoc[],
  options: {
    nowMs?: number;
    actorUser?: Pick<
      FirestoreUserDoc,
      'isSubscribed' | 'homeClubChangedAt' | 'homeClubChangedAtMs' | 'lastClubJoinedAt' | 'clubSwitchExempt'
    > | null;
  } = {},
): boolean {
  if (!auth || !club || !isClubDataActive(club)) return false;
  if (isClubOwner(club, actorToUserLike(auth))) return true;
  const email = normalizeEmail(auth.email);
  if (
    auth.uid !== memberUid ||
    !email ||
    newMember.uid !== auth.uid ||
    newMember.clubId !== club.id ||
    normalizeEmail(newMember.email) !== email
  ) {
    return false;
  }

  const nowMs = options.nowMs ?? Date.now();
  if (options.actorUser && options.actorUser.clubSwitchExempt !== true) {
    const changedAt = options.actorUser.homeClubChangedAt ?? options.actorUser.lastClubJoinedAt ?? null;
    if (!getHomeClubSwitchStatus(changedAt, nowMs).allowed) {
      return false;
    }
  }

  const isSubscribed = options.actorUser ? options.actorUser.isSubscribed === true : true;

  if (club.id === LIMITLESS_BOXING_CLUB_ID) {
    return (
      (options.actorUser ? isSubscribed : false) ||
      hasOwnerInvite(auth, LIMITLESS_BOXING_CLUB_ID, invites, nowMs) ||
      hasAcceptedLimitlessCodeInvite(auth, newMember.inviteCode, invites)
    );
  }

  // Non-Limitless clubs ALWAYS require active subscription AND owner invite
  return isSubscribed && hasOwnerInvite(auth, club.id, invites, nowMs);
}

export function canUpdateClubMember(
  auth: RuleAuthContext | null,
  club: FirestoreClubDoc | null,
  memberUid: string,
  existingMember: Pick<FirestoreClubMemberDoc, 'uid' | 'clubId' | 'email'> | null,
  nextMember: Pick<FirestoreClubMemberDoc, 'uid' | 'clubId' | 'email'>,
  invites: readonly FirestoreInviteDoc[],
): boolean {
  if (!auth || !club || !existingMember || !isClubDataActive(club)) return false;
  if (isClubOwner(club, actorToUserLike(auth))) return true;
  const email = normalizeEmail(auth.email);
  const hasActiveOrAcceptedInvite = Boolean(
    email &&
      invites.some(
        (inv) =>
          inv.clubId === club.id &&
          normalizeEmail(inv.id) === email &&
          normalizeEmail(inv.email) === email &&
          (inv.status === 'pending' || inv.status === 'accepted'),
      ),
  );
  return Boolean(
    auth.uid === memberUid &&
      hasActiveOrAcceptedInvite &&
      nextMember.uid === existingMember.uid &&
      nextMember.clubId === existingMember.clubId &&
      normalizeEmail(nextMember.email) === normalizeEmail(existingMember.email),
  );
}

export function canDeleteClubMember(
  auth: RuleAuthContext | null,
  club: FirestoreClubDoc | null,
  memberUid: string,
  admins: readonly FirestoreAdminDoc[] = [],
): boolean {
  if (!auth || !club) return false;
  return (
    auth.uid === memberUid ||
    isClubOwner(club, actorToUserLike(auth)) ||
    isRoundOneAdmin(auth, admins)
  );
}
