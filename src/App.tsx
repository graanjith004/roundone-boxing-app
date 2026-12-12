import React, { useCallback, useEffect, useState } from 'react';
import { Crown, UserRound } from 'lucide-react';
import { Navigation, TabType } from './components/Navigation';
import { AuthGateScreen } from './components/AuthGateScreen';
import { ConsentPromptModal } from './components/ConsentPromptModal';
import { HomeScreen } from './screens/HomeScreen';
import { ClubsScreen } from './screens/ClubsScreen';
import { TrainScreen } from './screens/TrainScreen';
import { CoachPortalScreen, CoachPortalSection } from './screens/CoachPortalScreen';
import { LiveCoachScreen } from './screens/LiveCoachScreen';
import { RoundSummaryScreen } from './screens/RoundSummaryScreen';
import { ProgressScreen } from './screens/ProgressScreen';
import { TalkToCoachScreen } from './screens/TalkToCoachScreen';
import { PlansScreen } from './screens/PlansScreen';
import { ProfileScreen } from './screens/ProfileScreen';
import { RoundReview } from './types';
import { BoxingClub, LIMITLESS_BOXING_CLUB } from './data/clubs';
import { Language, loadLanguage, saveLanguage } from './lib/i18n';
import { VoiceCoach, audioQueue, loadVoiceCoach, saveVoiceCoach } from './lib/audioQueue';
import { recordFinishedRound, toLocalDateKey } from './lib/activity';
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
  isDebugUrl,
  loadOrInitPlan,
  setProPlan,
  setSimulateDay31,
  setSubscriptionStatus,
  unlockProPlan,
} from './lib/plan';
import {
  getFeatureFlags,
  parseRequestedTabFromLocation,
  resolveAuthorizedTab,
} from './lib/featureAccess';
import {
  deleteCurrentAuthUser,
  signInWithGoogle,
  signOutUser,
  subscribeToAuthState,
} from './lib/firebase';
import {
  CreateCoachClubInput,
  FirestoreUserDoc,
  StoreBackend,
  createCoachClubForUser,
  deleteUserAccountData,
  getDefaultStoreBackend,
  joinClubAsUser,
  recordConsentedSessionSummary,
  setCoachShareConsent,
  syncUserOnSignIn,
  toBoxingClubModel,
} from './lib/firestoreStore';

