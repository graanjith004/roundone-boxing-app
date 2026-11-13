import { Platform } from 'react-native';

import { REVIEW_API_URL, USE_MOCK_REVIEW } from '@/config';

import sample from '../../ai/round-review-sample.json';

// The round-review contract shared with the backend (server/src/schema.ts).
export const SCORE_PARTS = ['guard', 'stance', 'technique', 'footwork', 'workRate'] as const;
export type ScorePart = (typeof SCORE_PARTS)[number];
export const PART_MAX = 20;

export type Level = 'Beginner' | 'Developing' | 'Intermediate' | 'Sparring-ready';
export type ReviewLanguage = 'en' | 'ta' | 'hi';

export interface Mistake {
  mistake: string;
  timeInVideo: string;
  why: string;
  fix: string;
  drill: string;
}

export interface RoundReview {
  score: Record<ScorePart, number> & { total: number };
  level: Level;
  topMistakes: Mistake[];
  praise: string;
  nextWeekFocus: string;
}

export interface SavedReview {
  id: string;
  /** Local day, YYYY-MM-DD. */
  date: string;
  /** True when the result came from the built-in sample, not a real analysis. */
  sample: boolean;
  review: RoundReview;
}

/** The level always comes from the total, in code. */
export function levelFor(total: number): Level {
  if (total <= 40) return 'Beginner';
  if (total <= 60) return 'Developing';
  if (total <= 80) return 'Intermediate';
  return 'Sparring-ready';
}

export type ReviewErrorCode = 'offline' | 'unauthenticated' | 'daily_limit' | 'too_large' | 'bad_video' | 'failed';

export class ReviewError extends Error {
  constructor(public code: ReviewErrorCode) {
    super(code);
  }
}

export interface Clip {
  uri: string;
  mimeType?: string;
  fileName?: string | null;
}

/**
 * Supplies the signed-in user's Firebase ID token. Set once sign-in is added;
 * until then real requests only work against a local server run with DEV_NO_AUTH=1.
 */
let tokenProvider: (() => Promise<string | null>) | null = null;
export function setReviewTokenProvider(provider: (() => Promise<string | null>) | null) {
  tokenProvider = provider;
}

/** True when results come from the built-in sample instead of the backend. */
export const reviewIsMock = USE_MOCK_REVIEW || !REVIEW_API_URL;

function normalise(data: unknown): RoundReview {
  const review = data as RoundReview;
  if (!review?.score || !Array.isArray(review.topMistakes)) throw new ReviewError('failed');
  const total = SCORE_PARTS.reduce((sum, part) => sum + (Number(review.score[part]) || 0), 0);
  return { ...review, score: { ...review.score, total }, level: levelFor(total) };
}

const STATUS_CODES: Record<number, ReviewErrorCode> = { 400: 'bad_video', 401: 'unauthenticated', 413: 'too_large', 429: 'daily_limit' };

export async function requestReview(clip: Clip, language: ReviewLanguage = 'en'): Promise<RoundReview> {
  if (reviewIsMock) {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    return normalise(sample);
  }

  const form = new FormData();
  const mimeType = clip.mimeType || 'video/mp4';
  const name = clip.fileName || 'clip.mp4';
  if (Platform.OS === 'web') {
    form.append('video', await (await fetch(clip.uri)).blob(), name);
  } else {
    // React Native sends a local file when given { uri, name, type }.
    form.append('video', { uri: clip.uri, name, type: mimeType } as unknown as Blob);
  }
  form.append('language', language);

  const token = tokenProvider ? await tokenProvider() : null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 120_000);
  let response: Response;
  try {
    response = await fetch(`${REVIEW_API_URL.replace(/\/$/, '')}/review`, {
      method: 'POST',
      body: form,
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      signal: controller.signal,
    });
  } catch {
    throw new ReviewError('offline');
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) throw new ReviewError(STATUS_CODES[response.status] ?? 'failed');
  try {
    return normalise(await response.json());
  } catch {
    throw new ReviewError('failed');
  }
}
