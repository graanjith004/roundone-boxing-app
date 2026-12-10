import {
  BOXING_CLUBS,
  BoxingClub,
  ClubMoveClip,
  ClubSpecialty,
  ClubTrainingVideo,
  ClubVideoCategory,
  LIMITLESS_BOXING_CLUB_ID,
  normalizeClubId,
  normalizeMoveId,
} from '../data/clubs';
import {
  ClubStorageLike,
  joinClub,
  leaveClub,
  loadClubMembership,
} from './clubMembership';
import { UserRole, assertPermission, DEFAULT_COACH_NAME } from './rbac';
import { loadPeriodActivitySummary } from './activity';
import { loadUserName } from './userProfile';

export interface ManagedBoxerRecord {
  id: string;
  name: string;
  area: string;
  /** 'user' = random boxer not in any club; 'student' = joined or assigned to a club */
  role: 'user' | 'student';
  clubId: string | null;
  level: 'Beginner' | 'Developing' | 'Intermediate' | 'Sparring-ready';
  latestScore: number;
  streakDays: number;
  weeklyMinutes: number;
  assignedDrill: string;
  lastTrainedTitle: string;
  isCurrentDeviceUser?: boolean;
}

export interface CreateClubInput {
  name: string;
  area: string;
  city?: string;
  monthlyFeeInr: number;
  tagline: string;
  openHours?: string;
  specialties?: ClubSpecialty[];
  coachName?: string;
}

export interface AddClubVideoInput {
  title: string;
  coachName?: string;
  durationMin: number;
  level: 'Beginner' | 'Intermediate' | 'All Levels';
  category: ClubVideoCategory;
  summary: string;
  cues?: string[];
}

export const CUSTOM_CLUBS_STORAGE_KEY = 'roundone_custom_clubs_v1';
export const CUSTOM_VIDEOS_STORAGE_KEY = 'roundone_custom_club_videos_v1';
export const MANAGED_BOXERS_STORAGE_KEY = 'roundone_managed_boxers_v1';
export const CLUB_MOVESET_CONFIG_STORAGE_KEY = 'roundone_club_moveset_config_v1';
export const CLUB_STORE_CHANGED_EVENT = 'roundone:club-store-changed';
export const CURRENT_USER_BOXER_ID = 'current-user';

export interface ClubMoveSetConfig {
  /** Custom order of move IDs for this club */
  order: string[];
  /** Move IDs hidden/drafted by the coach (omitted from student view) */
  hiddenIds: string[];
}

const SEED_BOXERS: readonly ManagedBoxerRecord[] = [
  {
    id: 'usr-rohan',
    name: 'Rohan Vel',
    area: 'Anna Nagar West',
    role: 'student',
    clubId: LIMITLESS_BOXING_CLUB_ID,
    level: 'Developing',
    latestScore: 84,
    streakDays: 5,
    weeklyMinutes: 76,
    assignedDrill: 'Lead Hook & Pivot Angle',
    lastTrainedTitle: 'Limitless Boxing: Basic Boxing Stance & High Guard',
  },
  {
    id: 'usr-karthik',
    name: 'Karthik Raja',
    area: 'Mylapore',
    role: 'student',
    clubId: 'gym-1',
    level: 'Intermediate',
    latestScore: 86,
    streakDays: 6,
    weeklyMinutes: 94,
    assignedDrill: 'High Guard & Quick Return Drill',
    lastTrainedTitle: 'Mylapore 1-2 Rhythm Shadowboxing',
  },
  {
    id: 'usr-priya',
    name: 'Priya Sundaram',
    area: 'Santhome',
    role: 'student',
    clubId: 'gym-2',
    level: 'Intermediate',
    latestScore: 82,
    streakDays: 4,
    weeklyMinutes: 68,
    assignedDrill: 'Crisp Cross Power & Hip Drive',
    lastTrainedTitle: '3-Minute Cardio Burnout Warm-up',
  },
  {
    id: 'usr-arun',
    name: 'Arun Kumar',
    area: 'Mylapore',
    role: 'student',
    clubId: 'gym-1',
    level: 'Sparring-ready',
    latestScore: 91,
    streakDays: 8,
    weeklyMinutes: 125,
    assignedDrill: 'Mylapore 1-2 Rhythm Shadowboxing',
    lastTrainedTitle: 'Live AI Boxing Round',
  },
  {
    id: 'usr-anitha',
    name: 'Anitha Raman',
    area: 'Anna Nagar',
    role: 'student',
    clubId: 'gym-3',
    level: 'Beginner',
    latestScore: 68,
    streakDays: 2,
    weeklyMinutes: 34,
    assignedDrill: 'First-Timer Jab & Stance Blueprint',
    lastTrainedTitle: 'Day 1: Boxing Foundations',
  },
  {
    id: 'usr-vikram',
    name: 'Vikram Selvam',
    area: 'Adyar',
    role: 'user',
    clubId: null,
    level: 'Beginner',
    latestScore: 64,
    streakDays: 1,
    weeklyMinutes: 18,
    assignedDrill: '',
    lastTrainedTitle: 'Day 1: Boxing Foundations',
  },
  {
    id: 'usr-divya',
    name: 'Divya Krishnan',
    area: 'Mylapore',
    role: 'user',
    clubId: null,
    level: 'Developing',
    latestScore: 73,
    streakDays: 3,
    weeklyMinutes: 42,
    assignedDrill: '',
    lastTrainedTitle: 'Live AI Boxing Round',
  },
];

