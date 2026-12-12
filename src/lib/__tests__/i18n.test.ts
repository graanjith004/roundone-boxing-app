import { describe, it, expect } from 'vitest';
import {
  FIX_SPEECH,
  PROGRAMS_COPY,
  SKIP_SHEET_COPY,
  UI_COPY,
  speechForFix,
  speechLocale,
} from '../i18n';
import type { FixKey } from '../../live/formScore';
import { SKIP_REASON_ORDER } from '../skipReasons';

describe('T9: English & Tamil i18n copy and spoken fixes', () => {
  const allFixKeys: FixKey[] = [
    'hands',
    'elbows',
    'chin',
    'stance',
    'jab_reach',
    'jab_guard',
    'jab_elbow',
    'cross_reach',
    'cross_hip',
    'cross_guard',
    'guard_return',
  ];

  it('provides non-empty spoken fixes in both English and Tamil for every FixKey', () => {
    for (const k of allFixKeys) {
      expect(speechForFix(k, 'en').length).toBeGreaterThan(3);
      expect(speechForFix(k, 'ta').length).toBeGreaterThan(3);
      expect(FIX_SPEECH.ta[k]).not.toBe(FIX_SPEECH.en[k]);
    }
  });

  it('provides English and Tamil UI copy and locales', () => {
    expect(UI_COPY.en.headline).toBe('Your AI boxing coach in your pocket');
    expect(UI_COPY.ta.headline.length).toBeGreaterThan(5);
    expect(speechLocale('en')).toBe('en-IN');
    expect(speechLocale('ta')).toBe('ta-IN');
  });

  it('provides English and Tamil copy for programs and skip reason sheet', () => {
    expect(PROGRAMS_COPY.en.viewProgram).toBe('View program');
    expect(PROGRAMS_COPY.ta.viewProgram.length).toBeGreaterThan(3);
    expect(PROGRAMS_COPY.en.programNames['boxing-foundations']).toBe('Boxing Foundations');
    expect(PROGRAMS_COPY.ta.programNames['boxing-foundations'].length).toBeGreaterThan(3);
    expect(PROGRAMS_COPY.ta.startSession(2)).toContain('2');

    expect(SKIP_SHEET_COPY.en.title).toBe('Why are you skipping?');
    expect(SKIP_SHEET_COPY.ta.title.length).toBeGreaterThan(3);
    for (const r of SKIP_REASON_ORDER) {
      expect(SKIP_SHEET_COPY.en.reasons[r].length).toBeGreaterThan(2);
      expect(SKIP_SHEET_COPY.ta.reasons[r].length).toBeGreaterThan(2);
    }
  });
});
