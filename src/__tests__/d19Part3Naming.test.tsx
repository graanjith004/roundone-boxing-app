// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { AI_FEATURE_NAMES, formatWorkoutDisplayTitle } from '../lib/i18n';
import { evaluateAiReviewLimit } from '../lib/freeTierAndLimits';
import { getPeriodActivitySummary, type WorkoutRecord } from '../lib/activity';
import { ProgressScreen } from '../screens/ProgressScreen';

describe('d19 Part 3: Unified camera feature naming (Train with AI / AI Boxing Round / AI reviews)', () => {
  it('defines canonical names in one place in i18n.ts', () => {
    expect(AI_FEATURE_NAMES.en.featureName).toBe('Train with AI');
    expect(AI_FEATURE_NAMES.en.historyTitle).toBe('AI Boxing Round');
    expect(AI_FEATURE_NAMES.en.limitNoun).toBe('AI reviews');
  });

  it('displays legacy saved history titles as AI Boxing Round without mutating stored records', () => {
    const legacy: WorkoutRecord = {
      id: 'w-legacy-1',
      date: '2026-12-24',
      startedAt: '2026-12-24T10:00:00.000Z',
      finishedAt: '2026-12-24T10:03:00.000Z',
      segmentsDone: 1,
      minutes: 3,
      avgFormScore: 82,
      title: 'AI Coach Round',
      category: 'live_box',
    };
    expect(formatWorkoutDisplayTitle('AI Coach Round', 'live_box')).toBe('AI Boxing Round');
    expect(formatWorkoutDisplayTitle('Live AI Box', 'live_box')).toBe('AI Boxing Round');
    expect(formatWorkoutDisplayTitle('AI Box', 'live_box')).toBe('AI Boxing Round');

    const summary = getPeriodActivitySummary([legacy], 'week', new Date('2026-12-24T12:00:00.000Z'));
    expect(summary.trainedItems[0]?.title).toBe('AI Boxing Round');
    expect(summary.trainedItems[0]?.category).toBe('live_box');
    // Stored record is NOT rewritten
    expect(legacy.title).toBe('AI Coach Round');

    const html = renderToStaticMarkup(<ProgressScreen workouts={[legacy]} />);
    expect(html).toContain('AI Boxing Round');
    expect(html).not.toContain('AI Coach Round');
  });

  it('uses "AI reviews" in limit messages without "AI Coach"', () => {
    const free = evaluateAiReviewLimit({ tier: 'free', usedToday: 0, usedThisMonth: 0 });
    expect(free.bannerText).toContain('AI reviews');
    expect(free.bannerText).not.toContain('AI Coach');
    expect(free.limitReachedMessage).toContain('AI reviews');
    expect(free.limitReachedMessage).not.toContain('AI Coach');

    const trialExhausted = evaluateAiReviewLimit({ tier: 'trial', usedToday: 10, usedThisMonth: 10 });
    expect(trialExhausted.limitReachedMessage).toContain('AI reviews');
    expect(trialExhausted.limitReachedMessage).not.toContain('AI Coach');
  });
});
