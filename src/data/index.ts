import { Boxer, Fix, MistakeType, RoundReview, WeeklyTrend } from '../types';
import { mockLastRound, mockBoxers, mockTrends } from './mockData';
import bundle from './static-bundle.json';
import { ASK_STATIC_NOTICE, detectMode } from './mode';
import { computeScore, RawEvent } from '../lib/scoring';

export type AskResult = { answer: string; sql: string; rows: Record<string, unknown>[]; notice?: string };

const DRILLS = bundle.drills as unknown as Record<MistakeType, Omit<Fix, 'mistake_type'>>;
const CANNED = bundle.canned as unknown as Record<string, AskResult>;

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

export function matchCanned(question: string): AskResult | null {
  const q = question.toLowerCase();
  for (const [key, result] of Object.entries(CANNED)) {
    if (q.includes(key) || key.split(' ').every((w) => q.includes(w))) return result;
  }
  return null;
}

export function staticAsk(question: string): AskResult {
  return matchCanned(question) ?? { answer: ASK_STATIC_NOTICE, sql: '', rows: [], notice: ASK_STATIC_NOTICE };
}

const isJson = (res: Response) => (res.headers.get('content-type') ?? '').includes('json');

export const dataService = {
  async getLastRound(): Promise<RoundReview> {
    return mockLastRound;
  },

  async getBoxers(): Promise<Boxer[]> {
    if ((await detectMode()) !== 'static') {
      try {
        const res = await fetch('/api/boxers');
        if (res.ok && isJson(res)) {
          const json = await res.json();
          if (Array.isArray(json) && json.length > 0) return json;
        }
      } catch {
        // fall through to bundled data
      }
    }
    const bundled = bundle.boxers as unknown as Boxer[];
    return bundled.length > 0 ? bundled : mockBoxers;
  },

  async getWeeklyTrends(): Promise<WeeklyTrend[]> {
    return mockTrends;
  },

  async submitRoundReview(payload: {
    durationSec: number;
    punchCount: number;
    events: unknown[];
    language?: string;
  }): Promise<RoundReview> {
    if ((await detectMode()) !== 'static') {
      try {
        const res = await fetch('/api/review', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (res.ok && isJson(res)) return await res.json();
      } catch (e) {
        console.warn('API review failed, scoring in the browser instead', e);
      }
    }
    // Static mode (or API down): deterministic score and drill library, all in the browser.
    return buildBrowserReview(payload);
  },

  async askData(question: string): Promise<AskResult> {
    if ((await detectMode()) !== 'static') {
      try {
        const res = await fetch('/api/ask', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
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
