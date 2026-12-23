import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { PILOT_MODE } from '../../config/pilot';
import { getFirestoreDb } from '../../lib/firebase';
import {
  createFirestoreCoachProfileStore,
  createMemoryCoachProfileStore,
  type CoachProfileDoc,
  type CoachProfileStore,
} from '../../lib/coachProfile';
import {
  createFirestoreBookingStore,
  createMemoryBookingStore,
  type MarketplaceBookingDoc,
  type BookingStore,
  type CoachSlotDoc,
} from '../../lib/marketplaceBookings';
import type { Language } from '../../lib/i18n';
import {
  FairRulesStore,
  WhatsAppChatStore,
  createFirestoreFairRulesStore,
  createFirestoreWhatsAppChatStore,
  createMemoryFairRulesStore,
  createMemoryWhatsAppChatStore,
} from '../../lib/marketplaceStores';
import { type GymJoinCodeDoc } from '../../lib/whatsappAndChat';
import { checkReviewEligibility, type ReviewDoc } from '../../lib/fairRules';
import { CoachPublicProfileCard } from './CoachPublicProfileCard';
import { StudentBookingPanel } from './StudentBookingPanel';
import { StudentJoinInPersonCard } from './WhatsAppJoinAndChatPanels';
import { CoachReviewsPanel, DisputePanel } from './FairRulesPanels';

interface StudentMarketplaceSectionProps {
  /** UID of the coach who owns the club being viewed; nothing renders without it. */
  coachUid?: string | null;
  clubId: string;
  clubName: string;
  clubCity: string;
  clubAddress?: string;
  mapsUrl?: string | null;
  studentUid?: string | null;
  studentName?: string;
  studentCountry?: string;
  isProStudent?: boolean;
  isUnder18?: boolean;
  language?: Language;
  pilotMode?: boolean;
  profileStore?: CoachProfileStore;
  bookingStore?: BookingStore;
  chatStore?: WhatsAppChatStore;
  fairRulesStore?: FairRulesStore;
  /** ISO date when the student joined this club (used for 30-day review eligibility). */
  clubMemberSinceIso?: string | null;
  /** Clock override for tests. */
  nowMs?: number;
}

const ACTIVE_BOOKING_STATUSES = new Set(['requested', 'confirmed', 'completed']);

/**
 * Student-side marketplace area for one club: the coach's public profile and the
 * open slots they can book. Renders nothing when the club has no coach UID or the
 * student is not signed in, so the rest of the club page is unaffected.
 */
