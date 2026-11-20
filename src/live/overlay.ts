import type { Landmark } from './types';

/**
 * Maps a normalized landmark (0..1 of the video frame) to canvas pixels when the
 * video is shown with CSS `object-fit: cover` inside a box of the canvas size.
 */
export function toCanvasPoint(
  lm: Pick<Landmark, 'x' | 'y'>,
  video: { width: number; height: number },
  canvas: { width: number; height: number },
): { x: number; y: number } {
  if (!video.width || !video.height) return { x: lm.x * canvas.width, y: lm.y * canvas.height };
  const scale = Math.max(canvas.width / video.width, canvas.height / video.height);
  const dispW = video.width * scale;
  const dispH = video.height * scale;
  const offX = (canvas.width - dispW) / 2;
  const offY = (canvas.height - dispH) / 2;
  return { x: offX + lm.x * dispW, y: offY + lm.y * dispH };
}
