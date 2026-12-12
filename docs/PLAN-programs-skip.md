# Plan: Programs Page & Skip Reason Sheet

## 1. Overview
Replace the 14-day "Coming Soon" roadmap in the Train tab (`Guided Plan`) with 3 structured 2-week boxing programs powered by Limitless Boxing coach clips, make `WorkoutScreen` accept any `WorkoutPlan` session, and add a "Why are you skipping?" bottom sheet with local reason logging and safety flow.

## 2. Files to Add / Change

### Added
- `src/data/programs.ts` — 3 programs (`Boxing Foundations`, `Hooks & Pivots`, `Defence & Counter`), 6 sessions each (2 weeks × 3 sessions/week; Week 1 = 3 rounds × 2:00 with 30s rest, Week 2 = 4 rounds × 2:00 with 30s rest, all using existing warm-up & cool-down segments and `LIMITLESS_BOXING_MOVESET` clips). Session 1 of `Boxing Foundations` is `DAY_1_WORKOUT`. Camera scoring is enabled only for Jab-Cross rounds (`lb-move-3-jab-cross` and `DAY_1_WORKOUT`).
- `src/lib/skipReasons.ts` — Local-only `localStorage` persistence (`roundone_skip_reasons_v1`) and deterministic skip action resolver (`need_break`, `too_difficult`, `no_space_or_equipment`, `pain_or_discomfort`, `something_else`, `keep_going`).
- `src/components/SkipReasonSheet.tsx` — Bottom sheet UI for "Why are you skipping?" and the pain/discomfort safety message modal (reusing the health check guidance).
- `src/data/__tests__/programs.test.ts` — Tests for the 3 programs, 6 sessions each, valid coach clip IDs, Jab-Cross-only camera scoring, Week 2 4-round structure, and `DAY_1_WORKOUT` / `1/6` Day 1 progress mapping.
- `src/lib/__tests__/skipReasons.test.ts` — Tests for skip reason resolution (pause / skip / stop + safety message / keep going), local storage persistence, and SkipReasonSheet EN/TA rendering.

### Changed
- `src/data/workouts.ts` — Extend `SegmentDemo` union with `{ type: 'coach_clip'; moveId: string }` so drill rounds can render existing Limitless Boxing MP4 coach clips.
- `src/components/RoundIntro.tsx` — Render `CoachMovePlayer` for `coach_clip` demos and show `"Practice round: follow the coach clip"` when `supportsCamera` is `false` on a boxing round.
- `src/screens/WorkoutScreen.tsx` — Accept optional `workout?: WorkoutPlan` prop (defaulting to `DAY_1_WORKOUT`), render `CoachMovePlayer` + `"Practice round: follow the coach clip"` for non-camera rounds, remove the Day 2 "Coming Soon" preview, and wire `handleSkipCurrent` to `SkipReasonSheet` + local skip reason storage + pain safety stop flow.
- `src/lib/programProgress.ts` — Add per-program session completion tracking (`completedSessionsByProgram`, `completedSegmentsBySession`), count existing Day 1 completion as `Boxing Foundations` session 1 (`1/6`), and decouple from `src/data/program.ts`.
- `src/screens/TrainScreen.tsx` — Replace the 14-day list and "Coming Soon" Day 2 card with the 3-program cards grid and Program Detail page (drills with coach clip thumbnails, 6 sessions with done/next state, `"Start session N"` CTA), keeping `HealthDisclaimer` and `VoiceCoachSetting` intact.
- `src/lib/i18n.ts` — Add English and Tamil (`en` / `ta`) copy for program cards, program detail page, practice-round notice, and the skip sheet + safety message.
- `src/__tests__/uiSmoke.test.tsx` & `src/lib/__tests__/programProgress.test.ts` — Update tests to remove "Coming Soon" expectations and cover the new Programs UI, WorkoutScreen default Day 1 behavior, and per-program progress.

### Removed
- `src/data/program.ts` — Replaced by `src/data/programs.ts` (moved `groupWorkoutSections` to `src/data/programs.ts` / `workouts.ts`).

## 3. Data Shapes
- `TrainingProgram`: `{ id, name, level, summary, weeks: 2, sessionsPerWeek: 3, drillIds: string[], sessions: ProgramSession[] }`
- `ProgramSession`: `{ sessionNumber: number (1..6), week: 1 | 2, title: string, workout: WorkoutPlan }`
- `ProgramProgressState`: extends existing Day 1 fields with `completedSessionsByProgram: Record<string, number[]>` and `completedSegmentsBySession: Record<string, string[]>`.
- `SkipReasonEntry`: `{ reason: SkipReasonId, segmentId: string, workoutId?: string, timestamp: string }`.

## 4. Verification
- `npm test` (Vitest)
- `npm run build:static` (Vite static build)
