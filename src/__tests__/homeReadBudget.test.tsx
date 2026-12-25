// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import type { Firestore } from 'firebase/firestore';
import type { AuthUserSummary } from '../lib/firebase';

const fakeDb = { type: 'fake-firestore-instance' } as unknown as Firestore;
const docStore = new Map<string, Record<string, unknown>>();
const ops = { reads: [] as string[], writes: [] as string[] };

/** Highest number of database calls one Home screen load may make. Raise it only on purpose. (+1 for proBilling from Pro-trial merge) */
const HOME_READ_BUDGET = 11;
const HOME_WRITE_BUDGET = 2;

vi.mock('firebase/firestore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('firebase/firestore')>();
  const snapshot = (path: string) => ({
    exists: () => docStore.has(path),
    data: () => docStore.get(path),
  });
  const read = (ref: { path?: string; group?: string }) => ops.reads.push(ref.path ?? `group:${ref.group}`);
  const write = (ref: { path: string }, data?: Record<string, unknown>) => {
    ops.writes.push(ref.path);
    if (data) docStore.set(ref.path, { ...(docStore.get(ref.path) ?? {}), ...data });
    else docStore.delete(ref.path);
  };
  const writer = {
    get: async (ref: { path: string }) => {
      read(ref);
      return snapshot(ref.path);
    },
    set: write,
    update: write,
    delete: (ref: { path: string }) => write(ref),
  };
  return {
    ...actual,
    doc: (_db: unknown, ...segments: string[]) => ({ path: segments.join('/') }),
    collection: (_db: unknown, ...segments: string[]) => ({ path: segments.join('/') }),
    collectionGroup: (_db: unknown, name: string) => ({ group: name }),
    query: (ref: unknown) => ref,
    where: () => ({}),
    limit: () => ({}),
    getDoc: async (ref: { path: string }) => {
      read(ref);
      return snapshot(ref.path);
    },
    getDocs: async (ref: { path?: string; group?: string }) => {
      read(ref);
      return { docs: [], empty: true, size: 0 };
    },
    onSnapshot: (ref: { path?: string }) => {
      read(ref);
      return () => undefined;
    },
    setDoc: async (ref: { path: string }, data: Record<string, unknown>) => write(ref, data),
    updateDoc: async (ref: { path: string }, data: Record<string, unknown>) => write(ref, data),
    deleteDoc: async (ref: { path: string }) => write(ref),
    writeBatch: () => ({ ...writer, commit: async () => undefined }),
    runTransaction: async (_db: unknown, fn: (tx: typeof writer) => unknown) => fn(writer),
  };
});

vi.mock('../lib/firebase', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/firebase')>();
  return {
    ...actual,
    getFirestoreDb: () => fakeDb,
    completeGoogleRedirectSignIn: vi.fn().mockResolvedValue(null),
    subscribeToAuthState: vi.fn((cb: (user: AuthUserSummary | null) => void) => {
      queueMicrotask(() => cb({ uid: 'u-home', email: 'home@test.com', displayName: 'Home Tester' }));
      return () => undefined;
    }),
  };
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  docStore.clear();
});

const settle = () => act(() => new Promise<void>((r) => setTimeout(r, 150)));

describe('Home screen database budget', () => {
  it('stays within budget on load, and re-renders cause no reads or writes', async () => {
    docStore.set('users/u-home', {
      uid: 'u-home',
      email: 'home@test.com',
      name: 'Home Tester',
      role: 'boxer',
      roleChosenAt: '2026-12-20T00:00:00.000Z',
      ageGroup: 'adult',
      clubIds: [],
      primaryClubId: null,
      trialStartIso: '2026-12-20T00:00:00.000Z',
      isSubscribed: false,
      coachShareConsent: null,
      createdAt: '2026-12-20T00:00:00.000Z',
    });
    const { App } = await import('../App');
    const { rerender } = render(<App />);
    await screen.findByTestId('train-hub-screen');
    await settle();

    expect(ops.reads.length, `reads: ${ops.reads.join(', ')}`).toBeGreaterThan(0);
    expect(ops.reads.length, `reads: ${ops.reads.join(', ')}`).toBeLessThanOrEqual(HOME_READ_BUDGET);
    expect(ops.writes.length, `writes: ${ops.writes.join(', ')}`).toBeLessThanOrEqual(HOME_WRITE_BUDGET);

    const before = { reads: [...ops.reads], writes: [...ops.writes] };
    for (let i = 0; i < 5; i += 1) rerender(<App />);
    await settle();
    expect(ops).toEqual(before);
  });
});
