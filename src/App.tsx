import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Crown, ShieldCheck, UserRound } from 'lucide-react';
import { Navigation, TabType } from './components/Navigation';
import { AuthGateScreen } from './components/AuthGateScreen';
import {
  FirstTimeGuide,
  hasSeenFirstTimeGuide,
  markFirstTimeGuideSeen,
  resetFirstTimeGuide,
} from './components/FirstTimeGuide';
import { RoleChooserScreen } from './components/pilot/RoleChooserScreen';
import { ConsentPromptModal } from './components/ConsentPromptModal';
import {
  hasAcceptedHealthToday,
  recordHealthAcceptedToday,
} from './components/HealthDisclaimer';
import type { ClubOnboardingPayload } from './components/ClubOnboardingWizard';
import type { CoachProfileDoc, FastJoinAnswers, PublicClubDoc } from './lib/coachProfiles';
import { HomeScreen } from './screens/HomeScreen';
import { ClubsScreen } from './screens/ClubsScreen';
import { TrainScreen } from './screens/TrainScreen';
import { CoachPortalScreen, CoachPortalSection } from './screens/CoachPortalScreen';
import { AdminScreen } from './screens/AdminScreen';
import { LiveCoachScreen } from './screens/LiveCoachScreen';
import { RoundSummaryScreen } from './screens/RoundSummaryScreen';
import { ProgressScreen } from './screens/ProgressScreen';
import { TalkToCoachScreen } from './screens/TalkToCoachScreen';
import { PlansScreen } from './screens/PlansScreen';
import { ProfileScreen } from './screens/ProfileScreen';
import { RoundReview } from './types';
import { BoxingClub, LIMITLESS_BOXING_CLUB } from './data/clubs';
import { GUIDED_ONBOARDING_COPY, Language, loadLanguage, saveLanguage } from './lib/i18n';
import { VoiceCoach, audioQueue, loadVoiceCoach, saveVoiceCoach } from './lib/audioQueue';
import {
  WorkoutRecord,
  loadWorkouts,
  mergeWorkoutsById,
  recordFinishedRound,
  toLocalDateKey,
} from './lib/activity';
import {
  UsageScreenKey,
  UsageTimer,
  isAdultUsageTrackingAllowed,
} from './lib/usageTimer';
import { loadSkipReasons } from './lib/skipReasons';
import { Stance, loadStance, saveStance } from './live/reference';
import {
  CLUB_MEMBERSHIP_CHANGED_EVENT,
  CLUB_MEMBERSHIP_STORAGE_KEY,
  ClubMembership,
  leaveClub,
  loadClubMembership,
} from './lib/clubMembership';
import { CLUB_STORE_CHANGED_EVENT } from './lib/clubStore';
import {
  AccountDivision,
  canRoleAccessTab,
  isCoachPortalTab,
  resolveEffectiveRole,
} from './lib/rbac';
import {
  GearMode,
  getFirstName,
  loadGearMode,
  loadUserName,
  sanitizeUserName,
  saveGearMode,
  saveUserName,
} from './lib/userProfile';
import {
  PLAN_CHANGED_EVENT,
  PLAN_STORAGE_KEY,
  PlanStatus,
  activateProTrialInPlan,
  applyClubPlanAccess,
  cancelProInPlan,
  getCalendarMonthKey,
  getMonthlyAiReviewStatus,
  isDebugUrl,
  loadMonthlyAiReviewUsage,
  loadOrInitPlan,
  recordMonthlyAiReview,
  setProPlan,
  setSimulateDay31,
  setSubscriptionStatus,
  syncPlanWithProfile,
  unlockProPlan,
} from './lib/plan';
import {
  PricingRegion,
  detectCountry,
  getRegion,
  normalizeCountryCode,
} from './config/pricing';
import { parseJoinInviteFromLocation } from './lib/clubInvites';
import { PILOT_MODE } from './config/pilot';
import {
  hasAcceptedHealthDisclaimerToday,
  markHealthDisclaimerAcceptedToday,
} from './lib/healthDisclaimerDaily';
import { applyPilotAiTrial } from './lib/aiTrial';
import { resolveStudentAccess } from './lib/studentAccess';
import type { ClubPlanMediaDoc } from './lib/planMedia';
import { isPilotApprovedClub } from './lib/pilotClubs';
import {
  getFeatureFlags,
  parseRequestedTabFromLocation,
  resolveAuthorizedTab,
} from './lib/featureAccess';
import {
  AuthUserSummary,
  PendingAuthRole,
  clearPendingAuthRole,
  completeEmailLinkSignIn,
  completeGoogleRedirectSignIn,
  deleteCurrentAuthUser,
  loadPendingAuthRole,
  savePendingAuthRole,
  sendEmailSignInLink,
  signInWithGoogle,
  signInWithGoogleRedirect,
  signOutUser,
  subscribeToAuthState,
} from './lib/firebase';
import {
  AccountRole,
  CreateCoachClubInput,
  FirestoreClubDoc,
  FirestoreUserDoc,
  StoreBackend,
  UserAgeGroup,
  buildFallbackLocalUser,
  chooseUserRole,
  createCoachClubForUser,
  deleteUserAccountData,
  deleteUserUsageHistory,
  formatFirestoreActionError,
  getBillingAdapterForBackend,
  getDefaultStoreBackend,
  isClubPlanEntitled,
  joinClubAsUser,
  joinClubWaitlistAsUser,
  joinPilotClubOneTap,
  leaveHomeClubAsUser,
  recordConsentedSessionSummary,
  recordUserAiReview,
  redeemClubClaimCode,
  redeemClubInviteByCode,
  saveCoachProfileAsCoach,
  saveWorkoutToCloudIfAllowed,
  setCoachAlsoTrains,
  setCoachShareConsent,
  syncUserOnSignIn,
  syncWorkoutsOnSignIn,
  toBoxingClubModel,
  updateUserAgeGroup,
  updateUserCountry,
  updateUserSubscriptionPreview,
  updateUserUsageTrackingEnabled,
} from './lib/firestoreStore';

function coachTabToSection(tab: TabType): CoachPortalSection {
  switch (tab) {
    case 'coach_my_page':
      return 'my_page';
    case 'coach_videos':
      return 'videos';
    case 'coach_students':
      return 'students';
    case 'coach_monitor':
    case 'coach':
      return 'monitor';
    default:
      return 'club';
  }
}

function sectionToCoachTab(section: CoachPortalSection): TabType {
  switch (section) {
    case 'my_page':
      return 'coach_my_page';
    case 'videos':
      return 'coach_videos';
    case 'students':
      return 'coach_students';
    case 'monitor':
      return 'coach_monitor';
    default:
      return 'coach_club';
  }
}

function tabToUsageScreen(tab: TabType, inActiveWorkout: boolean): UsageScreenKey {
  if (inActiveWorkout) return 'workout';
  switch (tab) {
    case 'home':
      return 'home';
    case 'train':
      return 'train';
    case 'clubs':
      return 'clubs';
    case 'progress':
      return 'progress';
    case 'talk':
    case 'coach':
    case 'coach_my_page':
    case 'coach_club':
    case 'coach_videos':
    case 'coach_students':
    case 'coach_monitor':
      return 'coaches';
    case 'live':
    case 'summary':
      return 'live';
    default:
      return 'profile';
  }
}

function resolveInitialNavigation(
  plan: PlanStatus,
  division: AccountDivision,
  hasClub: boolean,
): { tab: TabType; blockedReason: string | null } {
  const defaultTab: TabType = division === 'coach' ? 'coach_club' : 'train';
  if (typeof window === 'undefined') {
    return { tab: defaultTab, blockedReason: null };
  }
  const requested = parseRequestedTabFromLocation(window.location.search, window.location.hash);
  if (!requested) {
    return { tab: defaultTab, blockedReason: null };
  }
  const role = resolveEffectiveRole(division, hasClub);
  if (!canRoleAccessTab(role, requested)) {
    return { tab: defaultTab, blockedReason: null };
  }
  const result = resolveAuthorizedTab(plan, requested);
  return {
    tab: result.tab,
    blockedReason: result.blocked ? (result.reason ?? null) : null,
  };
}

