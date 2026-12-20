import type { Stance } from '../live/reference';

export interface FreeDrill {
  id: string;
  name: string;
  /** Frame images under public/ played in a loop like a GIF. */
  frames: string[];
  /** Three short steps, written for an orthodox stance (left foot forward). */
  steps: [string, string, string];
  /** Suggested timer preset when "Start timer" is tapped. */
  preset: { rounds: number; roundSec: number; restSec: number };
}

/** Free drills for every signed-in user: no camera, no trial needed. Media lives in public/drills. */
export const FREE_DRILLS: readonly FreeDrill[] = [
  {
    id: 'warmup-arm-circles',
    name: 'Warm-up: arm circles',
    frames: ['drills/warmup/arm-circles-1.png', 'drills/warmup/arm-circles-2.png'],
    steps: ['Stand tall, feet shoulder-width apart.', 'Make big slow circles with both arms.', 'Switch direction halfway.'],
    preset: { rounds: 1, roundSec: 60, restSec: 15 },
  },
  {
    id: 'warmup-shoulder-rolls',
    name: 'Warm-up: shoulder rolls',
    frames: ['drills/warmup/shoulder-rolls-1.png', 'drills/warmup/shoulder-rolls-2.png'],
    steps: ['Relax your arms by your sides.', 'Roll both shoulders up, back and down.', 'Breathe out on every roll.'],
    preset: { rounds: 1, roundSec: 60, restSec: 15 },
  },
  {
    id: 'warmup-jumping-jacks',
    name: 'Warm-up: jumping jacks',
    frames: ['drills/warmup/jumping-jacks-1.png', 'drills/warmup/jumping-jacks-2.png'],
    steps: ['Start with feet together.', 'Jump out and raise both arms.', 'Land soft on the balls of your feet.'],
    preset: { rounds: 2, roundSec: 60, restSec: 30 },
  },
  {
    id: 'warmup-shadow-footwork',
    name: 'Shadow footwork',
    frames: ['drills/warmup/shadow-footwork-1.png', 'drills/warmup/shadow-footwork-2.png'],
    steps: ['Get in your stance, left foot forward.', 'Step with the left foot first, then the right foot follows.', 'Never cross your feet; keep your guard up.'],
    preset: { rounds: 3, roundSec: 120, restSec: 30 },
  },
  {
    id: 'jab-cross',
    name: 'Jab-cross',
    frames: ['drills/jab-cross/frame-1.png', 'drills/jab-cross/frame-2.png', 'drills/jab-cross/frame-3.png', 'drills/jab-cross/frame-4.png'],
    steps: ['Guard up, left foot forward, chin down.', 'Jab: snap the left hand straight out and back.', 'Cross: turn the right foot and hip, throw the right hand straight.'],
    preset: { rounds: 3, roundSec: 180, restSec: 60 },
  },
  {
    id: 'jab-cross-gloves',
    name: 'Jab-cross with gloves',
    frames: ['drills/jab-cross-gloves/frame-1.png', 'drills/jab-cross-gloves/frame-2.png', 'drills/jab-cross-gloves/frame-3.png', 'drills/jab-cross-gloves/frame-4.png'],
    steps: ['Gloves up by your cheeks, left foot forward.', 'Jab with the left glove, bring it straight back.', 'Cross with the right glove, pivot the right foot.'],
    preset: { rounds: 3, roundSec: 180, restSec: 60 },
  },
  {
    id: 'rest-shake-out',
    name: 'Rest: shake out',
    frames: ['drills/rest/shake-out-1.png', 'drills/rest/shake-out-2.png'],
    steps: ['Walk slowly and breathe through your nose.', 'Shake out your arms and hands.', 'Get ready for the next round.'],
    preset: { rounds: 1, roundSec: 60, restSec: 15 },
  },
  {
    id: 'cooldown-shoulder-stretch',
    name: 'Cool-down: shoulder stretch',
    frames: ['drills/cooldown/shoulder-stretch-1.png', 'drills/cooldown/shoulder-stretch-2.png'],
    steps: ['Pull your left arm across your chest.', 'Hold for 20 seconds, breathe slowly.', 'Switch to the right arm.'],
    preset: { rounds: 1, roundSec: 60, restSec: 15 },
  },
  {
    id: 'cooldown-hip-calf',
    name: 'Cool-down: hip and calf',
    frames: ['drills/cooldown/hip-calf-1.png', 'drills/cooldown/hip-calf-2.png'],
    steps: ['Step your left foot forward into a lunge.', 'Press the right heel down to stretch the calf.', 'Hold, then switch legs.'],
    preset: { rounds: 1, roundSec: 60, restSec: 15 },
  },
  {
    id: 'cooldown-breathing',
    name: 'Cool-down: recovery breathing',
    frames: ['drills/cooldown/recovery-breathing-1.png', 'drills/cooldown/recovery-breathing-2.png'],
    steps: ['Stand or sit tall.', 'Breathe in for 4 counts through the nose.', 'Breathe out for 6 counts.'],
    preset: { rounds: 1, roundSec: 60, restSec: 15 },
  },
];

/**
 * Swaps left and right in a step for a southpaw (right foot forward).
 * Keeps capitals ("Left" -> "Right") and swaps both words in one pass.
 */
export function swapLeftRight(text: string): string {
  return text.replace(/\b(left|right|Left|Right|LEFT|RIGHT)\b/g, (w) => {
    const map: Record<string, string> = {
      left: 'right',
      right: 'left',
      Left: 'Right',
      Right: 'Left',
      LEFT: 'RIGHT',
      RIGHT: 'LEFT',
    };
    return map[w] ?? w;
  });
}

export function getDrillSteps(drill: FreeDrill, stance: Stance): string[] {
  return stance === 'southpaw' ? drill.steps.map(swapLeftRight) : [...drill.steps];
}

/** CSS transform for the drill animation: mirrored for a southpaw. */
export function getDrillTransform(stance: Stance): string {
  return stance === 'southpaw' ? 'scaleX(-1)' : 'none';
}
