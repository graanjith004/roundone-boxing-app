import type { Exercise } from './types';

// All exercise content lives here. Punch numbers: 1 jab, 2 cross, 3 lead hook,
// 4 rear hook, 5 lead uppercut, 6 rear uppercut.
export const EXERCISES: Exercise[] = [
  // ---- Fundamentals and single punches ----
  {
    id: 'stance', name: 'Boxing Stance', seconds: 60, level: 'Beginner', category: 'shadow', icon: 'human-handsup', media: null,
    cues: ['Feet shoulder-width, lead foot forward, rear heel light.', 'Hands up by your cheeks, elbows tucked in.', 'Chin down, knees soft, stay relaxed.'],
  },
  {
    id: 'jab', name: 'Jab', seconds: 60, level: 'Beginner', category: 'shadow', icon: 'boxing-glove', media: null,
    cues: ['Snap the lead hand straight out and straight back.', 'Turn the fist over so the palm faces down at full reach.', 'Keep the rear hand glued to your chin.'],
  },
  {
    id: 'cross', name: 'Cross', seconds: 60, level: 'Beginner', category: 'shadow', icon: 'boxing-glove', media: null,
    cues: ['Drive off the back foot and turn your hip.', 'Punch through the target, then recover fast.', 'Lead hand stays up while the rear hand travels.'],
  },
  {
    id: 'double-jab', name: 'Double Jab', seconds: 60, level: 'Beginner', category: 'shadow', icon: 'boxing-glove', media: null,
    cues: ['Bring the first jab back only halfway.', 'Step in slightly on the second jab.', 'Keep both jabs quick and light.'],
  },
  {
    id: 'body-jab', name: 'Jab to the Body', seconds: 60, level: 'Beginner', category: 'shadow', icon: 'boxing-glove', media: null,
    cues: ['Bend your knees to change level, do not lean over.', 'Aim at belly height.', 'Come back up with your guard high.'],
  },
  {
    id: 'lead-hook', name: 'Lead Hook', seconds: 60, level: 'Intermediate', category: 'shadow', icon: 'boxing-glove', media: null,
    cues: ['Elbow up level with the fist, arm at ninety degrees.', 'Pivot on the lead foot and turn your hips together.', 'Keep it short. Do not swing wide.'],
  },
  {
    id: 'rear-hook', name: 'Rear Hook', seconds: 60, level: 'Intermediate', category: 'shadow', icon: 'boxing-glove', media: null,
    cues: ['Rotate from the back foot through the hip.', 'Keep the lead hand on your cheek.', 'Reset your stance before the next punch.'],
  },
  {
    id: 'lead-uppercut', name: 'Lead Uppercut', seconds: 60, level: 'Intermediate', category: 'shadow', icon: 'boxing-glove', media: null,
    cues: ['Dip slightly on the lead side first.', 'Drive up with your legs, palm facing you.', 'Stop at chin height. Do not over-reach.'],
  },
  {
    id: 'rear-uppercut', name: 'Rear Uppercut', seconds: 60, level: 'Intermediate', category: 'shadow', icon: 'boxing-glove', media: null,
    cues: ['Bend the rear knee and load the hip.', 'Punch upward through the middle.', 'Bring the hand straight back to guard.'],
  },
  {
    id: 'shadow-freestyle', name: 'Freestyle Shadow Boxing', seconds: 120, level: 'Beginner', category: 'shadow', icon: 'karate', media: null,
    cues: ['Picture an opponent in front of you.', 'Mix punches, movement and defence.', 'Stay loose and breathe out on every punch.'],
  },

  // ---- Combinations ----
  {
    id: 'combo-1-2', name: 'Combo 1-2 (Jab, Cross)', seconds: 60, level: 'Beginner', category: 'combos', icon: 'numeric-2-box-multiple-outline', media: null,
    cues: ['The jab sets the range, the cross follows straight away.', 'Rotate the hip on the cross.', 'Both hands return to guard.'],
  },
  {
    id: 'combo-1-1-2', name: 'Combo 1-1-2 (Double Jab, Cross)', seconds: 60, level: 'Beginner', category: 'combos', icon: 'numeric-3-box-multiple-outline', media: null,
    cues: ['Two fast jabs, then commit to the cross.', 'Take a small step forward with the second jab.', 'Finish balanced, not falling in.'],
  },
  {
    id: 'combo-1-2-3', name: 'Combo 1-2-3 (Jab, Cross, Hook)', seconds: 90, level: 'Intermediate', category: 'combos', icon: 'numeric-3-box-multiple-outline', media: null,
    cues: ['The cross loads your weight for the hook.', 'Pivot the lead foot on the hook.', 'Keep the rhythm even: one, two, three.'],
  },
  {
    id: 'combo-1-2-3-2', name: 'Combo 1-2-3-2', seconds: 90, level: 'Intermediate', category: 'combos', icon: 'numeric-4-box-multiple-outline', media: null,
    cues: ['Each punch turns your hips the opposite way.', 'Throw the last cross as hard as the first.', 'Move your feet after the combination.'],
  },
  {
    id: 'combo-2-3-2', name: 'Combo 2-3-2 (Cross, Hook, Cross)', seconds: 90, level: 'Intermediate', category: 'combos', icon: 'numeric-3-box-multiple-outline', media: null,
    cues: ['Start with a sharp cross, no wind-up.', 'Keep the hook tight between the two crosses.', 'Stay low through the middle punch.'],
  },
  {
    id: 'combo-1-2-slip-2', name: 'Combo 1-2, Slip, 2', seconds: 90, level: 'Advanced', category: 'combos', icon: 'numeric-4-box-multiple-outline', media: null,
    cues: ['After the 1-2, slip to the outside of an imaginary jab.', 'Fire the cross from the slipped position.', 'Eyes stay on the target the whole time.'],
  },
  {
    id: 'combo-1-6-3-2', name: 'Combo 1-6-3-2', seconds: 90, level: 'Advanced', category: 'combos', icon: 'numeric-4-box-multiple-outline', media: null,
    cues: ['Jab, rear uppercut, lead hook, cross.', 'Stay compact so the uppercut is hidden behind the jab.', 'Flow from punch to punch without resetting.'],
  },

  // ---- Defence ----
  {
    id: 'slip', name: 'Slips', seconds: 60, level: 'Intermediate', category: 'shadow', icon: 'shield-half-full', media: null,
    cues: ['Small movement: turn the shoulder and move the head off the line.', 'Bend at the knees, not the waist.', 'Hands stay up as you slip.'],
  },
  {
    id: 'roll', name: 'Rolls', seconds: 60, level: 'Intermediate', category: 'shadow', icon: 'shield-half-full', media: null,
    cues: ['Draw a U shape with your head under the punch.', 'Use your legs to go down and come up.', 'Keep your eyes forward, not on the floor.'],
  },
  {
    id: 'pullback-counter', name: 'Pull Back and Counter', seconds: 90, level: 'Advanced', category: 'shadow', icon: 'shield-sword-outline', media: null,
    cues: ['Shift weight to the back foot to make the punch miss.', 'Spring back in with a cross.', 'Do not lean so far that you lose balance.'],
  },

  // ---- Footwork ----
  {
    id: 'step-drag', name: 'Step and Drag', seconds: 60, level: 'Beginner', category: 'footwork', icon: 'shoe-sneaker', media: null,
    cues: ['Move the foot nearest your direction first.', 'The other foot follows the same distance.', 'Never cross your feet or bring them together.'],
  },
  {
    id: 'in-out-bounce', name: 'In and Out Bounce', seconds: 60, level: 'Beginner', category: 'footwork', icon: 'shoe-sneaker', media: null,
    cues: ['Stay on the balls of your feet.', 'Bounce in to range, then straight back out.', 'Keep the bounce small and springy.'],
  },
  {
    id: 'lateral-shuffle', name: 'Lateral Shuffle', seconds: 60, level: 'Beginner', category: 'footwork', icon: 'shoe-sneaker', media: null,
    cues: ['Three steps left, three steps right.', 'Hold your stance width the whole way.', 'Guard up, eyes forward.'],
  },
  {
    id: 'pivot', name: 'Pivots', seconds: 60, level: 'Intermediate', category: 'footwork', icon: 'rotate-right', media: null,
    cues: ['Plant the ball of the lead foot.', 'Swing the rear foot a quarter turn.', 'Finish in a full stance, ready to punch.'],
  },
  {
    id: 'angle-step', name: 'Angle Steps', seconds: 90, level: 'Advanced', category: 'footwork', icon: 'rotate-right', media: null,
    cues: ['Step out at forty-five degrees after a punch.', 'Turn to face the centre line again.', 'Throw a 1-2 from the new angle.'],
  },

  // ---- Conditioning ----
  {
    id: 'skipping', name: 'Skipping', seconds: 120, level: 'Beginner', category: 'conditioning', icon: 'jump-rope', media: null,
    cues: ['Small jumps, just high enough to clear the rope.', 'Turn the rope with your wrists.', 'No rope? Mimic the motion on the spot.'],
  },
  {
    id: 'high-knees', name: 'High Knees', seconds: 45, level: 'Beginner', category: 'conditioning', icon: 'run-fast', media: null,
    cues: ['Drive each knee to hip height.', 'Pump your arms.', 'Land softly on the balls of your feet.'],
  },
  {
    id: 'squat-jumps', name: 'Squat Jumps', seconds: 45, level: 'Intermediate', category: 'conditioning', icon: 'human-handsup', media: null,
    cues: ['Sit back into a squat, chest up.', 'Explode upward.', 'Land quietly and go straight into the next one.'],
  },
  {
    id: 'push-ups', name: 'Push-ups', seconds: 45, level: 'Intermediate', category: 'conditioning', icon: 'arm-flex', media: null,
    cues: ['Hands under shoulders, body in one line.', 'Lower your chest to just above the floor.', 'Drop to your knees if your hips sag.'],
  },
  {
    id: 'mountain-climbers', name: 'Mountain Climbers', seconds: 45, level: 'Intermediate', category: 'conditioning', icon: 'run-fast', media: null,
    cues: ['Start in a high plank.', 'Drive your knees to your chest one at a time.', 'Keep your hips level with your shoulders.'],
  },
  {
    id: 'burpees', name: 'Burpees', seconds: 45, level: 'Advanced', category: 'conditioning', icon: 'fire', media: null,
    cues: ['Hands down, jump your feet back.', 'Chest to the floor, then jump your feet in.', 'Finish with a small jump and reach.'],
  },
  {
    id: 'sprawls', name: 'Sprawls', seconds: 45, level: 'Advanced', category: 'conditioning', icon: 'fire', media: null,
    cues: ['Drop your hips to the floor with legs shot back.', 'Pop straight back up into your stance.', 'Throw a 1-2 after each one if you can.'],
  },
  {
    id: 'plank', name: 'Plank', seconds: 45, level: 'Beginner', category: 'conditioning', icon: 'minus-thick', media: null,
    cues: ['Elbows under shoulders.', 'Squeeze your glutes and brace your stomach.', 'Breathe steadily. Do not hold your breath.'],
  },
  {
    id: 'russian-twists', name: 'Russian Twists', seconds: 45, level: 'Beginner', category: 'conditioning', icon: 'rotate-3d-variant', media: null,
    cues: ['Sit tall, lean back slightly, heels light.', 'Rotate your shoulders, not only your arms.', 'Touch the floor on each side.'],
  },
  {
    id: 'cooldown-stretch', name: 'Cool-down Stretch', seconds: 60, level: 'Beginner', category: 'conditioning', icon: 'yoga', media: null,
    cues: ['Shake out your arms and roll your shoulders.', 'Stretch chest, shoulders and calves.', 'Slow your breathing down.'],
  },

  // ---- Heavy bag, light weights, speed and head movement ----
  {
    id: 'bag-jab-cross', name: 'Bag: Jab and Cross', seconds: 120, level: 'Beginner', category: 'bag', icon: 'boxing-glove', media: null,
    cues: ['Stand a full arm length from the bag.', 'Hit and pull the hand back. Do not push the bag.', 'Move a half step after every two punches.'],
  },
  {
    id: 'bag-power-hooks', name: 'Bag: Power Hooks', seconds: 120, level: 'Intermediate', category: 'bag', icon: 'boxing-glove', media: null,
    cues: ['Step in close so the hook lands with a bent arm.', 'Turn hip and shoulder together.', 'Knuckles land flat, wrist straight.'],
  },
  {
    id: 'bag-body-head', name: 'Bag: Body then Head', seconds: 120, level: 'Intermediate', category: 'bag', icon: 'boxing-glove', media: null,
    cues: ['Bend your knees for the body shot.', 'Rise with the cross and finish with the hook.', 'Breathe out sharply on every punch.'],
  },
  {
    id: 'weights-shadow', name: 'Light Dumbbell Shadow Boxing', seconds: 90, level: 'Intermediate', category: 'weights', icon: 'dumbbell', media: null,
    cues: ['Use 0.5 to 1 kg only. Heavier weights hurt your shoulders.', 'Punch at half speed with full technique.', 'Stop if your form starts to drop.'],
  },
  {
    id: 'weights-uppercuts', name: 'Dumbbell Uppercuts', seconds: 60, level: 'Intermediate', category: 'weights', icon: 'dumbbell', media: null,
    cues: ['Light weights, elbows close to your ribs.', 'Drive from the legs, not the arms.', 'Alternate sides with a steady rhythm.'],
  },
  {
    id: 'speed-flurry', name: 'Speed Flurry', seconds: 30, level: 'Intermediate', category: 'shadow', icon: 'flash', media: null,
    cues: ['Straight punches as fast as you can.', 'Stay relaxed. Tension makes you slow.', 'Keep the punches short and sharp.'],
  },
  {
    id: 'slip-weave-flow', name: 'Slip and Weave Flow', seconds: 90, level: 'Advanced', category: 'shadow', icon: 'shield-half-full', media: null,
    cues: ['Slip, slip, roll, then step away. No punches.', 'Keep moving like water, never stop in front.', 'Hands stay high even when you are not hitting.'],
  },

  // ---- Warm-ups ----
  {
    id: 'wu-jumping-jacks', name: 'Jumping Jacks', seconds: 40, level: 'Beginner', category: 'conditioning', icon: 'human-handsup', media: null,
    cues: ['Light and springy. This raises your heart rate.', 'Land softly on the balls of your feet.'],
  },
  {
    id: 'wu-arm-circles', name: 'Arm Circles', seconds: 30, level: 'Beginner', category: 'conditioning', icon: 'rotate-3d-variant', media: null,
    cues: ['Big slow circles forward, then backward.', 'This wakes up the shoulders that carry every punch.'],
  },
  {
    id: 'wu-shoulder-rolls', name: 'Shoulder Rolls', seconds: 30, level: 'Beginner', category: 'conditioning', icon: 'rotate-3d-variant', media: null,
    cues: ['Roll both shoulders up, back and down.', 'Loose shoulders mean faster hands.'],
  },
  {
    id: 'wu-wrist-rolls', name: 'Wrist Rolls', seconds: 20, level: 'Beginner', category: 'conditioning', icon: 'rotate-right', media: null,
    cues: ['Make fists and circle both wrists each way.', 'Wrists take the impact, so prepare them first.'],
  },
  {
    id: 'wu-torso-twists', name: 'Torso Twists', seconds: 30, level: 'Beginner', category: 'conditioning', icon: 'rotate-3d-variant', media: null,
    cues: ['Turn your shoulders left and right, hips loose.', 'Punch power comes from this rotation.'],
  },
  {
    id: 'wu-hip-circles', name: 'Hip Circles', seconds: 30, level: 'Beginner', category: 'conditioning', icon: 'rotate-right', media: null,
    cues: ['Hands on hips, draw wide slow circles.', 'Hips drive the cross, hooks and uppercuts.'],
  },
  {
    id: 'wu-leg-swings', name: 'Leg Swings', seconds: 30, level: 'Beginner', category: 'conditioning', icon: 'shoe-sneaker', media: null,
    cues: ['Swing one leg forward and back, then switch.', 'Hold a wall if you need balance.'],
  },
  {
    id: 'wu-ankle-bounce', name: 'Ankle Bounces', seconds: 30, level: 'Beginner', category: 'conditioning', icon: 'shoe-sneaker', media: null,
    cues: ['Small quick bounces, heels barely touching.', 'This prepares calves and ankles for footwork.'],
  },
  {
    id: 'wu-neck-rolls', name: 'Neck Looseners', seconds: 20, level: 'Beginner', category: 'conditioning', icon: 'human', media: null,
    cues: ['Gently tilt ear to shoulder on each side.', 'Slow and easy. Never force your neck.'],
  },

  // ---- Cool-downs ----
  {
    id: 'cd-shoulder-stretch', name: 'Shoulder Stretch', seconds: 40, level: 'Beginner', category: 'conditioning', icon: 'yoga', media: null,
    cues: ['Pull one arm across your chest and hold.', 'Switch sides halfway.'],
  },
  {
    id: 'cd-triceps-stretch', name: 'Triceps Stretch', seconds: 40, level: 'Beginner', category: 'conditioning', icon: 'yoga', media: null,
    cues: ['Reach one hand down your back, press the elbow gently.', 'Switch sides halfway.'],
  },
  {
    id: 'cd-chest-opener', name: 'Chest Opener', seconds: 30, level: 'Beginner', category: 'conditioning', icon: 'yoga', media: null,
    cues: ['Clasp hands behind you and lift your chest.', 'This undoes the rounded guard position.'],
  },
  {
    id: 'cd-torso-rotation', name: 'Slow Torso Rotation', seconds: 30, level: 'Beginner', category: 'conditioning', icon: 'yoga', media: null,
    cues: ['Turn slowly to each side and hold for a breath.', 'Releases the obliques used in hooks.'],
  },
  {
    id: 'cd-hip-flexor', name: 'Hip Flexor Stretch', seconds: 40, level: 'Beginner', category: 'conditioning', icon: 'yoga', media: null,
    cues: ['Long lunge, back knee down, hips forward.', 'Switch legs halfway.'],
  },
  {
    id: 'cd-calf-stretch', name: 'Calf Stretch', seconds: 40, level: 'Beginner', category: 'conditioning', icon: 'yoga', media: null,
    cues: ['Back heel pressed to the floor, lean forward.', 'Switch legs halfway.'],
  },
  {
    id: 'cd-hamstring-fold', name: 'Forward Fold', seconds: 30, level: 'Beginner', category: 'conditioning', icon: 'yoga', media: null,
    cues: ['Soft knees, let your arms and head hang.', 'Come up slowly.'],
  },
  {
    id: 'cd-breathing', name: 'Deep Breathing', seconds: 30, level: 'Beginner', category: 'conditioning', icon: 'yoga', media: null,
    cues: ['In through the nose for four, out through the mouth for six.', 'Let your heart rate come down before you stop.'],
  },
];

const byId = new Map(EXERCISES.map((e) => [e.id, e]));

export function getExercise(id: string): Exercise {
  const exercise = byId.get(id);
  if (!exercise) throw new Error(`Unknown exercise: ${id}`);
  return exercise;
}
