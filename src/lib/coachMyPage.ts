import { calculateBookingPrice } from './marketplaceBookings';
import type { CoachProfileDoc } from './coachProfile';

export const NOW_NOTE_MAX_CHARS = 120;
export const NOW_NOTE_TTL_DAYS = 60;
export const MAX_SHOWCASE_POSTS = 10;

export const MIN_SERVICE_PRICE_INR = 100;
export const MAX_SERVICE_PRICE_INR = 25000;
export const MIN_OFFER_DISCOUNT_PCT = 5;
export const MAX_OFFER_DISCOUNT_PCT = 50;

export const TRUST_LABEL_COACH = 'Added by coach';
export const TRUST_LABEL_VERIFIED = 'Checked by RoundOne';

export interface CoachNowNote {
  text: string;
  updatedAtIso: string;
}

export interface CoachShowcasePost {
  id: string;
  title: string;
  year: string;
  text: string;
  mediaUrl?: string;
  published: boolean;
  order: number;
}

export interface CoachServiceOffer {
  id: string;
  serviceIds: string[];
  discountPct: number;
  startDateIso: string;
  endDateIso: string;
  active: boolean;
}

export interface CoachOfferPricePreview {
  youGet: number;
  studentPays: number;
  roundOneFee: number;
  baseStudentPrice: number;
  appliedDiscountInr: number;
  appliedDiscountSource: 'coach_offer' | 'pro_first_session' | 'none';
  coachShareNotice: string;
}

const MS_PER_DAY = 86_400_000;

export function getTrustLabel(isAdminChecked: boolean): string {
  return isAdminChecked ? TRUST_LABEL_VERIFIED : TRUST_LABEL_COACH;
}

export function sanitizeNowNote(text: string, nowIso: string = new Date().toISOString()): CoachNowNote {
  return {
    text: text.trim().slice(0, NOW_NOTE_MAX_CHARS),
    updatedAtIso: nowIso,
  };
}

/** Hides "What I'm doing now" from students after 60 days. */
export function isNowNoteVisibleToStudents(
  note: CoachNowNote | null | undefined,
  nowMs: number = Date.now(),
): boolean {
  if (!note || !note.text.trim()) return false;
  const updatedMs = Date.parse(note.updatedAtIso);
  if (!Number.isFinite(updatedMs)) return false;
  return nowMs - updatedMs <= NOW_NOTE_TTL_DAYS * MS_PER_DAY;
}

export function addShowcasePost(
  posts: readonly CoachShowcasePost[],
  draft: Omit<CoachShowcasePost, 'id' | 'order'>,
): CoachShowcasePost[] {
  if (posts.length >= MAX_SHOWCASE_POSTS) return [...posts];
  const next: CoachShowcasePost = {
    ...draft,
    id: `post-${Date.now()}-${posts.length + 1}`,
    title: draft.title.trim().slice(0, 80),
    year: draft.year.trim().slice(0, 12),
    text: draft.text.trim().slice(0, 300),
    mediaUrl: draft.mediaUrl?.trim() || undefined,
    order: posts.length,
  };
  return [...posts, next];
}

export function reorderShowcasePost(
  posts: readonly CoachShowcasePost[],
  index: number,
  direction: -1 | 1,
): CoachShowcasePost[] {
  const target = index + direction;
  if (index < 0 || target < 0 || index >= posts.length || target >= posts.length) {
    return [...posts];
  }
  const copy = [...posts];
  const [moved] = copy.splice(index, 1);
  copy.splice(target, 0, moved);
  return copy.map((p, i) => ({ ...p, order: i }));
}

export function toggleShowcasePublish(
  posts: readonly CoachShowcasePost[],
  id: string,
): CoachShowcasePost[] {
  return posts.map((p) => (p.id === id ? { ...p, published: !p.published } : p));
}

export function getPublicShowcasePosts(posts: readonly CoachShowcasePost[]): CoachShowcasePost[] {
  return [...posts]
    .filter((p) => p.published)
    .sort((a, b) => a.order - b.order);
}

export function isOfferActive(
  offer: CoachServiceOffer | null | undefined,
  nowMs: number = Date.now(),
): boolean {
  if (!offer || !offer.active) return false;
  if (offer.discountPct < MIN_OFFER_DISCOUNT_PCT || offer.discountPct > MAX_OFFER_DISCOUNT_PCT) {
    return false;
  }
  const startMs = Date.parse(offer.startDateIso);
  const endMs = Date.parse(offer.endDateIso);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) return false;
  return nowMs >= startMs && nowMs <= endMs;
}

export function isValidServicePrice(priceInr: number): boolean {
  return Number.isFinite(priceInr) && priceInr >= MIN_SERVICE_PRICE_INR && priceInr <= MAX_SERVICE_PRICE_INR;
}

