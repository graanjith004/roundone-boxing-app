/**
 * Beta / Pilot feature flags (Phase 1 pilot: now to Pongal, 14 Jan 2027).
 * While PILOT_MODE is true, all pricing numbers and buy/subscribe buttons are hidden
 * across user-facing screens and replaced with a pilot notice.
 * Underlying pricing logic in src/config/pricing.ts is preserved for future launch.
 *
 * Pilot rule: RoundOne never takes, holds or moves money. Fees go straight from the
 * student to the coach's own UPI ID; RoundOne only records what the coach marks as paid.
 */
import { CLUB_PLAN_MAX_STUDENTS } from './pricing';

export const PILOT_MODE = true;
export const PILOT_MAX_CLUBS = 5;
/** Uses the club plan cap so the app, the rules and the pricing config agree (25). */
export const PILOT_MAX_STUDENTS_PER_CLUB = CLUB_PLAN_MAX_STUDENTS;

/** Camera AI scoring is free for this many days from the first sign-in, in every region. */
export const PILOT_AI_TRIAL_DAYS = 14;
/**
 * Users whose trial started before this moment already had the old (longer) trial running.
 * They keep whichever end date is later, so nobody is cut short.
 */
export const PILOT_AI_TRIAL_CUTOVER_ISO = '2026-12-21T00:00:00.000Z';

/** Gift card for coaches who create a club (Part 13). Details are not decided yet. */
export const GIFT_ENABLED = true;
export const GIFT_PLACEHOLDER_TEXT = 'Gift details coming soon';

export const BETA_PRICING_HEADLINE = 'Free during beta testing';
export const BETA_PRICING_NOTICE =
  'We are currently in beta testing. Pricing will be updated later.';

export const PILOT_FREE_HEADLINE = 'Free during the pilot';
export const PILOT_JOIN_CLUB_CTA = 'Join a club to keep AI tracking';
export const AI_TRIAL_ENDED_MESSAGE =
  'Your 14-day AI tracking trial has ended. GIF drills and the timer stay free. Join a RoundOne pilot club to keep AI tracking.';

/** What stays free for every signed-in user, trial or not. */
export const PILOT_FREE_FOR_EVERYONE: readonly string[] = [
  'GIF drills with steps',
  'Round timer with voice and beeps',
  'Guided sessions without the camera',
  'Clubs, club pages and coach videos',
  'Warm-up and cool-down',
  'Activity log',
];
