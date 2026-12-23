// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  CLUB_PLAN_MAX_STUDENTS,
  CLUB_PLAN_PRICE_MONTHLY_INR,
  CLUB_PLAN_TRIAL_DAYS,
  COACH_REVENUE_SHARE,
  PLATFORM_REVENUE_SHARE,
  PRO_TRIAL_PRICE_INR,
  getClubPlanPricing,
  getPrices,
  splitStudentFee,
  splitStudentFeeRefund,
} from '../../config/pricing';
import {
  MS_PER_DAY,
  StorageLike,
  activateProTrialInPlan,
  computeTrialEndDate,
  loadOrInitPlan,
  syncPlanWithProfile,
} from '../plan';
import { createBillingAdapter, createMemoryBillingStore } from '../billing';
import {
  CoachProfileDoc,
  LIMITLESS_DEFAULT_COACH_PROFILE,
  PublicClubDoc,
  buildPublicClubProjection,
  computeProfileCompleteness,
  filterAndSortPublicClubs,
  mapJoinAgeGroupToUsageAgeGroup,
  normalizeIndianPhone,
  validateFastJoinForm,
} from '../coachProfiles';
import {
  createMemoryStoreBackend,
  joinClubAsUser,
  syncUserOnSignIn,
} from '../firestoreStore';
import {
  hasAcceptedHealthToday,
  recordHealthAcceptedToday,
} from '../../components/HealthDisclaimer';
import { AuthGateScreen } from '../../components/AuthGateScreen';
import { PlansScreen } from '../../screens/PlansScreen';
import { ClubsScreen } from '../../screens/ClubsScreen';
import { ProfileScreen } from '../../screens/ProfileScreen';
import { CoachProfileScreen } from '../../screens/CoachProfileScreen';
import { FastJoinModal } from '../../components/FastJoinModal';
import { LIMITLESS_BOXING_CLUB_ID } from '../../data/clubs';

function makeMemStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  };
}

