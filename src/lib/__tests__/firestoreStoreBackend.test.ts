import { describe, expect, it, vi } from 'vitest';
import type { Firestore } from 'firebase/firestore';

const fakeDb = {} as Firestore;

vi.mock('../firebase', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../firebase')>();
  return {
    ...actual,
    getFirestoreDb: vi.fn(() => fakeDb),
  };
});

import { getFirestoreDb } from '../firebase';
import { getDefaultStoreBackend } from '../firestoreStore';

describe('getDefaultStoreBackend', () => {
  it('returns the same backend instance twice when Firestore is configured', () => {
    const first = getDefaultStoreBackend();
    const second = getDefaultStoreBackend();

    expect(getFirestoreDb).toHaveBeenCalledTimes(2);
    expect(getFirestoreDb).toHaveReturnedWith(fakeDb);
    expect(first).toBe(second);
  });
});
