import { z } from 'zod';
import { AI_CONFIG } from '../config/ai.js';
import { MistakeType, RawEvent } from '../scoring.js';
import { callGemini, errorName } from './geminiClient.js';

// Response Schema for Zod Validation
export const GeminiReviewSchema = z.object({
  top_fixes: z.array(
    z.object({
      mistake_type: z.enum(['guard_drop', 'elbow_flare', 'stance_width', 'no_hip_turn', 'chin_up']),
      title: z.string(),
      why: z.string(),
      fix: z.string(),
      drill: z.object({
        name: z.string(),
        reps: z.string(),
        rest_sec: z.number(),
        description: z.string(),
      }),
    })
  ).min(1).max(3),
  encouragement: z.string(),
});

export type GeminiReviewOutput = z.infer<typeof GeminiReviewSchema>;

// Deterministic Drills Library for Fallback
export const DETERMINISTIC_DRILLS: Record<MistakeType, { title: string; why: string; fix: string; drill: { name: string; reps: string; rest_sec: number; description: string } }> = {
  guard_drop: {
    title: 'Hands dropping after combination punches',
    why: 'Leaves head vulnerable to return counters and overhand hooks.',
    fix: 'Glue your rear glove to your cheekbone while the lead snaps out.',
    drill: {
      name: 'Tennis Ball Chin Squeeze',
      reps: '3 sets x 30 jabs',
      rest_sec: 30,
      description: 'Pin tennis ball under chin; snap lead jab while rear thumb touches cheek.',
    },
  },
  elbow_flare: {
    title: 'Elbow flaring out before straight punches',
    why: 'Telegraphs incoming shots and exposes the liver and floating ribs.',
    fix: 'Shoot straight punches down the pipe from the shoulder without flaring the elbow.',
    drill: {
      name: 'Wall Shadowboxing',
      reps: '4 sets x 20 crosses',
      rest_sec: 45,
      description: 'Shadowbox with rear elbow 2 inches from a wall to enforce tight punch channels.',
    },
  },
  stance_width: {
    title: 'Stance too narrow during lateral steps',
    why: 'Decreases base stability and reduces power generation from the lower body.',
    fix: 'Maintain shoulder-width-plus-half base between lead and rear feet.',
    drill: {
      name: 'Agility Ladder Stance Bounds',
      reps: '5 passes through ladder',
      rest_sec: 30,
      description: 'Step laterally maintaining consistent 1.5x shoulder width base.',
    },
  },
  no_hip_turn: {
    title: 'Lack of hip rotation on cross and rear hook',
    why: 'Punch relies solely on arm shoulder muscle instead of kinetic chain power.',
    fix: 'Pivot the rear ball of foot inwards and drive the rear hip forward.',
    drill: {
      name: 'Rotational Medicine Ball Slam',
      reps: '4 sets x 15 reps',
      rest_sec: 45,
      description: 'Pivot rear foot and aggressively rotate hips to slam ball into wall.',
    },
  },
  chin_up: {
    title: 'Chin rising when fatigued',
    why: 'Exposes jaw point to knockout blows.',
    fix: 'Tuck chin into collarbone and look up through your eyebrows.',
    drill: {
      name: 'Collarbone Card Pin',
      reps: '3 rounds x 60s shadowboxing',
      rest_sec: 30,
      description: 'Pin folded card between chin and collarbone during active combinations.',
    },
  },
};

export function getDeterministicFallback(events: RawEvent[]): GeminiReviewOutput {
  // Count frequency of mistakes
  const counts: Record<string, number> = {};
  for (const ev of events) {
    counts[ev.type] = (counts[ev.type] || 0) + (ev.severity === 'high' ? 2 : 1);
  }

  // Top 3 mistakes
  const sortedTypes = (Object.keys(counts) as MistakeType[]).sort((a, b) => counts[b] - counts[a]);
  const topTypes: MistakeType[] = sortedTypes.length > 0 
    ? sortedTypes.slice(0, 3) 
    : ['guard_drop', 'elbow_flare', 'chin_up'];

  const top_fixes = topTypes.map((type) => ({
    mistake_type: type,
    ...DETERMINISTIC_DRILLS[type],
  }));

  return {
    top_fixes,
    encouragement: 'High effort round with good stamina! Focus on the top fix during shadowboxing.',
  };
}

/** Keeps only known fault fields, so free text in a request never reaches the prompt. */
function promptEvents(events: RawEvent[]): RawEvent[] {
  return events
    .filter((e) => e && Object.keys(DETERMINISTIC_DRILLS).includes(e.type))
    .slice(0, AI_CONFIG.maxPromptEvents)
    .map((e) => ({
      type: e.type,
      ts: Number(e.ts) || 0,
      severity: e.severity === 'high' || e.severity === 'medium' ? e.severity : 'low',
    }));
}

/**
 * Calls Gemini once and returns null on any failure.
 * Server routes must go through getRoundReview (roundReview.ts), which applies the age gate and caps.
 */
export async function requestGeminiReview(
  punchCount: number,
  durationSec: number,
  events: RawEvent[],
  language = 'en'
): Promise<GeminiReviewOutput | null> {
  try {
    const prompt = `You are an elite professional boxing coach reviewing a ${Number(durationSec)}-second sparring round.
Punches thrown: ${Number(punchCount)}.
Form fault events detected by computer vision: ${JSON.stringify(promptEvents(events))}.
Language: ${language === 'ta' ? 'ta' : 'en'}.

Output a JSON object with:
- "top_fixes": Array of up to 3 prioritized mistakes from: ["guard_drop", "elbow_flare", "stance_width", "no_hip_turn", "chin_up"].
  Each item must have:
  - "mistake_type": string
  - "title": short title (under 8 words)
  - "why": why it matters tactically (1 sentence)
  - "fix": how to correct it (1 clear instruction)
  - "drill": { "name": string, "reps": string, "rest_sec": number, "description": string }
- "encouragement": one short, authentic trainer encouragement sentence (under 15 words).

Respond ONLY with valid JSON.`;

    return GeminiReviewSchema.parse(JSON.parse(await callGemini('review', prompt, true)));
  } catch (error) {
    console.warn(`[RoundOne AI] Gemini review failed (${errorName(error)}). Falling back cleanly.`);
    return null;
  }
}

/** Unguarded developer helper for scripts/test_local_review.ts. Not used by the server. */
export async function generateGeminiReview(
  punchCount: number,
  durationSec: number,
  events: RawEvent[],
  language = 'en'
): Promise<GeminiReviewOutput> {
  if (!process.env.GEMINI_API_KEY) {
    console.warn('[RoundOne AI] GEMINI_API_KEY not set. Using deterministic fallback.');
    return getDeterministicFallback(events);
  }
  return (await requestGeminiReview(punchCount, durationSec, events, language)) ?? getDeterministicFallback(events);
}
