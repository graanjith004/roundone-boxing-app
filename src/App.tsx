import React, { useCallback, useEffect, useState } from 'react';
import { Crown } from 'lucide-react';
import { Navigation, TabType } from './components/Navigation';
import { HomeScreen } from './screens/HomeScreen';
import { LiveCoachScreen } from './screens/LiveCoachScreen';
import { RoundSummaryScreen } from './screens/RoundSummaryScreen';
import { ProgressScreen } from './screens/ProgressScreen';
import { CoachViewScreen } from './screens/CoachViewScreen';
import { TalkToCoachScreen } from './screens/TalkToCoachScreen';
import { PlansScreen } from './screens/PlansScreen';
import { RoundReview } from './types';
import { mockLastRound } from './data/mockData';
import { detectMode } from './data/mode';
import { Language, loadLanguage, saveLanguage } from './lib/i18n';
import { VoiceCoach, audioQueue, loadVoiceCoach, saveVoiceCoach } from './lib/audioQueue';
import { recordFinishedRound } from './lib/activity';
import { resetDayFullProgress } from './lib/programProgress';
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

type DataMode = 'local' | 'cloud' | 'static' | 'unknown';

function resolveInitialNavigation(plan: PlanStatus): { tab: TabType; blockedReason: string | null } {
  if (typeof window === 'undefined') {
    return { tab: 'home', blockedReason: null };
  }
  const requested = parseRequestedTabFromLocation(window.location.search, window.location.hash);
  if (!requested) {
    return { tab: 'home', blockedReason: null };
  }
  const result = resolveAuthorizedTab(plan, requested);
  return {
    tab: result.tab,
    blockedReason: result.blocked ? (result.reason ?? null) : null,
  };
}

