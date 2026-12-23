import { Boxer, Fix, MistakeType, RoundReview, WeeklyTrend } from '../types';
import bundle from './static-bundle.json';
import { ASK_STATIC_NOTICE, detectMode } from './mode';
import { computeScore, RawEvent } from '../lib/scoring';
import { getFirebaseAuth } from '../lib/firebase';

export type AskResult = { answer: string; sql: string; rows: Record<string, unknown>[]; notice?: string };

const DRILLS = bundle.drills as unknown as Record<MistakeType, Omit<Fix, 'mistake_type'>>;

/** Same fallback review the server uses when Gemini is unavailable (top 3 faults by weighted count). */
export function buildBrowserReview(payload: { durationSec: number; punchCount: number; events: unknown[] }): RoundReview {
  const events = (Array.isArray(payload.events) ? payload.events : []) as RawEvent[];
  const score = computeScore(payload.durationSec, payload.punchCount, events);

  const counts: Record<string, number> = {};
  for (const ev of events) counts[ev.type] = (counts[ev.type] || 0) + (ev.severity === 'high' ? 2 : 1);
  const sorted = (Object.keys(counts) as MistakeType[]).sort((a, b) => counts[b] - counts[a]);
  const top: MistakeType[] = sorted.length > 0 ? sorted.slice(0, 3) : ['guard_drop', 'elbow_flare', 'chin_up'];

  return {
    total_score: score.total_score,
    level: score.level,
    parts: score.parts,
    punch_count: payload.punchCount,
    duration_sec: payload.durationSec,
    top_fixes: top.map((t) => ({ mistake_type: t, ...DRILLS[t] })),
    encouragement: 'High effort round with good stamina! Focus on the top fix during shadowboxing.',
    source: 'browser',
  };
}

export function staticAsk(_question: string): AskResult {
  return { answer: ASK_STATIC_NOTICE, sql: '', rows: [], notice: ASK_STATIC_NOTICE };
}

const isJson = (res: Response) => (res.headers.get('content-type') ?? '').includes('json');

/** Sends the sign-in token so the server can check age and caps. Signed out: no header, built-in review. */
async function authHeaders(): Promise<Record<string, string>> {
  try {
    const token = await getFirebaseAuth()?.currentUser?.getIdToken();
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}

export const dataService = {
  async getLastRound(): Promise<RoundReview | null> {
    return null;
  },

  async getBoxers(): Promise<Boxer[]> {
    if ((await detectMode()) !== 'static') {
      try {
        const res = await fetch('/api/boxers');
        if (res.ok && isJson(res)) {
          const json = await res.json();
          if (Array.isArray(json)) return json;
        }
      } catch {
        // fall through to empty state
      }
    }
    return [];
  },

  async getWeeklyTrends(): Promise<WeeklyTrend[]> {
    return [];
  },

  async submitRoundReview(payload: {
    durationSec: number;
    punchCount: number;
    events: unknown[];
    language?: string;
    /** Same id for the same round, so a repeat request reuses the saved review. */
    roundId?: string;
  }): Promise<RoundReview> {
    if ((await detectMode()) !== 'static') {
      try {
        const res = await fetch('/api/review', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
          body: JSON.stringify(payload),
        });
        if (res.ok && isJson(res)) return await res.json();
      } catch (e) {
        console.warn('API review failed, scoring in the browser instead', e);
      }
    }
    return buildBrowserReview(payload);
  },

  async askData(question: string): Promise<AskResult> {
    if ((await detectMode()) !== 'static') {
      try {
        const res = await fetch('/api/ask', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
          body: JSON.stringify({ question }),
        });
        if (res.ok && isJson(res)) return await res.json();
      } catch (e) {
        console.warn('Ask data API error', e);
      }
    }
    return staticAsk(question);
  },
};