describe('Part F Unit: Pro pricing, trials, billing adapter, club constants & 70/30 split', () => {
  it('checks Pro pricing (IN ₹1/30d/₹249/₹1999; LOW/HIGH 14d free) and club plan constants unchanged', () => {
    const inP = getPrices('IN');
    expect(PRO_TRIAL_PRICE_INR).toBe(1);
    expect(inP.trialPrice).toBe(1);
    expect(inP.trialDays).toBe(30);
    expect(inP.subscriptionMonthly).toBe(249);
    expect(inP.subscriptionYearly).toBe(1999);
    expect(inP.monthlyCoachCredit).toBe(100);

    expect(getPrices('LOW').trialPrice).toBe(0);
    expect(getPrices('LOW').trialDays).toBe(14);
    expect(getPrices('HIGH').trialPrice).toBe(0);
    expect(getPrices('HIGH').trialDays).toBe(14);

    const clubPlan = getClubPlanPricing();
    expect(CLUB_PLAN_TRIAL_DAYS).toBe(30);
    expect(CLUB_PLAN_PRICE_MONTHLY_INR).toBe(500);
    expect(CLUB_PLAN_MAX_STUDENTS).toBe(25);
    expect(clubPlan).toMatchObject({
      trialDays: 30,
      pricePerMonthInr: 500,
      maxStudents: 25,
    });
  });

  it('starts a new Indian user on Free, preserves existing free trials, and computes 30-day end dates across month ends', () => {
    const storage = makeMemStorage();
    const nowMs = Date.parse('2026-01-31T00:00:00.000Z');
    const freshIn = loadOrInitPlan(storage, nowMs, 'IN');
    expect(freshIn.proStatus).toBe('free');
    expect(freshIn.daysLeft).toBe(0);
    expect(freshIn.isDay31Locked).toBe(true);

    // Existing Indian user with a running legacy free trial keeps it until its end date
    const existingStart = '2026-01-15T00:00:00.000Z';
    const existingIn = syncPlanWithProfile(
      { trialStartIso: existingStart, isSubscribed: false, country: 'IN' },
      makeMemStorage(),
      Date.parse('2026-01-25T00:00:00.000Z'),
    );
    expect(existingIn.proStatus).toBe('trial');
    expect(existingIn.daysLeft).toBe(20);
    expect(existingIn.aiTrackingUnlocked).toBe(true);

    // Month-end 30-day math
    expect(computeTrialEndDate('2026-01-31T00:00:00.000Z', 30).toISOString()).toBe('2026-03-02T00:00:00.000Z');
    expect(computeTrialEndDate('2026-12-15T00:00:00.000Z', 30).toISOString()).toBe('2027-01-14T00:00:00.000Z');
  });

  it('runs billing adapter in preview mode (Pro & club) and enforces one ₹1 trial per user', async () => {
    const store = createMemoryBillingStore();
    const t0 = Date.parse('2026-12-20T00:00:00.000Z');
    const billing = createBillingAdapter(store, { mode: 'preview', now: () => t0 });

    const pro = await billing.startProTrial('u1');
    expect(pro.proStatus).toBe('trial');
    expect(pro.trialEndsAtMs).toBe(t0 + 30 * MS_PER_DAY);
    expect((await billing.getProPlan('u1'))?.proStatus).toBe('trial');

    // Second ₹1 trial for same user is refused
    await expect(billing.startProTrial('u1')).rejects.toThrow(/already used/i);

    const cancelled = await billing.cancelPro('u1');
    expect(cancelled.proStatus).toBe('cancelled');

    const clubPlan = await billing.startClubPlan('club-1', 'coach-1');
    expect(clubPlan.planStatus).toBe('trial');
    expect(clubPlan.pricePerMonthInr).toBe(500);
    expect(clubPlan.maxStudents).toBe(25);
    const cancelledClub = await billing.cancelClubPlan('club-1');
    expect(cancelledClub.planStatus).toBe('cancelled');
  });

  it('computes 70/30 student fee split in integer paise (odd paise to coach) and reverses both shares on refund', () => {
    expect(COACH_REVENUE_SHARE).toBe(0.7);
    expect(PLATFORM_REVENUE_SHARE).toBe(0.3);

    // ₹1,000 = 100,000 paise -> coach ₹700 (70,000), platform ₹300 (30,000)
    expect(splitStudentFee(100_000)).toEqual({
      amountPaise: 100_000,
      coachSharePaise: 70_000,
      platformSharePaise: 30_000,
    });

    // Odd paise: 101 paise -> platform floor(30.3)=30, coach 71 (leftover goes to coach)
    const odd = splitStudentFee(101);
    expect(odd.platformSharePaise).toBe(30);
    expect(odd.coachSharePaise).toBe(71);
    expect(odd.coachSharePaise + odd.platformSharePaise).toBe(101);

    // 1 paise -> coach gets 1, platform 0
    expect(splitStudentFee(1)).toEqual({ amountPaise: 1, coachSharePaise: 1, platformSharePaise: 0 });

    // Refund reverses both shares in the same 70/30 ratio
    expect(splitStudentFeeRefund(100_000)).toEqual({
      amountPaise: 100_000,
      coachReversalPaise: 70_000,
      platformReversalPaise: 30_000,
    });
    expect(splitStudentFeeRefund(101)).toEqual({
      amountPaise: 101,
      coachReversalPaise: 71,
      platformReversalPaise: 30,
    });
  });

  it('checks profile completeness, search listing rules, Limitless pinning, and fast join validation', async () => {
    const incomplete = computeProfileCompleteness({
      displayName: 'Coach Raj',
      photoUrl: 'https://example.com/p.jpg',
      yearsCoaching: 5,
      qualifications: [],
    });
    expect(incomplete.isSearchEligible).toBe(false);
    expect(incomplete.nextPrompt).toContain('add a qualification to appear in search');

    const completeProfile: CoachProfileDoc = {
      ...LIMITLESS_DEFAULT_COACH_PROFILE,
      uid: 'coach-2',
      clubId: 'club-2',
      displayName: 'Coach Priya',
      verified: false,
      qualifications: [{ id: 'q1', title: 'BFI Level 1', issuer: 'BFI', year: 2022, verified: false }],
    };
    expect(computeProfileCompleteness(completeProfile).isSearchEligible).toBe(true);

    const listedLimitless = buildPublicClubProjection(
      {
        id: LIMITLESS_BOXING_CLUB_ID,
        name: 'Limitless Boxing',
        area: 'Anna Nagar',
        openHours: '6 AM - 9 PM',
        monthlyFeeInr: 2000,
        tagline: 'Train smart',
        ownerUid: LIMITLESS_DEFAULT_COACH_PROFILE.uid,
        status: 'active',
        planStatus: 'active',
      },
      LIMITLESS_DEFAULT_COACH_PROFILE,
    );
    const listedClub2 = buildPublicClubProjection(
      {
        id: 'club-2',
        name: 'Alpha Boxing',
        area: 'Adyar',
        openHours: '6 AM - 8 PM',
        monthlyFeeInr: 1200,
        tagline: 'Fitness',
        ownerUid: 'coach-2',
        status: 'active',
        planStatus: 'trial',
      },
      completeProfile,
    );
    const unlistedCancelled = buildPublicClubProjection(
      {
        id: 'club-3',
        name: 'Paused Club',
        area: 'Adyar',
        openHours: '6 AM - 8 PM',
        monthlyFeeInr: 1000,
        tagline: 'Paused',
        ownerUid: 'coach-2',
        status: 'active',
        planStatus: 'cancelled',
      },
      completeProfile,
    );

    const results = filterAndSortPublicClubs([listedClub2, unlistedCancelled, listedLimitless], {});
    expect(results.map((c) => c.clubId)).toEqual([LIMITLESS_BOXING_CLUB_ID, 'club-2']);

    // Verified-only filter
    const verifiedOnly = filterAndSortPublicClubs([listedClub2, listedLimitless], { verifiedOnly: true });
    expect(verifiedOnly.map((c) => c.clubId)).toEqual([LIMITLESS_BOXING_CLUB_ID]);

    // Fast join validation
    expect(normalizeIndianPhone('9876543210')).toBe('+919876543210');
    expect(normalizeIndianPhone('+91 98765 43210')).toBe('+919876543210');
    expect(normalizeIndianPhone('12345')).toBeNull();
    expect(mapJoinAgeGroupToUsageAgeGroup('14–17')).toBe('under18');
    expect(mapJoinAgeGroupToUsageAgeGroup('18–30')).toBe('adult');

    const minorWithoutGuardian = validateFastJoinForm({
      name: 'Kiran',
      phone: '9876543210',
      experienceLevel: 'Never boxed',
      mainGoal: 'Learn to box',
      ageGroup: '14–17',
      hasMedicalCondition: false,
      coachShareConsent: true,
      guardianConsent: false,
    });
    expect(minorWithoutGuardian.valid).toBe(false);
    expect(minorWithoutGuardian.errors.guardianConsent).toBeTruthy();

    // Join works without Pro
    const backend = createMemoryStoreBackend(true);
    const freeUser = await syncUserOnSignIn(
      { uid: 'free-u1', email: 'free@test.com', displayName: 'Free Boxer' },
      backend,
    );
    expect(freeUser.isSubscribed).toBe(false);
    const joined = await joinClubAsUser(freeUser, LIMITLESS_BOXING_CLUB_ID, backend, new Date(), {
      fastJoinAnswers: {
        name: 'Free Boxer',
        phone: '+919876543210',
        experienceLevel: 'Never boxed',
        mainGoal: 'Fitness',
        ageGroup: '18–30',
        hasMedicalCondition: false,
        coachShareConsent: true,
      },
    });
    expect(joined.primaryClubId).toBe(LIMITLESS_BOXING_CLUB_ID);
    expect(joined.ageGroup).toBe('adult');
  });

  it('asks the health disclaimer once a day per user', () => {
    const storage = makeMemStorage();
    const day1 = new Date('2026-12-20T09:00:00');
    const day1Later = new Date('2026-12-20T21:00:00');
    const day2 = new Date('2026-12-21T08:00:00');

    expect(hasAcceptedHealthToday('u1', storage, day1)).toBe(false);
    recordHealthAcceptedToday('u1', storage, day1);
    expect(hasAcceptedHealthToday('u1', storage, day1Later)).toBe(true);
    expect(hasAcceptedHealthToday('u1', storage, day2)).toBe(false);
  });
});

