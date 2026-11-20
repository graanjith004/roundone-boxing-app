import raw from './coach.config.json';

export type CoachServiceId = 'sparring-1h' | 'review-1h' | 'live-calls';

export interface CoachService {
  id: CoachServiceId;
  name: string;
  description: string;
  standardPriceInr: number;
  subscriberPriceInr: number;
  discountPercent: number;
  subscriberOnly: boolean;
  unitLabel: string;
}

export interface CoachProfile {
  id: string;
  name: string;
  photo: string;
  instagramHandle: string;
  instagramUrl: string;
  services: CoachService[];
}

export interface CoachConfig {
  isSample: boolean;
  coaches: CoachProfile[];
}

export interface ResolvedServicePricing {
  available: boolean;
  requiresSubscription: boolean;
  effectivePriceInr: number;
  standardPriceInr: number;
  subscriberPriceInr: number;
  savingsInr: number;
  discountPercent: number;
  availabilityLabel: string;
}

export const coachConfig = raw as CoachConfig;

/** A link is usable only when it is an https URL and no longer contains the REPLACE_ME placeholder. */
export function isLinkReady(url: string): boolean {
  if (!url || url.includes('REPLACE_ME')) return false;
  try {
    return new URL(url).protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Computes transparent, non-misleading pricing & availability for a coaching service
 * strictly from the user's current subscription status.
 */
export function resolveCoachServicePricing(
  service: CoachService,
  isSubscribed: boolean,
): ResolvedServicePricing {
  const standardPriceInr = Math.max(0, service.standardPriceInr);
  const subscriberPriceInr = Math.max(0, Math.min(standardPriceInr, service.subscriberPriceInr));
  const savingsInr = Math.max(0, standardPriceInr - subscriberPriceInr);
  const discountPercent =
    standardPriceInr > 0
      ? Math.round((savingsInr / standardPriceInr) * 100)
      : Math.max(0, service.discountPercent);

  const requiresSubscription = service.subscriberOnly && !isSubscribed;
  const available = !requiresSubscription;
  const effectivePriceInr = isSubscribed ? subscriberPriceInr : standardPriceInr;

  const availabilityLabel = requiresSubscription
    ? 'Subscriber Exclusive · Subscription Required'
    : isSubscribed
      ? `Available · ${discountPercent}% Subscriber Discount`
      : 'Available · Standard Rate';

  return {
    available,
    requiresSubscription,
    effectivePriceInr,
    standardPriceInr,
    subscriberPriceInr,
    savingsInr,
    discountPercent,
    availabilityLabel,
  };
}
