import { describe, it, expect, beforeEach } from 'vitest';
import {
  AudioElementLike,
  AudioQueue,
  DEFAULT_VOICE_COACH,
  SpeechSynthesisLike,
  UtteranceLike,
  VOICE_COACH_STORAGE_KEY,
  classifyBrowserVoiceGender,
  loadVoiceCoach,
  pickBrowserVoice,
  resolveVoiceSrc,
  saveVoiceCoach,
  voiceAssetUrl,
  voiceFileForCue,
  voiceFileForDrillFrame,
  voiceFileForFix,
} from '../audioQueue';

class FakeAudio implements AudioElementLike {
  public paused = false;
  public playCalls = 0;
  private listeners = new Map<string, (() => void)[]>();
  public failPlayWithReject = false;

  constructor(public readonly src: string) {}

  addEventListener(type: string, listener: () => void): void {
    const arr = this.listeners.get(type) ?? [];
    arr.push(listener);
    this.listeners.set(type, arr);
  }

  play(): Promise<void> {
    this.playCalls++;
    if (this.failPlayWithReject) {
      return Promise.reject(new Error('404 Not Found'));
    }
    return Promise.resolve();
  }

  pause(): void {
    this.paused = true;
  }

  emit(type: string): void {
    const arr = this.listeners.get(type) ?? [];
    this.listeners.delete(type);
    arr.forEach((fn) => fn());
  }
}

class FakeUtterance implements UtteranceLike {
  lang = '';
  rate = 1;
  pitch = 1;
  voice: SpeechSynthesisVoice | null = null;
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;

  constructor(public readonly text: string) {}
}

function createFakeSynth(voices: { name: string; lang: string }[]) {
  const spoken: FakeUtterance[] = [];
  let cancelCount = 0;
  const synth: SpeechSynthesisLike = {
    cancel() {
      cancelCount++;
    },
    speak(u) {
      spoken.push(u as FakeUtterance);
    },
    getVoices() {
      return voices as unknown as SpeechSynthesisVoice[];
    },
  };
  return {
    synth,
    spoken,
    get cancelCount() {
      return cancelCount;
    },
  };
}

describe('voice coach persistence and URL helpers', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        localStorage: {
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => store.set(k, v),
          removeItem: (k: string) => store.delete(k),
        },
      },
    });
  });

  it('defaults to female and persists male/female selection on device', () => {
    expect(DEFAULT_VOICE_COACH).toBe('female');
    expect(loadVoiceCoach()).toBe('female');

    saveVoiceCoach('male');
    expect(loadVoiceCoach()).toBe('male');

    window.localStorage.setItem(VOICE_COACH_STORAGE_KEY, 'invalid-value');
    expect(loadVoiceCoach()).toBe('female');
  });

  it('builds voice folder paths for female and male coaches', () => {
    expect(voiceAssetUrl('sample.wav', 'female', '/')).toBe('/voice/female/sample.wav');
    expect(voiceAssetUrl('sample.wav', 'male', '/app/')).toBe('/app/voice/male/sample.wav');
    expect(resolveVoiceSrc({ src: '/drills/workout-day1/warmup.wav' }, 'male', '/')).toBe(
      '/voice/male/warmup.wav',
    );
    expect(voiceFileForDrillFrame(0, 'en')).toBe('voice-1.wav');
    expect(voiceFileForDrillFrame(2, 'ta')).toBe('voice-3-ta.wav');
    expect(voiceFileForFix('hands', 'en')).toBe('fix-hands.wav');
    expect(voiceFileForFix('cross_hip', 'ta')).toBe('fix-cross_hip-ta.wav');
    expect(voiceFileForCue('sample', 'en')).toBe('sample.wav');
    expect(voiceFileForCue('box', 'ta')).toBe('cue-box-ta.wav');
  });
});

describe('browser voice gender matching', () => {
  const sampleVoices = [
    { name: 'Google UK English Female', lang: 'en-GB' },
    { name: 'Google UK English Male', lang: 'en-GB' },
    { name: 'Microsoft Neerja Online (Natural)', lang: 'en-IN' },
    { name: 'Microsoft Prabhat Online (Natural)', lang: 'en-IN' },
    { name: 'Microsoft Pallavi Online (Natural)', lang: 'ta-IN' },
    { name: 'Microsoft Valluvar Online (Natural)', lang: 'ta-IN' },
  ];

  it('classifies female before male so "Female" is never misclassified as male', () => {
    expect(classifyBrowserVoiceGender('Google UK English Female')).toBe('female');
    expect(classifyBrowserVoiceGender('Google UK English Male')).toBe('male');
    expect(classifyBrowserVoiceGender('Microsoft Zira Desktop')).toBe('female');
    expect(classifyBrowserVoiceGender('Microsoft David Desktop')).toBe('male');
  });

  it('picks matching gender and prefers exact locale', () => {
    expect(pickBrowserVoice(sampleVoices, 'female', 'en-IN')?.name).toContain('Neerja');
    expect(pickBrowserVoice(sampleVoices, 'male', 'en-IN')?.name).toContain('Prabhat');
    expect(pickBrowserVoice(sampleVoices, 'female', 'ta-IN')?.name).toContain('Pallavi');
    expect(pickBrowserVoice(sampleVoices, 'male', 'ta-IN')?.name).toContain('Valluvar');
  });
});

