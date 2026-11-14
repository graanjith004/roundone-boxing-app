// Pose data shared by every pose source (MediaPipe on the web, a TFLite model on the phone).

export const JOINTS = [
  'nose',
  'leftShoulder', 'rightShoulder',
  'leftElbow', 'rightElbow',
  'leftWrist', 'rightWrist',
  'leftHip', 'rightHip',
  'leftKnee', 'rightKnee',
  'leftAnkle', 'rightAnkle',
] as const;
export type Joint = (typeof JOINTS)[number];

/** x and y run 0 to 1 across the picture, with y growing downwards. */
export interface Point {
  x: number;
  y: number;
  /** How sure the model is that the joint is where it says, 0 to 1. */
  score: number;
}
export type Pose = Record<Joint, Point>;

export type Side = 'left' | 'right';
export type Stance = 'orthodox' | 'southpaw';

/** The punching hand at the back: right for orthodox, left for southpaw. */
export function rearSide(stance: Stance): Side {
  return stance === 'orthodox' ? 'right' : 'left';
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function midpoint(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, score: Math.min(a.score, b.score) };
}

/** The angle at joint b, in degrees: 180 is a straight arm. */
export function angle(a: Point, b: Point, c: Point): number {
  const v1x = a.x - b.x;
  const v1y = a.y - b.y;
  const v2x = c.x - b.x;
  const v2y = c.y - b.y;
  const mag = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
  if (mag === 0) return 180;
  return (Math.acos(Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / mag))) * 180) / Math.PI;
}

/** How far point p is from the line through a and b. */
export function distanceFromLine(p: Point, a: Point, b: Point): number {
  const length = distance(a, b);
  if (length === 0) return distance(p, a);
  return Math.abs((b.x - a.x) * (a.y - p.y) - (a.x - p.x) * (b.y - a.y)) / length;
}

/**
 * MediaPipe Pose Landmarker gives 33 landmarks; these are the ones we use.
 * https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker
 */
export const MEDIAPIPE_INDEX: Record<Joint, number> = {
  nose: 0,
  leftShoulder: 11, rightShoulder: 12,
  leftElbow: 13, rightElbow: 14,
  leftWrist: 15, rightWrist: 16,
  leftHip: 23, rightHip: 24,
  leftKnee: 25, rightKnee: 26,
  leftAnkle: 27, rightAnkle: 28,
};

/** MoveNet gives 17 keypoints in this order (COCO). */
export const MOVENET_INDEX: Record<Joint, number> = {
  nose: 0,
  leftShoulder: 5, rightShoulder: 6,
  leftElbow: 7, rightElbow: 8,
  leftWrist: 9, rightWrist: 10,
  leftHip: 11, rightHip: 12,
  leftKnee: 13, rightKnee: 14,
  leftAnkle: 15, rightAnkle: 16,
};

/** Builds a Pose from a model's landmark list. `read` returns one landmark by its index. */
export function poseFrom(index: Record<Joint, number>, read: (i: number) => Point | undefined): Pose | null {
  const pose = {} as Pose;
  for (const joint of JOINTS) {
    const point = read(index[joint]);
    if (!point) return null;
    pose[joint] = point;
  }
  return pose;
}
