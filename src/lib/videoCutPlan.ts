/**
 * Part 14A: Server video cutting plan, scene/silence piece merging/capping,
 * upload status transitions, and coach recording instructions.
 */

export const MAX_UPLOAD_DURATION_SEC = 60 * 60; // 60 minutes
export const MAX_UPLOAD_SIZE_BYTES = 1024 * 1024 * 1024; // 1 GB
export const AUTO_CLIP_MIN_SEC = 10;
export const AUTO_CLIP_MAX_SEC = 180; // 3 minutes for auto-detected clips

export type CoachUploadStatus = 'queued' | 'processing' | 'ready' | 'failed';

export interface VideoCutSegment {
  title: string;
  startSec: number;
  endSec: number;
  durationSec: number;
}

export const RECORDING_INSTRUCTIONS: readonly string[] = [
  'Hold your phone sideways (landscape).',
  'Keep your full body in the frame from head to feet.',
  'Use good, even lighting so your punches and footwork are clear.',
  'Pause still for 3 seconds between drills.',
  'Say the drill name out loud at the start of each drill.',
  'One long take is fine (up to 60 minutes, max 1 GB MP4 or MOV).',
];

const ALLOWED_TRANSITIONS: Record<CoachUploadStatus, readonly CoachUploadStatus[]> = {
  queued: ['processing', 'failed'],
  processing: ['ready', 'failed'],
  ready: [],
  failed: ['queued'],
};

export function isValidUploadStatusTransition(
  from: CoachUploadStatus,
  to: CoachUploadStatus,
): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

/**
 * Parses a timestamp token like "0:45", "1:02:10", or "45" into seconds.
 * Returns null if not a valid timestamp.
 */
export function parseClipTimestamp(token: string): number | null {
  const clean = token.trim();
  if (!clean) return null;
  if (/^\d+$/.test(clean)) {
    return Number(clean);
  }
  const parts = clean.split(':');
  if (parts.length !== 2 && parts.length !== 3) return null;
  if (parts.some((p) => !/^\d{1,2}$/.test(p))) return null;
  const nums = parts.map(Number);
  if (parts.length === 2) {
    const [m, s] = nums;
    if (s >= 60) return null;
    return m * 60 + s;
  }
  const [h, m, s] = nums;
  if (m >= 60 || s >= 60) return null;
  return h * 3600 + m * 60 + s;
}

/** Builds a cut plan from coach-supplied timestamp lines (`0:45 Jab-cross`). */
export function buildCutPlanFromTimestamps(
  rawLines: string,
  videoDurationSec: number,
  options: { minSec?: number; maxSec?: number } = {},
): { segments: VideoCutSegment[]; warnings: string[] } {
  const minSec = options.minSec ?? AUTO_CLIP_MIN_SEC;
  const maxSec = options.maxSec ?? 600; // 10 min for manual/YT timestamps
  const warnings: string[] = [];

  const parsed: { startSec: number; title: string }[] = [];
  const seenTimes = new Set<number>();

  for (const rawLine of rawLines.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const match = line.match(/^(\d+(?::\d{1,2}){0,2})\s*[-–—:]?\s*(.*)$/);
    if (!match) continue; // lines without a time are ignored
    const sec = parseClipTimestamp(match[1]);
    if (sec === null) {
      warnings.push(`Could not read timestamp on line: "${line}"`);
      continue;
    }
    if (seenTimes.has(sec)) {
      warnings.push(`Duplicate timestamp ${match[1]} skipped.`);
      continue;
    }
    seenTimes.add(sec);
    const title = match[2].trim() || `Drill ${parsed.length + 1}`;
    parsed.push({ startSec: sec, title });
  }

  parsed.sort((a, b) => a.startSec - b.startSec);
  const segments: VideoCutSegment[] = [];

  for (let i = 0; i < parsed.length; i += 1) {
    const cur = parsed[i];
    const nextStart = i + 1 < parsed.length ? parsed[i + 1].startSec : Math.floor(videoDurationSec);
    const endSec = Math.min(Math.floor(videoDurationSec), nextStart);
    const durationSec = endSec - cur.startSec;

    if (durationSec < minSec) {
      warnings.push(`"${cur.title}" is shorter than ${minSec}s (${Math.max(0, durationSec)}s) and was skipped.`);
      continue;
    }
    if (durationSec > maxSec) {
      warnings.push(`"${cur.title}" exceeds ${Math.round(maxSec / 60)} min (${durationSec}s) and was capped.`);
      segments.push({
        title: cur.title,
        startSec: cur.startSec,
        endSec: cur.startSec + maxSec,
        durationSec: maxSec,
      });
      continue;
    }
    segments.push({ title: cur.title, startSec: cur.startSec, endSec, durationSec });
  }

  return { segments, warnings };
}

/**
 * Part 14A auto-detection: turns raw scene-change / silence cut points into clean clips:
 * - merges pieces shorter than 10 s into the adjacent piece
 * - caps pieces at 3 min (180 s) by splitting long runs
 * - names them "Drill 1", "Drill 2", ...
 */
export function buildCutPlanFromDetections(
  cutPointsSec: readonly number[],
  videoDurationSec: number,
): VideoCutSegment[] {
  const total = Math.max(0, Math.floor(videoDurationSec));
  if (total < AUTO_CLIP_MIN_SEC) return [];

  const points = Array.from(
    new Set(
      cutPointsSec
        .map((p) => Math.floor(p))
        .filter((p) => Number.isFinite(p) && p > 0 && p < total),
    ),
  ).sort((a, b) => a - b);

  // Initial raw ranges
  const boundaries = [0, ...points, total];
  const merged: { startSec: number; endSec: number }[] = [];

  for (let i = 0; i < boundaries.length - 1; i += 1) {
    const startSec = boundaries[i];
    const endSec = boundaries[i + 1];
    if (endSec - startSec < AUTO_CLIP_MIN_SEC) {
      if (merged.length > 0) {
        merged[merged.length - 1].endSec = endSec;
      } else if (i + 2 < boundaries.length) {
        boundaries[i + 1] = startSec; // merge forward into next piece
      }
      continue;
    }
    merged.push({ startSec, endSec });
  }

  // Cap every piece at AUTO_CLIP_MAX_SEC (180s)
  const capped: { startSec: number; endSec: number }[] = [];
  for (const piece of merged) {
    let cur = piece.startSec;
    while (piece.endSec - cur > AUTO_CLIP_MAX_SEC) {
      capped.push({ startSec: cur, endSec: cur + AUTO_CLIP_MAX_SEC });
      cur += AUTO_CLIP_MAX_SEC;
    }
    if (piece.endSec - cur >= AUTO_CLIP_MIN_SEC) {
      capped.push({ startSec: cur, endSec: piece.endSec });
    } else if (capped.length > 0 && piece.endSec > cur) {
      capped[capped.length - 1].endSec = piece.endSec;
    }
  }

  return capped.map((seg, idx) => ({
    title: `Drill ${idx + 1}`,
    startSec: seg.startSec,
    endSec: seg.endSec,
    durationSec: seg.endSec - seg.startSec,
  }));
}
