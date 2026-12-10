export const COACH_SOUND_STORAGE_KEY = 'roundone.coachSound';

export type CoachSoundPreference = 'on' | 'off';

export interface SoundStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const memoryStore = new Map<string, string>();

const memoryStorage: SoundStorageLike = {
  getItem: (key) => (memoryStore.has(key) ? (memoryStore.get(key) ?? null) : null),
  setItem: (key, value) => {
    memoryStore.set(key, value);
  },
};

export function clearCoachSoundMemoryFallback(): void {
  memoryStore.clear();
}

function getStorage(storage?: SoundStorageLike | null): SoundStorageLike {
  if (storage) return storage;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Fall back to in-memory storage when localStorage is unavailable
  }
  return memoryStorage;
}

export function loadCoachSoundPreference(storage?: SoundStorageLike | null): CoachSoundPreference | null {
  const store = getStorage(storage);
  try {
    const raw = store.getItem(COACH_SOUND_STORAGE_KEY);
    if (raw === 'on' || raw === 'off') return raw;
    return null;
  } catch {
    return null;
  }
}

export function saveCoachSoundPreference(
  pref: CoachSoundPreference,
  storage?: SoundStorageLike | null,
): CoachSoundPreference {
  const clean: CoachSoundPreference = pref === 'off' ? 'off' : 'on';
  const store = getStorage(storage);
  try {
    store.setItem(COACH_SOUND_STORAGE_KEY, clean);
  } catch {
    memoryStorage.setItem(COACH_SOUND_STORAGE_KEY, clean);
  }
  return clean;
}

/**
 * First tap on Play or Next automatically unmutes unless the user has explicitly
 * chosen to keep coach clip sound off.
 */
export function shouldAutoUnmuteOnFirstTap(pref: CoachSoundPreference | null): boolean {
  return pref !== 'off';
}

interface PitchPreservingMediaElement extends HTMLMediaElement {
  mozPreservesPitch?: boolean;
  webkitPreservesPitch?: boolean;
}

/** Ensures pitch stays natural when playing coach clips in 0.5x slow motion. */
export function applyPreservesPitch(el: HTMLMediaElement | null | undefined, enabled = true): void {
  if (!el) return;
  const media = el as PitchPreservingMediaElement;
  try {
    media.preservesPitch = enabled;
  } catch {
    // ignore read-only environments
  }
  try {
    media.mozPreservesPitch = enabled;
  } catch {
    // ignore
  }
  try {
    media.webkitPreservesPitch = enabled;
  } catch {
    // ignore
  }
}
