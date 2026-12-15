import { LIMITLESS_BOXING_CLUB_ID } from '../data/clubs';
import { CLUB_PLAN_MAX_STUDENTS } from '../config/pricing';
import {
  CLUB_CREATION_COOLDOWN_MS,
  FirestoreAdminDoc,
  FirestoreClaimCodeDoc,
  FirestoreClubDoc,
  FirestoreClubMemberDoc,
  FirestoreInviteDoc,
  FirestoreSessionSummaryDoc,
  FirestoreUserDoc,
  MAX_OWNED_CLUBS_PER_USER,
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

export function clubHasStudentCapacity(
  club: Pick<FirestoreClubDoc, 'studentCount'> | null | undefined,
  currentStudentCount?: number,
): boolean {
  if (!club) return false;
  const stored =
    typeof club.studentCount === 'number' && Number.isFinite(club.studentCount)
      ? Math.max(0, Math.floor(club.studentCount))
      : 0;
  const effective =
    typeof currentStudentCount === 'number' && Number.isFinite(currentStudentCount)
      ? Math.max(stored, Math.floor(currentStudentCount))
      : stored;
  return effective < CLUB_PLAN_MAX_STUDENTS;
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

export function isClaimCodeUnexpired(
  claim: Pick<FirestoreClaimCodeDoc, 'expiresAtMs'>,
  nowMs: number = Date.now(),
): boolean {
  return Number.isFinite(claim.expiresAtMs) && nowMs < claim.expiresAtMs;
}

export function canCreateClaimCode(
  auth: RuleAuthContext | null,
  admins: readonly FirestoreAdminDoc[] = [],
): boolean {
  return isRoundOneAdmin(auth, admins);
}

export function canRedeemClaimCode(
  auth: RuleAuthContext | null,
  existingClaim: FirestoreClaimCodeDoc | null,
  nextClaim: FirestoreClaimCodeDoc,
  admins: readonly FirestoreAdminDoc[] = [],
  nowMs: number = Date.now(),
): boolean {
  if (!auth || !existingClaim) return false;
  if (isRoundOneAdmin(auth, admins)) return true;
  if (existingClaim.status !== 'pending') return false;
  if (!isClaimCodeUnexpired(existingClaim, nowMs)) return false;
  if (nextClaim.status !== 'used' || nextClaim.usedByUid !== auth.uid) return false;
  return (
    nextClaim.code === existingClaim.code &&
    nextClaim.clubId === existingClaim.clubId &&
    nextClaim.clubName === existingClaim.clubName &&
    nextClaim.createdByUid === existingClaim.createdByUid &&
    nextClaim.createdAt === existingClaim.createdAt &&
    nextClaim.expiresAt === existingClaim.expiresAt &&
    nextClaim.expiresAtMs === existingClaim.expiresAtMs
  );
}

export function canReadInviteCollectionGroup(
  auth: RuleAuthContext | null,
  invite: Pick<FirestoreInviteDoc, 'email'>,
): boolean {
  if (!auth) return false;
  const email = normalizeEmail(auth.email);
  return Boolean(email && normalizeEmail(invite.email) === email);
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
      (normalizeEmail(inv.id) === email || normalizeEmail(inv.email) === email) &&
      normalizeEmail(inv.email) === email &&
      inv.status === 'pending' &&
      isInviteUnexpired(inv, nowMs),
  );
}

export function hasAcceptedCodeInvite(
  auth: RuleAuthContext | null,
  clubId: string | null | undefined,
  inviteCode: string | null | undefined,
  invites: readonly FirestoreInviteDoc[],
): boolean {
  if (!auth || !clubId || !inviteCode || inviteCode.length < MIN_INVITE_CODE_LENGTH) return false;
  return invites.some(
    (inv) =>
      inv.clubId === clubId &&
      (inv.id === inviteCode || inv.code === inviteCode) &&
      inv.status === 'accepted' &&
      inv.acceptedByUid === auth.uid,
  );
}

/** Backwards-compatible alias for Limitless code invite checks. */
export function hasAcceptedLimitlessCodeInvite(
  auth: RuleAuthContext | null,
  inviteCode: string | null | undefined,
  invites: readonly FirestoreInviteDoc[],
): boolean {
  return hasAcceptedCodeInvite(auth, LIMITLESS_BOXING_CLUB_ID, inviteCode, invites);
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

  if (nextUser.ownedClubIds && nextUser.ownedClubIds.length > MAX_OWNED_CLUBS_PER_USER) {
    return false;
  }

  const createdTimestampChanged =
    nextUser.lastClubCreatedAtMs !== undefined &&
    nextUser.lastClubCreatedAtMs !== null &&
    nextUser.lastClubCreatedAtMs !== existingUser.lastClubCreatedAtMs;
  if (
    createdTimestampChanged &&
    typeof existingUser.lastClubCreatedAtMs === 'number' &&
    nowMs < existingUser.lastClubCreatedAtMs + CLUB_CREATION_COOLDOWN_MS
  ) {
    return false;
  }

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
  // Becoming or acting as a coach is allowed even during a 30-day home-club cooldown
  if (!isCoach && changingClub && existingUser.clubSwitchExempt !== true) {
    const changedAt = existingUser.homeClubChangedAt ?? existingUser.lastClubJoinedAt ?? null;
    if (!getHomeClubSwitchStatus(changedAt, nowMs).allowed) {
      return false;
    }
  }

  const joiningNewClub = changingClub && nextUser.primaryClubId !== null;
  if (joiningNewClub && !isCoach) {
    const subscribed = nextUser.isSubscribed === true;
    const hasClubInvite =
      hasOwnerInvite(auth, nextUser.primaryClubId!, invites, nowMs) ||
      hasAcceptedCodeInvite(auth, nextUser.primaryClubId, nextUser.joinedInviteCode, invites);
    if (!subscribed && !hasClubInvite) {
      return false;
    }
  }

  return true;
}

export function canOwnerOrAdminClearPrimaryClub(
  auth: RuleAuthContext | null,
  targetUser: FirestoreUserDoc,
  nextUser: FirestoreUserDoc,
  club: FirestoreClubDoc | null,
  admins: readonly FirestoreAdminDoc[] = [],
): boolean {
  if (!auth) return false;
  if (nextUser.primaryClubId !== null) return false;
  if (nextUser.coachShareConsent !== undefined && nextUser.coachShareConsent !== null) return false;
  if (isRoundOneAdmin(auth, admins)) return true;
  return Boolean(
    targetUser.primaryClubId &&
      club &&
      club.id === targetUser.primaryClubId &&
      isClubOwner(club, actorToUserLike(auth)),
  );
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
    Partial<Pick<FirestoreClubDoc, 'ownerEmails' | 'status' | 'createdAtMs'>>,
  options: {
    admins?: readonly FirestoreAdminDoc[];
    actorUser?: Pick<FirestoreUserDoc, 'ownedClubIds' | 'lastClubCreatedAtMs'> | null;
    nowMs?: number;
  } = {},
): boolean {
  if (!auth) return false;
  if (clubId === LIMITLESS_BOXING_CLUB_ID) {
    return isRoundOneAdmin(auth, options.admins ?? []);
  }
  if (requestData.status && requestData.status !== 'active') return false;
  if (requestData.ownerUid !== auth.uid) return false;

  const email = normalizeEmail(auth.email);
  if (requestData.ownerEmails && requestData.ownerEmails.length > 0) {
    const normalized = requestData.ownerEmails.map(normalizeEmail);
    if (normalized.length !== 1 || !email || normalized[0] !== email) {
      return false;
    }
  }

  const nowMs = options.nowMs ?? Date.now();
  const actorUser = options.actorUser;
  if (actorUser) {
    if ((actorUser.ownedClubIds?.length ?? 0) >= MAX_OWNED_CLUBS_PER_USER) {
      return false;
    }
    if (
      typeof actorUser.lastClubCreatedAtMs === 'number' &&
      nowMs < actorUser.lastClubCreatedAtMs + CLUB_CREATION_COOLDOWN_MS
    ) {
      return false;
    }
  }

  return true;
}

export function canWriteClub(
  auth: RuleAuthContext | null,
  club: FirestoreClubDoc,
  nextClub?: Partial<
    Pick<
      FirestoreClubDoc,
      'status' | 'disabledBy' | 'disabledByUid' | 'ownerUid' | 'ownerEmails' | 'claimedWithCode'
    >
  >,
  admins: readonly FirestoreAdminDoc[] = [],
  options: { claimCode?: FirestoreClaimCodeDoc | null; nowMs?: number } = {},
): boolean {
  if (!auth) return false;
  if (isRoundOneAdmin(auth, admins)) return true;

  // One-time claim code redemption path
  if (nextClub?.claimedWithCode && options.claimCode) {
    const claim = options.claimCode;
    const nowMs = options.nowMs ?? Date.now();
    const email = normalizeEmail(auth.email);
    const validClaim =
      claim.code === nextClub.claimedWithCode &&
      claim.clubId === club.id &&
      claim.status === 'pending' &&
      isClaimCodeUnexpired(claim, nowMs);
    if (!validClaim) return false;
    const nextEmails = (nextClub.ownerEmails ?? club.ownerEmails).map(normalizeEmail);
    const prevEmails = club.ownerEmails.map(normalizeEmail);
    const preservesPrev = prevEmails.every((e) => nextEmails.includes(e));
    const addedOnlySelf =
      nextEmails.length === prevEmails.length ||
      (nextEmails.length === prevEmails.length + 1 && Boolean(email && nextEmails.includes(email)));
    const nextOwnerUid = nextClub.ownerUid ?? club.ownerUid;
    const isPlaceholder =
      !club.ownerUid || club.ownerUid === 'limitless-owner' || club.ownerUid.startsWith('owner:');
    const ownerUidOk =
      nextOwnerUid === club.ownerUid || (isPlaceholder && nextOwnerUid === auth.uid);
    return preservesPrev && addedOnlySelf && ownerUidOk;
  }

  if (!isClubOwner(club, actorToUserLike(auth))) return false;

  // Non-admins cannot change ownerUid on any club, and cannot change ownerEmails on Limitless Boxing
  if (nextClub?.ownerUid !== undefined && nextClub.ownerUid !== club.ownerUid) {
    return false;
  }
  if (club.id === LIMITLESS_BOXING_CLUB_ID && nextClub?.ownerEmails !== undefined) {
    const prevEmails = club.ownerEmails.map(normalizeEmail);
    const nextEmails = nextClub.ownerEmails.map(normalizeEmail);
    if (
      prevEmails.length !== nextEmails.length ||
      prevEmails.some((e, i) => nextEmails[i] !== e)
    ) {
      return false;
    }
  }

  if (isClubDataActive(club)) {
    if (!nextClub || !nextClub.status || nextClub.status === 'active') return true;
    return (
      nextClub.status === 'disabled' &&
      nextClub.disabledBy === 'owner' &&
      nextClub.disabledByUid === auth.uid
    );
  }

  // Disabled club: owner may re-enable ONLY if the owner disabled it (not if admin disabled it)
  return Boolean(club.disabledBy === 'owner' && nextClub && nextClub.status === 'active');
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
  const validCodeInvite =
    inviteId.length >= MIN_INVITE_CODE_LENGTH && existingInvite.code === inviteId;
  const validEmailInvite = Boolean(email && normalizeEmail(existingInvite.email) === email);

  // Any active club's invited student can accept without a personal subscription
  return validCodeInvite || validEmailInvite;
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
    currentStudentCount?: number;
    actorUser?: Pick<
      FirestoreUserDoc,
      'isSubscribed' | 'homeClubChangedAt' | 'homeClubChangedAtMs' | 'lastClubJoinedAt' | 'clubSwitchExempt'
    > | null;
  } = {},
): boolean {
  if (!auth || !club || !isClubDataActive(club)) return false;
  if (isClubOwner(club, actorToUserLike(auth))) {
    if (memberUid === auth.uid) return true;
    return clubHasStudentCapacity(club, options.currentStudentCount);
  }
  if (!clubHasStudentCapacity(club, options.currentStudentCount)) return false;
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

  const isSubscribed = options.actorUser ? options.actorUser.isSubscribed === true : false;

  // Any active club allows joining with an owner invite or accepted code invite without a personal subscription
  return (
    isSubscribed ||
    hasOwnerInvite(auth, club.id, invites, nowMs) ||
    hasAcceptedCodeInvite(auth, club.id, newMember.inviteCode, invites)
  );
}

export function canUpdateClubMember(
  auth: RuleAuthContext | null,
  club: FirestoreClubDoc | null,
  memberUid: string,
  existingMember: Pick<FirestoreClubMemberDoc, 'uid' | 'clubId' | 'email'> | null,
  nextMember: Pick<FirestoreClubMemberDoc, 'uid' | 'clubId' | 'email'>,
  invites: readonly FirestoreInviteDoc[] = [],
): boolean {
  if (!auth || !club || !existingMember || !isClubDataActive(club)) return false;
  if (isClubOwner(club, actorToUserLike(auth))) return true;
  const email = normalizeEmail(auth.email);
  const hasActiveOrAcceptedInvite = Boolean(
    invites.some(
      (inv) =>
        inv.clubId === club.id &&
        (inv.status === 'pending' || inv.status === 'accepted') &&
        ((email && (normalizeEmail(inv.id) === email || normalizeEmail(inv.email) === email)) ||
          inv.acceptedByUid === auth.uid),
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
