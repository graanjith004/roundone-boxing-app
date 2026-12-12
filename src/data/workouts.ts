import { DrillFrame, JAB_CROSS_FRAMES } from '../components/DrillDemo';

export type SegmentKind = 'warmup' | 'round' | 'rest' | 'cooldown';

export interface WorkoutMove {
  name: string;
  durationSec: number;
  cue: string;
  /** Sequential realistic instructor demonstration images under public/ (e.g. drills/warmup/...). */
  images?: string[];
}

export type SegmentDemo =
  | {
      type: 'frames';
      drillId: string;
      frames: DrillFrame[];
    }
  | {
      type: 'card';
      badge: string;
      title: string;
      moves: WorkoutMove[];
    }
  | {
      type: 'coach_clip';
      moveId: string;
    };

export interface VoiceCue {
  /** Filename inside public/voice/<female|male>/, e.g. workout-warmup.wav */
  audio: string;
  /** Spoken text used by Gemini TTS and browser-voice fallback */
  text: string;
}

export interface WorkoutSegment {
  id: string;
  kind: SegmentKind;
  name: string;
  durationSec: number;
  instructions: string;
  /** Green Coach Note displayed inside Day 1 for beginner guidance & encouragement. */
  coachNote: string;
  /** True only for boxing rounds where optional live camera scoring can run. */
  supportsCamera: boolean;
  demo: SegmentDemo;
  voiceStart: VoiceCue;
}

export interface WorkoutPlan {
  id: string;
  title: string;
  subtitle: string;
  segments: WorkoutSegment[];
}

export const WORKOUT_CUES: Record<'tenSeconds' | 'greatWork', VoiceCue> = {
  tenSeconds: {
    audio: 'ten-seconds.wav',
    text: '10 seconds left! Finish strong.',
  },
  greatWork: {
    audio: 'great-work.wav',
    text: 'Great work! Day 1 complete.',
  },
};

const WARMUP_MOVES: WorkoutMove[] = [
  {
    name: 'Arm circles',
    durationSec: 45,
    cue: 'Big, controlled circles forward for half the time, then backward to loosen your shoulders.',
    images: ['drills/warmup/arm-circles-1.png', 'drills/warmup/arm-circles-2.png'],
  },
  {
    name: 'Shoulder rolls',
    durationSec: 45,
    cue: 'Roll both shoulders up, back, and down. Keep your neck relaxed and breathe steadily.',
    images: ['drills/warmup/shoulder-rolls-1.png', 'drills/warmup/shoulder-rolls-2.png'],
  },
  {
    name: 'Jumping jacks',
    durationSec: 45,
    cue: 'Light on the balls of your feet with steady rhythm to raise your heart rate.',
    images: ['drills/warmup/jumping-jacks-1.png', 'drills/warmup/jumping-jacks-2.png'],
  },
  {
    name: 'Shadow footwork',
    durationSec: 45,
    cue: 'Stay in your boxing stance. Small steps forward, back, left, and right without crossing feet.',
    images: ['drills/warmup/shadow-footwork-1.png', 'drills/warmup/shadow-footwork-2.png'],
  },
];

const COOLDOWN_MOVES: WorkoutMove[] = [
  {
    name: 'Cross-body shoulder stretch',
    durationSec: 45,
    cue: 'Pull one arm gently across your chest and hold, then switch sides halfway.',
    images: ['drills/cooldown/shoulder-stretch-1.png', 'drills/cooldown/shoulder-stretch-2.png'],
  },
  {
    name: 'Overhead triceps & chest stretch',
    durationSec: 45,
    cue: 'Reach behind your neck to stretch each triceps, then clasp hands behind your back to open your chest.',
    images: ['drills/cooldown/triceps-chest-1.png', 'drills/cooldown/triceps-chest-2.png'],
  },
  {
    name: 'Hip flexor & calf stretch',
    durationSec: 45,
    cue: 'Step back into a gentle lunge, press your back heel down, and switch legs halfway.',
    images: ['drills/cooldown/hip-calf-1.png', 'drills/cooldown/hip-calf-2.png'],
  },
  {
    name: 'Deep recovery breathing',
    durationSec: 45,
    cue: 'Inhale slowly through your nose for 4 counts, exhale through your mouth for 6 counts.',
    images: ['drills/cooldown/recovery-breathing-1.png', 'drills/cooldown/recovery-breathing-2.png'],
  },
];

const REST_MOVES: WorkoutMove[] = [
  {
    name: 'Shake out arms & breathe',
    durationSec: 30,
    cue: 'Drop your shoulders, shake out your hands, and take slow deep breaths before the next bell.',
    images: ['drills/rest/shake-out-1.png', 'drills/rest/shake-out-2.png'],
  },
];

