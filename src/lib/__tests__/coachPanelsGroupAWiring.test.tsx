// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CoachPortalScreen } from '../../screens/CoachPortalScreen';
import { CoachMarketplaceSection } from '../../components/marketplace/CoachMarketplaceSection';
import { CoachVideosMarketplaceSection } from '../../components/marketplace/CoachVideosMarketplaceSection';
import { CoachStudentsMarketplaceSection } from '../../components/marketplace/CoachStudentsMarketplaceSection';
import { createMemoryCoachProfileStore } from '../coachProfile';
import { createMemoryBookingStore } from '../marketplaceBookings';
import {
  createMemoryFairRulesStore,
  createMemoryLessonsAssignmentsStore,
  createMemoryVideoSubtitlesStore,
  createMemoryWhatsAppChatStore,
} from '../marketplaceStores';
import { LIMITLESS_BOXING_CLUB, LIMITLESS_BOXING_CLUB_ID } from '../../data/clubs';
import type { FirestoreClubDoc, FirestoreClubMemberDoc, FirestoreClubVideoDoc, FirestoreUserDoc } from '../firestoreStore';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const noop = () => undefined;

const coachUser: FirestoreUserDoc = {
  uid: 'coach-1',
  name: 'Coach One',
  email: 'coach@example.com',
  role: 'coach',
  clubIds: [LIMITLESS_BOXING_CLUB_ID],
  primaryClubId: LIMITLESS_BOXING_CLUB_ID,
  coachShareConsent: null,
  createdAt: '2026-12-15T00:00:00.000Z',
};

const clubDoc = {
  ...LIMITLESS_BOXING_CLUB,
  id: LIMITLESS_BOXING_CLUB_ID,
  ownerUid: coachUser.uid,
  ownerEmails: [coachUser.email],
  status: 'approved',
} as unknown as FirestoreClubDoc;

const sampleMember: FirestoreClubMemberDoc = {
  uid: 'stud-1',
  clubId: LIMITLESS_BOXING_CLUB_ID,
  name: 'Asha Boxer',
  email: 'asha@example.com',
  coachShareConsent: true,
  sessionsCompleted: 2,
  lastSessionDate: '2026-12-20',
  programProgressSummary: '2/6',
  latestJabCrossScore: 80,
  skipReasons: [],
  joinedAt: '2026-12-10T00:00:00.000Z',
};

const sampleVideo: FirestoreClubVideoDoc = {
  id: 'vid-1',
  clubId: LIMITLESS_BOXING_CLUB_ID,
  title: 'Jab Footwork',
  url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  sourceType: 'youtube',
  level: 'Beginner',
  category: 'Technique',
  durationMin: 5,
  createdAt: '2026-12-15T00:00:00.000Z',
};

