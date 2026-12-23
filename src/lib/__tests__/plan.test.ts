import { describe, it, expect } from 'vitest';
import {
  BILLING_PREVIEW_MESSAGE,
  COACH_SHARE_EXCLUDED,
  COACH_SHARE_INCLUDED,
  FREE_FOREVER_FEATURES,
  MAX_MONTHLY_AI_REVIEWS,
  MS_PER_DAY,
  PLAN_STORAGE_KEY,
  StorageLike,
  agreeCoachConsent,
  buildCoachSharePayload,
  calculateDaysLeft,
  canShowCoachLinks,
  createCoachConsentState,
  getMonthlyAiReviewStatus,
  isDebugUrl,
  isFreeForeverFeature,
  loadOrInitPlan,
  recordMonthlyAiReview,
  revokeCoachConsent,
  setProPlan,
  setSimulateDay31,
  setSubscriptionStatus,
  syncPlanWithProfile,
  unlockProPlan,
} from '../plan';
import { getPrices } from '../../config/pricing';
import {
  canUseLiveTrackingForSession,
  isProgramSessionUnlocked,
} from '../featureAccess';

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

  it('starts a new Indian user on Free and starts LOW/HIGH users with 14 days left', () => {
    const storageIn = makeMemoryStorage();
    const statusIn = loadOrInitPlan(storageIn, DAY_0, 'IN');
    expect(statusIn.proStatus).toBe('free');
    expect(statusIn.daysLeft).toBe(0);
    expect(statusIn.isPro).toBe(false);
    expect(statusIn.aiTrackingUnlocked).toBe(false);
    expect(statusIn.isDay31Locked).toBe(true);
    expect(storageIn.getItem(PLAN_STORAGE_KEY)).toBeTruthy();

    const storageHigh = makeMemoryStorage();
    const statusHigh = loadOrInitPlan(storageHigh, DAY_0, 'HIGH');
    expect(statusHigh.trialStartIso).toBe('2026-01-01T00:00:00.000Z');
    expect(statusHigh.daysLeft).toBe(14);
    expect(statusHigh.aiTrackingUnlocked).toBe(true);
  });

  it('preserves original trial start date across later opens and decrements daysLeft accurately', () => {
    const storage = makeMemoryStorage();
    syncPlanWithProfile(
      { trialStartIso: '2026-01-01T00:00:00.000Z', isSubscribed: false, country: 'IN' },
      storage,
      DAY_0,
    );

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
    expect(calculateDaysLeft('not-a-date', DAY_0)).toBe(0);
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
    syncPlanWithProfile(
      { trialStartIso: '2026-01-01T00:00:00.000Z', isSubscribed: false, country: 'IN' },
      storage,
      DAY_0,
    );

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

  it('keeps all free-forever features unlocked and reads regional prices from pricing.ts', () => {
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
    expect(getPrices('IN').subscriptionMonthly).toBe(249);
    expect(getPrices('IN').subscriptionYearly).toBe(1999);
    expect(getPrices('IN').trialDays).toBe(30);
    expect(getPrices('HIGH').trialDays).toBe(14);
    expect(getPrices('LOW').trialDays).toBe(14);
    expect(BILLING_PREVIEW_MESSAGE).toBe('Billing preview – no payment taken');
  });

  it('enforces regional trial length (30 days IN, 14 days LOW/HIGH), never resets trial on country change, and locks sessions past Session 1 on expiry', () => {
    const startIso = '2026-01-01T00:00:00.000Z';
    expect(calculateDaysLeft(startIso, DAY_0 + 13 * MS_PER_DAY, false, 'HIGH')).toBe(1);
    expect(calculateDaysLeft(startIso, DAY_0 + 14 * MS_PER_DAY, false, 'HIGH')).toBe(0);
    expect(calculateDaysLeft(startIso, DAY_0 + 14 * MS_PER_DAY, false, 'LOW')).toBe(0);
    expect(calculateDaysLeft(startIso, DAY_0 + 14 * MS_PER_DAY, false, 'IN')).toBe(16);

    const storage = makeMemoryStorage();
    const syncedIn = syncPlanWithProfile(
      { trialStartIso: startIso, isSubscribed: false, country: 'IN' },
      storage,
      DAY_0 + 10 * MS_PER_DAY,
    );
    expect(syncedIn.trialStartIso).toBe(startIso);
    expect(syncedIn.daysLeft).toBe(20);

    // Changing country to US keeps the exact same trialStartIso and recomputes remaining days on 14-day trial
    const syncedUs = syncPlanWithProfile(
      { trialStartIso: startIso, isSubscribed: false, country: 'US' },
      storage,
      DAY_0 + 10 * MS_PER_DAY,
    );
    expect(syncedUs.trialStartIso).toBe(startIso);
    expect(syncedUs.daysLeft).toBe(4);
    expect(syncedUs.region).toBe('HIGH');

    // After trial expires: ONLY Session 1 of first program ('boxing-foundations') stays unlocked with live tracking
    const expiredHigh = syncPlanWithProfile(
      { trialStartIso: startIso, isSubscribed: false, country: 'US' },
      storage,
      DAY_0 + 15 * MS_PER_DAY,
    );
    expect(expiredHigh.subscriptionStatus).toBe('expired');
    expect(isProgramSessionUnlocked(expiredHigh, 'boxing-foundations', 1)).toBe(true);
    expect(canUseLiveTrackingForSession(expiredHigh, 'boxing-foundations', 1)).toBe(true);
    expect(isProgramSessionUnlocked(expiredHigh, 'boxing-foundations', 2)).toBe(false);
    expect(canUseLiveTrackingForSession(expiredHigh, 'boxing-foundations', 2)).toBe(false);
    expect(isProgramSessionUnlocked(expiredHigh, 'hooks-and-pivots', 1)).toBe(false);
    expect(isProgramSessionUnlocked(expiredHigh, 'defence-and-counter', 1)).toBe(false);

    // During active trial: all sessions unlocked
    expect(isProgramSessionUnlocked(syncedUs, 'hooks-and-pivots', 3)).toBe(true);
  });

  it('tracks up to 30 AI round reviews per calendar month and resets in a new month', () => {
    const storage = makeMemoryStorage();
    const janMs = Date.parse('2026-01-15T10:00:00.000Z');
    const febMs = Date.parse('2026-02-01T00:00:00.000Z');

    let usage = { monthKey: '2026-01', count: 0 };
    expect(getMonthlyAiReviewStatus(usage, janMs).remaining).toBe(MAX_MONTHLY_AI_REVIEWS);
    expect(getMonthlyAiReviewStatus(usage, janMs).label).toBe('AI reviews left this month: 30');

    for (let i = 0; i < 30; i += 1) {
      const res = recordMonthlyAiReview(usage, storage, janMs);
      expect(res.recorded).toBe(true);
      usage = res.usage;
    }

    const atLimit = getMonthlyAiReviewStatus(usage, janMs);
    expect(atLimit.used).toBe(30);
    expect(atLimit.remaining).toBe(0);
    expect(atLimit.canSubmit).toBe(false);
    expect(atLimit.label).toBe('AI reviews left this month: 0');

    // 31st review in same month is blocked
    const blocked = recordMonthlyAiReview(usage, storage, janMs);
    expect(blocked.recorded).toBe(false);
    expect(blocked.status.remaining).toBe(0);

    // Next calendar month resets counter to 30
    const nextMonth = getMonthlyAiReviewStatus(usage, febMs);
    expect(nextMonth.used).toBe(0);
    expect(nextMonth.remaining).toBe(30);
    expect(nextMonth.canSubmit).toBe(true);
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
