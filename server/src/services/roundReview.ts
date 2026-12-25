/**
 * Round review with the cost guard in front: saved review, else Gemini if allowed, else built-in.
 */

import { createHash } from 'node:crypto';
import { RawEvent } from '../scoring.js';
import { reserveAiCall } from './aiGuard.js';
import { getAiStore } from './firebaseAdmin.js';
import {
  GeminiReviewOutput,
  GeminiReviewSchema,
  getDeterministicFallback,
  requestGeminiReview,
} from './gemini.js';
import { errorName } from './geminiClient.js';

export type ReviewSource = 'gemini' | 'saved' | 'built_in';

export interface RoundReviewInput {
  authHeader?: string;
  roundId?: unknown;
  punchCount: number;
  durationSec: number;
  events: RawEvent[];
  language: string;
}

export function isValidRoundId(roundId: unknown): roundId is string {
  return typeof roundId === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(roundId);
}

/** Same round, same key. Without a round id, identical round data counts as the same round. */
export function roundKeyFor(input: Pick<RoundReviewInput, 'roundId' | 'durationSec' | 'punchCount' | 'events'>): string {
  if (isValidRoundId(input.roundId)) return input.roundId;
  const data = JSON.stringify([input.durationSec, input.punchCount, input.events]);
  return `hash-${createHash('sha256').update(data).digest('hex').slice(0, 40)}`;
}

export async function getRoundReview(
  input: RoundReviewInput,
): Promise<{ review: GeminiReviewOutput; source: ReviewSource }> {
  const builtIn = () => ({ review: getDeterministicFallback(input.events), source: 'built_in' as const });
  if (!process.env.GEMINI_API_KEY) return builtIn();

  const roundKey = roundKeyFor(input);
  const decision = await reserveAiCall(input.authHeader, roundKey);
  if (decision.status === 'saved') {
    const saved = GeminiReviewSchema.safeParse(decision.review);
    return saved.success ? { review: saved.data, source: 'saved' } : builtIn();
  }
  if (decision.status !== 'allowed' || !decision.uid) return builtIn();

  const review = await requestGeminiReview(input.punchCount, input.durationSec, input.events, input.language);
  if (!review) return builtIn();

  try {
    await getAiStore().saveReview(decision.uid, roundKey, review, Date.now());
  } catch (err) {
    console.warn(`[RoundOne AI] Could not save the AI review (${errorName(err)}).`);
  }
  return { review, source: 'gemini' };
}