const memoryStore = new Map<string, string>();

const memoryStorage: ClubStorageLike = {
  getItem: (k) => (memoryStore.has(k) ? (memoryStore.get(k) ?? null) : null),
  setItem: (k, v) => {
    memoryStore.set(k, v);
  },
  removeItem: (k) => {
    memoryStore.delete(k);
  },
};

export function clearClubStoreMemoryFallback(): void {
  memoryStore.clear();
}

function getStorage(storage?: ClubStorageLike | null): ClubStorageLike {
  if (storage) return storage;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // ignore storage errors
  }
  return memoryStorage;
}

function notifyStoreChanged(): void {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new Event(CLUB_STORE_CHANGED_EVENT));
  }
}

export function loadCustomClubs(storage?: ClubStorageLike | null): BoxingClub[] {
  const store = getStorage(storage);
  try {
    const raw = store.getItem(CUSTOM_CLUBS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is BoxingClub =>
        Boolean(item && typeof item === 'object' && typeof (item as BoxingClub).id === 'string' && typeof (item as BoxingClub).name === 'string'),
    );
  } catch {
    return [];
  }
}

function loadCustomVideosMap(storage?: ClubStorageLike | null): Record<string, ClubTrainingVideo[]> {
  const store = getStorage(storage);
  try {
    const raw = store.getItem(CUSTOM_VIDEOS_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const normalized: Record<string, ClubTrainingVideo[]> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, ClubTrainingVideo[]>)) {
      const key = normalizeClubId(k) ?? k;
      if (Array.isArray(v)) {
        normalized[key] = [...(normalized[key] ?? []), ...v];
      }
    }
    return normalized;
  } catch {
    return {};
  }
}

/** Returns all built-in + coach-created clubs, enriched with any coach-added videos. */
export function getAllClubs(storage?: ClubStorageLike | null): BoxingClub[] {
  const customClubs = loadCustomClubs(storage);
  const extraVideos = loadCustomVideosMap(storage);
  const combined: BoxingClub[] = [...customClubs, ...BOXING_CLUBS];
  return combined.map((club) => {
    const extras = extraVideos[club.id];
    if (!extras || extras.length === 0) return club;
    return {
      ...club,
      trainingVideos: [...extras, ...club.trainingVideos],
    };
  });
}

export function findClubById(
  clubId: string | null | undefined,
  storage?: ClubStorageLike | null,
): BoxingClub | null {
  const normalized = normalizeClubId(clubId);
  if (!normalized) return null;
  return getAllClubs(storage).find((c) => c.id === normalized) ?? null;
}

export function getAllClubAreas(storage?: ClubStorageLike | null): string[] {
  return Array.from(new Set(getAllClubs(storage).map((c) => c.area)));
}

function loadStoredBoxers(storage?: ClubStorageLike | null): ManagedBoxerRecord[] {
  const store = getStorage(storage);
  try {
    const raw = store.getItem(MANAGED_BOXERS_STORAGE_KEY);
    if (!raw) return [...SEED_BOXERS];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return [...SEED_BOXERS];
    return (parsed as ManagedBoxerRecord[]).map((b) => ({
      ...b,
      clubId: normalizeClubId(b.clubId),
    }));
  } catch {
    return [...SEED_BOXERS];
  }
}

function saveStoredBoxers(records: ManagedBoxerRecord[], storage?: ClubStorageLike | null): void {
  const store = getStorage(storage);
  try {
    store.setItem(MANAGED_BOXERS_STORAGE_KEY, JSON.stringify(records));
  } catch {
    memoryStorage.setItem(MANAGED_BOXERS_STORAGE_KEY, JSON.stringify(records));
  }
}

