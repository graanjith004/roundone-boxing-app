/**
 * Part 14B: Automatic clips from YouTube timestamps (uses Part 5 soft trim — zero re-encoding).
 */
import { buildCutPlanFromTimestamps, VideoCutSegment } from './videoCutPlan';

export const YT_MAX_VIDEO_SEC = 60 * 60; // 60 minutes
export const YT_MIN_CLIP_SEC = 10; // 10 seconds
export const YT_MAX_CLIP_SEC = 10 * 60; // 10 minutes

export const YT_AUTO_SPLIT_ONLY_MESSAGE =
  'Auto-split works with YouTube videos. For other links, add the timestamps manually.';

export const YT_UPLOAD_INSTRUCTIONS =
  'Upload one long video to YouTube. In the description, write one line per drill like 0:45 Jab-cross or 2:10 Footwork. Each line becomes a clip. Keep the title short. Limits: one video up to 60 minutes; each clip 10 seconds to 10 minutes; lines without a time are ignored.';

export function extractYouTubeVideoId(url: string): string | null {
  try {
    const u = new URL(url.trim());
    const host = u.hostname.replace(/^www\./, '');
    if (host === 'youtu.be') {
      const id = u.pathname.replace(/^\/+/, '').split('/')[0];
      return id || null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com') {
      if (u.pathname === '/watch') return u.searchParams.get('v');
      const m = u.pathname.match(/^\/(embed|shorts|live)\/([^/?]+)/);
      if (m?.[2]) return m[2];
    }
    return null;
  } catch {
    return null;
  }
}

export function isYouTubeUrl(url: string): boolean {
  return extractYouTubeVideoId(url) !== null;
}

/** Parses ISO 8601 YouTube duration like PT12M30S into seconds. */
export function parseIso8601DurationSec(iso: string): number {
  const m = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!m) return 0;
  return Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0);
}

export function parseYouTubeTimestampsToClips(
  rawText: string,
  videoDurationSec: number,
): { clips: VideoCutSegment[]; warnings: string[]; error: string | null } {
  if (!Number.isFinite(videoDurationSec) || videoDurationSec <= 0) {
    return { clips: [], warnings: [], error: 'Enter the video length (up to 60 minutes) to split clips.' };
  }
  if (videoDurationSec > YT_MAX_VIDEO_SEC) {
    return { clips: [], warnings: [], error: 'Videos longer than 60 minutes cannot be auto-split in the pilot.' };
  }
  const { segments, warnings } = buildCutPlanFromTimestamps(rawText, videoDurationSec, {
    minSec: YT_MIN_CLIP_SEC,
    maxSec: YT_MAX_CLIP_SEC,
  });
  return { clips: segments, warnings, error: null };
}

export async function fetchYouTubeVideoMeta(
  url: string,
  apiKey?: string,
): Promise<
  | { ok: true; description: string; durationSec: number }
  | { ok: false; fallbackManual: boolean; message: string }
> {
  const videoId = extractYouTubeVideoId(url);
  if (!videoId) {
    return { ok: false, fallbackManual: false, message: YT_AUTO_SPLIT_ONLY_MESSAGE };
  }
  const key = (apiKey ?? (import.meta.env?.VITE_YOUTUBE_API_KEY as string | undefined) ?? '').trim();
  if (!key) {
    return {
      ok: false,
      fallbackManual: true,
      message: 'Paste the timestamps manually below.',
    };
  }
  try {
    const endpoint = `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails&id=${encodeURIComponent(videoId)}&key=${encodeURIComponent(key)}`;
    const res = await fetch(endpoint);
    if (!res.ok) {
      return { ok: false, fallbackManual: true, message: 'Could not read YouTube description. Paste the timestamps manually.' };
    }
    const data = (await res.json()) as {
      items?: Array<{ snippet?: { description?: string }; contentDetails?: { duration?: string } }>;
    };
    const item = data.items?.[0];
    if (!item) {
      return { ok: false, fallbackManual: true, message: 'Video not found. Paste the timestamps manually.' };
    }
    return {
      ok: true,
      description: item.snippet?.description ?? '',
      durationSec: parseIso8601DurationSec(item.contentDetails?.duration ?? ''),
    };
  } catch {
    return { ok: false, fallbackManual: true, message: 'Network error reading YouTube. Paste the timestamps manually.' };
  }
}
