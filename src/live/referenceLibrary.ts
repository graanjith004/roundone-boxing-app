import { Landmark, LandmarkList, POSE_INDEX as P } from './types';
import type { Stance } from './reference';

/**
 * RoundOne Standardized Boxing Reference Library & Permission Ledger.
 *
 * IMPORTANT GOVERNANCE RULES (Phases 3, 4, 5, 16):
 * 1. Permission for displaying a video, analyzing pose landmarks, and training ML models
 *    are tracked as STRICTLY SEPARATE booleans.
 * 2. Publicly accessible YouTube/Instagram URLs NEVER imply permission to download,
 *    store, process, or train models.
 * 3. RoundOne's initial standardized reference profiles are constructed from recognized
 *    amateur coaching fundamentals (IBA, England Boxing, Boxing Canada) — NOT scraped
 *    unauthorized pro boxer footage and NOT fabricated ML training.
 */

export type CameraAngle = 'front' | '45-degree' | 'side';

export type TechniqueId =
  | 'stance_orthodox'
  | 'stance_southpaw'
  | 'guard'
  | 'jab'
  | 'cross'
  | 'hook'
  | 'uppercut'
  | 'combo_jab_cross'
  | 'combo_jab_hook'
  | 'combo_jab_cross_hook';

export type TechniqueCategory = 'stance' | 'guard' | 'punch' | 'combination';

export type PermissionStatus =
  | 'roundone_owned'
  | 'authorized_contributor'
  | 'licensed'
  | 'research_reference_only'
  | 'pending_authorization';

export interface ReferencePermissions {
  /** Permitted to display original media or visual asset to end users. */
  display: boolean;
  /** Permitted to run pose detection / biomechanical extraction on media. */
  analysis: boolean;
  /** Permitted to use extracted data/media for ML model training (strictly separate!). */
  modelTraining: boolean;
}

export type MovementPhaseId =
  | 'starting_guard'
  | 'initiation'
  | 'extension'
  | 'peak_extension'
  | 'retraction'
  | 'recovery';

export interface NormalizedJointPoint {
  /** Body-relative X coordinate: 0 = torso center, +1 = forward toward target, -1 = backward. */
  x: number;
  /** Body-relative Y coordinate: 0 = shoulder line, +1 = downward by 1 torso height, -1 = upward. */
  y: number;
}

/**
 * Simplified normalized upper-body skeleton pose for side-by-side phase comparison UI
 * (head, lead/rear shoulders, elbows, wrists, hips).
 */
export interface ReferencePhasePose {
  phase: MovementPhaseId;
  label: string;
  /** Typical normalized time offset within a crisp jab (0.0 -> 1.0). */
  normalizedTime: number;
  cue: string;
  joints: {
    head: NormalizedJointPoint;
    leadShoulder: NormalizedJointPoint;
    rearShoulder: NormalizedJointPoint;
    leadElbow: NormalizedJointPoint;
    rearElbow: NormalizedJointPoint;
    leadWrist: NormalizedJointPoint;
    rearWrist: NormalizedJointPoint;
    leadHip: NormalizedJointPoint;
    rearHip: NormalizedJointPoint;
  };
  targetMetrics: {
    leadElbowAngleDeg: [number, number];
    rearHandDropTorso: [number, number];
    leadWristHeightTorso: [number, number];
    torsoLeanDeg: [number, number];
  };
}

export interface JabCriterionSpec {
  id:
    | 'starting_guard'
    | 'extension'
    | 'trajectory'
    | 'rear_hand_protection'
    | 'retraction'
    | 'recovery'
    | 'balance';
  label: string;
  simpleDescription: string;
  /** Configurable initial product weight (sums to 1.0 across all 7 criteria). */
  weight: number;
  /** Which camera angles can reliably observe this criterion. */
  observableAngles: CameraAngle[];
  /** Human-readable coaching target range. */
  targetSummary: string;
}

export interface CoachValidationRecord {
  status: 'pending_coach_calibration' | 'partially_validated' | 'coach_validated';
  reviewers: string[];
  notes: string;
  lastUpdated: string;
}

export interface ReferenceVideoMetadata {
  sourceType:
    | 'roundone_standard_model'
    | 'coach_direct_upload'
    | 'authorized_coach'
    | 'authorized_pro_boxer'
    | 'licensed_library'
    | 'public_research_reference';
  creator: string;
  originalUrl: string | null;
  durationMs: number | null;
  fps: number | null;
  resolution: string | null;
  storedVideoFile: boolean;
  attribution: string;
}

export interface TechniqueReferenceProfile {
  referenceId: string;
  techniqueId: TechniqueId;
  category: TechniqueCategory;
  name: string;
  priority: 1 | 2 | 3;
  implementationStatus: 'active_scoring' | 'foundation_reference' | 'planned';
  version: string;
  supportedStances: Stance[];
  recommendedCameraAngles: CameraAngle[];
  supportedCameraAngles: CameraAngle[];
  videoMetadata: ReferenceVideoMetadata;
  permissionStatus: PermissionStatus;
  permissions: ReferencePermissions;
  /** Required MediaPipe landmarks to evaluate this technique (never requires full body unnecessarily). */
  requiredLandmarks: number[];
  /** Optional landmarks that improve accuracy/confidence when visible. */
  optionalLandmarks: number[];
  /** Ideal movement timing parameters in milliseconds. */
  timingMs: {
    minDurationMs: number;
    idealExtensionMs: [number, number];
    idealRetractionMs: [number, number];
    maxTotalDurationMs: number;
    maxRecoveryWindowMs: number;
  };
  /** Standardized 6-phase sequence and body-relative keyframes. */
  phases: ReferencePhasePose[];
  /** Configurable scoring criteria & weights (present for active scoring techniques). */
  criteria: JabCriterionSpec[];
  coachValidation: CoachValidationRecord;
}

