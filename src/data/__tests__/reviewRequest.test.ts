import { afterEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({ current: null as { currentUser: { getIdToken: () => Promise<string> } } | null }));
vi.mock('../../lib/firebase', () => ({ getFirebaseAuth: () => auth.current }));

import { dataService } from '..';
import { resetModeCache } from '../mode';

const json = (body: unknown) =>
  new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });

function stubServer() {
  const fetchMock = vi.fn(async (url: string, _init?: RequestInit) =>
    url === '/api/health' ? json({ mode: 'local' }) : json({ total_score: 80 }),
  );
  vi.stubGlobal('fetch', fetchMock);
  return () => fetchMock.mock.calls.find(([url]) => url === '/api/review')![1]!;
}

const ROUND = { durationSec: 60, punchCount: 40, events: [], roundId: 'round-1766484000000' };

afterEach(() => {
  auth.current = null;
  resetModeCache();
  vi.unstubAllGlobals();
});

describe('review request', () => {
  it('sends the sign-in token and the round id', async () => {
    auth.current = { currentUser: { getIdToken: async () => 'tok' } };
    const request = stubServer();
    await dataService.submitRoundReview(ROUND);
    expect(request().headers).toMatchObject({ Authorization: 'Bearer tok' });
    expect(JSON.parse(String(request().body)).roundId).toBe(ROUND.roundId);
  });

  it('still gets a review when signed out or the token fails', async () => {
    const request = stubServer();
    expect((await dataService.submitRoundReview(ROUND)).total_score).toBe(80);
    expect(request().headers).not.toHaveProperty('Authorization');

    auth.current = { currentUser: { getIdToken: async () => Promise.reject(new Error('offline')) } };
    expect((await dataService.submitRoundReview(ROUND)).total_score).toBe(80);
  });
});
