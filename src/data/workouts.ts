import { getExercise } from './exercises';
import type { CategoryId, Focus, IconName, Section, Workout } from './types';

export const CATEGORIES: { id: CategoryId; name: string; icon: IconName }[] = [
  { id: 'shadow', name: 'Shadow Boxing', icon: 'karate' },
  { id: 'footwork', name: 'Footwork', icon: 'shoe-sneaker' },
  { id: 'combos', name: 'Combos', icon: 'boxing-glove' },
  { id: 'conditioning', name: 'Conditioning', icon: 'fire' },
  { id: 'bag', name: 'Heavy Bag', icon: 'boxing-glove' },
  { id: 'weights', name: 'Light Weights', icon: 'dumbbell' },
];

/**
 * Every class opens with a warm-up and closes with a cool-down chosen for what
 * that class trains, so the muscles used that day are prepared and then released.
 */
export const WARMUPS: Record<Focus, { why: string; ids: string[] }> = {
  hands: {
    why: 'Straight punches load the shoulders, wrists and upper back.',
    ids: ['wu-jumping-jacks', 'wu-arm-circles', 'wu-shoulder-rolls', 'wu-wrist-rolls'],
  },
  power: {
    why: 'Hooks and uppercuts are driven by the hips and the twist of your trunk.',
    ids: ['wu-jumping-jacks', 'wu-torso-twists', 'wu-hip-circles', 'wu-arm-circles'],
  },
  legs: {
    why: 'Footwork lives in the ankles, calves and hips.',
    ids: ['wu-ankle-bounce', 'wu-leg-swings', 'wu-hip-circles', 'wu-jumping-jacks'],
  },
  defence: {
    why: 'Slips and rolls need loose knees, a mobile trunk and a relaxed neck.',
    ids: ['wu-neck-rolls', 'wu-torso-twists', 'wu-hip-circles', 'wu-ankle-bounce'],
  },
  engine: {
    why: 'Conditioning uses the whole body, so everything gets a turn.',
    ids: ['wu-jumping-jacks', 'wu-arm-circles', 'wu-leg-swings', 'wu-torso-twists'],
  },
};

export const COOLDOWNS: Record<Focus, { why: string; ids: string[] }> = {
  hands: {
    why: 'Release the shoulders, triceps and chest that carried your punches.',
    ids: ['cd-shoulder-stretch', 'cd-triceps-stretch', 'cd-chest-opener', 'cd-breathing'],
  },
  power: {
    why: 'Unwind the obliques and hips that powered the rotation.',
    ids: ['cd-torso-rotation', 'cd-hip-flexor', 'cd-shoulder-stretch', 'cd-breathing'],
  },
  legs: {
    why: 'Lengthen the calves, hips and hamstrings after all that movement.',
    ids: ['cd-calf-stretch', 'cd-hip-flexor', 'cd-hamstring-fold', 'cd-breathing'],
  },
  defence: {
    why: 'Ease the thighs and trunk after bending and turning.',
    ids: ['cd-hamstring-fold', 'cd-torso-rotation', 'cd-calf-stretch', 'cd-breathing'],
  },
  engine: {
    why: 'Bring the heart rate down and stretch the big muscle groups.',
    ids: ['cd-breathing', 'cd-hamstring-fold', 'cd-hip-flexor', 'cd-chest-opener'],
  },
};

const r = (exerciseId: string, seconds?: number) => ({ exerciseId, seconds });