/**
 * Initial configurable product weights for Jab scoring (Phase 10).
 * Explicitly documented as product defaults — NOT an official boxing federation standard.
 */
export const DEFAULT_JAB_CRITERIA: JabCriterionSpec[] = [
  {
    id: 'starting_guard',
    label: 'Starting Guard',
    simpleDescription: 'Hands start at cheek/chin height with elbows tucked and no pre-punch dip.',
    weight: 0.15,
    observableAngles: ['front', '45-degree', 'side'],
    targetSummary: 'Fists near chin line, chin tucked, zero wind-up dip',
  },
  {
    id: 'extension',
    label: 'Lead-Arm Extension',
    simpleDescription: 'Lead arm reaches straight out near full extension without over-locking.',
    weight: 0.20,
    observableAngles: ['45-degree', 'side'],
    targetSummary: 'Elbow angle 155°–175° and full torso-relative reach',
  },
  {
    id: 'trajectory',
    label: 'Punch Trajectory',
    simpleDescription: 'Fist travels on a straight, direct line without looping or flaring the elbow.',
    weight: 0.15,
    observableAngles: ['front', '45-degree', 'side'],
    targetSummary: 'Linearity ≥ 0.88, minimal vertical drop or elbow flare',
  },
  {
    id: 'rear_hand_protection',
    label: 'Rear-Hand Protection',
    simpleDescription: 'Rear fist stays glued near your cheek/jaw throughout the jab.',
    weight: 0.15,
    observableAngles: ['front', '45-degree', 'side'],
    targetSummary: 'Rear hand stays within cheek/chin guard band throughout extension',
  },
  {
    id: 'retraction',
    label: 'Retraction',
    simpleDescription: 'Lead hand snaps quickly straight back along the same line instead of dropping low.',
    weight: 0.15,
    observableAngles: ['45-degree', 'side'],
    targetSummary: 'Retraction speed comparable to extension along the same height line',
  },
  {
    id: 'recovery',
    label: 'Recovery to Guard',
    simpleDescription: 'Lead hand settles cleanly back to chin-level guard after the punch.',
    weight: 0.10,
    observableAngles: ['front', '45-degree', 'side'],
    targetSummary: 'Lead fist returns to guard band within 550 ms of peak',
  },
  {
    id: 'balance',
    label: 'Balance & Posture',
    simpleDescription: 'Torso stays centered and upright without lunging forward over the lead side.',
    weight: 0.10,
    observableAngles: ['front', '45-degree', 'side'],
    targetSummary: 'Torso lean ≤ 15° and stable head/shoulder posture',
  },
];

/**
 * Standardized 6-phase Jab reference skeleton poses in body-relative coordinates
 * (normalized so torso height = 1.0, shoulder midpoint = (0, 0), +X = target direction).
 * Derived from IBA, England Boxing, and Boxing Canada jab mechanics.
 */
