export type GearMode = 'bare' | 'gloves';

export const USER_NAME_STORAGE_KEY = 'roundone_user_name_v1';
export const GEAR_MODE_STORAGE_KEY = 'roundone_gear_mode_v1';
export const DEFAULT_USER_NAME = '';
export const DEFAULT_GEAR_MODE: GearMode = 'bare';

export interface ProfileStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

function getStorage(storage?: ProfileStorageLike | null): ProfileStorageLike | null {
  if (storage) return storage;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

/** Sanitizes a display name to plain text (no HTML tags, max 40 chars). */
export function sanitizeUserName(raw: string | null | undefined): string {
  if (!raw) return DEFAULT_USER_NAME;
  const cleaned = raw.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
  return cleaned;
}

/** Extracts a friendly first name, or empty string if none is set. */
export function getFirstName(raw: string | null | undefined): string {
  const clean = sanitizeUserName(raw);
  if (!clean) return '';
  return clean.split(' ')[0] ?? '';
}

/** Formats the home greeting using the first name, or "Hi there!" when missing. */
export function formatGreeting(raw: string | null | undefined): string {
  const first = getFirstName(raw);
  return first ? `Hi ${first}!` : 'Hi there!';
}

export function loadUserName(storage?: ProfileStorageLike | null): string {
  const store = getStorage(storage);
  try {
    const saved = store?.getItem(USER_NAME_STORAGE_KEY);
    return sanitizeUserName(saved);
  } catch {
    return DEFAULT_USER_NAME;
  }
}

export function saveUserName(name: string, storage?: ProfileStorageLike | null): string {
  const clean = sanitizeUserName(name);
  const store = getStorage(storage);
  try {
    if (clean) {
      store?.setItem(USER_NAME_STORAGE_KEY, clean);
    } else if (store?.removeItem) {
      store.removeItem(USER_NAME_STORAGE_KEY);
    } else {
      store?.setItem(USER_NAME_STORAGE_KEY, '');
    }
  } catch {
    // Ignore storage errors
  }
  return clean;
}

export function loadGearMode(storage?: ProfileStorageLike | null): GearMode {
  const store = getStorage(storage);
  try {
    const saved = store?.getItem(GEAR_MODE_STORAGE_KEY);
    return saved === 'gloves' ? 'gloves' : DEFAULT_GEAR_MODE;
  } catch {
    return DEFAULT_GEAR_MODE;
  }
}

export function saveGearMode(mode: GearMode, storage?: ProfileStorageLike | null): GearMode {
  const clean: GearMode = mode === 'gloves' ? 'gloves' : 'bare';
  const store = getStorage(storage);
  try {
    store?.setItem(GEAR_MODE_STORAGE_KEY, clean);
  } catch {
    // Ignore storage errors
  }
  return clean;
}

/** Maps a drill folder to either the bare-hand (default) or gloved image set consistently. */
export function resolveDrillIdForGear(drillId: string, gearMode: GearMode = DEFAULT_GEAR_MODE): string {
  if (gearMode === 'gloves' && drillId === 'jab-cross') {
    return 'jab-cross-gloves';
  }
  return drillId;
}

const PLACEHOLDER_NAME_PATTERNS = [
  /^precise\s+woodpecker$/i,
  /^(guest|boxer|user|anonymous|player|student|demo)(\s+\d+)?$/i,
  /^(swift|calm|brave|sharp|iron|quick|silent|precise|steady|bright)\s+(woodpecker|falcon|tiger|eagle|wolf|hawk|fox|bear|lion|panther|otter|badger)$/i,
];

/** Returns true if a display name looks like an auto-generated placeholder rather than a real name. */
export function isPlaceholderUserName(raw: string | null | undefined): boolean {
  const clean = sanitizeUserName(raw);
  if (!clean) return true;
  return PLACEHOLDER_NAME_PATTERNS.some((re) => re.test(clean));
}

/**
 * Formats a personalized score callout using the user's real first name (never placeholders).
 * When `score` is null (< 5 valid punches), returns the honest prompt instead of a number.
 */
export function formatPersonalScoreLine(name: string, score: number | null): string {
  if (score === null) {
    return 'Throw 5 clean punches to get a score';
  }
  const firstName = isPlaceholderUserName(name) ? '' : getFirstName(name);
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  return firstName ? `${firstName}, ${clamped}%` : `${clamped}%`;
}
