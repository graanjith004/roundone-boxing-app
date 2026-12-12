import { LIMITLESS_BOXING_CLUB_ID } from '../data/clubs';
import {
  FirestoreClubDoc,
  FirestoreClubMemberDoc,
  FirestoreInviteDoc,
  FirestoreSessionSummaryDoc,
  FirestoreUserDoc,
  isClubOwner,
  normalizeEmail,
} from './firestoreStore';

export interface RuleAuthContext {
  uid: string;
  email?: string | null;
}

export const LIMITLESS_RULE_OWNER_EMAILS: readonly string[] = [];

function actorToUserLike(auth: RuleAuthContext | null): Pick<FirestoreUserDoc, 'uid' | 'email'> | null {
  if (!auth) return null;
  return { uid: auth.uid, email: normalizeEmail(auth.email) };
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

export function hasOwnerInvite(
  auth: RuleAuthContext | null,
  clubId: string,
  invites: readonly FirestoreInviteDoc[],
): boolean {
  if (!auth) return false;
  const email = normalizeEmail(auth.email);
  if (!email) return false;
  return invites.some(
    (inv) =>
      inv.clubId === clubId &&
      normalizeEmail(inv.id) === email &&
      normalizeEmail(inv.email) === email,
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
): boolean {
  if (!auth) return false;
  if (auth.uid === session.uid) return true;
  if (!targetUser || targetUser.coachShareConsent !== true) return false;
  if (!session.clubId || !club || club.id !== session.clubId) return false;
  return isClubOwner(club, actorToUserLike(auth));
}

export function canReadClub(
  auth: RuleAuthContext | null,
  club: FirestoreClubDoc,
  members: readonly FirestoreClubMemberDoc[],
  invites: readonly FirestoreInviteDoc[],
): boolean {
  if (!auth) return false;
  if (club.id === LIMITLESS_BOXING_CLUB_ID) return true;
  if (isClubOwner(club, actorToUserLike(auth))) return true;
  if (members.some((m) => m.uid === auth.uid)) return true;
  return hasOwnerInvite(auth, club.id, invites);
}

export function canCreateClub(
  auth: RuleAuthContext | null,
  clubId: string,
  requestData: Pick<FirestoreClubDoc, 'ownerUid'> & Partial<Pick<FirestoreClubDoc, 'ownerEmails'>>,
  limitlessOwnerEmails: readonly string[] = LIMITLESS_RULE_OWNER_EMAILS,
): boolean {
  if (!auth) return false;
  if (clubId === LIMITLESS_BOXING_CLUB_ID) {
    return isLimitlessRuleOwner(auth, limitlessOwnerEmails);
  }
  return requestData.ownerUid === auth.uid;
}

export function canWriteClub(
  auth: RuleAuthContext | null,
  club: FirestoreClubDoc,
): boolean {
  return Boolean(auth && isClubOwner(club, actorToUserLike(auth)));
}

export function canWriteClubVideoOrInvite(
  auth: RuleAuthContext | null,
  club: FirestoreClubDoc,
): boolean {
  return canWriteClub(auth, club);
}

export function canCreateClubInvite(
  auth: RuleAuthContext | null,
  club: FirestoreClubDoc | null,
): boolean {
  return Boolean(auth && club && isClubOwner(club, actorToUserLike(auth)));
}

export function canUpdateClubInvite(
  auth: RuleAuthContext | null,
  club: FirestoreClubDoc | null,
  inviteId: string,
  existingInvite: FirestoreInviteDoc | null,
  nextInvite: FirestoreInviteDoc,
): boolean {
  if (!auth || !club || !existingInvite) return false;
  if (isClubOwner(club, actorToUserLike(auth))) return true;
  const email = normalizeEmail(auth.email);
  if (!email) return false;
  if (inviteId !== email) return false;
  if (normalizeEmail(existingInvite.email) !== email) return false;
  if (existingInvite.status !== 'pending' || nextInvite.status !== 'accepted') return false;
  return (
    nextInvite.id === existingInvite.id &&
    nextInvite.clubId === existingInvite.clubId &&
    nextInvite.email === existingInvite.email &&
    nextInvite.invitedByUid === existingInvite.invitedByUid &&
    nextInvite.createdAt === existingInvite.createdAt
  );
}

export function canDeleteClubInvite(
  auth: RuleAuthContext | null,
  club: FirestoreClubDoc | null,
): boolean {
  return Boolean(auth && club && isClubOwner(club, actorToUserLike(auth)));
}

export function canCreateClubMember(
  auth: RuleAuthContext | null,
  club: FirestoreClubDoc | null,
  memberUid: string,
  newMember: Pick<FirestoreClubMemberDoc, 'uid' | 'clubId' | 'email'>,
  invites: readonly FirestoreInviteDoc[],
): boolean {
  if (!auth || !club) return false;
  if (isClubOwner(club, actorToUserLike(auth))) return true;
  const email = normalizeEmail(auth.email);
  return Boolean(
    auth.uid === memberUid &&
      email &&
      hasOwnerInvite(auth, club.id, invites) &&
      newMember.uid === auth.uid &&
      newMember.clubId === club.id &&
      normalizeEmail(newMember.email) === email,
  );
}

export function canUpdateClubMember(
  auth: RuleAuthContext | null,
  club: FirestoreClubDoc | null,
  memberUid: string,
  existingMember: Pick<FirestoreClubMemberDoc, 'uid' | 'clubId' | 'email'> | null,
  nextMember: Pick<FirestoreClubMemberDoc, 'uid' | 'clubId' | 'email'>,
  invites: readonly FirestoreInviteDoc[],
): boolean {
  if (!auth || !club || !existingMember) return false;
  if (isClubOwner(club, actorToUserLike(auth))) return true;
  return Boolean(
    auth.uid === memberUid &&
      hasOwnerInvite(auth, club.id, invites) &&
      nextMember.uid === existingMember.uid &&
      nextMember.clubId === existingMember.clubId &&
      normalizeEmail(nextMember.email) === normalizeEmail(existingMember.email),
  );
}

export function canDeleteClubMember(
  auth: RuleAuthContext | null,
  club: FirestoreClubDoc | null,
  memberUid: string,
): boolean {
  if (!auth || !club) return false;
  return auth.uid === memberUid || isClubOwner(club, actorToUserLike(auth));
}
