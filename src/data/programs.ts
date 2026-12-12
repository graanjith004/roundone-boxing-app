// Draft drill order, to be confirmed by Limitless Boxing coaches.
import { ClubMoveClip, LIMITLESS_BOXING_MOVESET } from './clubs';
import { DAY_1_WORKOUT, WorkoutPlan, WorkoutSegment } from './workouts';

export const BOXING_FOUNDATIONS_PROGRAM_ID = 'boxing-foundations';
export const JAB_CROSS_MOVE_ID = 'lb-move-3-jab-cross';

export type ProgramLevel = 'Beginner' | 'Beginner+' | 'Intermediate';

export interface ProgramDrillInfo {
  moveId: string;
  label: string;
  oneLiner: string;
  supportsCamera: boolean;
}

export interface ProgramSession {
  sessionNumber: number;
  week: 1 | 2;
  title: string;
  roundCount: number;
  workout: WorkoutPlan;
}

export interface TrainingProgram {
  id: string;
  name: string;
  level: ProgramLevel;
  summary: string;
  weeks: 2;
  sessionsPerWeek: 3;
  drills: readonly ProgramDrillInfo[];
  sessions: readonly ProgramSession[];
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

const MOVES_BY_ID: ReadonlyMap<string, ClubMoveClip> = new Map(
  LIMITLESS_BOXING_MOVESET.moves.map((m) => [m.id, m]),
);

export function getCoachMoveClip(moveId: string): ClubMoveClip | undefined {
  return MOVES_BY_ID.get(moveId);
}

const WARMUP_SEGMENT = DAY_1_WORKOUT.segments[0];
const REST_TEMPLATE = DAY_1_WORKOUT.segments[2];
const COOLDOWN_SEGMENT = DAY_1_WORKOUT.segments[6];

function buildRestSegment(restIndex: number, nextRoundName: string): WorkoutSegment {
  return {
    ...REST_TEMPLATE,
    id: `rest-${restIndex}`,
    instructions: `Take 30 seconds to recover. Drop your arms, breathe steadily, and get ready for ${nextRoundName}.`,
    demo:
      REST_TEMPLATE.demo.type === 'card'
        ? {
            ...REST_TEMPLATE.demo,
            title: `Next: ${nextRoundName}`,
          }
        : REST_TEMPLATE.demo,
  };
}

function buildCoachClipRound(
  id: string,
  roundNumber: number,
  drill: ProgramDrillInfo,
): WorkoutSegment {
  const clip = getCoachMoveClip(drill.moveId);
  if (!clip) {
    throw new Error(`Missing Limitless Boxing coach clip: ${drill.moveId}`);
  }
  const supportsCamera = drill.moveId === JAB_CROSS_MOVE_ID;
  const name = `Round ${roundNumber}: ${drill.label}`;

  return {
    id,
    kind: 'round',
    name,
    durationSec: 120,
    instructions: clip.coachCue,
    coachNote: supportsCamera
      ? `Optional live camera score is available for straight jab-cross mechanics. Avoid: ${clip.commonMistake}`
      : `Practice round: follow the coach clip. Avoid: ${clip.commonMistake}`,
    supportsCamera,
    demo: {
      type: 'coach_clip',
      moveId: clip.id,
    },
    voiceStart: {
      audio: 'round-1.wav',
      text: `${name}, 2 minutes. ${clip.coachCue}`,
    },
  };
}

function buildSessionWorkout(
  programId: string,
  programName: string,
  sessionNumber: number,
  week: 1 | 2,
  roundDrills: readonly ProgramDrillInfo[],
): WorkoutPlan {
  const segments: WorkoutSegment[] = [WARMUP_SEGMENT];

  roundDrills.forEach((drill, idx) => {
    const roundNumber = idx + 1;
    segments.push(
      buildCoachClipRound(`${programId}-s${sessionNumber}-round-${roundNumber}`, roundNumber, drill),
    );
    if (idx < roundDrills.length - 1) {
      const nextRoundName = `Round ${roundNumber + 1}: ${roundDrills[idx + 1].label}`;
      segments.push(buildRestSegment(roundNumber, nextRoundName));
    }
  });

  segments.push(COOLDOWN_SEGMENT);

  const totalMin = Math.round(segments.reduce((acc, s) => acc + s.durationSec, 0) / 60);
  return {
    id: `${programId}-s${sessionNumber}`,
    title: `${programName} · Session ${sessionNumber}`,
    subtitle: `Week ${week} · ${roundDrills.length} rounds (${totalMin} min total) with warm-up and cool-down.`,
    segments,
  };
}

function buildProgramSessions(
  programId: string,
  programName: string,
  drills: readonly [ProgramDrillInfo, ProgramDrillInfo, ProgramDrillInfo],
  options?: { session1Workout?: WorkoutPlan },
): ProgramSession[] {
  const sessions: ProgramSession[] = [];
  for (let sessionNumber = 1; sessionNumber <= 6; sessionNumber++) {
    const week: 1 | 2 = sessionNumber <= 3 ? 1 : 2;
    const roundDrills =
      week === 1
        ? [drills[0], drills[1], drills[2]]
        : [drills[0], drills[1], drills[2], drills[(sessionNumber - 1) % 3]];

    const workout =
      sessionNumber === 1 && options?.session1Workout
        ? options.session1Workout
        : buildSessionWorkout(programId, programName, sessionNumber, week, roundDrills);

    const roundCount = workout.segments.filter((s) => s.kind === 'round').length;
    sessions.push({
      sessionNumber,
      week,
      title: sessionNumber === 1 && options?.session1Workout ? DAY_1_WORKOUT.title : `Session ${sessionNumber}: Week ${week} (${roundCount} rounds)`,
      roundCount,
      workout,
    });
  }
  return sessions;
}

const FOUNDATIONS_DRILLS: readonly [ProgramDrillInfo, ProgramDrillInfo, ProgramDrillInfo] = [
  {
    moveId: 'lb-move-1-stance',
    label: 'Stance',
    oneLiner: 'Balanced orthodox stance, chin tucked, and tight high guard.',
    supportsCamera: false,
  },
  {
    moveId: 'lb-move-2-footwork',
    label: 'Footwork',
    oneLiner: 'Light double-leg step-and-slide without crossing your feet.',
    supportsCamera: false,
  },
  {
    moveId: 'lb-move-3-jab-cross',
    label: 'Jab-Cross',
    oneLiner: 'Crisp straight 1-2 punches with hip rotation and fast guard return.',
    supportsCamera: true,
  },
];

const HOOKS_PIVOTS_DRILLS: readonly [ProgramDrillInfo, ProgramDrillInfo, ProgramDrillInfo] = [
  {
    moveId: 'lb-move-4-lead-hook',
    label: 'Lead Hook Pivot',
    oneLiner: '90-degree lead hook driven by hip and lead-foot rotation.',
    supportsCamera: false,
  },
  {
    moveId: 'lb-move-5-weight-shift',
    label: 'Weight Shift Counter',
    oneLiner: 'Load into your legs off-line and uncoil into a sharp counter.',
    supportsCamera: false,
  },
  {
    moveId: 'lb-move-2-footwork',
    label: 'Footwork',
    oneLiner: 'Stay balanced on the balls of your feet between angles.',
    supportsCamera: false,
  },
];

const DEFENCE_COUNTER_DRILLS: readonly [ProgramDrillInfo, ProgramDrillInfo, ProgramDrillInfo] = [
  {
    moveId: 'lb-move-6-sidestep',
    label: 'Side-step Counter',
    oneLiner: 'Explode off the centerline laterally and return an angled hook.',
    supportsCamera: false,
  },
  {
    moveId: 'lb-move-5-weight-shift',
    label: 'Weight Shift Counter',
    oneLiner: 'Slip pressure cleanly into your hips before countering.',
    supportsCamera: false,
  },
  {
    moveId: 'lb-move-3-jab-cross',
    label: 'Jab-Cross',
    oneLiner: 'Fire straight 1-2 combinations cleanly off your defensive reset.',
    supportsCamera: true,
  },
];

export const TRAINING_PROGRAMS: readonly TrainingProgram[] = [
  {
    id: BOXING_FOUNDATIONS_PROGRAM_ID,
    name: 'Boxing Foundations',
    level: 'Beginner',
    summary: 'Build a tight high guard, light footwork, and crisp 1-2 straight punches.',
    weeks: 2,
    sessionsPerWeek: 3,
    drills: FOUNDATIONS_DRILLS,
    sessions: buildProgramSessions(
      BOXING_FOUNDATIONS_PROGRAM_ID,
      'Boxing Foundations',
      FOUNDATIONS_DRILLS,
      { session1Workout: DAY_1_WORKOUT },
    ),
  },
  {
    id: 'hooks-and-pivots',
    name: 'Hooks & Pivots',
    level: 'Beginner+',
    summary: 'Learn tight lead hooks, pivot angles, and smooth weight-shift counters.',
    weeks: 2,
    sessionsPerWeek: 3,
    drills: HOOKS_PIVOTS_DRILLS,
    sessions: buildProgramSessions('hooks-and-pivots', 'Hooks & Pivots', HOOKS_PIVOTS_DRILLS),
  },
  {
    id: 'defence-and-counter',
    name: 'Defence & Counter',
    level: 'Intermediate',
    summary: 'Evade off the centerline with side-steps, weight shifts, and sharp 1-2s.',
    weeks: 2,
    sessionsPerWeek: 3,
    drills: DEFENCE_COUNTER_DRILLS,
    sessions: buildProgramSessions(
      'defence-and-counter',
      'Defence & Counter',
      DEFENCE_COUNTER_DRILLS,
    ),
  },
];

export function getProgramById(programId: string | null | undefined): TrainingProgram | undefined {
  if (!programId) return undefined;
  return TRAINING_PROGRAMS.find((p) => p.id === programId);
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
