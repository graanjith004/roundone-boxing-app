import React, { useState } from 'react';
import { Navigation, TabType } from './components/Navigation';
import { HomeScreen } from './screens/HomeScreen';
import { WorkoutScreen } from './screens/WorkoutScreen';
import { LiveCoachScreen } from './screens/LiveCoachScreen';
import { RoundSummaryScreen } from './screens/RoundSummaryScreen';
import { ProgressScreen } from './screens/ProgressScreen';
import { CoachViewScreen } from './screens/CoachViewScreen';
import { TalkToCoachScreen } from './screens/TalkToCoachScreen';
import { RoundReview } from './types';
import { mockLastRound } from './data/mockData';
import { detectMode } from './data/mode';
import { Language, loadLanguage, saveLanguage } from './lib/i18n';
import { recordFinishedRound } from './lib/activity';

type DataMode = 'local' | 'cloud' | 'static' | 'unknown';

export const App: React.FC = () => {
  const [currentTab, setCurrentTab] = useState<TabType>('home');
  const [currentReview, setCurrentReview] = useState<RoundReview>(mockLastRound);
  const [demoModeActive, setDemoModeActive] = useState<boolean>(false);
  const [dataMode, setDataMode] = useState<DataMode>('unknown');
  const [language, setLanguage] = useState<Language>(() => loadLanguage());

  const handleToggleLanguage = () => {
    const next: Language = language === 'en' ? 'ta' : 'en';
    setLanguage(next);
    saveLanguage(next);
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

      <main>
        {currentTab === 'home' && (
          <HomeScreen
            lastRound={currentReview}
            language={language}
            onStartRound={handleStartRound}
            onStartDay1={() => setCurrentTab('workout')}
            onViewSummary={() => setCurrentTab('summary')}
          />
        )}
        {currentTab === 'workout' && (
          <WorkoutScreen
            language={language}
            onBackHome={() => setCurrentTab('home')}
          />
        )}
        {currentTab === 'live' && (
          <LiveCoachScreen
            initialDemoMode={demoModeActive}
            language={language}
            onFinishRound={handleFinishRound}
          />
        )}
        {currentTab === 'summary' && (
          <RoundSummaryScreen
            review={currentReview}
            onStartNextRound={() => setCurrentTab('live')}
            onViewProgress={() => setCurrentTab('progress')}
          />
        )}
        {currentTab === 'progress' && <ProgressScreen />}
        {currentTab === 'coach' && <CoachViewScreen />}
        {currentTab === 'talk' && <TalkToCoachScreen />}
      </main>

      <Navigation currentTab={currentTab} onSelectTab={setCurrentTab} />
    </div>
  );
};

export default App;