describe('AudioQueue playback and fallback', () => {
  it('loads audio from the chosen voice folder and advances queued items', () => {
    const created: FakeAudio[] = [];
    const { synth, spoken } = createFakeSynth([]);

    const queue = new AudioQueue({
      voice: 'male',
      baseUrl: '/',
      createAudio: (src) => {
        const a = new FakeAudio(src);
        created.push(a);
        return a;
      },
      getSpeechSynthesis: () => synth,
      createUtterance: (text) => new FakeUtterance(text),
    });

    queue.unlock();
    queue.enqueue({ file: 'voice-1.wav', text: 'Guard' });
    queue.enqueue({ file: 'voice-2.wav', text: 'Jab' });

    expect(created).toHaveLength(1);
    expect(created[0].src).toBe('/voice/male/voice-1.wav');
    expect(spoken).toHaveLength(0);

    created[0].emit('ended');
    expect(created).toHaveLength(2);
    expect(created[1].src).toBe('/voice/male/voice-2.wav');

    // Switching voice applies to subsequent clips
    queue.setVoice('female');
    queue.playNow({ file: 'sample.wav', text: "Hands up, chin tucked. Let's box!" });
    expect(created[1].paused).toBe(true);
    expect(created[2].src).toBe('/voice/female/sample.wav');
  });

  it('falls back once to a matching browser voice when the WAV file is missing', async () => {
    const created: FakeAudio[] = [];
    const { synth, spoken } = createFakeSynth([
      { name: 'Microsoft Zira - English (United States)', lang: 'en-US' },
      { name: 'Microsoft David - English (United States)', lang: 'en-US' },
    ]);

    const queue = new AudioQueue({
      voice: 'male',
      baseUrl: '/',
      createAudio: (src) => {
        const a = new FakeAudio(src);
        a.failPlayWithReject = true;
        created.push(a);
        return a;
      },
      getSpeechSynthesis: () => synth,
      createUtterance: (text) => new FakeUtterance(text),
    });

    let ended = false;
    queue.playNow({
      file: 'missing.wav',
      text: 'Hands up!',
      locale: 'en-US',
      onEnd: () => {
        ended = true;
      },
    });

    // Both error event and rejected play() must trigger fallback only once
    created[0].emit('error');
    await Promise.resolve();

    expect(spoken).toHaveLength(1);
    expect(spoken[0].text).toBe('Hands up!');
    expect(spoken[0].voice?.name).toContain('David');
    expect(spoken[0].pitch).toBe(1.0);

    spoken[0].onend?.();
    expect(ended).toBe(true);
  });

  it('respects fault cooldown and mute toggle', () => {
    let nowMs = 10_000;
    const created: FakeAudio[] = [];
    const queue = new AudioQueue({
      voice: 'female',
      baseUrl: '/',
      faultCooldownMs: 4000,
      now: () => nowMs,
      createAudio: (src) => {
        const a = new FakeAudio(src);
        created.push(a);
        return a;
      },
      getSpeechSynthesis: () => null,
    });

    queue.unlock();
    queue.enqueue({ file: 'fix-hands.wav', text: 'Hands up!', kind: 'fault' });
    created[0].emit('ended');
    nowMs += 1500;
    expect(queue.enqueue({ file: 'fix-chin.wav', text: 'Chin down!', kind: 'fault' })).toBe(false);
    expect(created).toHaveLength(1); // throttled by 4s cooldown

    // Regular (non-fault) cues are not blocked by the fault cooldown
    expect(queue.enqueue({ file: 'ten-seconds.wav', text: '10 seconds left!', kind: 'cue' })).toBe(true);
    expect(created).toHaveLength(2);
    created[1].emit('ended');

    nowMs += 3000;
    expect(queue.enqueue({ file: 'fix-chin.wav', text: 'Chin down!', kind: 'fault' })).toBe(true);
    expect(created).toHaveLength(3);

    expect(queue.toggleMute()).toBe(true);
    expect(created[2].paused).toBe(true);
    expect(queue.enqueue({ file: 'cue-box.wav', text: 'Box!', kind: 'cue' })).toBe(false);
    expect(created).toHaveLength(3); // muted

    expect(queue.toggleMute()).toBe(false);
    expect(queue.enqueue({ file: 'great-work.wav', text: 'Great work!', kind: 'cue' })).toBe(true);
    expect(created).toHaveLength(4);
  });

  it('starts playing only after a user tap unlocks the queue', () => {
    const created: FakeAudio[] = [];
    const { synth, spoken } = createFakeSynth([]);
    const queue = new AudioQueue({
      voice: 'female',
      baseUrl: '/',
      createAudio: (src) => {
        const a = new FakeAudio(src);
        created.push(a);
        return a;
      },
      getSpeechSynthesis: () => synth,
      createUtterance: (text) => new FakeUtterance(text),
    });

    expect(queue.isUnlocked()).toBe(false);
    expect(queue.enqueue({ file: 'warmup.wav', text: 'Warm-up' })).toBe(false);
    expect(created).toHaveLength(0);
    expect(spoken).toHaveLength(0);

    queue.unlock();
    expect(queue.isUnlocked()).toBe(true);
    expect(queue.enqueue({ file: 'warmup.wav', text: 'Warm-up' })).toBe(true);
    expect(created).toHaveLength(1);
    expect(created[0].src).toBe('/voice/female/warmup.wav');
  });
});
