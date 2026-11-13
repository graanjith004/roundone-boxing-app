export type BadgeGroup = 'days' | 'workouts' | 'rounds';

export interface BadgeDef {
  id: string;
  group: BadgeGroup;
  target: number;
}

const make = (group: BadgeGroup, targets: number[]): BadgeDef[] =>
  targets.map((target) => ({ id: `${group}-${target}`, group, target }));

// 13 badges in total.
export const BADGES: BadgeDef[] = [
  ...make('days', [3, 10, 20, 50, 100]),
  ...make('workouts', [1, 5, 15, 30]),
  ...make('rounds', [10, 50, 150, 300]),
];

export const BADGE_GROUPS: BadgeGroup[] = ['days', 'workouts', 'rounds'];
