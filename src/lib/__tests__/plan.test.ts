import { describe, it, expect } from 'vitest';
import {
  BILLING_PREVIEW_MESSAGE,
  COACH_SHARE_EXCLUDED,
  COACH_SHARE_INCLUDED,
  FREE_FOREVER_FEATURES,
  MS_PER_DAY,
  PLAN_PRICING,
  PLAN_STORAGE_KEY,
  StorageLike,
  TRIAL_DAYS,
  agreeCoachConsent,
  buildCoachSharePayload,
  calculateDaysLeft,
  canShowCoachLinks,
  createCoachConsentState,
  isDebugUrl,
  isFreeForeverFeature,
  loadOrInitPlan,
  revokeCoachConsent,
  setProPlan,
  setSimulateDay31,
  setSubscriptionStatus,
  unlockProPlan,
} from '../plan';

function makeMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
  };
}

describe('plan trial & daysLeft', () => {
  const DAY_0 = Date.parse('2026-01-01T00:00:00.000Z');

  it('sets trial start date on first app open and starts with 30 days left', () => {
    const storage = makeMemoryStorage();
    const status = loadOrInitPlan(storage, DAY_0);

    expect(status.trialStartIso).toBe('2026-01-01T00:00:00.000Z');
    expect(status.daysLeft).toBe(TRIAL_DAYS);
    expect(status.isPro).toBe(false);
    expect(status.aiTrackingUnlocked).toBe(true);
    expect(status.isDay31Locked).toBe(false);
    expect(storage.getItem(PLAN_STORAGE_KEY)).toBeTruthy();
  });

  it('preserves original trial start date across later opens and decrements daysLeft accurately', () => {
    const storage = makeMemoryStorage();
    loadOrInitPlan(storage, DAY_0);

    const day1 = loadOrInitPlan(storage, DAY_0 + 1 * MS_PER_DAY);
    expect(day1.trialStartIso).toBe('2026-01-01T00:00:00.000Z');
    expect(day1.daysLeft).toBe(29);
    expect(day1.aiTrackingUnlocked).toBe(true);

    const day15 = loadOrInitPlan(storage, DAY_0 + 15 * MS_PER_DAY);
    expect(day15.daysLeft).toBe(15);

    const day29 = loadOrInitPlan(storage, DAY_0 + 29 * MS_PER_DAY);
    expect(day29.daysLeft).toBe(1);
    expect(day29.aiTrackingUnlocked).toBe(true);
    expect(day29.isDay31Locked).toBe(false);

    const day30 = loadOrInitPlan(storage, DAY_0 + 30 * MS_PER_DAY);
    expect(day30.daysLeft).toBe(0);
    expect(day30.isDay31Locked).toBe(true);
  });

  it('clamps daysLeft at 0 and handles invalid timestamps safely', () => {
    expect(calculateDaysLeft('2026-01-01T00:00:00.000Z', DAY_0 + 45 * MS_PER_DAY)).toBe(0);
    expect(calculateDaysLeft('2026-01-01T00:00:00.000Z', DAY_0 - 2 * MS_PER_DAY)).toBe(30);
    expect(calculateDaysLeft('not-a-date', DAY_0)).toBe(30);
  });

  it('detects ?debug=1 query flag cleanly', () => {
    expect(isDebugUrl('?debug=1')).toBe(true);
    expect(isDebugUrl('?foo=bar&debug=1')).toBe(true);
    expect(isDebugUrl('?debug=0')).toBe(false);
    expect(isDebugUrl('')).toBe(false);
  });
});

