/**
 * Beta / Pilot feature flags.
 * While PILOT_MODE is true, all pricing numbers and buy/subscribe buttons are hidden
 * across user-facing screens and replaced with a beta-testing notice.
 * Underlying pricing logic in src/config/pricing.ts is preserved for future launch.
 */

export const PILOT_MODE = true;
export const PILOT_MAX_CLUBS = 5;
export const PILOT_MAX_STUDENTS_PER_CLUB = 25;
export const PILOT_AI_TRIAL_DAYS = 14;

export const BETA_PRICING_HEADLINE = 'Free during beta testing';
export const BETA_PRICING_NOTICE =
  'We are currently in beta testing. Pricing will be updated later.';
