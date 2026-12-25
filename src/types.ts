import type { CameraStats } from './live/formScore';
import type { RoundPassEvaluation } from './live/passCriteria';
export type { CameraStats, RoundPassEvaluation };

export type MistakeType = 
  | 'guard_drop'
  | 'elbow_flare'
  | 'stance_width'
  | 'no_hip_turn'
  | 'chin_up';

export type Severity = 'low' | 'medium' | 'high';

export interface RoundEvent {
  type: MistakeType;
  ts: number;
  severity: Severity;
}

export interface ScoreParts {
  guard: number;       // /20
  stance: number;      // /20
  technique: number;   // /20
  footwork: number;    // /20
  work_rate: number;   // /20
}

export type BoxerLevel = 'Beginner' | 'Developing' | 'Intermediate' | 'Sparring-ready';

export interface Drill {
  name: string;
  reps: string;
  rest_sec: number;
  description: string;
}

export interface Fix {
  mistake_type: MistakeType;
  title: string;
  why: string;
  fix: string;
  drill: Drill;
}

export interface RoundReview {
  total_score: number;
  level: BoxerLevel;
  parts: ScoreParts;
  punch_count: number;
  duration_sec: number;
  top_fixes: Fix[];
  encouragement: string;
  /** Live-form results from a real camera round (training estimate). */
  camera?: CameraStats;
  /** Pass / watch-again evaluation from d20 Part 4. */
  passEvaluation?: RoundPassEvaluation;
  /** 'browser' when scored without the API server (static mode). */
  source?: 'api' | 'browser';
}

export interface Boxer {
  id: string;
  gym_id: string;
  gym_name?: string;
  gym_area?: string;
  name: string;
  level: BoxerLevel;
  joined_date: string;
  latest_score?: number;
  last_active?: string;
}

export interface WeeklyTrend {
  week: string;
  avg_score: number;
  guard_avg: number;
  stance_avg: number;
  rounds_count: number;
}
