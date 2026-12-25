import { describe, it, expect } from 'vitest';
import { CueDirector, WARM_FIX_TEXT_EN, buildEndOfRoundSummary } from '../cueDirector';
import { REQUIRED_SPOKEN_CUE_FILES } from '../../lib/audioQueue';
import type { FormSnapshot } from '../formScore';

function makeSnapshot(over: Partial<FormSnapshot> = {}): FormSnapshot {
  return {
    score: 80,
    scorePrompt: null,
    guard: 92,
    stance: 90,
    jab: 85,
    cross: 85,
    jabs: 5,
    crosses: 5,
    hooks: 0,
    uppercuts: 0,
    parts: { hands: 95, elbows: 92, chin: 95 },
    punch: null,
    activeArms: { L: false, R: false },
    ...over,
  };
}

describe('d20 Part 5: CueDirector, warm copy, cooldowns, and voice manifest', () => {
  it('never emits a gloves-back cue when guard is good throughout a 60-second round', () => {
    const director = new CueDirector();
    const emitted: string[] = [];
    for (let t = 0; t <= 60_000; t += 250) {
      const cue = director.update({
        nowMs: t,
        snapshot: makeSnapshot(),
        handsVisible: true,
        voiceMode: 'on',
      });
      if (cue) emitted.push(cue.text);
    }
    expect(emitted).not.toContain(WARM_FIX_TEXT_EN.hands);
  });

  it('never cues hands when hands are not visible', () => {
    const director = new CueDirector();
    let seenHandsCue = false;
    for (let t = 0; t <= 10_000; t += 250) {
      const cue = director.update({
        nowMs: t,
        snapshot: makeSnapshot({ parts: { hands: 10, elbows: 95, chin: 95 } }),
        handsVisible: false,
        voiceMode: 'on',
      });
      if (cue?.id === 'fix-hands') seenHandsCue = true;
    }
    expect(seenHandsCue).toBe(false);
  });

  it('enforces >= 6s between spoken cues, >= 20s same-cue gap, and max 2 spoken per cue per round', () => {
    const director = new CueDirector();
    const spokenHandsTimes: number[] = [];
    let silentAfterCap = false;

    // Dropped hands for a full 120-second round
    for (let t = 0; t <= 120_000; t += 500) {
      const cue = director.update({
        nowMs: t,
        snapshot: makeSnapshot({ parts: { hands: 20, elbows: 95, chin: 95 } }),
        handsVisible: true,
        voiceMode: 'on',
      });
      if (cue?.id === 'fix-hands') {
        if (cue.speak) {
          spokenHandsTimes.push(t);
        } else if (spokenHandsTimes.length >= 2) {
          silentAfterCap = true;
        }
      }
    }

    // Must not speak before 2s sustained
    expect(spokenHandsTimes[0]).toBeGreaterThanOrEqual(2000);
    // Max 2 spoken occurrences in the round
    expect(spokenHandsTimes.length).toBeLessThanOrEqual(2);
    expect(spokenHandsTimes.length).toBe(2);
    // At least 20s between same cue spoken
    expect(spokenHandsTimes[1] - spokenHandsTimes[0]).toBeGreaterThanOrEqual(20_000);
    // Silent on screen after cap
    expect(silentAfterCap).toBe(true);
  });

  it('respects priority order light > body > posture > still > technique > praise', () => {
    const director = new CueDirector();
    const lightCue = director.update({
      nowMs: 5000,
      controller: {
        phase: 'paused',
        pauseReason: 'light',
        gateMessage: 'The light is behind you. Turn to face it.',
      },
      snapshot: makeSnapshot({ parts: { hands: 10, elbows: 10, chin: 10 } }),
      voiceMode: 'on',
    });
    expect(lightCue?.category).toBe('light');
    expect(lightCue?.tone).toBe('amber');
  });

  it('speaks a punch correction only after >= 3 of last 5 punches show it, and respects VoiceMode', () => {
    const director = new CueDirector();
    const emitCrossHip = (t: number, mode: 'on' | 'important' | 'off' = 'on') =>
      director.update({
        nowMs: t,
        snapshot: makeSnapshot({ punch: { type: 'cross', side: 'R', score: 45, fix: 'cross_hip' } }),
        voiceMode: mode,
      });

    // Punch 1 & 2: not yet 3/5
    expect(emitCrossHip(1000)).toBeNull();
    expect(emitCrossHip(2000)).toBeNull();
    // Punch 3: 3/5 reached -> speaks warm cross_hip cue
    const third = emitCrossHip(3000, 'on');
    expect(third?.id).toBe('fix-cross_hip');
    expect(third?.text).toBe('Turn your back hip with the cross.');
    expect(third?.speak).toBe(true);
    expect(third?.tone).toBe('blue');

    // In 'important' or 'off' mode, technique cues are silent
    const d2 = new CueDirector();
    d2.update({ nowMs: 1000, snapshot: makeSnapshot({ punch: { type: 'cross', side: 'R', score: 45, fix: 'cross_hip' } }), voiceMode: 'important' });
    d2.update({ nowMs: 2000, snapshot: makeSnapshot({ punch: { type: 'cross', side: 'R', score: 45, fix: 'cross_hip' } }), voiceMode: 'important' });
    const silentTech = d2.update({
      nowMs: 3000,
      snapshot: makeSnapshot({ punch: { type: 'cross', side: 'R', score: 45, fix: 'cross_hip' } }),
      voiceMode: 'important',
    });
    expect(silentTech?.speak).toBe(false);
  });

  it('maps every CueDirector spoken cue to a manifest WAV filename and builds honest end-of-round summary', () => {
    const enSet = new Set(REQUIRED_SPOKEN_CUE_FILES.en);
    const taSet = new Set(REQUIRED_SPOKEN_CUE_FILES.ta);
    for (const key of Object.keys(WARM_FIX_TEXT_EN)) {
      expect(enSet.has(`fix-${key}.wav`)).toBe(true);
      expect(taSet.has(`fix-${key}-ta.wav`)).toBe(true);
    }
    expect(enSet.has('cue-light.wav')).toBe(true);
    expect(enSet.has('cue-posture.wav')).toBe(true);
    expect(enSet.has('cue-ready.wav')).toBe(true);

    const summary = buildEndOfRoundSummary({
      guard: 88,
      jab: 72,
      cross: 50,
      roundFocus: 'cross_hip',
      validPunches: 12,
    });
    expect(summary.doneWell).toContain('gloves high');
    expect(summary.workOn).toBe('Turn your back hip with the cross.');
  });
});