/**
 * Returns the live list of all end-users & students, keeping the current device
 * user synced with live clubMembership, userName, and weekly activity!
 */
export function loadManagedBoxers(storage?: ClubStorageLike | null): ManagedBoxerRecord[] {
  const stored = loadStoredBoxers(storage);
  const currentMembership = loadClubMembership(storage);
  const currentName = loadUserName();
  const weekly = loadPeriodActivitySummary('week');
  const existingCurrent = stored.find((b) => b.id === CURRENT_USER_BOXER_ID);

  const syncedCurrent: ManagedBoxerRecord = {
    id: CURRENT_USER_BOXER_ID,
    name: currentName,
    area: existingCurrent?.area ?? 'Mylapore',
    role: currentMembership ? 'student' : 'user',
    clubId: currentMembership?.clubId ?? null,
    level: existingCurrent?.level ?? 'Developing',
    latestScore: existingCurrent?.latestScore ?? 78,
    streakDays: weekly.currentStreak,
    weeklyMinutes: Math.round(weekly.totalMinutes),
    assignedDrill: currentMembership ? (existingCurrent?.assignedDrill ?? 'High Guard & Quick Return Drill') : '',
    lastTrainedTitle: weekly.trainedItems[0]?.title ?? existingCurrent?.lastTrainedTitle ?? 'Not trained this week',
    isCurrentDeviceUser: true,
  };

  const others = stored.filter((b) => b.id !== CURRENT_USER_BOXER_ID);
  return [syncedCurrent, ...others];
}

/** Returns the coach-assigned drill for the current student (if any). */
export function getCurrentUserAssignedDrill(storage?: ClubStorageLike | null): string {
  const boxers = loadManagedBoxers(storage);
  const me = boxers.find((b) => b.id === CURRENT_USER_BOXER_ID);
  if (!me || me.role !== 'student') return '';
  return me.assignedDrill;
}

/** RBAC-protected: Coach creates a new boxing club that immediately appears in user club search. */
export function createClubAsCoach(
  actorRole: UserRole,
  input: CreateClubInput,
  storage?: ClubStorageLike | null,
): BoxingClub {
  assertPermission(actorRole, 'create_club');

  const cleanName = input.name.trim().slice(0, 60);
  const cleanArea = input.area.trim().slice(0, 40);
  if (!cleanName || !cleanArea) {
    throw new Error('Club name and area are required.');
  }

  const fee = Math.max(500, Math.round(Number.isFinite(input.monthlyFeeInr) ? input.monthlyFeeInr : 1800));
  const coachName = input.coachName?.trim() || DEFAULT_COACH_NAME;
  const slug = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 20) || 'club';
  const id = `club-${slug}-${Date.now().toString(36).slice(-4)}`;

  const newClub: BoxingClub = {
    id,
    name: cleanName,
    area: cleanArea,
    city: input.city?.trim() || 'Chennai',
    distanceKm: 1.2,
    rating: 4.9,
    reviewCount: 1,
    memberCount: 1,
    tagline: input.tagline.trim() || 'Coach-led boxing fundamentals, sparring & conditioning',
    about: `${cleanName} in ${cleanArea}, founded by ${coachName}. Structured boxing rounds, live form feedback, and member training videos.`,
    monthlyFeeInr: fee,
    openHours: input.openHours?.trim() || '6:00 AM – 9:00 PM',
    specialties: input.specialties && input.specialties.length > 0 ? input.specialties : ['Beginner-Friendly', 'Conditioning'],
    accentColor: '#2557ff',
    coaches: [{ name: coachName, role: 'Head Coach & Founder', experience: 'Verified RoundOne Coach' }],
    parts: [
      { id: 'ring', name: 'Main Boxing Ring', detail: 'Technical sparring & coach rounds' },
      { id: 'bags', name: 'Heavy Bag Zone', detail: 'Conditioning & combination rounds' },
    ],
    schedule: [
      { id: `${id}-s1`, days: 'Mon · Wed · Fri', time: '6:30 AM', sessionName: 'Fundamentals & Guard', coachName },
      { id: `${id}-s2`, days: 'Tue · Thu · Sat', time: '6:30 PM', sessionName: 'Combos & Conditioning', coachName },
    ],
    membershipPlans: [
      {
        id: `${id}-monthly`,
        name: 'Monthly Club Membership',
        priceInr: fee,
        cadenceLabel: 'per month',
        recommended: true,
        perks: ['Unlimited club batches', 'Full club training video library', 'Coach progress monitoring'],
      },
    ],
    trainingVideos: [
      {
        id: `${id}-vid-1`,
        title: 'Club Foundations: Stance & High Guard',
        coachName,
        durationMin: 8,
        level: 'Beginner',
        category: 'Defense',
        summary: 'Core stance width, chin tuck, and clean jab return taught on Day 1 at our club.',
        cues: [
          'Keep both fists high by your cheekbones.',
          'Snap your jab straight and retract fast.',
          'Stay light on the balls of your feet.',
        ],
        frames: ['drills/jab-cross/frame-1.png', 'drills/jab-cross/frame-2.png', 'drills/jab-cross/frame-3.png', 'drills/jab-cross/frame-4.png'],
      },
    ],
  };

  const existing = loadCustomClubs(storage);
  const store = getStorage(storage);
  const updated = [newClub, ...existing];
  try {
    store.setItem(CUSTOM_CLUBS_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    memoryStorage.setItem(CUSTOM_CLUBS_STORAGE_KEY, JSON.stringify(updated));
  }
  notifyStoreChanged();
  return newClub;
}