function coachTabToSection(tab: TabType): CoachPortalSection {
  switch (tab) {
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

function resolveInitialNavigation(
  plan: PlanStatus,
  division: AccountDivision,
  hasClub: boolean,
): { tab: TabType; blockedReason: string | null } {
  const defaultTab: TabType = division === 'coach' ? 'coach_club' : 'home';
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
}

export const App: React.FC<AppProps> = ({ initialUser, storeBackend }) => {
  const backend = storeBackend ?? getDefaultStoreBackend();
  const [authUser, setAuthUser] = useState<FirestoreUserDoc | null>(() =>
    initialUser !== undefined ? initialUser : null,
  );
  const [authError, setAuthError] = useState<string | null>(null);

  const [planStatus, setPlanStatus] = useState<PlanStatus>(() => loadOrInitPlan());
  const [clubMembership, setClubMembership] = useState<ClubMembership | null>(() => loadClubMembership());
  const [accessibleClubs, setAccessibleClubs] = useState<BoxingClub[]>([LIMITLESS_BOXING_CLUB]);

  const accountDivision: AccountDivision = authUser?.role === 'coach' ? 'coach' : 'boxer';
  const hasClub = Boolean(clubMembership || (authUser && authUser.clubIds.length > 0));
  const [initialNav] = useState(() =>
    resolveInitialNavigation(planStatus, accountDivision, hasClub),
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
  const [healthAccepted, setHealthAccepted] = useState<boolean>(false);
  const [consentPromptClub, setConsentPromptClub] = useState<string | null>(null);
  const debugMode = isDebugUrl();

  const effectiveRole = resolveEffectiveRole(accountDivision, hasClub);
  const features = getFeatureFlags(planStatus);

  const refreshClubsForUser = useCallback(
    async (user: FirestoreUserDoc) => {
      try {
        const clubDocs = await backend.listClubsForUser(user);
        if (clubDocs.length === 0) {
          setAccessibleClubs([LIMITLESS_BOXING_CLUB]);
          return;
        }
        const models = await Promise.all(
          clubDocs.map(async (cDoc) => {
            const vids = await backend.listClubVideos(cDoc.id).catch(() => []);
            return toBoxingClubModel(cDoc, vids);
          }),
        );
        setAccessibleClubs(models);
      } catch {
        setAccessibleClubs([LIMITLESS_BOXING_CLUB]);
      }
    },
    [backend],
  );

  useEffect(() => {
    if (initialUser !== undefined) {
      if (initialUser) {
        void refreshClubsForUser(initialUser);
      }
      return;
    }
    const unsub = subscribeToAuthState(async (summary) => {
      if (!summary) {
        setAuthUser(null);
        return;
      }
      try {
        const synced = await syncUserOnSignIn(summary, backend);
        setAuthUser(synced);
        const savedLocalName = loadUserName();
        const effectiveName = synced.name || savedLocalName;
        setUserName(effectiveName);
        if (effectiveName) saveUserName(effectiveName);
        setCurrentTab(synced.role === 'coach' ? 'coach_club' : 'home');
        await refreshClubsForUser(synced);
        if (synced.clubIds.length > 0 && synced.coachShareConsent === null && synced.role !== 'coach') {
          setConsentPromptClub('your club');
        }
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Could not load profile.');
      }
    });
    return unsub;
  }, [backend, initialUser, refreshClubsForUser]);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    const summary = await signInWithGoogle();
    const synced = await syncUserOnSignIn(summary, backend);
    setAuthUser(synced);
    const effectiveName = synced.name || loadUserName();
    setUserName(effectiveName);
    if (effectiveName) saveUserName(effectiveName);
    setCurrentTab(synced.role === 'coach' ? 'coach_club' : 'home');
    await refreshClubsForUser(synced);
    if (synced.clubIds.length > 0 && synced.coachShareConsent === null && synced.role !== 'coach') {
      setConsentPromptClub('your club');
    }
  };

  const handleSelectTab = useCallback(
    (requestedTab: TabType) => {
      if (!canRoleAccessTab(effectiveRole, requestedTab)) {
        setCurrentTab(requestedTab);
        return;
      }
      const resolution = resolveAuthorizedTab(planStatus, requestedTab);
      if (resolution.blocked) {
        setAccessBlockedNotice(resolution.reason ?? null);
        setCurrentTab(resolution.tab);
        return;
      }
      setAccessBlockedNotice(null);
      setCurrentTab(resolution.tab);
    },
    [effectiveRole, planStatus],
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

  useEffect(() => {
    if (currentTab === 'live' && !features.boxDirectTrainingEnabled) {
      const resolution = resolveAuthorizedTab(planStatus, 'live');
      setAccessBlockedNotice(resolution.reason ?? null);
      setCurrentTab(resolution.tab);
    }
  }, [currentTab, features.boxDirectTrainingEnabled, planStatus]);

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

  const handleCreateClubFromProfile = async (input: CreateCoachClubInput) => {
    if (!authUser) return;
    const result = await createCoachClubForUser(authUser, input, backend);
    setAuthUser(result.user);
    await refreshClubsForUser(result.user);
    setCurrentTab('coach_club');
  };

  const handleSignOut = async () => {
    await signOutUser();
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
    setAuthUser(null);
    setClubMembership(null);
    setCurrentTab('home');
  };

  const handleRoundScoredInWorkout = (review: RoundReview) => {
    recordFinishedRound(review, {
      title: 'Guided Boxing Round',
      category: 'guided',
    });
    setCurrentReview(review);
    setActivityVersion((v) => v + 1);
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

  const handleFinishRound = async (review: RoundReview) => {
    recordFinishedRound(review, {
      title: review.camera ? 'Live AI Boxing Round' : 'Boxing Round',
      category: 'live_box',
    });
    setCurrentReview(review);
    setActivityVersion((v) => v + 1);
    setCurrentTab('summary');
    if (authUser?.coachShareConsent === true) {
      const now = new Date();
      await recordConsentedSessionSummary(
        authUser,
        {
          date: toLocalDateKey(now),
          finishedAt: now.toISOString(),
          programId: 'live-ai-box',
          programName: 'Live AI Box',
          sessionNumber: 1,
          minutes: Math.max(1, Math.round(review.duration_sec / 60)),
          cameraScoreSummary: review.camera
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
    const updated = await joinClubAsUser(authUser, club.id, backend);
    setAuthUser(updated);
    if (updated.coachShareConsent === null) {
      setConsentPromptClub(club.name);
    }
  };

  const handleUnlockPro = () => {
    setPlanStatus(unlockProPlan());
    setAccessBlockedNotice(null);
  };

  const handleDeactivatePro = () => {
    setPlanStatus(setSubscriptionStatus('expired'));
  };

  const handleToggleDay31 = () => {
    setPlanStatus(setSimulateDay31(!planStatus.simulateDay31));
  };

  const handleResetPro = () => {
    setPlanStatus(setProPlan(false));
  };

  // Signed-out first screen
  if (!authUser) {
    return (
      <AuthGateScreen
        onGoogleSignIn={handleGoogleSignIn}
        healthAccepted={healthAccepted}
        onAcceptHealth={() => setHealthAccepted(true)}
        authError={authError}
      />
    );
  }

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
            planStatus={planStatus}
            clubMembership={clubMembership}
            effectiveRole={effectiveRole}
            activityVersion={activityVersion}
            onStartTraining={() => handleSelectTab('train')}
            onOpenClubs={() => handleSelectTab('clubs')}
            onOpenLiveBox={() => handleSelectTab('live')}
            onOpenProgress={() => handleSelectTab('progress')}
          />
        )}

        {currentTab === 'clubs' && (
          <ClubsScreen
            membership={clubMembership}
            availableClubs={accessibleClubs}
            onMembershipChange={(next) => {
              setClubMembership(next);
              setActivityVersion((v) => v + 1);
            }}
            onJoinClubInCloud={handleJoinClubInCloud}
            onActivityLogged={() => setActivityVersion((v) => v + 1)}
          />
        )}

        {currentTab === 'train' && (
          <TrainScreen
            initialMode="guided"
            language={language}
            voiceCoach={voiceCoach}
            onChangeVoiceCoach={handleChangeVoiceCoach}
            planStatus={planStatus}
            userName={userName || authUser.name}
            gearMode={gearMode}
            onChangeGearMode={handleChangeGearMode}
            healthAccepted={healthAccepted}
            onAcceptHealth={() => setHealthAccepted(true)}
            onRoundScored={handleRoundScoredInWorkout}
            onSessionLogged={handleSessionLogged}
            onFinishLiveRound={handleFinishRound}
            onOpenPlans={() => handleSelectTab('plans')}
            onBackHome={() => handleSelectTab('home')}
          />
        )}

        {currentTab === 'live' && (
          <LiveCoachScreen
            language={language}
            voiceCoach={voiceCoach}
            onChangeVoiceCoach={handleChangeVoiceCoach}
            planStatus={planStatus}
            userName={userName || authUser.name}
            healthAccepted={healthAccepted}
            onAcceptHealth={() => setHealthAccepted(true)}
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
              canAccessBox={features.boxDirectTrainingEnabled}
              onStartNextRound={() => handleSelectTab('live')}
              onViewProgress={() => handleSelectTab('progress')}
              onOpenPlans={() => handleSelectTab('plans')}
            />,
          )}

        {currentTab === 'progress' && (
          <ProgressScreen onViewSummary={() => handleSelectTab('summary')} />
        )}

        {currentTab === 'talk' && (
          <TalkToCoachScreen
            lastRound={currentReview ?? undefined}
            planStatus={planStatus}
            onOpenPlans={() => handleSelectTab('plans')}
            onBackHome={() => handleSelectTab('home')}
          />
        )}

        {currentTab === 'plans' &&
          renderDarkWrapper(
            <PlansScreen
              planStatus={planStatus}
              accessBlockedMessage={accessBlockedNotice}
              onUnlockPro={handleUnlockPro}
              onDeactivatePro={handleDeactivatePro}
              onOpenCoachReview={() => handleSelectTab('talk')}
            />,
          )}

        {currentTab === 'profile' && (
          <ProfileScreen
            user={authUser}
            language={language}
            voiceCoach={voiceCoach}
            gearMode={gearMode}
            stance={stance}
            onChangeName={handleChangeUserName}
            onChangeVoiceCoach={handleChangeVoiceCoach}
            onChangeGearMode={handleChangeGearMode}
            onToggleLanguage={handleToggleLanguage}
            onChangeStance={handleChangeStance}
            onChangeConsent={handleChangeConsent}
            onCreateClub={handleCreateClubFromProfile}
            onSignOut={handleSignOut}
            onDeleteAccount={handleDeleteAccount}
            onClose={() => handleSelectTab(accountDivision === 'coach' ? 'coach_club' : 'home')}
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
