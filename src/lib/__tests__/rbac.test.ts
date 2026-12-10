import { describe, it, expect, beforeEach } from 'vitest';
import {
  RbacAccessError,
  assertPermission,
  canRoleAccessTab,
  hasPermission,
  resolveEffectiveRole,
} from '../rbac';
import {
  CURRENT_USER_BOXER_ID,
  addClubTrainingVideoAsCoach,
  assignUserToClubAsCoach,
  clearClubStoreMemoryFallback,
  createClubAsCoach,
  findClubById,
  getAllClubs,
  getEffectiveClubMoves,
  loadManagedBoxers,
  reorderClubMoveAsCoach,
  resetClubMoveSetAsCoach,
  toggleClubMoveEnabledAsCoach,
  unassignStudentAsCoach,
  updateStudentDrillAsCoach,
} from '../clubStore';
import {
  LIMITLESS_BOXING_CLUB_ID,
  LIMITLESS_BOXING_MOVESET,
  getClubMoveSetDurationSec,
  BOXING_CLUBS,
  isSampleListing,
} from '../../data/clubs';
import fs from 'node:fs';
import path from 'node:path';
import {
  ClubStorageLike,
  clearClubMemoryFallback,
  loadClubMembership,
} from '../clubMembership';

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
  clearClubStoreMemoryFallback();
});

describe('RBAC permissions & role resolution', () => {
  it('resolves user, student, and coach roles strictly', () => {
    expect(resolveEffectiveRole('boxer', false)).toBe('user');
    expect(resolveEffectiveRole('boxer', true)).toBe('student');
    expect(resolveEffectiveRole('coach', false)).toBe('coach');
    expect(resolveEffectiveRole('coach', true)).toBe('coach');
  });

  it('denies coach-only permissions and coach portal tabs to users and students', () => {
    for (const nonCoach of ['user', 'student'] as const) {
      expect(hasPermission(nonCoach, 'access_coach_portal')).toBe(false);
      expect(hasPermission(nonCoach, 'create_club')).toBe(false);
      expect(hasPermission(nonCoach, 'assign_student')).toBe(false);
      expect(hasPermission(nonCoach, 'monitor_students')).toBe(false);
      expect(canRoleAccessTab(nonCoach, 'coach_overview')).toBe(false);
      expect(canRoleAccessTab(nonCoach, 'coach_clubs')).toBe(false);
      expect(() => assertPermission(nonCoach, 'create_club')).toThrow(RbacAccessError);
    }

    expect(hasPermission('user', 'view_club_videos')).toBe(false);
    expect(hasPermission('student', 'view_club_videos')).toBe(true);

    expect(hasPermission('coach', 'access_coach_portal')).toBe(true);
    expect(hasPermission('coach', 'create_club')).toBe(true);
    expect(hasPermission('coach', 'assign_student')).toBe(true);
    expect(hasPermission('coach', 'monitor_students')).toBe(true);
    expect(canRoleAccessTab('coach', 'coach_overview')).toBe(true);
  });
});

