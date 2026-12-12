import { describe, expect, it } from 'vitest';
import { LIMITLESS_BOXING_MOVESET } from '../clubs';
import { DAY_1_WORKOUT } from '../workouts';
import {
  BOXING_FOUNDATIONS_PROGRAM_ID,
  JAB_CROSS_MOVE_ID,
  TRAINING_PROGRAMS,
  getProgramById,
  groupWorkoutSections,
} from '../programs';

const VALID_CLIP_IDS = new Set(LIMITLESS_BOXING_MOVESET.moves.map((m) => m.id));

describe('TRAINING_PROGRAMS structure and rules', () => {
  it('defines 3 programs with 6 sessions each (2 weeks × 3 sessions/week)', () => {
    expect(TRAINING_PROGRAMS).toHaveLength(3);
    expect(TRAINING_PROGRAMS.map((p) => p.name)).toEqual([
      'Boxing Foundations',
      'Hooks & Pivots',
      'Defence & Counter',
    ]);
    expect(TRAINING_PROGRAMS.map((p) => p.level)).toEqual([
      'Beginner',
      'Beginner+',
      'Intermediate',
    ]);

    for (const program of TRAINING_PROGRAMS) {
      expect(program.weeks).toBe(2);
      expect(program.sessionsPerWeek).toBe(3);
      expect(program.drills).toHaveLength(3);
      expect(program.sessions).toHaveLength(6);
      expect(program.sessions.map((s) => s.sessionNumber)).toEqual([1, 2, 3, 4, 5, 6]);
    }
  });

  it('every drill and coach_clip round points to an existing Limitless Boxing coach clip ID', () => {
    for (const program of TRAINING_PROGRAMS) {
      for (const drill of program.drills) {
        expect(VALID_CLIP_IDS.has(drill.moveId), `Invalid moveId: ${drill.moveId}`).toBe(true);
      }

      for (const session of program.sessions) {
        for (const seg of session.workout.segments) {
          if (seg.demo.type === 'coach_clip') {
            expect(VALID_CLIP_IDS.has(seg.demo.moveId), `Invalid round clip: ${seg.demo.moveId}`).toBe(
              true,
            );
          }
        }
      }
    }
  });

  it('Boxing Foundations session 1 IS the existing DAY_1_WORKOUT', () => {
    const foundations = getProgramById(BOXING_FOUNDATIONS_PROGRAM_ID)!;
    expect(foundations).toBeDefined();
    expect(foundations.sessions[0].workout).toBe(DAY_1_WORKOUT);
  });

  it('Week 1 has 3 rounds of 2:00 with 30s rest and Week 2 has 4 rounds of 2:00 with 30s rest', () => {
    for (const program of TRAINING_PROGRAMS) {
      for (const session of program.sessions) {
        const grouped = groupWorkoutSections(session.workout);
        expect(grouped.warmup).toHaveLength(1);
        expect(grouped.warmup[0].durationSec).toBe(180);
        expect(grouped.cooldown).toHaveLength(1);
        expect(grouped.cooldown[0].durationSec).toBe(180);

        const rounds = session.workout.segments.filter((s) => s.kind === 'round');
        const rests = session.workout.segments.filter((s) => s.kind === 'rest');
        const expectedRounds = session.week === 1 ? 3 : 4;

        expect(rounds).toHaveLength(expectedRounds);
        expect(rests).toHaveLength(expectedRounds - 1);
        expect(session.roundCount).toBe(expectedRounds);

        for (const r of rounds) {
          expect(r.durationSec).toBe(120);
        }
        for (const rest of rests) {
          expect(rest.durationSec).toBe(30);
        }
      }
    }
  });

  it('enables camera scoring ONLY on Jab-Cross rounds (and Day 1 jab/cross rounds)', () => {
    for (const program of TRAINING_PROGRAMS) {
      for (const session of program.sessions) {
        const rounds = session.workout.segments.filter((s) => s.kind === 'round');
        for (const round of rounds) {
          if (session.workout === DAY_1_WORKOUT) {
            expect(round.supportsCamera).toBe(true);
            continue;
          }
          expect(round.demo.type).toBe('coach_clip');
          if (round.demo.type === 'coach_clip') {
            const shouldSupportCamera = round.demo.moveId === JAB_CROSS_MOVE_ID;
            expect(round.supportsCamera).toBe(shouldSupportCamera);
          }
        }
      }
    }
  });
});
