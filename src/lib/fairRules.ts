import {
  ADMIN_DISPUTE_SLA_HOURS,
  CANCEL_FULL_REFUND_HOURS,
  CANCEL_PARTIAL_COACH_PERCENT,
  CANCEL_PARTIAL_REFUND_MIN_HOURS,
  CANCEL_PARTIAL_REFUND_PERCENT,
  COACH_NO_SHOW_CREDIT_INR,
  COACH_REPORT_PAUSE_THRESHOLD,
  COACH_STRIKE_LIMIT,
  COACH_STRIKE_WINDOW_DAYS,
  DISPUTE_WINDOW_HOURS,
  PAYOUT_HOLD_HOURS,
  REVIEW_CLUB_MIN_DAYS,
  REVIEW_COOLDOWN_DAYS,
  REVIEW_MAX_STARS,
  REVIEW_MIN_STARS,
} from '../config/marketplace';

const MS_PER_HOUR = 60 * 60 * 1000;
const MS_PER_DAY = 24 * MS_PER_HOUR;

// ---------------------------------------------------------------------------
// Cancellation rules
// ---------------------------------------------------------------------------
export type CancellationWeatherReason = 'normal' | 'rain' | 'power_cut' | 'club_closed';

export interface CancellationInput {
  cancelledBy: 'student' | 'coach';
  isNoShow?: boolean;
  reason?: CancellationWeatherReason;
  hoursBeforeStart: number;
  studentPrice: number;
  coachPrice: number;
}

export interface CancellationOutcome {
  studentRefund: number;
  coachPayout: number;
  studentCredit: number;
  coachStrike: boolean;
  freeReschedule: boolean;
  summary: string;
}

export function evaluateCancellation(input: CancellationInput): CancellationOutcome {
  const studentPrice = Math.max(0, Math.round(input.studentPrice));
  const coachPrice = Math.max(0, Math.round(input.coachPrice));

  if (
    input.reason === 'rain' ||
    input.reason === 'power_cut' ||
    input.reason === 'club_closed'
  ) {
    return {
      studentRefund: 0,
      coachPayout: 0,
      studentCredit: 0,
      coachStrike: false,
      freeReschedule: true,
      summary: 'Free reschedule due to rain, power cut, or club closure.',
    };
  }

  if (input.cancelledBy === 'coach') {
    if (input.isNoShow) {
      return {
        studentRefund: studentPrice,
        coachPayout: 0,
        studentCredit: COACH_NO_SHOW_CREDIT_INR,
        coachStrike: true,
        freeReschedule: false,
        summary: `Coach no-show: full refund (₹${studentPrice}) + ₹${COACH_NO_SHOW_CREDIT_INR} credit to student, and 1 strike to coach.`,
      };
    }
    return {
      studentRefund: studentPrice,
      coachPayout: 0,
      studentCredit: 0,
      coachStrike: true,
      freeReschedule: false,
      summary: `Coach cancelled: full refund (₹${studentPrice}) to student and 1 strike to coach.`,
    };
  }

  // Student cancellation or no-show
  if (input.isNoShow || input.hoursBeforeStart < CANCEL_PARTIAL_REFUND_MIN_HOURS) {
    return {
      studentRefund: 0,
      coachPayout: coachPrice,
      studentCredit: 0,
      coachStrike: false,
      freeReschedule: false,
      summary: `Under ${CANCEL_PARTIAL_REFUND_MIN_HOURS} hour or no-show: no refund, coach paid in full (₹${coachPrice}).`,
    };
  }

  if (input.hoursBeforeStart >= CANCEL_FULL_REFUND_HOURS) {
    return {
      studentRefund: studentPrice,
      coachPayout: 0,
      studentCredit: 0,
      coachStrike: false,
      freeReschedule: false,
      summary: `${CANCEL_FULL_REFUND_HOURS}+ hours before: full refund (₹${studentPrice}).`,
    };
  }

  const studentRefund = Math.round((studentPrice * CANCEL_PARTIAL_REFUND_PERCENT) / 100);
  const coachPayout = Math.round((coachPrice * CANCEL_PARTIAL_COACH_PERCENT) / 100);
  return {
    studentRefund,
    coachPayout,
    studentCredit: 0,
    coachStrike: false,
    freeReschedule: false,
    summary: `Between ${CANCEL_PARTIAL_REFUND_MIN_HOURS} and ${CANCEL_FULL_REFUND_HOURS} hours: ${CANCEL_PARTIAL_REFUND_PERCENT}% refund (₹${studentRefund}), coach gets half their price (₹${coachPayout}).`,
  };
}