describe('day-31 lock, Pro unlock & free-forever features', () => {
  const DAY_0 = Date.parse('2026-01-01T00:00:00.000Z');

  it('locks AI camera tracking on day 31 when not Pro', () => {
    const storage = makeMemoryStorage();
    loadOrInitPlan(storage, DAY_0);

    const day31 = loadOrInitPlan(storage, DAY_0 + 31 * MS_PER_DAY);
    expect(day31.daysLeft).toBe(0);
    expect(day31.isPro).toBe(false);
    expect(day31.aiTrackingUnlocked).toBe(false);
    expect(day31.isDay31Locked).toBe(true);
  });

  it('supports hidden debug toggle to simulate day 31 on day 0 and restore when turned off', () => {
    const storage = makeMemoryStorage();
    loadOrInitPlan(storage, DAY_0);

    const simOn = setSimulateDay31(true, storage, DAY_0);
    expect(simOn.simulateDay31).toBe(true);
    expect(simOn.daysLeft).toBe(0);
    expect(simOn.aiTrackingUnlocked).toBe(false);
    expect(simOn.isDay31Locked).toBe(true);

    const simOff = setSimulateDay31(false, storage, DAY_0);
    expect(simOff.simulateDay31).toBe(false);
    expect(simOff.daysLeft).toBe(30);
    expect(simOff.aiTrackingUnlocked).toBe(true);
    expect(simOff.isDay31Locked).toBe(false);
  });

  it('unlocks AI tracking on this device when Pro is activated (even on simulated day 31)', () => {
    const storage = makeMemoryStorage();
    loadOrInitPlan(storage, DAY_0);
    setSimulateDay31(true, storage, DAY_0);

    const unlocked = unlockProPlan(storage, DAY_0 + 31 * MS_PER_DAY);
    expect(unlocked.isPro).toBe(true);
    expect(unlocked.aiTrackingUnlocked).toBe(true);
    expect(unlocked.isDay31Locked).toBe(false);

    // Persists across reloads
    const reloaded = loadOrInitPlan(storage, DAY_0 + 40 * MS_PER_DAY);
    expect(reloaded.isPro).toBe(true);
    expect(reloaded.aiTrackingUnlocked).toBe(true);

    // Resetting Pro re-applies the day-31 lock
    const reset = setProPlan(false, storage, DAY_0 + 40 * MS_PER_DAY);
    expect(reset.isPro).toBe(false);
    expect(reset.isDay31Locked).toBe(true);
  });

  it('keeps all free-forever features unlocked and matches prototype pricing constants', () => {
    for (const feat of FREE_FOREVER_FEATURES) {
      expect(isFreeForeverFeature(feat.id)).toBe(true);
    }
    expect(FREE_FOREVER_FEATURES.map((f) => f.id)).toEqual([
      'demos',
      'voice_instructions',
      'warm_up',
      'rounds',
      'cool_down',
      'activity',
      'achievements',
    ]);
    expect(PLAN_PRICING.free.priceLabel).toBe('₹0');
    expect(PLAN_PRICING.pro.monthlyInr).toBe(199);
    expect(PLAN_PRICING.pro.yearlyInr).toBe(1499);
    expect(PLAN_PRICING.coachReview.reviewInr).toBe(499);
    expect(PLAN_PRICING.coachReview.liveCallInr).toBe(999);
    expect(BILLING_PREVIEW_MESSAGE).toBe('Billing preview: no payment is charged yet');
  });

  it('transitions cleanly between active and expired subscription status without reinstall', () => {
    const storage = makeMemoryStorage();
    const active = setSubscriptionStatus('active', storage, DAY_0);
    expect(active.subscriptionStatus).toBe('active');
    expect(active.aiTrackingUnlocked).toBe(true);
    expect(active.isDay31Locked).toBe(false);

    const expired = setSubscriptionStatus('expired', storage, DAY_0);
    expect(expired.subscriptionStatus).toBe('expired');
    expect(expired.isPro).toBe(false);
    expect(expired.daysLeft).toBe(0);
    expect(expired.aiTrackingUnlocked).toBe(false);
    expect(expired.isDay31Locked).toBe(true);
  });
});

describe('Coach Review sharing consent', () => {
  it('hides booking and Meet buttons before Agree and reveals them only after Agree', () => {
    const initial = createCoachConsentState();
    expect(initial.agreed).toBe(false);
    expect(initial.agreedAtIso).toBeNull();
    expect(canShowCoachLinks(initial)).toBe(false);

    const agreed = agreeCoachConsent(Date.parse('2026-02-01T12:00:00.000Z'));
    expect(agreed.agreed).toBe(true);
    expect(agreed.agreedAtIso).toBe('2026-02-01T12:00:00.000Z');
    expect(canShowCoachLinks(agreed)).toBe(true);

    const revoked = revokeCoachConsent();
    expect(revoked.agreed).toBe(false);
    expect(canShowCoachLinks(revoked)).toBe(false);
  });

  it('lists round scores, top 3 fixes, and workout minutes — and never video', () => {
    expect(COACH_SHARE_INCLUDED).toEqual(['Round scores', 'Top 3 fixes', 'Workout minutes']);
    expect(COACH_SHARE_EXCLUDED.join(' ').toLowerCase()).toContain('never video');

    const payload = buildCoachSharePayload({
      total_score: 82,
      duration_sec: 180,
      top_fixes: [
        { title: 'Keep rear hand up' },
        { title: 'Turn hip on cross' },
        { title: 'Tuck chin' },
        { title: 'Fourth fix should be trimmed' },
      ],
    });

    expect(payload).toEqual({
      roundScore: 82,
      topFixes: ['Keep rear hand up', 'Turn hip on cross', 'Tuck chin'],
      workoutMinutes: 3,
      includesVideo: false,
    });
    expect(Object.keys(payload)).not.toContain('video');
    expect(Object.keys(payload)).not.toContain('videoUrl');
  });
});