export const STANDARD_JAB_PHASES: ReferencePhasePose[] = [
  {
    phase: 'starting_guard',
    label: '1. Starting Guard',
    normalizedTime: 0.0,
    cue: 'Hands at cheekbones, elbows tucked, chin down.',
    joints: {
      head: { x: 0.02, y: -0.32 },
      leadShoulder: { x: 0.16, y: 0.0 },
      rearShoulder: { x: -0.16, y: 0.02 },
      leadElbow: { x: 0.24, y: 0.34 },
      rearElbow: { x: -0.06, y: 0.36 },
      leadWrist: { x: 0.34, y: -0.16 },
      rearWrist: { x: 0.06, y: -0.18 },
      leadHip: { x: 0.10, y: 1.0 },
      rearHip: { x: -0.12, y: 1.0 },
    },
    targetMetrics: {
      leadElbowAngleDeg: [40, 85],
      rearHandDropTorso: [-0.35, 0.12],
      leadWristHeightTorso: [-0.35, 0.12],
      torsoLeanDeg: [0, 12],
    },
  },
  {
    phase: 'initiation',
    label: '2. Initiation',
    normalizedTime: 0.18,
    cue: 'Launch straight from the shelf — no downward dip.',
    joints: {
      head: { x: 0.04, y: -0.32 },
      leadShoulder: { x: 0.20, y: -0.02 },
      rearShoulder: { x: -0.16, y: 0.02 },
      leadElbow: { x: 0.42, y: 0.18 },
      rearElbow: { x: -0.05, y: 0.35 },
      leadWrist: { x: 0.62, y: -0.12 },
      rearWrist: { x: 0.06, y: -0.18 },
      leadHip: { x: 0.11, y: 1.0 },
      rearHip: { x: -0.12, y: 1.0 },
    },
    targetMetrics: {
      leadElbowAngleDeg: [85, 130],
      rearHandDropTorso: [-0.35, 0.14],
      leadWristHeightTorso: [-0.30, 0.12],
      torsoLeanDeg: [0, 14],
    },
  },
  {
    phase: 'extension',
    label: '3. Extension',
    normalizedTime: 0.36,
    cue: 'Drive fist straight down the pipe; lead shoulder shields chin.',
    joints: {
      head: { x: 0.06, y: -0.31 },
      leadShoulder: { x: 0.24, y: -0.04 },
      rearShoulder: { x: -0.18, y: 0.03 },
      leadElbow: { x: 0.60, y: 0.02 },
      rearElbow: { x: -0.06, y: 0.35 },
      leadWrist: { x: 0.96, y: -0.08 },
      rearWrist: { x: 0.05, y: -0.18 },
      leadHip: { x: 0.12, y: 1.0 },
      rearHip: { x: -0.13, y: 1.0 },
    },
    targetMetrics: {
      leadElbowAngleDeg: [130, 160],
      rearHandDropTorso: [-0.35, 0.14],
      leadWristHeightTorso: [-0.28, 0.10],
      torsoLeanDeg: [0, 15],
    },
  },
  {
    phase: 'peak_extension',
    label: '4. Peak Extension',
    normalizedTime: 0.50,
    cue: 'Full crisp reach, rear hand glued to cheek, balanced torso.',
    joints: {
      head: { x: 0.07, y: -0.31 },
      leadShoulder: { x: 0.26, y: -0.05 },
      rearShoulder: { x: -0.20, y: 0.04 },
      leadElbow: { x: 0.72, y: -0.06 },
      rearElbow: { x: -0.06, y: 0.35 },
      leadWrist: { x: 1.18, y: -0.08 },
      rearWrist: { x: 0.05, y: -0.18 },
      leadHip: { x: 0.12, y: 1.0 },
      rearHip: { x: -0.13, y: 1.0 },
    },
    targetMetrics: {
      leadElbowAngleDeg: [152, 178],
      rearHandDropTorso: [-0.35, 0.14],
      leadWristHeightTorso: [-0.28, 0.12],
      torsoLeanDeg: [0, 15],
    },
  },
  {
    phase: 'retraction',
    label: '5. Retraction',
    normalizedTime: 0.76,
    cue: 'Snap straight back along the exact same height line.',
    joints: {
      head: { x: 0.04, y: -0.32 },
      leadShoulder: { x: 0.20, y: -0.02 },
      rearShoulder: { x: -0.16, y: 0.02 },
      leadElbow: { x: 0.40, y: 0.20 },
      rearElbow: { x: -0.06, y: 0.35 },
      leadWrist: { x: 0.58, y: -0.13 },
      rearWrist: { x: 0.06, y: -0.18 },
      leadHip: { x: 0.10, y: 1.0 },
      rearHip: { x: -0.12, y: 1.0 },
    },
    targetMetrics: {
      leadElbowAngleDeg: [80, 130],
      rearHandDropTorso: [-0.35, 0.14],
      leadWristHeightTorso: [-0.32, 0.12],
      torsoLeanDeg: [0, 14],
    },
  },
  {
    phase: 'recovery',
    label: '6. Recovery',
    normalizedTime: 1.0,
    cue: 'Back to tight guard immediately — ready to defend or combo.',
    joints: {
      head: { x: 0.02, y: -0.32 },
      leadShoulder: { x: 0.16, y: 0.0 },
      rearShoulder: { x: -0.16, y: 0.02 },
      leadElbow: { x: 0.24, y: 0.34 },
      rearElbow: { x: -0.06, y: 0.36 },
      leadWrist: { x: 0.34, y: -0.16 },
      rearWrist: { x: 0.06, y: -0.18 },
      leadHip: { x: 0.10, y: 1.0 },
      rearHip: { x: -0.12, y: 1.0 },
    },
    targetMetrics: {
      leadElbowAngleDeg: [40, 90],
      rearHandDropTorso: [-0.35, 0.14],
      leadWristHeightTorso: [-0.35, 0.14],
      torsoLeanDeg: [0, 12],
    },
  },
];

/**
 * RoundOne Standard Reference Library (Phase 4 & 16).
 * Priority 1: Stance, Guard, Jab (Jab has full 6-phase scoring profile).
 * Priority 2/3: Cross, Hook, Uppercut, and core Combinations cataloged with
 * explicit permission status so the architecture scales cleanly.
 */
