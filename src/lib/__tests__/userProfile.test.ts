import { describe, it, expect } from 'vitest';
import {
  DEFAULT_GEAR_MODE,
  DEFAULT_USER_NAME,
  formatGreeting,
  formatPersonalScoreLine,
  getFirstName,
  loadGearMode,
  loadUserName,
  resolveDrillIdForGear,
  sanitizeUserName,
  saveGearMode,
  saveUserName,
} from '../userProfile';

function mem() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => {
      m.set(k, v);
    },
  };
}

describe('userProfile helpers', () => {
  it('defaults to empty name and bare hands, sanitizing user names safely', () => {
    const st = mem();
    expect(DEFAULT_USER_NAME).toBe('');
    expect(loadUserName(st)).toBe('');
    expect(loadGearMode(st)).toBe(DEFAULT_GEAR_MODE);
    expect(sanitizeUserName('  <b>Priya</b>  ')).toBe('bPriya/b');
    expect(sanitizeUserName('   ')).toBe('');
  });

  it('formats first-name greeting and falls back to Hi there!', () => {
    expect(getFirstName('Priya Sharma')).toBe('Priya');
    expect(formatGreeting('Priya Sharma')).toBe('Hi Priya!');
    expect(formatGreeting('')).toBe('Hi there!');
    expect(formatGreeting(null)).toBe('Hi there!');
  });

  it('persists custom name and gear mode cleanly', () => {
    const st = mem();
    expect(saveUserName('Arjun', st)).toBe('Arjun');
    expect(loadUserName(st)).toBe('Arjun');

    expect(saveGearMode('gloves', st)).toBe('gloves');
    expect(loadGearMode(st)).toBe('gloves');
    expect(saveGearMode('bare', st)).toBe('bare');
    expect(loadGearMode(st)).toBe('bare');
  });

  it('maps jab-cross to bare hands by default and jab-cross-gloves when gloves enabled', () => {
    expect(resolveDrillIdForGear('jab-cross', 'bare')).toBe('jab-cross');
    expect(resolveDrillIdForGear('jab-cross', 'gloves')).toBe('jab-cross-gloves');
    expect(resolveDrillIdForGear('other-drill', 'gloves')).toBe('other-drill');
  });

  it('formats personalized score callout clearly without placeholders', () => {
    expect(formatPersonalScoreLine('Priya', 80.4)).toBe('Priya, 80%');
    expect(formatPersonalScoreLine('', 105)).toBe('100%');
    expect(formatPersonalScoreLine('precise woodpecker', 65)).toBe('65%');
    expect(formatPersonalScoreLine('Priya', null)).toBe('Throw 5 clean punches to get a score');
  });
});
