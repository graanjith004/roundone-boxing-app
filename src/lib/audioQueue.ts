/**
 * Voice coach setting + audio playback queue for RoundOne AI.
 *
 * - Loads pre-generated Gemini TTS WAV files from `public/voice/<female|male>/`.
 * - Falls back to a matching female/male browser SpeechSynthesis voice if a file
 *   is missing or fails to play.
 * - Persists the chosen voice coach on the device via localStorage (default: female).
 */
import type { FixKey } from '../live/formScore';
import type { Language } from './i18n';

export type VoiceCoach = 'female' | 'male';
export type VoiceMode = 'on' | 'important' | 'off';

export const DEFAULT_VOICE_COACH: VoiceCoach = 'female';
export const DEFAULT_VOICE_MODE: VoiceMode = 'on';
export const VOICE_COACH_STORAGE_KEY = 'roundone_voice_coach';
export const VOICE_MODE_STORAGE_KEY = 'roundone_voice_mode';

/** Calmer, warm prebuilt Gemini TTS voices used by scripts/generate-voice.ts (d20). */
export const GEMINI_TTS_VOICES: Record<VoiceCoach, { name: string; trait: string }> = {
  female: { name: 'Aoede', trait: 'Calm & Warm' },
  male: { name: 'Charon', trait: 'Calm & Steady' },
};

export const VOICE_SAMPLE_TEXT: Record<Language, string> = {
  en: 'Gloves by your cheeks, chin tucked. Ready when you are.',
  // TODO(ta-review): review warm Tamil sample line
  ta: 'கையுறைகள் கன்னங்களுக்கு அருகே, தாடை கீழே. நீங்கள் தயாரானதும் தொடங்கலாம்.',
};

/** All spoken cue WAV filenames expected in public/voice/<female|male>/ for d20. */
export const REQUIRED_SPOKEN_CUE_FILES: Record<Language, readonly string[]> = {
  en: [
    'sample.wav',
    'cue-box.wav',
    'cue-time.wav',
    'cue-calibrating.wav',
    'cue-step-back.wav',
    'cue-come-closer.wav',
    'cue-step-inside.wav',
    'cue-light.wav',
    'cue-posture.wav',
    'cue-ready.wav',
    'cue-nice-fix.wav',
    'cue-good-punch.wav',
    'fix-hands.wav',
    'fix-elbows.wav',
    'fix-chin.wav',
    'fix-stance.wav',
    'fix-jab_reach.wav',
    'fix-jab_guard.wav',
    'fix-jab_elbow.wav',
    'fix-cross_reach.wav',
    'fix-cross_hip.wav',
    'fix-cross_guard.wav',
    'fix-guard_return.wav',
  ],
  ta: [
    'sample-ta.wav',
    'cue-box-ta.wav',
    'cue-time-ta.wav',
    'cue-calibrating-ta.wav',
    'cue-step-back-ta.wav',
    'cue-come-closer-ta.wav',
    'cue-step-inside-ta.wav',
    'cue-light-ta.wav',
    'cue-posture-ta.wav',
    'cue-ready-ta.wav',
    'cue-nice-fix-ta.wav',
    'cue-good-punch-ta.wav',
    'fix-hands-ta.wav',
    'fix-elbows-ta.wav',
    'fix-chin-ta.wav',
    'fix-stance-ta.wav',
    'fix-jab_reach-ta.wav',
    'fix-jab_guard-ta.wav',
    'fix-jab_elbow-ta.wav',
    'fix-cross_reach-ta.wav',
    'fix-cross_hip-ta.wav',
    'fix-cross_guard-ta.wav',
    'fix-guard_return-ta.wav',
  ],
};

export function loadVoiceMode(): VoiceMode {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = window.localStorage.getItem(VOICE_MODE_STORAGE_KEY);
      if (saved === 'on' || saved === 'important' || saved === 'off') return saved;
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_VOICE_MODE;
}

export function saveVoiceMode(mode: VoiceMode): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(VOICE_MODE_STORAGE_KEY, mode);
    }
  } catch {
    // ignore storage errors
  }
}

export type LiveCueKey =
  | 'sample'
  | 'box'
  | 'time'
  | 'calibrating'
  | 'step_back'
  | 'come_closer'
  | 'step_inside';

const CUE_FILE_PREFIX: Record<LiveCueKey, string> = {
  sample: 'sample',
  box: 'cue-box',
  time: 'cue-time',
  calibrating: 'cue-calibrating',
  step_back: 'cue-step-back',
  come_closer: 'cue-come-closer',
  step_inside: 'cue-step-inside',
};