/** RBAC-protected: Coach publishes a new training video inside a club. */
export function addClubTrainingVideoAsCoach(
  actorRole: UserRole,
  clubId: string,
  input: AddClubVideoInput,
  storage?: ClubStorageLike | null,
): ClubTrainingVideo {
  assertPermission(actorRole, 'manage_club_videos');

  const title = input.title.trim().slice(0, 70);
  if (!title) throw new Error('Video title is required.');

  const video: ClubTrainingVideo = {
    id: `cvid-${Date.now().toString(36)}`,
    title,
    coachName: input.coachName?.trim() || DEFAULT_COACH_NAME,
    durationMin: Math.max(2, Math.min(60, Math.round(input.durationMin || 8))),
    level: input.level,
    category: input.category,
    summary: input.summary.trim() || 'Coach-assigned technique drill for club students.',
    cues:
      input.cues && input.cues.length > 0
        ? input.cues
        : [
            'Start relaxed in your boxing guard.',
            'Focus on crisp form over speed.',
            'Bring both hands back to chin height after every rep.',
          ],
    frames:
      input.category === 'Conditioning'
        ? ['drills/warmup/jumping-jacks-1.png', 'drills/warmup/jumping-jacks-2.png', 'drills/warmup/shadow-footwork-1.png', 'drills/warmup/shadow-footwork-2.png']
        : input.category === 'Footwork'
          ? ['drills/warmup/shadow-footwork-1.png', 'drills/warmup/shadow-footwork-2.png', 'drills/jab-cross/frame-1.png', 'drills/jab-cross/frame-2.png']
          : ['drills/jab-cross/frame-1.png', 'drills/jab-cross/frame-2.png', 'drills/jab-cross/frame-3.png', 'drills/jab-cross/frame-4.png'],
  };

  const map = loadCustomVideosMap(storage);
  const nextMap: Record<string, ClubTrainingVideo[]> = {
    ...map,
    [clubId]: [video, ...(map[clubId] ?? [])],
  };

  const store = getStorage(storage);
  try {
    store.setItem(CUSTOM_VIDEOS_STORAGE_KEY, JSON.stringify(nextMap));
  } catch {
    memoryStorage.setItem(CUSTOM_VIDEOS_STORAGE_KEY, JSON.stringify(nextMap));
  }
  notifyStoreChanged();
  return video;
}

/**
 * RBAC-protected: Coach assigns an end-user boxer to a club, converting them from 'user' -> 'student'.
 * If the assigned boxer is the current device user, their live club membership updates automatically.
 */
export function assignUserToClubAsCoach(
  actorRole: UserRole,
  boxerId: string,
  clubId: string,
  assignedDrill?: string,
  storage?: ClubStorageLike | null,
): ManagedBoxerRecord[] {
  assertPermission(actorRole, 'assign_student');

  const club = findClubById(clubId, storage);
  if (!club) throw new Error(`Club "${clubId}" not found.`);

  const drill = assignedDrill?.trim() || club.trainingVideos[0]?.title || 'Day 1: Boxing Foundations';

  if (boxerId === CURRENT_USER_BOXER_ID) {
    joinClub(club.id, undefined, storage, new Date(), club);
  }

  const current = loadManagedBoxers(storage);
  const updated = current.map((b) =>
    b.id === boxerId
      ? {
          ...b,
          role: 'student' as const,
          clubId: club.id,
          assignedDrill: drill,
        }
      : b,
  );
  saveStoredBoxers(updated, storage);
  notifyStoreChanged();
  return updated;
}

