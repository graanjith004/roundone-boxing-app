import React from 'react';
import {
  LayoutGrid,
  Building2,
  Trophy,
  UserRound,
  Video,
  Users,
  Activity,
  Lock,
} from 'lucide-react';
import { AppTab, PREMIUM_FEATURE_MESSAGE } from '../lib/featureAccess';
import { AccountDivision } from '../lib/rbac';

const BoxingGlovesIcon: React.FC<{ size?: number }> = ({ size = 26 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    data-testid="boxing-gloves-icon"
  >
    <g transform="rotate(-14 7 12)">
      <path d="M3.5 9.5a3.5 3.5 0 0 1 7 0v3a2.5 2.5 0 0 1-2.5 2.5h-2a2.5 2.5 0 0 1-2.5-2.5v-3Z" />
      <path d="M10.5 10.6h.7a1.1 1.1 0 0 1 0 2.2h-.7" />
      <path d="M4.5 15h5v2.7a.8.8 0 0 1-.8.8H5.3a.8.8 0 0 1-.8-.8V15Z" />
    </g>
    <g transform="rotate(14 17 12)">
      <path d="M13.5 9.5a3.5 3.5 0 0 1 7 0v3a2.5 2.5 0 0 1-2.5 2.5h-2a2.5 2.5 0 0 1-2.5-2.5v-3Z" />
      <path d="M13.5 10.6h-.7a1.1 1.1 0 0 0 0 2.2h.7" />
      <path d="M14.5 15h5v2.7a.8.8 0 0 1-.8.8h-3.4a.8.8 0 0 1-.8-.8V15Z" />
    </g>
  </svg>
);

export type TabType = AppTab;

interface NavigationProps {
  currentTab: TabType;
  accountDivision?: AccountDivision;
  canAccessBox: boolean;
  canAccessTalk?: boolean;
  hasClubMembership?: boolean;
  onSelectTab: (tab: TabType) => void;
}

interface NavItem {
  id: TabType;
  label: string;
  icon: React.ReactNode;
  locked: boolean;
  activeMatches: TabType[];
  isCenterAction?: boolean;
  showDot?: boolean;
}

export const Navigation: React.FC<NavigationProps> = ({
  currentTab,
  accountDivision = 'boxer',
  canAccessBox,
  canAccessTalk = true,
  hasClubMembership = false,
  onSelectTab,
}) => {
  const boxerTabs: NavItem[] = [
    {
      id: 'home',
      label: 'Home',
      icon: <LayoutGrid size={20} />,
      locked: false,
      activeMatches: ['home'],
    },
    {
      id: 'clubs',
      label: hasClubMembership ? 'Your Club' : 'Clubs',
      icon: <Building2 size={20} />,
      locked: false,
      activeMatches: ['clubs'],
      showDot: hasClubMembership,
    },
    {
      id: 'train',
      label: 'Train',
      icon: <BoxingGlovesIcon size={26} />,
      locked: false,
      activeMatches: ['train', 'live'],
      isCenterAction: true,
    },
    {
      id: 'progress',
      label: 'Progress',
      icon: <Trophy size={20} />,
      locked: false,
      activeMatches: ['progress', 'summary'],
    },
    {
      id: 'talk',
      label: 'Coaches',
      icon: <UserRound size={20} />,
      locked: !canAccessTalk,
      activeMatches: ['talk'],
    },
  ];

  const coachTabs: NavItem[] = [
    {
      id: 'coach_club',
      label: 'Club',
      icon: <Building2 size={20} />,
      locked: false,
      activeMatches: ['coach_club', 'coach_clubs', 'coach_overview'],
    },
    {
      id: 'coach_videos',
      label: 'Videos',
      icon: <Video size={20} />,
      locked: false,
      activeMatches: ['coach_videos'],
    },
    {
      id: 'coach_students',
      label: 'Students',
      icon: <Users size={20} />,
      locked: false,
      activeMatches: ['coach_students'],
    },
    {
      id: 'coach_monitor',
      label: 'Monitor',
      icon: <Activity size={20} />,
      locked: false,
      activeMatches: ['coach_monitor', 'coach'],
    },
    {
      id: 'coach_profile',
      label: 'Profile',
      icon: <UserRound size={20} />,
      locked: false,
      activeMatches: ['coach_profile', 'coach_earnings'],
    },
  ];

  const tabs = accountDivision === 'coach' ? coachTabs : boxerTabs;

  return (
    <nav
      aria-label="Bottom Navigation"
      data-testid="bottom-nav"
      data-division={accountDivision}
      data-box-access={canAccessBox ? 'enabled' : 'locked'}
      style={{
        position: 'fixed',
        bottom: 0,
        left: 0,
        right: 0,
        backgroundColor: '#ffffff',
        borderTop: '1px solid #eceff5',
        boxShadow: '0 -8px 28px rgba(15, 23, 42, 0.06)',
        display: 'flex',
        justifyContent: 'space-around',
        alignItems: 'center',
        padding: '6px 8px 10px 8px',
        zIndex: 60,
        pointerEvents: 'auto',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '480px',
          display: 'grid',
          gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))`,
          alignItems: 'center',
        }}
      >
        {tabs.map((tab, idx) => {
          const isActive = tab.activeMatches.includes(currentTab) && !tab.locked;

          if (tab.isCenterAction) {
            return (
              <button
                key={`${tab.id}-center-${idx}`}
                type="button"
                data-testid={accountDivision === 'coach' ? 'nav-tab-coach-create' : `nav-tab-${tab.id}`}
                data-locked={tab.locked ? 'true' : 'false'}
                aria-current={isActive ? 'page' : undefined}
                aria-label={tab.label}
                title={tab.label}
                onClick={() => onSelectTab(tab.id)}
                style={{
                  width: '54px',
                  height: '54px',
                  marginTop: '-22px',
                  borderRadius: '50%',
                  border: isActive ? '3px solid #2557ff' : '3px solid #ffffff',
                  backgroundColor: isActive ? '#2557ff' : '#111318',
                  color: '#ffffff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  boxShadow: isActive
                    ? '0 10px 24px rgba(37, 87, 255, 0.35)'
                    : '0 10px 22px rgba(17, 19, 24, 0.28)',
                  transition: 'transform 0.15s ease, background-color 0.15s ease',
                  flexShrink: 0,
                  justifySelf: 'center',
                  position: 'relative',
                  zIndex: 2,
                  touchAction: 'manipulation',
                }}
              >
                {tab.icon}
              </button>
            );
          }

          return (
            <button
              key={`${tab.id}-${idx}`}
              type="button"
              data-testid={`nav-tab-${tab.id}`}
              data-locked={tab.locked ? 'true' : 'false'}
              aria-current={isActive ? 'page' : undefined}
              aria-disabled={tab.locked ? 'true' : undefined}
              title={tab.locked ? `${tab.label} — ${PREMIUM_FEATURE_MESSAGE}` : tab.label}
              onClick={() => onSelectTab(tab.id)}
              style={{
                flex: 1,
                width: '100%',
                minHeight: '52px',
                minWidth: '48px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'none',
                border: 'none',
                cursor: tab.locked ? 'not-allowed' : 'pointer',
                color: tab.locked ? '#cbd5e1' : isActive ? '#2557ff' : '#8a94a6',
                transition: 'color 0.15s ease',
                padding: '2px 2px',
                position: 'relative',
                zIndex: 1,
                touchAction: 'manipulation',
              }}
            >
              <div
                style={{
                  position: 'relative',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {tab.icon}
                {tab.showDot && !tab.locked && (
                  <span
                    aria-hidden="true"
                    style={{
                      position: 'absolute',
                      top: '-2px',
                      right: '-4px',
                      width: '7px',
                      height: '7px',
                      borderRadius: '50%',
                      backgroundColor: '#16a34a',
                      border: '1.5px solid #ffffff',
                    }}
                  />
                )}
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
                      backgroundColor: '#fee2e2',
                      border: '1px solid #ef4444',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#ef4444',
                    }}
                  >
                    <Lock size={8} />
                  </span>
                )}
              </div>
              <span
                style={{
                  fontSize: '10px',
                  fontWeight: isActive ? 800 : 600,
                  marginTop: '3px',
                  whiteSpace: 'nowrap',
                }}
              >
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
