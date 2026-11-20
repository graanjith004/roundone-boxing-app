import { describe, it, expect } from 'vitest';
import { coachConfig, isLinkReady, resolveCoachServicePricing } from '../coach';

describe('coach config (real coaches & subscription-based pricing)', () => {
  it('ships with real coaches Sanmitra and Bhuvanesh (not sample data) and valid Instagram URLs', () => {
    expect(coachConfig.isSample).toBe(false);
    expect(coachConfig.coaches.map((c) => c.name)).toEqual(['Sanmitra', 'Bhuvanesh']);

    const [sanmitra, bhuvanesh] = coachConfig.coaches;
    expect(sanmitra.instagramUrl).toBe('https://www.instagram.com/limitless__boxing/');
    expect(isLinkReady(sanmitra.instagramUrl)).toBe(true);
    expect(sanmitra.photo).toBe('coaches/sanmitra.jpg');

    expect(bhuvanesh.instagramUrl).toBe('https://www.instagram.com/bhuvanesh_n/');
    expect(isLinkReady(bhuvanesh.instagramUrl)).toBe(true);
    expect(bhuvanesh.photo).toBe('coaches/bhuvanesh.jpg');

    for (const coach of coachConfig.coaches) {
      expect(coach.services.map((s) => s.name)).toEqual([
        '1-Hour Sparring Session',
        '1-Hour Review Session',
        'Live Calls',
      ]);
    }
  });

  it('applies 20% subscriber discount (₹400 vs ₹500) and restricts subscriber-only Live Calls for non-subscribers', () => {
    const [sanmitra] = coachConfig.coaches;
    const sparring = sanmitra.services.find((s) => s.id === 'sparring-1h')!;
    const liveCalls = sanmitra.services.find((s) => s.id === 'live-calls')!;

    const subSparring = resolveCoachServicePricing(sparring, true);
    expect(subSparring.available).toBe(true);
    expect(subSparring.effectivePriceInr).toBe(400);
    expect(subSparring.standardPriceInr).toBe(500);
    expect(subSparring.savingsInr).toBe(100);
    expect(subSparring.discountPercent).toBe(20);

    const freeSparring = resolveCoachServicePricing(sparring, false);
    expect(freeSparring.available).toBe(true);
    expect(freeSparring.effectivePriceInr).toBe(500);
    expect(freeSparring.subscriberPriceInr).toBe(400);
    expect(freeSparring.requiresSubscription).toBe(false);

    const subLive = resolveCoachServicePricing(liveCalls, true);
    expect(subLive.available).toBe(true);
    expect(subLive.effectivePriceInr).toBe(400);
    expect(subLive.requiresSubscription).toBe(false);

    const freeLive = resolveCoachServicePricing(liveCalls, false);
    expect(freeLive.available).toBe(false);
    expect(freeLive.requiresSubscription).toBe(true);
  });

  it('accepts a real https link only', () => {
    expect(isLinkReady('https://www.instagram.com/limitless__boxing/')).toBe(true);
    expect(isLinkReady('https://www.instagram.com/bhuvanesh_n/')).toBe(true);
    expect(isLinkReady('http://meet.google.com/abc')).toBe(false);
    expect(isLinkReady('javascript:alert(1)')).toBe(false);
    expect(isLinkReady('')).toBe(false);
    expect(isLinkReady('not a url')).toBe(false);
  });
});