export const App: React.FC = () => {
  // Synchronously reset stale Day 1 progress & legacy persisted health flag
  // BEFORE child screens initialize, so every browser refresh starts cleanly at
  // Step 1/7 (14% · Warm-up) with the Pre-Session Health Check shown fresh.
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
  const [initialNav] = useState(() => resolveInitialNavigation(planStatus));
  const [currentTab, setCurrentTab] = useState<TabType>(initialNav.tab);
  const [accessBlockedNotice, setAccessBlockedNotice] = useState<string | null>(initialNav.blockedReason);
  const [currentReview, setCurrentReview] = useState<RoundReview>(mockLastRound);
  const [dataMode, setDataMode] = useState<DataMode>('unknown');
  const [language, setLanguage] = useState<Language>(() => loadLanguage());
  const [voiceCoach, setVoiceCoach] = useState<VoiceCoach>(() => loadVoiceCoach());
  const [userName, setUserName] = useState<string>(() => loadUserName());
  const [gearMode, setGearMode] = useState<GearMode>(() => loadGearMode());
  // Kept in React state (NOT localStorage) so every browser refresh asks the health check fresh
  const [healthAccepted, setHealthAccepted] = useState<boolean>(false);
  const debugMode = isDebugUrl();

  const features = getFeatureFlags(planStatus);

  const handleSelectTab = useCallback(
    (requestedTab: TabType) => {
      const resolution = resolveAuthorizedTab(planStatus, requestedTab);
      if (resolution.blocked) {
        setAccessBlockedNotice(resolution.reason ?? null);
        setCurrentTab(resolution.tab);
        return;
      }
      setAccessBlockedNotice(null);
      setCurrentTab(resolution.tab);
    },
    [planStatus],
  );

  // Reflect subscription status changes immediately without reinstalling or reloading.
  useEffect(() => {
    const syncPlan = () => {
      setPlanStatus(loadOrInitPlan());
    };
    const handleStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === PLAN_STORAGE_KEY) {
        syncPlan();
      }
    };
    window.addEventListener(PLAN_CHANGED_EVENT, syncPlan);
    window.addEventListener('storage', handleStorage);
    window.addEventListener('focus', syncPlan);
    return () => {
      window.removeEventListener(PLAN_CHANGED_EVENT, syncPlan);
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('focus', syncPlan);
    };
  }, []);

  // Guard direct URL hash navigation (#box / #live) against subscription status.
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

  // If subscription turns OFF while the user is currently on Box direct live camera, block immediately.
  // Talk to Coach remains viewable so non-subscribers see standard pricing & subscriber-only locks.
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
    recordFinishedRound(review);
    setCurrentReview(review);
  };

  const handleUnlockPro = () => {
    const updated = unlockProPlan();
    setPlanStatus(updated);
    setAccessBlockedNotice(null);
  };

  const handleDeactivatePro = () => {
    const updated = setSubscriptionStatus('expired');
    setPlanStatus(updated);
  };

  const handleToggleSubscription = () => {
    if (features.aiCameraEnabled) {
      setPlanStatus(setSubscriptionStatus('expired'));
    } else {
      const updated = setSubscriptionStatus('active');
      setPlanStatus(updated);
      setAccessBlockedNotice(null);
    }
  };

  const handleToggleDay31 = () => {
    setPlanStatus(setSimulateDay31(!planStatus.simulateDay31));
  };

  const handleResetPro = () => {
    setPlanStatus(setProPlan(false));
  };

  // Detect the backend on mount (local server, cloud server, or static Firebase Hosting)
  useEffect(() => {
    detectMode().then(setDataMode);
  }, []);

  const handleFinishRound = (review: RoundReview) => {
    recordFinishedRound(review);
    setCurrentReview(review);
    setCurrentTab('summary');
  };

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#0a0a0c', color: '#ffffff', overflowX: 'hidden' }}>
      {/* Top status bar: EN/தமிழ் toggle + Plans button + Data source badge */}
      <div
        style={{
          maxWidth: '480px',
          margin: '0 auto',
          padding: '8px 16px 0 16px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '8px',
        }}
      >
        <button
          type="button"
          onClick={handleToggleLanguage}
          data-testid="lang-toggle"
          aria-label="Switch language between English and Tamil"
          style={{
            minHeight: '32px',
            padding: '4px 10px',
            borderRadius: '14px',
            border: '1px solid #2e2e3c',
            backgroundColor: '#14141c',
            color: '#e4e4e7',
            fontSize: '11px',
            fontWeight: 800,
            cursor: 'pointer',
          }}
        >
          {language === 'en' ? 'EN · தமிழ்' : 'தமிழ் · EN'}
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          {/* Subscription Toggle: switches between Premium ON (Box, AI Camera & Coach Discounts) and OFF (locked) */}
          <button
            type="button"
            role="switch"
            aria-checked={features.aiCameraEnabled}
            onClick={handleToggleSubscription}
            data-testid="subscription-toggle"
            title="Toggle Subscription ON/OFF to switch between Premium and Free plans"
            style={{
              minHeight: '32px',
              padding: '4px 10px',
              borderRadius: '14px',
              border: `1px solid ${features.aiCameraEnabled ? '#1e4a2b' : '#632222'}`,
              backgroundColor: features.aiCameraEnabled ? '#0d2818' : '#2b1414',
              color: features.aiCameraEnabled ? '#34c759' : '#ff9995',
              fontSize: '11px',
              fontWeight: 800,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
            }}
          >
            <span
              style={{
                width: '7px',
                height: '7px',
                borderRadius: '50%',
                backgroundColor: features.aiCameraEnabled ? '#34c759' : '#ff453a',
                display: 'inline-block',
              }}
            />
            {features.aiCameraEnabled ? 'Subscription: ON' : 'Subscription: OFF'}
          </button>

          <button
            type="button"
            onClick={() => handleSelectTab('plans')}
            data-testid="top-plans-btn"
            style={{
              minHeight: '32px',
              padding: '4px 10px',
              borderRadius: '14px',
              border: currentTab === 'plans' ? '1px solid #ff3b30' : '1px solid #4a3418',
              backgroundColor: currentTab === 'plans' ? '#2c1414' : '#1f1915',
              color: currentTab === 'plans' ? '#fff' : '#ffb800',
              fontSize: '11px',
              fontWeight: 800,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
            }}
          >
            <Crown size={12} />
            {planStatus.isPro ? 'Pro' : 'Plans'}
          </button>

          {dataMode !== 'unknown' && (
            <div
              data-testid="mode-badge"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                backgroundColor: dataMode === 'cloud' ? '#0d2818' : dataMode === 'static' ? '#2a1f0d' : '#1a1a2e',
                border: `1px solid ${dataMode === 'cloud' ? '#1e4a2b' : dataMode === 'static' ? '#5a4318' : '#3a3a5e'}`,
                borderRadius: '14px',
                padding: '4px 10px',
                fontSize: '11px',
                fontWeight: 700,
                color: dataMode === 'cloud' ? '#34c759' : dataMode === 'static' ? '#ffb340' : '#8b8bff',
                letterSpacing: '0.03em',
              }}
            >
              <span
                style={{
                  width: '6px',
                  height: '6px',
                  borderRadius: '50%',
                  backgroundColor: dataMode === 'cloud' ? '#34c759' : dataMode === 'static' ? '#ffb340' : '#8b8bff',
                  display: 'inline-block',
                }}
              />
              {dataMode === 'cloud' ? 'Cloud data' : dataMode === 'static' ? 'Sample data' : 'Local data'}
            </div>
          )}
        </div>
      </div>

      {/* Hidden QA Debug Bar (?debug=1) to test Day 31 subscription expiration */}
      {debugMode && (
        <div
          data-testid="debug-plan-bar"
          style={{
            maxWidth: '480px',
            margin: '8px auto 0 auto',
            padding: '0 16px',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              backgroundColor: '#1a1624',
              border: '1px dashed #6e56cf',
              borderRadius: '10px',
              padding: '6px 10px',
              fontSize: '11px',
              color: '#d4c4ff',
            }}
          >
            <span style={{ fontWeight: 800 }}>
              DEBUG · {planStatus.isPro ? 'Pro' : `${planStatus.daysLeft}d left`}
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <button
                type="button"
                onClick={handleToggleDay31}
                data-testid="debug-day31-toggle"
                style={{
                  minHeight: '32px',
                  padding: '4px 8px',
                  borderRadius: '6px',
                  border: '1px solid #6e56cf',
                  backgroundColor: planStatus.simulateDay31 ? '#ff3b30' : '#282138',
                  color: '#fff',
                  fontSize: '11px',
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
                    minHeight: '32px',
                    padding: '4px 8px',
                    borderRadius: '6px',
                    border: '1px solid #52526b',
                    backgroundColor: '#1f1f2b',
                    color: '#e4e4e7',
                    fontSize: '11px',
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
        {currentTab === 'home' && (
          <HomeScreen
            lastRound={currentReview}
            language={language}
            voiceCoach={voiceCoach}
            onChangeVoiceCoach={handleChangeVoiceCoach}
            planStatus={planStatus}
            userName={userName}
            onChangeUserName={handleChangeUserName}
            gearMode={gearMode}
            onChangeGearMode={handleChangeGearMode}
            healthAccepted={healthAccepted}
            onAcceptHealth={() => setHealthAccepted(true)}
            onRoundScored={handleRoundScoredInWorkout}
            onViewSummary={() => handleSelectTab('summary')}
            onOpenPlans={() => handleSelectTab('plans')}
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
        {currentTab === 'summary' && (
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
          />
        )}
        {currentTab === 'progress' && <ProgressScreen />}
        {currentTab === 'coach' && <CoachViewScreen />}
        {currentTab === 'talk' && (
          <TalkToCoachScreen
            lastRound={currentReview}
            planStatus={planStatus}
            onOpenPlans={() => handleSelectTab('plans')}
            onBackHome={() => handleSelectTab('home')}
          />
        )}
        {currentTab === 'plans' && (
          <PlansScreen
            planStatus={planStatus}
            accessBlockedMessage={accessBlockedNotice}
            onUnlockPro={handleUnlockPro}
            onDeactivatePro={handleDeactivatePro}
            onOpenCoachReview={() => handleSelectTab('talk')}
          />
        )}
      </main>

      <Navigation
        currentTab={currentTab}
        canAccessBox={features.boxDirectTrainingEnabled}
        canAccessTalk
        onSelectTab={handleSelectTab}
      />
    </div>
  );
};

export default App;