describe('Part F UI: Plans, Coach onboarding, Coach profile, Clubs search, Fast join, Waitlist & AuthGate', () => {
  it('PlansScreen (India) shows ₹1 for 30 days of Pro, Then ₹249/month, Start Pro for ₹1, and after starting shows days left & Cancel; LOW/HIGH keep 14-day free trial', () => {
    const freeInPlan = loadOrInitPlan(makeMemStorage(), Date.parse('2026-12-20T00:00:00.000Z'), 'IN');
    const onStart = vi.fn();
    const { rerender } = render(
      <PlansScreen
        planStatus={freeInPlan}
        region="IN"
        onStartProTrial={onStart}
        onUnlockPro={() => undefined}
        onOpenCoachReview={() => undefined}
      />,
    );
    expect(screen.getByText('₹1 for 30 days of Pro')).toBeTruthy();
    expect(screen.getByTestId('plans-india-trial-subline').textContent).toContain('Then ₹249/month');
    const startBtn = screen.getByTestId('start-pro-trial-btn');
    expect(startBtn.textContent).toContain('Start Pro for ₹1');
    fireEvent.click(startBtn);
    expect(onStart).toHaveBeenCalledTimes(1);

    // After starting trial -> shows days left and Cancel
    const activeTrial = activateProTrialInPlan(
      '2026-12-20T00:00:00.000Z',
      '2027-01-19T00:00:00.000Z',
      makeMemStorage(),
      Date.parse('2026-12-20T00:00:00.000Z'),
      'IN',
    );
    rerender(
      <PlansScreen
        planStatus={activeTrial}
        region="IN"
        onCancelPro={() => undefined}
        onUnlockPro={() => undefined}
        onOpenCoachReview={() => undefined}
      />,
    );
    expect(screen.getByTestId('plans-current-status').textContent).toContain('Pro trial: 30 days left');
    expect(screen.getByTestId('cancel-pro-trial-link')).toBeTruthy();

    // LOW/HIGH still show free 14-day trial
    const highPlan = loadOrInitPlan(makeMemStorage(), Date.parse('2026-12-20T00:00:00.000Z'), 'HIGH');
    rerender(
      <PlansScreen
        planStatus={highPlan}
        region="HIGH"
        onUnlockPro={() => undefined}
        onOpenCoachReview={() => undefined}
      />,
    );
    expect(screen.getByTestId('plans-trial-badge').textContent).toContain('14-DAY FREE TRIAL');
  });

  it('shows "Start your club – free for 30 days" on Clubs and Profile and runs the 3-step coach onboarding flow', async () => {
    const onStartCoachClub = vi.fn().mockResolvedValue(undefined);
    const { unmount } = render(
      <ClubsScreen
        membership={null}
        onMembershipChange={() => undefined}
        onStartCoachClub={onStartCoachClub}
      />,
    );
    const clubsBtn = screen.getByTestId('clubs-start-your-club-btn');
    expect(clubsBtn.textContent).toContain('Are you a coach? Start your club – free for 30 days');
    fireEvent.click(clubsBtn);

    // Step 1
    fireEvent.change(screen.getByTestId('wizard-club-name'), { target: { value: 'Marina Boxing' } });
    fireEvent.change(screen.getByTestId('wizard-club-area'), { target: { value: 'Adyar' } });
    fireEvent.click(screen.getByTestId('wizard-next-step-1'));

    // Step 2
    fireEvent.change(screen.getByTestId('wizard-coach-name'), { target: { value: 'Coach Vikram' } });
    fireEvent.change(screen.getByTestId('wizard-coach-photo'), { target: { value: 'https://example.com/v.jpg' } });
    fireEvent.change(screen.getByTestId('wizard-coach-years'), { target: { value: '6' } });
    fireEvent.click(screen.getByTestId('wizard-next-step-2'));

    // Step 3
    expect(screen.getByTestId('wizard-plan-summary').textContent).toContain('Free for 30 days. ₹500/month');
    expect(screen.getByTestId('wizard-plan-summary').textContent).toContain('Up to 25 students');
    fireEvent.click(screen.getByTestId('wizard-start-club-btn'));
    await waitFor(() => expect(onStartCoachClub).toHaveBeenCalledTimes(1));
    unmount();

    // Profile also shows the button
    render(
      <ProfileScreen
        user={{
          uid: 'u1',
          name: 'Vikram',
          email: 'v@test.com',
          role: 'boxer',
          clubIds: [],
          primaryClubId: null,
          coachShareConsent: null,
          createdAt: '2026-12-01T00:00:00.000Z',
        }}
        language="en"
        voiceCoach="female"
        gearMode="bare"
        stance="orthodox"
        onChangeName={() => undefined}
        onChangeVoiceCoach={() => undefined}
        onChangeGearMode={() => undefined}
        onToggleLanguage={() => undefined}
        onChangeStance={() => undefined}
        onChangeConsent={() => undefined}
        onCreateClub={async () => undefined}
        onStartCoachClub={onStartCoachClub}
        onSignOut={async () => undefined}
        onDeleteAccount={async () => undefined}
      />,
    );
    expect(screen.getByTestId('create-your-club-card').textContent).toContain(
      'Are you a coach? Start your club – free for 30 days',
    );
  });

  it('CoachProfileScreen shows verified badge ONLY for admin-verified qualifications and shows Coach achievements', () => {
    const club: PublicClubDoc = buildPublicClubProjection(
      {
        id: 'club-x',
        name: 'Iron Club',
        area: 'Velachery',
        openHours: '6 AM - 8 PM',
        monthlyFeeInr: 1500,
        tagline: 'Boxing',
        ownerUid: 'c1',
        status: 'active',
        planStatus: 'active',
      },
      LIMITLESS_DEFAULT_COACH_PROFILE,
    );

    const unverifiedProfile: CoachProfileDoc = {
      ...LIMITLESS_DEFAULT_COACH_PROFILE,
      uid: 'c1',
      verified: false,
      qualifications: [{ id: 'q1', title: 'BFI Level 1', issuer: 'BFI', year: 2022, verified: false }],
      achievements: [{ title: 'State Gold', year: 2019 }],
    };

    const { rerender } = render(
      <CoachProfileScreen
        club={club}
        coachProfile={unverifiedProfile}
        onBack={() => undefined}
        onJoinClub={() => undefined}
      />,
    );
    expect(screen.queryByTestId('coach-certificate-verified-badge')).toBeNull();
    expect(screen.queryByTestId('qualification-verified-tick')).toBeNull();
    expect(screen.getByTestId('coach-achievements-section').textContent).toContain('State Gold (2019)');

    // Admin verifies -> badge appears
    const verifiedProfile: CoachProfileDoc = {
      ...unverifiedProfile,
      verified: true,
      qualifications: [{ id: 'q1', title: 'BFI Level 1', issuer: 'BFI', year: 2022, verified: true }],
    };
    rerender(
      <CoachProfileScreen
        club={club}
        coachProfile={verifiedProfile}
        onBack={() => undefined}
        onJoinClub={() => undefined}
      />,
    );
    expect(screen.getByTestId('coach-certificate-verified-badge').textContent).toContain('Certificate verified');
    expect(screen.getByTestId('qualification-verified-tick')).toBeTruthy();
  });

  it('Clubs search shows only eligible clubs with Limitless pinned first, and full club shows waitlist', () => {
    const limitless = buildPublicClubProjection(
      {
        id: LIMITLESS_BOXING_CLUB_ID,
        name: 'Limitless Boxing',
        area: 'Anna Nagar',
        openHours: '6 AM - 9 PM',
        monthlyFeeInr: 2000,
        tagline: 'Train',
        ownerUid: LIMITLESS_DEFAULT_COACH_PROFILE.uid,
        status: 'active',
        planStatus: 'active',
        studentCount: 10,
      },
      LIMITLESS_DEFAULT_COACH_PROFILE,
    );
    const fullClub: PublicClubDoc = {
      ...limitless,
      clubId: 'full-club',
      name: 'Full Boxing Gym',
      isLimitless: false,
      studentCount: 25,
      maxStudents: 25,
    };
    const hiddenClub: PublicClubDoc = {
      ...limitless,
      clubId: 'hidden-club',
      name: 'Hidden Unlisted Club',
      isLimitless: false,
      isListed: false,
    };

    render(
      <ClubsScreen
        membership={null}
        publicClubs={[fullClub, hiddenClub, limitless]}
        onMembershipChange={() => undefined}
      />,
    );
    const results = screen.getByTestId('clubs-search-results');
    expect(results.textContent).toContain('Limitless Boxing');
    expect(results.textContent).toContain('Full Boxing Gym');
    expect(results.textContent).not.toContain('Hidden Unlisted Club');
    expect(results.textContent.indexOf('Limitless Boxing')).toBeLessThan(
      results.textContent.indexOf('Full Boxing Gym'),
    );
    expect(screen.getByTestId('club-card-waitlist-full-club').textContent).toContain(
      'This club is full (25/25). Join the waitlist?',
    );
  });

  it('FastJoinModal completes with required fields only and without Pro', async () => {
    const club: PublicClubDoc = buildPublicClubProjection(
      {
        id: 'club-free',
        name: 'Community Boxing',
        area: 'T Nagar',
        openHours: '6 AM - 8 PM',
        monthlyFeeInr: 0,
        tagline: 'Open to all',
        ownerUid: 'c1',
        status: 'active',
        planStatus: 'active',
      },
      LIMITLESS_DEFAULT_COACH_PROFILE,
    );
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(
      <FastJoinModal
        club={club}
        defaultName="Asha"
        onSubmit={onSubmit}
        onCancel={() => undefined}
      />,
    );
    fireEvent.change(screen.getByTestId('fast-join-phone'), { target: { value: '9876543210' } });
    fireEvent.click(screen.getByTestId('fast-join-submit-btn'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(screen.getByTestId('fast-join-welcome').textContent).toContain('Welcome to Community Boxing!');
  });

  it('AuthGateScreen keeps Continue with Google disabled until I Understand is tapped and displays Firebase error code (not for cancelled popup)', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const failSignIn = vi.fn().mockRejectedValue({ code: 'auth/internal-error', message: 'Internal' });

    const { rerender } = render(
      <AuthGateScreen
        onGoogleSignIn={failSignIn}
        healthAccepted={false}
        onAcceptHealth={() => undefined}
      />,
    );
    const googleBtn = screen.getByTestId('google-signin-btn') as HTMLButtonElement;
    expect(googleBtn.disabled).toBe(true);
    expect(screen.getByText(/Asked once a day for your safety/i)).toBeTruthy();

    rerender(
      <AuthGateScreen
        onGoogleSignIn={failSignIn}
        healthAccepted={true}
        onAcceptHealth={() => undefined}
      />,
    );
    expect((screen.getByTestId('google-signin-btn') as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(screen.getByTestId('google-signin-btn'));
    await waitFor(() => expect(screen.getByTestId('auth-gate-error-code')).toBeTruthy());
    expect(screen.getByTestId('auth-gate-error-code').textContent).toBe('Code: auth/internal-error');
    expect(errSpy).toHaveBeenCalled();

    // Cancelled popup shows no error and no code
    const cancelSignIn = vi.fn().mockRejectedValue({ code: 'auth/popup-closed-by-user' });
    rerender(
      <AuthGateScreen
        onGoogleSignIn={cancelSignIn}
        healthAccepted={true}
        onAcceptHealth={() => undefined}
      />,
    );
    fireEvent.click(screen.getByTestId('google-signin-btn'));
    await waitFor(() => expect(screen.queryByTestId('auth-gate-error')).toBeNull());
    errSpy.mockRestore();
  });
});