describe('Coach RBAC live store (create club, publish video, assign & monitor student)', () => {
  it('blocks non-coaches from mutating clubs or assigning students', () => {
    const storage = memStorage();
    expect(() =>
      createClubAsCoach('user', { name: 'Hack Gym', area: 'Adyar', monthlyFeeInr: 1000, tagline: 'x' }, storage),
    ).toThrow(RbacAccessError);
    expect(() => assignUserToClubAsCoach('student', 'usr-vikram', 'gym-1', undefined, storage)).toThrow(
      RbacAccessError,
    );
  });

  it('allows coach to create a club, publish a training video, convert user -> student, and monitor', () => {
    const storage = memStorage();
    const initialCount = getAllClubs(storage).length;

    const created = createClubAsCoach(
      'coach',
      {
        name: 'T. Nagar Fight Hub',
        area: 'T. Nagar',
        monthlyFeeInr: 2100,
        tagline: 'Morning fundamentals & ring work',
      },
      storage,
    );
    expect(getAllClubs(storage)).toHaveLength(initialCount + 1);
    expect(findClubById(created.id, storage)?.name).toBe('T. Nagar Fight Hub');

    addClubTrainingVideoAsCoach(
      'coach',
      created.id,
      {
        title: 'Slip & Counter Cross',
        durationMin: 9,
        level: 'All Levels',
        category: 'Defense',
        summary: 'Slip outside the jab and fire a crisp rear cross.',
      },
      storage,
    );
    const updatedClub = findClubById(created.id, storage);
    expect(updatedClub?.trainingVideos.some((v) => v.title === 'Slip & Counter Cross')).toBe(true);

    // Current device user starts unassigned ('user')
    expect(loadClubMembership(storage)).toBeNull();
    const before = loadManagedBoxers(storage).find((b) => b.id === CURRENT_USER_BOXER_ID);
    expect(before?.role).toBe('user');

    // Coach assigns current user -> automatically becomes 'student' with live club membership!
    assignUserToClubAsCoach('coach', CURRENT_USER_BOXER_ID, created.id, 'Slip & Counter Cross', storage);
    expect(loadClubMembership(storage)?.clubId).toBe(created.id);
    const afterAssign = loadManagedBoxers(storage).find((b) => b.id === CURRENT_USER_BOXER_ID);
    expect(afterAssign?.role).toBe('student');
    expect(afterAssign?.assignedDrill).toBe('Slip & Counter Cross');

    // Coach updates assigned focus drill
    updateStudentDrillAsCoach('coach', CURRENT_USER_BOXER_ID, 'High Guard Footwork', storage);
    const afterDrill = loadManagedBoxers(storage).find((b) => b.id === CURRENT_USER_BOXER_ID);
    expect(afterDrill?.assignedDrill).toBe('High Guard Footwork');

    // Coach unassigns -> reverts back to 'user'
    unassignStudentAsCoach('coach', CURRENT_USER_BOXER_ID, storage);
    expect(loadClubMembership(storage)).toBeNull();
    const afterLeave = loadManagedBoxers(storage).find((b) => b.id === CURRENT_USER_BOXER_ID);
    expect(afterLeave?.role).toBe('user');
  });

  it('ships Limitless Boxing with 6 verified video clips totaling 30s and enforces RBAC on move curation', () => {
    const storage = memStorage();
    const club = findClubById(LIMITLESS_BOXING_CLUB_ID, storage);
    expect(club).not.toBeNull();
    expect(club?.isPartnerClub).toBe(true);
    expect(club?.moveSet?.moves).toHaveLength(6);
    expect(getClubMoveSetDurationSec(LIMITLESS_BOXING_MOVESET.moves)).toBe(30);

    // Verify every MP4 and JPG poster file exists under public/
    const publicDir = path.resolve(process.cwd(), 'public');
    for (const move of LIMITLESS_BOXING_MOVESET.moves) {
      expect(fs.existsSync(path.join(publicDir, move.videoUrl))).toBe(true);
      expect(fs.existsSync(path.join(publicDir, move.posterUrl))).toBe(true);
    }

    // Non-coaches cannot mutate Limitless Boxing move list
    expect(() =>
      toggleClubMoveEnabledAsCoach('student', LIMITLESS_BOXING_CLUB_ID, 'lb-move-1-stance', storage),
    ).toThrow(RbacAccessError);
    expect(() =>
      reorderClubMoveAsCoach('user', LIMITLESS_BOXING_CLUB_ID, 'lb-move-2-footwork', 'up', storage),
    ).toThrow(RbacAccessError);

    // Coach reorders move #2 to #1 and hides move #6 from student view
    const reordered = reorderClubMoveAsCoach('coach', LIMITLESS_BOXING_CLUB_ID, 'lb-move-2-footwork', 'up', storage);
    expect(reordered[0].id).toBe('lb-move-2-footwork');

    toggleClubMoveEnabledAsCoach('coach', LIMITLESS_BOXING_CLUB_ID, 'lb-move-6-sidestep', storage);
    const studentVisible = getEffectiveClubMoves(club, { includeHidden: false, storage });
    expect(studentVisible).toHaveLength(5);
    expect(studentVisible.some((m) => m.id === 'lb-move-6-sidestep')).toBe(false);

    // Coach resets back to default 6 moves (30s)
    const reset = resetClubMoveSetAsCoach('coach', LIMITLESS_BOXING_CLUB_ID, storage);
    expect(reset).toHaveLength(6);
    expect(reset[0].id).toBe('lb-move-1-stance');
    expect(reset.every((m) => m.enabled)).toBe(true);
  });
});

describe('Sample listings', () => {
  it('marks every club except Limitless Boxing as a sample listing', () => {
    const real = BOXING_CLUBS.filter((c) => !isSampleListing(c));
    expect(real.map((c) => c.id)).toEqual([LIMITLESS_BOXING_CLUB_ID]);
    expect(BOXING_CLUBS.filter(isSampleListing).length).toBe(BOXING_CLUBS.length - 1);
  });
});
