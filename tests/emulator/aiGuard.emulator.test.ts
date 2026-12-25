/**
 * AI cost guard against the real Auth and Firestore emulators. Only Gemini itself is faked.
 */
import type http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { deleteDoc, doc, getDoc, setDoc } from 'firebase/firestore';

const mocks = vi.hoisted(() => {
  process.env.RUN_MODE = 'local';
  process.env.NODE_ENV = 'test';
  process.env.GEMINI_API_KEY = 'test-key';
  process.env.FIREBASE_PROJECT_ID = 'demo-roundone';
  process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080';
  process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099';
  return { generateContent: vi.fn() };
});

vi.mock('@google/genai', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@google/genai')>()),
  GoogleGenAI: class {
    models = { generateContent: mocks.generateContent };
  },
}));
// Rounds must not be written into the tracked data/local files.
vi.mock('../../server/src/data/index.js', () => ({
  RUN_MODE: 'local',
  store: { saveRound: async () => undefined },
}));

import { AI_CONFIG } from '../../server/src/config/ai';
import { getDeterministicFallback } from '../../server/src/services/gemini';
import {
  PersonaClient,
  cleanupPersonaClients,
  clearEmulatorData,
  createPersonaClient,
  writeDocAsOwner,
} from './emulatorHelpers';

const EVENTS = [{ type: 'guard_drop' as const, ts: 12, severity: 'high' as const }];
const AI_REVIEW = { ...getDeterministicFallback(EVENTS), encouragement: 'Gemini says keep going.' };

let server: http.Server;
let url: string;
let adult: PersonaClient;
let minor: PersonaClient;

async function postReview(client: PersonaClient | null, roundId: string, token?: string) {
  const bearer = token ?? (client ? await client.auth.currentUser!.getIdToken() : null);
  const res = await fetch(`${url}/api/review`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}) },
    body: JSON.stringify({ durationSec: 60, punchCount: 40, events: EVENTS, roundId }),
  });
  expect(res.status).toBe(200);
  return (await res.json()).review_source as string;
}

const today = () => new Date().toISOString().slice(0, 10);

beforeAll(async () => {
  const { app } = await import('../../server/src/index');
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

beforeEach(async () => {
  await cleanupPersonaClients();
  await clearEmulatorData();
  mocks.generateContent.mockReset().mockResolvedValue({ text: JSON.stringify(AI_REVIEW) });
  adult = await createPersonaClient('adult', 'adult@example.com', 'Adult');
  minor = await createPersonaClient('minor', 'minor@example.com', 'Minor');
  await writeDocAsOwner(`users/${adult.uid}`, { uid: adult.uid, ageGroup: 'adult' });
  await writeDocAsOwner(`users/${minor.uid}`, { uid: minor.uid, ageGroup: 'under18' });
});

afterAll(async () => {
  await cleanupPersonaClients();
  await new Promise((r) => server.close(r));
});

describe('AI cost guard on emulators', () => {
  it('checks the real token and age, then saves and reuses the review', async () => {
    expect(await postReview(null, 'round-0001')).toBe('built_in');
    expect(await postReview(null, 'round-0001', 'not-a-token')).toBe('built_in');
    expect(await postReview(minor, 'round-0001')).toBe('built_in');
    expect(mocks.generateContent).not.toHaveBeenCalled();

    expect(await postReview(adult, 'round-0001')).toBe('gemini');
    expect(await postReview(adult, 'round-0001')).toBe('saved');
    expect(mocks.generateContent).toHaveBeenCalledTimes(1);
  });

  it('treats a profile with no age as unknown', async () => {
    await writeDocAsOwner(`users/${adult.uid}`, { uid: adult.uid, ageGroup: null });
    expect(await postReview(adult, 'round-0001')).toBe('built_in');
    expect(mocks.generateContent).not.toHaveBeenCalled();
  });

  it('holds the per-user cap when requests arrive together', async () => {
    const sources = await Promise.all(
      Array.from({ length: 6 }, (_, i) => postReview(adult, `round-000${i}`)),
    );
    // A minute boundary during the test may allow a second batch, never more than the requests sent.
    const calls = mocks.generateContent.mock.calls.length;
    expect(sources.filter((s) => s === 'gemini')).toHaveLength(calls);
    expect(calls).toBeGreaterThan(0);
    expect(calls).toBeLessThanOrEqual(AI_CONFIG.perUserPerMinute * 2);
  });

  it('denies the 31st review of the month and any review over the app daily cap', async () => {
    const usage = { minute: '', minuteCount: 0, day: '', dayCount: 0, month: today().slice(0, 7) };
    await writeDocAsOwner(`aiUsage/${adult.uid}`, { ...usage, monthCount: 30 });
    expect(await postReview(adult, 'round-0001')).toBe('built_in');

    await writeDocAsOwner(`aiUsage/${adult.uid}`, { ...usage, monthCount: 29 });
    await writeDocAsOwner(`aiUsageDaily/${today()}`, { count: AI_CONFIG.perAppPerDay });
    expect(await postReview(adult, 'round-0001')).toBe('built_in');
    expect(mocks.generateContent).not.toHaveBeenCalled();

    await writeDocAsOwner(`aiUsageDaily/${today()}`, { count: 0 });
    expect(await postReview(adult, 'round-0001')).toBe('gemini');
  });

  it('keeps counters server-only and saved reviews private', async () => {
    await postReview(adult, 'round-0001');
    const saved = (c: PersonaClient) => doc(c.db, 'users', adult.uid, 'aiReviews', 'round-0001');

    await expect(getDoc(doc(adult.db, 'aiUsage', adult.uid))).rejects.toThrow();
    await expect(setDoc(doc(adult.db, 'aiUsage', adult.uid), { monthCount: 0 })).rejects.toThrow();
    await expect(deleteDoc(doc(adult.db, 'aiUsage', adult.uid))).rejects.toThrow();
    await expect(setDoc(doc(adult.db, 'aiUsageDaily', today()), { count: 0 })).rejects.toThrow();
    await expect(setDoc(saved(adult), { status: 'done' })).rejects.toThrow();
    await expect(getDoc(saved(minor))).rejects.toThrow();

    expect((await getDoc(saved(adult))).exists()).toBe(true);
    await adult.backend.deleteUserAiReviews(adult.uid);
    expect((await getDoc(saved(adult))).exists()).toBe(false);
  });
});
