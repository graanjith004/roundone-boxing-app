// Rename the app here. app.json "name" controls the name under the home-screen icon.
// Store listing title (30 characters max on Google Play): 'Boxing Tricks for Beginners'.
export const APP_NAME = 'Boxing Tricks';

export const STORAGE_KEY = 'roundone.state.v1';
export const DEFAULT_WATER_TARGET = 8;
export const PREP_SECONDS = 5;
export const WARNING_SECONDS = 10;

/**
 * Subscription plans shown on the paywall. Prices are in rupees and include tax.
 * The same product ids must be created in Google Play Console before billing works.
 */
export const PLANS = [
  { id: 'roundone_1m', months: 1, price: 79, badge: '' },
  { id: 'roundone_3m', months: 3, price: 199, badge: '' },
  { id: 'roundone_6m', months: 6, price: 349, badge: 'Most popular' },
  { id: 'roundone_12m', months: 12, price: 599, badge: 'Best value' },
] as const;

/** Billing is not connected yet. While false, the paywall offers a test unlock instead of charging. */
export const BILLING_LIVE = false;

/**
 * Phase 1 launch switches. Nothing is deleted: turn these on when the backend and billing are ready.
 * - PAID_PLANS false: everything is free and all Plus locks, tags and the paywall are hidden.
 * - AI_FEATURES false: AI Round Review, Live Coach and the Boxing Score cards are hidden.
 *   For testing, start Expo with EXPO_PUBLIC_AI_FEATURES=1 to show them. Store builds leave it unset.
 */
export const PAID_PLANS = false;
export const AI_FEATURES = process.env.EXPO_PUBLIC_AI_FEATURES === '1';


/**
 * AI round review. While USE_MOCK_REVIEW is true (or no URL is set) the app shows the
 * built-in sample result from ai/round-review-sample.json instead of calling the backend.
 * After deploying server/ to Cloud Run, put its https URL here and set the flag to false.
 * The Gemini API key lives only on the server, never in this app.
 */
export const USE_MOCK_REVIEW = true;
export const REVIEW_API_URL = '';
/** Longest clip the app will record or send, in seconds. */
export const REVIEW_MAX_SECONDS = 30;

/**
 * Live mentor: a real coach the boxer can contact from the app.
 * Fill in only details the gym has agreed to publish. Anything left empty is hidden.
 * - instagram: the handle without "@", e.g. 'limitlessboxing'
 * - whatsapp / phone: full number with country code and no spaces, e.g. '919876543210'
 */
export const MENTOR = {
  name: 'Limitless Boxing',
  place: 'Chennai',
  instagram: 'limitlessboxingchennai',
  /** Coaches a boxer can reach. Set whatsapp to false for a number that is not on WhatsApp. */
  coaches: [
    { name: 'Sanmitra', number: '918610433953', whatsapp: true, instagram: 'sanmitra.mekala' },
    { name: 'Bhuvi', number: '916383918323', whatsapp: true, instagram: 'unga.fight.coach' },
    { name: 'Kaviyan', number: '919150244036', whatsapp: true, instagram: 'kaviyan_champion' },
  ],
  email: '',
  website: '',
};