// ---------------------------------------------------------------------------
// Strikes (3 strikes in 90 days hides coach from search until admin reviews)
// ---------------------------------------------------------------------------
export function countRecentStrikes(
  strikeTimestampsIso: readonly string[],
  nowMs: number = Date.now(),
): number {
  const cutoff = nowMs - COACH_STRIKE_WINDOW_DAYS * MS_PER_DAY;
  return strikeTimestampsIso.filter((iso) => {
    const ms = Date.parse(iso);
    return !Number.isNaN(ms) && ms >= cutoff && ms <= nowMs;
  }).length;
}

export function shouldHideCoachFromSearch(
  strikeTimestampsIso: readonly string[],
  nowMs: number = Date.now(),
): boolean {
  return countRecentStrikes(strikeTimestampsIso, nowMs) >= COACH_STRIKE_LIMIT;
}

// ---------------------------------------------------------------------------
// 48-hour payout hold & dispute window + 72-hour admin SLA
// ---------------------------------------------------------------------------
export interface DisputeWindowStatus {
  canOpenDispute: boolean;
  payoutReleased: boolean;
  hoursRemaining: number;
  releaseAtIso: string;
  adminSlaHours: number;
}

export function evaluateDisputeWindow(
  completedAtIso: string,
  nowMs: number = Date.now(),
): DisputeWindowStatus {
  const completedMs = Date.parse(completedAtIso);
  if (Number.isNaN(completedMs)) {
    return {
      canOpenDispute: false,
      payoutReleased: false,
      hoursRemaining: 0,
      releaseAtIso: completedAtIso,
      adminSlaHours: ADMIN_DISPUTE_SLA_HOURS,
    };
  }
  const holdEndMs = completedMs + PAYOUT_HOLD_HOURS * MS_PER_HOUR;
  const disputeEndMs = completedMs + DISPUTE_WINDOW_HOURS * MS_PER_HOUR;
  const remainingMs = Math.max(0, disputeEndMs - nowMs);
  return {
    canOpenDispute: nowMs >= completedMs && nowMs <= disputeEndMs,
    payoutReleased: nowMs > holdEndMs,
    hoursRemaining: Math.ceil(remainingMs / MS_PER_HOUR),
    releaseAtIso: new Date(holdEndMs).toISOString(),
    adminSlaHours: ADMIN_DISPUTE_SLA_HOURS,
  };
}

export type DisputeDecision = 'student' | 'coach' | 'false_dispute';

export interface DisputeResolutionOutcome {
  studentRefund: number;
  coachPayout: number;
  strikeTarget: 'student' | 'coach' | null;
}

export function evaluateDisputeResolution(params: {
  openedBy: 'student' | 'coach';
  decision: DisputeDecision;
  studentPrice: number;
  coachPrice: number;
}): DisputeResolutionOutcome {
  if (params.decision === 'student') {
    return { studentRefund: params.studentPrice, coachPayout: 0, strikeTarget: null };
  }
  if (params.decision === 'coach') {
    return { studentRefund: 0, coachPayout: params.coachPrice, strikeTarget: null };
  }
  // False dispute gives a strike to whoever opened it and awards funds to the other side
  return {
    studentRefund: params.openedBy === 'coach' ? params.studentPrice : 0,
    coachPayout: params.openedBy === 'student' ? params.coachPrice : 0,
    strikeTarget: params.openedBy,
  };
}

// ---------------------------------------------------------------------------
// Reviews & coach-only student ratings
// ---------------------------------------------------------------------------
export interface ReviewEligibilityResult {
  eligible: boolean;
  reason?: string;
}

