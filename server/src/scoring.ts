export type MistakeType = 
  | 'guard_drop'
  | 'elbow_flare'
  | 'stance_width'
  | 'no_hip_turn'
  | 'chin_up';

export interface ScoreParts {
  guard: number;
  stance: number;
  technique: number;
  footwork: number;
  work_rate: number;
}

export type BoxerLevel = 'Beginner' | 'Developing' | 'Intermediate' | 'Sparring-ready';

export interface RawEvent {
  type: MistakeType;
  ts: number;
  severity: 'low' | 'medium' | 'high';
}

// Compute Boxing Score deterministically in code (Guardrail rule: Gemini NEVER invents numbers)
export function computeScore(durationSec: number, punchCount: number, events: RawEvent[]): {
  parts: ScoreParts;
  total_score: number;
  level: BoxerLevel;
} {
  let guard = 20;
  let stance = 20;
  let technique = 20;
  let footwork = 18;
  let workRate = 15;

  for (const ev of events) {
    const penalty = ev.severity === 'high' ? 3 : (ev.severity === 'medium' ? 2 : 1);
    if (ev.type === 'guard_drop') {
      guard = Math.max(4, guard - penalty);
    } else if (ev.type === 'stance_width') {
      stance = Math.max(4, stance - penalty);
      footwork = Math.max(5, footwork - (penalty * 0.5));
    } else if (ev.type === 'elbow_flare') {
      technique = Math.max(4, technique - penalty);
    } else if (ev.type === 'no_hip_turn') {
      technique = Math.max(4, technique - penalty);
    } else if (ev.type === 'chin_up') {
      guard = Math.max(4, guard - (penalty * 0.8));
    }
  }

  // Work rate evaluation based on punch output in 60s
  const punchRate = durationSec > 0 ? (punchCount / durationSec) * 60 : 0;
  if (punchRate >= 60) {
    workRate = 20;
  } else if (punchRate >= 45) {
    workRate = 18;
  } else if (punchRate >= 30) {
    workRate = 15;
  } else {
    workRate = 12;
  }

  guard = Math.round(guard);
  stance = Math.round(stance);
  technique = Math.round(technique);
  footwork = Math.round(footwork);
  workRate = Math.round(workRate);

  const total_score = Math.min(100, Math.max(20, guard + stance + technique + footwork + workRate));

  let level: BoxerLevel = 'Beginner';
  if (total_score >= 88) {
    level = 'Sparring-ready';
  } else if (total_score >= 75) {
    level = 'Intermediate';
  } else if (total_score >= 62) {
    level = 'Developing';
  } else {
    level = 'Beginner';
  }

  return {
    parts: { guard, stance, technique, footwork, work_rate: workRate },
    total_score,
    level,
  };
}