export const DAY_1_WORKOUT: WorkoutPlan = {
  id: 'day-1',
  title: 'Day 1: Boxing Foundations',
  subtitle: 'Guided 13-minute session — warm-up, 3 focused rounds, and cool-down.',
  segments: [
    {
      id: 'warmup',
      kind: 'warmup',
      name: 'Warm-up',
      durationSec: 180,
      instructions:
        'Loosen your shoulders and wake up your feet: arm circles, shoulder rolls, jumping jacks, and light shadow footwork. No camera needed.',
      coachNote:
        'No gloves or gear needed — move at a smooth, relaxed beginner pace to warm your joints before throwing punches.',
      supportsCamera: false,
      demo: {
        type: 'card',
        badge: 'WARM-UP · NO CAMERA',
        title: '4 Warm-up Moves (45 s each)',
        moves: WARMUP_MOVES,
      },
      voiceStart: {
        audio: 'warmup.wav',
        text: 'Warm-up, 3 minutes. Start with arm circles, then shoulder rolls, jumping jacks, and light shadow footwork.',
      },
    },
    {
      id: 'round-1',
      kind: 'round',
      name: 'Round 1: Jab',
      durationSec: 120,
      instructions:
        'Focus only on a crisp, straight jab. Snap your lead hand out, keep your rear hand glued to your cheek, and return to guard fast.',
      coachNote:
        'Exhale sharply on every jab and pull your bare fist straight back to your chin — speed comes from staying relaxed.',
      supportsCamera: true,
      demo: {
        type: 'frames',
        drillId: 'jab-cross',
        frames: JAB_CROSS_FRAMES,
      },
      voiceStart: {
        audio: 'round-1.wav',
        text: 'Round 1, 2 minutes. Jab only. Snap your lead hand straight out and bring it right back to your chin.',
      },
    },
    {
      id: 'rest-1',
      kind: 'rest',
      name: 'Rest',
      durationSec: 30,
      instructions: 'Take 30 seconds to recover. Drop your arms, breathe steadily, and get ready for the cross.',
      coachNote:
        'Inhale slowly through your nose and shake out your shoulders — calm breathing resets your focus for Round 2.',
      supportsCamera: false,
      demo: {
        type: 'card',
        badge: 'REST · 30 SEC',
        title: 'Recover Between Rounds',
        moves: REST_MOVES,
      },
      voiceStart: {
        audio: 'rest.wav',
        text: 'Rest, 30 seconds. Drop your shoulders, shake out your arms, and breathe deep.',
      },
    },
    {
      id: 'round-2',
      kind: 'round',
      name: 'Round 2: Cross',
      durationSec: 120,
      instructions:
        'Focus on your rear-hand cross. Pivot your back foot, rotate your hip, drive the punch straight down the middle, and keep your lead hand high.',
      coachNote:
        'Squash the bug with your rear foot so your hips generate the power while your lead hand protects your jaw.',
      supportsCamera: true,
      demo: {
        type: 'frames',
        drillId: 'jab-cross',
        frames: JAB_CROSS_FRAMES,
      },
      voiceStart: {
        audio: 'round-2.wav',
        text: 'Round 2, 2 minutes. Cross only. Pivot your back foot, turn your hip, and drive your rear hand straight.',
      },
    },
    {
      id: 'rest-2',
      kind: 'rest',
      name: 'Rest',
      durationSec: 30,
      instructions: '30 seconds rest. Stay loose, catch your breath, and visualize putting the jab and cross together.',
      coachNote:
        'One final round left! Picture the clean 1-2 rhythm: snap the jab, turn the hip into the cross, then reset to guard.',
      supportsCamera: false,
      demo: {
        type: 'card',
        badge: 'REST · 30 SEC',
        title: 'Recover Before Final Round',
        moves: REST_MOVES,
      },
      voiceStart: {
        audio: 'rest.wav',
        text: 'Rest, 30 seconds. Drop your shoulders, shake out your arms, and breathe deep.',
      },
    },
    {
      id: 'round-3',
      kind: 'round',
      name: 'Round 3: Jab-Cross Combos',
      durationSec: 120,
      instructions:
        'Put it all together with sharp 1-2 jab-cross combos. Keep your chin tucked, turn your hip on the cross, and snap back to your guard after every combo.',
      coachNote:
        'Quality beats speed — reset to a tight guard after every 1-2 combo and keep your elbows tucked close to your ribs.',
      supportsCamera: true,
      demo: {
        type: 'frames',
        drillId: 'jab-cross',
        frames: JAB_CROSS_FRAMES,
      },
      voiceStart: {
        audio: 'round-3.wav',
        text: 'Round 3, 2 minutes. Jab-cross combos. One-two, crisp and straight, then snap right back to your guard.',
      },
    },
    {
      id: 'cooldown',
      kind: 'cooldown',
      name: 'Cool-down',
      durationSec: 180,
      instructions:
        'Bring your heart rate down with gentle stretches for your shoulders, arms, chest, hips, and calves. No camera needed.',
      coachNote:
        'Hold each stretch gently without bouncing — great recovery today makes your Day 2 boxing session feel even sharper.',
      supportsCamera: false,
      demo: {
        type: 'card',
        badge: 'COOL-DOWN · NO CAMERA',
        title: '4 Recovery Stretches (45 s each)',
        moves: COOLDOWN_MOVES,
      },
      voiceStart: {
        audio: 'cooldown.wav',
        text: 'Cool-down, 3 minutes. Slow your breathing and hold each stretch gently.',
      },
    },
  ],
};

export function getWorkoutTotalSeconds(plan: WorkoutPlan): number {
  return plan.segments.reduce((sum, seg) => sum + seg.durationSec, 0);
}

/**
 * Given a card-demo segment and elapsed seconds, returns the active move and its index.
 */
export function getCurrentMove(
  segment: WorkoutSegment,
  elapsedSec: number,
): { move: WorkoutMove; index: number; moveRemainingSec: number } | null {
  if (segment.demo.type !== 'card' || segment.demo.moves.length === 0) return null;
  const clamped = Math.max(0, elapsedSec);
  let cursor = 0;
  for (let i = 0; i < segment.demo.moves.length; i++) {
    const move = segment.demo.moves[i];
    const end = cursor + move.durationSec;
    if (clamped < end || i === segment.demo.moves.length - 1) {
      return {
        move,
        index: i,
        moveRemainingSec: Math.max(0, Math.ceil(end - clamped)),
      };
    }
    cursor = end;
  }
  return null;
}

export function resolvePublicUrl(relativePath: string): string {
  const base = ((import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/').replace(/\/?$/, '/');
  return base + relativePath.replace(/^\/+/, '');
}
