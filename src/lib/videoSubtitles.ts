export interface SubtitleCue {
  startSec: number;
  endSec: number;
  text: string;
}

export interface VideoSubtitleTracks {
  enVtt?: string | null;
  taVtt?: string | null;
}

export function isValidWebVtt(content: string): boolean {
  return content.trimStart().startsWith('WEBVTT');
}

function parseVttTime(token: string): number | null {
  const clean = token.trim().replace(',', '.');
  const parts = clean.split(':');
  if (parts.length !== 2 && parts.length !== 3) return null;
  const nums = parts.map(Number);
  if (nums.some((n) => !Number.isFinite(n) || n < 0)) return null;
  return parts.length === 2
    ? nums[0] * 60 + nums[1]
    : nums[0] * 3600 + nums[1] * 60 + nums[2];
}

export function parseWebVttCues(raw: string): SubtitleCue[] {
  if (!isValidWebVtt(raw)) return [];
  const blocks = raw.replace(/\r\n/g, '\n').split(/\n\n+/);
  const cues: SubtitleCue[] = [];
  for (const block of blocks) {
    const lines = block
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const timeIdx = lines.findIndex((l) => l.includes('-->'));
    if (timeIdx < 0) continue;
    const [startRaw, endRaw] = lines[timeIdx].split('-->').map((s) => s.trim().split(' ')[0]);
    const startSec = parseVttTime(startRaw);
    const endSec = parseVttTime(endRaw);
    if (startSec === null || endSec === null || endSec <= startSec) continue;
    const text = lines.slice(timeIdx + 1).join(' ').trim();
    if (!text) continue;
    cues.push({ startSec, endSec, text });
  }
  return cues;
}

export function getActiveSubtitleCue(
  cues: readonly SubtitleCue[],
  currentTimeSec: number,
): SubtitleCue | null {
  for (const cue of cues) {
    if (currentTimeSec >= cue.startSec && currentTimeSec <= cue.endSec) {
      return cue;
    }
  }
  return null;
}

export function buildFallbackWebVtt(title: string, language: 'en' | 'ta'): string {
  if (language === 'ta') {
    return `WEBVTT\n\n00:00:00.000 --> 00:00:05.000\n${title}: கார்ட் நிலையில் இருங்கள் மற்றும் பயிற்சியாளரைப் பின்தொடரவும்.\n`;
  }
  return `WEBVTT\n\n00:00:00.000 --> 00:00:05.000\n${title}: Keep your guard high and follow the coach cues.\n`;
}
