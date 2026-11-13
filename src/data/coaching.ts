// Extra teaching for the technique library: the one trick that makes a move
// click, the mistakes beginners make, and the muscles doing the work.

export interface Coaching {
  trick: string;
  mistakes: string[];
  muscles: string;
}

export const COACHING: Record<string, Coaching> = {
  stance: {
    trick: 'Imagine standing on train tracks, not a tightrope: feet on two separate rails. If a gentle push from the side would topple you, your feet are too narrow.',
    mistakes: ['Feet in one line, so balance is lost.', 'Standing square-on to the opponent.', 'Chin lifted and elbows flared.'],
    muscles: 'Calves, thighs, core',
  },
  jab: {
    trick: 'Think "touch a hot stove". The hand shoots out and snaps back faster than it went. The speed is in the return.',
    mistakes: ['Dropping the hand before punching, which warns the opponent.', 'Leaning the head forward past the lead knee.', 'Leaving the jab out instead of pulling it back.'],
    muscles: 'Lead shoulder, triceps, upper back',
  },
  cross: {
    trick: 'Squash a bug with the ball of your back foot. If that heel turns out, your hip has turned, and the punch has power.',
    mistakes: ['Punching with the arm only, back foot flat.', 'Dropping the lead hand while the cross travels.', 'Over-reaching and falling forward.'],
    muscles: 'Rear leg, hips, obliques, chest',
  },
  'double-jab': {
    trick: 'The first jab is a question, the second is the answer. Only pull the first one back halfway, like knocking twice on a door.',
    mistakes: ['Two slow full jabs instead of a quick double.', 'Feet staying planted on the second jab.'],
    muscles: 'Lead shoulder, triceps',
  },
  'body-jab': {
    trick: 'Go down like an elevator, not like a bow. Bend your knees until your eyes are level with the target, back straight.',
    mistakes: ['Bending at the waist and looking at the floor.', 'Dropping the rear hand on the way down.'],
    muscles: 'Thighs, core, lead shoulder',
  },
  'lead-hook': {
    trick: 'Hold a cup of tea at chin height and turn your whole body to pour it sideways. Arm stays bent; the body does the turning.',
    mistakes: ['Swinging a wide arm like a slap.', 'Elbow dropping below the fist.', 'No pivot on the lead foot.'],
    muscles: 'Obliques, hips, lead shoulder',
  },
  'rear-hook': {
    trick: 'Start it like a cross, then bend it. Turn the back knee in toward the front knee as the punch lands.',
    mistakes: ['Winding the arm back first.', 'Lead hand falling away from the cheek.'],
    muscles: 'Rear hip, obliques, chest',
  },
  'lead-uppercut': {
    trick: 'Scoop ice cream from a tub at your hip and bring it up to your own chin height. Legs push, arm just carries it.',
    mistakes: ['Dropping the hand all the way to the waist.', 'Leaning back as the punch rises.'],
    muscles: 'Thighs, core, biceps, shoulder',
  },
  'rear-uppercut': {
    trick: 'Feel like you are standing up out of a small squat with a bag of shopping in the rear hand.',
    mistakes: ['Punching only with the arm.', 'Lifting the chin with the punch.'],
    muscles: 'Rear leg, hips, core',
  },
  slip: {
    trick: 'Slip to the lead side by trying to touch your rear hand to your lead knee without bending your back. Your knees bend, your shoulders turn, and your head moves off the line by itself.',
    mistakes: ['Moving the head too far and losing balance.', 'Bending at the waist and losing sight of the opponent.', 'Dropping the hands while slipping.'],
    muscles: 'Thighs, calves, obliques',
  },
  roll: {
    trick: 'Imagine a rope stretched at chin height. Go under it and come up the other side, drawing a letter U with your nose.',
    mistakes: ['Bending the back instead of the knees.', 'Looking at the floor.', 'Coming up in the same place you went down.'],
    muscles: 'Thighs, glutes, core',
  },
  'pullback-counter': {
    trick: 'Rock back as if someone flicked water at your face, then come forward on the rebound. The pull loads the counter like a spring.',
    mistakes: ['Leaning from the waist with feet stuck.', 'Pausing at the back instead of firing straight away.'],
    muscles: 'Rear leg, core, chest',
  },
  'step-drag': {
    trick: 'Pretend your ankles are tied with a short rope. The feet can never get closer or wider than your stance.',
    mistakes: ['Crossing the feet.', 'Hopping instead of sliding.', 'Bringing the feet together after each step.'],
    muscles: 'Calves, thighs, hips',
  },
  pivot: {
    trick: 'Stub out a cigarette with the ball of your lead foot while the back foot swings like a door.',
    mistakes: ['Pivoting on the heel.', 'Ending with feet in one line.'],
    muscles: 'Calves, hips, core',
  },
  'in-out-bounce': {
    trick: 'Think of the floor as hot sand: light, quick touches, never settling flat.',
    mistakes: ['Big jumps that waste energy.', 'Landing flat-footed.'],
    muscles: 'Calves, ankles',
  },
  'angle-step': {
    trick: 'After you punch, step to "eleven o\'clock" or "one o\'clock" instead of straight back. You hit, then you are not there.',
    mistakes: ['Stepping straight back in a line.', 'Turning your back as you move.'],
    muscles: 'Thighs, hips, calves',
  },
  'combo-1-2': {
    trick: 'Say "pa-PAM" out loud. The jab is the quick "pa", the cross lands on "PAM" with no gap between them.',
    mistakes: ['Pausing between the two punches.', 'Starting the cross before the jab has returned.'],
    muscles: 'Shoulders, hips, core',
  },
  'combo-1-2-3': {
    trick: 'The cross turns your body like winding a spring. The hook is the spring letting go.',
    mistakes: ['Resetting to guard before the hook.', 'Hook thrown with the arm after the hips have stopped.'],
    muscles: 'Hips, obliques, shoulders',
  },
  skipping: {
    trick: 'Jump only high enough to slide a pencil under your feet. Small jumps let you skip for whole rounds.',
    mistakes: ['Jumping too high.', 'Turning the rope with the whole arm.'],
    muscles: 'Calves, shoulders, forearms',
  },
  'shadow-freestyle': {
    trick: 'Give your imaginary opponent a height and make them punch back. Every few seconds, defend something before you attack again.',
    mistakes: ['Standing still and only punching.', 'Punching at empty air with no target.'],
    muscles: 'Whole body',
  },
  'speed-flurry': {
    trick: 'Relax your fists to "holding a butterfly" tightness and only squeeze at the moment of impact.',
    mistakes: ['Tensing the shoulders.', 'Punches getting shorter until they are just arm shakes.'],
    muscles: 'Shoulders, triceps',
  },
  'slip-weave-flow': {
    trick: 'Move as if dodging raindrops one at a time. Smooth and continuous beats fast and jerky.',
    mistakes: ['Stopping square in front after each move.', 'Hands dropping as you get tired.'],
    muscles: 'Thighs, core, calves',
  },
};

/** Exercises shown in the technique library, in teaching order. */
export const LIBRARY: { title: string; ids: string[] }[] = [
  { title: 'Start here', ids: ['stance', 'jab', 'cross', 'combo-1-2'] },
  { title: 'Power punches', ids: ['lead-hook', 'rear-hook', 'lead-uppercut', 'rear-uppercut', 'combo-1-2-3'] },
  { title: 'Defence', ids: ['slip', 'roll', 'pullback-counter', 'slip-weave-flow'] },
  { title: 'Footwork', ids: ['step-drag', 'in-out-bounce', 'pivot', 'angle-step'] },
  { title: 'Sharpening', ids: ['double-jab', 'body-jab', 'speed-flurry', 'shadow-freestyle', 'skipping'] },
];

/** Techniques anyone can open without a plan. */
export const FREE_TECHNIQUES = new Set(['stance', 'jab', 'cross', 'combo-1-2', 'step-drag', 'slip']);