/** RBAC-protected: Coach removes a student from a club, reverting them from 'student' -> 'user'. */
export function unassignStudentAsCoach(
  actorRole: UserRole,
  boxerId: string,
  storage?: ClubStorageLike | null,
): ManagedBoxerRecord[] {
  assertPermission(actorRole, 'assign_student');

  if (boxerId === CURRENT_USER_BOXER_ID) {
    leaveClub(storage);
  }

  const current = loadManagedBoxers(storage);
  const updated = current.map((b) =>
    b.id === boxerId
      ? {
          ...b,
          role: 'user' as const,
          clubId: null,
          assignedDrill: '',
        }
      : b,
  );
  saveStoredBoxers(updated, storage);
  notifyStoreChanged();
  return updated;
}

/** RBAC-protected: Coach updates a student's assigned focus drill. */
export function updateStudentDrillAsCoach(
  actorRole: UserRole,
  boxerId: string,
  assignedDrill: string,
  storage?: ClubStorageLike | null,
): ManagedBoxerRecord[] {
  assertPermission(actorRole, 'monitor_students');
  const cleanDrill = assignedDrill.trim().slice(0, 80);
  const current = loadManagedBoxers(storage);
  const updated = current.map((b) =>
    b.id === boxerId ? { ...b, assignedDrill: cleanDrill } : b,
  );
  saveStoredBoxers(updated, storage);
  notifyStoreChanged();
  return updated;
}

/** RBAC-protected: Coach registers a new end-user boxer in the directory. */
export function addEndUserBoxerAsCoach(
  actorRole: UserRole,
  name: string,
  area: string,
  clubId: string | null = null,
  storage?: ClubStorageLike | null,
): ManagedBoxerRecord[] {
  assertPermission(actorRole, 'assign_student');
  const cleanName = name.trim().slice(0, 40);
  if (!cleanName) throw new Error('Boxer name is required.');
  const club = clubId ? findClubById(clubId, storage) : null;

  const nextBoxer: ManagedBoxerRecord = {
    id: `usr-${Date.now().toString(36)}`,
    name: cleanName,
    area: area.trim() || club?.area || 'Chennai',
    role: club ? 'student' : 'user',
    clubId: club ? club.id : null,
    level: 'Beginner',
    latestScore: 70,
    streakDays: 0,
    weeklyMinutes: 0,
    assignedDrill: club ? (club.trainingVideos[0]?.title ?? 'Day 1: Boxing Foundations') : '',
    lastTrainedTitle: 'Just joined',
  };

  const current = loadManagedBoxers(storage);
  const updated = [...current, nextBoxer];
  saveStoredBoxers(updated, storage);
  notifyStoreChanged();
  return updated;
}

// ============================================================================
// COACH MOVE SET MANAGEMENT (RBAC-PROTECTED)
// ============================================================================

function loadMoveSetConfigMap(storage?: ClubStorageLike | null): Record<string, ClubMoveSetConfig> {
  const store = getStorage(storage);
  try {
    const raw = store.getItem(CLUB_MOVESET_CONFIG_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const normalized: Record<string, ClubMoveSetConfig> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, ClubMoveSetConfig>)) {
      const key = normalizeClubId(k) ?? k;
      if (v && typeof v === 'object') {
        normalized[key] = {
          order: Array.isArray(v.order) ? v.order.map((id) => normalizeMoveId(id)) : [],
          hiddenIds: Array.isArray(v.hiddenIds) ? v.hiddenIds.map((id) => normalizeMoveId(id)) : [],
        };
      }
    }
    return normalized;
  } catch {
    return {};
  }
}

function saveMoveSetConfigMap(
  map: Record<string, ClubMoveSetConfig>,
  storage?: ClubStorageLike | null,
): void {
  const store = getStorage(storage);
  try {
    store.setItem(CLUB_MOVESET_CONFIG_STORAGE_KEY, JSON.stringify(map));
  } catch {
    memoryStorage.setItem(CLUB_MOVESET_CONFIG_STORAGE_KEY, JSON.stringify(map));
  }
}

export interface EffectiveClubMove extends ClubMoveClip {
  enabled: boolean;
}

/**
 * Returns the ordered move list for a club, annotated with coach publish state (`enabled`).
 * Pass `includeHidden: false` for student/member views so hidden moves stay draft-only.
 */
