import { describe, it, expect, vi } from 'vitest';
import { MS_PER_DAY, StorageLike, activateProTrialInPlan, loadOrInitPlan, setSubscriptionStatus } from '../plan';
import {
  SubscriptionAccessError,
  assertAiCameraAccess,
  canNavigateToTab,
  getFeatureFlags,
  parseRequestedTabFromLocation,
  resolveAuthorizedTab,
} from '../featureAccess';
import { openSubscriptionGuardedCameraStream, classifyCameraError } from '../../live/tracking';

function mem(): StorageLike {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
}

const DAY_0 = Date.parse('2026-01-01T00:00:00.000Z');

describe('Subscription-based feature access', () => {
  it('active subscription enables Box and AI camera', () => {
    const s = setSubscriptionStatus('active', mem(), DAY_0);
    const f = getFeatureFlags(s);
    expect(f.aiCameraEnabled).toBe(true);
    expect(f.boxDirectTrainingEnabled).toBe(true);
    expect(canNavigateToTab(s, 'live')).toBe(true);
    expect(() => assertAiCameraAccess(s)).not.toThrow();
  });

  it('trial within 30 days enables features; day 31 without Pro disables them', () => {
    const st = mem();
    const trialStart = new Date(DAY_0).toISOString();
    const trialEnd = new Date(DAY_0 + 30 * MS_PER_DAY).toISOString();
    expect(getFeatureFlags(activateProTrialInPlan(trialStart, trialEnd, st, DAY_0, 'IN')).aiCameraEnabled).toBe(true);
    const day31 = loadOrInitPlan(st, DAY_0 + 31 * MS_PER_DAY);
    expect(day31.subscriptionStatus).toBe('expired');
    expect(getFeatureFlags(day31).aiCameraEnabled).toBe(false);
    expect(getFeatureFlags(day31).boxDirectTrainingEnabled).toBe(false);
    expect(getFeatureFlags(day31).guidedProgramEnabled).toBe(true);
  });

  it('expired subscription keeps AI Box reachable for Session 1 free access while blocking other sessions', () => {
    const s = setSubscriptionStatus('expired', mem(), DAY_0);
    expect(canNavigateToTab(s, 'live')).toBe(true);
    const r = resolveAuthorizedTab(s, 'live');
    expect(r.blocked).toBe(false);
    expect(r.tab).toBe('live');
    expect(resolveAuthorizedTab(s, 'home')).toEqual({ tab: 'home', blocked: false });
  });

  it('parses deep-links (?tab=box, #live, ?tab=clubs, #train) so they go through the same guard', () => {
    expect(parseRequestedTabFromLocation('?tab=box', '')).toBe('live');
    expect(parseRequestedTabFromLocation('', '#live')).toBe('live');
    expect(parseRequestedTabFromLocation('?tab=clubs', '')).toBe('clubs');
    expect(parseRequestedTabFromLocation('', '#club')).toBe('clubs');
    expect(parseRequestedTabFromLocation('?tab=train', '')).toBe('train');
    expect(parseRequestedTabFromLocation('', '#home')).toBe('home');
    expect(parseRequestedTabFromLocation('', '')).toBeNull();
    expect(parseRequestedTabFromLocation('?tab=workout', '')).toBeNull();
  });

  it('expired subscription blocks calling the camera directly (getUserMedia never invoked)', async () => {
    const s = setSubscriptionStatus('expired', mem(), DAY_0);
    expect(() => assertAiCameraAccess(s)).toThrow(SubscriptionAccessError);
    const getUserMedia = vi.fn();
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
    await expect(openSubscriptionGuardedCameraStream(s, 'user')).rejects.toBeInstanceOf(SubscriptionAccessError);
    expect(getUserMedia).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('status change active -> expired disables features without reinstall', () => {
    const st = mem();
    const a = setSubscriptionStatus('active', st, DAY_0);
    expect(getFeatureFlags(a).boxDirectTrainingEnabled).toBe(true);
    setSubscriptionStatus('expired', st, DAY_0);
    const reloaded = loadOrInitPlan(st, DAY_0);
    expect(getFeatureFlags(reloaded).boxDirectTrainingEnabled).toBe(false);
    expect(getFeatureFlags(reloaded).aiCameraEnabled).toBe(false);
  });

  it('camera permission-denied messaging gives clear actionable errors', () => {
    const denied = Object.assign(new Error('x'), { name: 'NotAllowedError' });
    const msg = classifyCameraError(denied);
    expect(msg).toContain('permission');
    expect(msg.toLowerCase()).not.toContain('demo');
    for (const name of ['NotFoundError', 'NotReadableError', 'Other']) {
      expect(classifyCameraError(Object.assign(new Error('x'), { name })).toLowerCase()).not.toContain('demo');
    }
  });
});
