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

export const DEFAULT_VOICE_COACH: VoiceCoach = 'female';
export const VOICE_COACH_STORAGE_KEY = 'roundone_voice_coach';

/** Prebuilt Gemini TTS studio voices used by scripts/generate-voice.ts. */
export const GEMINI_TTS_VOICES: Record<VoiceCoach, { name: string; trait: string }> = {
  female: { name: 'Kore', trait: 'Firm' },
  male: { name: 'Fenrir', trait: 'Excitable' },
};

export const VOICE_SAMPLE_TEXT: Record<Language, string> = {
  en: "Hands up, chin tucked. Let's box!",
  ta: 'கைகளை மேலே வை, தாடை கீழே. குத்துச்சண்டை தொடங்கலாம்!',
};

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
}

export interface AudioQueueItem {
  /** Relative filename inside public/voice/<female|male>/, e.g. 'voice-1.wav'. */
  file?: string;
  /** Spoken text used by the browser-voice fallback when the WAV file is missing. */
  text: string;
  /** BCP-47 locale for browser SpeechSynthesis fallback (e.g. 'en-IN', 'ta-IN'). */
  locale?: string;
  /** SpeechSynthesis fallback rate (default 1.05). */
  rate?: number;
  /** Override the queue's active voice coach for this single item. */
  voice?: VoiceCoach;
  /** Optional callback fired when playback finishes or fails completely. */
  onEnd?: () => void;
}

export class AudioQueue {
  private voice: VoiceCoach;
  private queue: AudioQueueItem[] = [];
  private activeAudio: AudioElementLike | null = null;
  private isPlaying = false;
  private token = 0;
  private readonly deps: AudioQueueDeps;

  constructor(initialVoice: VoiceCoach = loadVoiceCoach(), deps: AudioQueueDeps = {}) {
    this.voice = initialVoice;
    this.deps = deps;
  }

  getVoice(): VoiceCoach {
    return this.voice;
  }

  setVoice(voice: VoiceCoach): void {
    this.voice = voice;
  }

  enqueue(item: AudioQueueItem): void {
    this.queue.push(item);
    if (!this.isPlaying) {
      this.playNext();
    }
  }

  playNow(item: AudioQueueItem): void {
    this.stop();
    this.enqueue(item);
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
    const coach = item.voice ?? this.voice;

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

    if (item.file) {
      const src = voiceAssetUrl(item.file, coach, this.deps.baseUrl);
      const audio = this.createAudioElement(src);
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
      const locale = item.locale ?? 'en-IN';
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
export const audioQueue = new AudioQueue(loadVoiceCoach());
