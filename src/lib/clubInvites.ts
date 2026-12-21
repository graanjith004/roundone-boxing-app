import { MS_PER_DAY } from './plan';

export const HOME_CLUB_SWITCH_COOLDOWN_DAYS = 30;
export const INVITE_EXPIRY_DAYS = 14;
export const MIN_INVITE_CODE_LENGTH = 20;
export const INVALID_INVITE_MESSAGE =
  'This invite link is no longer valid. Ask your coach for a new one.';

export interface HomeClubSwitchStatus {
  allowed: boolean;
  nextAllowedAt: string | null;
  daysRemaining: number;
}

const INVITE_CODE_ALPHABET =
  'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

/**
 * Normalizes a phone number string to E.164 format (e.g. +919876543210).
 * Returns null if the number is invalid.
 */
export function normalizePhoneToE164(
  rawPhone: string | null | undefined,
  defaultCountryCode: string = '+91',
): string | null {
  if (!rawPhone) return null;
  const trimmed = rawPhone.trim();
  if (!trimmed) return null;

  // Strip common formatting separators (spaces, dashes, parens, dots)
  let compact = trimmed.replace(/[\s\-().]/g, '');
  if (!compact) return null;

  // Convert international 00 prefix to +
  if (compact.startsWith('00')) {
    compact = `+${compact.slice(2)}`;
  }

  // Reject any unexpected characters
  if (!/^\+?\d+$/.test(compact)) {
    return null;
  }

  if (compact.startsWith('+')) {
    return /^\+[1-9]\d{7,14}$/.test(compact) ? compact : null;
  }

  const cleanDefault = defaultCountryCode.trim().startsWith('+')
    ? defaultCountryCode.trim()
    : `+${defaultCountryCode.trim().replace(/^\+/, '')}`;
  const defaultDigits = cleanDefault.replace(/\D/g, '');

  // Strip a single leading 0 on 11-digit local mobile numbers (e.g. 09876543210 -> 9876543210)
  if (compact.length === 11 && compact.startsWith('0')) {
    compact = compact.slice(1);
  }

  // 10-digit local mobile number -> prepend default country code (e.g. +91)
  if (compact.length === 10 && /^[1-9]\d{9}$/.test(compact)) {
    const candidate = `+${defaultDigits}${compact}`;
    return /^\+[1-9]\d{7,14}$/.test(candidate) ? candidate : null;
  }

  // Country code already included without leading + (e.g. 919876543210)
  if (
    defaultDigits &&
    compact.startsWith(defaultDigits) &&
    compact.length === defaultDigits.length + 10
  ) {
    const candidate = `+${compact}`;
    return /^\+[1-9]\d{7,14}$/.test(candidate) ? candidate : null;
  }

  return null;
}

/**
 * Generates a cryptographically random URL-safe invite code of at least 20 characters.
 */
export function generateInviteCode(length: number = 24): string {
  const targetLen = Math.max(MIN_INVITE_CODE_LENGTH, Math.floor(length));
  const bytes = new Uint8Array(targetLen);
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < targetLen; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let code = '';
  for (let i = 0; i < targetLen; i += 1) {
    code += INVITE_CODE_ALPHABET[bytes[i] % INVITE_CODE_ALPHABET.length];
  }
  return code;
}

export function buildInviteLink(appUrl: string, clubId: string, code: string): string {
  const cleanBase = appUrl.replace(/\/+$/, '');
  return `${cleanBase}/join?club=${encodeURIComponent(clubId)}&code=${encodeURIComponent(code)}`;
}

/** One-tap club join link for QR codes and direct sharing (Part 6). */
export function buildClubJoinLink(appUrl: string, clubId: string): string {
  const cleanBase = appUrl.replace(/\/+$/, '');
  return `${cleanBase}/join?club=${encodeURIComponent(clubId)}`;
}

export function buildInviteMessage(clubName: string, inviteLink: string): string {
  return `You're invited to join ${clubName} on RoundOne AI! Open this link to join: ${inviteLink}`;
}

export function buildWhatsAppInviteUrl(e164Phone: string, message: string): string {
  const digitsOnly = e164Phone.replace(/\D/g, '');
  return `https://wa.me/${digitsOnly}?text=${encodeURIComponent(message)}`;
}

export function buildMailtoInviteUrl(
  email: string,
  message: string,
  clubName: string = 'Limitless Boxing',
): string {
  const cleanEmail = email.trim().toLowerCase();
  const subject = `Join ${clubName} on RoundOne AI`;
  return `mailto:${encodeURIComponent(cleanEmail)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`;
}

export function parseJoinInviteFromLocation(
  pathname: string,
  search: string,
): { clubId: string; code: string } | null {
  const params = new URLSearchParams(search);
  const clubId = (params.get('club') ?? '').trim();
  const code = (params.get('code') ?? '').trim();
  if (!clubId || !code) return null;
  if (pathname && !pathname.endsWith('/join') && pathname !== '/join' && pathname !== '/') {
    // Allow either /join?club=...&code=... or base-path/join?club=...&code=...
    if (!pathname.includes('/join')) return null;
  }
  return { clubId, code };
}

/**
 * Computes whether a user is allowed to leave or switch their home club (once every 30 days).
 */
export function getHomeClubSwitchStatus(
  homeClubChangedAt: string | null | undefined,
  nowMs: number = Date.now(),
): HomeClubSwitchStatus {
  if (!homeClubChangedAt) {
    return { allowed: true, nextAllowedAt: null, daysRemaining: 0 };
  }
  const changedMs = Date.parse(homeClubChangedAt);
  if (Number.isNaN(changedMs)) {
    return { allowed: true, nextAllowedAt: null, daysRemaining: 0 };
  }
  const nextAllowedMs = changedMs + HOME_CLUB_SWITCH_COOLDOWN_DAYS * MS_PER_DAY;
  if (nowMs >= nextAllowedMs) {
    return { allowed: true, nextAllowedAt: null, daysRemaining: 0 };
  }
  const daysRemaining = Math.max(1, Math.ceil((nextAllowedMs - nowMs) / MS_PER_DAY));
  return {
    allowed: false,
    nextAllowedAt: new Date(nextAllowedMs).toISOString(),
    daysRemaining,
  };
}

export function formatShortUtcDate(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return iso;
  return new Date(ms).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}
