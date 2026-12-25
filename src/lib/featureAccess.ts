import { PlanStatus, SubscriptionStatus } from './plan';
import { AI_TRIAL_ENDED_MESSAGE, PILOT_MODE } from '../config/pilot';
import { AI_FEATURE_NAMES } from './i18n';

export type AppTab =
  | 'home'
  | 'clubs'
  | 'train'
  | 'live'
  | 'summary'
  | 'progress'
  | 'profile'
  | 'coach'
  | 'coach_my_page'
  | 'coach_overview'
  | 'coach_club'
  | 'coach_clubs'
  | 'coach_videos'
  | 'coach_students'
  | 'coach_monitor'
  | 'coach_profile'
  | 'coach_earnings'
  | 'admin'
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
  /** Enabled when subscription is active or in free trial (for direct Box & full sessions). */
  aiCameraEnabled: boolean;
  /** Controls access to the Box direct live-camera training feature. */
  boxDirectTrainingEnabled: boolean;
  /** Coach Talk screen is accessible to all users. */
  talkToCoachEnabled: boolean;
  /** True only for active subscribers (not free trial): unlocks monthly coach credit & club joining. */
  coachSubscriberBenefitsEnabled: boolean;
  /** True only for active subscribers (isPro === true). */
  isSubscribed: boolean;
  /** True only when the user can join clubs via subscription (active subscribers, NOT trial). */
  canJoinClubBySubscription: boolean;
  /** True only when the user is eligible for the monthly coach credit (active subscribers, NOT trial). */
  coachCreditEligible: boolean;
  /** True during trial or active subscription; when false, only Session 1 of Program 1 is unlocked. */
  allSessionsUnlocked: boolean;
  /** Day 1 / Session 1 guided training program stays available. */
  guidedProgramEnabled: boolean;
}

export interface AccessDecision {
  allowed: boolean;
  status: SubscriptionStatus;
  reason?: string;
}

export const FIRST_PROGRAM_ID = 'boxing-foundations';
export const SUBSCRIBE_TO_CONTINUE_MESSAGE = 'Subscribe to continue';
export const SUBSCRIBE_TO_JOIN_CLUB_MESSAGE = 'Subscribe to join this club';

export const PREMIUM_FEATURE_MESSAGE = 'Available with Premium Subscription.';

export const SUBSCRIPTION_LOCK_MESSAGE =
  `Available with Premium Subscription. Subscribe to unlock all sessions and ${AI_FEATURE_NAMES.en.featureName}.`;

export const TALK_LOCK_MESSAGE =
  'Available with Premium Subscription. Subscribe to unlock subscriber coach benefits.';

/** Pilot: the lock text shown when the 14-day AI tracking trial has ended. */
export function getAiLockMessage(pilotMode: boolean = PILOT_MODE): string {
  return pilotMode ? AI_TRIAL_ENDED_MESSAGE : SUBSCRIPTION_LOCK_MESSAGE;
}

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
  const isSubscribed = Boolean(planStatus?.isPro);
  return {
    aiCameraEnabled: active,
    boxDirectTrainingEnabled: active,
    talkToCoachEnabled: true,
    coachSubscriberBenefitsEnabled: isSubscribed,
    isSubscribed,
    canJoinClubBySubscription: isSubscribed,
    coachCreditEligible: isSubscribed,
    allSessionsUnlocked: active,
    guidedProgramEnabled: true,
  };
}

/**
 * After the free trial expires without subscribing, only Session 1 of the first program
 * ('boxing-foundations') remains unlocked. All other sessions require subscribing.
 */
export function isProgramSessionUnlocked(
  planStatus: PlanStatus | null | undefined,
  programId: string,
  sessionNumber: number,
): boolean {
  if (getFeatureFlags(planStatus).allSessionsUnlocked) return true;
  return programId === FIRST_PROGRAM_ID && sessionNumber === 1;
}

/**
 * Live tracking is available on all sessions during trial or subscription,
 * and remains available ONLY on Session 1 of the first program after trial expiry.
 */
export function canUseLiveTrackingForSession(
  planStatus: PlanStatus | null | undefined,
  programId: string,
  sessionNumber: number,
): boolean {
  if (getFeatureFlags(planStatus).aiCameraEnabled) return true;
  return programId === FIRST_PROGRAM_ID && sessionNumber === 1;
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
    // AI Box and live tracking remain accessible on Session 1 of the first program
    // even after the free trial ends; other sessions / modes show "Subscribe to continue".
    return (
      canAccessFeature(planStatus, 'box_direct_training') ||
      canUseLiveTrackingForSession(planStatus, FIRST_PROGRAM_ID, 1)
    );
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
  const section = (params.get('section') || '').trim().toLowerCase();
  if (!raw) return null;
  if (raw === 'club-videos' || ((raw === 'club' || raw === 'clubs') && section === 'videos')) {
    return 'train';
  }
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
    raw === 'coach_profile' ||
    raw === 'coach_earnings' ||
    raw === 'admin' ||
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
