import type { MistakeId, RoundStats } from './tracker.ts';
import { LIVE, type LiveThresholds } from './thresholds.ts';

export interface Coach {
  /** Give it the mistakes from one frame. Returns the one cue to speak now, or null. */
  hear(mistakes: MistakeId[], time: number): MistakeId | null;
  reset(): void;
}

/** Decides when to speak: only when a mistake repeats, and never more than one cue every few seconds. */
export function createCoach(limits: LiveThresholds = LIVE): Coach {
  let counts: Partial<Record<MistakeId, number>> = {};
  let waiting: MistakeId[] = [];
  let lastCue = -Infinity;

  return {
    hear(mistakes, time) {
      for (const id of mistakes) {
        counts[id] = (counts[id] ?? 0) + 1;
        if ((counts[id] ?? 0) >= limits.repeatsBeforeCue && !waiting.includes(id)) waiting.push(id);
      }
      if (waiting.length === 0 || time - lastCue < limits.cueGapSeconds) return null;
      lastCue = time;
      return waiting.shift() ?? null;
    },
    reset() {
      counts = {};
      waiting = [];
      lastCue = -Infinity;
    },
  };
}

export interface LiveScore {
  guard: number;
  stance: number;
  technique: number;
  footwork: number;
  workRate: number;
  total: number;
}

/** Turns one round's counts into the five-part score, each part out of 20. */
export function scoreRound(stats: RoundStats, limits: LiveThresholds = LIVE): LiveScore {
  const rules = limits.score;
  const minutes = Math.max(stats.seconds, 15) / 60;
  const clamp = (value: number) => Math.round(Math.max(rules.floor, Math.min(20, value)));
  const lost = (count: number) => (count / minutes) * rules.penaltyPerMistakePerMinute;

  const guard = clamp(20 - lost(stats.mistakes.guard + stats.mistakes.chin));
  const stance = clamp(20 - lost(stats.mistakes.stance));
  const technique = clamp(20 - lost(stats.mistakes.flare + stats.mistakes.rotation));
  const footwork = clamp((20 * (stats.travel / minutes)) / rules.fullFootworkTravelPerMinute);
  const workRate = clamp((20 * (stats.punches / minutes)) / rules.fullWorkRatePunchesPerMinute);

  return { guard, stance, technique, footwork, workRate, total: guard + stance + technique + footwork + workRate };
}