export const StudentMarketplaceSection: React.FC<StudentMarketplaceSectionProps> = ({
  coachUid,
  clubId,
  clubName,
  clubCity,
  clubAddress,
  mapsUrl,
  studentUid,
  studentName = 'Student',
  studentCountry,
  isProStudent = false,
  isUnder18 = false,
  language = 'en',
  pilotMode = PILOT_MODE,
  profileStore,
  bookingStore,
  chatStore,
  fairRulesStore,
  clubMemberSinceIso = null,
  nowMs,
}) => {
  const hasFirestore = Boolean(getFirestoreDb());
  const profiles = useMemo(
    () =>
      profileStore ?? (hasFirestore ? createFirestoreCoachProfileStore() : createMemoryCoachProfileStore()),
    [profileStore, hasFirestore],
  );
  const bookings = useMemo(
    () => bookingStore ?? (hasFirestore ? createFirestoreBookingStore() : createMemoryBookingStore()),
    [bookingStore, hasFirestore],
  );
  const waChat = useMemo(
    () => chatStore ?? (hasFirestore ? createFirestoreWhatsAppChatStore() : createMemoryWhatsAppChatStore()),
    [chatStore, hasFirestore],
  );
  const fairRules = useMemo(
    () => fairRulesStore ?? (hasFirestore ? createFirestoreFairRulesStore() : createMemoryFairRulesStore()),
    [fairRulesStore, hasFirestore],
  );

  const [profile, setProfile] = useState<CoachProfileDoc | null>(null);
  const [slots, setSlots] = useState<CoachSlotDoc[]>([]);
  const [hasBookedBefore, setHasBookedBefore] = useState(false);
  const [completedBooking, setCompletedBooking] = useState<MarketplaceBookingDoc | null>(null);
  const [issuedCode, setIssuedCode] = useState<GymJoinCodeDoc | null>(null);
  const [reviews, setReviews] = useState<ReviewDoc[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!coachUid) return;
    try {
      const [p, allSlots, mine, existingCode, coachReviews] = await Promise.all([
        profiles.getProfile(coachUid),
        bookings.listSlotsForCoach(coachUid),
        studentUid ? bookings.listBookingsForStudent(studentUid) : Promise.resolve([]),
        studentUid ? waChat.getJoinCodeForStudent(clubId, studentUid) : Promise.resolve(null),
        fairRules.listReviewsForCoach(coachUid),
      ]);
      const now = nowMs ?? Date.now();
      setProfile(p);
      setSlots(
        allSlots
          .filter((s) => s.clubId === clubId && s.bookedByUid === null && Date.parse(s.startIso) > now)
          .sort((a, b) => Date.parse(a.startIso) - Date.parse(b.startIso)),
      );
      setHasBookedBefore(mine.some((b) => b.coachUid === coachUid && ACTIVE_BOOKING_STATUSES.has(b.status)));
      const completed =
        mine.find((b) => b.coachUid === coachUid && b.status === 'completed') ?? null;
      setCompletedBooking(completed);
      setIssuedCode(existingCode);
      setReviews(coachReviews);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Could not load coach availability.');
    } finally {
      setLoaded(true);
    }
  }, [profiles, bookings, waChat, fairRules, coachUid, clubId, studentUid, nowMs]);

  useEffect(() => {
    setLoaded(false);
    void load();
  }, [load]);

  if (!coachUid || !studentUid) return null;
  if (!loaded) {
    return (
      <div data-testid="student-marketplace-loading" style={{ fontSize: '13px', color: '#64748b' }}>
        Loading coach availability…
      </div>
    );
  }
  // Nothing to show: no public profile, no open slots, no join code, no reviews, and no completed booking.
  if (!profile && slots.length === 0 && !issuedCode && reviews.length === 0 && !completedBooking && !loadError) {
    return null;
  }

  const effectiveNowMs = nowMs ?? Date.now();
  const clubMemberDays =
    clubMemberSinceIso && !Number.isNaN(Date.parse(clubMemberSinceIso))
      ? Math.max(0, Math.floor((effectiveNowMs - Date.parse(clubMemberSinceIso)) / (24 * 60 * 60 * 1000)))
      : 0;
  const myLastReview = reviews
    .filter((r) => r.studentUid === studentUid)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0];
  const reviewEligibility = checkReviewEligibility({
    hasCompletedBooking: Boolean(completedBooking),
    clubMemberDays,
    lastReviewAtIso: myLastReview?.createdAt ?? null,
    nowMs: effectiveNowMs,
  });
  const discountPercent = profile?.gymJoinDiscountPercent ?? 10;

  return (
    <section
      data-testid="student-marketplace-section"
      style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}
    >
      {loadError && (
        <div
          role="alert"
          data-testid="student-marketplace-error"
          style={{ fontSize: '12px', color: '#b91c1c', backgroundColor: '#fee2e2', borderRadius: '10px', padding: '8px 10px' }}
        >
          {loadError}
        </div>
      )}
      {profile && <CoachPublicProfileCard profile={profile} language={language} />}
      {slots.length > 0 && (
        <StudentBookingPanel
          slots={slots}
          clubName={clubName}
          clubCity={clubCity}
          clubAddress={clubAddress}
          mapsUrl={mapsUrl}
          studentCountry={studentCountry}
          isProStudent={isProStudent}
          isFirstSessionWithCoach={!hasBookedBefore}
          isUnder18={isUnder18}
          pilotMode={pilotMode}
          language={language}
          onConfirmBooking={async ({ slotId, waiverAcceptedAt, guardianConsent, indiaCheckConfirmed }) => {
            await bookings.bookSlotAtomic({
              slotId,
              studentUid,
              studentName,
              isProStudent,
              isFirstSessionWithCoach: !hasBookedBefore,
              waiverAcceptedAt,
              isUnder18,
              guardianConsent,
              indiaCheckConfirmed,
            });
            await load();
          }}
        />
      )}
      <StudentJoinInPersonCard
        clubName={clubName}
        discountPercent={discountPercent}
        issuedCode={issuedCode}
        onRequestCode={async () => {
          const created = await waChat.issueJoinCode({
            clubId,
            coachUid,
            studentUid,
            studentName,
            discountPercent,
          });
          setIssuedCode(created);
        }}
      />
      {completedBooking && (
        <DisputePanel
          completedAtIso={completedBooking.completedAt ?? completedBooking.createdAt}
          language={language}
          onOpenDispute={async ({ reasonText, photoUrls }) => {
            await fairRules.openDispute({
              bookingId: completedBooking.id,
              coachUid,
              studentUid,
              openedBy: 'student',
              openedByUid: studentUid,
              reasonText,
              photoUrls,
            });
          }}
        />
      )}
      <CoachReviewsPanel
        reviews={reviews}
        canLeaveReview={reviewEligibility.eligible}
        ineligibleReason={reviewEligibility.reason}
        isCoachOwner={false}
        language={language}
        onSubmitReview={async (stars, text) => {
          const created = await fairRules.submitReview({
            coachUid,
            clubId,
            studentUid,
            studentName,
            stars,
            text,
          });
          setReviews((prev) => [created, ...prev]);
        }}
        onReportCoach={async (reason) => {
          await fairRules.reportCoach({
            coachUid,
            reporterUid: studentUid,
            reason,
          });
        }}
      />
    </section>
  );
};