export function checkReviewEligibility(params: {
  hasCompletedBooking: boolean;
  clubMemberDays: number;
  lastReviewAtIso?: string | null;
  nowMs?: number;
}): ReviewEligibilityResult {
  const nowMs = params.nowMs ?? Date.now();
  const qualified = params.hasCompletedBooking || params.clubMemberDays >= REVIEW_CLUB_MIN_DAYS;
  if (!qualified) {
    return {
      eligible: false,
      reason: `Complete a booking or be in the club for ${REVIEW_CLUB_MIN_DAYS} days to leave a review.`,
    };
  }
  if (params.lastReviewAtIso) {
    const lastMs = Date.parse(params.lastReviewAtIso);
    if (!Number.isNaN(lastMs)) {
      const daysSince = (nowMs - lastMs) / MS_PER_DAY;
      if (daysSince < REVIEW_COOLDOWN_DAYS) {
        return {
          eligible: false,
          reason: `You can review this coach once every ${REVIEW_COOLDOWN_DAYS} days.`,
        };
      }
    }
  }
  return { eligible: true };
}

export function validateReviewInput(
  stars: number,
  text: string,
): { ok: true } | { ok: false; error: string } {
  if (!Number.isInteger(stars) || stars < REVIEW_MIN_STARS || stars > REVIEW_MAX_STARS) {
    return { ok: false, error: `Rating must be between ${REVIEW_MIN_STARS} and ${REVIEW_MAX_STARS} stars.` };
  }
  if (!text.trim()) {
    return { ok: false, error: 'Please write a short review.' };
  }
  return { ok: true };
}

export function canCoachReplyToReview(existingReply: string | null | undefined): boolean {
  return !existingReply || existingReply.trim().length === 0;
}

export type CoachStudentRatingTag = 'late' | 'no_show' | 'unsafe';
export type AdminReviewDeleteReason = 'abuse' | 'fake' | 'off_topic';

// ---------------------------------------------------------------------------
// Student removal reason & unused-month refund + Coach report pause
// ---------------------------------------------------------------------------
export type StudentRemovalReason =
  | 'misconduct'
  | 'unsafe_sparring'
  | 'non_payment'
  | 'student_requested'
  | 'coach_preference'
  | 'other';

const FAIR_REMOVAL_REASONS: ReadonlySet<StudentRemovalReason> = new Set([
  'misconduct',
  'unsafe_sparring',
  'non_payment',
  'student_requested',
]);

export function evaluateStudentRemovalRefund(params: {
  reason: StudentRemovalReason;
  monthlyFeeInr: number;
  daysRemainingInMonth: number;
  totalDaysInMonth?: number;
}): { isFairReason: boolean; refundMarkedInr: number } {
  const isFairReason = FAIR_REMOVAL_REASONS.has(params.reason);
  if (isFairReason) {
    return { isFairReason: true, refundMarkedInr: 0 };
  }
  const total = Math.max(1, params.totalDaysInMonth ?? 30);
  const remaining = Math.max(0, Math.min(total, params.daysRemainingInMonth));
  const refundMarkedInr = Math.round((Math.max(0, params.monthlyFeeInr) * remaining) / total);
  return { isFairReason: false, refundMarkedInr };
}

export function shouldPauseCoachFromReports(reportCount: number): boolean {
  return reportCount >= COACH_REPORT_PAUSE_THRESHOLD;
}

export interface DisputeDoc {
  id: string;
  bookingId: string;
  coachUid: string;
  studentUid: string;
  openedBy: 'student' | 'coach';
  openedByUid: string;
  reasonText: string;
  photoUrls: string[];
  status: 'open' | 'resolved';
  decision?: DisputeDecision | null;
  adminNote?: string | null;
  createdAt: string;
  resolvedAt?: string | null;
}

export interface ReviewDoc {
  id: string;
  coachUid: string;
  clubId: string;
  studentUid: string;
  studentName: string;
  stars: number;
  text: string;
  coachReply?: string | null;
  coachRepliedAt?: string | null;
  createdAt: string;
}
