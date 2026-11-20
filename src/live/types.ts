export interface Landmark {
  x: number;
  y: number;
  z: number;
  visibility?: number;
}

export type LandmarkList = Landmark[];

export type MistakeType = 
  | 'guard_drop'
  | 'elbow_flare'
  | 'stance_width'
  | 'no_hip_turn'
  | 'chin_up';

export type Severity = 'low' | 'medium' | 'high';

export interface DetectedFault {
  type: MistakeType;
  ts: number;
  severity: Severity;
  message: string;
}

// MediaPipe 33 landmark standard indices
export const POSE_INDEX = {
  NOSE: 0,
  LEFT_EYE: 2,
  RIGHT_EYE: 5,
  MOUTH_LEFT: 9,
  MOUTH_RIGHT: 10,
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_ELBOW: 13,
  RIGHT_ELBOW: 14,
  LEFT_WRIST: 15,
  RIGHT_WRIST: 16,
  LEFT_HIP: 23,
  RIGHT_HIP: 24,
  LEFT_KNEE: 25,
  RIGHT_KNEE: 26,
  LEFT_ANKLE: 27,
  RIGHT_ANKLE: 28,
};
