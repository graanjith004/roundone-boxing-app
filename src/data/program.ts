import { DAY_1_WORKOUT, WorkoutPlan, WorkoutSegment, getWorkoutTotalSeconds } from './workouts';

export const PROGRAM_TOTAL_DAYS = 14;

export type ProgramDayStatus = 'available' | 'coming_soon';

export interface TrainingProgramDay {
  dayNumber: number;
  id: string;
  title: string;
  shortTitle: string;
  focus: string;
  estimatedMinutes: number;
  status: ProgramDayStatus;
  /** Human-readable availability badge for upcoming days. */
  availabilityLabel: string;
  /** Full structured workout definition when status === 'available'. */
  workout?: WorkoutPlan;
}

export interface GroupedWorkoutSections {
  warmup: WorkoutSegment[];
  mainWorkout: WorkoutSegment[];
  cooldown: WorkoutSegment[];
  warmupSec: number;
  mainWorkoutSec: number;
  cooldownSec: number;
  totalSec: number;
}

/**
 * Scalable 14-day boxing training program definition.
 * Day 1 is fully implemented; Day 2 is surfaced as the upcoming session ("Coming Soon"),
 * and Days 3–14 are defined in the same schema so future workouts plug in without
 * changing navigation, progress tracking, or screen architecture.
 */
export const TRAINING_PROGRAM_14_DAYS: readonly TrainingProgramDay[] = [
  {
    dayNumber: 1,
    id: 'day-1',
    title: DAY_1_WORKOUT.title,
    shortTitle: 'Boxing Foundations',
    focus: 'Stance, guard discipline, jab, cross, and 1-2 combinations',
    estimatedMinutes: Math.round(getWorkoutTotalSeconds(DAY_1_WORKOUT) / 60),
    status: 'available',
    availabilityLabel: 'Available Now',
    workout: DAY_1_WORKOUT,
  },
  {
    dayNumber: 2,
    id: 'day-2',
    title: 'Day 2: Footwork & Guard Discipline',
    shortTitle: 'Footwork & Guard Discipline',
    focus: 'Step-and-slide movement, guard return speed, and defensive posture',
    estimatedMinutes: 15,
    status: 'coming_soon',
    availabilityLabel: 'Coming Soon',
  },
  {
    dayNumber: 3,
    id: 'day-3',
    title: 'Day 3: Lead Hook Fundamentals',
    shortTitle: 'Lead Hook Fundamentals',
    focus: 'Hip rotation, tight elbow arc, and 1-2-3 combination mechanics',
    estimatedMinutes: 15,
    status: 'coming_soon',
    availabilityLabel: 'Coming Soon',
  },
  {
    dayNumber: 4,
    id: 'day-4',
    title: 'Day 4: Head Movement & Slips',
    shortTitle: 'Head Movement & Slips',
    focus: 'Slipping straight punches while keeping hands high and balanced',
    estimatedMinutes: 15,
    status: 'coming_soon',
    availabilityLabel: 'Coming Soon',
  },
  {
    dayNumber: 5,
    id: 'day-5',
    title: 'Day 5: Power Cross & Hip Drive',
    shortTitle: 'Power Cross & Hip Drive',
    focus: 'Weight transfer, rear foot pivot, and crisp recovery to guard',
    estimatedMinutes: 16,
    status: 'coming_soon',
    availabilityLabel: 'Coming Soon',
  },
  {
    dayNumber: 6,
    id: 'day-6',
    title: 'Day 6: Body Shot Combinations',
    shortTitle: 'Body Shot Combinations',
    focus: 'Level changes, jab to the head, cross and hook to the body',
    estimatedMinutes: 16,
    status: 'coming_soon',
    availabilityLabel: 'Coming Soon',
  },
  {
    dayNumber: 7,
    id: 'day-7',
    title: 'Day 7: Active Recovery & Mobility',
    shortTitle: 'Active Recovery & Mobility',
    focus: 'Light shadowboxing flow, shoulder mobility, and breath control',
    estimatedMinutes: 12,
    status: 'coming_soon',
    availabilityLabel: 'Coming Soon',
  },
  {
    dayNumber: 8,
    id: 'day-8',
    title: 'Day 8: Double Jab & Range Control',
    shortTitle: 'Double Jab & Range Control',
    focus: 'Controlling distance with double jabs and sharp exits',
    estimatedMinutes: 16,
    status: 'coming_soon',
    availabilityLabel: 'Coming Soon',
  },
  {
    dayNumber: 9,
    id: 'day-9',
    title: 'Day 9: Uppercuts & Inside Guard',
    shortTitle: 'Uppercuts & Inside Guard',
    focus: 'Compact rear and lead uppercuts with tight chin protection',
    estimatedMinutes: 16,
    status: 'coming_soon',
    availabilityLabel: 'Coming Soon',
  },
  {
    dayNumber: 10,
    id: 'day-10',
    title: 'Day 10: Pivots & Angle Creation',
    shortTitle: 'Pivots & Angle Creation',
    focus: 'Off-line footwork, pivoting off combinations, and counter angles',
    estimatedMinutes: 18,
    status: 'coming_soon',
    availabilityLabel: 'Coming Soon',
  },
  {
    dayNumber: 11,
    id: 'day-11',
    title: 'Day 11: Counter-Punching Flow',
    shortTitle: 'Counter-Punching Flow',
    focus: 'Slip-cross, roll-hook, and immediate guard resets',
    estimatedMinutes: 18,
    status: 'coming_soon',
    availabilityLabel: 'Coming Soon',
  },
  {
    dayNumber: 12,
    id: 'day-12',
    title: 'Day 12: High-Tempo Conditioning',
    shortTitle: 'High-Tempo Conditioning',
    focus: 'Sustained combination output with strict form under fatigue',
    estimatedMinutes: 18,
    status: 'coming_soon',
    availabilityLabel: 'Coming Soon',
  },
  {
    dayNumber: 13,
    id: 'day-13',
    title: 'Day 13: Rhythm & Feints',
    shortTitle: 'Rhythm & Feints',
    focus: 'Setting traps with hand and foot feints before sharp bursts',
    estimatedMinutes: 18,
    status: 'coming_soon',
    availabilityLabel: 'Coming Soon',
  },
  {
    dayNumber: 14,
    id: 'day-14',
    title: 'Day 14: Foundation Check-In',
    shortTitle: 'Foundation Check-In',
    focus: 'Full 14-day review combining defense, footwork, and 4-punch combos',
    estimatedMinutes: 20,
    status: 'coming_soon',
    availabilityLabel: 'Coming Soon',
  },
];

