import {
  Firestore,
  collection,
  doc,
  getDocs,
  query,
  runTransaction,
  setDoc,
  where,
} from 'firebase/firestore';
import {
  BOOKING_PROTECTION_LINE,
  COACH_SHARE_RATIO,
  MARKETPLACE_SERVICES,
  MarketplaceServiceType,
  PREVIEW_NO_PAYMENT_LABEL,
  PRO_FIRST_SESSION_DISCOUNT_PERCENT,
  STUDENT_PRICE_ROUNDING_STEP_INR,
} from '../config/marketplace';
import { PILOT_MODE } from '../config/pilot';
import { getFirestoreDb } from './firebase';

export interface BookingPriceBreakdown {
  coachPrice: number;
  baseStudentPrice: number;
  discount: number;
  studentPrice: number;
  platformShare: number;
  coachPreviewLine: string;
  protectionLine: string;
  previewLabel: string;
}

/**
 * Calculates student price from coach take-home price using the 70/30 split,
 * rounded UP to the next ₹10 so the coach NEVER receives less than their price.
 * Pro 10% first-session discount is taken strictly from RoundOne's share.
 */
export function calculateBookingPrice(
  coachPriceInr: number,
  options: {
    isProStudent?: boolean;
    isFirstSessionWithCoach?: boolean;
  } = {},
): BookingPriceBreakdown {
  const safeCoachPrice = Math.max(0, Math.round(Number.isFinite(coachPriceInr) ? coachPriceInr : 0));
  const rawStudent = safeCoachPrice / COACH_SHARE_RATIO;
  const step = STUDENT_PRICE_ROUNDING_STEP_INR;
  const baseStudentPrice =
    safeCoachPrice === 0 ? 0 : Math.ceil((rawStudent - 1e-9) / step) * step;

  const eligibleForDiscount = Boolean(options.isProStudent && options.isFirstSessionWithCoach);
  const rawDiscount = eligibleForDiscount
    ? Math.round((baseStudentPrice * PRO_FIRST_SESSION_DISCOUNT_PERCENT) / 100)
    : 0;
  // Discount comes strictly from RoundOne's share — never reduces coachPrice
  const maxDiscountFromPlatform = Math.max(0, baseStudentPrice - safeCoachPrice);
  const discount = Math.min(rawDiscount, maxDiscountFromPlatform);
  const studentPrice = baseStudentPrice - discount;
  const platformShare = studentPrice - safeCoachPrice;

  return {
    coachPrice: safeCoachPrice,
    baseStudentPrice,
    discount,
    studentPrice,
    platformShare,
    coachPreviewLine: `You take home ₹${safeCoachPrice}. Students see ₹${baseStudentPrice}.`,
    protectionLine: BOOKING_PROTECTION_LINE,
    previewLabel: PREVIEW_NO_PAYMENT_LABEL,
  };
}

export interface WeeklyAvailabilityRule {
  dayOfWeek: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  serviceType: MarketplaceServiceType;
}

export interface CoachServicePricingConfig {
  serviceType: MarketplaceServiceType;
  enabled: boolean;
  coachPriceInr: number;
  durationMin: number;
}

export interface CoachSlotDoc {
  id: string;
  coachUid: string;
  clubId: string;
  serviceType: MarketplaceServiceType;
  startIso: string;
  endIso: string;
  durationMin: number;
  coachPriceInr: number;
  bookedByUid: string | null;
  bookingId: string | null;
  isOneOff: boolean;
  createdAt: string;
}

export type BookingStatus =
  | 'requested'
  | 'confirmed'
  | 'completed'
  | 'cancelled_by_student'
  | 'cancelled_by_coach'
  | 'coach_no_show'
  | 'student_no_show'
  | 'rescheduled_weather';

export interface BookingTimelineEvent {
  status: BookingStatus;
  actorUid: string;
  at: string;
  note?: string;
}

