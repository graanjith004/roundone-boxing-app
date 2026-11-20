export type GearMode = 'bare' | 'gloves';

export const USER_NAME_STORAGE_KEY = 'roundone_user_name_v1';
export const GEAR_MODE_STORAGE_KEY = 'roundone_gear_mode_v1';
export const DEFAULT_USER_NAME = 'Rajith';
export const DEFAULT_GEAR_MODE: GearMode = 'bare';

export interface ProfileStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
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
  return cleaned.length > 0 ? cleaned : DEFAULT_USER_NAME;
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
    store?.setItem(USER_NAME_STORAGE_KEY, clean);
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

/** Formats a personalized score callout such as "Rajith, you're scoring 80%!". */
export function formatPersonalScoreLine(name: string, score: number): string {
  const cleanName = sanitizeUserName(name);
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  return `${cleanName}, you're scoring ${clamped}%!`;
}
