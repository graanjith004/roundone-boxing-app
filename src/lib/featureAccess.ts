import { PlanStatus, SubscriptionStatus } from './plan';

export type AppTab =
  | 'home'
  | 'clubs'
  | 'train'
  | 'live'
  | 'summary'
  | 'progress'
  | 'profile'
  | 'coach'
  | 'coach_overview'
  | 'coach_club'
  | 'coach_clubs'
  | 'coach_videos'
  | 'coach_students'
  | 'coach_monitor'
  | 'talk'
  | 'plans';

export type GatedFeature =
  | 'ai_camera'
  | 'box_direct_training'
  | 'talk_to_coach'
  | 'guided_program';

export type SubscriptionSource = 'local_toggle' | 'firebase' | 'billing';

/**
 * Provider-agnostic subscription snapshot.
 * Currently backed by the local subscription toggle / PlanStatus, and architected so
 * Firebase Auth / Firestore or Stripe / Play Billing can supply this snapshot directly.
 */
export interface SubscriptionSnapshot {
  active: boolean;
  status: SubscriptionStatus;
  source: SubscriptionSource;
}

export interface FeatureFlags {
  /** Enabled only when subscription is active (or in trial). */
  aiCameraEnabled: boolean;
  /** Controls access to the Box direct live-camera training feature. */
  boxDirectTrainingEnabled: boolean;
  /** Coach Talk screen is accessible to all users so subscribers get discounted rates + Live Calls and non-subscribers see standard rates & locked subscriber-only services. */
  talkToCoachEnabled: boolean;
  /** True when user receives discounted coaching rates and access to subscriber-exclusive Live Calls. */
  coachSubscriberBenefitsEnabled: boolean;
  /** Day 1 guided training program (warm-up, drill demos, rounds timer, cool-down) stays available. */
  guidedProgramEnabled: boolean;
}

export interface AccessDecision {
  allowed: boolean;
  status: SubscriptionStatus;
  reason?: string;
}

export const PREMIUM_FEATURE_MESSAGE = 'Available with Premium Subscription.';

export const SUBSCRIPTION_LOCK_MESSAGE =
  'Available with Premium Subscription. Enable Subscription or subscribe to AI Coach Pro to unlock Box, Talk, and AI Camera scoring.';

export const TALK_LOCK_MESSAGE =
  'Available with Premium Subscription. Enable Subscription or subscribe to AI Coach Pro to unlock Talk to Coach.';

export const AI_CAMERA_LOCK_MESSAGE =
  'Available with Premium Subscription. AI camera functionality is disabled while your subscription is inactive.';

/**
 * Derives a provider-agnostic SubscriptionSnapshot from PlanStatus.
 * Replace this adapter with a Firebase / billing subscription listener when live billing ships.
 */
export function getSubscriptionSnapshot(
  planStatus: PlanStatus | null | undefined,
  source: SubscriptionSource = 'local_toggle',
): SubscriptionSnapshot {
  const active = Boolean(planStatus && (planStatus.isPro || planStatus.daysLeft > 0));
  const status: SubscriptionStatus = planStatus?.subscriptionStatus ?? (active ? 'active' : 'expired');
  return { active, status, source };
}

/**
 * Single source of truth for feature availability derived strictly from subscription status.
 * Access is never controlled only by hiding UI elements — navigation, screens, and camera
 * pipelines enforce these flags directly.
 */
export function getFeatureFlags(planStatus: PlanStatus | null | undefined): FeatureFlags {
  const { active } = getSubscriptionSnapshot(planStatus);
  return {
    aiCameraEnabled: active,
    boxDirectTrainingEnabled: active,
    talkToCoachEnabled: true,
    coachSubscriberBenefitsEnabled: active,
    guidedProgramEnabled: true,
  };
}

export function isSubscriptionActive(planStatus: PlanStatus | null | undefined): boolean {
  return getSubscriptionSnapshot(planStatus).active;
}

