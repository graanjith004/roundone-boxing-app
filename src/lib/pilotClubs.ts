import { PILOT_MAX_CLUBS, PILOT_MAX_STUDENTS_PER_CLUB } from '../config/pilot';

export const CLUB_PENDING_MESSAGE = 'Waiting for RoundOne to approve your club.';
export const CLUB_PENDING_JOIN_MESSAGE = 'This club is waiting for RoundOne to approve it.';
export const CLUB_NOT_OPEN_MESSAGE = 'This club is not open for new members.';
export const PILOT_CLUB_FULL_MESSAGE = 'This club is full.';
export const PILOT_CLUB_CAP_MESSAGE = `All ${PILOT_MAX_CLUBS} pilot club places are taken.`;
export const VERIFIED_BADGE_TEXT = 'Verified by RoundOne';

export interface PilotClubLike {
  id?: string;
  status?: string | null;
  pilotApproved?: boolean | null;
  verified?: boolean | null;
  studentCount?: number | null;
}

/** An approved pilot club: approved by an admin and switched on. */
export function isPilotApprovedClub(club: PilotClubLike | null | undefined): boolean {
  return Boolean(club && club.status === 'active' && club.pilotApproved === true);
}

export function isClubPending(club: PilotClubLike | null | undefined): boolean {
  return club?.status === 'pending';
}

export function isClubVerified(club: PilotClubLike | null | undefined): boolean {
  return Boolean(club && club.verified === true && club.status !== 'rejected');
}

export function isClubFull(club: PilotClubLike | null | undefined): boolean {
  const count = typeof club?.studentCount === 'number' ? club.studentCount : 0;
  return count >= PILOT_MAX_STUDENTS_PER_CLUB;
}

export function countApprovedPilotClubs(clubs: readonly PilotClubLike[]): number {
  return clubs.filter((c) => c.pilotApproved === true && c.status !== 'rejected').length;
}

export function canApproveAnotherClub(approvedCount: number): boolean {
  return approvedCount < PILOT_MAX_CLUBS;
}

/** Why a student cannot join this club right now, or null when one tap will work. */
export function getJoinBlockReason(club: PilotClubLike | null | undefined): string | null {
  if (!club) return CLUB_NOT_OPEN_MESSAGE;
  if (club.status === 'pending') return CLUB_PENDING_JOIN_MESSAGE;
  if (club.status === 'rejected' || club.status === 'disabled') return CLUB_NOT_OPEN_MESSAGE;
  if (!isPilotApprovedClub(club)) return CLUB_NOT_OPEN_MESSAGE;
  if (isClubFull(club)) return PILOT_CLUB_FULL_MESSAGE;
  return null;
}