export const WORKOUTS: Workout[] = [
  // ---- Shadow Boxing ----
  {
    id: 'sb-first-rounds', title: 'First Rounds', blurb: 'Stance, jab and cross from zero.',
    lesson: 'Today you learn how to stand and how to throw your two straight punches correctly before adding any speed.',
    category: 'shadow', level: 'Beginner', restSeconds: 30, met: 6, focus: 'hands', equipment: 'none',
    rounds: [r('stance'), r('jab'), r('cross'), r('combo-1-2'), r('shadow-freestyle', 90)],
  },
  {
    id: 'sb-sharp-hands', title: 'Sharp Hands', blurb: 'Faster hands with hooks and slips.',
    lesson: 'You sharpen the jab, add the lead hook and start mixing a slip into your combinations.',
    category: 'shadow', level: 'Intermediate', restSeconds: 45, met: 7.5, focus: 'hands', equipment: 'none',
    rounds: [r('double-jab', 90), r('combo-1-2-3', 120), r('lead-hook', 90), r('combo-1-2-3-2', 120), r('slip', 90), r('speed-flurry'), r('shadow-freestyle', 120)],
  },
  {
    id: 'sb-fight-pace', title: 'Fight Pace', blurb: 'Six full three-minute rounds.',
    lesson: 'Full-length rounds at fight rhythm: attack, defend, move, repeat.',
    category: 'shadow', level: 'Advanced', restSeconds: 60, met: 9, focus: 'power', equipment: 'none',
    rounds: [r('shadow-freestyle', 180), r('combo-1-6-3-2', 180), r('combo-1-2-slip-2', 180), r('pullback-counter', 180), r('combo-2-3-2', 180), r('shadow-freestyle', 180)],
  },
  {
    id: 'sb-untouchable', title: 'Untouchable', blurb: 'Head movement with no punches at all.',
    lesson: 'A whole class of slipping, rolling and gliding away, for boxers who want to make opponents miss.',
    category: 'shadow', level: 'Advanced', restSeconds: 45, met: 7.5, focus: 'defence', equipment: 'none',
    rounds: [r('slip', 120), r('roll', 120), r('pullback-counter', 120), r('slip-weave-flow', 120), r('angle-step', 120), r('slip-weave-flow', 120)],
  },

  // ---- Footwork ----
  {
    id: 'fw-find-your-feet', title: 'Find Your Feet', blurb: 'Balance and basic ring movement.',
    lesson: 'You learn to move in every direction without ever losing your stance.',
    category: 'footwork', level: 'Beginner', restSeconds: 30, met: 5.5, focus: 'legs', equipment: 'none',
    rounds: [r('stance'), r('step-drag'), r('in-out-bounce'), r('lateral-shuffle'), r('step-drag'), r('shadow-freestyle', 60)],
  },
  {
    id: 'fw-ring-movement', title: 'Ring Movement', blurb: 'Pivots and angles while punching.',
    lesson: 'You add the pivot and the angle step so you can hit and then not be there.',
    category: 'footwork', level: 'Intermediate', restSeconds: 40, met: 7, focus: 'legs', equipment: 'none',
    rounds: [r('step-drag', 90), r('pivot', 90), r('in-out-bounce', 90), r('lateral-shuffle', 90), r('angle-step', 90), r('shadow-freestyle', 120)],
  },
  {
    id: 'fw-angles-exits', title: 'Angles and Exits', blurb: 'Hit, move off the line, hit again.',
    lesson: 'Advanced movement: leaving at an angle after every exchange.',
    category: 'footwork', level: 'Advanced', restSeconds: 45, met: 8.5, focus: 'legs', equipment: 'none',
    rounds: [r('angle-step', 120), r('pivot', 120), r('pullback-counter', 120), r('roll', 120), r('combo-1-2-slip-2', 120), r('shadow-freestyle', 180)],
  },

  // ---- Combos ----
  {
    id: 'cb-one-two', title: 'The One-Two', blurb: 'Straight punches, clean and simple.',
    lesson: 'The jab-cross is the most used combination in boxing. Today you make it automatic.',
    category: 'combos', level: 'Beginner', restSeconds: 30, met: 6.5, focus: 'hands', equipment: 'none',
    rounds: [r('jab'), r('cross'), r('combo-1-2'), r('double-jab'), r('combo-1-1-2'), r('body-jab'), r('combo-1-2', 90)],
  },
  {
    id: 'cb-hooks-uppercuts', title: 'Hooks and Uppercuts', blurb: 'Add power punches to your combos.',
    lesson: 'You learn the four bent-arm punches one at a time, then put them into combinations.',
    category: 'combos', level: 'Intermediate', restSeconds: 45, met: 8, focus: 'power', equipment: 'none',
    rounds: [r('lead-hook', 90), r('rear-hook', 90), r('lead-uppercut', 90), r('rear-uppercut', 90), r('combo-1-2-3', 120), r('combo-2-3-2', 120)],
  },
  {
    id: 'cb-counter-puncher', title: 'Counter Puncher', blurb: 'Defend first, then answer back.',
    lesson: 'Make them miss, then make them pay: every round starts with defence.',
    category: 'combos', level: 'Advanced', restSeconds: 60, met: 9, focus: 'defence', equipment: 'none',
    rounds: [r('slip', 120), r('combo-1-2-slip-2', 150), r('roll', 120), r('pullback-counter', 150), r('combo-1-6-3-2', 150), r('combo-1-2-3-2', 150), r('shadow-freestyle', 180)],
  },

  // ---- Conditioning ----
  {
    id: 'cd-skip-core', title: 'Skip and Core', blurb: 'Light cardio and a strong middle.',
    lesson: 'A gentle fitness class that builds the stamina and core a boxer needs.',
    category: 'conditioning', level: 'Beginner', restSeconds: 30, met: 7, focus: 'engine', equipment: 'none',
    rounds: [r('skipping'), r('plank'), r('high-knees'), r('russian-twists'), r('skipping', 90)],
  },
  {
    id: 'cd-engine', title: 'Engine Builder', blurb: 'Short hard bursts, short rests.',
    lesson: 'Interval work that burns a lot of energy and trains you to recover between rounds.',
    category: 'conditioning', level: 'Intermediate', restSeconds: 30, met: 9, focus: 'engine', equipment: 'none',
    rounds: [r('skipping'), r('squat-jumps'), r('mountain-climbers'), r('push-ups'), r('burpees'), r('high-knees'), r('plank', 60)],
  },
  {
    id: 'cd-championship', title: 'Championship Rounds', blurb: 'The hardest session in the app.',
    lesson: 'Long, demanding conditioning for boxers who already train regularly.',
    category: 'conditioning', level: 'Advanced', restSeconds: 40, met: 10.5, focus: 'engine', equipment: 'none',
    rounds: [r('skipping', 180), r('burpees', 60), r('sprawls', 60), r('mountain-climbers', 60), r('push-ups', 60), r('squat-jumps', 60), r('russian-twists', 60), r('plank', 90), r('skipping', 180)],
  },

  // ---- Heavy bag (for people who have a bag at home) ----
  {
    id: 'bag-basics', title: 'Bag Basics', blurb: 'Your first rounds on a heavy bag.',
    lesson: 'You learn distance and how to hit a bag without hurting your wrists.',
    category: 'bag', level: 'Beginner', restSeconds: 45, met: 8, focus: 'hands', equipment: 'bag',
    rounds: [r('stance'), r('bag-jab-cross'), r('step-drag'), r('bag-jab-cross'), r('bag-jab-cross', 90)],
  },
  {
    id: 'bag-power', title: 'Bag Power Rounds', blurb: 'Hooks and body shots with real impact.',
    lesson: 'Power from the legs and hips, landed on the bag from the right distance.',
    category: 'bag', level: 'Intermediate', restSeconds: 60, met: 9.5, focus: 'power', equipment: 'bag',
    rounds: [r('bag-jab-cross'), r('bag-power-hooks'), r('bag-body-head'), r('bag-power-hooks'), r('bag-body-head'), r('speed-flurry')],
  },

  // ---- Light weights ----
  {
    id: 'wt-speed-hands', title: 'Speed Hands with Weights', blurb: 'Light dumbbells, then fast empty hands.',
    lesson: 'Short weighted rounds followed by empty-hand speed rounds, a classic way to feel faster.',
    category: 'weights', level: 'Intermediate', restSeconds: 45, met: 8, focus: 'hands', equipment: 'weights',
    rounds: [r('weights-shadow'), r('speed-flurry'), r('weights-uppercuts'), r('speed-flurry'), r('weights-shadow'), r('combo-1-2', 90)],
  },
];

