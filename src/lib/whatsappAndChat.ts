import {
  CHAT_REDACTED_CONTACT_PLACEHOLDER,
  GYM_JOIN_DISCOUNT_MAX_PERCENT,
  GYM_JOIN_DISCOUNT_MIN_PERCENT,
} from '../config/marketplace';

export function buildClubWhatsAppInviteUrl(clubName: string, inviteLink: string): string {
  const message = `Join ${clubName} on RoundOne Boxing! Tap this link to join: ${inviteLink}`;
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

export function validateGymJoinDiscountPercent(
  percent: number,
): { ok: true; value: number } | { ok: false; error: string } {
  const rounded = Math.round(Number(percent));
  if (
    !Number.isFinite(rounded) ||
    rounded < GYM_JOIN_DISCOUNT_MIN_PERCENT ||
    rounded > GYM_JOIN_DISCOUNT_MAX_PERCENT
  ) {
    return {
      ok: false,
      error: `First-month discount must be between ${GYM_JOIN_DISCOUNT_MIN_PERCENT}% and ${GYM_JOIN_DISCOUNT_MAX_PERCENT}%.`,
    };
  }
  return { ok: true, value: rounded };
}

export function getGymJoinCommitmentStatement(discountPercent: number): string {
  return `Students who find me on RoundOne and join my club with their RoundOne code get at least ${discountPercent}% off their first month.`;
}

export interface GymJoinCodeDoc {
  code: string;
  clubId: string;
  coachUid: string;
  studentUid: string;
  studentName: string;
  discountPercent: number;
  status: 'issued' | 'used';
  usedAt?: string | null;
  createdAt: string;
}

export function generateGymJoinCode(clubId: string, studentUid: string): string {
  const prefix = clubId.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4) || 'CLUB';
  const suffix =
    (studentUid.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4) || 'BOXR') +
    Math.floor(1000 + Math.random() * 9000);
  return `R1-${prefix}-${suffix}`;
}

export function buildChatThreadId(coachUid: string, studentUid: string): string {
  return `${coachUid.trim()}__${studentUid.trim()}`;
}

const EMAIL_PATTERN = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const PHONE_PATTERN = /(?:\+?\d[\d\s\-().]{6,}\d)/g;

/**
 * Hides phone numbers and email addresses typed in chat until the student has a
 * confirmed booking or joined the club with a RoundOne gym join code.
 */
export function sanitizeChatMessageText(text: string, contactUnlocked: boolean): string {
  if (contactUnlocked) return text;
  return text
    .replace(EMAIL_PATTERN, CHAT_REDACTED_CONTACT_PLACEHOLDER)
    .replace(PHONE_PATTERN, CHAT_REDACTED_CONTACT_PLACEHOLDER);
}

export interface ChatMessageDoc {
  id: string;
  threadId: string;
  coachUid: string;
  studentUid: string;
  senderUid: string;
  text: string;
  reported?: boolean;
  reportedByUid?: string | null;
  createdAt: string;
}