export function getProgramDay(dayNumber: number): TrainingProgramDay | undefined {
  return TRAINING_PROGRAM_14_DAYS.find((d) => d.dayNumber === dayNumber);
}

/** Strict guard so unavailable days (Days 2–14) can never be accidentally started. */
export function canStartProgramDay(day: TrainingProgramDay | null | undefined): boolean {
  return Boolean(day && day.status === 'available' && day.workout && day.workout.segments.length > 0);
}

/** Clearly separates any workout plan into Warm-up, Main Boxing Workout, and Cool-down sections. */
export function groupWorkoutSections(plan: WorkoutPlan): GroupedWorkoutSections {
  const warmup = plan.segments.filter((s) => s.kind === 'warmup');
  const mainWorkout = plan.segments.filter((s) => s.kind === 'round' || s.kind === 'rest');
  const cooldown = plan.segments.filter((s) => s.kind === 'cooldown');

  const sumSec = (items: WorkoutSegment[]) => items.reduce((acc, s) => acc + s.durationSec, 0);
  const warmupSec = sumSec(warmup);
  const mainWorkoutSec = sumSec(mainWorkout);
  const cooldownSec = sumSec(cooldown);

  return {
    warmup,
    mainWorkout,
    cooldown,
    warmupSec,
    mainWorkoutSec,
    cooldownSec,
    totalSec: warmupSec + mainWorkoutSec + cooldownSec,
  };
}