export const REFERENCE_LIBRARY: Record<TechniqueId, TechniqueReferenceProfile> = {
  jab: {
    referenceId: 'r1-std-jab-v1',
    techniqueId: 'jab',
    category: 'punch',
    name: 'Standard Jab (Lead Straight)',
    priority: 1,
    implementationStatus: 'active_scoring',
    version: '1.0.0',
    supportedStances: ['orthodox', 'southpaw'],
    recommendedCameraAngles: ['45-degree', 'side'],
    supportedCameraAngles: ['45-degree', 'side', 'front'],
    videoMetadata: {
      sourceType: 'roundone_standard_model',
      creator: 'RoundOne Standardized Technical Profile (IBA / England Boxing / Boxing Canada Fundamentals)',
      originalUrl: null,
      durationMs: 420,
      fps: 30,
      resolution: null,
      storedVideoFile: false,
      attribution:
        'Standardized from recognized amateur boxing fundamentals (IBA, England Boxing, Boxing Canada). Calibrate with partner coaches.',
    },
    permissionStatus: 'roundone_owned',
    permissions: {
      display: true,
      analysis: true,
      modelTraining: false,
    },
    requiredLandmarks: [
      P.NOSE,
      P.LEFT_SHOULDER,
      P.RIGHT_SHOULDER,
      P.LEFT_ELBOW,
      P.RIGHT_ELBOW,
      P.LEFT_WRIST,
      P.RIGHT_WRIST,
    ],
    optionalLandmarks: [P.LEFT_HIP, P.RIGHT_HIP],
    timingMs: {
      minDurationMs: 120,
      idealExtensionMs: [90, 320],
      idealRetractionMs: [80, 320],
      maxTotalDurationMs: 1400,
      maxRecoveryWindowMs: 550,
    },
    phases: STANDARD_JAB_PHASES,
    criteria: DEFAULT_JAB_CRITERIA,
    coachValidation: {
      status: 'pending_coach_calibration',
      reviewers: ['Sanmitra (Limitless Boxing)', 'Bhuvanesh (Chennai Boxing)'],
      notes: 'Initial product weights set from coaching fundamentals; awaiting live boxer calibration recordings.',
      lastUpdated: '2026-11-23',
    },
  },
  stance_orthodox: {
    referenceId: 'r1-std-stance-orthodox-v1',
    techniqueId: 'stance_orthodox',
    category: 'stance',
    name: 'Orthodox Boxing Stance',
    priority: 1,
    implementationStatus: 'foundation_reference',
    version: '1.0.0',
    supportedStances: ['orthodox'],
    recommendedCameraAngles: ['45-degree', 'front'],
    supportedCameraAngles: ['front', '45-degree', 'side'],
    videoMetadata: {
      sourceType: 'roundone_standard_model',
      creator: 'RoundOne Standardized Technical Profile',
      originalUrl: null,
      durationMs: null,
      fps: null,
      resolution: null,
      storedVideoFile: false,
      attribution: 'Standardized from IBA, England Boxing, and Boxing Canada coaching fundamentals.',
    },
    permissionStatus: 'roundone_owned',
    permissions: { display: true, analysis: true, modelTraining: false },
    requiredLandmarks: [P.LEFT_SHOULDER, P.RIGHT_SHOULDER, P.LEFT_HIP, P.RIGHT_HIP, P.LEFT_ANKLE, P.RIGHT_ANKLE],
    optionalLandmarks: [P.LEFT_KNEE, P.RIGHT_KNEE],
    timingMs: { minDurationMs: 500, idealExtensionMs: [0, 0], idealRetractionMs: [0, 0], maxTotalDurationMs: 3000, maxRecoveryWindowMs: 500 },
    phases: [STANDARD_JAB_PHASES[0]],
    criteria: [],
    coachValidation: {
      status: 'pending_coach_calibration',
      reviewers: [],
      notes: 'Foundation stance reference.',
      lastUpdated: '2026-11-23',
    },
  },
  stance_southpaw: {
    referenceId: 'r1-std-stance-southpaw-v1',
    techniqueId: 'stance_southpaw',
    category: 'stance',
    name: 'Southpaw Boxing Stance',
    priority: 1,
    implementationStatus: 'foundation_reference',
    version: '1.0.0',
    supportedStances: ['southpaw'],
    recommendedCameraAngles: ['45-degree', 'front'],
    supportedCameraAngles: ['front', '45-degree', 'side'],
    videoMetadata: {
      sourceType: 'roundone_standard_model',
      creator: 'RoundOne Standardized Technical Profile',
      originalUrl: null,
      durationMs: null,
      fps: null,
      resolution: null,
      storedVideoFile: false,
      attribution: 'Standardized from IBA, England Boxing, and Boxing Canada coaching fundamentals.',
    },
    permissionStatus: 'roundone_owned',
    permissions: { display: true, analysis: true, modelTraining: false },
    requiredLandmarks: [P.LEFT_SHOULDER, P.RIGHT_SHOULDER, P.LEFT_HIP, P.RIGHT_HIP, P.LEFT_ANKLE, P.RIGHT_ANKLE],
    optionalLandmarks: [P.LEFT_KNEE, P.RIGHT_KNEE],
    timingMs: { minDurationMs: 500, idealExtensionMs: [0, 0], idealRetractionMs: [0, 0], maxTotalDurationMs: 3000, maxRecoveryWindowMs: 500 },
    phases: [STANDARD_JAB_PHASES[0]],
    criteria: [],
    coachValidation: {
      status: 'pending_coach_calibration',
      reviewers: [],
      notes: 'Mirrored foundation stance reference for Southpaw boxers.',
      lastUpdated: '2026-11-23',
    },
  },
  guard: {
    referenceId: 'r1-std-guard-v1',
    techniqueId: 'guard',
    category: 'guard',
    name: 'High Guard & Chin Protection',
    priority: 1,
    implementationStatus: 'foundation_reference',
    version: '1.0.0',
    supportedStances: ['orthodox', 'southpaw'],
    recommendedCameraAngles: ['front', '45-degree'],
    supportedCameraAngles: ['front', '45-degree', 'side'],
    videoMetadata: {
      sourceType: 'roundone_standard_model',
      creator: 'RoundOne Standardized Technical Profile',
      originalUrl: null,
      durationMs: null,
      fps: null,
      resolution: null,
      storedVideoFile: false,
      attribution: 'Standardized from IBA, England Boxing, and Boxing Canada coaching fundamentals.',
    },
    permissionStatus: 'roundone_owned',
    permissions: { display: true, analysis: true, modelTraining: false },
    requiredLandmarks: [P.NOSE, P.LEFT_SHOULDER, P.RIGHT_SHOULDER, P.LEFT_ELBOW, P.RIGHT_ELBOW, P.LEFT_WRIST, P.RIGHT_WRIST],
    optionalLandmarks: [P.LEFT_HIP, P.RIGHT_HIP],
    timingMs: { minDurationMs: 500, idealExtensionMs: [0, 0], idealRetractionMs: [0, 0], maxTotalDurationMs: 3000, maxRecoveryWindowMs: 550 },
    phases: [STANDARD_JAB_PHASES[0], STANDARD_JAB_PHASES[5]],
    criteria: [],
    coachValidation: {
      status: 'pending_coach_calibration',
      reviewers: [],
      notes: 'Foundation guard reference.',
      lastUpdated: '2026-11-23',
    },
  },
  cross: {
    referenceId: 'r1-std-cross-v0',
    techniqueId: 'cross',
    category: 'punch',
    name: 'Standard Cross (Rear Straight)',
    priority: 2,
    implementationStatus: 'planned',
    version: '0.1.0',
    supportedStances: ['orthodox', 'southpaw'],
    recommendedCameraAngles: ['45-degree', 'side'],
    supportedCameraAngles: ['45-degree', 'side', 'front'],
    videoMetadata: {
      sourceType: 'coach_direct_upload',
      creator: 'Pending Authorized Coach Upload',
      originalUrl: null,
      durationMs: null,
      fps: null,
      resolution: null,
      storedVideoFile: false,
      attribution: 'Next recommended technique after Jab validation.',
    },
    permissionStatus: 'pending_authorization',
    permissions: { display: false, analysis: false, modelTraining: false },
    requiredLandmarks: [P.NOSE, P.LEFT_SHOULDER, P.RIGHT_SHOULDER, P.LEFT_ELBOW, P.RIGHT_ELBOW, P.LEFT_WRIST, P.RIGHT_WRIST, P.LEFT_HIP, P.RIGHT_HIP],
    optionalLandmarks: [P.LEFT_ANKLE, P.RIGHT_ANKLE],
    timingMs: { minDurationMs: 140, idealExtensionMs: [110, 350], idealRetractionMs: [100, 350], maxTotalDurationMs: 1500, maxRecoveryWindowMs: 600 },
    phases: [],
    criteria: [],
    coachValidation: { status: 'pending_coach_calibration', reviewers: [], notes: 'Next technique to build using Jab architecture.', lastUpdated: '2026-11-23' },
  },
  hook: {
    referenceId: 'r1-std-hook-v0',
    techniqueId: 'hook',
    category: 'punch',
    name: 'Lead & Rear Hook',
    priority: 2,
    implementationStatus: 'planned',
    version: '0.1.0',
    supportedStances: ['orthodox', 'southpaw'],
    recommendedCameraAngles: ['45-degree', 'front'],
    supportedCameraAngles: ['front', '45-degree'],
    videoMetadata: {
      sourceType: 'coach_direct_upload',
      creator: 'Pending Authorized Coach Upload',
      originalUrl: null,
      durationMs: null,
      fps: null,
      resolution: null,
      storedVideoFile: false,
      attribution: 'Queued after Cross validation.',
    },
    permissionStatus: 'pending_authorization',
    permissions: { display: false, analysis: false, modelTraining: false },
    requiredLandmarks: [P.NOSE, P.LEFT_SHOULDER, P.RIGHT_SHOULDER, P.LEFT_ELBOW, P.RIGHT_ELBOW, P.LEFT_WRIST, P.RIGHT_WRIST, P.LEFT_HIP, P.RIGHT_HIP],
    optionalLandmarks: [],
    timingMs: { minDurationMs: 140, idealExtensionMs: [120, 360], idealRetractionMs: [100, 360], maxTotalDurationMs: 1500, maxRecoveryWindowMs: 600 },
    phases: [],
    criteria: [],
    coachValidation: { status: 'pending_coach_calibration', reviewers: [], notes: 'Planned Phase 2 punch.', lastUpdated: '2026-11-23' },
  },
  uppercut: {
    referenceId: 'r1-std-uppercut-v0',
    techniqueId: 'uppercut',
    category: 'punch',
    name: 'Lead & Rear Uppercut',
    priority: 2,
    implementationStatus: 'planned',
    version: '0.1.0',
    supportedStances: ['orthodox', 'southpaw'],
    recommendedCameraAngles: ['45-degree', 'side'],
    supportedCameraAngles: ['45-degree', 'side', 'front'],
    videoMetadata: {
      sourceType: 'coach_direct_upload',
      creator: 'Pending Authorized Coach Upload',
      originalUrl: null,
      durationMs: null,
      fps: null,
      resolution: null,
      storedVideoFile: false,
      attribution: 'Queued after Hook validation.',
    },
    permissionStatus: 'pending_authorization',
    permissions: { display: false, analysis: false, modelTraining: false },
    requiredLandmarks: [P.NOSE, P.LEFT_SHOULDER, P.RIGHT_SHOULDER, P.LEFT_ELBOW, P.RIGHT_ELBOW, P.LEFT_WRIST, P.RIGHT_WRIST, P.LEFT_HIP, P.RIGHT_HIP],
    optionalLandmarks: [],
    timingMs: { minDurationMs: 140, idealExtensionMs: [110, 360], idealRetractionMs: [100, 360], maxTotalDurationMs: 1500, maxRecoveryWindowMs: 600 },
    phases: [],
    criteria: [],
    coachValidation: { status: 'pending_coach_calibration', reviewers: [], notes: 'Planned Phase 2 punch.', lastUpdated: '2026-11-23' },
  },
  combo_jab_cross: {
    referenceId: 'r1-std-combo-1-2-v0',
    techniqueId: 'combo_jab_cross',
    category: 'combination',
    name: 'Jab–Cross (1–2)',
    priority: 3,
    implementationStatus: 'planned',
    version: '0.1.0',
    supportedStances: ['orthodox', 'southpaw'],
    recommendedCameraAngles: ['45-degree', 'side'],
    supportedCameraAngles: ['45-degree', 'side'],
    videoMetadata: {
      sourceType: 'coach_direct_upload',
      creator: 'Pending Authorized Coach Upload',
      originalUrl: null,
      durationMs: null,
      fps: null,
      resolution: null,
      storedVideoFile: false,
      attribution: 'Built by chaining validated Jab + Cross analyzers.',
    },
    permissionStatus: 'pending_authorization',
    permissions: { display: false, analysis: false, modelTraining: false },
    requiredLandmarks: [P.NOSE, P.LEFT_SHOULDER, P.RIGHT_SHOULDER, P.LEFT_ELBOW, P.RIGHT_ELBOW, P.LEFT_WRIST, P.RIGHT_WRIST, P.LEFT_HIP, P.RIGHT_HIP],
    optionalLandmarks: [],
    timingMs: { minDurationMs: 300, idealExtensionMs: [220, 650], idealRetractionMs: [150, 500], maxTotalDurationMs: 2200, maxRecoveryWindowMs: 650 },
    phases: [],
    criteria: [],
    coachValidation: { status: 'pending_coach_calibration', reviewers: [], notes: 'Combination sequence.', lastUpdated: '2026-11-23' },
  },
  combo_jab_hook: {
    referenceId: 'r1-std-combo-1-3-v0',
    techniqueId: 'combo_jab_hook',
    category: 'combination',
    name: 'Jab–Hook (1–3)',
    priority: 3,
    implementationStatus: 'planned',
    version: '0.1.0',
    supportedStances: ['orthodox', 'southpaw'],
    recommendedCameraAngles: ['45-degree'],
    supportedCameraAngles: ['45-degree', 'front'],
    videoMetadata: {
      sourceType: 'coach_direct_upload',
      creator: 'Pending Authorized Coach Upload',
      originalUrl: null,
      durationMs: null,
      fps: null,
      resolution: null,
      storedVideoFile: false,
      attribution: 'Built by chaining validated Jab + Hook analyzers.',
    },
    permissionStatus: 'pending_authorization',
    permissions: { display: false, analysis: false, modelTraining: false },
    requiredLandmarks: [P.NOSE, P.LEFT_SHOULDER, P.RIGHT_SHOULDER, P.LEFT_ELBOW, P.RIGHT_ELBOW, P.LEFT_WRIST, P.RIGHT_WRIST, P.LEFT_HIP, P.RIGHT_HIP],
    optionalLandmarks: [],
    timingMs: { minDurationMs: 320, idealExtensionMs: [240, 700], idealRetractionMs: [150, 500], maxTotalDurationMs: 2400, maxRecoveryWindowMs: 650 },
    phases: [],
    criteria: [],
    coachValidation: { status: 'pending_coach_calibration', reviewers: [], notes: 'Combination sequence.', lastUpdated: '2026-11-23' },
  },
  combo_jab_cross_hook: {
    referenceId: 'r1-std-combo-1-2-3-v0',
    techniqueId: 'combo_jab_cross_hook',
    category: 'combination',
    name: 'Jab–Cross–Hook (1–2–3)',
    priority: 3,
    implementationStatus: 'planned',
    version: '0.1.0',
    supportedStances: ['orthodox', 'southpaw'],
    recommendedCameraAngles: ['45-degree'],
    supportedCameraAngles: ['45-degree', 'side'],
    videoMetadata: {
      sourceType: 'coach_direct_upload',
      creator: 'Pending Authorized Coach Upload',
      originalUrl: null,
      durationMs: null,
      fps: null,
      resolution: null,
      storedVideoFile: false,
      attribution: 'Built by chaining validated Jab + Cross + Hook analyzers.',
    },
    permissionStatus: 'pending_authorization',
    permissions: { display: false, analysis: false, modelTraining: false },
    requiredLandmarks: [P.NOSE, P.LEFT_SHOULDER, P.RIGHT_SHOULDER, P.LEFT_ELBOW, P.RIGHT_ELBOW, P.LEFT_WRIST, P.RIGHT_WRIST, P.LEFT_HIP, P.RIGHT_HIP],
    optionalLandmarks: [],
    timingMs: { minDurationMs: 500, idealExtensionMs: [350, 950], idealRetractionMs: [180, 600], maxTotalDurationMs: 3000, maxRecoveryWindowMs: 700 },
    phases: [],
    criteria: [],
    coachValidation: { status: 'pending_coach_calibration', reviewers: [], notes: 'Combination sequence.', lastUpdated: '2026-11-23' },
  },
};

