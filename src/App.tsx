import React, { useState } from 'react';
import { Navigation, TabType } from './components/Navigation';
import { HomeScreen } from './screens/HomeScreen';
import { LiveCoachScreen } from './screens/LiveCoachScreen';
import { RoundSummaryScreen } from './screens/RoundSummaryScreen';
import { ProgressScreen } from './screens/ProgressScreen';
import { CoachViewScreen } from './screens/CoachViewScreen';
import { RoundReview } from './types';
import { mockLastRound } from './data/mockData';

export const App: React.FC = () => {
  const [currentTab, setCurrentTab] = useState<TabType>('home');
  const [currentReview, setCurrentReview] = useState<RoundReview>(mockLastRound);
  const [demoModeActive, setDemoModeActive] = useState<boolean>(false);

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
