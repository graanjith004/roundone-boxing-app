/** Pure helpers for Part 4: Club page (image links, Maps link, WhatsApp contact, bio, batches). */
import type { ClubBatch } from './firestoreStore';

export const MAX_CLUB_BIO_CHARS = 500;

export function sanitizeClubBio(raw: string | null | undefined): string | null {
  const trimmed = (raw ?? '').trim().slice(0, MAX_CLUB_BIO_CHARS);
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Normalizes a safe https image link (direct URL, Google Drive share link, or Google Photos link).
 * Returns null for empty or unsafe schemes (e.g. javascript:, data:).
 */
export function normalizeImageLink(raw: string | null | undefined): string | null {
  const s = (raw ?? '').trim();
  if (!s) return null;
  let url: URL;
  try {
    url = new URL(s);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;

  // Convert Google Drive /file/d/<id>/view links to direct uc?export=view image URL
  if (url.hostname === 'drive.google.com') {
    const fileMatch = url.pathname.match(/\/file\/d\/([^/]+)/);
    if (fileMatch?.[1]) {
      return `https://drive.google.com/uc?export=view&id=${encodeURIComponent(fileMatch[1])}`;
    }
    const idParam = url.searchParams.get('id');
    if (idParam) {
      return `https://drive.google.com/uc?export=view&id=${encodeURIComponent(idParam)}`;
    }
  }
  return url.toString();
}

/** Builds a safe "Open in Google Maps" URL from a pasted Maps URL or street address. */
export function buildGoogleMapsUrl(
  mapsUrl: string | null | undefined,
  address: string | null | undefined,
  clubName?: string,
): string | null {
  const pasted = (mapsUrl ?? '').trim();
  if (pasted) {
    try {
      const u = new URL(pasted);
      if (u.protocol === 'https:' || u.protocol === 'http:') return u.toString();
    } catch {
      // fall through to address query
    }
  }
  const addr = (address ?? '').trim();
  if (!addr) return null;
  const query = clubName ? `${clubName}, ${addr}` : addr;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

/** Builds a WhatsApp wa.me contact link if enabled and phone number has digits. */
export function buildClubWhatsAppUrl(
  enabled: boolean | undefined,
  phone: string | null | undefined,
  clubName: string,
): string | null {
  if (!enabled) return null;
  const digits = (phone ?? '').replace(/\D/g, '');
  if (digits.length < 10) return null;
  const normalized = digits.length === 10 ? `91${digits}` : digits;
  const text = `Hi! I found ${clubName} on RoundOne and would like to know more.`;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`;
}

export function normalizeClubBatches(batches: readonly ClubBatch[] | undefined): ClubBatch[] {
  if (!Array.isArray(batches)) return [];
  return batches
    .map((b) => ({
      days: (b.days ?? '').trim().slice(0, 60),
      from: (b.from ?? '').trim().slice(0, 20),
      to: (b.to ?? '').trim().slice(0, 20),
    }))
    .filter((b) => b.days.length > 0 && (b.from.length > 0 || b.to.length > 0));
}