export function getReferenceProfile(techniqueId: TechniqueId): TechniqueReferenceProfile {
  return REFERENCE_LIBRARY[techniqueId];
}

/**
 * Governance helper: enforces strict permission separation (Phase 3 & 16).
 */
export function canUseReferenceFor(
  profile: TechniqueReferenceProfile,
  purpose: 'display' | 'analysis' | 'modelTraining',
): boolean {
  if (profile.permissionStatus === 'pending_authorization') return false;
  if (profile.permissionStatus === 'research_reference_only') return false;
  return profile.permissions[purpose] === true;
}

/* ---------- Phase 5: Reference Video / Landmark Normalization Pipeline ---------- */

export interface AuthorizedReferenceInput {
  referenceId: string;
  techniqueId: TechniqueId;
  creator: string;
  stance: Stance;
  cameraAngle: CameraAngle;
  permissionStatus: PermissionStatus;
  permissions: ReferencePermissions;
  attribution: string;
  frames: Array<{ tsMs: number; landmarks: LandmarkList }>;
}

/**
 * Computes a robust body scale (torso height preferred, falling back to 1.45 * shoulder width)
 * so normalization stays invariant across front, 45-degree, and side camera angles.
 */
export function computeBodyScale(lm: LandmarkList): {
  torsoHeight: number;
  shoulderWidth: number;
  shoulderMid: { x: number; y: number; z: number };
  hipMid: { x: number; y: number; z: number };
  hipsVisible: boolean;
} | null {
  const ls = lm[P.LEFT_SHOULDER];
  const rs = lm[P.RIGHT_SHOULDER];
  if (!ls || !rs) return null;
  const sw2d = Math.hypot(ls.x - rs.x, ls.y - rs.y);
  const sw3d = Math.hypot(ls.x - rs.x, ls.y - rs.y, (ls.z ?? 0) - (rs.z ?? 0));

  const shoulderMid = {
    x: (ls.x + rs.x) / 2,
    y: (ls.y + rs.y) / 2,
    z: ((ls.z ?? 0) + (rs.z ?? 0)) / 2,
  };

  const lh = lm[P.LEFT_HIP];
  const rh = lm[P.RIGHT_HIP];
  const hipsVisible =
    !!lh &&
    !!rh &&
    (lh.visibility === undefined || lh.visibility >= 0.5) &&
    (rh.visibility === undefined || rh.visibility >= 0.5);

  let hipMid: { x: number; y: number; z: number };
  let torsoHeight: number;
  if (hipsVisible && lh && rh) {
    hipMid = {
      x: (lh.x + rh.x) / 2,
      y: (lh.y + rh.y) / 2,
      z: ((lh.z ?? 0) + (rh.z ?? 0)) / 2,
    };
    torsoHeight = Math.hypot(hipMid.x - shoulderMid.x, hipMid.y - shoulderMid.y);
  } else {
    // Fallback when hips are cropped out: approximate torso height from shoulder width (anatomical ratio ~1.42)
    const fallbackSw = Math.max(sw2d, sw3d * 0.75);
    torsoHeight = fallbackSw * 1.42;
    hipMid = { x: shoulderMid.x, y: shoulderMid.y + torsoHeight, z: shoulderMid.z };
  }

  if (torsoHeight < 0.04) return null;

  return {
    torsoHeight,
    shoulderWidth: Math.max(sw2d, 0.01),
    shoulderMid,
    hipMid,
    hipsVisible,
  };
}

