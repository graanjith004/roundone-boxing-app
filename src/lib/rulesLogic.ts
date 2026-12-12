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

function actorToUserLike(auth: RuleAuthContext | null): Pick<FirestoreUserDoc, 'uid' | 'email'> | null {
  if (!auth) return null;
  return { uid: auth.uid, email: normalizeEmail(auth.email) };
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
  const email = normalizeEmail(auth.email);
  return Boolean(email && invites.some((inv) => inv.email === email));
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
