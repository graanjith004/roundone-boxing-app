import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { App } from '../App';
import { HomeScreen } from '../screens/HomeScreen';
import { ClubsScreen } from '../screens/ClubsScreen';
import { CoachPortalScreen } from '../screens/CoachPortalScreen';
import { TrainScreen } from '../screens/TrainScreen';
import { LiveCoachScreen } from '../screens/LiveCoachScreen';
import { WorkoutScreen } from '../screens/WorkoutScreen';
import { TalkToCoachScreen } from '../screens/TalkToCoachScreen';
import { ProgressScreen } from '../screens/ProgressScreen';
import { Navigation } from '../components/Navigation';
import { getProgramById } from '../data/programs';
import { StorageLike, setSubscriptionStatus } from '../lib/plan';
import { ClubMembership } from '../lib/clubMembership';
import {
  FirestoreUserDoc,
  createMemoryStoreBackend,
} from '../lib/firestoreStore';

function mem(): StorageLike {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
}
const active = setSubscriptionStatus('active', mem());
const expired = setSubscriptionStatus('expired', mem());
const noop = () => undefined;

const limitlessMembership: ClubMembership = {
  clubId: 'limitless-boxing',
  planId: 'lb-monthly',
  planName: 'Limitless Boxing Club Access',
  priceInr: 0,
  memberId: 'R1-LB-1001',
  joinedAt: '2026-12-08T00:00:00.000Z',
  status: 'active',
};

const signedInBoxer: FirestoreUserDoc = {
  uid: 'uid-priya',
  name: 'Priya Sharma',
  email: 'priya@example.com',
  role: 'boxer',
  clubIds: [],
  primaryClubId: null,
  coachShareConsent: null,
  createdAt: '2026-12-10T00:00:00.000Z',
};

