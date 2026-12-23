// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
  buildFallbackWebVtt,
  getActiveSubtitleCue,
  isValidWebVtt,
  parseWebVttCues,
} from '../videoSubtitles';
import {
  CoachSubtitlesEditor,
  VideoCcOverlayAndButton,
} from '../../components/marketplace/VideoSubtitlesControls';

afterEach(() => cleanup());

describe('Marketplace v3 Part 8.2: Subtitles for coach videos (WebVTT + CC button)', () => {
  it('parses WebVTT cues and selects the active cue for a given timestamp', () => {
    const vtt = `WEBVTT\n\n00:00:01.000 --> 00:00:04.500\nKeep your chin tucked.\n\n00:00:05.000 --> 00:00:09.000\nSnap the jab straight back.\n`;
    expect(isValidWebVtt(vtt)).toBe(true);
    const cues = parseWebVttCues(vtt);
    expect(cues).toHaveLength(2);
    expect(getActiveSubtitleCue(cues, 2.5)?.text).toBe('Keep your chin tucked.');
    expect(getActiveSubtitleCue(cues, 7.0)?.text).toBe('Snap the jab straight back.');
    expect(getActiveSubtitleCue(cues, 12.0)).toBeNull();
  });

  it('toggles CC button between OFF, EN, and TA captions and triggers Make subtitles', async () => {
    const enVtt = buildFallbackWebVtt('Jab Drill', 'en');
    const taVtt = buildFallbackWebVtt('Jab Drill', 'ta');

    render(<VideoCcOverlayAndButton tracks={{ enVtt, taVtt }} currentTimeSec={2} />);
    const ccBtn = screen.getByTestId('video-cc-btn');
    expect(ccBtn.textContent).toContain('OFF');
    expect(screen.queryByTestId('video-cc-caption')).toBeNull();

    fireEvent.click(ccBtn);
    expect(ccBtn.textContent).toContain('EN');
    expect(screen.getByTestId('video-cc-caption').textContent).toContain('Jab Drill');

    fireEvent.click(ccBtn);
    expect(ccBtn.textContent).toContain('TA');
    expect(screen.getByTestId('video-cc-caption').textContent).toContain('கார்ட்');

    cleanup();
    let calledWithTamil = false;
    render(
      <CoachSubtitlesEditor
        videoId="v1"
        tracks={{}}
        onUploadVtt={async () => undefined}
        onMakeSubtitles={async ({ includeTamil }) => {
          calledWithTamil = includeTamil;
          return { enVtt, taVtt };
        }}
      />,
    );
    fireEvent.click(screen.getByTestId('make-subtitles-btn'));
    await screen.findByTestId('subtitles-status-msg');
    expect(calledWithTamil).toBe(true);
  });
});
