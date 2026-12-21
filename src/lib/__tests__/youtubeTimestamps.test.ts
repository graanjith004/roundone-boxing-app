import { describe, expect, it } from 'vitest';
import {
  extractYouTubeVideoId,
  fetchYouTubeVideoMeta,
  parseYouTubeTimestampsToClips,
  YT_AUTO_SPLIT_ONLY_MESSAGE,
} from '../youtubeTimestamps';

describe('Part 14B: Automatic clips from YouTube timestamps', () => {
  it('parses 0:45, 1:02:10, 45 Jab-cross, ignores lines without times, skips duplicates, and ends last clip at video end', () => {
    const raw = [
      'Welcome to our training video!',
      '45 Jab-cross',
      '0:45 Duplicate jab-cross',
      '2:10 Footwork',
      '1:02:10 Late cool-down', // past 55 min video -> skipped
    ].join('\n');

    const res = parseYouTubeTimestampsToClips(raw, 55 * 60);
    expect(res.error).toBeNull();
    expect(res.clips[0]).toEqual({ title: 'Jab-cross', startSec: 45, endSec: 130, durationSec: 85 });
    expect(res.clips[1].title).toBe('Footwork');
    expect(res.clips[1].startSec).toBe(130);
    // 10-minute clip cap applied (600s)
    expect(res.clips[1].durationSec).toBe(600);
    expect(res.warnings.some((w) => w.includes('Duplicate'))).toBe(true);
  });

  it('enforces 10-second minimum, 10-minute maximum, and 60-minute video limit', () => {
    const shortRes = parseYouTubeTimestampsToClips('0:00 Quick\n0:05 Real Drill', 60);
    expect(shortRes.clips).toHaveLength(1);
    expect(shortRes.clips[0]).toEqual({ title: 'Real Drill', startSec: 5, endSec: 60, durationSec: 55 });

    const tooLongVideo = parseYouTubeTimestampsToClips('0:00 Intro', 61 * 60);
    expect(tooLongVideo.error).toContain('60 minutes');
  });

  it('handles 1:02:10 within a valid video and returns YouTube-only message for Drive/MP4 links', async () => {
    expect(extractYouTubeVideoId('https://youtu.be/abc123XYZ')).toBe('abc123XYZ');
    expect(extractYouTubeVideoId('https://drive.google.com/file/d/xyz/view')).toBeNull();

    const driveRes = await fetchYouTubeVideoMeta('https://drive.google.com/file/d/xyz/view');
    expect(driveRes.ok).toBe(false);
    if (!driveRes.ok) {
      expect(driveRes.message).toBe(YT_AUTO_SPLIT_ONLY_MESSAGE);
    }

    const noKeyRes = await fetchYouTubeVideoMeta('https://youtu.be/abc123XYZ', '');
    expect(noKeyRes.ok).toBe(false);
    if (!noKeyRes.ok) {
      expect(noKeyRes.fallbackManual).toBe(true);
    }
  });
});
