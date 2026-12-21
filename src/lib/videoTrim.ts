/** Pure helpers for Part 5: Video soft trim (mm:ss parsing, validation, YouTube & HTML5 trim). */

export interface VideoTrimRange {
  startSec: number | null;
  endSec: number | null;
  warning: string | null;
}

/** Parses "mm:ss", "hh:mm:ss", or plain seconds into whole non-negative seconds, or null if empty/invalid. */
export function parseMmSsToSeconds(raw: string | null | undefined): number | null {
  const s = (raw ?? '').trim();
  if (!s) return null;
  if (/^\d+$/.test(s)) {
    const n = Number(s);
    return Number.isFinite(n) && n >= 0 ? Math.floor(n) : null;
  }
  const parts = s.split(':').map((p) => p.trim());
  if (parts.length !== 2 && parts.length !== 3) return null;
  const nums = parts.map((p) => (/^\d+$/.test(p) ? Number(p) : NaN));
  if (nums.some((n) => !Number.isFinite(n) || n < 0)) return null;
  if (nums.length === 2) {
    const [mm, ss] = nums;
    if (ss >= 60) return null;
    return mm * 60 + ss;
  }
  const [hh, mm, ss] = nums;
  if (mm >= 60 || ss >= 60) return null;
  return hh * 3600 + mm * 60 + ss;
}

/** Formats seconds as mm:ss (or h:mm:ss if >= 3600s). */
export function formatSecondsToMmSs(sec: number | null | undefined): string {
  if (typeof sec !== 'number' || !Number.isFinite(sec) || sec < 0) return '';
  const total = Math.floor(sec);
  const hh = Math.floor(total / 3600);
  const mm = Math.floor((total % 3600) / 60);
  const ss = total % 60;
  if (hh > 0) {
    return `${hh}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
  }
  return `${mm}:${String(ss).padStart(2, '0')}`;
}

/**
 * Validates startSec and endSec against optional known video duration.
 * If endSec <= startSec or endSec > durationSec, ignores endSec and returns a coach warning.
 */
export function resolveVideoTrim(
  startSec: number | null | undefined,
  endSec: number | null | undefined,
  durationSec?: number | null,
): VideoTrimRange {
  const cleanStart =
    typeof startSec === 'number' && Number.isFinite(startSec) && startSec >= 0
      ? Math.floor(startSec)
      : null;
  const rawEnd =
    typeof endSec === 'number' && Number.isFinite(endSec) && endSec >= 0
      ? Math.floor(endSec)
      : null;

  if (rawEnd === null) {
    return { startSec: cleanStart, endSec: null, warning: null };
  }

  const effectiveStart = cleanStart ?? 0;
  if (rawEnd <= effectiveStart) {
    return {
      startSec: cleanStart,
      endSec: null,
      warning: 'End time must be after start time; end time will be ignored.',
    };
  }

  if (typeof durationSec === 'number' && Number.isFinite(durationSec) && durationSec > 0 && rawEnd > durationSec) {
    return {
      startSec: cleanStart,
      endSec: null,
      warning: 'End time is past the video length; end time will be ignored.',
    };
  }

  return { startSec: cleanStart, endSec: rawEnd, warning: null };
}

/** Appends YouTube embed start & end parameters cleanly. */
export function buildTrimmedYouTubeEmbedUrl(
  baseEmbedUrl: string,
  startSec?: number | null,
  endSec?: number | null,
  replayNonce?: number,
): string {
  const trim = resolveVideoTrim(startSec, endSec);
  try {
    const url = new URL(baseEmbedUrl);
    if (trim.startSec !== null && trim.startSec > 0) {
      url.searchParams.set('start', String(trim.startSec));
    }
    if (trim.endSec !== null) {
      url.searchParams.set('end', String(trim.endSec));
    }
    if (replayNonce && replayNonce > 0) {
      url.searchParams.set('autoplay', '1');
      url.searchParams.set('replay', String(replayNonce));
    }
    return url.toString();
  } catch {
    return baseEmbedUrl;
  }
}

/** Checks whether an HTML5 video should pause because it reached endSec. */
export function shouldPauseAtTrimEnd(
  currentTimeSec: number,
  startSec?: number | null,
  endSec?: number | null,
  durationSec?: number | null,
): boolean {
  const trim = resolveVideoTrim(startSec, endSec, durationSec);
  if (trim.endSec === null) return false;
  return currentTimeSec >= trim.endSec;
}