describe('UI render smoke tests', () => {
  it('App shows Google sign-in gate when signed out and first-name Home without switches when signed in', () => {
    const signedOutHtml = renderToStaticMarkup(<App initialUser={null} />);
    expect(signedOutHtml).toContain('data-testid="auth-gate-screen"');
    expect(signedOutHtml).toContain('Continue with Google');
    expect(signedOutHtml).toContain('data-testid="health-disclaimer-card"');

    const signedInHtml = renderToStaticMarkup(
      <App initialUser={signedInBoxer} storeBackend={createMemoryStoreBackend()} />,
    );
    expect(signedInHtml).toContain('data-testid="home-simple-screen"');
    expect(signedInHtml).toContain('Hi Priya!');
    expect(signedInHtml).toContain('Limitless Boxing');
    expect(signedInHtml).not.toContain('data-testid="account-division-switcher"');
    expect(signedInHtml).not.toContain('data-testid="subscription-toggle"');
  });

  it('HomeScreen renders first name or Hi there!, streak, activity, and single Limitless Boxing card', () => {
    const namedHtml = renderToStaticMarkup(
      <HomeScreen
        userName="Priya Sharma"
        planStatus={active}
        clubMembership={null}
        effectiveRole="user"
        onStartTraining={noop}
        onOpenClubs={noop}
        onOpenLiveBox={noop}
      />,
    );
    expect(namedHtml).toContain('Hi Priya!');
    expect(namedHtml).toContain('Limitless Boxing');
    expect(namedHtml).not.toContain('Find a club in your area');
    expect(namedHtml).not.toContain('Rajith');

    const unnamedHtml = renderToStaticMarkup(
      <HomeScreen
        userName=""
        planStatus={active}
        clubMembership={null}
        effectiveRole="user"
        onStartTraining={noop}
        onOpenClubs={noop}
        onOpenLiveBox={noop}
      />,
    );
    expect(unnamedHtml).toContain('Hi there!');
  });

  it('CoachPortalScreen enforces RBAC and renders Club, Videos, Students, Monitor without sample text', () => {
    const deniedUser = renderToStaticMarkup(
      <CoachPortalScreen role="user" section="club" onChangeSection={noop} />,
    );
    expect(deniedUser).toContain('data-testid="coach-rbac-denied"');
    expect(deniedUser).not.toContain('data-testid="coach-portal-screen"');

    const deniedStudent = renderToStaticMarkup(
      <CoachPortalScreen role="student" section="videos" onChangeSection={noop} />,
    );
    expect(deniedStudent).toContain('data-testid="coach-rbac-denied"');

    const coachUser: FirestoreUserDoc = {
      uid: 'coach-1',
      name: 'Sanmitra',
      email: 'sanmitra@example.com',
      role: 'coach',
      clubIds: ['limitless-boxing'],
      primaryClubId: 'limitless-boxing',
      coachShareConsent: null,
      createdAt: '2026-12-10T00:00:00.000Z',
    };

    const clubHtml = renderToStaticMarkup(
      <CoachPortalScreen
        role="coach"
        section="club"
        coachUser={coachUser}
        onChangeSection={noop}
      />,
    );
    expect(clubHtml).toContain('data-testid="coach-portal-screen"');
    expect(clubHtml).toContain('data-testid="coach-clubs-section"');
    expect(clubHtml).not.toContain('COACH RBAC');
    expect(clubHtml).not.toContain('Karthik');
    expect(clubHtml).not.toContain('Arun');
    expect(clubHtml).not.toContain('Rohan');
    expect(clubHtml).not.toContain('SAMPLE');
  });

  it('ClubsScreen opens straight on Limitless Boxing with zero SAMPLE clubs or search filters', () => {
    const clubHtml = renderToStaticMarkup(
      <ClubsScreen membership={limitlessMembership} onMembershipChange={noop} />,
    );
    expect(clubHtml).toContain('data-testid="your-club-screen"');
    expect(clubHtml).toContain('Limitless Boxing');
    expect(clubHtml).toContain('Coach Sanmitra');
    expect(clubHtml).toContain('Coach Bhuvanesh');
    expect(clubHtml).toContain('clubs/limitless-boxing/01-basic-stance.mp4');
    expect(clubHtml).not.toContain('data-testid="club-search-input"');
    expect(clubHtml).not.toContain('SAMPLE');
    expect(clubHtml).not.toContain('Madras Boxing Club');
    expect(clubHtml).not.toContain('Marina Warriors');
  });

  it('TrainScreen renders 3 program cards, no Coming Soon, and keeps Health Check + Voice Coach Setting', () => {
    const html = renderToStaticMarkup(
      <TrainScreen planStatus={active} userName="Priya" onFinishLiveRound={noop} onOpenPlans={noop} />,
    );
    expect(html).toContain('data-testid="train-hub-screen"');
    expect(html).toContain('data-testid="health-disclaimer-card"');
    expect(html).toContain('data-testid="programs-section"');
    expect(html).toContain('data-testid="program-card-boxing-foundations"');
    expect(html).toContain('data-testid="program-card-hooks-and-pivots"');
    expect(html).toContain('data-testid="program-card-defence-and-counter"');
    expect(html).toContain('2 weeks · 3 drills');
    expect(html).toContain('0/6 sessions');
    expect(html).toContain('View program');
    expect(html).not.toContain('Coming Soon');

    const detailHtml = renderToStaticMarkup(
      <TrainScreen
        planStatus={active}
        userName="Priya"
        initialProgramId="hooks-and-pivots"
        onFinishLiveRound={noop}
        onOpenPlans={noop}
      />,
    );
    expect(detailHtml).toContain('data-testid="program-detail-hooks-and-pivots"');
    expect(detailHtml).toContain('What you will learn');
    expect(detailHtml).toContain('clubs/limitless-boxing/04-lead-hook-pivot.jpg');
    expect(detailHtml).toContain('Start session 1');
    expect(detailHtml).toContain('Session 6');
    expect(detailHtml).not.toContain('Coming Soon');
  });

  it('Navigation renders boxer tabs and new 4-tab coach nav (Club, Videos, Students, Monitor)', () => {
    const boxerNav = renderToStaticMarkup(
      <Navigation currentTab="home" accountDivision="boxer" canAccessBox hasClubMembership={false} onSelectTab={noop} />,
    );
    expect(boxerNav).toContain('data-division="boxer"');
    expect(boxerNav).toContain('data-testid="nav-tab-home"');
    expect(boxerNav).toContain('data-testid="nav-tab-clubs"');
    expect(boxerNav).toContain('data-testid="nav-tab-train"');

    const coachNav = renderToStaticMarkup(
      <Navigation currentTab="coach_club" accountDivision="coach" canAccessBox onSelectTab={noop} />,
    );
    expect(coachNav).toContain('data-division="coach"');
    expect(coachNav).toContain('data-testid="nav-tab-coach_club"');
    expect(coachNav).toContain('data-testid="nav-tab-coach_videos"');
    expect(coachNav).toContain('data-testid="nav-tab-coach_students"');
    expect(coachNav).toContain('data-testid="nav-tab-coach_monitor"');
    expect(coachNav).not.toContain('Create');
  });

  it('Box, WorkoutScreen, Progress empty state, and TalkToCoachScreen remain intact without sample data', () => {
    const activeBox = renderToStaticMarkup(
      <LiveCoachScreen planStatus={active} onFinishRound={noop} onOpenPlans={noop} />,
    );
    expect(activeBox).toContain('data-testid="box-direct-screen"');

    const expiredBoxFreeSession1 = renderToStaticMarkup(
      <LiveCoachScreen planStatus={expired} onFinishRound={noop} onOpenPlans={noop} onBackHome={noop} />,
    );
    expect(expiredBoxFreeSession1).toContain('data-testid="box-direct-screen"');
    expect(expiredBoxFreeSession1).toContain('data-testid="box-session1-free-banner"');
    expect(expiredBoxFreeSession1).toContain('Subscribe to continue');

    const hardBlockedBox = renderToStaticMarkup(
      <LiveCoachScreen
        planStatus={expired}
        allowFreeSession1={false}
        onFinishRound={noop}
        onOpenPlans={noop}
        onBackHome={noop}
      />,
    );
    expect(hardBlockedBox).toContain('data-testid="box-access-blocked"');

    const bare = renderToStaticMarkup(
      <WorkoutScreen planStatus={active} gearMode="bare" initialSegmentIndex={1} startImmediately onOpenPlans={noop} />,
    );
    expect(bare).toContain('drills/jab-cross/frame-1.png');

    const hooksWorkout = getProgramById('hooks-and-pivots')!.sessions[0].workout;
    const hooksIntro = renderToStaticMarkup(
      <WorkoutScreen workout={hooksWorkout} planStatus={active} initialSegmentIndex={1} startImmediately onOpenPlans={noop} />,
    );
    expect(hooksIntro).toContain('Practice round: follow the coach clip');

    const progressHtml = renderToStaticMarkup(<ProgressScreen />);
    expect(progressHtml).toContain('Your progress appears after your first rounds.');
    expect(progressHtml).not.toContain('8-Week Score Trend');
    expect(progressHtml).not.toContain('KEY FOCUS AREA');

    const coachTalk = renderToStaticMarkup(
      <TalkToCoachScreen planStatus={active} onOpenPlans={noop} onBackHome={noop} />,
    );
    expect(coachTalk).toContain('Sanmitra');
    expect(coachTalk).toContain('Bhuvanesh');
  });
});
