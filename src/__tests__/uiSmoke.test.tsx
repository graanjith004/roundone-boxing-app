import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { App } from '../App';
import { HomeScreen } from '../screens/HomeScreen';
import { LiveCoachScreen } from '../screens/LiveCoachScreen';
import { WorkoutScreen } from '../screens/WorkoutScreen';
import { TalkToCoachScreen } from '../screens/TalkToCoachScreen';
import { Navigation } from '../components/Navigation';
import { mockLastRound } from '../data/mockData';
import { StorageLike, setSubscriptionStatus } from '../lib/plan';

function mem(): StorageLike {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
}
const active = setSubscriptionStatus('active', mem());
const expired = setSubscriptionStatus('expired', mem());
const noop = () => undefined;

describe('UI render smoke tests', () => {
  it('App renders without throwing and exposes the subscription toggle', () => {
    const html = renderToStaticMarkup(<App />);
    expect(html).toContain('data-testid="home-guided-screen"');
    expect(html).toContain('data-testid="subscription-toggle"');
  });

  it('Home is clean & compact: health disclaimer required, Day 1 at 1/7 (14%), Day 2 Coming Soon, no Box duplication', () => {
    const html = renderToStaticMarkup(
      <HomeScreen lastRound={mockLastRound} planStatus={active} onViewSummary={noop} onOpenPlans={noop} />,
    );
    for (const id of [
      'health-disclaimer-card',
      'health-required-notice',
      'current-training-day-label',
      'day1-introduction',
      'day1-progress-tracker',
      'home-start-day1-cta',
      'section-warmup',
      'section-main-workout',
      'section-cooldown',
      'program-day-2-card',
      'day2-locked-btn',
    ]) {
      expect(html).toContain(`data-testid="${id}"`);
    }
    expect(html).toContain('Coming Soon');
    expect(html).toContain('Demo + AI Cam');
    expect(html).toContain('1/7 segments (14%)');
    expect(html).toMatch(/data-testid="day2-locked-btn"[^>]*disabled|disabled[^>]*data-testid="day2-locked-btn"/);
    expect(html).not.toContain('water-tracker-card');
    expect(html).not.toContain('exercise-animation');
    expect(html).not.toContain('data-testid="drill-demo"');
    expect(html).not.toContain('data-testid="box-direct-screen"');
    expect(html).not.toContain('data-testid="live-start-btn"');
  });

  it('Home reflects unsubscribed status on boxing rounds (no AI Cam badge)', () => {
    const freeHtml = renderToStaticMarkup(
      <HomeScreen lastRound={mockLastRound} planStatus={expired} onViewSummary={noop} onOpenPlans={noop} />,
    );
    expect(freeHtml).toContain('Demo only');
    expect(freeHtml).not.toContain('Demo + AI Cam');
  });

  it('WorkoutScreen shows clickable animated Warm-up & Cool-down exercises with bare-hand Nano Banana frames and Stop Workout button', () => {
    const warmup = renderToStaticMarkup(
      <WorkoutScreen planStatus={active} initialSegmentIndex={0} startImmediately onOpenPlans={noop} />,
    );
    expect(warmup).toContain('Arm circles');
    expect(warmup).toContain('Shoulder rolls');
    expect(warmup).toContain('Jumping jacks');
    expect(warmup).toContain('Shadow footwork');
    expect(warmup).toContain('data-testid="exercise-animation"');
    expect(warmup).toContain('data-exercise="arm-circles"');
    expect(warmup).toContain('drills/warmup/arm-circles-1.png');
    expect(warmup).toContain('data-testid="intro-move-select-0"');
    expect(warmup).toContain('data-testid="intro-move-play-0"');
    expect(warmup).toContain('data-testid="round-intro-stop"');
    expect(warmup).toContain('Stop Workout');
    expect(warmup).not.toContain('round-intro-camera-toggle');

    const cooldown = renderToStaticMarkup(
      <WorkoutScreen planStatus={active} initialSegmentIndex={6} startImmediately onOpenPlans={noop} />,
    );
    expect(cooldown).toContain('Cross-body shoulder stretch');
    expect(cooldown).toContain('Overhead triceps &amp; chest stretch');
    expect(cooldown).toContain('Hip flexor &amp; calf stretch');
    expect(cooldown).toContain('Deep recovery breathing');
    expect(cooldown).toContain('data-testid="exercise-animation"');
    expect(cooldown).toContain('data-exercise="shoulder-stretch"');
    expect(cooldown).toContain('drills/cooldown/shoulder-stretch-1.png');
    expect(cooldown).toContain('data-testid="intro-move-play-2"');
    expect(cooldown).toContain('Stop Workout');
    expect(cooldown).not.toContain('round-intro-camera-toggle');

    const subRound = renderToStaticMarkup(
      <WorkoutScreen planStatus={active} initialSegmentIndex={1} startImmediately onOpenPlans={noop} />,
    );
    const freeRound = renderToStaticMarkup(
      <WorkoutScreen planStatus={expired} initialSegmentIndex={1} startImmediately onOpenPlans={noop} />,
    );
    expect(subRound).toContain('data-testid="round-intro-frames"');
    expect(subRound).toContain('data-testid="round-intro-camera-toggle"');
    expect(freeRound).toContain('data-testid="round-intro-frames"');
    expect(freeRound).not.toContain('data-testid="round-intro-camera-toggle"');
  });

  it('Box (active) opens directly into the session with a start button, not the guided flow', () => {
    const html = renderToStaticMarkup(
      <LiveCoachScreen planStatus={active} onFinishRound={noop} onOpenPlans={noop} />,
    );
    expect(html).toContain('data-testid="box-direct-screen"');
    expect(html).toContain('data-testid="live-start-btn"');
    expect(html).not.toContain('data-testid="home-guided-screen"');
    expect(html).not.toContain('section-warmup');
  });

  it('Box (expired) renders a hard block even when rendered directly', () => {
    const html = renderToStaticMarkup(
      <LiveCoachScreen planStatus={expired} onFinishRound={noop} onOpenPlans={noop} onBackHome={noop} />,
    );
    expect(html).toContain('data-testid="box-access-blocked"');
    expect(html).not.toContain('data-testid="live-start-btn"');
    expect(html).not.toContain('<video');
  });

  it('Navigation marks Box locked when unsubscribed, keeps Talk accessible, and has no Day 1 duplicate tab', () => {
    const on = renderToStaticMarkup(<Navigation currentTab="home" canAccessBox canAccessTalk onSelectTab={noop} />);
    const off = renderToStaticMarkup(<Navigation currentTab="home" canAccessBox={false} canAccessTalk onSelectTab={noop} />);
    expect(on).toContain('data-testid="nav-tab-live"');
    expect(on).toContain('data-locked="false"');
    expect(off).toContain('data-testid="nav-lock-live"');
    expect(off).not.toContain('data-testid="nav-lock-talk"');
    expect(on).not.toContain('Day 1');
  });

  it('TalkToCoachScreen displays real coaches Sanmitra & Bhuvanesh, Instagram links, 3 services, and subscription-based pricing', () => {
    const subHtml = renderToStaticMarkup(
      <TalkToCoachScreen planStatus={active} onOpenPlans={noop} onBackHome={noop} />,
    );
    expect(subHtml).toContain('Sanmitra');
    expect(subHtml).toContain('Bhuvanesh');
    expect(subHtml).toContain('https://www.instagram.com/limitless__boxing/');
    expect(subHtml).toContain('https://www.instagram.com/bhuvanesh_n/');
    expect(subHtml).toContain('coaches/sanmitra.jpg');
    expect(subHtml).toContain('coaches/bhuvanesh.jpg');
    expect(subHtml).toContain('1-Hour Sparring Session');
    expect(subHtml).toContain('1-Hour Review Session');
    expect(subHtml).toContain('Live Calls');
    expect(subHtml).toContain('₹400');
    expect(subHtml).toContain('20% Subscriber Discount');
    expect(subHtml).not.toContain('Coach Ravi');
    expect(subHtml).not.toContain('SAMPLE COACH');

    const freeHtml = renderToStaticMarkup(
      <TalkToCoachScreen planStatus={expired} onOpenPlans={noop} onBackHome={noop} />,
    );
    expect(freeHtml).toContain('Sanmitra');
    expect(freeHtml).toContain('Bhuvanesh');
    expect(freeHtml).toContain('₹500/session');
    expect(freeHtml).toContain('Subscriber price: ₹400/session');
    expect(freeHtml).toContain('Subscriber Only');
    expect(freeHtml).toContain('Subscription Required');
    expect(freeHtml).toMatch(/disabled[^>]*data-testid="call-btn-sanmitra-live-calls"|data-testid="call-btn-sanmitra-live-calls"[^>]*disabled/);
  });

  it('Home shows Welcome Rajith, editable name, session gear toggle (bare default), clickable segments, Reset button, and personalized score', () => {
    const html = renderToStaticMarkup(
      <HomeScreen lastRound={mockLastRound} planStatus={active} userName="Rajith" onViewSummary={noop} onOpenPlans={noop} />,
    );
    expect(html).toContain('Welcome, Rajith!');
    expect(html).toContain('data-testid="edit-user-name-btn"');
    expect(html).toContain('data-testid="session-gear-selector"');
    expect(html).toContain('data-testid="gear-mode-bare"');
    expect(html).toContain('data-testid="gear-mode-gloves"');
    expect(html).toContain('data-testid="day1-reset-progress-btn"');
    expect(html).toContain('data-testid="jump-segment-warmup"');
    expect(html).toContain('data-testid="jump-segment-round-3"');
    expect(html).toContain('data-testid="jump-segment-cooldown"');
    expect(html).toContain('data-testid="home-personal-analysis-line"');
    expect(html).toContain("Rajith, you&#x27;re scoring");
  });

  it('WorkoutScreen uses bare-hand frames by default and switches consistently to jab-cross-gloves when gloves enabled', () => {
    const bare = renderToStaticMarkup(
      <WorkoutScreen planStatus={active} gearMode="bare" initialSegmentIndex={1} startImmediately onOpenPlans={noop} />,
    );
    const gloved = renderToStaticMarkup(
      <WorkoutScreen planStatus={active} gearMode="gloves" initialSegmentIndex={1} startImmediately onOpenPlans={noop} />,
    );
    expect(bare).toContain('drills/jab-cross/frame-1.png');
    expect(bare).not.toContain('jab-cross-gloves');
    expect(bare).toContain('data-testid="camera-stand-guide"');
    expect(gloved).toContain('drills/jab-cross-gloves/frame-1.png');
  });

  it('App fresh load resets Day 1 progress to 1/7 (14%) and requires Pre-Session Health Check open', () => {
    const html = renderToStaticMarkup(<App />);
    expect(html).toContain('data-testid="health-disclaimer-card"');
    expect(html).not.toContain('data-testid="health-disclaimer-compact"');
    expect(html).toContain('1/7 segments (14%)');
    expect(html).toContain('Start Day 1 (Step 1/7 · Warm-up)');
  });
});
