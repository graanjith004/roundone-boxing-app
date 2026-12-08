import type { StorageLike } from '../lib/activity';
import type { CameraAngle, TechniqueId } from './referenceLibrary';
import type { Stance } from './reference';

/**
 * Phase 14 — Real Technique Attempt Score History & Improvement Tracking.
 *
 * Stores ONLY real evaluated attempts (never manipulates or inflates scores to
 * encourage retries). Computes previous attempt, personal best, and actual
 * improvement delta strictly from recorded history.
 */

export interface TechniqueAttemptRecord {
  id: string;
  attemptNumber: number;
  techniqueId: TechniqueId;
  stance: Stance;
  cameraAngle: CameraAngle;
  score: number;
  confidenceLevel: 'High' | 'Medium' | 'Low';
  confidenceScore: number;
  timestamp: string;
  topGood: string | null;
  topImprovement: string | null;
}

export interface AttemptProgressSummary {
  techniqueId: TechniqueId;
  totalAttempts: number;
  attempts: TechniqueAttemptRecord[];
  latest: TechniqueAttemptRecord | null;
  previous: TechniqueAttemptRecord | null;
  personalBest: TechniqueAttemptRecord | null;
  /** Score delta vs immediately preceding attempt (e.g. +9 or -4). */
  improvementFromPrevious: number | null;
  /** Score delta from Attempt 1 to latest attempt (e.g. +18). */
  improvementFromFirst: number | null;
  averageScore: number | null;
}

export const ATTEMPT_HISTORY_STORAGE_KEY = 'roundone_technique_attempts_v1';
const MAX_STORED_ATTEMPTS = 100;

const fallbackMemory = new Map<string, string>();

function readRaw(storage?: StorageLike): string | null {
  if (storage) {
    try {
      return storage.getItem(ATTEMPT_HISTORY_STORAGE_KEY);
    } catch {
      return fallbackMemory.get(ATTEMPT_HISTORY_STORAGE_KEY) ?? null;
    }
  }
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(ATTEMPT_HISTORY_STORAGE_KEY);
    }
  } catch {
    // fallback
  }
  return fallbackMemory.get(ATTEMPT_HISTORY_STORAGE_KEY) ?? null;
}

function writeRaw(value: string, storage?: StorageLike): void {
  if (storage) {
    try {
      storage.setItem(ATTEMPT_HISTORY_STORAGE_KEY, value);
      return;
    } catch {
      fallbackMemory.set(ATTEMPT_HISTORY_STORAGE_KEY, value);
      return;
    }
  }
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(ATTEMPT_HISTORY_STORAGE_KEY, value);
      return;
    }
  } catch {
    // fallback
  }
  fallbackMemory.set(ATTEMPT_HISTORY_STORAGE_KEY, value);
}

export function clearAttemptHistoryFallback(): void {
  fallbackMemory.clear();
}

export function loadTechniqueAttempts(
  techniqueId?: TechniqueId,
  storage?: StorageLike,
): TechniqueAttemptRecord[] {
  const raw = readRaw(storage);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const clean = parsed.filter(
      (x): x is TechniqueAttemptRecord =>
        !!x &&
        typeof x === 'object' &&
        typeof (x as TechniqueAttemptRecord).id === 'string' &&
        typeof (x as TechniqueAttemptRecord).score === 'number' &&
        Number.isFinite((x as TechniqueAttemptRecord).score),
    );
    return techniqueId ? clean.filter((a) => a.techniqueId === techniqueId) : clean;
  } catch {
    return [];
  }
}

export function recordTechniqueAttempt(
  input: Omit<TechniqueAttemptRecord, 'id' | 'attemptNumber' | 'timestamp'> & { timestamp?: string },
  storage?: StorageLike,
): TechniqueAttemptRecord {
  const all = loadTechniqueAttempts(undefined, storage);
  const forTechnique = all.filter((a) => a.techniqueId === input.techniqueId);
  const nextNumber = forTechnique.length + 1;
  const nowIso = input.timestamp ?? new Date().toISOString();

  const record: TechniqueAttemptRecord = {
    id: `att-${input.techniqueId}-${Date.now()}-${nextNumber}`,
    attemptNumber: nextNumber,
    techniqueId: input.techniqueId,
    stance: input.stance,
    cameraAngle: input.cameraAngle,
    score: Math.max(0, Math.min(100, Math.round(input.score))),
    confidenceLevel: input.confidenceLevel,
    confidenceScore: Math.max(0, Math.min(100, Math.round(input.confidenceScore))),
    timestamp: nowIso,
    topGood: input.topGood,
    topImprovement: input.topImprovement,
  };

  const next = [...all, record].slice(-MAX_STORED_ATTEMPTS);
  writeRaw(JSON.stringify(next), storage);
  return record;
}

export function getAttemptProgressSummary(
  techniqueId: TechniqueId,
  storage?: StorageLike,
): AttemptProgressSummary {
  const attempts = loadTechniqueAttempts(techniqueId, storage);
  if (attempts.length === 0) {
    return {
      techniqueId,
      totalAttempts: 0,
      attempts: [],
      latest: null,
      previous: null,
      personalBest: null,
      improvementFromPrevious: null,
      improvementFromFirst: null,
      averageScore: null,
    };
  }

  const latest = attempts[attempts.length - 1];
  const previous = attempts.length >= 2 ? attempts[attempts.length - 2] : null;
  const first = attempts[0];
  let personalBest = attempts[0];
  let sum = 0;
  for (const a of attempts) {
    sum += a.score;
    if (a.score >= personalBest.score) {
      personalBest = a;
    }
  }

  return {
    techniqueId,
    totalAttempts: attempts.length,
    attempts,
    latest,
    previous,
    personalBest,
    improvementFromPrevious: previous ? latest.score - previous.score : null,
    improvementFromFirst: attempts.length >= 2 ? latest.score - first.score : null,
    averageScore: Math.round(sum / attempts.length),
  };
}