export interface AppProps {
  /** Optional pre-authenticated user (used in unit/SSR tests; undefined subscribes to Firebase Auth). */
  initialUser?: FirestoreUserDoc | null;
  /** Optional custom StoreBackend (used in unit/SSR tests). */
  storeBackend?: StoreBackend;
  /** Optional initial plan override (used in unit tests). */
  initialPlanStatus?: PlanStatus;
  /** Optional initial admin flag (used in unit tests). */
  initialIsAdmin?: boolean;
  /** Optional preloaded club docs (used in unit tests). */
  initialClubDocs?: FirestoreClubDoc[];
  /** Optional custom Google sign-in handler (used in unit tests). */
  googleSignInOverride?: () => Promise<AuthUserSummary | null>;
  /** Optional Firestore sign-in sync timeout in ms (used in unit tests). */
  syncTimeoutMs?: number;
}

export const SIGN_IN_SYNC_TIMEOUT_MS = 8000;

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), timeoutMs);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

export const App: React.FC<AppProps> = ({
  initialUser,
  storeBackend,
  initialPlanStatus,
  initialIsAdmin,
  initialClubDocs,
  googleSignInOverride,
  syncTimeoutMs = SIGN_IN_SYNC_TIMEOUT_MS,
}) => {
  const backend = storeBackend ?? getDefaultStoreBackend();
  const [authUser, setAuthUser] = useState<FirestoreUserDoc | null>(() =>
    initialUser !== undefined ? initialUser : null,
  );
  const [lastAuthSummary, setLastAuthSummary] = useState<AuthUserSummary | null>(() =>
    initialUser
      ? { uid: initialUser.uid, email: initialUser.email, displayName: initialUser.name }
      : null,
  );
  const [authError, setAuthError] = useState<unknown>(null);
  const [syncFailed, setSyncFailed] = useState<boolean>(false);
  const [syncRetrying, setSyncRetrying] = useState<boolean>(false);
  const [pendingAuthRole, setPendingAuthRole] = useState<PendingAuthRole | null>(
    () => loadPendingAuthRole(),
  );
  const [needsEmailLinkConfirmation, setNeedsEmailLinkConfirmation] = useState<boolean>(false);

  const [planStatus, setPlanStatus] = useState<PlanStatus>(() => {
    if (initialPlanStatus) return initialPlanStatus;
    const initialCountry = initialUser?.country ?? detectCountry();
    const initialRegion = getRegion(initialCountry);
    if (initialUser?.trialStartIso || typeof initialUser?.isSubscribed === 'boolean') {
      return syncPlanWithProfile({
        trialStartIso: initialUser.trialStartIso,
        isSubscribed: initialUser.isSubscribed,
        country: initialCountry,
      });
    }
    return loadOrInitPlan(undefined, Date.now(), initialRegion);
  });
  const [aiReviewUsage, setAiReviewUsage] = useState(() =>
    initialUser?.aiReviewUsage ?? loadMonthlyAiReviewUsage(),
  );
  const [clubMembership, setClubMembership] = useState<ClubMembership | null>(() => loadClubMembership());
  const [loadedClubDocs, setLoadedClubDocs] = useState<FirestoreClubDoc[]>(() => initialClubDocs ?? []);
  const [accessibleClubs, setAccessibleClubs] = useState<BoxingClub[]>(() =>
    initialClubDocs && initialClubDocs.length > 0
      ? initialClubDocs.filter((c) => c.status !== 'disabled').map((c) => toBoxingClubModel(c, []))
      : [LIMITLESS_BOXING_CLUB],
  );

  const userCountry = normalizeCountryCode(authUser?.country ?? detectCountry());
  const userRegion: PricingRegion = getRegion(userCountry);
  const aiReviewStatus = getMonthlyAiReviewStatus(authUser?.aiReviewUsage ?? aiReviewUsage);
  const creditUsedThisMonth = Boolean(
    authUser?.coachCreditUsedMonth && authUser.coachCreditUsedMonth === getCalendarMonthKey(),
  );

  const hasEntitledClubPlan = Boolean(
    authUser &&
      loadedClubDocs.some(
        (c) =>
          (authUser.clubIds.includes(c.id) || authUser.primaryClubId === c.id) &&
          isClubPlanEntitled(c),
      ),
  );
  // Pilot: members of an approved pilot club keep AI tracking while they are members.
  const hasApprovedPilotClub = Boolean(
    authUser &&
      loadedClubDocs.some(
        (c) =>
          (authUser.clubIds.includes(c.id) || authUser.primaryClubId === c.id) &&
          isPilotApprovedClub(c),
      ),
  );
  const effectivePlanStatus = PILOT_MODE
    ? applyPilotAiTrial(planStatus, {
        trialStartIso: planStatus.trialStartIso,
        region: planStatus.region,
        // A legacy club plan (admin-set 'active' or the 31-day club trial) still counts.
        pilotClubMember: hasApprovedPilotClub || hasEntitledClubPlan,
      })
    : applyClubPlanAccess(planStatus, hasEntitledClubPlan);

  const accountDivision: AccountDivision = authUser?.role === 'coach' ? 'coach' : 'boxer';
  const hasClub = Boolean(clubMembership || (authUser && authUser.clubIds.length > 0));
  const [initialNav] = useState(() =>
    resolveInitialNavigation(effectivePlanStatus, accountDivision, hasClub),
  );

  const [currentTab, setCurrentTab] = useState<TabType>(initialNav.tab);
  const [accessBlockedNotice, setAccessBlockedNotice] = useState<string | null>(initialNav.blockedReason);
  const [currentReview, setCurrentReview] = useState<RoundReview | null>(null);
  const [language, setLanguage] = useState<Language>(() => loadLanguage());
  const [voiceCoach, setVoiceCoach] = useState<VoiceCoach>(() => loadVoiceCoach());
  const [userName, setUserName] = useState<string>(() =>
    initialUser?.name ? sanitizeUserName(initialUser.name) : loadUserName(),
  );
  const [gearMode, setGearMode] = useState<GearMode>(() => loadGearMode());
  const [stance, setStance] = useState<Stance>(() => loadStance());
  const [activityVersion, setActivityVersion] = useState<number>(0);
  const [healthAccepted, setHealthAccepted] = useState<boolean>(() =>
    hasAcceptedHealthDisclaimerToday(initialUser?.uid ?? null) ||
    hasAcceptedHealthToday(initialUser?.uid ?? null),
  );
  const [clubJoinHistoryIso, setClubJoinHistoryIso] = useState<string[]>(() => {
    try {
      const raw =
        typeof window !== 'undefined'
          ? window.localStorage.getItem('roundone_club_join_history_v1')
          : null;
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.filter((x): x is string => typeof x === 'string');
      }
    } catch {
      // ignore
    }
    const seed: string[] = [];
    if (initialUser?.lastClubJoinedAt) seed.push(initialUser.lastClubJoinedAt);
    else if (initialUser?.homeClubChangedAt) seed.push(initialUser.homeClubChangedAt);
    return seed;
  });
  const [publicClubs, setPublicClubs] = useState<PublicClubDoc[]>([]);
  const [coachProfilesByUid, setCoachProfilesByUid] = useState<Record<string, CoachProfileDoc>>({});
  const [hasUsedProTrial, setHasUsedProTrial] = useState<boolean>(false);
  const handleAcceptHealth = () => {
    markHealthDisclaimerAcceptedToday(authUser?.uid ?? null);
    recordHealthAcceptedToday(authUser?.uid ?? null);
    setHealthAccepted(true);
  };
  useEffect(() => {
    if (authUser?.uid && (hasAcceptedHealthDisclaimerToday(authUser.uid) || hasAcceptedHealthToday(authUser.uid))) {
      setHealthAccepted(true);
    }
  }, [authUser?.uid]);
  const [consentPromptClub, setConsentPromptClub] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState<boolean>(() => initialIsAdmin === true);
  const [clubNotice, setClubNotice] = useState<string | null>(null);
  const [cloudWorkouts, setCloudWorkouts] = useState<WorkoutRecord[] | null>(null);
  const [clubPlanMediaByDay, setClubPlanMediaByDay] = useState<Record<number, ClubPlanMediaDoc>>({});
  const [inActiveWorkout, setInActiveWorkout] = useState<boolean>(false);
  const [openCreateClubOnProfile, setOpenCreateClubOnProfile] = useState<boolean>(false);
  const [guideForceOpen, setGuideForceOpen] = useState<boolean>(false);
  const [guideDismissedKey, setGuideDismissedKey] = useState<string | null>(null);
  const usageTimerRef = useRef<UsageTimer | null>(null);
  const lastSignedInUidRef = useRef<string | null>(initialUser?.uid ?? null);
  const debugMode = isDebugUrl();

  const activeApprovedClubId = authUser
    ? loadedClubDocs.find(
        (c) =>
          (authUser.clubIds.includes(c.id) || authUser.primaryClubId === c.id) &&
          (isPilotApprovedClub(c) || isClubPlanEntitled(c)),
      )?.id ?? null
    : null;
  const personalSubscribed = planStatus.isPro === true && planStatus.grantedByClubPlan !== true;
  const studentAccess = resolveStudentAccess({
    trialStartIso: planStatus.trialStartIso,
    region: planStatus.region,
    isSubscribed: personalSubscribed,
    activeApprovedClubId,
    simulateExpired: planStatus.simulateDay31 === true,
    pilotMode: PILOT_MODE,
  });

  const effectiveRole = resolveEffectiveRole(accountDivision, hasClub);
  const features = getFeatureFlags(effectivePlanStatus);

  // Load per-club 30-day plan coach videos for the student's active club (or Limitless during 14-day trial)
  useEffect(() => {
    const clubId = studentAccess.canWatchCoachVideos ? studentAccess.coachVideoClubId : null;
    if (!authUser || !clubId || !backend.listClubPlanMedia) {
      setClubPlanMediaByDay({});
      return;
    }
    let active = true;
    void backend
      .listClubPlanMedia(clubId)
      .then((docs) => {
        if (!active) return;
        const map: Record<number, ClubPlanMediaDoc> = {};
        for (const d of docs) {
          map[d.day] = d;
        }
        setClubPlanMediaByDay(map);
      })
      .catch(() => {
        if (active) setClubPlanMediaByDay({});
      });
    return () => {
      active = false;
    };
  }, [authUser?.uid, studentAccess.canWatchCoachVideos, studentAccess.coachVideoClubId, backend]);

  const refreshClubsForUser = useCallback(
    async (user: FirestoreUserDoc) => {
      try {
        const clubDocs = await backend.listClubsForUser(user);
        setLoadedClubDocs(clubDocs);
        const activeDocs = clubDocs.filter((c) => c.status !== 'disabled');
        const models = await Promise.all(
          activeDocs.map(async (cDoc) => {
            const vids = await backend.listClubVideos(cDoc.id).catch(() => []);
            return toBoxingClubModel(cDoc, vids);
          }),
        );
        // Limitless Boxing is a bundled partner club with local video assets.
        // Keep it available if a deployment has not seeded its Firestore club
        // document yet; a present disabled document is still excluded above.
        const hasDisabledLimitless = clubDocs.some(
          (c) => c.id === LIMITLESS_BOXING_CLUB.id && c.status === 'disabled',
        );
        setAccessibleClubs(
          models.length > 0
            ? models
            : hasDisabledLimitless
              ? []
              : [LIMITLESS_BOXING_CLUB],
        );
        if (backend.listPublicClubs) {
          const pubList = await backend.listPublicClubs().catch(() => []);
          setPublicClubs(pubList);
        }
        if (backend.listCoachProfiles) {
          const profiles = await backend.listCoachProfiles().catch(() => []);
          const byUid: Record<string, CoachProfileDoc> = {};
          for (const p of profiles) {
            byUid[p.coachUid] = p;
          }
          setCoachProfilesByUid(byUid);
        }
      } catch {
        setAccessibleClubs([LIMITLESS_BOXING_CLUB]);
      }
    },
    [backend],
  );

  const tryRedeemJoinInviteFromUrl = useCallback(
    async (user: FirestoreUserDoc): Promise<FirestoreUserDoc> => {
      if (typeof window === 'undefined') return user;
      const parsed = parseJoinInviteFromLocation(window.location.pathname, window.location.search);
      if (!parsed) return user;
      try {
        const { user: updated } = await redeemClubInviteByCode(
          user,
          parsed.clubId,
          parsed.code,
          backend,
        );
        setClubNotice('Invite accepted! You have joined your home club.');
        setCurrentTab('clubs');
        if (typeof window.history?.replaceState === 'function') {
          window.history.replaceState({}, '', '/');
        }
        return updated;
      } catch (err) {
        setClubNotice(formatFirestoreActionError(err, 'invite'));
        if (typeof window.history?.replaceState === 'function') {
          window.history.replaceState({}, '', '/');
        }
        return user;
      }
    },
    [backend],
  );

  const applySyncedUser = useCallback(
    async (syncedRaw: FirestoreUserDoc, adminFlag: boolean) => {
      let synced = await tryRedeemJoinInviteFromUrl(syncedRaw);
      const chosenPreSignInRole = loadPendingAuthRole();
      if (synced.roleChosenAt === null && chosenPreSignInRole) {
        try {
          synced = await chooseUserRole(synced, chosenPreSignInRole, backend);
        } catch {
          // If Firestore write fails (e.g. offline), apply locally
          synced = {
            ...synced,
            role: chosenPreSignInRole,
            roleChosenAt: new Date().toISOString(),
          };
        }
      }
      setAuthUser(synced);
      setIsAdmin(adminFlag);
      if (hasAcceptedHealthToday(synced.uid)) {
        setHealthAccepted(true);
      }
      const proBilling = backend.getProBilling
        ? await backend.getProBilling(synced.uid).catch(() => null)
        : null;
      if (proBilling?.trialStartIso) {
        setHasUsedProTrial(true);
      }
      setPlanStatus(
        syncPlanWithProfile({
          trialStartIso: proBilling?.trialStartIso ?? synced.trialStartIso,
          trialEndsAt: proBilling?.trialEndsAt ?? null,
          activeUntil: proBilling?.activeUntil ?? null,
          proStatus: proBilling?.proStatus ?? null,
          isSubscribed: proBilling ? proBilling.proStatus === 'active' : synced.isSubscribed,
          country: synced.country,
        }),
      );
      if (synced.aiReviewUsage) {
        setAiReviewUsage(synced.aiReviewUsage);
      }
      if (synced.pendingClubNotice?.message) {
        setClubNotice(synced.pendingClubNotice.message);
      }
      if (synced.primaryClubId === null) {
        const localMem = loadClubMembership();
        if (localMem && !synced.clubIds.includes(localMem.clubId)) {
          leaveClub();
          setClubMembership(null);
        }
      }
      const savedLocalName = loadUserName();
      const effectiveName = synced.name || savedLocalName;
      setUserName(effectiveName);
      if (effectiveName) saveUserName(effectiveName);
      const prevUid = lastSignedInUidRef.current;
      const isNewSignIn = prevUid !== synced.uid;
      lastSignedInUidRef.current = synced.uid;
      if (
        isNewSignIn &&
        !parseJoinInviteFromLocation(
          typeof window !== 'undefined' ? window.location.pathname : '',
          typeof window !== 'undefined' ? window.location.search : '',
        )
      ) {
        setCurrentTab(synced.role === 'coach' ? 'coach_club' : 'train');
      }
      await refreshClubsForUser(synced);
      void syncWorkoutsOnSignIn(synced, backend)
        .then(({ workouts }) => {
          setCloudWorkouts(workouts);
          setActivityVersion((v) => v + 1);
        })
        .catch(() => undefined);
      if (synced.clubIds.length > 0 && synced.coachShareConsent === null && synced.role !== 'coach') {
        setConsentPromptClub('your club');
      }
    },
    [backend, refreshClubsForUser, tryRedeemJoinInviteFromUrl],
  );

  const syncAuthenticatedUserWithFallback = useCallback(
    async (summary: AuthUserSummary) => {
      setLastAuthSummary(summary);
      try {
        const [synced, adminFlag] = await withTimeout(
          Promise.all([
            syncUserOnSignIn(summary, backend),
            backend.isAdmin(summary.uid).catch(() => false),
          ]),
          syncTimeoutMs,
          'Sign-in server sync timed out',
        );
        setSyncFailed(false);
        setAuthError(null);
        await applySyncedUser(synced, adminFlag);
      } catch (err) {
        console.error('Sign-in Firestore sync failed; entering app with local profile:', err);
        const fallbackUser = buildFallbackLocalUser(summary);
        setSyncFailed(true);
        setAuthError(null);
        await applySyncedUser(fallbackUser, false);
      }
    },
    [applySyncedUser, backend, syncTimeoutMs],
  );

  useEffect(() => {
    if (initialUser !== undefined) {
      if (initialUser) {
        if (initialUser.pendingClubNotice?.message) {
          setClubNotice(initialUser.pendingClubNotice.message);
        }
        if (initialIsAdmin === undefined) {
          void backend.isAdmin(initialUser.uid).then(setIsAdmin).catch(() => setIsAdmin(false));
        }
        if (!initialClubDocs) {
          void refreshClubsForUser(initialUser);
        }
        void syncWorkoutsOnSignIn(initialUser, backend)
          .then(({ workouts }) => {
            setCloudWorkouts(workouts);
          })
          .catch(() => undefined);
      }
      return;
    }

    // Complete pending mobile redirect sign-in once on startup
    void completeGoogleRedirectSignIn()
      .then(async (redirectSummary) => {
        if (redirectSummary) {
          await syncAuthenticatedUserWithFallback(redirectSummary);
        }
      })
      .catch((err) => {
        console.error('Google redirect sign-in failed:', err);
        setAuthError(err);
      });

    // Complete passwordless email link sign-in if opened from an email link
    void completeEmailLinkSignIn()
      .then(async (res) => {
        if (res.status === 'needs_email') {
          setNeedsEmailLinkConfirmation(true);
        } else if (res.status === 'signed_in') {
          setNeedsEmailLinkConfirmation(false);
          await syncAuthenticatedUserWithFallback(res.user);
        }
      })
      .catch((err) => {
        console.error('Email link sign-in failed:', err);
        setAuthError(err);
      });

    const unsub = subscribeToAuthState(async (summary) => {
      if (!summary) {
        lastSignedInUidRef.current = null;
        setAuthUser(null);
        setLastAuthSummary(null);
        setIsAdmin(false);
        setSyncFailed(false);
        return;
      }
      await syncAuthenticatedUserWithFallback(summary);
    });
    return unsub;
  }, [
    backend,
    initialClubDocs,
    initialIsAdmin,
    initialUser,
    refreshClubsForUser,
    syncAuthenticatedUserWithFallback,
  ]);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    if (pendingAuthRole) savePendingAuthRole(pendingAuthRole);
    const signInFn = googleSignInOverride ?? (() => signInWithGoogle());
    const summary = await signInFn();
    if (!summary) {
      // Redirect flow started; browser will navigate and return via getRedirectResult
      return;
    }
    await syncAuthenticatedUserWithFallback(summary);
  };

  const handleGoogleRedirectSignIn = async () => {
    setAuthError(null);
    if (pendingAuthRole) savePendingAuthRole(pendingAuthRole);
    await signInWithGoogleRedirect();
  };

  const handleSendEmailLink = async (email: string) => {
    setAuthError(null);
    if (pendingAuthRole) savePendingAuthRole(pendingAuthRole);
    await sendEmailSignInLink(email);
  };

  const handleCompleteEmailLink = async (email: string) => {
    setAuthError(null);
    const res = await completeEmailLinkSignIn(email);
    if (res.status === 'signed_in') {
      setNeedsEmailLinkConfirmation(false);
      await syncAuthenticatedUserWithFallback(res.user);
    }
  };

  const handleSwitchRole = async (nextRole: AccountRole) => {
    if (!authUser) return;
    const updated = await chooseUserRole(authUser, nextRole, backend);
    setAuthUser(updated);
    setCurrentTab(updated.role === 'coach' ? 'coach_club' : 'home');
  };

  const handleToggleCoachAlsoTrains = async (enabled: boolean) => {
    if (!authUser) return;
    const updated = await setCoachAlsoTrains(authUser, enabled, backend);
    setAuthUser(updated);
  };

  const handleRetrySync = async () => {
    const summary =
      lastAuthSummary ??
      (authUser
        ? { uid: authUser.uid, email: authUser.email, displayName: authUser.name }
        : null);
    if (!summary) return;
    setSyncRetrying(true);
    try {
      await syncAuthenticatedUserWithFallback(summary);
    } finally {
      setSyncRetrying(false);
    }
  };

  const handleSelectTab = useCallback(
    (requestedTab: TabType) => {
      if (requestedTab === 'admin' && !isAdmin) {
        return;
      }
      if (!canRoleAccessTab(effectiveRole, requestedTab)) {
        setCurrentTab(requestedTab);
        return;
      }
      const resolution = resolveAuthorizedTab(effectivePlanStatus, requestedTab);
      if (resolution.blocked) {
        setAccessBlockedNotice(resolution.reason ?? null);
        setCurrentTab(resolution.tab);
        return;
      }
      setAccessBlockedNotice(null);
      setCurrentTab(resolution.tab);
    },
    [effectivePlanStatus, effectiveRole, isAdmin],
  );

  useEffect(() => {
    const syncPlan = () => setPlanStatus(loadOrInitPlan());
    const syncClub = () => {
      setClubMembership(loadClubMembership());
      setActivityVersion((v) => v + 1);
      if (authUser) void refreshClubsForUser(authUser);
    };
    const handleStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === PLAN_STORAGE_KEY) syncPlan();
      if (e.key === null || e.key === CLUB_MEMBERSHIP_STORAGE_KEY) syncClub();
    };
    window.addEventListener(PLAN_CHANGED_EVENT, syncPlan);
    window.addEventListener(CLUB_MEMBERSHIP_CHANGED_EVENT, syncClub);
    window.addEventListener(CLUB_STORE_CHANGED_EVENT, syncClub);
    window.addEventListener('storage', handleStorage);
    window.addEventListener('focus', syncPlan);
    return () => {
      window.removeEventListener(PLAN_CHANGED_EVENT, syncPlan);
      window.removeEventListener(CLUB_MEMBERSHIP_CHANGED_EVENT, syncClub);
      window.removeEventListener(CLUB_STORE_CHANGED_EVENT, syncClub);
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('focus', syncPlan);
    };
  }, [authUser, refreshClubsForUser]);

  useEffect(() => {
    const handleHashChange = () => {
      const requested = parseRequestedTabFromLocation(window.location.search, window.location.hash);
      if (requested) {
        handleSelectTab(requested);
      }
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [handleSelectTab]);

  // Adult-only usage timer (starts only when signed in, 18+, and enabled)
  useEffect(() => {
    if (!authUser || !isAdultUsageTrackingAllowed(authUser)) {
      usageTimerRef.current?.stop(false);
      usageTimerRef.current = null;
      return;
    }
    const timer = new UsageTimer({
      uid: authUser.uid,
      ageGroup: authUser.ageGroup,
      usageTrackingEnabled: authUser.usageTrackingEnabled,
      initialScreen: tabToUsageScreen(currentTab, inActiveWorkout),
      onFlushVisit: async (payload) => {
        await backend.recordUsageVisit(payload).catch(() => undefined);
      },
    });
    usageTimerRef.current = timer;
    timer.start();
    return () => {
      timer.stop(true);
      if (usageTimerRef.current === timer) {
        usageTimerRef.current = null;
      }
    };
  }, [authUser?.uid, authUser?.ageGroup, authUser?.usageTrackingEnabled, backend]);

  useEffect(() => {
    usageTimerRef.current?.setScreen(tabToUsageScreen(currentTab, inActiveWorkout));
  }, [currentTab, inActiveWorkout]);

  const handleToggleLanguage = () => {
    const next: Language = language === 'en' ? 'ta' : 'en';
    setLanguage(next);
    saveLanguage(next);
  };

  const handleChangeVoiceCoach = (next: VoiceCoach) => {
    setVoiceCoach(next);
    saveVoiceCoach(next);
    audioQueue.setVoice(next);
  };

  const handleChangeUserName = async (next: string) => {
    const clean = saveUserName(next);
    setUserName(clean);
    if (authUser) {
      const updated = { ...authUser, name: clean, updatedAt: new Date().toISOString() };
      setAuthUser(updated);
      await backend.setUser(updated);
    }
  };

  const handleChangeGearMode = (next: GearMode) => {
    setGearMode(saveGearMode(next));
  };

  const handleChangeStance = (next: Stance) => {
    setStance(next);
    saveStance(next);
  };

  const handleChangeConsent = async (consent: boolean) => {
    if (!authUser) return;
    const updated = await setCoachShareConsent(authUser, consent, backend);
    setAuthUser(updated);
    setConsentPromptClub(null);
  };

  const handleChangeAgeGroup = async (ageGroup: UserAgeGroup, guardianConsent?: boolean) => {
    if (!authUser) return;
    let updated: FirestoreUserDoc;
    try {
      updated = await updateUserAgeGroup(authUser, ageGroup, guardianConsent, backend);
    } catch (err) {
      console.warn('Could not sync ageGroup to Firestore; applying locally:', err);
      updated = {
        ...authUser,
        ageGroup,
        guardianConsent: ageGroup === 'under18' ? (guardianConsent ?? authUser.guardianConsent ?? false) : null,
        usageTrackingEnabled: ageGroup === 'adult',
        updatedAt: new Date().toISOString(),
      };
    }
    setAuthUser(updated);
    if (ageGroup === 'adult' || guardianConsent === true) {
      void syncWorkoutsOnSignIn(updated, backend)
        .then(({ workouts }) => {
          setCloudWorkouts(workouts);
          setActivityVersion((v) => v + 1);
        })
        .catch(() => undefined);
    }
  };

  const handleChangeUsageTracking = async (enabled: boolean) => {
    if (!authUser) return;
    if (!enabled) {
      usageTimerRef.current?.stop(false);
      usageTimerRef.current = null;
    }
    const updated = await updateUserUsageTrackingEnabled(authUser, enabled, backend);
    setAuthUser(updated);
  };

  const handleDeleteUsageHistory = async () => {
    if (!authUser) return;
    usageTimerRef.current?.stop(false);
    usageTimerRef.current = null;
    await deleteUserUsageHistory(authUser, backend);
  };

  const handleWorkoutSaved = useCallback(
    (record: WorkoutRecord) => {
      setCloudWorkouts((prev) => mergeWorkoutsById(prev ?? loadWorkouts(), [record]));
      setActivityVersion((v) => v + 1);
      if (authUser) {
        void saveWorkoutToCloudIfAllowed(authUser, record, backend).catch(() => undefined);
      }
    },
    [authUser, backend],
  );

  const handleCreateClubFromProfile = async (input: CreateCoachClubInput) => {
    if (!authUser) return;
    const result = await createCoachClubForUser(authUser, input, backend);
    setAuthUser(result.user);
    await refreshClubsForUser(result.user);
    setCurrentTab('coach_club');
  };

  const handleClaimClubFromProfile = async (code: string) => {
    if (!authUser) return;
    const result = await redeemClubClaimCode(authUser, code, backend);
    setAuthUser(result.user);
    await refreshClubsForUser(result.user);
    setCurrentTab('coach_club');
  };

  const handleSignOut = async () => {
    await signOutUser();
    lastSignedInUidRef.current = null;
    setAuthUser(null);
    setCurrentTab('home');
  };

  const handleDeleteAccount = async () => {
    if (!authUser) return;
    await deleteUserAccountData(authUser, backend);
    leaveClub();
    saveUserName('');
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem('roundone_program_progress_v1');
        window.localStorage.removeItem('roundone_skip_reasons_v1');
        window.localStorage.removeItem('roundone_workouts_v1');
      }
    } catch {
      // ignore storage errors
    }
    await deleteCurrentAuthUser();
    lastSignedInUidRef.current = null;
    setAuthUser(null);
    setClubMembership(null);
    setCurrentTab('home');
  };

  const handleRoundScoredInWorkout = (review: RoundReview) => {
    const saved = recordFinishedRound(review, {
      title: 'Guided Boxing Round',
      category: 'guided',
      clubId: authUser?.primaryClubId ?? undefined,
    });
    handleWorkoutSaved(saved);
    setCurrentReview(review);
  };

  const handleSessionLogged = async (info: {
    programId: string;
    programName: string;
    sessionNumber: number;
    minutes: number;
    avgFormScore?: number;
  }) => {
    setActivityVersion((v) => v + 1);
    if (authUser?.coachShareConsent === true) {
      const now = new Date();
      await recordConsentedSessionSummary(
        authUser,
        {
          date: toLocalDateKey(now),
          finishedAt: now.toISOString(),
          programId: info.programId,
          programName: info.programName,
          sessionNumber: info.sessionNumber,
          minutes: info.minutes,
          cameraScoreSummary:
            info.avgFormScore !== undefined
              ? { avgScore: info.avgFormScore, punches: currentReview?.punch_count ?? 0 }
              : null,
          skipReasons: loadSkipReasons(),
        },
        backend,
      );
    }
  };

  const handleFinishRound = async (review: RoundReview, startedAt?: string) => {
    const saved = recordFinishedRound(review, {
      title: review.camera ? 'AI Coach Round' : 'Boxing Round',
      category: 'live_box',
      startedAt,
      clubId: authUser?.primaryClubId ?? undefined,
    });
    handleWorkoutSaved(saved);
    const localRev = recordMonthlyAiReview(authUser?.aiReviewUsage ?? aiReviewUsage);
    setAiReviewUsage(localRev.usage);
    if (authUser) {
      const updatedRev = await recordUserAiReview(authUser, backend).catch(() => null);
      if (updatedRev?.recorded) {
        setAuthUser(updatedRev.user);
      }
    }
    setCurrentReview(review);
    setCurrentTab('summary');
    if (authUser?.coachShareConsent === true) {
      const now = new Date();
      await recordConsentedSessionSummary(
        authUser,
        {
          date: toLocalDateKey(now),
          finishedAt: now.toISOString(),
          programId: 'live-ai-box',
          programName: 'AI Coach',
          sessionNumber: 1,
          minutes: Math.max(1, Math.round(review.duration_sec / 60)),
          cameraScoreSummary:
            review.camera && typeof review.camera.avg_form_score === 'number'
              ? { avgScore: review.camera.avg_form_score, punches: review.punch_count }
              : null,
          skipReasons: loadSkipReasons(),
        },
        backend,
      );
    }
  };

  const handleJoinClubInCloud = async (club: BoxingClub) => {
    if (!authUser) return;
    const updated =
      PILOT_MODE && club.pilotApproved
        ? await joinPilotClubOneTap(authUser, club.id, { joinedVia: 'link' }, backend)
        : await joinClubAsUser(authUser, club.id, backend);
    setAuthUser(updated);
    if (updated.coachShareConsent === null) {
      setConsentPromptClub(club.name);
    }
  };

  const handleLeaveClubInCloud = async (club: BoxingClub) => {
    if (!authUser) return;
    const updated = await leaveHomeClubAsUser(authUser, club.id, backend);
    setAuthUser(updated);
  };

  const handleChangeCountry = async (nextCountry: string) => {
    const clean = normalizeCountryCode(nextCountry);
    const nextRegion = getRegion(clean);
    if (authUser) {
      const updated = await updateUserCountry(authUser, clean, backend);
      setAuthUser(updated);
      setPlanStatus(
        syncPlanWithProfile({
          trialStartIso: updated.trialStartIso,
          isSubscribed: updated.isSubscribed,
          country: updated.country,
        }),
      );
    } else {
      setPlanStatus(loadOrInitPlan(undefined, Date.now(), nextRegion));
    }
  };

  const handleUnlockPro = () => {
    if (!isAdmin) return;
    setPlanStatus(unlockProPlan(undefined, Date.now(), userRegion));
    setAccessBlockedNotice(null);
    if (authUser) {
      void updateUserSubscriptionPreview(authUser, true, backend)
        .then(setAuthUser)
        .catch(() => undefined);
    }
  };

  const handleDeactivatePro = () => {
    if (!isAdmin) return;
    setPlanStatus(setSubscriptionStatus('expired', undefined, Date.now(), userRegion));
    if (authUser) {
      void updateUserSubscriptionPreview(authUser, false, backend)
        .then(setAuthUser)
        .catch(() => undefined);
    }
  };

  const handleToggleDay31 = () => {
    setPlanStatus(setSimulateDay31(!planStatus.simulateDay31, undefined, Date.now(), userRegion));
  };

  const handleResetPro = () => {
    setPlanStatus(setProPlan(false, undefined, Date.now(), userRegion));
    if (authUser) {
      void updateUserSubscriptionPreview(authUser, false, backend)
        .then(setAuthUser)
        .catch(() => undefined);
    }
  };

  const handleStartProTrial = async () => {
    if (!authUser) return;
    const billing = getBillingAdapterForBackend(backend);
    const doc = await billing.startProTrial(authUser.uid);
    setHasUsedProTrial(true);
    if (doc.trialStartIso && doc.trialEndsAt) {
      setPlanStatus(activateProTrialInPlan(doc.trialStartIso, doc.trialEndsAt, undefined, Date.now(), userRegion));
    }
  };

  const handleCancelPro = async () => {
    if (!authUser) return;
    const billing = getBillingAdapterForBackend(backend);
    await billing.cancelPro(authUser.uid).catch(() => undefined);
    setPlanStatus(cancelProInPlan(undefined, Date.now(), userRegion));
  };

  const handleFastJoinClub = async (club: PublicClubDoc, answers: FastJoinAnswers) => {
    if (!authUser) return;
    const updatedUser = await joinClubAsUser(authUser, club.clubId, backend, new Date(), {
      requireSubscription: false,
      fastJoinAnswers: answers,
    });
    setAuthUser(updatedUser);
    await refreshClubsForUser(updatedUser);
  };

  const handleJoinWaitlist = async (club: PublicClubDoc) => {
    if (!authUser) return;
    await joinClubWaitlistAsUser(authUser, club.clubId, null, backend);
  };

  const handleStartCoachClub = async (payload: ClubOnboardingPayload) => {
    if (!authUser) return;
    const { user: coachUser, club } = await createCoachClubForUser(authUser, payload.club, backend);
    await saveCoachProfileAsCoach(
      coachUser,
      { ...payload.coachProfile, clubId: club.id },
      club,
      backend,
    );
    const billing = getBillingAdapterForBackend(backend);
    await billing.startClubPlan(club.id, coachUser.uid).catch(() => undefined);
    setAuthUser(coachUser);
    await refreshClubsForUser(coachUser);
    setCurrentTab('coach_club');
  };

  // Signed-out first screen: Role cards + Google + Email link (Marketplace v3 Part 1)
  if (!authUser) {
    return (
      <AuthGateScreen
        onGoogleSignIn={handleGoogleSignIn}
        onGoogleRedirectSignIn={handleGoogleRedirectSignIn}
        onSendEmailLink={handleSendEmailLink}
        onCompleteEmailLink={handleCompleteEmailLink}
        needsEmailLinkConfirmation={needsEmailLinkConfirmation}
        selectedRole={pendingAuthRole}
        onSelectRole={(r) => {
          setPendingAuthRole(r);
          savePendingAuthRole(r);
        }}
        onClearRole={() => {
          setPendingAuthRole(null);
          clearPendingAuthRole();
        }}
        healthAccepted={healthAccepted}
        onAcceptHealth={handleAcceptHealth}
        authError={authError}
        language={language}
      />
    );
  }

  // Fallback for users who signed in before Part 1 and have no role chosen yet
  if (authUser.roleChosenAt === null && !isAdmin && (authUser.ownedClubIds ?? []).length === 0) {
    return (
      <RoleChooserScreen
        userName={authUser.name}
        onChoose={async (pickedRole) => {
          const updated = await chooseUserRole(authUser, pickedRole, backend);
          setAuthUser(updated);
          if (pickedRole === 'coach') {
            setCurrentTab('coach_club');
          } else {
            setCurrentTab('train');
          }
        }}
      />
    );
  }

  // Ask 18+ age question once after sign-in, before Home/Train/Coach Portal
  if (authUser.ageGroup == null) {
    const ageCopy = GUIDED_ONBOARDING_COPY[language] ?? GUIDED_ONBOARDING_COPY.en;
    return (
      <div
        data-testid="age-check-prompt"
        role="region"
        aria-label="Age confirmation"
        style={{
          minHeight: '100vh',
          backgroundColor: '#f5f7fb',
          color: '#111318',
          padding: '28px 18px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <div
          className="guided-ring-active"
          style={{
            width: '100%',
            maxWidth: '400px',
            backgroundColor: '#ffffff',
            border: '2px solid #2557ff',
            borderRadius: '24px',
            padding: '24px 20px',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
          }}
        >
          <h1 style={{ margin: 0, fontSize: '20px', fontWeight: 900, color: '#111318' }}>
            {ageCopy.ageGateTitle}
          </h1>
          <p style={{ margin: 0, fontSize: '13px', color: '#64748b', lineHeight: 1.45 }}>
            {ageCopy.ageGateSubtitle}
          </p>
          <button
            type="button"
            onClick={() => void handleChangeAgeGroup('adult')}
            data-testid="age-prompt-adult-btn"
            className="touch-target"
            style={{
              width: '100%',
              minHeight: '48px',
              borderRadius: '14px',
              border: 'none',
              backgroundColor: '#2557ff',
              color: '#ffffff',
              fontSize: '15px',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            {ageCopy.ageAdultBtn}
          </button>
          <button
            type="button"
            onClick={() => void handleChangeAgeGroup('under18', false)}
            data-testid="age-prompt-under18-btn"
            className="touch-target"
            style={{
              width: '100%',
              minHeight: '48px',
              borderRadius: '14px',
              border: '1.5px solid #cbd5e1',
              backgroundColor: '#f8fafc',
              color: '#111318',
              fontSize: '15px',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            {ageCopy.ageUnder18Btn}
          </button>
        </div>
      </div>
    );
  }

  const guideRole = accountDivision === 'coach' ? 'coach' : 'student';
  const currentGuideKey = `${authUser.uid}_${guideRole}`;
  const showFirstTimeGuide =
    guideForceOpen ||
    (guideDismissedKey !== currentGuideKey && !hasSeenFirstTimeGuide(authUser.uid, guideRole));

  const renderDarkWrapper = (node: React.ReactNode) => (
    <div style={{ backgroundColor: '#0a0a0c', color: '#ffffff', minHeight: 'calc(100vh - 56px)' }}>
      {node}
    </div>
  );

  const profileFirstName = getFirstName(userName || authUser.name);

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#f5f7fb', color: '#111318', overflowX: 'hidden' }}>
      {/* Clean Light-Theme Top Bar (no public User/Coach switcher, no Subscription toggle) */}
      <div
        style={{
          maxWidth: '480px',
          margin: '0 auto',
          padding: '10px 18px 4px 18px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '8px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span style={{ fontSize: '14px', fontWeight: 900, color: '#111318', letterSpacing: '-0.02em' }}>
            RoundOne <span style={{ color: '#2557ff' }}>AI</span>
          </span>
        </div>

        {/* Right Controls: Language, Plans, Profile */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
          <button
            type="button"
            onClick={handleToggleLanguage}
            data-testid="lang-toggle"
            aria-label="Switch language between English and Tamil"
            style={{
              minHeight: '30px',
              padding: '3px 8px',
              borderRadius: '999px',
              border: '1px solid #e2e8f0',
              backgroundColor: '#ffffff',
              color: '#475569',
              fontSize: '10px',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            {language === 'en' ? 'EN · த' : 'த · EN'}
          </button>

          {accountDivision !== 'coach' && (
            <button
              type="button"
              onClick={() => handleSelectTab('plans')}
              data-testid="top-plans-btn"
              style={{
                minHeight: '30px',
                padding: '3px 9px',
                borderRadius: '999px',
                border: currentTab === 'plans' ? '1px solid #2557ff' : '1px solid #e2e8f0',
                backgroundColor: currentTab === 'plans' ? '#2557ff' : '#ffffff',
                color: currentTab === 'plans' ? '#ffffff' : '#111318',
                fontSize: '10px',
                fontWeight: 800,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '3px',
              }}
            >
              <Crown size={11} color={currentTab === 'plans' ? '#ffffff' : '#f59e0b'} />
              Plans
            </button>
          )}

          {isAdmin && (
            <button
              type="button"
              onClick={() => handleSelectTab('admin')}
              data-testid="open-admin-btn"
              style={{
                minHeight: '30px',
                padding: '3px 9px',
                borderRadius: '999px',
                border: currentTab === 'admin' ? '1px solid #2557ff' : '1px solid #c7d2fe',
                backgroundColor: currentTab === 'admin' ? '#2557ff' : '#eef2ff',
                color: currentTab === 'admin' ? '#ffffff' : '#2557ff',
                fontSize: '10px',
                fontWeight: 800,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '3px',
              }}
            >
              <ShieldCheck size={11} />
              Admin
            </button>
          )}

          <button
            type="button"
            onClick={() => handleSelectTab('profile')}
            data-testid="open-profile-btn"
            style={{
              minHeight: '30px',
              padding: '3px 10px',
              borderRadius: '999px',
              border: currentTab === 'profile' ? '1px solid #2557ff' : '1px solid #e2e8f0',
              backgroundColor: currentTab === 'profile' ? '#2557ff' : '#ffffff',
              color: currentTab === 'profile' ? '#ffffff' : '#111318',
              fontSize: '10px',
              fontWeight: 800,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
            }}
          >
            <UserRound size={11} />
            {profileFirstName || 'Profile'}
          </button>
        </div>
      </div>

      {/* Hidden QA Debug Bar (?debug=1) */}
      {debugMode && (
        <div
          data-testid="debug-plan-bar"
          style={{ maxWidth: '480px', margin: '6px auto 0 auto', padding: '0 18px' }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              backgroundColor: '#eef2ff',
              border: '1px dashed #2557ff',
              borderRadius: '10px',
              padding: '6px 10px',
              fontSize: '11px',
              color: '#1e3a8a',
            }}
          >
            <span style={{ fontWeight: 800 }}>
              DEBUG · {effectiveRole.toUpperCase()} · {planStatus.isPro ? 'Pro' : `${planStatus.daysLeft}d left`}
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <button
                type="button"
                onClick={handleToggleDay31}
                data-testid="debug-day31-toggle"
                style={{
                  minHeight: '28px',
                  padding: '3px 8px',
                  borderRadius: '6px',
                  border: 'none',
                  backgroundColor: planStatus.simulateDay31 ? '#ef4444' : '#2557ff',
                  color: '#ffffff',
                  fontSize: '10px',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                Sim Day 31: {planStatus.simulateDay31 ? 'ON' : 'OFF'}
              </button>
              {planStatus.isPro && (
                <button
                  type="button"
                  onClick={handleResetPro}
                  data-testid="debug-reset-pro"
                  style={{
                    minHeight: '28px',
                    padding: '3px 8px',
                    borderRadius: '6px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#ffffff',
                    color: '#111318',
                    fontSize: '10px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Reset Pro
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {syncFailed && (
        <div
          data-testid="sync-offline-banner"
          role="status"
          style={{ maxWidth: '480px', margin: '6px auto 0 auto', padding: '0 18px' }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              backgroundColor: '#fef2f2',
              border: '1px solid #fecaca',
              borderRadius: '12px',
              padding: '8px 12px',
              fontSize: '12px',
              fontWeight: 700,
              color: '#991b1b',
            }}
          >
            <span>Could not reach the server. Some features are limited.</span>
            <button
              type="button"
              disabled={syncRetrying}
              onClick={handleRetrySync}
              data-testid="sync-retry-btn"
              style={{
                minHeight: '28px',
                padding: '3px 10px',
                borderRadius: '8px',
                border: '1px solid #fca5a5',
                backgroundColor: '#ffffff',
                color: '#b91c1c',
                fontWeight: 800,
                fontSize: '11px',
                cursor: syncRetrying ? 'not-allowed' : 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              {syncRetrying ? 'Retrying...' : 'Retry'}
            </button>
          </div>
        </div>
      )}

      {showFirstTimeGuide && (
        <FirstTimeGuide
          role={guideRole}
          language={language}
          onDismiss={() => {
            markFirstTimeGuideSeen(authUser.uid, guideRole);
            setGuideForceOpen(false);
            setGuideDismissedKey(currentGuideKey);
          }}
        />
      )}

      {clubNotice && (
        <div
          data-testid="club-status-notice"
          role="status"
          style={{ maxWidth: '480px', margin: '6px auto 0 auto', padding: '0 18px' }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              backgroundColor: '#fff7ed',
              border: '1px solid #fed7aa',
              borderRadius: '12px',
              padding: '9px 12px',
              fontSize: '12px',
              fontWeight: 700,
              color: '#9a3412',
            }}
          >
            <span>{clubNotice}</span>
            <button
              type="button"
              onClick={() => setClubNotice(null)}
              style={{
                background: 'none',
                border: 'none',
                color: '#9a3412',
                fontWeight: 900,
                fontSize: '11px',
                cursor: 'pointer',
              }}
            >
              OK
            </button>
          </div>
        </div>
      )}

      <main>
        {isCoachPortalTab(currentTab) && (
          <CoachPortalScreen
            role={effectiveRole}
            section={coachTabToSection(currentTab)}
            coachUser={authUser}
            coachName={userName || authUser.name}
            backend={backend}
            onChangeSection={(sec) => handleSelectTab(sectionToCoachTab(sec))}
            onStoreChanged={() => {
              setClubMembership(loadClubMembership());
              setActivityVersion((v) => v + 1);
              void refreshClubsForUser(authUser);
            }}
            onSwitchToBoxer={() => handleSelectTab('home')}
          />
        )}

        {currentTab === 'home' && (
          <HomeScreen
            userName={userName || authUser.name}
            onChangeUserName={handleChangeUserName}
            planStatus={effectivePlanStatus}
            clubMembership={clubMembership}
            effectiveRole={effectiveRole}
            activityVersion={activityVersion}
            workouts={cloudWorkouts ?? undefined}
            onStartTraining={() => handleSelectTab('train')}
            onOpenClubs={() => handleSelectTab('clubs')}
            onOpenLiveBox={() => handleSelectTab('live')}
            onOpenProgress={() => handleSelectTab('progress')}
            openClubAnchorIso={authUser.createdAt || effectivePlanStatus.trialStartIso}
            aiReviewsUsedToday={0}
            aiReviewsUsedThisMonth={aiReviewStatus.used}
            onOpenPlans={() => handleSelectTab('plans')}
            onOpenCoaches={() => handleSelectTab('talk')}
            studentAccess={studentAccess}
          />
        )}

        {currentTab === 'clubs' && (
          <ClubsScreen
            membership={clubMembership}
            availableClubs={accessibleClubs}
            region={userRegion}
            isSubscriber={effectivePlanStatus.isPro}
            homeClubChangedAt={authUser.homeClubChangedAt ?? authUser.lastClubJoinedAt ?? null}
            clubSwitchExempt={authUser.clubSwitchExempt === true}
            creditUsedThisMonth={creditUsedThisMonth}
            currentClubIds={authUser.clubIds}
            clubJoinHistoryIso={
              clubJoinHistoryIso.length > 0
                ? clubJoinHistoryIso
                : authUser.lastClubJoinedAt
                  ? [authUser.lastClubJoinedAt]
                  : authUser.homeClubChangedAt
                    ? [authUser.homeClubChangedAt]
                    : []
            }
            onMembershipChange={(next) => {
              setClubMembership(next);
              if (next?.joinedAt) {
                setClubJoinHistoryIso((prev) => {
                  const updated = prev.includes(next.joinedAt) ? prev : [...prev, next.joinedAt];
                  try {
                    window.localStorage.setItem('roundone_club_join_history_v1', JSON.stringify(updated));
                  } catch {
                    // ignore
                  }
                  return updated;
                });
              }
              setActivityVersion((v) => v + 1);
            }}
            onJoinClubInCloud={handleJoinClubInCloud}
            authUserId={authUser?.uid ?? null}
            studentName={userName || authUser.name}
            studentCountry={userCountry}
            isUnder18={authUser.ageGroup === 'under18'}
            onLeaveClubInCloud={handleLeaveClubInCloud}
            onOpenPlans={() => handleSelectTab('plans')}
            onOpenCreateClub={() => {
              setOpenCreateClubOnProfile(true);
              handleSelectTab('profile');
            }}
            onActivityLogged={() => setActivityVersion((v) => v + 1)}
            onWorkoutSaved={handleWorkoutSaved}
            publicClubs={publicClubs}
            coachProfilesByUid={coachProfilesByUid}
            userName={userName || authUser.name}
            onFastJoinClub={handleFastJoinClub}
            onJoinWaitlist={handleJoinWaitlist}
            onStartCoachClub={handleStartCoachClub}
            onOpenTrain={() => handleSelectTab('train')}
          />
        )}

        {currentTab === 'train' && (
          <TrainScreen
            initialMode="guided"
            language={language}
            voiceCoach={voiceCoach}
            onChangeVoiceCoach={handleChangeVoiceCoach}
            planStatus={effectivePlanStatus}
            aiReviewsRemaining={aiReviewStatus.remaining}
            userName={userName || authUser.name}
            gearMode={gearMode}
            onChangeGearMode={handleChangeGearMode}
            healthAccepted={healthAccepted}
            onAcceptHealth={handleAcceptHealth}
            onRoundScored={handleRoundScoredInWorkout}
            onWorkoutSaved={handleWorkoutSaved}
            onWorkoutActiveChange={setInActiveWorkout}
            onSessionLogged={handleSessionLogged}
            onFinishLiveRound={handleFinishRound}
            onOpenPlans={() => handleSelectTab('plans')}
            onOpenClubs={() => handleSelectTab('clubs')}
            onBackHome={() => handleSelectTab('home')}
            stance={stance}
            onChangeStance={handleChangeStance}
            userId={authUser?.uid ?? null}
            studentAccess={studentAccess}
            clubPlanMedia={clubPlanMediaByDay}
          />
        )}

        {currentTab === 'live' && (
          <LiveCoachScreen
            language={language}
            voiceCoach={voiceCoach}
            onChangeVoiceCoach={handleChangeVoiceCoach}
            planStatus={effectivePlanStatus}
            aiReviewsRemaining={aiReviewStatus.remaining}
            userName={userName || authUser.name}
            healthAccepted={healthAccepted}
            onAcceptHealth={handleAcceptHealth}
            onFinishRound={handleFinishRound}
            onOpenPlans={() => handleSelectTab('plans')}
            onBackHome={() => handleSelectTab('home')}
          />
        )}

        {currentTab === 'summary' &&
          renderDarkWrapper(
            <RoundSummaryScreen
              review={currentReview}
              language={language}
              voiceCoach={voiceCoach}
              userName={userName || authUser.name}
              gearMode={gearMode}
              stance={stance}
              canAccessBox
              onStartNextRound={() => handleSelectTab('live')}
              onWatchAgain={() => handleSelectTab('train')}
              onViewProgress={() => handleSelectTab('progress')}
              onOpenPlans={() => handleSelectTab('plans')}
            />,
          )}

        {currentTab === 'progress' && (() => {
          const progressClubId = clubMembership?.clubId ?? authUser?.primaryClubId ?? null;
          const progressClubName = progressClubId
            ? (loadedClubDocs.find((c) => c.id === progressClubId)?.name ??
                accessibleClubs.find((c) => c.id === progressClubId)?.name ??
                null)
            : null;
          return (
            <ProgressScreen
              clubId={progressClubId}
              clubName={progressClubName}
              studentUid={authUser?.uid ?? null}
              workouts={cloudWorkouts ?? undefined}
              onViewSummary={() => handleSelectTab('summary')}
            />
          );
        })()}

        {currentTab === 'talk' && (
          <TalkToCoachScreen
            lastRound={currentReview ?? undefined}
            planStatus={effectivePlanStatus}
            region={userRegion}
            creditUsedThisMonth={creditUsedThisMonth}
            onOpenPlans={() => handleSelectTab('plans')}
            onBackHome={() => handleSelectTab('home')}
          />
        )}

        {currentTab === 'plans' &&
          renderDarkWrapper(
            <PlansScreen
              planStatus={effectivePlanStatus}
              region={userRegion}
              aiReviewsRemaining={aiReviewStatus.remaining}
              creditUsedThisMonth={creditUsedThisMonth}
              accessBlockedMessage={accessBlockedNotice}
              isAdmin={isAdmin}
              showMarketplacePreview={true}
              hasUsedProTrial={hasUsedProTrial}
              onStartProTrial={handleStartProTrial}
              onCancelPro={handleCancelPro}
              onUnlockPro={handleUnlockPro}
              onDeactivatePro={handleDeactivatePro}
              onOpenCoachReview={() => handleSelectTab('talk')}
              onOpenClubs={() => handleSelectTab('clubs')}
            />,
          )}

        {currentTab === 'admin' && (
          <AdminScreen
            user={authUser}
            isAdmin={isAdmin}
            backend={backend}
            onClubsChanged={() => {
              void refreshClubsForUser(authUser);
            }}
            onClose={() => handleSelectTab(accountDivision === 'coach' ? 'coach_club' : 'home')}
          />
        )}

        {currentTab === 'profile' && (
          <ProfileScreen
            user={authUser}
            language={language}
            voiceCoach={voiceCoach}
            gearMode={gearMode}
            stance={stance}
            country={userCountry}
            onChangeCountry={handleChangeCountry}
            onChangeName={handleChangeUserName}
            onChangeVoiceCoach={handleChangeVoiceCoach}
            onChangeGearMode={handleChangeGearMode}
            onToggleLanguage={handleToggleLanguage}
            onChangeStance={handleChangeStance}
            onChangeConsent={handleChangeConsent}
            onChangeAgeGroup={handleChangeAgeGroup}
            onChangeUsageTracking={handleChangeUsageTracking}
            onDeleteUsageHistory={handleDeleteUsageHistory}
            onCreateClub={handleCreateClubFromProfile}
            onStartCoachClub={handleStartCoachClub}
            onClaimClub={handleClaimClubFromProfile}
            onSwitchRole={handleSwitchRole}
            onToggleCoachAlsoTrains={handleToggleCoachAlsoTrains}
            onReplayGuide={() => {
              resetFirstTimeGuide(authUser.uid, guideRole);
              setGuideDismissedKey(null);
              setGuideForceOpen(true);
              setCurrentTab(accountDivision === 'coach' ? 'coach_videos' : 'train');
            }}
            initialOpenCreateClub={openCreateClubOnProfile}
            onSignOut={handleSignOut}
            onDeleteAccount={handleDeleteAccount}
            onClose={() => {
              setOpenCreateClubOnProfile(false);
              handleSelectTab(accountDivision === 'coach' ? 'coach_club' : 'home');
            }}
          />
        )}
      </main>

      <ConsentPromptModal
        open={Boolean(consentPromptClub)}
        clubName={consentPromptClub ?? 'your club'}
        onAnswer={handleChangeConsent}
      />

      <Navigation
        currentTab={currentTab}
        accountDivision={accountDivision}
        canAccessBox={features.boxDirectTrainingEnabled}
        canAccessTalk
        hasClubMembership={hasClub}
        onSelectTab={handleSelectTab}
      />
    </div>
  );
};

export default App;