export function loadVoiceCoach(): VoiceCoach {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = window.localStorage.getItem(VOICE_COACH_STORAGE_KEY);
      if (saved === 'female' || saved === 'male') return saved;
    }
  } catch {
    // ignore storage errors (e.g. private browsing restrictions)
  }
  return DEFAULT_VOICE_COACH;
}

export function saveVoiceCoach(voice: VoiceCoach): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(VOICE_COACH_STORAGE_KEY, voice);
    }
  } catch {
    // ignore storage errors
  }
}

export function getBaseUrl(): string {
  const raw = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
  return raw.replace(/\/?$/, '/');
}

export function voiceAssetUrl(file: string, voice: VoiceCoach, baseUrl = getBaseUrl()): string {
  const normalizedBase = baseUrl.replace(/\/?$/, '/');
  const cleanFile = file.replace(/^\/+/, '');
  return `${normalizedBase}voice/${voice}/${cleanFile}`;
}

/**
 * Resolves either a relative filename (`voice-1.wav`) or a legacy asset path
 * (`drills/workout-day1/warmup.wav`) into the active `public/voice/<gender>/` URL.
 */
export function resolveVoiceSrc(
  item: Pick<AudioQueueItem, 'file' | 'src'>,
  voice: VoiceCoach,
  baseUrl = getBaseUrl(),
): string | null {
  if (item.file) {
    return voiceAssetUrl(item.file, voice, baseUrl);
  }
  if (item.src) {
    const trimmed = item.src.split('?')[0].split('#')[0];
    const parts = trimmed.split('/').filter(Boolean);
    const basename = parts[parts.length - 1];
    if (basename) {
      return voiceAssetUrl(basename, voice, baseUrl);
    }
  }
  return null;
}

export function voiceFileForDrillFrame(index: number, lang: Language = 'en'): string {
  const suffix = lang === 'ta' ? '-ta' : '';
  return `voice-${index + 1}${suffix}.wav`;
}

export function voiceFileForFix(key: FixKey, lang: Language = 'en'): string {
  const suffix = lang === 'ta' ? '-ta' : '';
  return `fix-${key}${suffix}.wav`;
}

export function voiceFileForCue(cue: LiveCueKey, lang: Language = 'en'): string {
  const suffix = lang === 'ta' ? '-ta' : '';
  return `${CUE_FILE_PREFIX[cue]}${suffix}.wav`;
}

/* ---------- Browser SpeechSynthesis voice gender matching ---------- */

const FEMALE_VOICE_RE =
  /\b(female|samantha|victoria|karen|moira|tessa|fiona|veena|zira|aria|jenny|sara|heera|neerja|pallavi|kalpana|susan|hazel|linda|catherine|allison|ava|sonia|libby|natasha|clara|emily|joanna|salli|kendra|kimberly|ivy|amy|emma|olivia|shruti|swara|aditi|raveena|woman|girl)\b/i;

const MALE_VOICE_RE =
  /\b(male|david|mark|george|daniel|alex|fred|tom|oliver|rishi|ravi|prabhat|valluvar|guy|christopher|eric|ryan|aaron|arthur|james|william|andrew|brian|matthew|justin|joey|stephen|madhur|hemant|sean|richard|liam|connor|davis|tony|man|boy)\b/i;

export interface VoiceLike {
  name: string;
  lang: string;
}

export function classifyBrowserVoiceGender(name: string): VoiceCoach | 'unknown' {
  // Check female first so "female" is never accidentally matched as "male".
  if (FEMALE_VOICE_RE.test(name)) return 'female';
  if (MALE_VOICE_RE.test(name)) return 'male';
  return 'unknown';
}

export function pickBrowserVoice<T extends VoiceLike>(
  voices: readonly T[],
  coach: VoiceCoach,
  locale = 'en-IN',
): T | null {
  if (voices.length === 0) return null;

  const targetLocale = locale.toLowerCase();
  const targetLang = targetLocale.split('-')[0];

  const sameLang = voices.filter((v) => v.lang.toLowerCase().split('-')[0] === targetLang);
  const rankExactLocale = (list: T[]): T[] =>
    [...list].sort((a, b) => {
      const aExact = a.lang.toLowerCase() === targetLocale ? 0 : 1;
      const bExact = b.lang.toLowerCase() === targetLocale ? 0 : 1;
      return aExact - bExact;
    });

  // 1. Same language + matching gender
  const sameLangMatched = rankExactLocale(
    sameLang.filter((v) => classifyBrowserVoiceGender(v.name) === coach),
  );
  if (sameLangMatched.length > 0) return sameLangMatched[0];

  // 2. Same language + neutral/unknown gender (prefer over opposite gender)
  const sameLangUnknown = rankExactLocale(
    sameLang.filter((v) => classifyBrowserVoiceGender(v.name) === 'unknown'),
  );
  if (sameLangUnknown.length > 0) return sameLangUnknown[0];

  // 3. Any language with matching gender when no same-language voice exists (or for English)
  if (sameLang.length === 0 || targetLang === 'en') {
    const anyMatched = voices.filter((v) => classifyBrowserVoiceGender(v.name) === coach);
    if (anyMatched.length > 0) return anyMatched[0];
  }

  // 4. Any voice in the same language (e.g. Tamil with only one system voice)
  if (sameLang.length > 0) return rankExactLocale(sameLang)[0];

  return null;
}

