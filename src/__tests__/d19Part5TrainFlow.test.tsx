// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ThirtyDayPlan } from '../components/pilot/ThirtyDayPlan';
import { resolveStudentAccess } from '../lib/studentAccess';
import {
  DEFAULT_LIMITLESS_PLAN_MEDIA,
  UNUSED_LIMITLESS_CLIP_IDS,
  isDayAiScorable,
  resolveCoachVideoForDay,
} from '../lib/planMedia';
import { getThirtyDayPlanDay } from '../data/thirtyDayPlan';
import { parseRequestedTabFromLocation } from '../lib/featureAccess';
import { MS_PER_DAY } from '../lib/plan';

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

const START_MS = Date.parse('2026-12-22T00:00:00.000Z');
const TRIAL_ACCESS = resolveStudentAccess(
  {
    trialStartIso: new Date(START_MS).toISOString(),
    isSubscribed: false,
    activeApprovedClubId: null,
    pilotMode: true,
  },
  START_MS + 60_000,
);
const EXPIRED_ACCESS = resolveStudentAccess(
  {
    trialStartIso: new Date(START_MS).toISOString(),
    isSubscribed: false,
    activeApprovedClubId: null,
    pilotMode: true,
  },
  START_MS + 15 * MS_PER_DAY,
);

