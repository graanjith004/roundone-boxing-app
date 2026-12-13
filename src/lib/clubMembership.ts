import {
  BOXING_CLUBS,
  BoxingClub,
  ClubSpecialty,
  getClubById,
  normalizeClubId,
  normalizeMoveId,
  normalizePlanId,
} from '../data/clubs';

export interface ClubStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

export interface ClubMembership {
  clubId: string;
  planId: string;
  planName: string;
  priceInr: number;
  memberId: string;
  joinedAt: string;
  status: 'active';
}

export interface ClubFilterOptions {
  query?: string;
  area?: string;
  specialty?: ClubSpecialty | 'all';
  maxFeeInr?: number | null;
}

export const CLUB_MEMBERSHIP_STORAGE_KEY = 'roundone_club_membership_v1';
export const CLUB_VIDEOS_DONE_STORAGE_KEY = 'roundone_club_videos_done_v1';
export const CLUB_MEMBERSHIP_CHANGED_EVENT = 'roundone:club-membership-changed';

const memoryStore = new Map<string, string>();

const memoryStorage: ClubStorageLike = {
  getItem: (key) => (memoryStore.has(key) ? (memoryStore.get(key) ?? null) : null),
  setItem: (key, value) => {
    memoryStore.set(key, value);
  },
  removeItem: (key) => {
    memoryStore.delete(key);
  },
};

export function clearClubMemoryFallback(): void {
  memoryStore.clear();
}

function getStorage(storage?: ClubStorageLike | null): ClubStorageLike {
  if (storage) return storage;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Fall back to memory storage
  }
  return memoryStorage;
}

function notifyMembershipChanged(): void {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new Event(CLUB_MEMBERSHIP_CHANGED_EVENT));
  }
}

function sanitizeMembership(raw: unknown, clubs?: readonly BoxingClub[]): ClubMembership | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.clubId !== 'string' || !obj.clubId) return null;
  if (typeof obj.planId !== 'string' || !obj.planId) return null;

  const clubId = normalizeClubId(obj.clubId) ?? obj.clubId;
  const planId = normalizePlanId(obj.planId);

  const club =
    clubs?.find((c) => c.id === clubId) ??
    getClubById(clubId) ??
    null;

  // Support coach-created custom clubs even if not in the static built-in list
  const plan = club?.membershipPlans.find((p) => p.id === planId) ?? club?.membershipPlans[0];
  if (!club && (typeof obj.planName !== 'string' || !obj.planName)) return null;

  return {
    clubId,
    planId: plan?.id ?? planId,
    planName: typeof obj.planName === 'string' && obj.planName ? obj.planName : (plan?.name ?? 'Club Membership'),
    priceInr:
      typeof obj.priceInr === 'number' && Number.isFinite(obj.priceInr)
        ? obj.priceInr
        : (plan?.priceInr ?? 1800),
    memberId:
      typeof obj.memberId === 'string' && obj.memberId.length > 0
        ? obj.memberId
        : `R1-${clubId.toUpperCase()}-104`,
    joinedAt:
      typeof obj.joinedAt === 'string' && obj.joinedAt.length > 0
        ? obj.joinedAt
        : new Date().toISOString(),
    status: 'active',
  };
}

export function loadClubMembership(storage?: ClubStorageLike | null): ClubMembership | null {
  const store = getStorage(storage);
  try {
    const raw = store.getItem(CLUB_MEMBERSHIP_STORAGE_KEY);
    if (!raw) return null;
    return sanitizeMembership(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function joinClub(
  clubId: string,
  planId?: string,
  storage?: ClubStorageLike | null,
  now: Date = new Date(),
  resolvedClub?: BoxingClub | null,
): ClubMembership | null {
  const normalizedClubId = normalizeClubId(clubId) ?? clubId;
  const normalizedPlanId = planId ? normalizePlanId(planId) : undefined;
  const club = resolvedClub ?? getClubById(normalizedClubId);
  if (!club || club.status === 'disabled') return null;
  const plan =
    (normalizedPlanId ? club.membershipPlans.find((p) => p.id === normalizedPlanId) : undefined) ??
    club.membershipPlans.find((p) => p.recommended) ??
    club.membershipPlans[0];
  if (!plan) return null;

  const code = club.name
    .split(/\s+/)
    .map((w) => w[0] ?? '')
    .join('')
    .toUpperCase()
    .slice(0, 3);
  const membership: ClubMembership = {
    clubId: club.id,
    planId: plan.id,
    planName: plan.name,
    priceInr: plan.priceInr,
    memberId: `R1-${code}-${String(now.getTime()).slice(-4)}`,
    joinedAt: now.toISOString(),
    status: 'active',
  };

  const store = getStorage(storage);
  try {
    store.setItem(CLUB_MEMBERSHIP_STORAGE_KEY, JSON.stringify(membership));
  } catch {
    memoryStorage.setItem(CLUB_MEMBERSHIP_STORAGE_KEY, JSON.stringify(membership));
  }
  notifyMembershipChanged();
  return membership;
}

export function leaveClub(storage?: ClubStorageLike | null): void {
  const store = getStorage(storage);
  try {
    if (store.removeItem) {
      store.removeItem(CLUB_MEMBERSHIP_STORAGE_KEY);
    } else {
      store.setItem(CLUB_MEMBERSHIP_STORAGE_KEY, '');
    }
  } catch {
    memoryStorage.removeItem?.(CLUB_MEMBERSHIP_STORAGE_KEY);
  }
  notifyMembershipChanged();
}

export function loadCompletedClubVideos(storage?: ClubStorageLike | null): string[] {
  const store = getStorage(storage);
  try {
    const raw = store.getItem(CLUB_VIDEOS_DONE_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return Array.from(
      new Set(
        parsed
          .filter((v): v is string => typeof v === 'string' && v.length > 0)
          .map((v) => normalizeMoveId(v)),
      ),
    );
  } catch {
    return [];
  }
}

export function markClubVideoCompleted(
  videoId: string,
  storage?: ClubStorageLike | null,
): string[] {
  const normalizedId = normalizeMoveId(videoId);
  const existing = loadCompletedClubVideos(storage);
  if (existing.includes(normalizedId)) return existing;
  const updated = [...existing, normalizedId];
  const store = getStorage(storage);
  try {
    store.setItem(CLUB_VIDEOS_DONE_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    memoryStorage.setItem(CLUB_VIDEOS_DONE_STORAGE_KEY, JSON.stringify(updated));
  }
  return updated;
}

export function filterClubs(
  options: ClubFilterOptions = {},
  clubs: readonly BoxingClub[] = BOXING_CLUBS,
): BoxingClub[] {
  const q = (options.query ?? '').trim().toLowerCase();
  const area = (options.area ?? 'all').trim().toLowerCase();
  const specialty = options.specialty ?? 'all';
  const maxFee = typeof options.maxFeeInr === 'number' ? options.maxFeeInr : null;

  return clubs
    .filter((club) => {
      if (club.status === 'disabled') {
        return false;
      }
      if (area && area !== 'all' && club.area.toLowerCase() !== area) {
        return false;
      }
      if (specialty !== 'all' && !club.specialties.includes(specialty)) {
        return false;
      }
      if (maxFee !== null && club.monthlyFeeInr > maxFee) {
        return false;
      }
      if (q.length > 0) {
        const haystack = [
          club.name,
          club.area,
          club.city,
          club.tagline,
          ...club.specialties,
          ...club.coaches.map((c) => c.name),
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      }
      return true;
    })
    .sort((a, b) => a.distanceKm - b.distanceKm);
}