/**
 * Computes "You get", "Student pays", and "RoundOne fee" by reusing `calculateBookingPrice`.
 *
 * Rules (d20 Part 7):
 * - Coach offer (5–50%) comes out of the coach's own share.
 * - Does NOT stack with the Pro first-session discount: the student receives whichever
 *   single discount is larger.
 * - Expired offers are ignored automatically.
 */
export function calculateCoachOfferPrice(
  coachPriceInr: number,
  offer: CoachServiceOffer | null | undefined,
  options: {
    serviceId?: string;
    isProStudent?: boolean;
    isFirstSessionWithCoach?: boolean;
    nowMs?: number;
  } = {},
): CoachOfferPricePreview {
  const base = calculateBookingPrice(coachPriceInr, {
    isProStudent: false,
    isFirstSessionWithCoach: false,
  });
  const pro = calculateBookingPrice(coachPriceInr, {
    isProStudent: options.isProStudent,
    isFirstSessionWithCoach: options.isFirstSessionWithCoach,
  });

  const offerApplies =
    Boolean(offer) &&
    isOfferActive(offer, options.nowMs) &&
    (!options.serviceId || offer!.serviceIds.length === 0 || offer!.serviceIds.includes(options.serviceId));

  const coachDiscountInr = offerApplies
    ? Math.round((base.coachPrice * offer!.discountPct) / 100)
    : 0;
  const proDiscountInr = pro.discount;

  if (coachDiscountInr > 0 && coachDiscountInr >= proDiscountInr) {
    // Coach offer wins (does not stack with Pro discount); comes out of coach's share
    return {
      youGet: Math.max(0, base.coachPrice - coachDiscountInr),
      studentPays: Math.max(0, base.baseStudentPrice - coachDiscountInr),
      roundOneFee: base.platformShare,
      baseStudentPrice: base.baseStudentPrice,
      appliedDiscountInr: coachDiscountInr,
      appliedDiscountSource: 'coach_offer',
      coachShareNotice: 'This discount comes out of your own share.',
    };
  }

  if (proDiscountInr > 0) {
    // Pro first-session discount is larger (comes out of RoundOne's share, never stacks)
    return {
      youGet: pro.coachPrice,
      studentPays: pro.studentPrice,
      roundOneFee: pro.platformShare,
      baseStudentPrice: pro.baseStudentPrice,
      appliedDiscountInr: proDiscountInr,
      appliedDiscountSource: 'pro_first_session',
      coachShareNotice: 'Pro first-session discount applies instead (discounts do not stack).',
    };
  }

  return {
    youGet: base.coachPrice,
    studentPays: base.baseStudentPrice,
    roundOneFee: base.platformShare,
    baseStudentPrice: base.baseStudentPrice,
    appliedDiscountInr: 0,
    appliedDiscountSource: 'none',
    coachShareNotice: 'Any offer discount comes out of your own share.',
  };
}

export function formatTrueCoachNumbers(stats: {
  yearsCoaching?: number;
  studentsCoached?: number;
  sessionsDone?: number;
  ratingAverage?: number | null;
  ratingCount?: number;
}): { isNew: boolean; badgeText: string } {
  const sessions = stats.sessionsDone ?? 0;
  const reviews = stats.ratingCount ?? 0;
  if (sessions === 0 && reviews === 0) {
    return { isNew: true, badgeText: 'New on RoundOne' };
  }
  const ratingPart =
    reviews > 0 && typeof stats.ratingAverage === 'number'
      ? `${stats.ratingAverage.toFixed(1)}★ (${reviews} ${reviews === 1 ? 'review' : 'reviews'})`
      : 'No reviews yet';
  return {
    isNew: false,
    badgeText: `${sessions} sessions · ${ratingPart}`,
  };
}

export function getMyPageMissingItems(input: {
  profile?: Partial<CoachProfileDoc> | null;
  nowNote?: CoachNowNote | null;
  showcaseCount?: number;
  servicePriceInr?: number;
}): string[] {
  const missing: string[] = [];
  if (!input.profile?.photoUrl) missing.push('Add a profile photo');
  if (!input.profile?.bio || input.profile.bio.trim().length < 20) missing.push('Write a short bio');
  if (!input.profile?.city) missing.push('Add your city');
  if (!input.nowNote?.text.trim()) missing.push("Add a 'What I'm doing now' update");
  if ((input.showcaseCount ?? 0) === 0) missing.push('Add at least 1 Showcase post');
  if (!isValidServicePrice(input.servicePriceInr ?? 0)) missing.push('Set your service price');
  return missing;
}