describe('d19 Part 5: 30-day plan as main Train flow, video-to-GIF fallback, AI lock & real scores', () => {
  it('assigns the 4 starting Limitless clips to days 1, 2, 6, and 16 and leaves 2 unused', () => {
    expect(Object.keys(DEFAULT_LIMITLESS_PLAN_MEDIA).map(Number).sort((a, b) => a - b)).toEqual([
      1, 2, 6, 16,
    ]);
    expect(DEFAULT_LIMITLESS_PLAN_MEDIA[1].videoUrl).toContain('01-basic-stance.mp4');
    expect(DEFAULT_LIMITLESS_PLAN_MEDIA[2].videoUrl).toContain('02-boxing-footwork.mp4');
    expect(DEFAULT_LIMITLESS_PLAN_MEDIA[6].videoUrl).toContain('03-jab-cross.mp4');
    expect(DEFAULT_LIMITLESS_PLAN_MEDIA[16].videoUrl).toContain('04-lead-hook-pivot.mp4');
    expect(UNUSED_LIMITLESS_CLIP_IDS).toEqual([
      'lb-move-5-weight-shift',
      'lb-move-6-sidestep',
    ]);
    // Other days return null (GIF fallback)
    expect(
      resolveCoachVideoForDay({
        day: 3,
        canWatchCoachVideos: true,
        coachVideoClubId: 'limitless-boxing',
      }),
    ).toBeNull();
    // Expired access returns null even on Day 1
    expect(
      resolveCoachVideoForDay({
        day: 1,
        canWatchCoachVideos: false,
        coachVideoClubId: null,
      }),
    ).toBeNull();
  });

  it('shows coach video on Day 6 without mirroring for southpaw, and falls back to mirrored GIF on video error', () => {
    render(
      <ThirtyDayPlan
        stance="southpaw"
        studentAccess={TRIAL_ACCESS}
        initialView="overview"
        frameMs={60_000}
      />,
    );
    fireEvent.click(screen.getByTestId('thirty-day-tile-6'));

    const video = screen.getByTestId('day-coach-video-player') as HTMLVideoElement;
    expect(video.src).toContain('03-jab-cross.mp4');
    expect(video.style.transform).toBe('none');
    expect(screen.getByTestId('coach-orthodox-notice').textContent).toBe('Coach shown in orthodox');

    // Simulate video load error -> must fall back to GIF immediately (never an empty player)
    fireEvent.error(video);
    expect(screen.queryByTestId('day-coach-video-player')).toBeNull();
    const gifImg = screen.getByTestId('thirty-day-demo-img') as HTMLImageElement;
    expect(gifImg).toBeTruthy();
    expect(gifImg.style.transform).toBe('scaleX(-1)');
  });

  it('keeps Step 3 (Train with AI) locked until Step 2 practice is done, shows no fake score, and unlocks after Step 2', () => {
    const onStartAi = vi.fn();
    render(
      <ThirtyDayPlan
        stance="orthodox"
        studentAccess={TRIAL_ACCESS}
        initialView="day"
        onStartAiForDay={onStartAi}
        frameMs={60_000}
      />,
    );

    // Locked initially; no fake score rendered
    expect(screen.getByTestId('day-step-3-ai').getAttribute('data-locked')).toBe('true');
    expect(screen.queryByTestId('day-step-3-start-ai-btn')).toBeNull();
    expect(screen.queryByTestId('day-real-score')).toBeNull();

    // Start Day 1 timer and finish practice
    fireEvent.click(screen.getByTestId('thirty-day-start-day-btn'));
    fireEvent.click(screen.getByTestId('thirty-day-finish-practice-btn'));

    // Step 3 unlocks and glows; still no fake score shown because none was measured
    expect(screen.getByTestId('day-step-3-ai').getAttribute('data-locked')).toBe('false');
    expect(screen.getByTestId('day-step-3-ai').className).toContain('guided-ring-active');
    expect(screen.queryByTestId('day-real-score')).toBeNull();

    fireEvent.click(screen.getByTestId('day-step-3-start-ai-btn'));
    expect(onStartAi).toHaveBeenCalledTimes(1);
    expect(onStartAi.mock.calls[0][0].day).toBe(1);
  });

  it('shows real camera score only when provided and says AI scoring not available on footwork/recovery days', () => {
    expect(isDayAiScorable(getThirtyDayPlanDay(1)!)).toBe(true);
    expect(isDayAiScorable(getThirtyDayPlanDay(2)!)).toBe(false); // footwork
    expect(isDayAiScorable(getThirtyDayPlanDay(7)!)).toBe(false); // recovery

    // Day 1 with a real measured score
    render(
      <ThirtyDayPlan
        stance="orthodox"
        studentAccess={TRIAL_ACCESS}
        initialView="day"
        dayScores={{ 1: 84 }}
        frameMs={60_000}
      />,
    );
    fireEvent.click(screen.getByTestId('thirty-day-start-day-btn'));
    fireEvent.click(screen.getByTestId('thirty-day-finish-practice-btn'));
    expect(screen.getByTestId('day-real-score').textContent).toContain('84 / 100');

    // Switch to Day 2 (footwork) -> completes without score and shows not-available message
    fireEvent.click(screen.getByTestId('thirty-day-back-overview'));
    fireEvent.click(screen.getByTestId('thirty-day-tile-2'));
    fireEvent.click(screen.getByTestId('thirty-day-start-day-btn'));
    fireEvent.click(screen.getByTestId('thirty-day-finish-practice-btn'));
    expect(screen.getByTestId('day-ai-not-available').textContent).toContain(
      'AI scoring is not available for this move yet',
    );
    expect(screen.queryByTestId('day-real-score')).toBeNull();
  });

  it('falls back to GIF on Day 15 (expired trial) and redirects old club-video links to Train', () => {
    render(
      <ThirtyDayPlan
        stance="orthodox"
        studentAccess={EXPIRED_ACCESS}
        initialView="overview"
        frameMs={60_000}
      />,
    );
    fireEvent.click(screen.getByTestId('thirty-day-tile-6'));
    expect(screen.queryByTestId('day-coach-video-player')).toBeNull();
    expect(screen.getByTestId('thirty-day-demo-img')).toBeTruthy();

    expect(parseRequestedTabFromLocation('?tab=clubs&section=videos', '')).toBe('train');
    expect(parseRequestedTabFromLocation('', '#club-videos')).toBe('train');
  });
});
