// Animated demo figures. Each exercise plays a loop of key poses, drawn by
// src/components/Figure.tsx. These are original drawings used until real video
// is supplied through an exercise's `media` field.

/** [upper segment angle, lower segment angle] in degrees. 0 = straight down, 90 = forward, 180 = up. */
type Limb = [number, number];

export interface Pose {
  /** Forward lean of the body. 0 = upright. */
  torso: number;
  /** Lead arm, rear arm, lead leg, rear leg. */
  la: Limb;
  ra: Limb;
  ll: Limb;
  rl: Limb;
  /** Sideways shift and jump height. */
  x?: number;
  lift?: number;
  /** Shortens an arm to suggest it swinging across the body (hooks). */
  laScale?: number;
  raScale?: number;
}

const G: Pose = { torso: 8, la: [35, 160], ra: [15, 170], ll: [30, -5], rl: [-5, -35] };
const STAND: Pose = { torso: 0, la: [5, 10], ra: [-5, 5], ll: [3, 0], rl: [-3, 0] };
const SKIP: Pose = { torso: 0, la: [12, 70], ra: [-2, 62], ll: [4, 0], rl: [-4, 0] };

export const POSES = {
  guard: G,
  guardBounce: { ...G, lift: 5 },
  guardF: { ...G, x: 16 },
  guardFBounce: { ...G, x: 16, lift: 5 },
  stepWide: { ...G, x: 8, ll: [42, -5], rl: [-18, -38] },
  jab: { ...G, torso: 12, la: [86, 90], x: 3 },
  jabHalf: { ...G, torso: 10, la: [60, 125] },
  cross: { torso: 22, la: [30, 165], ra: [86, 90], ll: [36, 0], rl: [-12, -48], x: 5 },
  bodyJab: { torso: 30, la: [72, 82], ra: [15, 170], ll: [48, -10], rl: [5, -52] },
  leadHook: { ...G, torso: 4, la: [84, 112], laScale: 0.62, ll: [26, -8] },
  rearHook: { torso: 18, la: [30, 165], ra: [84, 112], raScale: 0.66, ll: [34, 0], rl: [-12, -46], x: 4 },
  dipLead: { torso: 20, la: [12, 105], ra: [15, 170], ll: [44, -10], rl: [2, -48] },
  leadUpper: { ...G, torso: 2, la: [62, 176] },
  dipRear: { torso: 22, la: [35, 160], ra: [5, 100], ll: [44, -10], rl: [2, -50] },
  rearUpper: { torso: 12, la: [30, 165], ra: [66, 176], ll: [34, 0], rl: [-12, -46], x: 4 },
  slipOut: { ...G, torso: 30, ll: [42, -8], rl: [0, -46] },
  slipIn: { ...G, torso: -6, ll: [34, -8], rl: [-2, -42] },
  rollDown: { torso: 34, la: [40, 160], ra: [20, 170], ll: [55, -15], rl: [10, -58], x: 4 },
  pull: { ...G, torso: -14, x: -8, ll: [36, 5], rl: [2, -30] },
  pivotA: { ...G, torso: 4, rl: [-28, -42], x: 4 },
  stand: STAND,
  skipA: SKIP,
  skipB: { ...SKIP, lift: 12, ll: [10, -12], rl: [2, -20] },
  kneeL: { torso: 2, la: [-28, 50], ra: [42, 125], ll: [85, 0], rl: [0, 0] },
  kneeR: { torso: 2, la: [42, 125], ra: [-28, 50], ll: [0, 0], rl: [85, 0] },
  squat: { torso: 36, la: [62, 82], ra: [58, 80], ll: [72, -22], rl: [66, -26] },
  jump: { torso: 0, la: [172, 180], ra: [166, 176], ll: [4, 0], rl: [-4, 2], lift: 24 },
  plankHigh: { torso: 66, la: [0, 0], ra: [4, 2], ll: [-66, -66], rl: [-64, -66], x: 14 },
  pushDown: { torso: 75, la: [-50, 50], ra: [-46, 52], ll: [-75, -75], rl: [-74, -75], x: 14 },
  plankLow: { torso: 78, la: [0, 90], ra: [2, 88], ll: [-78, -78], rl: [-77, -78], x: 14 },
  climbL: { torso: 66, la: [0, 0], ra: [4, 2], ll: [60, -80], rl: [-66, -66], x: 14 },
  climbR: { torso: 66, la: [0, 0], ra: [4, 2], ll: [-66, -66], rl: [60, -80], x: 14 },
  crouch: { torso: 58, la: [8, 8], ra: [4, 6], ll: [95, -35], rl: [88, -38] },
  sprawl: { torso: 32, la: [18, 8], ra: [14, 6], ll: [-86, -86], rl: [-84, -86], x: 10 },
  twistA: { torso: -32, la: [75, 75], ra: [70, 72], ll: [112, 58], rl: [108, 56], x: -10 },
  twistB: { torso: -28, la: [25, 110], ra: [20, 105], ll: [112, 58], rl: [108, 56], x: -10 },
  reachUp: { torso: 0, la: [176, 180], ra: [170, 178], ll: [3, 0], rl: [-3, 0] },
  fold: { torso: 95, la: [5, 0], ra: [0, 0], ll: [0, 0], rl: [-2, 0] },
  // Warm-up and cool-down shapes
  armsFront: { ...STAND, la: [90, 90], ra: [84, 88] },
  armsBack: { ...STAND, la: [-60, -50], ra: [-66, -56] },
  twistL: { ...STAND, torso: 4, la: [70, 110], ra: [-40, 60], laScale: 0.7 },
  twistR: { ...STAND, torso: -2, la: [-40, 60], ra: [70, 110], raScale: 0.7 },
  swingF: { ...STAND, torso: -4, ll: [70, 62], la: [-30, -20], ra: [40, 50] },
  swingB: { ...STAND, torso: 10, ll: [-40, -55], la: [40, 50], ra: [-30, -20] },
  jack: { ...STAND, la: [150, 165], ra: [144, 160], ll: [14, 10], rl: [-14, -10], lift: 8 },
  hipCircleA: { ...STAND, torso: 14, la: [20, 110], ra: [10, 105], x: -5 },
  hipCircleB: { ...STAND, torso: -10, la: [20, 110], ra: [10, 105], x: 5 },
  acrossChest: { ...STAND, la: [80, 96], laScale: 0.6, ra: [60, 150], raScale: 0.7 },
  tricepStretch: { ...STAND, la: [170, 20], ra: [160, 140], raScale: 0.7 },
  chestOpen: { ...STAND, torso: -6, la: [-70, -60], ra: [-76, -66] },
  lunge: { torso: 4, la: [10, 100], ra: [5, 95], ll: [72, -4], rl: [-48, -86], x: 4 },
  calfStretch: { torso: 24, la: [80, 86], ra: [76, 84], ll: [40, -4], rl: [-30, -32], x: 6 },
  wristRoll: { ...STAND, la: [40, 110], ra: [34, 106] },
  neckA: { ...STAND, torso: 6 },
  neckB: { ...STAND, torso: -6 },
} satisfies Record<string, Pose>;

