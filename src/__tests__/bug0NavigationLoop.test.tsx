// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Firestore } from 'firebase/firestore';
import type { AuthUserSummary } from '../lib/firebase';

const fakeDb = { type: 'fake-firestore-instance' } as unknown as Firestore;
const docStore = new Map<string, Record<string, unknown>>();
let setUserDocCalls = 0;

vi.mock('firebase/firestore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('firebase/firestore')>();
  return {
    ...actual,
    doc: (_db: unknown, ...segments: string[]) => ({ path: segments.join('/') }),
    collection: (_db: unknown, ...segments: string[]) => ({ path: segments.join('/') }),
    collectionGroup: (_db: unknown, name: string) => ({ group: name }),
    query: (ref: unknown) => ref,
    where: () => ({}),
    getDoc: vi.fn(async (ref: { path: string }) => {
      const data = docStore.get(ref.path);
      return {
        exists: () => data !== undefined,
        data: () => data,
      };
    }),
    setDoc: vi.fn(async (ref: { path: string }, data: Record<string, unknown>) => {
      if (ref.path.startsWith('users/')) {
        setUserDocCalls += 1;
      }
      docStore.set(ref.path, { ...(docStore.get(ref.path) ?? {}), ...data });
    }),
    getDocs: vi.fn(async () => ({ docs: [] })),
    deleteDoc: vi.fn(async (ref: { path: string }) => {
      docStore.delete(ref.path);
    }),
  };
});

vi.mock('../lib/firebase', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/firebase')>();
  return {
    ...actual,
    getFirestoreDb: () => fakeDb,
    completeGoogleRedirectSignIn: vi.fn().mockResolvedValue(null),
    subscribeToAuthState: vi.fn((cb: (user: AuthUserSummary | null) => void) => {
      queueMicrotask(() => {
        cb({ uid: 'u-bug0', email: 'bug0@test.com', displayName: 'Bug Zero' });
      });
      return () => undefined;
    }),
  };
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  docStore.clear();
  setUserDocCalls = 0;
  vi.clearAllMocks();
});

describe('BUG 0 regression: tabs stay open and auth sync runs once with Firestore backend', () => {
  it('caches getDefaultStoreBackend(), keeps Clubs/Progress/Coaches open, and runs sync once', async () => {
    const { App } = await import('../App');
    const { getDefaultStoreBackend } = await import('../lib/firestoreStore');

    // Non-memory backend factory must cache and return the same instance
    expect(getDefaultStoreBackend()).toBe(getDefaultStoreBackend());

    const { container } = render(<App />);

    const adultBtn = await screen.findByTestId('age-prompt-adult-btn');
    fireEvent.click(adultBtn);
    await screen.findByTestId('train-hub-screen');
    await new Promise((r) => setTimeout(r, 80));
    const writesAfterInit = setUserDocCalls;
    expect(writesAfterInit).toBeLessThanOrEqual(2);

    fireEvent.click(screen.getByTestId('nav-tab-clubs'));
    await waitFor(() => expect(screen.getByTestId('club-detail-screen')).toBeTruthy());
    await new Promise((r) => setTimeout(r, 120));
    expect(screen.getByTestId('club-detail-screen')).toBeTruthy();

    fireEvent.click(screen.getByTestId('nav-tab-progress'));
    await waitFor(() => expect(container.textContent).toContain('Your progress'));
    await new Promise((r) => setTimeout(r, 120));
    expect(container.textContent).toContain('Your progress');

    fireEvent.click(screen.getByTestId('nav-tab-talk'));
    await waitFor(() => expect(container.textContent).toContain('Sanmitra'));
    await new Promise((r) => setTimeout(r, 120));
    expect(container.textContent).toContain('Sanmitra');

    expect(setUserDocCalls).toBe(writesAfterInit);
  });
});