/* ---------- AudioQueue ---------- */

export interface AudioElementLike {
  play(): Promise<void> | void;
  pause(): void;
  addEventListener(type: string, listener: () => void, options?: { once?: boolean }): void;
  removeEventListener?(type: string, listener: () => void): void;
}

export interface UtteranceLike {
  lang: string;
  rate: number;
  pitch: number;
  voice: SpeechSynthesisVoice | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
}

export interface SpeechSynthesisLike {
  cancel(): void;
  speak(utterance: UtteranceLike): void;
  getVoices(): SpeechSynthesisVoice[];
}

export interface AudioQueueDeps {
  baseUrl?: string;
  createAudio?: (src: string) => AudioElementLike;
  getSpeechSynthesis?: () => SpeechSynthesisLike | null;
  createUtterance?: (text: string) => UtteranceLike;
  now?: () => number;
}

export interface AudioQueueItem {
  /** Relative filename inside public/voice/<female|male>/, e.g. 'voice-1.wav'. */
  file?: string;
  /** Optional audio path whose basename is resolved inside public/voice/<female|male>/. */
  src?: string;
  /** Spoken text used by the browser-voice fallback when the WAV file is missing. */
  text: string;
  /** Clip category: 'fault' clips respect faultCooldownMs. */
  kind?: 'cue' | 'fault';
  /** BCP-47 locale for browser SpeechSynthesis fallback (e.g. 'en-IN', 'ta-IN'). */
  locale?: string;
  /** Alias for locale (used by WorkoutScreen). */
  lang?: string;
  /** SpeechSynthesis fallback rate (default 1.05). */
  rate?: number;
  /** Override the queue's active voice coach for this single item. */
  voice?: VoiceCoach;
  /** Optional callback fired when playback finishes or fails completely. */
  onEnd?: () => void;
}

export interface AudioQueueOptions extends AudioQueueDeps {
  /** Fixed voice coach override; when omitted, reads the saved device preference dynamically. */
  voice?: VoiceCoach;
  /** Minimum interval between 'fault' clips in ms (default 4000). */
  faultCooldownMs?: number;
  /** Fired whenever a clip begins playing. */
  onClipStart?: (clip: AudioQueueItem) => void;
}

export class AudioQueue {
  private voiceOverride: VoiceCoach | null;
  private queue: AudioQueueItem[] = [];
  private activeAudio: AudioElementLike | null = null;
  private isPlaying = false;
  private unlocked = false;
  private muted = false;
  private token = 0;
  private lastFaultMs = -Infinity;
  private readonly faultCooldownMs: number;
  private readonly onClipStart?: (clip: AudioQueueItem) => void;
  private readonly deps: AudioQueueDeps;

  constructor(options: AudioQueueOptions = {}) {
    this.voiceOverride = options.voice ?? null;
    this.faultCooldownMs = options.faultCooldownMs ?? 4000;
    this.onClipStart = options.onClipStart;
    this.deps = {
      baseUrl: options.baseUrl,
      createAudio: options.createAudio,
      getSpeechSynthesis: options.getSpeechSynthesis,
      createUtterance: options.createUtterance,
      now: options.now,
    };
  }

  getVoice(): VoiceCoach {
    return this.voiceOverride ?? loadVoiceCoach();
  }

  setVoice(voice: VoiceCoach): void {
    this.voiceOverride = voice;
  }

  isUnlocked(): boolean {
    return this.unlocked;
  }

  isActive(): boolean {
    return this.isPlaying;
  }

  getQueueLength(): number {
    return this.queue.length;
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) this.stop();
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  /** Marks audio unlocked on a user tap gesture (primes SpeechSynthesis voice list). */
  unlock(): void {
    this.unlocked = true;
    const synth = this.resolveSpeechSynthesis();
    if (synth?.getVoices) {
      try {
        synth.getVoices();
      } catch {
        // ignore
      }
    }
  }

  reset(): void {
    this.stop();
    this.lastFaultMs = -Infinity;
  }

