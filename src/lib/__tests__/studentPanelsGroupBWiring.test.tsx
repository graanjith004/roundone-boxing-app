// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { StudentMarketplaceSection } from '../../components/marketplace/StudentMarketplaceSection';
import { HomeScreen } from '../../screens/HomeScreen';
import { ClubsScreen } from '../../screens/ClubsScreen';
import { CoachPortalScreen } from '../../screens/CoachPortalScreen';
import { createEmptyCoachProfile, createMemoryCoachProfileStore } from '../coachProfile';
import { createMemoryBookingStore, type MarketplaceBookingDoc } from '../marketplaceBookings';
import {
  createMemoryFairRulesStore,
  createMemoryWhatsAppChatStore,
} from '../marketplaceStores';
import { loadOrInitPlan } from '../plan';
import { LIMITLESS_BOXING_CLUB, LIMITLESS_BOXING_CLUB_ID } from '../../data/clubs';
import type { FirestoreClubDoc, FirestoreClubMemberDoc, FirestoreUserDoc } from '../firestoreStore';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const NOW = Date.parse('2026-12-23T12:00:00.000Z');
const noop = () => undefined;

describe('Group B: Student marketplace panels wiring (join-in-person, Open Club/limits, disputes, reviews, removal reason)', () => {
  it('StudentMarketplaceSection mounts StudentJoinInPersonCard, DisputePanel (on completed booking), and student CoachReviewsPanel', async () => {
    const profileStore = createMemoryCoachProfileStore();
    await profileStore.saveProfile({
      ...createEmptyCoachProfile('coach-1', 'club-1', 'Coach One'),
      gymJoinDiscountPercent: 20,
    });

    const completedBooking: MarketplaceBookingDoc = {
      id: 'bk-1',
      slotId: 'slot-1',
      coachUid: 'coach-1',
      clubId: 'club-1',
      studentUid: 'student-1',
      studentName: 'Asha',
      serviceType: 'sparring',
      startIso: '2026-12-23T06:00:00.000Z',
      endIso: '2026-12-23T07:00:00.000Z',
      durationMin: 60,
      coachPrice: 400,
      studentPrice: 440,
      discount: 0,
      platformShare: 40,
      status: 'completed',
      timeline: [],
      previewOnly: true,
      waiverAcceptedAt: '2026-12-22T00:00:00.000Z',
      guardianConsent: null,
      indiaCheckConfirmed: true,
      completedAt: '2026-12-23T07:00:00.000Z',
      createdAt: '2026-12-22T00:00:00.000Z',
      updatedAt: '2026-12-23T07:00:00.000Z',
    };

    const baseBookingStore = createMemoryBookingStore();
    const bookingStore = {
      ...baseBookingStore,
      async listBookingsForStudent(uid: string) {
        return uid === 'student-1' ? [completedBooking] : [];
      },
    };
    const chatStore = createMemoryWhatsAppChatStore();
    const fairRulesStore = createMemoryFairRulesStore();

    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);

    await act(async () => {
      root.render(
        <StudentMarketplaceSection
          coachUid="coach-1"
          clubId="club-1"
          clubName="Iron Club"
          clubCity="Chennai"
          studentUid="student-1"
          studentName="Asha"
          profileStore={profileStore}
          bookingStore={bookingStore}
          chatStore={chatStore}
          fairRulesStore={fairRulesStore}
          nowMs={NOW}
        />,
      );
    });

    // Item 5: StudentJoinInPersonCard issues a code when tapped
    expect(host.querySelector('[data-testid="student-join-in-person-card"]')).not.toBeNull();
    const issueBtn = host.querySelector('[data-testid="join-in-person-btn"]') as HTMLButtonElement;
    await act(async () => {
      issueBtn.click();
    });
    expect(host.querySelector('[data-testid="issued-gym-join-code"]')).not.toBeNull();

    // Item 7: DisputePanel & student CoachReviewsPanel (eligible due to completed booking)
    expect(host.querySelector('[data-testid="dispute-panel"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="coach-reviews-panel"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="review-submit-btn"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="report-coach-btn"]')).not.toBeNull();

    await act(async () => root.unmount());
    host.remove();
  });

  it('HomeScreen renders OpenClubCard and AiReviewLimitBanner; ClubsScreen renders ClubLimitsNotice', () => {
    const plan = loadOrInitPlan(null, NOW, 'IN');
    const homeHtml = renderToStaticMarkup(
      <HomeScreen
        userName="Asha"
        planStatus={plan}
        openClubAnchorIso="2026-12-01T00:00:00.000Z"
        aiReviewsUsedToday={1}
        aiReviewsUsedThisMonth={4}
        onStartTraining={noop}
        onOpenClubs={noop}
        onOpenLiveBox={noop}
        onOpenPlans={noop}
        onOpenCoaches={noop}
      />,
    );
    expect(homeHtml).toContain('data-testid="ai-review-limit-banner"');
    expect(homeHtml).toContain('data-testid="open-club-card"');

    const clubsHtml = renderToStaticMarkup(
      <ClubsScreen
        membership={null}
        onMembershipChange={noop}
        currentClubIds={[]}
        clubJoinHistoryIso={['2026-12-10T00:00:00.000Z']}
      />,
    );
    expect(clubsHtml).toContain('data-testid="club-limits-notice"');
  });

  it('CoachPortalScreen renders StudentRemovalReasonBox when confirming removal of a student', async () => {
    const coach: FirestoreUserDoc = {
      uid: 'coach-1',
      name: 'Coach One',
      email: 'coach@example.com',
      role: 'coach',
      clubIds: [LIMITLESS_BOXING_CLUB_ID],
      primaryClubId: LIMITLESS_BOXING_CLUB_ID,
      coachShareConsent: null,
      createdAt: '2026-12-01T00:00:00.000Z',
    };
    const club = {
      ...LIMITLESS_BOXING_CLUB,
      id: LIMITLESS_BOXING_CLUB_ID,
      ownerUid: coach.uid,
      ownerEmails: [coach.email],
      status: 'approved',
      monthlyFeeInr: 1500,
    } as unknown as FirestoreClubDoc;
    const member: FirestoreClubMemberDoc = {
      uid: 'stud-1',
      clubId: LIMITLESS_BOXING_CLUB_ID,
      name: 'Asha',
      email: 'asha@example.com',
      coachShareConsent: true,
      sessionsCompleted: 1,
      lastSessionDate: '2026-12-20',
      programProgressSummary: '1/6',
      latestJabCrossScore: 80,
      skipReasons: [],
      joinedAt: '2026-12-01T00:00:00.000Z',
    };

    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);

    await act(async () => {
      root.render(
        <CoachPortalScreen
          role="coach"
          section="students"
          coachUser={coach}
          initialClubs={[club]}
          initialMembers={[member]}
          pilotMode={false}
          onChangeSection={noop}
        />,
      );
    });

    const removeBtn = host.querySelector('[data-testid="remove-student-btn-stud-1"]') as HTMLButtonElement;
    expect(removeBtn).not.toBeNull();
    await act(async () => {
      removeBtn.click();
    });
    expect(host.querySelector('[data-testid="student-removal-reason-box"]')).not.toBeNull();

    await act(async () => root.unmount());
    host.remove();
  });
});
