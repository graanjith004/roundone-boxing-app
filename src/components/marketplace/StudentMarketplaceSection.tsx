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
  type BookingStore,
  type CoachSlotDoc,
} from '../../lib/marketplaceBookings';
import type { Language } from '../../lib/i18n';
import { CoachPublicProfileCard } from './CoachPublicProfileCard';
import { StudentBookingPanel } from './StudentBookingPanel';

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

  const [profile, setProfile] = useState<CoachProfileDoc | null>(null);
  const [slots, setSlots] = useState<CoachSlotDoc[]>([]);
  const [hasBookedBefore, setHasBookedBefore] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!coachUid) return;
    try {
      const [p, allSlots, mine] = await Promise.all([
        profiles.getProfile(coachUid),
        bookings.listSlotsForCoach(coachUid),
        studentUid ? bookings.listBookingsForStudent(studentUid) : Promise.resolve([]),
      ]);
      const now = nowMs ?? Date.now();
      setProfile(p);
      setSlots(
        allSlots
          .filter((s) => s.clubId === clubId && s.bookedByUid === null && Date.parse(s.startIso) > now)
          .sort((a, b) => Date.parse(a.startIso) - Date.parse(b.startIso)),
      );
      setHasBookedBefore(mine.some((b) => b.coachUid === coachUid && ACTIVE_BOOKING_STATUSES.has(b.status)));
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Could not load coach availability.');
    } finally {
      setLoaded(true);
    }
  }, [profiles, bookings, coachUid, clubId, studentUid, nowMs]);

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
  // Nothing to show: no public profile and no bookable slots.
  if (!profile && slots.length === 0 && !loadError) return null;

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
    </section>
  );
};
