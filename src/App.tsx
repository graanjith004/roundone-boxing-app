import React, { useState } from 'react';
import { Navigation, TabType } from './components/Navigation';
import { HomeScreen } from './screens/HomeScreen';
import { LiveCoachScreen } from './screens/LiveCoachScreen';
import { RoundSummaryScreen } from './screens/RoundSummaryScreen';
import { ProgressScreen } from './screens/ProgressScreen';
import { CoachViewScreen } from './screens/CoachViewScreen';
import { TalkToCoachScreen } from './screens/TalkToCoachScreen';
import { RoundReview } from './types';
import { mockLastRound } from './data/mockData';

import { detectMode } from './data/mode';

type DataMode = 'local' | 'cloud' | 'static' | 'unknown';

export const App: React.FC = () => {
  const [currentTab, setCurrentTab] = useState<TabType>('home');
  const [currentReview, setCurrentReview] = useState<RoundReview>(mockLastRound);
  const [demoModeActive, setDemoModeActive] = useState<boolean>(false);
  const [dataMode, setDataMode] = useState<DataMode>('unknown');

  // Detect the backend on mount (local server, cloud server, or no server = static)
  React.useEffect(() => {
    detectMode().then(setDataMode);
  }, []);

  const handleStartRound = (demo: boolean) => {
    setDemoModeActive(demo);
    setCurrentTab('live');
  };

  const handleFinishRound = (review: RoundReview) => {
    setCurrentReview(review);
    setCurrentTab('summary');
  };

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#0a0a0c', color: '#ffffff' }}>
      {/* Data Mode Badge */}
      {dataMode !== 'unknown' && (
        <div
          style={{
            position: 'fixed',
            top: '8px',
            right: '8px',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            gap: '5px',
            backgroundColor: dataMode === 'cloud' ? '#0d2818' : dataMode === 'static' ? '#2a1f0d' : '#1a1a2e',
            border: `1px solid ${dataMode === 'cloud' ? '#1e4a2b' : dataMode === 'static' ? '#5a4318' : '#3a3a5e'}`,
            borderRadius: '14px',
            padding: '4px 10px',
            fontSize: '11px',
            fontWeight: 700,
            color: dataMode === 'cloud' ? '#34c759' : dataMode === 'static' ? '#ffb340' : '#8b8bff',
            letterSpacing: '0.03em',
            pointerEvents: 'none',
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

      <main>
        {currentTab === 'home' && (
          <HomeScreen
            lastRound={currentReview}
            onStartRound={handleStartRound}
            onViewSummary={() => setCurrentTab('summary')}
          />
        )}
        {currentTab === 'live' && (
          <LiveCoachScreen
            initialDemoMode={demoModeActive}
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