  /**
   * Queue a voice clip for serialized (non-overlapping) playback.
   * Returns true if accepted, or false if locked (no tap yet), muted, or fault-throttled.
   */
  enqueue(item: AudioQueueItem): boolean {
    if (!this.unlocked || this.muted) {
      item.onEnd?.();
      return false;
    }
    if (item.kind === 'fault') {
      const nowMs = this.deps.now ? this.deps.now() : Date.now();
      if (nowMs - this.lastFaultMs < this.faultCooldownMs) {
        item.onEnd?.();
        return false;
      }
      this.lastFaultMs = nowMs;
    }
    this.queue.push(item);
    if (!this.isPlaying) {
      this.playNext();
    }
    return true;
  }

  playNow(item: AudioQueueItem): boolean {
    this.unlock();
    if (this.muted) {
      item.onEnd?.();
      return false;
    }
    this.stop();
    return this.enqueue(item);
  }

  stop(): void {
    this.token++;
    this.queue = [];
    this.isPlaying = false;
    if (this.activeAudio) {
      try {
        this.activeAudio.pause();
      } catch {
        // ignore audio stop errors
      }
      this.activeAudio = null;
    }
    const synth = this.resolveSpeechSynthesis();
    if (synth) {
      try {
        synth.cancel();
      } catch {
        // ignore speech cancel errors
      }
    }
  }

  private resolveSpeechSynthesis(): SpeechSynthesisLike | null {
    if (this.deps.getSpeechSynthesis) return this.deps.getSpeechSynthesis();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      return window.speechSynthesis as unknown as SpeechSynthesisLike;
    }
    return null;
  }

  private createAudioElement(src: string): AudioElementLike | null {
    if (this.deps.createAudio) return this.deps.createAudio(src);
    if (typeof Audio !== 'undefined') return new Audio(src) as unknown as AudioElementLike;
    return null;
  }

  private createUtterance(text: string): UtteranceLike | null {
    if (this.deps.createUtterance) return this.deps.createUtterance(text);
    if (typeof SpeechSynthesisUtterance !== 'undefined') {
      return new SpeechSynthesisUtterance(text) as unknown as UtteranceLike;
    }
    return null;
  }

  private playNext(): void {
    const item = this.queue.shift();
    if (!item) {
      this.isPlaying = false;
      this.activeAudio = null;
      return;
    }

    this.isPlaying = true;
    const myToken = ++this.token;
    const coach = item.voice ?? this.getVoice();
    this.onClipStart?.(item);

    const finishItem = () => {
      if (this.token !== myToken) return;
      this.activeAudio = null;
      item.onEnd?.();
      this.playNext();
    };

    const runBrowserFallback = () => {
      if (this.token !== myToken) return;
      this.activeAudio = null;
      this.speakFallback(item, coach, finishItem);
    };

    const resolvedSrc = resolveVoiceSrc(item, coach, this.deps.baseUrl);
    if (resolvedSrc) {
      const audio = this.createAudioElement(resolvedSrc);
      if (audio) {
        this.activeAudio = audio;
        let settled = false;
        const onFallbackOnce = () => {
          if (settled || this.token !== myToken) return;
          settled = true;
          runBrowserFallback();
        };
        const onEndedOnce = () => {
          if (settled || this.token !== myToken) return;
          settled = true;
          finishItem();
        };

        audio.addEventListener('ended', onEndedOnce, { once: true });
        audio.addEventListener('error', onFallbackOnce, { once: true });
        try {
          const maybePromise = audio.play();
          if (maybePromise && typeof maybePromise.catch === 'function') {
            maybePromise.catch(() => onFallbackOnce());
          }
        } catch {
          onFallbackOnce();
        }
        return;
      }
    }

    runBrowserFallback();
  }

  private speakFallback(item: AudioQueueItem, coach: VoiceCoach, onDone: () => void): void {
    const synth = this.resolveSpeechSynthesis();
    const utterance = this.createUtterance(item.text);
    if (!synth || !utterance) {
      onDone();
      return;
    }

    try {
      const locale = item.locale ?? item.lang ?? 'en-IN';
      const voices = synth.getVoices ? synth.getVoices() : [];
      const matched = pickBrowserVoice(voices, coach, locale);

      utterance.lang = matched?.lang || locale;
      utterance.rate = item.rate ?? 1.05;
      if (matched) {
        utterance.voice = matched;
        const matchedGender = classifyBrowserVoiceGender(matched.name);
        utterance.pitch = matchedGender === coach ? 1.0 : coach === 'male' ? 0.88 : 1.08;
      } else {
        utterance.pitch = coach === 'male' ? 0.88 : 1.08;
      }

      let done = false;
      const finishOnce = () => {
        if (done) return;
        done = true;
        onDone();
      };
      utterance.onend = finishOnce;
      utterance.onerror = finishOnce;

      synth.cancel();
      synth.speak(utterance);
    } catch {
      onDone();
    }
  }
}

/** Shared app-wide voice coach audio queue. */
export const audioQueue = new AudioQueue();