/**
 * Converts a raw MediaPipe frame into a body-relative normalized pose (torso height = 1.0,
 * +X = punch forward direction) suitable for reference storage or side-by-side comparison.
 */
export function normalizePoseToBodyFrame(
  lm: LandmarkList,
  stance: Stance,
  forwardSign?: 1 | -1,
): ReferencePhasePose['joints'] | null {
  const scale = computeBodyScale(lm);
  if (!scale) return null;
  const { torsoHeight, shoulderMid } = scale;

  const leadS = stance === 'orthodox' ? lm[P.LEFT_SHOULDER] : lm[P.RIGHT_SHOULDER];
  const rearS = stance === 'orthodox' ? lm[P.RIGHT_SHOULDER] : lm[P.LEFT_SHOULDER];
  const leadE = stance === 'orthodox' ? lm[P.LEFT_ELBOW] : lm[P.RIGHT_ELBOW];
  const rearE = stance === 'orthodox' ? lm[P.RIGHT_ELBOW] : lm[P.LEFT_ELBOW];
  const leadW = stance === 'orthodox' ? lm[P.LEFT_WRIST] : lm[P.RIGHT_WRIST];
  const rearW = stance === 'orthodox' ? lm[P.RIGHT_WRIST] : lm[P.LEFT_WRIST];
  const leadH = stance === 'orthodox' ? lm[P.LEFT_HIP] : lm[P.RIGHT_HIP];
  const rearH = stance === 'orthodox' ? lm[P.RIGHT_HIP] : lm[P.LEFT_HIP];
  const nose = lm[P.NOSE];

  if (!leadS || !rearS || !leadE || !rearE || !leadW || !rearW || !nose) return null;

  // Determine facing direction (+1 if lead wrist extends toward +x, -1 if toward -x)
  const inferredSign: 1 | -1 =
    forwardSign ?? (leadW.x - leadS.x >= 0 ? 1 : -1);

  const norm = (pt: Landmark | undefined, fallbackX = 0, fallbackY = 1): NormalizedJointPoint => {
    if (!pt || (pt.visibility !== undefined && pt.visibility < 0.3)) {
      return { x: fallbackX, y: fallbackY };
    }
    return {
      x: Number((((pt.x - shoulderMid.x) / torsoHeight) * inferredSign).toFixed(3)),
      y: Number(((pt.y - shoulderMid.y) / torsoHeight).toFixed(3)),
    };
  };

  return {
    head: norm(nose, 0, -0.32),
    leadShoulder: norm(leadS, 0.15, 0),
    rearShoulder: norm(rearS, -0.15, 0),
    leadElbow: norm(leadE, 0.25, 0.35),
    rearElbow: norm(rearE, -0.1, 0.35),
    leadWrist: norm(leadW, 0.35, -0.15),
    rearWrist: norm(rearW, 0.05, -0.15),
    leadHip: norm(leadH, 0.1, 1.0),
    rearHip: norm(rearH, -0.1, 1.0),
  };
}

