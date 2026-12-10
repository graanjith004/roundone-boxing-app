import { describe, it, expect, beforeEach } from 'vitest';
import {
  CLUB_MEMBERSHIP_STORAGE_KEY,
  CLUB_VIDEOS_DONE_STORAGE_KEY,
  ClubStorageLike,
  clearClubMemoryFallback,
  filterClubs,
  joinClub,
  leaveClub,
  loadClubMembership,
  loadCompletedClubVideos,
  markClubVideoCompleted,
} from '../clubMembership';
import { BOXING_CLUBS, LIMITLESS_BOXING_CLUB_ID, getClubAreas, getClubById } from '../../data/clubs';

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

describe('clubMembership & nearby club discovery', () => {
  it('starts with no club membership and supports join, reload, switch, and leave', () => {
    const storage = memStorage();
    expect(loadClubMembership(storage)).toBeNull();

    const joined = joinClub('gym-1', undefined, storage, new Date('2026-12-08T10:00:00Z'));
    expect(joined).not.toBeNull();
    expect(joined?.clubId).toBe('gym-1');
    expect(joined?.status).toBe('active');
    expect(loadClubMembership(storage)?.clubId).toBe('gym-1');

    const switched = joinClub('gym-2', 'mw-pro', storage, new Date('2026-12-08T10:05:00Z'));
    expect(switched?.clubId).toBe('gym-2');
    expect(switched?.planId).toBe('mw-pro');
    expect(loadClubMembership(storage)?.planId).toBe('mw-pro');

    leaveClub(storage);
    expect(loadClubMembership(storage)).toBeNull();
  });

  it('filters nearby clubs by area, query, specialty, and sorts by distance', () => {
    const allSorted = filterClubs({});
    expect(allSorted.length).toBe(BOXING_CLUBS.length);
    for (let i = 1; i < allSorted.length; i += 1) {
      expect(allSorted[i].distanceKm).toBeGreaterThanOrEqual(allSorted[i - 1].distanceKm);
    }

    const mylapore = filterClubs({ area: 'Mylapore' });
    expect(mylapore).toHaveLength(1);
    expect(mylapore[0].name).toBe('Madras Boxing Club');

    const womens = filterClubs({ specialty: 'Womens Batch' });
    expect(womens.length).toBeGreaterThanOrEqual(2);
    expect(womens.every((c) => c.specialties.includes('Womens Batch'))).toBe(true);

    const byCoach = filterClubs({ query: 'bhuvanesh' });
    expect(byCoach).toHaveLength(1);
    expect(byCoach[0].id).toBe('gym-2');

    expect(getClubAreas()).toContain('Mylapore');
    expect(getClubById('gym-1')?.trainingVideos.length).toBeGreaterThan(0);
  });

  it('tracks completed club training videos without duplicates', () => {
    const storage = memStorage();
    expect(loadCompletedClubVideos(storage)).toEqual([]);
    markClubVideoCompleted('mbc-vid-1', storage);
    markClubVideoCompleted('mbc-vid-1', storage);
    markClubVideoCompleted('mbc-vid-2', storage);
    expect(loadCompletedClubVideos(storage)).toEqual(['mbc-vid-1', 'mbc-vid-2']);
  });

  it('migrates legacy saved localStorage club and move IDs to limitless-boxing so existing members stay joined', () => {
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
