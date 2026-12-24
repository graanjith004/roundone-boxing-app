import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  COACH_PAYMENT_TRUST_LINE,
  COMING_SOON_IN_COUNTRY_MESSAGE,
  detectCountry,
  formatPrice,
  getPrices,
  getRegion,
  priceForUser,
} from '../pricing';
import { PlansScreen } from '../../screens/PlansScreen';
import { ClubsScreen } from '../../screens/ClubsScreen';
import { TalkToCoachScreen } from '../../screens/TalkToCoachScreen';
import { CoachPortalScreen } from '../../screens/CoachPortalScreen';
import { ProfileScreen } from '../../screens/ProfileScreen';
import { TrainScreen } from '../../screens/TrainScreen';
import { BETA_PRICING_HEADLINE, BETA_PRICING_NOTICE, PILOT_FREE_HEADLINE } from '../pilot';
import {
  BILLING_PREVIEW_MESSAGE,
  StorageLike,
  loadOrInitPlan,
  setSubscriptionStatus,
} from '../../lib/plan';
import { FirestoreUserDoc } from '../../lib/firestoreStore';

function mem(): StorageLike {
  const map = new Map<string, string>();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v) };
}

const noop = () => undefined;

describe('pricing.ts: getRegion, getPrices, priceForUser, detectCountry', () => {
  it('maps IN, HIGH (US/UK/CA/AU/NZ/EU/CH/NO/SG/JP/KR/GCC), and LOW countries accurately', () => {
    expect(getRegion('IN')).toBe('IN');
    expect(getRegion('in')).toBe('IN');

    for (const code of [
      'US', 'GB', 'UK', 'CA', 'AU', 'NZ',
      'DE', 'FR', 'IT', 'ES', 'NL', 'SE', 'PL', 'IE', 'PT', 'AT', 'BE', 'DK', 'FI', 'GR', 'CZ', 'RO', 'HU', 'BG', 'HR', 'SK', 'SI', 'LT', 'LV', 'EE', 'CY', 'LU', 'MT',
      'CH', 'NO', 'SG', 'JP', 'KR',
      'AE', 'SA', 'QA', 'KW', 'BH', 'OM',
    ]) {
      expect(getRegion(code), `expected ${code} to be HIGH`).toBe('HIGH');
    }

    for (const code of ['BR', 'MX', 'ID', 'PH', 'NG', 'ZA', 'PK', 'BD', 'LOW', '', null, undefined]) {
      expect(getRegion(code), `expected ${String(code)} to be LOW`).toBe('LOW');
    }
  });

  it('returns the exact pricing table values for IN, LOW, and HIGH', () => {
    const inP = getPrices('IN');
    expect(inP.trialDays).toBe(30);
    expect(inP.subscriptionMonthly).toBe(249);
    expect(inP.subscriptionYearly).toBe(1999);
    expect(inP.monthlyCoachCredit).toBe(100);
    expect(inP.coachItems.coach_tip).toMatchObject({ userPrice: 99, coachGets: 67, available: true });
    expect(inP.coachItems.video_review).toMatchObject({ userPrice: 199, coachGets: 135, available: true });
    expect(inP.coachItems.first_class).toMatchObject({ userPrice: 199, coachGets: 160, available: true });
    expect(inP.coachItems.sparring).toMatchObject({ maxCoachPrice: 499, bookingFee: 19, coachShareRatio: 0.9, available: true });

    const lowP = getPrices('LOW');
    expect(lowP.trialDays).toBe(14);
    expect(lowP.subscriptionMonthly).toBe(3.99);
    expect(lowP.subscriptionYearly).toBe(29.99);
    expect(lowP.monthlyCoachCredit).toBe(1.5);
    expect(lowP.coachItems.coach_tip).toMatchObject({ userPrice: 1.99, coachGets: 1.35, available: true });
    expect(lowP.coachItems.video_review).toMatchObject({ userPrice: 3.99, coachGets: 2.71, available: true });
    expect(lowP.coachItems.first_class.available).toBe(false);
    expect(lowP.coachItems.sparring.available).toBe(false);

    const highP = getPrices('HIGH');
    expect(highP.trialDays).toBe(14);
    expect(highP.subscriptionMonthly).toBe(9.99);
    expect(highP.subscriptionYearly).toBe(59.99);
    expect(highP.monthlyCoachCredit).toBe(5);
    expect(highP.coachItems.coach_tip).toMatchObject({ userPrice: 4.99, coachGets: 3.39, available: true });
    expect(highP.coachItems.video_review).toMatchObject({ userPrice: 9.99, coachGets: 6.79, available: true });
    expect(highP.coachItems.first_class).toMatchObject({ userPrice: 15, coachGets: 12, available: false, comingSoon: true });
    expect(highP.coachItems.sparring).toMatchObject({ maxCoachPrice: 30, bookingFee: 1.99, available: false, comingSoon: true });
  });

  it('computes priceForUser with credit floor at 0, sparring cap, and invariant coach payout', () => {
    // IN tip ₹99 with ₹100 subscriber credit -> user pays ₹0 (floored at 0), coach still gets ₹67
    const inTipSub = priceForUser({
      item: 'coach_tip',
      region: 'IN',
      isSubscriber: true,
      creditUsedThisMonth: false,
    });
    expect(inTipSub.userPays).toBe(0);
    expect(inTipSub.coachGets).toBe(67);
    expect(inTipSub.creditApplied).toBe(99);
    expect(inTipSub.roundOneKeeps).toBe(-67);

    // IN tip without credit (non-subscriber or already used credit) -> user pays ₹99, coach STILL gets ₹67
    const inTipNonSub = priceForUser({
      item: 'coach_tip',
      region: 'IN',
      isSubscriber: false,
      creditUsedThisMonth: false,
    });
    expect(inTipNonSub.userPays).toBe(99);
    expect(inTipNonSub.coachGets).toBe(67);
    expect(inTipNonSub.creditApplied).toBe(0);
    expect(inTipNonSub.roundOneKeeps).toBe(32);

    const inTipUsed = priceForUser({
      item: 'coach_tip',
      region: 'IN',
      isSubscriber: true,
      creditUsedThisMonth: true,
    });
    expect(inTipUsed.userPays).toBe(99);
    expect(inTipUsed.coachGets).toBe(67);
    expect(inTipUsed.creditApplied).toBe(0);

    // IN first class ₹199 -> ₹99 with credit, coach still gets ₹160
    const inFirstClass = priceForUser({
      item: 'first_class',
      region: 'IN',
      isSubscriber: true,
      creditUsedThisMonth: false,
    });
    expect(inFirstClass.userPays).toBe(99);
    expect(inFirstClass.coachGets).toBe(160);
    expect(inFirstClass.creditApplied).toBe(100);

    // HIGH review $9.99 -> $4.99 with $5 credit, coach still gets $6.79
    const highReview = priceForUser({
      item: 'video_review',
      region: 'HIGH',
      isSubscriber: true,
      creditUsedThisMonth: false,
    });
    expect(highReview.userPays).toBe(4.99);
    expect(highReview.coachGets).toBe(6.79);
    expect(highReview.creditApplied).toBe(5);

    // Sparring caps coachPrice at regional maximum (IN max ₹499 + ₹19 fee, coach gets 90% of capped price)
    const inSparringCapped = priceForUser({
      item: 'sparring',
      region: 'IN',
      isSubscriber: false,
      creditUsedThisMonth: false,
      coachPrice: 900,
    });
    expect(inSparringCapped.effectiveCoachPrice).toBe(499);
    expect(inSparringCapped.listPrice).toBe(518);
    expect(inSparringCapped.userPays).toBe(518);
    expect(inSparringCapped.coachGets).toBe(449.1);
    expect(inSparringCapped.roundOneKeeps).toBe(68.9);

    // Same sparring with subscriber credit: coachGets NEVER changes
    const inSparringSub = priceForUser({
      item: 'sparring',
      region: 'IN',
      isSubscriber: true,
      creditUsedThisMonth: false,
      coachPrice: 900,
    });
    expect(inSparringSub.userPays).toBe(418);
    expect(inSparringSub.coachGets).toBe(449.1);
    expect(inSparringSub.creditApplied).toBe(100);

    // HIGH sparring caps at $30 + $1.99 booking fee, coach gets 90% ($27), comingSoon = true
    const highSparring = priceForUser({
      item: 'sparring',
      region: 'HIGH',
      isSubscriber: false,
      creditUsedThisMonth: false,
      coachPrice: 75,
    });
    expect(highSparring.effectiveCoachPrice).toBe(30);
    expect(highSparring.listPrice).toBe(31.99);
    expect(highSparring.coachGets).toBe(27);
    expect(highSparring.comingSoon).toBe(true);
    expect(highSparring.available).toBe(false);

    // LOW in-person items unavailable
    const lowFirst = priceForUser({
      item: 'first_class',
      region: 'LOW',
      isSubscriber: true,
      creditUsedThisMonth: false,
    });
    expect(lowFirst.available).toBe(false);
    expect(lowFirst.comingSoon).toBe(false);
    expect(lowFirst.userPays).toBe(0);
  });

  it('detectCountry checks Intl timezone first (Asia/Kolkata -> IN), then language region, then LOW', () => {
    expect(detectCountry({ timeZone: 'Asia/Kolkata', language: 'en-US' })).toBe('IN');
    expect(detectCountry({ timeZone: 'America/New_York', language: 'en-IN' })).toBe('US');
    expect(detectCountry({ timeZone: 'Etc/UTC', language: 'en-GB' })).toBe('GB');
    expect(detectCountry({ timeZone: 'Etc/UTC', language: 'pt-BR' })).toBe('BR');
    expect(detectCountry({ timeZone: 'Etc/UTC', language: 'en' })).toBe('LOW');
    expect(detectCountry({ timeZone: null, language: null })).toBe('LOW');
  });

  it('formats INR and USD prices cleanly', () => {
    expect(formatPrice(249, 'IN')).toBe('₹249');
    expect(formatPrice(1999, 'IN')).toBe('₹1,999');
    expect(formatPrice(0, 'IN')).toBe('₹0');
    expect(formatPrice(9.99, 'HIGH')).toBe('$9.99');
    expect(formatPrice(5, 'HIGH')).toBe('$5');
    expect(formatPrice(1.5, 'LOW')).toBe('$1.50');
  });
});

