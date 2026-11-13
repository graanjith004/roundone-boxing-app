import type { Challenge } from './types';

const REST = null;

// Short names keep the 30-day tables readable.
const SB1 = 'sb-first-rounds', SB2 = 'sb-sharp-hands', SB3 = 'sb-fight-pace';
const FW1 = 'fw-find-your-feet', FW2 = 'fw-ring-movement', FW3 = 'fw-angles-exits';
const CB1 = 'cb-one-two', CB2 = 'cb-hooks-uppercuts', CB3 = 'cb-counter-puncher';
const CD1 = 'cd-skip-core', CD2 = 'cd-engine', CD3 = 'cd-championship';

export const CHALLENGES: Challenge[] = [
  {
    id: 'beginners',
    title: 'Boxing for Beginners',
    tagline: 'Learn the basics, one round at a time',
    icon: 'star',
    free: true,
    days: [
      SB1, FW1, REST, CB1, CD1, SB1, REST, // week 1
      FW1, CB1, SB1, REST, CD1, CB1, REST, // week 2
      SB2, FW1, CB1, REST, CD1, FW2, REST, // week 3
      SB2, CB2, REST, FW2, CD2, SB2, REST, // week 4
      CB2, SB2, // finish
    ],
  },
  {
    id: 'fat-loss',
    title: 'Boxing for Fat Loss',
    tagline: 'High effort, short rests, steady progress',
    icon: 'fire',
    free: false,
    days: [
      CD1, CB1, CD1, REST, SB1, CD1, REST, // week 1
      CD2, CB1, CD1, SB2, REST, CD2, REST, // week 2
      CD2, CB2, CD2, REST, SB2, CD2, REST, // week 3
      CD2, CB2, CD3, REST, SB3, CD2, REST, // week 4
      CD3, SB3, // finish
    ],
  },
  {
    id: 'footwork-defence',
    title: 'Footwork and Defence',
    tagline: 'Move well, get hit less',
    icon: 'shield-half-full',
    free: false,
    days: [
      FW1, SB1, FW1, REST, CB1, FW1, REST, // week 1
      FW2, SB2, FW1, REST, CD1, FW2, REST, // week 2
      FW2, CB2, FW2, SB2, REST, FW3, REST, // week 3
      FW3, CB3, REST, FW2, SB3, FW3, REST, // week 4
      CB3, FW3, // finish
    ],
  },
];

export function getChallenge(id: string): Challenge {
  return CHALLENGES.find((c) => c.id === id) ?? CHALLENGES[0];
}
