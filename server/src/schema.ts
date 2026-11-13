// The round-review contract shared with the app (see ai/round-review-sample.json).

export const SCORE_PARTS = ['guard', 'stance', 'technique', 'footwork', 'workRate'] as const;
export type ScorePart = (typeof SCORE_PARTS)[number];

export type Level = 'Beginner' | 'Developing' | 'Intermediate' | 'Sparring-ready';
export type Language = 'en' | 'ta' | 'hi';
export const LANGUAGES: Record<Language, string> = { en: 'English', ta: 'Tamil', hi: 'Hindi' };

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

/** The level is decided here, never by the model. */
export function levelFor(total: number): Level {
  if (total <= 40) return 'Beginner';
  if (total <= 60) return 'Developing';
  if (total <= 80) return 'Intermediate';
  return 'Sparring-ready';
}

const text = { type: 'string' } as const;
const part = { type: 'integer', minimum: 0, maximum: 20 } as const;

/** JSON Schema given to Gemini. It has no "level": that is computed in code. */
export const REVIEW_JSON_SCHEMA = {
  type: 'object',
  properties: {
    score: {
      type: 'object',
      properties: { guard: part, stance: part, technique: part, footwork: part, workRate: part },
      required: [...SCORE_PARTS],
    },
    topMistakes: {
      type: 'array',
      minItems: 3,
      maxItems: 3,
      items: {
        type: 'object',
        properties: { mistake: text, timeInVideo: text, why: text, fix: text, drill: text },
        required: ['mistake', 'timeInVideo', 'why', 'fix', 'drill'],
      },
    },
    praise: text,
    nextWeekFocus: text,
  },
  required: ['score', 'topMistakes', 'praise', 'nextWeekFocus'],
} as const;

export class InvalidReviewError extends Error {}

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Checks the model's JSON and returns a clean review.
 * The total and the level are always recalculated from the five parts.
 */
export function parseReview(raw: string): RoundReview {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new InvalidReviewError('Response was not valid JSON.');
  }
  if (!isObject(data) || !isObject(data.score)) throw new InvalidReviewError('Missing score.');

  const score = {} as Record<ScorePart, number> & { total: number };
  let total = 0;
  for (const key of SCORE_PARTS) {
    const value = data.score[key];
    if (typeof value !== 'number' || !Number.isFinite(value)) throw new InvalidReviewError(`Missing score.${key}.`);
    score[key] = Math.max(0, Math.min(20, Math.round(value)));
    total += score[key];
  }
  score.total = total;

  if (!Array.isArray(data.topMistakes) || data.topMistakes.length !== 3) {
    throw new InvalidReviewError('Expected exactly 3 topMistakes.');
  }
  const topMistakes = data.topMistakes.map((item, index): Mistake => {
    if (!isObject(item)) throw new InvalidReviewError(`topMistakes[${index}] is not an object.`);
    const { mistake, timeInVideo, why, fix, drill } = item;
    if (!isText(mistake) || !isText(why) || !isText(fix) || !isText(drill)) {
      throw new InvalidReviewError(`topMistakes[${index}] is incomplete.`);
    }
    return { mistake, timeInVideo: isText(timeInVideo) ? timeInVideo : '', why, fix, drill };
  });

  if (!isText(data.praise) || !isText(data.nextWeekFocus)) throw new InvalidReviewError('Missing praise or nextWeekFocus.');

  return { score, level: levelFor(total), topMistakes, praise: data.praise, nextWeekFocus: data.nextWeekFocus };
}