export function canAccessFeature(
  planStatus: PlanStatus | null | undefined,
  feature: GatedFeature,
): boolean {
  const flags = getFeatureFlags(planStatus);
  switch (feature) {
    case 'ai_camera':
      return flags.aiCameraEnabled;
    case 'box_direct_training':
      return flags.boxDirectTrainingEnabled;
    case 'talk_to_coach':
      return flags.talkToCoachEnabled;
    case 'guided_program':
      return flags.guidedProgramEnabled;
  }
}

export function checkFeatureAccess(
  planStatus: PlanStatus | null | undefined,
  feature: GatedFeature,
): AccessDecision {
  const status: SubscriptionStatus = planStatus?.subscriptionStatus ?? 'expired';
  if (canAccessFeature(planStatus, feature)) {
    return { allowed: true, status };
  }
  const reason =
    feature === 'ai_camera'
      ? AI_CAMERA_LOCK_MESSAGE
      : feature === 'talk_to_coach'
        ? TALK_LOCK_MESSAGE
        : SUBSCRIPTION_LOCK_MESSAGE;
  return {
    allowed: false,
    status,
    reason,
  };
}

export function canNavigateToTab(
  planStatus: PlanStatus | null | undefined,
  tab: AppTab,
): boolean {
  if (tab === 'live') {
    return canAccessFeature(planStatus, 'box_direct_training');
  }
  // Talk to Coach is viewable by everyone so non-subscribers see standard pricing
  // and subscriber-only service locks directly inside Coach Talk.
  return true;
}

/**
 * Resolves a requested tab (including direct URL / hash navigation) against subscription rules.
 * If access to a premium tab ('live' / Box or 'talk' / Talk) is denied, returns blocked=true
 * and redirects to 'plans' with a clear premium subscription message.
 */
export function resolveAuthorizedTab(
  planStatus: PlanStatus | null | undefined,
  requestedTab: AppTab,
): { tab: AppTab; blocked: boolean; reason?: string } {
  if (canNavigateToTab(planStatus, requestedTab)) {
    return { tab: requestedTab, blocked: false };
  }
  return {
    tab: 'plans',
    blocked: true,
    reason: requestedTab === 'talk' ? TALK_LOCK_MESSAGE : SUBSCRIPTION_LOCK_MESSAGE,
  };
}

/** Parses direct tab deep-links like ?tab=clubs, ?tab=train, ?tab=box, #live, or #coach. */
export function parseRequestedTabFromLocation(search: string, hash: string): AppTab | null {
  const params = new URLSearchParams(search);
  const raw = (params.get('tab') || hash.replace(/^#\/?/, '')).trim().toLowerCase();
  if (!raw) return null;
  if (raw === 'box' || raw === 'live') return 'live';
  if (raw === 'club' || raw === 'clubs') return 'clubs';
  if (raw === 'coach-portal') return 'coach_club';
  if (
    raw === 'home' ||
    raw === 'train' ||
    raw === 'summary' ||
    raw === 'progress' ||
    raw === 'profile' ||
    raw === 'coach' ||
    raw === 'coach_overview' ||
    raw === 'coach_club' ||
    raw === 'coach_clubs' ||
    raw === 'coach_videos' ||
    raw === 'coach_students' ||
    raw === 'coach_monitor' ||
    raw === 'talk' ||
    raw === 'plans'
  ) {
    return raw;
  }
  return null;
}

export class SubscriptionAccessError extends Error {
  readonly code = 'SUBSCRIPTION_REQUIRED';
  readonly feature: GatedFeature;

  constructor(feature: GatedFeature, message: string) {
    super(message);
    this.name = 'SubscriptionAccessError';
    this.feature = feature;
  }
}

/**
 * Throws SubscriptionAccessError if AI camera is attempted while subscription is expired.
 */
export function assertAiCameraAccess(planStatus: PlanStatus | null | undefined): void {
  const decision = checkFeatureAccess(planStatus, 'ai_camera');
  if (!decision.allowed) {
    throw new SubscriptionAccessError('ai_camera', decision.reason ?? AI_CAMERA_LOCK_MESSAGE);
  }
}
