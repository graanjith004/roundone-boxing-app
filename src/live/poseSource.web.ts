import type { PoseLandmarker } from '@mediapipe/tasks-vision';

import { MEDIAPIPE_INDEX, poseFrom, type Pose } from './pose.ts';

// Google MediaPipe Pose Landmarker, run in the browser. The video never leaves the device.
const LIBRARY_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/vision_bundle.mjs';
const WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm';
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

type Library = typeof import('@mediapipe/tasks-vision');

// The app's bundler cannot compile the library's own dynamic imports, so it is loaded from
// the CDN when the camera starts instead of being bundled. The package is installed only for its types.
const importFromUrl = new Function('url', 'return import(url)') as (url: string) => Promise<Library>;

let loading: Promise<PoseLandmarker> | null = null;

/** Loads the model once; later calls reuse it. */
export function loadPoseModel(): Promise<PoseLandmarker> {
  if (!loading) {
    loading = importFromUrl(LIBRARY_URL)
      .then(async (mediapipe) => {
        const vision = await mediapipe.FilesetResolver.forVisionTasks(WASM_URL);
        return mediapipe.PoseLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: MODEL_URL, delegate: 'GPU' },
          runningMode: 'VIDEO',
          numPoses: 1,
        });
      })
      .catch((error: unknown) => {
        loading = null; // let the next attempt try again
        throw error;
      });
  }
  return loading;
}

/** Runs the model on the current video frame. `timeMs` must increase on every call. */
export function detectPose(model: PoseLandmarker, video: HTMLVideoElement, timeMs: number): Pose | null {
  const landmarks = model.detectForVideo(video, timeMs).landmarks[0];
  if (!landmarks) return null;
  return poseFrom(MEDIAPIPE_INDEX, (i) => {
    const p = landmarks[i];
    return p ? { x: p.x, y: p.y, score: p.visibility ?? 0 } : undefined;
  });
}
