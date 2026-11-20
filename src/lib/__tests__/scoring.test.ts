import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { computeScore as clientScore } from '../scoring';
import { computeScore as serverScore } from '../../../server/src/scoring.js';
import { getDeterministicFallback } from '../../../server/src/services/gemini.js';
import { buildBrowserReview, matchCanned, staticAsk, dataService } from '../../data';
import { detectMode, resetModeCache, ASK_STATIC_NOTICE } from '../../data/mode';
import type { RawEvent } from '../scoring';

const ev = (type: RawEvent['type'], severity: RawEvent['severity'], ts = 1): RawEvent => ({ type, severity, ts });

describe('browser scoring matches the server scoring', () => {
  const cases: [number, number, RawEvent[]][] = [
    [60, 0, []],
    [60, 52, []],
    [60, 70, [ev('guard_drop', 'high'), ev('elbow_flare', 'medium')]],
    [60, 35, [ev('stance_width', 'low'), ev('no_hip_turn', 'medium'), ev('chin_up', 'high')]],
    [30, 20, Array.from({ length: 12 }, (_, i) => ev('guard_drop', 'high', i))],
    [0, 0, [ev('chin_up', 'low')]],
  ];
  it.each(cases)('duration %i, punches %i, %i events', (d, p, events) => {
    expect(clientScore(d, p, events)).toEqual(serverScore(d, p, events));
  });
});

describe('browser review matches the server fallback review', () => {
  it('uses the same top fixes and drills', () => {
    const events = [ev('guard_drop', 'high'), ev('guard_drop', 'medium'), ev('chin_up', 'low'), ev('no_hip_turn', 'medium')];
    const browser = buildBrowserReview({ durationSec: 60, punchCount: 50, events });
    const server = getDeterministicFallback(events);
    expect(browser.top_fixes).toEqual(server.top_fixes);
    expect(browser.encouragement).toBe(server.encouragement);
    expect(browser.source).toBe('browser');
  });
  it('still returns three fixes for a clean round', () => {
    expect(buildBrowserReview({ durationSec: 60, punchCount: 50, events: [] }).top_fixes).toHaveLength(3);
  });
});

describe('Ask Your Data without a server', () => {
  it('answers the saved demo questions', () => {
    const r = matchCanned('average score by level')!;
    expect(r.answer).toContain('Sparring-ready');
    expect(r.rows.length).toBeGreaterThan(0);
  });
  it('shows a clear Gemini message for a custom question', () => {
    const r = staticAsk('how many left-handed boxers joined in October?');
    expect(r.answer).toBe(ASK_STATIC_NOTICE);
    expect(r.rows).toEqual([]);
  });
});

describe('static mode detection and data service', () => {
  beforeEach(() => resetModeCache());
  afterEach(() => vi.unstubAllGlobals());

  it('is static when /api/health is unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    expect(await detectMode()).toBe('static');
  });
  it('is static when a static host answers /api/health with index.html', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html></html>', { headers: { 'content-type': 'text/html' } })));
    expect(await detectMode()).toBe('static');
  });
  it('is local when the server says so', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ mode: 'local' })));
    expect(await detectMode()).toBe('local');
  });
  it('scores a round in the browser and loads 40 boxers with no server', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error('offline'));
    vi.stubGlobal('fetch', fetchMock);
    const review = await dataService.submitRoundReview({ durationSec: 60, punchCount: 40, events: [ev('guard_drop', 'high')] });
    expect(review.source).toBe('browser');
    expect(review.total_score).toBeGreaterThan(0);
    const boxers = await dataService.getBoxers();
    expect(boxers).toHaveLength(40);
    expect(boxers[0].gym_name).toBeTruthy();
  });
});
