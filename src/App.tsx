import React, { useCallback, useEffect, useState } from 'react';
import { Crown, Shield, UserRound } from 'lucide-react';
import { Navigation, TabType } from './components/Navigation';
import { HomeScreen } from './screens/HomeScreen';
import { ClubsScreen } from './screens/ClubsScreen';
import { TrainScreen } from './screens/TrainScreen';
import { CoachPortalScreen, CoachPortalSection } from './screens/CoachPortalScreen';
import { LiveCoachScreen } from './screens/LiveCoachScreen';
import { RoundSummaryScreen } from './screens/RoundSummaryScreen';
import { ProgressScreen } from './screens/ProgressScreen';
import { TalkToCoachScreen } from './screens/TalkToCoachScreen';
import { PlansScreen } from './screens/PlansScreen';
import { RoundReview } from './types';
import { mockLastRound } from './data/mockData';
import { Language, loadLanguage, saveLanguage } from './lib/i18n';
import { VoiceCoach, audioQueue, loadVoiceCoach, saveVoiceCoach } from './lib/audioQueue';
import { recordFinishedRound } from './lib/activity';
import { resetDayFullProgress } from './lib/programProgress';
import {
  CLUB_MEMBERSHIP_CHANGED_EVENT,
  CLUB_MEMBERSHIP_STORAGE_KEY,
  ClubMembership,
  loadClubMembership,
} from './lib/clubMembership';
import { CLUB_STORE_CHANGED_EVENT } from './lib/clubStore';
import {
  AccountDivision,
  canRoleAccessTab,
  isCoachPortalTab,
  loadAccountDivision,
  resolveEffectiveRole,
  saveAccountDivision,
} from './lib/rbac';
import {
  GearMode,
  loadGearMode,
  loadUserName,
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

function coachTabToSection(tab: TabType): CoachPortalSection {
  switch (tab) {
    case 'coach_clubs':
      return 'clubs';
    case 'coach_students':
      return 'students';
    case 'coach_monitor':
    case 'coach':
      return 'monitor';
    default:
      return 'overview';
  }
}

function sectionToCoachTab(section: CoachPortalSection): TabType {
  switch (section) {
    case 'clubs':
      return 'coach_clubs';
    case 'students':
      return 'coach_students';
    case 'monitor':
      return 'coach_monitor';
    default:
      return 'coach_overview';
  }
}

function resolveInitialNavigation(
  plan: PlanStatus,
  division: AccountDivision,
  hasClub: boolean,
): { tab: TabType; blockedReason: string | null } {
  const defaultTab: TabType = division === 'coach' ? 'coach_overview' : 'home';
  if (typeof window === 'undefined') {
    return { tab: defaultTab, blockedReason: null };
  }
  const requested = parseRequestedTabFromLocation(window.location.search, window.location.hash);
  if (!requested) {
    return { tab: defaultTab, blockedReason: null };
  }
  const role = resolveEffectiveRole(division, hasClub);
  if (!canRoleAccessTab(role, requested)) {
    return { tab: requested, blockedReason: null };
  }
  const result = resolveAuthorizedTab(plan, requested);
  return {
    tab: result.tab,
    blockedReason: result.blocked ? (result.reason ?? null) : null,
  };
}

export const App: React.FC = () => {
  // Synchronously reset stale Day 1 progress & legacy persisted health flag
  useState(() => {
    resetDayFullProgress(1, 'day-1');
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem('roundone_health_disclaimer_v1');
      }
    } catch {
      // ignore storage errors
    }
    return true;
  });

  const [planStatus, setPlanStatus] = useState<PlanStatus>(() => loadOrInitPlan());
  const [clubMembership, setClubMembership] = useState<ClubMembership | null>(() => loadClubMembership());
  const [accountDivision, setAccountDivision] = useState<AccountDivision>(() => loadAccountDivision());
  const [initialNav] = useState(() =>
    resolveInitialNavigation(planStatus, accountDivision, Boolean(clubMembership)),
  );
  const [currentTab, setCurrentTab] = useState<TabType>(initialNav.tab);
  const [accessBlockedNotice, setAccessBlockedNotice] = useState<string | null>(initialNav.blockedReason);
  const [currentReview, setCurrentReview] = useState<RoundReview>(mockLastRound);
  const [language, setLanguage] = useState<Language>(() => loadLanguage());
  const [voiceCoach, setVoiceCoach] = useState<VoiceCoach>(() => loadVoiceCoach());
  const [userName, setUserName] = useState<string>(() => loadUserName());
  const [gearMode, setGearMode] = useState<GearMode>(() => loadGearMode());
  const [activityVersion, setActivityVersion] = useState<number>(0);
  const [healthAccepted, setHealthAccepted] = useState<boolean>(false);
  const debugMode = isDebugUrl();

  const effectiveRole = resolveEffectiveRole(accountDivision, Boolean(clubMembership));
  const features = getFeatureFlags(planStatus);

  const handleSelectTab = useCallback(
    (requestedTab: TabType) => {
      if (!canRoleAccessTab(effectiveRole, requestedTab)) {
        // Show Coach RBAC denial cleanly if a non-coach tries to enter Coach Portal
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

  const handleSwitchDivision = (nextDivision: AccountDivision) => {
    const saved = saveAccountDivision(nextDivision);
    setAccountDivision(saved);
    setClubMembership(loadClubMembership());
    setActivityVersion((v) => v + 1);
    setAccessBlockedNotice(null);
    setCurrentTab(saved === 'coach' ? 'coach_overview' : 'home');
  };

  useEffect(() => {
    const syncPlan = () => setPlanStatus(loadOrInitPlan());
    const syncClub = () => {
      setClubMembership(loadClubMembership());
      setActivityVersion((v) => v + 1);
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
  }, []);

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

  const handleChangeUserName = (next: string) => {
    setUserName(saveUserName(next));
  };

  const handleChangeGearMode = (next: GearMode) => {
    setGearMode(saveGearMode(next));
  };

  const handleRoundScoredInWorkout = (review: RoundReview) => {
    recordFinishedRound(review, {
      title: 'Day 1: Guided Boxing Round',
      category: 'guided',
    });
    setCurrentReview(review);
    setActivityVersion((v) => v + 1);
  };

  const handleFinishRound = (review: RoundReview) => {
    recordFinishedRound(review, {
      title: review.camera ? 'Live AI Boxing Round' : 'Boxing Round',
      category: 'live_box',
    });
    setCurrentReview(review);
    setActivityVersion((v) => v + 1);
    setCurrentTab('summary');
  };

  const handleUnlockPro = () => {
    setPlanStatus(unlockProPlan());
    setAccessBlockedNotice(null);
  };

  const handleDeactivatePro = () => {
    setPlanStatus(setSubscriptionStatus('expired'));
  };

  const handleToggleSubscription = () => {
    if (features.aiCameraEnabled) {
      setPlanStatus(setSubscriptionStatus('expired'));
    } else {
      setPlanStatus(setSubscriptionStatus('active'));
      setAccessBlockedNotice(null);
    }
  };

  const handleToggleDay31 = () => {
    setPlanStatus(setSimulateDay31(!planStatus.simulateDay31));
  };

  const handleResetPro = () => {
    setPlanStatus(setProPlan(false));
  };

  const renderDarkWrapper = (node: React.ReactNode) => (
    <div style={{ backgroundColor: '#0a0a0c', color: '#ffffff', minHeight: 'calc(100vh - 56px)' }}>
      {node}
    </div>
  );

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#f5f7fb', color: '#111318', overflowX: 'hidden' }}>
      {/* Clean Light-Theme Top Bar with Two-Division Account Switcher */}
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
        {/* Account Division Switcher: Boxer (User/Student) vs Coach (RBAC Portal) */}
        <div
          role="group"
          aria-label="Account Division Switcher"
          data-testid="account-division-switcher"
          style={{
            display: 'inline-flex',
            backgroundColor: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: '999px',
            padding: '3px',
            gap: '2px',
            boxShadow: '0 2px 8px rgba(15, 23, 42, 0.04)',
          }}
        >
          <button
            type="button"
            onClick={() => handleSwitchDivision('boxer')}
            data-testid="switch-division-boxer"
            aria-pressed={accountDivision === 'boxer'}
            style={{
              minHeight: '28px',
              padding: '3px 10px',
              borderRadius: '999px',
              border: 'none',
              backgroundColor: accountDivision === 'boxer' ? '#2557ff' : 'transparent',
              color: accountDivision === 'boxer' ? '#ffffff' : '#64748b',
              fontSize: '11px',
              fontWeight: 800,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
            }}
          >
            <UserRound size={12} />
            {clubMembership ? 'Student' : 'User'}
          </button>

          <button
            type="button"
            onClick={() => handleSwitchDivision('coach')}
            data-testid="switch-division-coach"
            aria-pressed={accountDivision === 'coach'}
            style={{
              minHeight: '28px',
              padding: '3px 10px',
              borderRadius: '999px',
              border: 'none',
              backgroundColor: accountDivision === 'coach' ? '#111318' : 'transparent',
              color: accountDivision === 'coach' ? '#ffffff' : '#64748b',
              fontSize: '11px',
              fontWeight: 800,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
            }}
          >
            <Shield size={12} />
            Coach
          </button>
        </div>

        {/* Right Controls */}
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

          <button
            type="button"
            role="switch"
            aria-checked={features.aiCameraEnabled}
            onClick={handleToggleSubscription}
            data-testid="subscription-toggle"
            title="Toggle Subscription ON/OFF to switch between Premium and Free plans"
            style={{
              minHeight: '30px',
              padding: '3px 9px',
              borderRadius: '999px',
              border: `1px solid ${features.aiCameraEnabled ? '#bbf7d0' : '#fecaca'}`,
              backgroundColor: features.aiCameraEnabled ? '#ecfdf5' : '#fff1f2',
              color: features.aiCameraEnabled ? '#15803d' : '#dc2626',
              fontSize: '10px',
              fontWeight: 800,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
            }}
          >
            <span
              style={{
                width: '6px',
                height: '6px',
                borderRadius: '50%',
                backgroundColor: features.aiCameraEnabled ? '#16a34a' : '#ef4444',
                display: 'inline-block',
              }}
            />
            {features.aiCameraEnabled ? 'Pro' : 'Free'}
          </button>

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
            onChangeSection={(sec) => handleSelectTab(sectionToCoachTab(sec))}
            onStoreChanged={() => {
              setClubMembership(loadClubMembership());
              setActivityVersion((v) => v + 1);
            }}
            onSwitchToBoxer={() => handleSwitchDivision('boxer')}
          />
        )}

        {currentTab === 'home' && (
          <HomeScreen
            userName={userName}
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
            onMembershipChange={(next) => {
              setClubMembership(next);
              setActivityVersion((v) => v + 1);
            }}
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
            userName={userName}
            gearMode={gearMode}
            onChangeGearMode={handleChangeGearMode}
            healthAccepted={healthAccepted}
            onAcceptHealth={() => setHealthAccepted(true)}
            onRoundScored={handleRoundScoredInWorkout}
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
            userName={userName}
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
              userName={userName}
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
            lastRound={currentReview}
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
      </main>

      <Navigation
        currentTab={currentTab}
        accountDivision={accountDivision}
        canAccessBox={features.boxDirectTrainingEnabled}
        canAccessTalk
        hasClubMembership={Boolean(clubMembership)}
        onSelectTab={handleSelectTab}
      />
    </div>
  );
};

export default App;
