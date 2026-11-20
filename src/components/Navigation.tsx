import React from 'react';
import { Home, Flame, Award, TrendingUp, Users, MessageCircle } from 'lucide-react';

export type TabType = 'home' | 'live' | 'summary' | 'progress' | 'coach' | 'talk';

interface NavigationProps {
  currentTab: TabType;
  onSelectTab: (tab: TabType) => void;
}

export const Navigation: React.FC<NavigationProps> = ({ currentTab, onSelectTab }) => {
  const tabs: { id: TabType; label: string; icon: React.ReactNode }[] = [
    { id: 'home', label: 'Home', icon: <Home size={22} /> },
    { id: 'live', label: 'Live Coach', icon: <Flame size={22} /> },
    { id: 'summary', label: 'Summary', icon: <Award size={22} /> },
    { id: 'progress', label: 'Progress', icon: <TrendingUp size={22} /> },
    { id: 'coach', label: 'Coach View', icon: <Users size={22} /> },
    { id: 'talk', label: 'Talk', icon: <MessageCircle size={22} /> },
  ];

  return (
    <nav
      aria-label="Bottom Navigation"
      style={{
        position: 'fixed',
        bottom: 0,
        left: 0,
        right: 0,
        backgroundColor: '#111116',
        borderTop: '1px solid #23232c',
        display: 'flex',
        justifyContent: 'space-around',
        alignItems: 'center',
        padding: '6px 4px',
        zIndex: 50,
        backdropFilter: 'blur(10px)',
      }}
    >
      {tabs.map((tab) => {
        const isActive = currentTab === tab.id;
        return (
          <button
            key={tab.id}
            onClick={() => onSelectTab(tab.id)}
            className="touch-target"
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              color: isActive ? '#ff3b30' : '#888892',
              transition: 'color 0.15s ease',
              padding: '4px 0',
            }}
          >
            <div style={{ transform: isActive ? 'scale(1.1)' : 'scale(1)', transition: 'transform 0.15s ease' }}>
              {tab.icon}
            </div>
            <span
              style={{
                fontSize: '11px',
                fontWeight: isActive ? 700 : 500,
                marginTop: '3px',
                letterSpacing: '0.02em',
              }}
            >
              {tab.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
};
