import { describe, it, expect, vi } from 'vitest';
import { PoseTracker, type PoseDetector } from '../poseTracker';
import { FaultGate } from '../faultGate';
import { toCanvasPoint } from '../overlay';

const lm33 = () => Array.from({ length: 33 }, (_, i) => ({ x: i / 100, y: 0.5, z: 0, visibility: 1 }));
const fakeVideo = (t: number, readyState = 4) => ({ currentTime: t, readyState }) as unknown as HTMLVideoElement;

describe('PoseTracker', () => {
  it('returns null before init', () => {
    const t = new PoseTracker({ createDetector: async () => ({ detectForVideo: () => ({ landmarks: [lm33()] }) }) });
    expect(t.detect(fakeVideo(1), 100)).toBeNull();
  });

  it('returns 33 landmarks from the mocked detector', async () => {
    const detectForVideo = vi.fn(() => ({ landmarks: [lm33()] }));
    const t = new PoseTracker({ createDetector: async (): Promise<PoseDetector> => ({ detectForVideo }) });
    await t.init();
    expect(t.detect(fakeVideo(1), 100)).toHaveLength(33);
    expect(detectForVideo).toHaveBeenCalledTimes(1);
  });

  it('skips repeated video frames and non-increasing timestamps', async () => {
    const detectForVideo = vi.fn(() => ({ landmarks: [lm33()] }));
    const t = new PoseTracker({ createDetector: async () => ({ detectForVideo }) });
    await t.init();
    t.detect(fakeVideo(1), 100);
    expect(t.detect(fakeVideo(1), 200)).toBeNull(); // same frame
    expect(t.detect(fakeVideo(2), 100)).toBeNull(); // timestamp not increasing
    expect(t.detect(fakeVideo(2), 300)).toHaveLength(33);
    expect(detectForVideo).toHaveBeenCalledTimes(2);
  });

  it('returns null when no person is found or video is not ready', async () => {
    const t = new PoseTracker({ createDetector: async () => ({ detectForVideo: () => ({ landmarks: [] }) }) });
    await t.init();
    expect(t.detect(fakeVideo(1), 100)).toBeNull();
    expect(t.detect(fakeVideo(2, 1), 200)).toBeNull();
  });
});

describe('FaultGate', () => {
  it('needs persistence frames and respects cooldown', () => {
    const g = new FaultGate(3, 2000);
    expect(g.update('guard_drop', true, 0)).toBe(false);
    expect(g.update('guard_drop', true, 33)).toBe(false);
    expect(g.update('guard_drop', true, 66)).toBe(true);
    expect(g.update('guard_drop', true, 100)).toBe(false); // cooldown
    expect(g.update('guard_drop', true, 2100)).toBe(true);
    g.update('guard_drop', false, 2133);
    expect(g.update('guard_drop', true, 2166)).toBe(false); // streak reset
  });
});

describe('toCanvasPoint', () => {
  it('maps centre to centre', () => {
    const p = toCanvasPoint({ x: 0.5, y: 0.5 }, { width: 640, height: 480 }, { width: 480, height: 640 });
    expect(p.x).toBeCloseTo(240);
    expect(p.y).toBeCloseTo(320);
  });
  it('accounts for the cover crop of a landscape video in a portrait box', () => {
    // scale = max(480/640, 640/480) = 1.333 -> displayed 853x640, offX = -186.7
    const p = toCanvasPoint({ x: 0, y: 0 }, { width: 640, height: 480 }, { width: 480, height: 640 });
    expect(p.x).toBeCloseTo(-186.67, 1);
    expect(p.y).toBeCloseTo(0);
  });
});