/**
 * Phase 5 Reference Extraction Pipeline:
 * Validates permission, extracts normalized movement phases from an authorized landmark stream,
 * and returns a structured TechniqueReferenceProfile without storing raw video.
 */
export function extractReferenceProfileFromLandmarks(
  input: AuthorizedReferenceInput,
): { ok: true; profile: TechniqueReferenceProfile } | { ok: false; reason: string } {
  if (!input.permissions.analysis || input.permissionStatus === 'pending_authorization' || input.permissionStatus === 'research_reference_only') {
    return {
      ok: false,
      reason: 'Reference source does not grant analysis permission. Request authorized contributor upload first.',
    };
  }
  if (input.frames.length < 6) {
    return { ok: false, reason: 'At least 6 valid pose frames are required to segment movement phases.' };
  }

  // Compute lead-wrist extension per frame in torso-height units
  const extensions = input.frames.map((f) => {
    const scale = computeBodyScale(f.landmarks);
    if (!scale) return 0;
    const leadS = input.stance === 'orthodox' ? f.landmarks[P.LEFT_SHOULDER] : f.landmarks[P.RIGHT_SHOULDER];
    const leadW = input.stance === 'orthodox' ? f.landmarks[P.LEFT_WRIST] : f.landmarks[P.RIGHT_WRIST];
    return Math.hypot(leadW.x - leadS.x, leadW.y - leadS.y) / scale.torsoHeight;
  });

  let peakIdx = 0;
  for (let i = 1; i < extensions.length; i++) {
    if (extensions[i] > extensions[peakIdx]) peakIdx = i;
  }
  if (peakIdx === 0 || peakIdx === input.frames.length - 1) {
    return { ok: false, reason: 'Could not identify distinct peak extension between start and recovery.' };
  }

  const peakLm = input.frames[peakIdx].landmarks;
  const leadS = input.stance === 'orthodox' ? peakLm[P.LEFT_SHOULDER] : peakLm[P.RIGHT_SHOULDER];
  const leadW = input.stance === 'orthodox' ? peakLm[P.LEFT_WRIST] : peakLm[P.RIGHT_WRIST];
  const forwardSign: 1 | -1 = leadW.x - leadS.x >= 0 ? 1 : -1;

  const indices: Record<MovementPhaseId, number> = {
    starting_guard: 0,
    initiation: Math.max(1, Math.floor(peakIdx * 0.35)),
    extension: Math.max(1, Math.floor(peakIdx * 0.7)),
    peak_extension: peakIdx,
    retraction: Math.min(input.frames.length - 2, peakIdx + Math.max(1, Math.floor((input.frames.length - 1 - peakIdx) * 0.5))),
    recovery: input.frames.length - 1,
  };

  const t0 = input.frames[0].tsMs;
  const totalMs = Math.max(1, input.frames[input.frames.length - 1].tsMs - t0);

  const phases: ReferencePhasePose[] = STANDARD_JAB_PHASES.map((template) => {
    const idx = indices[template.phase];
    const frame = input.frames[idx];
    const joints = normalizePoseToBodyFrame(frame.landmarks, input.stance, forwardSign) ?? template.joints;
    return {
      ...template,
      normalizedTime: Number(((frame.tsMs - t0) / totalMs).toFixed(2)),
      joints,
    };
  });

  const base = REFERENCE_LIBRARY[input.techniqueId];
  return {
    ok: true,
    profile: {
      ...base,
      referenceId: input.referenceId,
      supportedStances: [input.stance],
      supportedCameraAngles: [input.cameraAngle],
      permissionStatus: input.permissionStatus,
      permissions: { ...input.permissions },
      videoMetadata: {
        sourceType: input.permissionStatus === 'authorized_contributor' ? 'authorized_coach' : 'roundone_standard_model',
        creator: input.creator,
        originalUrl: null,
        durationMs: totalMs,
        fps: Math.round((input.frames.length * 1000) / totalMs),
        resolution: null,
        storedVideoFile: false,
        attribution: input.attribution,
      },
      phases,
    },
  };
}
