import type MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';

export type IconName = keyof typeof MaterialCommunityIcons.glyphMap;

export type Level = 'Beginner' | 'Intermediate' | 'Advanced';
export const LEVELS: Level[] = ['Beginner', 'Intermediate', 'Advanced'];

export type CategoryId = 'shadow' | 'footwork' | 'combos' | 'conditioning' | 'bag' | 'weights';

/** Which part of a class an exercise belongs to. */
export type Section = 'warmup' | 'main' | 'cooldown';

/** Decides the day-specific warm-up and cool-down for a class. */
export type Focus = 'hands' | 'power' | 'legs' | 'defence' | 'engine';

export type Equipment = 'none' | 'bag' | 'weights';

/**
 * Media shown in the player for an exercise.
 * null = illustrated placeholder. To use real footage later, set for example
 *   media: { type: 'image', source: require('@/assets/media/jab.jpg') }
 *   media: { type: 'video', source: require('@/assets/media/jab.mp4') }
 * and extend src/components/ExerciseMedia.tsx (video needs the expo-video package).
 */
export type Media = { type: 'image' | 'video'; source: number | string } | null;

export interface Exercise {
  id: string;
  name: string;
  /** Default round length in seconds. A workout can override it. */
  seconds: number;
  cues: string[];
  level: Level;
  category: CategoryId;
  icon: IconName;
  media: Media;
}

export interface WorkoutRound {
  exerciseId: string;
  /** Overrides the exercise's default length. */
  seconds?: number;
}

export interface Workout {
  id: string;
  title: string;
  blurb: string;
  category: CategoryId;
  level: Level;
  /** Rest between rounds, in seconds. */
  restSeconds: number;
  /** Rough effort (MET) used for the calorie estimate. */
  met: number;
  /** Picks the warm-up and cool-down that suit this class. */
  focus: Focus;
  /** One or two sentences: what today's class teaches. */
  lesson: string;
  equipment: Equipment;
  rounds: WorkoutRound[];
}

export interface Challenge {
  id: string;
  title: string;
  tagline: string;
  icon: IconName;
  /** Free challenges are open to everyone; the rest need a plan. */
  free: boolean;
  /** 30 entries. A workout id, or null for a rest day. */
  days: (string | null)[];
}
