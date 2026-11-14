import { WORKOUTS } from '@/data/workouts';
import type { Workout } from '@/data/types';
import { dayKey } from '@/lib/dates';
import { PART_MAX, SCORE_PARTS, levelFor, type Level, type SavedReview, type ScorePart } from '@/lib/review';

export const TREND_WEEKS = 8;
/** The weakest part is judged over this many most recent sessions, so one bad clip does not swing it. */
const WEAKEST_OVER = 3;

/**
 * Which workouts to suggest for each weak part, easiest first.
 * Edit this table to change the Plan tab's suggestions.
 */
export const FOCUS_WORKOUTS: Record<ScorePart, string[]> = {
  guard: ['sb-first-rounds', 'cb-counter-puncher', 'sb-untouchable'],
  stance: ['fw-find-your-feet', 'sb-first-rounds', 'fw-ring-movement'],
  technique: ['cb-one-two', 'sb-sharp-hands', 'cb-hooks-uppercuts'],
  footwork: ['fw-find-your-feet', 'fw-ring-movement', 'fw-angles-exits'],
  workRate: ['cd-skip-core', 'cd-engine', 'cd-championship'],
};

export interface ScoreSummary {
  /** Scored sessions, oldest first. */
  sessions: SavedReview[];
  /** True when only built-in sample results exist, so nothing here is a real measurement. */
  sample: boolean;
  latest: SavedReview;
  level: Level;
  /** Average of each part over the most recent sessions, 0 to 20. */
  parts: Record<ScorePart, number>;
  weakest: ScorePart;
  /** One entry per week, oldest first; null for a week with no session. */
  trend: (number | null)[];
  /** Latest total minus the one before it; null with a single session. */
  change: number | null;
}

/** Builds the Boxing Score from saved reviews. Real results are used when any exist; samples only as a stand-in. */
export function scoreSummary(reviews: Record<string, SavedReview[]>, today: Date = new Date()): ScoreSummary | null {
  const all = Object.values(reviews).flat();
  const real = all.filter((r) => !r.sample);
  const sessions = (real.length > 0 ? real : all).slice().sort((a, b) => Number(a.id) - Number(b.id));
  if (sessions.length === 0) return null;

  const latest = sessions[sessions.length - 1];
  const recent = sessions.slice(-WEAKEST_OVER);
  const parts = Object.fromEntries(
    SCORE_PARTS.map((part) => [part, recent.reduce((sum, s) => sum + s.review.score[part], 0) / recent.length]),
  ) as Record<ScorePart, number>;
  // On a tie the earlier part in the list wins, so the result is stable.
  const weakest = SCORE_PARTS.reduce((low, part) => (parts[part] < parts[low] ? part : low), SCORE_PARTS[0]);

  const trend: (number | null)[] = [];
  for (let week = TREND_WEEKS - 1; week >= 0; week--) {
    const end = new Date(today);
    end.setHours(12, 0, 0, 0);
    end.setDate(end.getDate() - week * 7);
    const start = new Date(end);
    start.setDate(start.getDate() - 6);
    const from = dayKey(start);
    const to = dayKey(end);
    const inWeek = sessions.filter((s) => s.date >= from && s.date <= to);
    trend.push(inWeek.length > 0 ? Math.round(inWeek.reduce((sum, s) => sum + s.review.score.total, 0) / inWeek.length) : null);
  }

  const previous = sessions[sessions.length - 2];
  return {
    sessions,
    sample: real.length === 0,
    latest,
    level: levelFor(latest.review.score.total),
    parts,
    weakest,
    trend,
    change: previous ? latest.review.score.total - previous.review.score.total : null,
  };
}

/** Workouts that train the given part, easiest first. */
export function focusWorkouts(part: ScorePart): Workout[] {
  return FOCUS_WORKOUTS[part].map((id) => WORKOUTS.find((w) => w.id === id)).filter((w): w is Workout => Boolean(w));
}

export { PART_MAX };
