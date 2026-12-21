// @vitest-environment happy-dom
import React from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import {
  buildTrimmedYouTubeEmbedUrl,
  formatSecondsToMmSs,
  parseMmSsToSeconds,
  resolveVideoTrim,
  shouldPauseAtTrimEnd,
} from '../videoTrim';
import { SoftTrimVideoPlayer } from '../../components/pilot/SoftTrimVideoPlayer';

describe('Part 5: Video soft trim helpers and player', () => {
  it('parses and formats mm:ss and hh:mm:ss timestamps', () => {
    expect(parseMmSsToSeconds('0:45')).toBe(45);
    expect(parseMmSsToSeconds('2:10')).toBe(130);
    expect(parseMmSsToSeconds('1:02:10')).toBe(3730);
    expect(parseMmSsToSeconds('90')).toBe(90);
    expect(parseMmSsToSeconds('2:75')).toBeNull();
    expect(parseMmSsToSeconds('')).toBeNull();
    expect(formatSecondsToMmSs(45)).toBe('0:45');
    expect(formatSecondsToMmSs(130)).toBe('2:10');
    expect(formatSecondsToMmSs(3730)).toBe('1:02:10');
  });

  it('ignores endSec and warns when endSec <= startSec or past duration', () => {
    const ok = resolveVideoTrim(10, 40, 120);
    expect(ok).toEqual({ startSec: 10, endSec: 40, warning: null });

    const reversed = resolveVideoTrim(40, 20, 120);
    expect(reversed.endSec).toBeNull();
    expect(reversed.warning).toContain('End time must be after start time');

    const pastEnd = resolveVideoTrim(10, 150, 120);
    expect(pastEnd.endSec).toBeNull();
    expect(pastEnd.warning).toContain('past the video length');
  });

  it('builds YouTube embed URL with start/end and replays on Play again', () => {
    const url = buildTrimmedYouTubeEmbedUrl('https://www.youtube.com/embed/abc123', 45, 110);
    expect(url).toContain('start=45');
    expect(url).toContain('end=110');

    render(
      <SoftTrimVideoPlayer
        title="Jab drill"
        url="https://www.youtube.com/watch?v=dQw4w9WgXcQ"
        sourceType="youtube"
        startSec={45}
        endSec={110}
      />,
    );
    const iframe = screen.getByTestId('soft-trim-youtube-iframe');
    expect(iframe.getAttribute('src')).toContain('start=45');
    expect(iframe.getAttribute('src')).toContain('end=110');

    fireEvent.click(screen.getByTestId('soft-trim-play-again'));
    const replayed = screen.getByTestId('soft-trim-youtube-iframe');
    expect(replayed.getAttribute('src')).toContain('replay=1');
  });

  it('checks HTML5 video pause condition at endSec', () => {
    expect(shouldPauseAtTrimEnd(39.5, 10, 40, 120)).toBe(false);
    expect(shouldPauseAtTrimEnd(40.0, 10, 40, 120)).toBe(true);
    expect(shouldPauseAtTrimEnd(50, 40, 20, 120)).toBe(false);
  });
});
