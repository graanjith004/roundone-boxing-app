import React, { useEffect, useMemo, useState } from 'react';
import { PILOT_MODE } from '../../config/pilot';
import { getFirestoreDb } from '../../lib/firebase';
import {
  createEmptyCoachProfile,
  createFirestoreCoachProfileStore,
  createMemoryCoachProfileStore,
  type CoachCertificateDoc,
  type CoachProfileDoc,
  type CoachProfileStore,
} from '../../lib/coachProfile';
import {
  createFirestoreBookingStore,
  createMemoryBookingStore,
  type BookingStore,
} from '../../lib/marketplaceBookings';
import { resolveCoachPlanSummary } from '../../lib/coachPlans';
import type { Language } from '../../lib/i18n';
import type { ReviewDoc } from '../../lib/fairRules';
import {
  FairRulesStore,
  createFirestoreFairRulesStore,
  createMemoryFairRulesStore,
} from '../../lib/marketplaceStores';
import { CoachPlanCard } from './CoachPlanCard';
import { CoachProfileEditor } from './CoachProfileEditor';
import { CoachCalendarEditor } from './CoachCalendarEditor';
import { CoachReviewsPanel } from './FairRulesPanels';

interface CoachMarketplaceSectionProps {
  coachUid: string;
  clubId: string;
  coachName: string;
  approvedAtIso?: string | null;
  language?: Language;
  pilotMode?: boolean;
  profileStore?: CoachProfileStore;
  bookingStore?: BookingStore;
  fairRulesStore?: FairRulesStore;
}

/**
 * Coach-side marketplace area: plan, public profile + certificates, and calendar.
 * Uses Firestore when configured, otherwise in-memory stores so the panels still work offline/demo.
 */
export const CoachMarketplaceSection: React.FC<CoachMarketplaceSectionProps> = ({
  coachUid,
  clubId,
  coachName,
  approvedAtIso = null,
  language = 'en',
  pilotMode = PILOT_MODE,
  profileStore,
  bookingStore,
  fairRulesStore,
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
  const fairRules = useMemo(
    () => fairRulesStore ?? (hasFirestore ? createFirestoreFairRulesStore() : createMemoryFairRulesStore()),
    [fairRulesStore, hasFirestore],
  );

  const [profile, setProfile] = useState<CoachProfileDoc | null>(null);
  const [certificates, setCertificates] = useState<CoachCertificateDoc[]>([]);
  const [reviews, setReviews] = useState<ReviewDoc[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoadError(null);
    (async () => {
      try {
        const [existing, certs, loadedReviews] = await Promise.all([
          profiles.getProfile(coachUid),
          profiles.listCertificatesForCoach(coachUid),
          fairRules.listReviewsForCoach(coachUid),
        ]);
        if (cancelled) return;
        setProfile(existing ?? createEmptyCoachProfile(coachUid, clubId, coachName));
        setCertificates(certs);
        setReviews(loadedReviews);
      } catch (err) {
        if (cancelled) return;
        setLoadError(err instanceof Error ? err.message : 'Could not load marketplace profile.');
        setProfile(createEmptyCoachProfile(coachUid, clubId, coachName));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [profiles, fairRules, coachUid, clubId, coachName]);

  // approvalOrderIndex is not persisted yet, so Founding Coach status stays off until it is.
  const planSummary = useMemo(
    () => resolveCoachPlanSummary({ approvedAtIso, completedBookingsThisMonth: [] }),
    [approvedAtIso],
  );

  if (!profile) {
    return (
      <div data-testid="coach-marketplace-loading" style={{ fontSize: '13px', color: '#64748b' }}>
        Loading marketplace…
      </div>
    );
  }

  return (
    <section
      data-testid="coach-marketplace-section"
      style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}
    >
      {loadError && (
        <div
          role="alert"
          data-testid="coach-marketplace-error"
          style={{ fontSize: '12px', color: '#b91c1c', backgroundColor: '#fee2e2', borderRadius: '10px', padding: '8px 10px' }}
        >
          {loadError}
        </div>
      )}
      <CoachPlanCard summary={planSummary} language={language} />
      <CoachProfileEditor
        profile={profile}
        certificates={certificates}
        language={language}
        onSaveProfile={async (next) => {
          await profiles.saveProfile(next);
          setProfile(next);
        }}
        onUploadCertificate={async ({ type, year, file }) => {
          const doc = await profiles.uploadCertificate({ coachUid, clubId, type, year, file });
          setCertificates((prev) => [...prev.filter((c) => c.id !== doc.id), doc]);
        }}
      />
      <CoachCalendarEditor
        coachUid={coachUid}
        clubId={clubId}
        language={language}
        pilotMode={pilotMode}
        onAddSlot={(slot) => bookings.createSlot(slot)}
      />
      <CoachReviewsPanel
        reviews={reviews}
        canLeaveReview={false}
        isCoachOwner
        language={language}
        onCoachReply={async (reviewId, reply) => {
          await fairRules.replyToReview(reviewId, reply);
          setReviews((prev) =>
            prev.map((r) =>
              r.id === reviewId
                ? { ...r, coachReply: reply, coachRepliedAt: new Date().toISOString() }
                : r,
            ),
          );
        }}
      />
    </section>
  );
};