export function getEffectiveClubMoves(
  club: BoxingClub | null | undefined,
  options: { includeHidden?: boolean; storage?: ClubStorageLike | null } = {},
): EffectiveClubMove[] {
  const baseMoves = club?.moveSet?.moves ?? [];
  if (baseMoves.length === 0 || !club) return [];

  const configMap = loadMoveSetConfigMap(options.storage);
  const cfg = configMap[club.id];
  const hiddenSet = new Set(cfg?.hiddenIds ?? []);

  const byId = new Map<string, ClubMoveClip>(baseMoves.map((m) => [m.id, m]));
  const orderedIds: string[] = [];
  if (cfg?.order) {
    for (const id of cfg.order) {
      if (byId.has(id) && !orderedIds.includes(id)) orderedIds.push(id);
    }
  }
  for (const m of baseMoves) {
    if (!orderedIds.includes(m.id)) orderedIds.push(m.id);
  }

  const resolved: EffectiveClubMove[] = orderedIds
    .map((id, idx) => {
      const move = byId.get(id)!;
      return {
        ...move,
        order: idx + 1,
        enabled: !hiddenSet.has(id),
      };
    });

  if (options.includeHidden === false) {
    return resolved.filter((m) => m.enabled).map((m, idx) => ({ ...m, order: idx + 1 }));
  }
  return resolved;
}

/** RBAC-protected: Coach toggles whether a cut move clip is published to club students. */
export function toggleClubMoveEnabledAsCoach(
  actorRole: UserRole,
  clubId: string,
  moveId: string,
  storage?: ClubStorageLike | null,
): EffectiveClubMove[] {
  assertPermission(actorRole, 'manage_club_videos');
  const club = findClubById(clubId, storage);
  if (!club?.moveSet) throw new Error(`Club "${clubId}" has no move set.`);

  const current = getEffectiveClubMoves(club, { includeHidden: true, storage });
  const hiddenIds = new Set(current.filter((m) => !m.enabled).map((m) => m.id));
  if (hiddenIds.has(moveId)) {
    hiddenIds.delete(moveId);
  } else {
    // Keep at least 1 move published for students
    const enabledCount = current.length - hiddenIds.size;
    if (enabledCount > 1) {
      hiddenIds.add(moveId);
    }
  }

  const map = loadMoveSetConfigMap(storage);
  map[clubId] = {
    order: current.map((m) => m.id),
    hiddenIds: Array.from(hiddenIds),
  };
  saveMoveSetConfigMap(map, storage);
  notifyStoreChanged();
  return getEffectiveClubMoves(club, { includeHidden: true, storage });
}

/** RBAC-protected: Coach moves a clip up or down in the club's Move List sequence. */
export function reorderClubMoveAsCoach(
  actorRole: UserRole,
  clubId: string,
  moveId: string,
  direction: 'up' | 'down',
  storage?: ClubStorageLike | null,
): EffectiveClubMove[] {
  assertPermission(actorRole, 'manage_club_videos');
  const club = findClubById(clubId, storage);
  if (!club?.moveSet) throw new Error(`Club "${clubId}" has no move set.`);

  const current = getEffectiveClubMoves(club, { includeHidden: true, storage });
  const ids = current.map((m) => m.id);
  const idx = ids.indexOf(moveId);
  if (idx === -1) return current;

  const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (targetIdx < 0 || targetIdx >= ids.length) return current;

  [ids[idx], ids[targetIdx]] = [ids[targetIdx], ids[idx]];
  const map = loadMoveSetConfigMap(storage);
  map[clubId] = {
    order: ids,
    hiddenIds: current.filter((m) => !m.enabled).map((m) => m.id),
  };
  saveMoveSetConfigMap(map, storage);
  notifyStoreChanged();
  return getEffectiveClubMoves(club, { includeHidden: true, storage });
}

/** RBAC-protected: Coach resets the club's Move Set back to the default 30s sequence. */
export function resetClubMoveSetAsCoach(
  actorRole: UserRole,
  clubId: string,
  storage?: ClubStorageLike | null,
): EffectiveClubMove[] {
  assertPermission(actorRole, 'manage_club_videos');
  const club = findClubById(clubId, storage);
  if (!club?.moveSet) return [];

  const map = loadMoveSetConfigMap(storage);
  delete map[clubId];
  saveMoveSetConfigMap(map, storage);
  notifyStoreChanged();
  return getEffectiveClubMoves(club, { includeHidden: true, storage });
}
