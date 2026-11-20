import React from 'react';
import { Home, Timer, Flame, Award, TrendingUp, Users, MessageCircle } from 'lucide-react';

export type TabType = 'home' | 'workout' | 'live' | 'summary' | 'progress' | 'coach' | 'talk' | 'plans';

interface NavigationProps {
  currentTab: TabType;
  onSelectTab: (tab: TabType) => void;
}

export const Navigation: React.FC<NavigationProps> = ({ currentTab, onSelectTab }) => {
  const tabs: { id: TabType; label: string; icon: React.ReactNode }[] = [
    { id: 'home', label: 'Home', icon: <Home size={20} /> },
    { id: 'workout', label: 'Day 1', icon: <Timer size={20} /> },
    { id: 'live', label: 'Box', icon: <Flame size={20} /> },
    { id: 'summary', label: 'Summary', icon: <Award size={20} /> },
    { id: 'progress', label: 'Progress', icon: <TrendingUp size={20} /> },
    { id: 'coach', label: 'Gym HQ', icon: <Users size={20} /> },
    { id: 'talk', label: 'Talk', icon: <MessageCircle size={20} /> },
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
        padding: '4px 2px',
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
            style={{
              flex: 1,
              minHeight: '48px',
              minWidth: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              color: isActive ? '#ff3b30' : '#888892',
              transition: 'color 0.15s ease',
              padding: '4px 2px',
            }}
          >
            <div style={{ transform: isActive ? 'scale(1.08)' : 'scale(1)', transition: 'transform 0.15s ease' }}>
              {tab.icon}
            </div>
            <span
              style={{
                fontSize: '10px',
                fontWeight: isActive ? 700 : 500,
                marginTop: '3px',
                letterSpacing: '0.01em',
                whiteSpace: 'nowrap',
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
