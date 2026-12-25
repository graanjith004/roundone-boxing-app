// @vitest-environment happy-dom
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { evaluateRoundPass } from '../passCriteria';
import { RoundSummaryScreen } from '../../screens/RoundSummaryScreen';
import { CopyTheCoachCard } from '../../components/CopyTheCoachCard';
import type { RoundReview } from '../../types';

describe('d20 Part 4: Pass criteria, Watch again, and Copy the coach', () => {
  it('passes when punches, posture/seated, visibility >= 70%, and score >= 60 all meet target', () => {
    const res = evaluateRoundPass({
      validPunches: 12,
      standingOrSeatedConfirmed: true,
      clearVisibilityRatio: 0.85,
      score: 74,
    });
    expect(res.status).toBe('passed');
    expect(res.reasons).toHaveLength(0);
  });

  it('reports camera_issue instead of not_passed when visibility < 70%', () => {
    const res = evaluateRoundPass({
      validPunches: 2,
      standingOrSeatedConfirmed: true,
      clearVisibilityRatio: 0.45,
      score: null,
    });
    expect(res.status).toBe('camera_issue');
    expect(res.message).toContain("couldn't see you clearly");
  });

  it('shows Not there yet + Watch again button on RoundSummaryScreen when not passed', () => {
    const evalNotPassed = evaluateRoundPass({
      validPunches: 10,
      standingOrSeatedConfirmed: true,
      clearVisibilityRatio: 0.9,
      score: 52,
      weakestTip: 'Your cross needs more hip turn.',
    });
    expect(evalNotPassed.status).toBe('not_passed');
    expect(evalNotPassed.message).toBe(
      'Not there yet. Your cross needs more hip turn. Watch it once more, then try again.',
    );

    const review: RoundReview = {
      total_score: 52,
      level: 'Beginner',
      parts: { guard: 12, stance: 12, technique: 10, footwork: 10, work_rate: 8 },
      punch_count: 10,
      duration_sec: 60,
      top_fixes: [],
      encouragement: 'Keep going!',
      passEvaluation: evalNotPassed,
      camera: {
        avg_form_score: 52,
        avg_guard: 60,
        avg_stance: 60,
        avg_jab: 55,
        avg_cross: 45,
        jab_count: 5,
        cross_count: 5,
        hook_count: 0,
        uppercut_count: 0,
        frames_scored: 1800,
        calibrated: true,
        stance: 'orthodox',
        scoring_version: 'v2',
        reference: 'coach-estimate',
      },
    };

    const onWatchAgain = vi.fn();
    const onStartNextRound = vi.fn();

    render(
      <RoundSummaryScreen
        review={review}
        onStartNextRound={onStartNextRound}
        onWatchAgain={onWatchAgain}
        onViewProgress={vi.fn()}
      />,
    );

    expect(screen.getByTestId('round-pass-message').textContent).toContain('Not there yet.');
    fireEvent.click(screen.getByTestId('watch-again-btn'));
    expect(onWatchAgain).toHaveBeenCalledTimes(1);
  });

  it('renders CopyTheCoachCard with 5 slow rep ticks and no body-comparison claim', () => {
    const onStart = vi.fn();
    render(
      <CopyTheCoachCard
        title="Day 6: Jab-Cross"
        videoUrl="/videos/limitless/jab-cross.mp4"
        repsCompleted={3}
        onStartRound={onStart}
      />,
    );

    expect(screen.getByTestId('copy-coach-rep-count').textContent).toBe('3/5');
    expect(screen.getByTestId('copy-coach-video')).toBeTruthy();
    expect(screen.getByTestId('copy-the-coach-card').textContent?.toLowerCase()).not.toContain('compare');

    fireEvent.click(screen.getByTestId('copy-coach-start-round-btn'));
    expect(onStart).toHaveBeenCalledTimes(1);
  });
});
