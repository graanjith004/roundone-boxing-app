export interface PunchTypeSummary {
  count: number;
  avgScore: number | null;
}

export interface ScorePoint {
  date: string;
  score: number;
}

export interface StudentSkipSummary {
  segmentId: string;
  reason: string;
  day?: number;
}

/**
 * One small summary document per student and club (`clubs/{clubId}/studentSummaries/{studentUid}`).
 * Updated once per finished round — numbers only, never camera video.
 */
export interface StudentProgressSummary {
  uid: string;
  clubId: string;
  name: string;
  lastTrainedDate: string | null;
  daysDone: number;
  latestScore: number | null;
  scoreHistory: ScorePoint[];
  punches: {
    jab: PunchTypeSummary;
    cross: PunchTypeSummary;
    hook: PunchTypeSummary;
    uppercut: PunchTypeSummary;
  };
  weakestPoint: string | null;
  daysPassed: number[];
  daysRetried: number[];
  skipReasons: StudentSkipSummary[];
  totalMinutes: number;
  sessionsCompleted: number;
  updatedAtIso: string;
}

export interface StudentMonitorFlags {
  needsHelp: boolean;
  inactive7Days: boolean;
}

export type MonitorSortKey = 'last_trained' | 'score_low' | 'days_done' | 'name';

const MS_PER_DAY = 86_400_000;

export function deriveStudentFlags(
  summary: Pick<StudentProgressSummary, 'lastTrainedDate' | 'latestScore' | 'daysRetried' | 'skipReasons'>,
  nowDate: Date = new Date(),
): StudentMonitorFlags {
  const hasPain = summary.skipReasons.some((s) => s.reason === 'pain_or_discomfort');
  const needsHelp =
    hasPain ||
    (typeof summary.latestScore === 'number' && summary.latestScore < 60) ||
    summary.daysRetried.length >= 2;

  let inactive7Days = false;
  if (!summary.lastTrainedDate) {
    inactive7Days = true;
  } else {
    const lastMs = Date.parse(`${summary.lastTrainedDate}T00:00:00Z`);
    if (Number.isFinite(lastMs)) {
      const diffDays = Math.floor((nowDate.getTime() - lastMs) / MS_PER_DAY);
      inactive7Days = diffDays >= 7;
    }
  }

  return { needsHelp, inactive7Days };
}

export interface RoundSummaryUpdateInput {
  uid: string;
  clubId: string;
  name: string;
  date: string;
  minutes: number;
  score: number | null;
  dayNumber?: number;
  passed?: boolean;
  jabs?: number;
  jabAvg?: number | null;
  crosses?: number;
  crossAvg?: number | null;
  hooks?: number;
  uppercuts?: number;
  weakestPoint?: string | null;
  skipReasons?: StudentSkipSummary[];
  nowIso?: string;
}

function mergeAvg(
  prevCount: number,
  prevAvg: number | null,
  addCount: number,
  addAvg: number | null,
): PunchTypeSummary {
  const count = prevCount + addCount;
  if (count === 0) return { count: 0, avgScore: null };
  if (addAvg === null && prevAvg === null) return { count, avgScore: null };
  if (addAvg === null) return { count, avgScore: prevAvg };
  if (prevAvg === null || prevCount === 0) return { count, avgScore: Math.round(addAvg) };
  return { count, avgScore: Math.round((prevAvg * prevCount + addAvg * addCount) / count) };
}

/** Pure reducer that updates a student's club summary doc once per finished round. */
export function buildUpdatedStudentSummary(
  prev: StudentProgressSummary | null,
  input: RoundSummaryUpdateInput,
): StudentProgressSummary {
  const base: StudentProgressSummary = prev ?? {
    uid: input.uid,
    clubId: input.clubId,
    name: input.name,
    lastTrainedDate: null,
    daysDone: 0,
    latestScore: null,
    scoreHistory: [],
    punches: {
      jab: { count: 0, avgScore: null },
      cross: { count: 0, avgScore: null },
      hook: { count: 0, avgScore: null },
      uppercut: { count: 0, avgScore: null },
    },
    weakestPoint: null,
    daysPassed: [],
    daysRetried: [],
    skipReasons: [],
    totalMinutes: 0,
    sessionsCompleted: 0,
    updatedAtIso: input.nowIso ?? new Date().toISOString(),
  };

  const daysPassed = new Set(base.daysPassed);
  const daysRetried = new Set(base.daysRetried);
  if (typeof input.dayNumber === 'number' && input.dayNumber >= 1 && input.dayNumber <= 30) {
    if (input.passed) {
      daysPassed.add(input.dayNumber);
      daysRetried.delete(input.dayNumber);
    } else if (input.passed === false) {
      daysRetried.add(input.dayNumber);
    }
  }

  const scoreHistory = [...base.scoreHistory];
  if (typeof input.score === 'number') {
    scoreHistory.push({ date: input.date, score: Math.round(input.score) });
  }
  const trimmedHistory = scoreHistory.slice(-12);

  return {
    uid: input.uid,
    clubId: input.clubId,
    name: input.name || base.name,
    lastTrainedDate: input.date,
    daysDone: Math.min(30, daysPassed.size),
    latestScore: typeof input.score === 'number' ? Math.round(input.score) : base.latestScore,
    scoreHistory: trimmedHistory,
    punches: {
      jab: mergeAvg(base.punches.jab.count, base.punches.jab.avgScore, input.jabs ?? 0, input.jabAvg ?? null),
      cross: mergeAvg(base.punches.cross.count, base.punches.cross.avgScore, input.crosses ?? 0, input.crossAvg ?? null),
      hook: { count: base.punches.hook.count + (input.hooks ?? 0), avgScore: base.punches.hook.avgScore },
      uppercut: { count: base.punches.uppercut.count + (input.uppercuts ?? 0), avgScore: base.punches.uppercut.avgScore },
    },
    weakestPoint: input.weakestPoint ?? base.weakestPoint,
    daysPassed: Array.from(daysPassed).sort((a, b) => a - b),
    daysRetried: Array.from(daysRetried).sort((a, b) => a - b),
    skipReasons: input.skipReasons && input.skipReasons.length > 0 ? input.skipReasons.slice(0, 10) : base.skipReasons,
    totalMinutes: Math.round((base.totalMinutes + Math.max(0, input.minutes)) * 10) / 10,
    sessionsCompleted: base.sessionsCompleted + 1,
    updatedAtIso: input.nowIso ?? new Date().toISOString(),
  };
}

export function filterAndSortStudentSummaries<T extends { name: string; lastTrainedDate?: string | null; latestScore?: number | null; daysDone?: number }>(
  rows: readonly T[],
  search: string,
  sortBy: MonitorSortKey,
): T[] {
  const q = search.trim().toLowerCase();
  const filtered = q ? rows.filter((r) => r.name.toLowerCase().includes(q)) : [...rows];
  return filtered.sort((a, b) => {
    if (sortBy === 'name') return a.name.localeCompare(b.name);
    if (sortBy === 'days_done') return (b.daysDone ?? 0) - (a.daysDone ?? 0);
    if (sortBy === 'score_low') {
      const sa = typeof a.latestScore === 'number' ? a.latestScore : 999;
      const sb = typeof b.latestScore === 'number' ? b.latestScore : 999;
      return sa - sb;
    }
    // default: last_trained descending
    return (b.lastTrainedDate ?? '').localeCompare(a.lastTrainedDate ?? '');
  });
}