export interface MarketplaceBookingDoc {
  id: string;
  slotId: string;
  coachUid: string;
  clubId: string;
  studentUid: string;
  studentName: string;
  serviceType: MarketplaceServiceType;
  startIso: string;
  endIso: string;
  durationMin: number;
  coachPrice: number;
  studentPrice: number;
  discount: number;
  platformShare: number;
  status: BookingStatus;
  timeline: BookingTimelineEvent[];
  previewOnly: boolean;
  waiverAcceptedAt: string | null;
  guardianConsent: boolean | null;
  indiaCheckConfirmed: boolean;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BookSlotInput {
  slotId: string;
  studentUid: string;
  studentName: string;
  isProStudent: boolean;
  isFirstSessionWithCoach: boolean;
  waiverAcceptedAt?: string | null;
  isUnder18?: boolean;
  guardianConsent?: boolean | null;
  indiaCheckConfirmed?: boolean;
  nowIso?: string;
}

export function validateSparringPrerequisites(
  serviceType: MarketplaceServiceType,
  input: Pick<
    BookSlotInput,
    'waiverAcceptedAt' | 'isUnder18' | 'guardianConsent' | 'indiaCheckConfirmed'
  >,
): { ok: true } | { ok: false; error: string } {
  const meta = MARKETPLACE_SERVICES.find((s) => s.id === serviceType);
  if (!meta) return { ok: true };
  if (meta.requiresWaiver && !input.waiverAcceptedAt) {
    return { ok: false, error: 'You must accept the sparring waiver before booking.' };
  }
  if (meta.requiresWaiver && input.isUnder18 && input.guardianConsent !== true) {
    return { ok: false, error: 'Under-18 boxers need parent or guardian consent for sparring.' };
  }
  if (meta.requiresIndiaCheck && input.indiaCheckConfirmed !== true) {
    return {
      ok: false,
      error: 'Please confirm you can attend in person in India. Online services are still available.',
    };
  }
  return { ok: true };
}

export interface BookingStore {
  createSlot(slot: CoachSlotDoc): Promise<void>;
  listSlotsForCoach(coachUid: string): Promise<CoachSlotDoc[]>;
  bookSlotAtomic(input: BookSlotInput): Promise<MarketplaceBookingDoc>;
  updateBookingStatus(params: {
    bookingId: string;
    nextStatus: BookingStatus;
    actorUid: string;
    note?: string;
    nowIso?: string;
  }): Promise<MarketplaceBookingDoc>;
  listBookingsForStudent(studentUid: string): Promise<MarketplaceBookingDoc[]>;
  listBookingsForCoach(coachUid: string): Promise<MarketplaceBookingDoc[]>;
}

export function createMemoryBookingStore(): BookingStore {
  const slots = new Map<string, CoachSlotDoc>();
  const bookings = new Map<string, MarketplaceBookingDoc>();

  return {
    async createSlot(slot) {
      slots.set(slot.id, { ...slot });
    },
    async listSlotsForCoach(coachUid) {
      return Array.from(slots.values()).filter((s) => s.coachUid === coachUid);
    },
    async bookSlotAtomic(input) {
      const slot = slots.get(input.slotId);
      if (!slot) throw new Error('Slot not found.');
      if (slot.bookedByUid !== null) {
        throw new Error('This slot has already been booked by another student.');
      }
      const pre = validateSparringPrerequisites(slot.serviceType, input);
      if (!pre.ok) throw new Error(pre.error);

      const nowIso = input.nowIso ?? new Date().toISOString();
      const pricing = calculateBookingPrice(slot.coachPriceInr, {
        isProStudent: input.isProStudent,
        isFirstSessionWithCoach: input.isFirstSessionWithCoach,
      });
      const bookingId = `bk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const booking: MarketplaceBookingDoc = {
        id: bookingId,
        slotId: slot.id,
        coachUid: slot.coachUid,
        clubId: slot.clubId,
        studentUid: input.studentUid,
        studentName: input.studentName,
        serviceType: slot.serviceType,
        startIso: slot.startIso,
        endIso: slot.endIso,
        durationMin: slot.durationMin,
        coachPrice: pricing.coachPrice,
        studentPrice: pricing.studentPrice,
        discount: pricing.discount,
        platformShare: pricing.platformShare,
        status: 'requested',
        timeline: [{ status: 'requested', actorUid: input.studentUid, at: nowIso }],
        previewOnly: PILOT_MODE,
        waiverAcceptedAt: input.waiverAcceptedAt ?? null,
        guardianConsent: input.guardianConsent ?? null,
        indiaCheckConfirmed: Boolean(input.indiaCheckConfirmed),
        completedAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      slots.set(slot.id, { ...slot, bookedByUid: input.studentUid, bookingId });
      bookings.set(bookingId, booking);
      return booking;
    },
    async updateBookingStatus({ bookingId, nextStatus, actorUid, note, nowIso }) {
      const existing = bookings.get(bookingId);
      if (!existing) throw new Error('Booking not found.');
      const ts = nowIso ?? new Date().toISOString();
      const updated: MarketplaceBookingDoc = {
        ...existing,
        status: nextStatus,
        timeline: [...existing.timeline, { status: nextStatus, actorUid, at: ts, note }],
        completedAt: nextStatus === 'completed' ? ts : existing.completedAt,
        updatedAt: ts,
      };
      bookings.set(bookingId, updated);
      return updated;
    },
    async listBookingsForStudent(studentUid) {
      return Array.from(bookings.values()).filter((b) => b.studentUid === studentUid);
    },
    async listBookingsForCoach(coachUid) {
      return Array.from(bookings.values()).filter((b) => b.coachUid === coachUid);
    },
  };
}

export function createFirestoreBookingStore(dbArg?: Firestore | null): BookingStore {
  const getDb = () => {
    const db = dbArg ?? getFirestoreDb();
    if (!db) throw new Error('Firestore is not configured.');
    return db;
  };

  return {
    async createSlot(slot) {
      await setDoc(doc(getDb(), 'coachSlots', slot.id), slot);
    },
    async listSlotsForCoach(coachUid) {
      const q = query(collection(getDb(), 'coachSlots'), where('coachUid', '==', coachUid));
      const snap = await getDocs(q);
      return snap.docs.map((d) => d.data() as CoachSlotDoc);
    },
    async bookSlotAtomic(input) {
      const db = getDb();
      const slotRef = doc(db, 'coachSlots', input.slotId);
      const bookingId = `bk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const bookingRef = doc(db, 'bookings', bookingId);
      const nowIso = input.nowIso ?? new Date().toISOString();

      return runTransaction(db, async (tx) => {
        const slotSnap = await tx.get(slotRef);
        if (!slotSnap.exists()) {
          throw new Error('Slot not found.');
        }
        const slot = slotSnap.data() as CoachSlotDoc;
        if (slot.bookedByUid !== null) {
          throw new Error('This slot has already been booked by another student.');
        }
        const pre = validateSparringPrerequisites(slot.serviceType, input);
        if (!pre.ok) throw new Error(pre.error);

        const pricing = calculateBookingPrice(slot.coachPriceInr, {
          isProStudent: input.isProStudent,
          isFirstSessionWithCoach: input.isFirstSessionWithCoach,
        });

        const booking: MarketplaceBookingDoc = {
          id: bookingId,
          slotId: slot.id,
          coachUid: slot.coachUid,
          clubId: slot.clubId,
          studentUid: input.studentUid,
          studentName: input.studentName,
          serviceType: slot.serviceType,
          startIso: slot.startIso,
          endIso: slot.endIso,
          durationMin: slot.durationMin,
          coachPrice: pricing.coachPrice,
          studentPrice: pricing.studentPrice,
          discount: pricing.discount,
          platformShare: pricing.platformShare,
          status: 'requested',
          timeline: [{ status: 'requested', actorUid: input.studentUid, at: nowIso }],
          previewOnly: PILOT_MODE,
          waiverAcceptedAt: input.waiverAcceptedAt ?? null,
          guardianConsent: input.guardianConsent ?? null,
          indiaCheckConfirmed: Boolean(input.indiaCheckConfirmed),
          completedAt: null,
          createdAt: nowIso,
          updatedAt: nowIso,
        };

        tx.update(slotRef, {
          bookedByUid: input.studentUid,
          bookingId,
        });
        tx.set(bookingRef, booking);
        return booking;
      });
    },
    async updateBookingStatus({ bookingId, nextStatus, actorUid, note, nowIso }) {
      const db = getDb();
      const bookingRef = doc(db, 'bookings', bookingId);
      const ts = nowIso ?? new Date().toISOString();
      return runTransaction(db, async (tx) => {
        const snap = await tx.get(bookingRef);
        if (!snap.exists()) throw new Error('Booking not found.');
        const existing = snap.data() as MarketplaceBookingDoc;
        const updated: MarketplaceBookingDoc = {
          ...existing,
          status: nextStatus,
          timeline: [...existing.timeline, { status: nextStatus, actorUid, at: ts, note }],
          completedAt: nextStatus === 'completed' ? ts : existing.completedAt,
          updatedAt: ts,
        };
        tx.set(bookingRef, updated, { merge: true });
        return updated;
      });
    },
    async listBookingsForStudent(studentUid) {
      const q = query(collection(getDb(), 'bookings'), where('studentUid', '==', studentUid));
      const snap = await getDocs(q);
      return snap.docs.map((d) => d.data() as MarketplaceBookingDoc);
    },
    async listBookingsForCoach(coachUid) {
      const q = query(collection(getDb(), 'bookings'), where('coachUid', '==', coachUid));
      const snap = await getDocs(q);
      return snap.docs.map((d) => d.data() as MarketplaceBookingDoc);
    },
  };
}
