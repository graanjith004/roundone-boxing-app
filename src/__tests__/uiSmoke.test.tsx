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
import { Navigation } from '../components/Navigation';
import { getProgramById } from '../data/programs';
import { StorageLike, setSubscriptionStatus } from '../lib/plan';
import { ClubMembership } from '../lib/clubMembership';

function mem(): StorageLike {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
}
const active = setSubscriptionStatus('active', mem());
const expired = setSubscriptionStatus('expired', mem());
const noop = () => undefined;

const sampleMembership: ClubMembership = {
  clubId: 'gym-1',
  planId: 'mbc-monthly',
  planName: 'Monthly Club Pass',
  priceInr: 1800,
  memberId: 'R1-MBC-1042',
  joinedAt: '2026-12-01T00:00:00.000Z',
  status: 'active',
};

describe('UI render smoke tests', () => {
  it('App renders light reference-style Home screen and exposes the two-division account switcher', () => {
    const html = renderToStaticMarkup(<App />);
    expect(html).toContain('data-testid="home-simple-screen"');
    expect(html).toContain('data-testid="account-division-switcher"');
    expect(html).toContain('data-testid="switch-division-boxer"');
    expect(html).toContain('data-testid="switch-division-coach"');
    expect(html).toContain('data-testid="subscription-toggle"');
    expect(html).toContain('WELCOME BACK!');
  });

  it('Home shows User vs Student status, Weekly/Monthly switcher, streak, time used, what trained, and club card', () => {
    const userHtml = renderToStaticMarkup(
      <HomeScreen
        userName="Rajith"
        planStatus={active}
        clubMembership={null}
        effectiveRole="user"
        onStartTraining={noop}
        onOpenClubs={noop}
        onOpenLiveBox={noop}
      />,
    );
    expect(userHtml).toContain('Hi Rajith!');
    expect(userHtml).toContain('WELCOME BACK!');
    expect(userHtml).toContain('>USER<');
    expect(userHtml).toContain('data-testid="period-toggle-week"');
    expect(userHtml).toContain('data-testid="period-toggle-month"');
    expect(userHtml).toContain('data-testid="home-what-trained"');
    expect(userHtml).toContain('Find a club in your area');
    expect(userHtml).not.toContain('data-testid="health-disclaimer-card"');

    const studentHtml = renderToStaticMarkup(
      <HomeScreen
        userName="Rajith"
        planStatus={active}
        clubMembership={sampleMembership}
        effectiveRole="student"
        onStartTraining={noop}
        onOpenClubs={noop}
        onOpenLiveBox={noop}
      />,
    );
    expect(studentHtml).toContain('>STUDENT<');
    expect(studentHtml).toContain('YOUR CLUB · STUDENT');
    expect(studentHtml).toContain('Madras Boxing Club');
  });

  it('CoachPortalScreen strictly enforces RBAC: denies user/student and renders full portal for coach', () => {
    const deniedUser = renderToStaticMarkup(
      <CoachPortalScreen role="user" section="overview" onChangeSection={noop} />,
    );
    expect(deniedUser).toContain('data-testid="coach-rbac-denied"');
    expect(deniedUser).not.toContain('data-testid="coach-portal-screen"');

    const deniedStudent = renderToStaticMarkup(
      <CoachPortalScreen role="student" section="clubs" onChangeSection={noop} />,
    );
    expect(deniedStudent).toContain('data-testid="coach-rbac-denied"');

    const overviewHtml = renderToStaticMarkup(
      <CoachPortalScreen role="coach" section="overview" onChangeSection={noop} />,
    );
    expect(overviewHtml).toContain('data-testid="coach-portal-screen"');
    expect(overviewHtml).toContain('COACH RBAC');
    expect(overviewHtml).toContain('data-testid="coach-top-podium"');

    const clubsHtml = renderToStaticMarkup(
      <CoachPortalScreen role="coach" section="clubs" onChangeSection={noop} />,
    );
    expect(clubsHtml).toContain('data-testid="create-club-form"');
    expect(clubsHtml).toContain('Create a New Boxing Club');
    expect(clubsHtml).toContain('data-testid="coach-limitless-boxing-studio"');
    expect(clubsHtml).toContain('Limitless Boxing');
    expect(clubsHtml).toContain('Limitless Boxing Coach');
    expect(clubsHtml).not.toContain('UNFC');
    expect(clubsHtml).not.toContain('youtube.com');
    expect(clubsHtml).toContain('clubs/limitless-boxing/01-basic-stance.mp4');
    expect(clubsHtml).toContain('Lead Hook &amp; Pivot Angle');

    const assignHtml = renderToStaticMarkup(
      <CoachPortalScreen role="coach" section="students" onChangeSection={noop} />,
    );
    expect(assignHtml).toContain('data-testid="coach-students-section"');
    expect(assignHtml).toContain('End Users (Not in a Club)');

    const monitorHtml = renderToStaticMarkup(
      <CoachPortalScreen role="coach" section="monitor" onChangeSection={noop} />,
    );
    expect(monitorHtml).toContain('data-testid="coach-monitor-section"');
  });

  it('ClubsScreen shows nearby club discovery for Users and Your Club (Videos, Podium, Parts) for Students', () => {
    const discoveryHtml = renderToStaticMarkup(
      <ClubsScreen membership={null} onMembershipChange={noop} />,
    );
    expect(discoveryHtml).toContain('data-testid="clubs-discovery-screen"');
    expect(discoveryHtml).toContain('data-testid="club-search-input"');
    expect(discoveryHtml).toContain('Madras Boxing Club');
    expect(discoveryHtml).toContain('Limitless Boxing');
    expect(discoveryHtml).toContain('Anna Nagar West');
    expect(discoveryHtml).toContain('7:00 AM – 9:30 PM');
    // Invented clubs are labelled SAMPLE; the real Limitless Boxing club is not.
    expect(discoveryHtml).toContain('data-testid="clubs-sample-note"');
    expect(discoveryHtml).toContain('data-testid="club-demo-badge-gym-1"');
    expect(discoveryHtml).not.toContain('data-testid="club-demo-badge-limitless-boxing"');

    const detailHtml = renderToStaticMarkup(
      <ClubsScreen
        membership={null}
        onMembershipChange={noop}
        initialPreviewClubId="limitless-boxing"
      />,
    );
    expect(detailHtml).toContain('data-testid="club-detail-screen"');
    expect(detailHtml).toContain('Limitless Boxing');
    expect(detailHtml).toContain('data-testid="club-detail-address"');
    expect(detailHtml).toContain('6th Avenue, Anna Nagar West, Chennai, Tamil Nadu 600040');
    expect(detailHtml).toContain('Limitless Boxing Monthly Pass');
    expect(detailHtml).not.toContain('UNFC');
    expect(detailHtml).not.toContain('cut directly from');
    expect(detailHtml).not.toContain('source video');

    const studentHtml = renderToStaticMarkup(
      <ClubsScreen membership={sampleMembership} onMembershipChange={noop} />,
    );
    expect(studentHtml).toContain('data-testid="your-club-screen"');
    expect(studentHtml).toContain('STUDENT');
    expect(studentHtml).toContain('data-testid="club-membership-card"');
    expect(studentHtml).toContain('data-testid="club-training-videos-list"');
    expect(studentHtml).toContain('data-testid="your-club-tab-leaderboard"');
    expect(studentHtml).toContain('data-testid="your-club-tab-parts"');

    const limitlessMembership: ClubMembership = {
      clubId: 'limitless-boxing',
      planId: 'lb-monthly',
      planName: 'Limitless Boxing Monthly Pass',
      priceInr: 1750,
      memberId: 'R1-LB-1001',
      joinedAt: '2026-12-08T00:00:00.000Z',
      status: 'active',
    };
    const limitlessHtml = renderToStaticMarkup(
      <ClubsScreen membership={limitlessMembership} onMembershipChange={noop} />,
    );
    expect(limitlessHtml).toContain('Limitless Boxing');
    expect(limitlessHtml).toContain('Limitless Boxing Coach');
    expect(limitlessHtml).not.toContain('UNFC');
    expect(limitlessHtml).toContain('Tap for sound');
    expect(limitlessHtml).toContain('data-testid="club-moveset-section"');
    expect(limitlessHtml).toContain('data-testid="coach-move-player"');
    expect(limitlessHtml).toContain('clubs/limitless-boxing/01-basic-stance.mp4');
    expect(limitlessHtml).toContain('Basic Boxing Stance &amp; High Guard');
    expect(limitlessHtml).toContain('Double-Leg Boxing Footwork');
    expect(limitlessHtml).toContain('Straight Jab &amp; Cross (1-2 Punch)');
    expect(limitlessHtml).toContain('Lead Hook &amp; Pivot Angle');
    expect(limitlessHtml).toContain('Weight Shift &amp; Power Counter');
    expect(limitlessHtml).toContain('Side-Step Escape &amp; Counter Hook');
  });

  it('TrainScreen renders 3 program cards, no Coming Soon, and keeps Health Check + Voice Coach Setting', () => {
    const html = renderToStaticMarkup(
      <TrainScreen planStatus={active} userName="Rajith" onFinishLiveRound={noop} onOpenPlans={noop} />,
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
        userName="Rajith"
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

  it('Navigation adapts cleanly between Boxer division and Coach division with center dark FAB', () => {
    const boxerNav = renderToStaticMarkup(
      <Navigation currentTab="home" accountDivision="boxer" canAccessBox hasClubMembership={false} onSelectTab={noop} />,
    );
    expect(boxerNav).toContain('data-division="boxer"');
    expect(boxerNav).toContain('data-testid="nav-tab-home"');
    expect(boxerNav).toContain('data-testid="nav-tab-clubs"');
    expect(boxerNav).toContain('data-testid="nav-tab-train"');

    const coachNav = renderToStaticMarkup(
      <Navigation currentTab="coach_overview" accountDivision="coach" canAccessBox onSelectTab={noop} />,
    );
    expect(coachNav).toContain('data-division="coach"');
    expect(coachNav).toContain('data-testid="nav-tab-coach_overview"');
    expect(coachNav).toContain('data-testid="nav-tab-coach_clubs"');
    expect(coachNav).toContain('data-testid="nav-tab-coach_students"');
    expect(coachNav).toContain('data-testid="nav-tab-coach_monitor"');
  });

  it('Box (active vs expired), WorkoutScreen, and TalkToCoachScreen remain intact', () => {
    const activeBox = renderToStaticMarkup(
      <LiveCoachScreen planStatus={active} onFinishRound={noop} onOpenPlans={noop} />,
    );
    expect(activeBox).toContain('data-testid="box-direct-screen"');

    const expiredBox = renderToStaticMarkup(
      <LiveCoachScreen planStatus={expired} onFinishRound={noop} onOpenPlans={noop} onBackHome={noop} />,
    );
    expect(expiredBox).toContain('data-testid="box-access-blocked"');

    const bare = renderToStaticMarkup(
      <WorkoutScreen planStatus={active} gearMode="bare" initialSegmentIndex={1} startImmediately onOpenPlans={noop} />,
    );
    expect(bare).toContain('drills/jab-cross/frame-1.png');

    const day1Overview = renderToStaticMarkup(
      <WorkoutScreen planStatus={active} onOpenPlans={noop} />,
    );
    expect(day1Overview).toContain('DAY 1');
    expect(day1Overview).toContain('Day 1: Boxing Foundations');
    expect(day1Overview).toContain('Start Day 1');
    expect(day1Overview).not.toContain('Coming Soon');

    const hooksWorkout = getProgramById('hooks-and-pivots')!.sessions[0].workout;
    const hooksIntro = renderToStaticMarkup(
      <WorkoutScreen workout={hooksWorkout} planStatus={active} initialSegmentIndex={1} startImmediately onOpenPlans={noop} />,
    );
    expect(hooksIntro).toContain('Practice round: follow the coach clip');
    expect(hooksIntro).toContain('clubs/limitless-boxing/04-lead-hook-pivot.mp4');
    expect(hooksIntro).not.toContain('Live AI Camera Score: ON');

    const coachTalk = renderToStaticMarkup(
      <TalkToCoachScreen planStatus={active} onOpenPlans={noop} onBackHome={noop} />,
    );
    expect(coachTalk).toContain('Sanmitra');
    expect(coachTalk).toContain('Bhuvanesh');
  });
});
