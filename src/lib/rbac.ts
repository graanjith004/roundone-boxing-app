import type { AppTab } from './featureAccess';

/** Two major account divisions of RoundOne AI. */
export type AccountDivision = 'boxer' | 'coach';

/**
 * Effective RBAC role:
 * - 'user': End-user boxer not associated with any club yet.
 * - 'student': End-user boxer who joined a club or was assigned by a coach.
 * - 'coach': Coach portal account with permissions to create clubs, assign students, and monitor them.
 */
export type UserRole = 'user' | 'student' | 'coach';

export type Permission =
  | 'view_home'
  | 'browse_clubs'
  | 'join_club'
  | 'view_club_videos'
  | 'train_guided'
  | 'train_live_ai'
  | 'access_coach_portal'
  | 'create_club'
  | 'manage_club_videos'
  | 'assign_student'
  | 'monitor_students';

export interface RbacStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const ACCOUNT_DIVISION_STORAGE_KEY = 'roundone_account_division_v1';
export const DEFAULT_COACH_NAME = 'Coach';

const ROLE_PERMISSIONS: Readonly<Record<UserRole, readonly Permission[]>> = {
  user: [
    'view_home',
    'browse_clubs',
    'join_club',
    'train_guided',
    'train_live_ai',
  ],
  student: [
    'view_home',
    'browse_clubs',
    'join_club',
    'view_club_videos',
    'train_guided',
    'train_live_ai',
  ],
  coach: [
    'access_coach_portal',
    'create_club',
    'manage_club_videos',
    'assign_student',
    'monitor_students',
    'browse_clubs',
  ],
};

export class RbacAccessError extends Error {
  readonly code = 'RBAC_FORBIDDEN';
  readonly role: UserRole;
  readonly permission: Permission;

  constructor(role: UserRole, permission: Permission) {
    super(`Access denied: role "${role}" lacks permission "${permission}".`);
    this.name = 'RbacAccessError';
    this.role = role;
    this.permission = permission;
  }
}

export function resolveEffectiveRole(
  division: AccountDivision,
  hasClubMembership: boolean,
): UserRole {
  if (division === 'coach') return 'coach';
  return hasClubMembership ? 'student' : 'user';
}

export function hasPermission(role: UserRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function assertPermission(role: UserRole, permission: Permission): void {
  if (!hasPermission(role, permission)) {
    throw new RbacAccessError(role, permission);
  }
}

export function getRoleLabel(role: UserRole): string {
  switch (role) {
    case 'coach':
      return 'Coach';
    case 'student':
      return 'Student';
    case 'user':
      return 'User';
  }
}

const COACH_ONLY_TABS: ReadonlySet<AppTab> = new Set<AppTab>([
  'coach',
  'coach_my_page',
  'coach_overview',
  'coach_club',
  'coach_clubs',
  'coach_videos',
  'coach_students',
  'coach_monitor',
  'coach_profile',
  'coach_earnings',
]);

export function isCoachPortalTab(tab: AppTab): boolean {
  return COACH_ONLY_TABS.has(tab);
}

export function canRoleAccessTab(role: UserRole, tab: AppTab): boolean {
  if (isCoachPortalTab(tab)) {
    return hasPermission(role, 'access_coach_portal');
  }
  return true;
}

const memoryStore = new Map<string, string>();

function getStorage(storage?: RbacStorageLike | null): RbacStorageLike {
  if (storage) return storage;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Fall back to memory storage
  }
  return {
    getItem: (k) => (memoryStore.has(k) ? (memoryStore.get(k) ?? null) : null),
    setItem: (k, v) => {
      memoryStore.set(k, v);
    },
  };
}

export function loadAccountDivision(storage?: RbacStorageLike | null): AccountDivision {
  const store = getStorage(storage);
  try {
    const saved = store.getItem(ACCOUNT_DIVISION_STORAGE_KEY);
    return saved === 'coach' ? 'coach' : 'boxer';
  } catch {
    return 'boxer';
  }
}

export function saveAccountDivision(
  division: AccountDivision,
  storage?: RbacStorageLike | null,
): AccountDivision {
  const clean: AccountDivision = division === 'coach' ? 'coach' : 'boxer';
  const store = getStorage(storage);
  try {
    store.setItem(ACCOUNT_DIVISION_STORAGE_KEY, clean);
  } catch {
    // ignore storage errors
  }
  return clean;
}