describe('Group A: Coach marketplace panels wiring', () => {
  it('CoachPortalScreen mounts videos & students marketplace containers in their tabs', () => {
    const videosHtml = renderToStaticMarkup(
      <CoachPortalScreen
        role="coach"
        section="videos"
        coachUser={coachUser}
        initialClubs={[clubDoc]}
        initialVideos={[sampleVideo]}
        initialMembers={[sampleMember]}
        pilotMode={false}
        onChangeSection={noop}
      />,
    );
    expect(videosHtml).toContain('data-testid="coach-videos-marketplace-loading"');

    const studentsHtml = renderToStaticMarkup(
      <CoachPortalScreen
        role="coach"
        section="students"
        coachUser={coachUser}
        initialClubs={[clubDoc]}
        initialMembers={[sampleMember]}
        pilotMode={false}
        onChangeSection={noop}
      />,
    );
    expect(studentsHtml).toContain('data-testid="coach-students-marketplace-loading"');
  });

  it('CoachVideosMarketplaceSection renders lessons order, assign clips, and subtitles editor (gracefully handles undeployed generator)', async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);

    await act(async () => {
      root.render(
        <CoachVideosMarketplaceSection
          coachUid="coach-1"
          clubId="club-1"
          students={[{ uid: 'stud-1', name: 'Asha' }]}
          videos={[{ id: 'vid-1', title: 'Jab Footwork' }]}
          lessonsStore={createMemoryLessonsAssignmentsStore()}
          subtitlesStore={createMemoryVideoSubtitlesStore()}
        />,
      );
    });

    expect(host.querySelector('[data-testid="coach-lessons-order-panel"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="coach-assign-clips-panel"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="coach-subtitles-editor"]')).not.toBeNull();

    // Clicking "Make subtitles" handles undeployed function error gracefully without crashing
    const makeBtn = host.querySelector('[data-testid="make-subtitles-btn"]') as HTMLButtonElement;
    await act(async () => {
      makeBtn.click();
    });
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('not deployed');

    await act(async () => root.unmount());
    host.remove();
  });

  it('CoachStudentsMarketplaceSection renders WhatsApp/join codes and direct chat with contact redaction until unlocked', async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);

    const chatStore = createMemoryWhatsAppChatStore({
      joinCodes: [
        {
          code: 'R1-CLUB-1234',
          clubId: 'club-1',
          coachUid: 'coach-1',
          studentUid: 'stud-1',
          studentName: 'Asha',
          discountPercent: 15,
          status: 'issued',
          createdAt: '2026-12-20T00:00:00.000Z',
        },
      ],
      messages: [
        {
          id: 'm1',
          threadId: 'coach-1__stud-1',
          coachUid: 'coach-1',
          studentUid: 'stud-1',
          senderUid: 'stud-1',
          text: 'Call me at 9876543210',
          createdAt: '2026-12-20T01:00:00.000Z',
        },
      ],
    });

    await act(async () => {
      root.render(
        <CoachStudentsMarketplaceSection
          coachUid="coach-1"
          clubId="club-1"
          clubName="Limitless Boxing"
          inviteLink="https://roundone.app/join/club-1"
          students={[{ uid: 'stud-1', name: 'Asha' }]}
          chatStore={chatStore}
          bookingStore={createMemoryBookingStore()}
        />,
      );
    });

    expect(host.querySelector('[data-testid="coach-whatsapp-join-codes-panel"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="coach-student-chat-panel"]')).not.toBeNull();
    // Phone number stays redacted before booking / redeemed join code
    expect(host.querySelector('[data-testid="chat-msg-m1"]')?.textContent).not.toContain('9876543210');

    await act(async () => root.unmount());
    host.remove();
  });

  it('CoachMarketplaceSection renders CoachReviewsPanel with isCoachOwner reply capability', async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);

    const fairRules = createMemoryFairRulesStore({
      reviews: [
        {
          id: 'rev-1',
          coachUid: 'coach-1',
          clubId: 'club-1',
          studentUid: 'stud-1',
          studentName: 'Asha',
          stars: 5,
          text: 'Great footwork coaching!',
          coachReply: null,
          coachRepliedAt: null,
          createdAt: '2026-12-20T00:00:00.000Z',
        },
      ],
    });

    await act(async () => {
      root.render(
        <CoachMarketplaceSection
          coachUid="coach-1"
          clubId="club-1"
          coachName="Coach One"
          profileStore={createMemoryCoachProfileStore()}
          bookingStore={createMemoryBookingStore()}
          fairRulesStore={fairRules}
        />,
      );
    });

    const reviewsPanel = host.querySelector('[data-testid="coach-reviews-panel"]');
    expect(reviewsPanel).not.toBeNull();
    expect(reviewsPanel?.textContent).toContain('Great footwork coaching!');
    // isCoachOwner hides student report/submit controls and shows Reply button
    expect(host.querySelector('[data-testid="report-coach-btn"]')).toBeNull();
    expect(reviewsPanel?.textContent).toContain('Reply');

    await act(async () => root.unmount());
    host.remove();
  });
});
