import React from 'react';
import { Home, Flame, Award, TrendingUp, Users, MessageCircle, Lock } from 'lucide-react';
import { AppTab, PREMIUM_FEATURE_MESSAGE } from '../lib/featureAccess';

export type TabType = AppTab;

interface NavigationProps {
  currentTab: TabType;
  canAccessBox: boolean;
  canAccessTalk?: boolean;
  onSelectTab: (tab: TabType) => void;
}

export const Navigation: React.FC<NavigationProps> = ({
  currentTab,
  canAccessBox,
  canAccessTalk = true,
  onSelectTab,
}) => {
  const tabs: { id: TabType; label: string; icon: React.ReactNode; locked: boolean }[] = [
    { id: 'home', label: 'Home', icon: <Home size={20} />, locked: false },
    { id: 'live', label: 'Box', icon: <Flame size={20} />, locked: !canAccessBox },
    { id: 'summary', label: 'Summary', icon: <Award size={20} />, locked: false },
    { id: 'progress', label: 'Progress', icon: <TrendingUp size={20} />, locked: false },
    { id: 'coach', label: 'Gym HQ', icon: <Users size={20} />, locked: false },
    { id: 'talk', label: 'Talk', icon: <MessageCircle size={20} />, locked: !canAccessTalk },
  ];

  return (
    <nav
      aria-label="Bottom Navigation"
      data-testid="bottom-nav"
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
        const isActive = currentTab === tab.id && !tab.locked;
        return (
          <button
            key={tab.id}
            type="button"
            data-testid={`nav-tab-${tab.id}`}
            data-locked={tab.locked ? 'true' : 'false'}
            aria-current={isActive ? 'page' : undefined}
            aria-disabled={tab.locked ? 'true' : undefined}
            title={tab.locked ? `${tab.label} — ${PREMIUM_FEATURE_MESSAGE}` : tab.label}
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
              cursor: tab.locked ? 'not-allowed' : 'pointer',
              color: tab.locked ? '#585866' : isActive ? '#ff3b30' : '#888892',
              opacity: tab.locked ? 0.65 : 1,
              transition: 'color 0.15s ease, opacity 0.15s ease',
              padding: '4px 2px',
            }}
          >
            <div
              style={{
                position: 'relative',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                transform: isActive ? 'scale(1.08)' : 'scale(1)',
                transition: 'transform 0.15s ease',
              }}
            >
              {tab.icon}
              {tab.locked && (
                <span
                  data-testid={`nav-lock-${tab.id}`}
                  aria-label="Premium locked"
                  style={{
                    position: 'absolute',
                    top: '-5px',
                    right: '-8px',
                    width: '14px',
                    height: '14px',
                    borderRadius: '50%',
                    backgroundColor: '#2b1414',
                    border: '1px solid #ff453a',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#ff6b63',
                  }}
                >
                  <Lock size={8} />
                </span>
              )}
            </div>
            <span
              style={{
                fontSize: '10px',
                fontWeight: isActive ? 700 : 500,
                marginTop: '3px',
                letterSpacing: '0.01em',
                whiteSpace: 'nowrap',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '2px',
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