describe('UI screens: regional pricing, coach ladder, country picker, and expired-trial session locks', () => {
  it('Beta / pilot mode (default) hides all prices across Plans, Clubs, Coaches, and Coach Portal with a beta notice', () => {
    const inPlan = loadOrInitPlan(mem(), Date.parse('2026-12-01T00:00:00.000Z'), 'IN');
    const plansHtml = renderToStaticMarkup(
      <PlansScreen
        planStatus={inPlan}
        region="IN"
        onUnlockPro={noop}
        onOpenCoachReview={noop}
      />,
    );
    // Part 1 (pilot): Plans now says "Free during the pilot" instead of the beta wording.
    expect(plansHtml).toContain(PILOT_FREE_HEADLINE);
    expect(plansHtml).not.toContain(BETA_PRICING_HEADLINE);
    expect(plansHtml).not.toContain('₹249');
    expect(plansHtml).not.toContain('₹1,999');
    expect(plansHtml).not.toContain('data-testid="subscribe-pro-btn"');

    const clubsHtml = renderToStaticMarkup(
      <ClubsScreen
        membership={null}
        region="IN"
        isSubscriber={false}
        onMembershipChange={noop}
        onOpenPlans={noop}
      />,
    );
    expect(clubsHtml).toContain(BETA_PRICING_NOTICE);
    expect(clubsHtml).not.toContain('Coach gets ₹');
    expect(clubsHtml).not.toContain('Full price:');

    const talkHtml = renderToStaticMarkup(
      <TalkToCoachScreen planStatus={inPlan} region="IN" onOpenPlans={noop} />,
    );
    expect(talkHtml).toContain(BETA_PRICING_NOTICE);
    expect(talkHtml).not.toContain('Full price:');
    expect(talkHtml).not.toContain('Coach gets ₹');

    const coachActor: FirestoreUserDoc = {
      uid: 'c-1',
      name: 'Coach',
      email: 'c@example.com',
      role: 'coach',
      clubIds: ['club-x'],
      primaryClubId: 'club-x',
      coachShareConsent: null,
      createdAt: '2026-12-01T00:00:00.000Z',
    };
    const coachHtml = renderToStaticMarkup(
      <CoachPortalScreen
        role="coach"
        section="club"
        coachUser={coachActor}
        initialClubs={[
          {
            id: 'club-x',
            name: 'Club X',
            area: 'Adyar',
            city: 'Chennai',
            openHours: '6-9',
            monthlyFeeInr: 1200,
            tagline: 'Box',
            about: 'Box',
            ownerUid: 'c-1',
            ownerEmails: ['c@example.com'],
            coaches: [],
            status: 'active',
            planStatus: 'trial',
            pricePerMonthInr: 500,
            createdAt: '2026-12-01T00:00:00.000Z',
          },
        ]}
        onChangeSection={noop}
      />,
    );
    expect(coachHtml).toContain(BETA_PRICING_NOTICE);
    expect(coachHtml).not.toContain('₹500 / month');
  });

  it('PlansScreen shows regional prices, trial days, review counter, billing preview notice, and no old prices', () => {
    const inPlan = loadOrInitPlan(mem(), Date.parse('2026-12-01T00:00:00.000Z'), 'IN');
    const inHtml = renderToStaticMarkup(
      <PlansScreen
        planStatus={inPlan}
        region="IN"
        aiReviewsRemaining={27}
        pilotMode={false}
        onUnlockPro={noop}
        onOpenCoachReview={noop}
      />,
    );
    expect(inHtml).toContain('₹249');
    expect(inHtml).toContain('₹1,999');
    expect(inHtml).toContain('₹1 for 30 days of Pro');
    expect(inHtml).toContain('Start Pro for ₹1');
    expect(inHtml).toContain('AI reviews left this month: 27');
    expect(inHtml).toContain(BILLING_PREVIEW_MESSAGE);
    expect(inHtml).not.toContain('₹1,499');
    expect(inHtml).not.toContain('₹999');

    const highPlan = loadOrInitPlan(mem(), Date.parse('2026-12-01T00:00:00.000Z'), 'HIGH');
    const highHtml = renderToStaticMarkup(
      <PlansScreen
        planStatus={highPlan}
        region="HIGH"
        aiReviewsRemaining={30}
        pilotMode={false}
        onUnlockPro={noop}
        onOpenCoachReview={noop}
      />,
    );
    expect(highHtml).toContain('$9.99');
    expect(highHtml).toContain('$59.99');
    expect(highHtml).toContain('14-DAY FREE TRIAL');
  });

  it('ClubsScreen renders 4 Coach Ladder items from pricing.ts, Booking opens soon, trust line, and allows joining without Pro', () => {
    const inHtml = renderToStaticMarkup(
      <ClubsScreen
        membership={null}
        region="IN"
        isSubscriber={false}
        pilotMode={false}
        onMembershipChange={noop}
        onOpenPlans={noop}
      />,
    );
    expect(inHtml).not.toContain('Subscribe to join this club');
    expect(inHtml).toContain('Join a new club');
    expect(inHtml).toContain('Coach tip');
    expect(inHtml).toContain('Full video review');
    expect(inHtml).toContain('First real class');
    expect(inHtml).toContain('Sparring slot');
    expect(inHtml).toContain('Coach gets ₹67');
    expect(inHtml).toContain('Coach gets ₹135');
    expect(inHtml).toContain('Coach gets ₹160');
    expect(inHtml).toContain('Booking opens soon');
    expect(inHtml).toContain(COACH_PAYMENT_TRUST_LINE);

    const highHtml = renderToStaticMarkup(
      <ClubsScreen
        membership={null}
        region="HIGH"
        isSubscriber={false}
        pilotMode={false}
        onMembershipChange={noop}
        onOpenPlans={noop}
      />,
    );
    expect(highHtml).toContain(COMING_SOON_IN_COUNTRY_MESSAGE);
    expect(highHtml).toContain('Coach gets $3.39');
    expect(highHtml).toContain('Coach gets $12');
  });

  it('ProfileScreen renders Country selector and TrainScreen locks sessions beyond Session 1 after trial expiry', () => {
    const boxer: FirestoreUserDoc = {
      uid: 'u1',
      name: 'Meera',
      email: 'meera@example.com',
      role: 'boxer',
      clubIds: [],
      primaryClubId: null,
      coachShareConsent: null,
      country: 'IN',
      createdAt: '2026-12-01T00:00:00.000Z',
    };
    const profileHtml = renderToStaticMarkup(
      <ProfileScreen
        user={boxer}
        language="en"
        voiceCoach="female"
        gearMode="bare"
        stance="orthodox"
        country="IN"
        onChangeCountry={noop}
        onChangeName={noop}
        onChangeVoiceCoach={noop}
        onChangeGearMode={noop}
        onToggleLanguage={noop}
        onChangeStance={noop}
        onChangeConsent={noop}
        onCreateClub={async () => undefined}
        onSignOut={async () => undefined}
        onDeleteAccount={async () => undefined}
      />,
    );
    expect(profileHtml).toContain('data-testid="profile-country-select"');
    expect(profileHtml).toContain('Country');

    const expired = setSubscriptionStatus('expired', mem());
    const trainProgram1Html = renderToStaticMarkup(
      <TrainScreen
        planStatus={expired}
        initialProgramId="boxing-foundations"
        onFinishLiveRound={noop}
        onOpenPlans={noop}
      />,
    );
    expect(trainProgram1Html).toContain('data-testid="program-session-row-1" data-locked="false"');
    expect(trainProgram1Html).toContain('data-testid="program-session-row-2" data-locked="true"');
    expect(trainProgram1Html).toContain('Subscribe to continue');

    const trainProgram2Html = renderToStaticMarkup(
      <TrainScreen
        planStatus={expired}
        initialProgramId="hooks-and-pivots"
        onFinishLiveRound={noop}
        onOpenPlans={noop}
      />,
    );
    expect(trainProgram2Html).toContain('data-testid="program-session-row-1" data-locked="true"');
    expect(trainProgram2Html).toContain('Subscribe to continue');
  });
});
