import { describe, it, expect, beforeEach } from 'vitest';
import {
  CLUB_MEMBERSHIP_STORAGE_KEY,
  CLUB_VIDEOS_DONE_STORAGE_KEY,
  ClubStorageLike,
  clearClubMemoryFallback,
  joinClub,
  leaveClub,
  loadClubMembership,
  loadCompletedClubVideos,
  markClubVideoCompleted,
} from '../clubMembership';
import {
  BOXING_CLUBS,
  LIMITLESS_BOXING_CLUB_ID,
  getClubById,
} from '../../data/clubs';

function memStorage(): ClubStorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => (map.has(k) ? (map.get(k) ?? null) : null),
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

beforeEach(() => {
  clearClubMemoryFallback();
});

describe('clubMembership & Limitless Boxing', () => {
  it('ships only Limitless Boxing as the built-in club', () => {
    expect(BOXING_CLUBS).toHaveLength(1);
    expect(BOXING_CLUBS[0].id).toBe(LIMITLESS_BOXING_CLUB_ID);
    expect(BOXING_CLUBS[0].name).toBe('Limitless Boxing');
  });

  it('starts with no club membership and supports join, reload, and leave', () => {
    const storage = memStorage();
    expect(loadClubMembership(storage)).toBeNull();

    const joined = joinClub(LIMITLESS_BOXING_CLUB_ID, undefined, storage, new Date('2026-12-08T10:00:00Z'));
    expect(joined).not.toBeNull();
    expect(joined?.clubId).toBe(LIMITLESS_BOXING_CLUB_ID);
    expect(joined?.status).toBe('active');
    expect(loadClubMembership(storage)?.clubId).toBe(LIMITLESS_BOXING_CLUB_ID);

    leaveClub(storage);
    expect(loadClubMembership(storage)).toBeNull();
  });

  it('tracks completed club training videos without duplicates', () => {
    const storage = memStorage();
    expect(loadCompletedClubVideos(storage)).toEqual([]);
    markClubVideoCompleted('lb-move-1-stance', storage);
    markClubVideoCompleted('lb-move-1-stance', storage);
    markClubVideoCompleted('lb-move-2-footwork', storage);
    expect(loadCompletedClubVideos(storage)).toEqual(['lb-move-1-stance', 'lb-move-2-footwork']);
  });

  it('migrates legacy saved localStorage club and move IDs to limitless-boxing', () => {
    const storage = memStorage();
    const legacyId = ['sample', 'club', 'a'].join('-');
    storage.setItem(
      CLUB_MEMBERSHIP_STORAGE_KEY,
      JSON.stringify({
        clubId: legacyId,
        planId: 'sca-monthly',
        planName: 'Limitless Boxing Monthly Pass',
        priceInr: 1750,
        memberId: 'R1-LB-1001',
        joinedAt: '2026-12-01T00:00:00.000Z',
        status: 'active',
      }),
    );
    storage.setItem(CLUB_VIDEOS_DONE_STORAGE_KEY, JSON.stringify(['sca-move-1-stance']));

    const loaded = loadClubMembership(storage);
    expect(loaded).not.toBeNull();
    expect(loaded?.clubId).toBe(LIMITLESS_BOXING_CLUB_ID);
    expect(loaded?.planId).toBe('lb-monthly');
    expect(getClubById(legacyId)?.id).toBe(LIMITLESS_BOXING_CLUB_ID);
    expect(loadCompletedClubVideos(storage)).toEqual(['lb-move-1-stance']);
  });
});
