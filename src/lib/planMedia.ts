import { LIMITLESS_BOXING_CLUB_ID, LIMITLESS_BOXING_MOVESET } from '../data/clubs';
import type { MoveId } from '../data/moveLibrary';
import type { ThirtyDayPlanDay } from '../data/thirtyDayPlan';

export type PlanMediaSourceType = 'clip' | 'youtube' | 'upload';

export interface ClubPlanMediaDoc {
  /** Day number 1..30 */
  day: number;
  clubId: string;
  sourceType: PlanMediaSourceType;
  title: string;
  /** Direct clip path under public/ or uploaded Firebase Storage HTTPS URL */
  videoUrl?: string | null;
  posterUrl?: string | null;
  /** YouTube watch/short URL when sourceType === 'youtube' */
  youtubeUrl?: string | null;
  /** Optional clip window in seconds */
  startSec?: number | null;
  endSec?: number | null;
  /** Optional reference to an existing club video document */
  clubVideoId?: string | null;
  coachName?: string | null;
  updatedAt: string;
  updatedByUid?: string;
}

const findMove = (id: string) => {
  const m = LIMITLESS_BOXING_MOVESET.moves.find((item) => item.id === id);
  if (!m) throw new Error(`Missing Limitless move clip: ${id}`);
  return m;
};

const stanceMove = findMove('lb-move-1-stance');
const footworkMove = findMove('lb-move-2-footwork');
const jabCrossMove = findMove('lb-move-3-jab-cross');
const leadHookMove = findMove('lb-move-4-lead-hook');

/**
 * Built-in Limitless Boxing starting videos for the 30-day plan (Part 5):
 * - Day 1: stance clip
 * - Day 2: footwork clip
 * - Day 6: jab-cross clip
 * - Day 16: lead hook and pivot clip
 * Every other day uses the built-in GIF until a coach adds a video.
 */
export const DEFAULT_LIMITLESS_PLAN_MEDIA: Readonly<Record<number, ClubPlanMediaDoc>> = {
  1: {
    day: 1,
    clubId: LIMITLESS_BOXING_CLUB_ID,
    sourceType: 'clip',
    title: stanceMove.name,
    videoUrl: stanceMove.videoUrl,
    posterUrl: stanceMove.posterUrl,
    coachName: LIMITLESS_BOXING_MOVESET.coachName,
    updatedAt: '2026-12-24T00:00:00.000Z',
  },
  2: {
    day: 2,
    clubId: LIMITLESS_BOXING_CLUB_ID,
    sourceType: 'clip',
    title: footworkMove.name,
    videoUrl: footworkMove.videoUrl,
    posterUrl: footworkMove.posterUrl,
    coachName: LIMITLESS_BOXING_MOVESET.coachName,
    updatedAt: '2026-12-24T00:00:00.000Z',
  },
  6: {
    day: 6,
    clubId: LIMITLESS_BOXING_CLUB_ID,
    sourceType: 'clip',
    title: jabCrossMove.name,
    videoUrl: jabCrossMove.videoUrl,
    posterUrl: jabCrossMove.posterUrl,
    coachName: LIMITLESS_BOXING_MOVESET.coachName,
    updatedAt: '2026-12-24T00:00:00.000Z',
  },
  16: {
    day: 16,
    clubId: LIMITLESS_BOXING_CLUB_ID,
    sourceType: 'clip',
    title: leadHookMove.name,
    videoUrl: leadHookMove.videoUrl,
    posterUrl: leadHookMove.posterUrl,
    coachName: LIMITLESS_BOXING_MOVESET.coachName,
    updatedAt: '2026-12-24T00:00:00.000Z',
  },
};

/** Two bundled Limitless clips not assigned to a starting day (available in club library for coaches). */
export const UNUSED_LIMITLESS_CLIP_IDS: readonly string[] = [
  'lb-move-5-weight-shift',
  'lb-move-6-sidestep',
];

/**
 * Resolves the coach video for a given day of the 30-day plan.
 * Returns null when:
 * - the student does not have coach video access (e.g. after Day 14, not subscribed), OR
 * - neither the student's club nor Limitless defaults have a video for that day.
 * When null is returned, the UI shows the built-in GIF (never an empty player).
 */
export function resolveCoachVideoForDay(params: {
  day: number;
  canWatchCoachVideos: boolean;
  coachVideoClubId: string | null;
  clubPlanMedia?: Readonly<Record<number, ClubPlanMediaDoc | null | undefined>>;
}): ClubPlanMediaDoc | null {
  if (!params.canWatchCoachVideos || !params.coachVideoClubId) {
    return null;
  }
  const override = params.clubPlanMedia?.[params.day];
  if (override) {
    return override;
  }
  if (params.coachVideoClubId === LIMITLESS_BOXING_CLUB_ID) {
    return DEFAULT_LIMITLESS_PLAN_MEDIA[params.day] ?? null;
  }
  return null;
}

/**
 * Moves that the on-device camera pose tracker can score today.
 * Pure footwork, head-movement-only, and recovery days are not scored yet.
 */
const AI_SCORABLE_MOVES: ReadonlySet<MoveId> = new Set<MoveId>([
  'guard',
  'high-guard',
  'jab',
  'cross',
  'lead-hook',
  'rear-hook',
  'lead-uppercut',
  'rear-uppercut',
]);

export function isDayAiScorable(day: ThirtyDayPlanDay): boolean {
  if (day.isRecovery || day.moves.length === 0) return false;
  return day.moves.some((m) => AI_SCORABLE_MOVES.has(m));
}

export function buildYouTubeEmbedUrl(
  youtubeUrl: string | null | undefined,
  startSec?: number | null,
  endSec?: number | null,
): string | null {
  if (!youtubeUrl) return null;
  const trimmed = youtubeUrl.trim();
  const match =
    trimmed.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([A-Za-z0-9_-]{11})/);
  const videoId = match?.[1];
  if (!videoId) return null;
  const params = new URLSearchParams({ rel: '0', modestbranding: '1' });
  if (typeof startSec === 'number' && Number.isFinite(startSec) && startSec >= 0) {
    params.set('start', String(Math.floor(startSec)));
  }
  if (typeof endSec === 'number' && Number.isFinite(endSec) && endSec > 0) {
    params.set('end', String(Math.floor(endSec)));
  }
  return `https://www.youtube.com/embed/${videoId}?${params.toString()}`;
}

const DAY_SCORES_STORAGE_PREFIX = 'roundone_thirty_day_scores_v1_';

export function loadThirtyDayRealScores(userId?: string | null): Record<number, number> {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return {};
    const raw = window.localStorage.getItem(`${DAY_SCORES_STORAGE_PREFIX}${userId || 'anon'}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: Record<number, number> = {};
    for (const [k, v] of Object.entries(parsed)) {
      const day = Number(k);
      if (Number.isInteger(day) && day >= 1 && day <= 30 && typeof v === 'number' && Number.isFinite(v)) {
        out[day] = Math.round(v);
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function saveThirtyDayRealScore(
  day: number,
  score: number,
  userId?: string | null,
): Record<number, number> {
  const current = loadThirtyDayRealScores(userId);
  if (!Number.isInteger(day) || day < 1 || day > 30 || !Number.isFinite(score)) {
    return current;
  }
  const next = { ...current, [day]: Math.round(score) };
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(`${DAY_SCORES_STORAGE_PREFIX}${userId || 'anon'}`, JSON.stringify(next));
    }
  } catch {
    // ignore storage errors
  }
  return next;
}