export type PoseName = keyof typeof POSES;

export interface Demo {
  frames: PoseName[];
  /** Milliseconds per pose. */
  beat?: number;
}

const d = (frames: PoseName[], beat?: number): Demo => ({ frames, beat });

/** Exercise id -> demo loop. */
export const DEMOS: Record<string, Demo> = {
  stance: d(['guard', 'guardBounce'], 700),
  jab: d(['guard', 'jab']),
  cross: d(['guard', 'cross']),
  'double-jab': d(['guard', 'jab', 'jabHalf', 'jab'], 380),
  'body-jab': d(['guard', 'bodyJab']),
  'lead-hook': d(['guard', 'leadHook']),
  'rear-hook': d(['guard', 'rearHook']),
  'lead-uppercut': d(['guard', 'dipLead', 'leadUpper'], 450),
  'rear-uppercut': d(['guard', 'dipRear', 'rearUpper'], 450),
  'shadow-freestyle': d(['guard', 'jab', 'cross', 'guard', 'slipOut', 'leadHook', 'guard', 'stepWide'], 450),
  'combo-1-2': d(['guard', 'jab', 'cross'], 450),
  'combo-1-1-2': d(['guard', 'jab', 'jabHalf', 'jab', 'cross'], 380),
  'combo-1-2-3': d(['guard', 'jab', 'cross', 'leadHook'], 450),
  'combo-1-2-3-2': d(['guard', 'jab', 'cross', 'leadHook', 'cross'], 430),
  'combo-2-3-2': d(['guard', 'cross', 'leadHook', 'cross'], 450),
  'combo-1-2-slip-2': d(['guard', 'jab', 'cross', 'slipOut', 'cross'], 450),
  'combo-1-6-3-2': d(['guard', 'jab', 'dipRear', 'rearUpper', 'leadHook', 'cross'], 430),
  slip: d(['guard', 'slipOut', 'guard', 'slipIn'], 500),
  roll: d(['guard', 'rollDown', 'guard'], 500),
  'pullback-counter': d(['guard', 'pull', 'cross'], 500),
  'step-drag': d(['guard', 'stepWide', 'guardF', 'stepWide'], 500),
  'in-out-bounce': d(['guardBounce', 'guardF', 'guardFBounce', 'guard'], 320),
  'lateral-shuffle': d(['guard', 'stepWide', 'guardFBounce', 'stepWide'], 380),
  pivot: d(['guard', 'pivotA', 'guard'], 550),
  'angle-step': d(['guard', 'jab', 'pivotA', 'guardF', 'jab', 'cross'], 450),
  skipping: d(['skipA', 'skipB'], 250),
  'high-knees': d(['kneeL', 'kneeR'], 300),
  'squat-jumps': d(['squat', 'jump'], 600),
  'push-ups': d(['plankHigh', 'pushDown'], 700),
  'mountain-climbers': d(['climbL', 'climbR'], 350),
  burpees: d(['stand', 'crouch', 'plankHigh', 'crouch', 'jump'], 480),
  sprawls: d(['guard', 'crouch', 'sprawl', 'crouch'], 480),
  plank: d(['plankLow']),
  'russian-twists': d(['twistA', 'twistB'], 600),
  'cooldown-stretch': d(['stand', 'reachUp', 'fold'], 1500),
  // Bag and weights
  'bag-jab-cross': d(['guard', 'jab', 'cross'], 420),
  'bag-power-hooks': d(['guard', 'leadHook', 'rearHook'], 480),
  'bag-body-head': d(['guard', 'bodyJab', 'cross', 'leadHook'], 450),
  'weights-shadow': d(['guard', 'jab', 'cross'], 600),
  'weights-uppercuts': d(['dipLead', 'leadUpper', 'dipRear', 'rearUpper'], 520),
  'speed-flurry': d(['jab', 'cross'], 170),
  'slip-weave-flow': d(['slipOut', 'guard', 'slipIn', 'rollDown', 'guard'], 420),
  // Warm-ups
  'wu-arm-circles': d(['armsFront', 'reachUp', 'armsBack', 'stand'], 380),
  'wu-shoulder-rolls': d(['stand', 'wristRoll', 'chestOpen'], 500),
  'wu-torso-twists': d(['twistL', 'twistR'], 550),
  'wu-hip-circles': d(['hipCircleA', 'hipCircleB'], 600),
  'wu-leg-swings': d(['swingF', 'swingB'], 600),
  'wu-ankle-bounce': d(['stand', 'guardBounce'], 300),
  'wu-jumping-jacks': d(['stand', 'jack'], 380),
  'wu-wrist-rolls': d(['wristRoll', 'armsFront'], 600),
  'wu-neck-rolls': d(['neckA', 'neckB'], 900),
  // Cool-downs
  'cd-shoulder-stretch': d(['stand', 'acrossChest'], 2500),
  'cd-triceps-stretch': d(['stand', 'tricepStretch'], 2500),
  'cd-chest-opener': d(['stand', 'chestOpen'], 2500),
  'cd-hip-flexor': d(['stand', 'lunge'], 2500),
  'cd-calf-stretch': d(['stand', 'calfStretch'], 2500),
  'cd-hamstring-fold': d(['stand', 'fold'], 2500),
  'cd-torso-rotation': d(['twistL', 'twistR'], 2500),
  'cd-breathing': d(['stand', 'reachUp'], 3000),
};
