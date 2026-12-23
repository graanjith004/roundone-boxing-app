// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
  ReviewableClipItem,
  renameReviewClip,
  reorderReviewClip,
  shouldSkipCuttingForShortVideo,
  updateReviewClipCutWindow,
} from '../coachVideoUpload';
import { LongVideoUploadPanel } from '../../components/pilot/LongVideoUploadPanel';

afterEach(() => cleanup());

describe('Marketplace v3 Part 8.3: Long & short video upload and clip review', () => {
  it('skips cutting for short videos under 3 minutes (180s) and cuts longer videos', () => {
    expect(shouldSkipCuttingForShortVideo(45)).toBe(true);
    expect(shouldSkipCuttingForShortVideo(179)).toBe(true);
    expect(shouldSkipCuttingForShortVideo(180)).toBe(false);
    expect(shouldSkipCuttingForShortVideo(600)).toBe(false);
  });

  it('renames, reorders, re-cuts, and publishes clips to club', async () => {
    const clips: ReviewableClipItem[] = [
      { id: 'c1', clubId: 'club-1', title: 'Drill 1', startSec: 0, endSec: 60, order: 0, published: false },
      { id: 'c2', clubId: 'club-1', title: 'Drill 2', startSec: 60, endSec: 120, order: 1, published: false },
    ];
    const renamed = renameReviewClip(clips, 'c1', 'Jab Basics');
    expect(renamed[0].title).toBe('Jab Basics');

    const reordered = reorderReviewClip(renamed, 'c2', 'up');
    expect(reordered[0].id).toBe('c2');

    const recut = updateReviewClipCutWindow(reordered, 'c1', 10, 55);
    expect(recut.find((c) => c.id === 'c1')?.startSec).toBe(10);
    expect(recut.find((c) => c.id === 'c1')?.endSec).toBe(55);

    let publishedCount = 0;
    render(
      <LongVideoUploadPanel
        clubId="club-1"
        initialReviewClips={clips}
        onPublishClips={async (list) => {
          publishedCount = list.length;
        }}
      />,
    );
    fireEvent.change(screen.getByTestId('review-clip-title-c1'), {
      target: { value: 'High Guard Drill' },
    });
    fireEvent.click(screen.getByTestId('publish-clips-btn'));
    await screen.findByTestId('clips-published-msg');
    expect(publishedCount).toBe(2);
  });
});