const byId = new Map(WORKOUTS.map((w) => [w.id, w]));

export function getWorkout(id: string | undefined): Workout | undefined {
  return id ? byId.get(id) : undefined;
}

/** Beginner classes are free. Everything else needs a plan. */
export function isPremium(workout: Workout): boolean {
  return workout.level !== 'Beginner';
}

export function roundSeconds(round: Workout['rounds'][number]): number {
  return round.seconds ?? getExercise(round.exerciseId).seconds;
}

export interface ClassStep {
  section: Section;
  exerciseId: string;
  seconds: number;
}

/** The whole class in order: warm-up, main rounds, cool-down. */
export function classSteps(workout: Workout): ClassStep[] {
  const step = (section: Section) => (exerciseId: string): ClassStep => ({
    section,
    exerciseId,
    seconds: getExercise(exerciseId).seconds,
  });
  return [
    ...WARMUPS[workout.focus].ids.map(step('warmup')),
    ...workout.rounds.map((round): ClassStep => ({ section: 'main', exerciseId: round.exerciseId, seconds: roundSeconds(round) })),
    ...COOLDOWNS[workout.focus].ids.map(step('cooldown')),
  ];
}

/** Total length including warm-up, rests and cool-down, in seconds. */
export function workoutSeconds(workout: Workout): number {
  const work = classSteps(workout).reduce((sum, s) => sum + s.seconds, 0);
  return work + workout.restSeconds * Math.max(0, workout.rounds.length - 1);
}

export function workoutMinutes(workout: Workout): number {
  return Math.round(workoutSeconds(workout) / 60);
}

export function categoryName(id: CategoryId): string {
  return CATEGORIES.find((c) => c.id === id)?.name ?? id;
}

export function categoryIcon(id: CategoryId): IconName {
  return CATEGORIES.find((c) => c.id === id)?.icon ?? 'boxing-glove';
}
