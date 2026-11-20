import React, { useState } from 'react';
import { Navigation, TabType } from './components/Navigation';
import { HomeScreen } from './screens/HomeScreen';
import { LiveCoachScreen } from './screens/LiveCoachScreen';
import { RoundSummaryScreen } from './screens/RoundSummaryScreen';
import { ProgressScreen } from './screens/ProgressScreen';
import { CoachViewScreen } from './screens/CoachViewScreen';
import { RoundReview } from './types';
import { mockLastRound } from './data/mockData';

type DataMode = 'local' | 'cloud' | 'unknown';

export const App: React.FC = () => {
  const [currentTab, setCurrentTab] = useState<TabType>('home');
  const [currentReview, setCurrentReview] = useState<RoundReview>(mockLastRound);
  const [demoModeActive, setDemoModeActive] = useState<boolean>(false);
  const [dataMode, setDataMode] = useState<DataMode>('unknown');

  // Fetch mode from /api/health on mount
  React.useEffect(() => {
    fetch('/api/health')
      .then((res) => res.json())
      .then((data) => {
        if (data.mode === 'local' || data.mode === 'cloud') {
          setDataMode(data.mode);
        }
      })
      .catch(() => {
        // If health check fails, we can't determine mode
        setDataMode('unknown');
      });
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
            backgroundColor: dataMode === 'local' ? '#1a1a2e' : '#0d2818',
            border: `1px solid ${dataMode === 'local' ? '#3a3a5e' : '#1e4a2b'}`,
            borderRadius: '14px',
            padding: '4px 10px',
            fontSize: '11px',
            fontWeight: 700,
            color: dataMode === 'local' ? '#8b8bff' : '#34c759',
            letterSpacing: '0.03em',
            pointerEvents: 'none',
          }}
        >
          <span
            style={{
              width: '6px',
              height: '6px',
              borderRadius: '50%',
              backgroundColor: dataMode === 'local' ? '#8b8bff' : '#34c759',
              display: 'inline-block',
            }}
          />
          {dataMode === 'local' ? 'Local data' : 'Cloud data'}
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
      </main>

      <Navigation currentTab={currentTab} onSelectTab={setCurrentTab} />
    </div>
  );
};

export default App;
