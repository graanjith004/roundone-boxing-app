import React, { useState } from 'react';
import { Crown } from 'lucide-react';
import { Navigation, TabType } from './components/Navigation';
import { HomeScreen } from './screens/HomeScreen';
import { WorkoutScreen } from './screens/WorkoutScreen';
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
import {
  PlanStatus,
  isDebugUrl,
  loadOrInitPlan,
  setProPlan,
  setSimulateDay31,
  unlockProPlan,
} from './lib/plan';

type DataMode = 'local' | 'cloud' | 'static' | 'unknown';

export const App: React.FC = () => {
  const [currentTab, setCurrentTab] = useState<TabType>('home');
  const [currentReview, setCurrentReview] = useState<RoundReview>(mockLastRound);
  const [demoModeActive, setDemoModeActive] = useState<boolean>(false);
  const [dataMode, setDataMode] = useState<DataMode>('unknown');
  const [language, setLanguage] = useState<Language>(() => loadLanguage());
  const [voiceCoach, setVoiceCoach] = useState<VoiceCoach>(() => loadVoiceCoach());
  const [planStatus, setPlanStatus] = useState<PlanStatus>(() => loadOrInitPlan());
  const debugMode = isDebugUrl();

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

  const handleUnlockPro = () => {
    setPlanStatus(unlockProPlan());
  };

  const handleToggleDay31 = () => {
    setPlanStatus(setSimulateDay31(!planStatus.simulateDay31));
  };

  const handleResetPro = () => {
    setPlanStatus(setProPlan(false));
  };

  // Detect the backend on mount (local server, cloud server, or no server = static)
  React.useEffect(() => {
    detectMode().then(setDataMode);
  }, []);

  const handleStartRound = (demo: boolean) => {
    setDemoModeActive(demo);
    setCurrentTab('live');
  };

  const handleFinishRound = (review: RoundReview) => {
    recordFinishedRound(review);
    setCurrentReview(review);
    setCurrentTab('summary');
  };

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#0a0a0c', color: '#ffffff', overflowX: 'hidden' }}>
      {/* Clean top status bar: EN/தமிழ் toggle + mode badge (never overlaps screen headers on 390px phones) */}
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

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <button
            type="button"
            onClick={() => setCurrentTab('plans')}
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
              {dataMode === 'cloud' ? 'Cloud data' : dataMode === 'static' ? 'Static demo' : 'Local data'}
            </div>
          )}
        </div>
      </div>

      {/* Hidden Debug Bar (?debug=1) to simulate Day 31 for demos */}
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
            onStartRound={handleStartRound}
            onStartDay1={() => setCurrentTab('workout')}
            onViewSummary={() => setCurrentTab('summary')}
            onOpenPlans={() => setCurrentTab('plans')}
          />
        )}
        {currentTab === 'workout' && (
          <WorkoutScreen
            language={language}
            planStatus={planStatus}
            onBackHome={() => setCurrentTab('home')}
            onOpenPlans={() => setCurrentTab('plans')}
          />
        )}
        {currentTab === 'live' && (
          <LiveCoachScreen
            initialDemoMode={demoModeActive}
            language={language}
            voiceCoach={voiceCoach}
            onChangeVoiceCoach={handleChangeVoiceCoach}
            planStatus={planStatus}
            onFinishRound={handleFinishRound}
            onOpenPlans={() => setCurrentTab('plans')}
          />
        )}
        {currentTab === 'summary' && (
          <RoundSummaryScreen
            review={currentReview}
            language={language}
            voiceCoach={voiceCoach}
            onStartNextRound={() => setCurrentTab('live')}
            onViewProgress={() => setCurrentTab('progress')}
          />
        )}
        {currentTab === 'progress' && <ProgressScreen />}
        {currentTab === 'coach' && <CoachViewScreen />}
        {currentTab === 'talk' && <TalkToCoachScreen lastRound={currentReview} />}
        {currentTab === 'plans' && (
          <PlansScreen
            planStatus={planStatus}
            onUnlockPro={handleUnlockPro}
            onOpenCoachReview={() => setCurrentTab('talk')}
          />
        )}
      </main>

      <Navigation currentTab={currentTab} onSelectTab={setCurrentTab} />
    </div>
  );
};

export default App;
