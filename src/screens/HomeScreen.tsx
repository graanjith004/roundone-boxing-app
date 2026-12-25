import React, { useEffect, useState } from 'react';
import {
  Zap,
  Clock,
  CalendarDays,
  Play,
  Building2,
  ChevronRight,
  Pencil,
  Check,
  Flame,
  Sparkles,
  Camera,
} from 'lucide-react';
import {
  ActivityPeriod,
  DailyActivityPoint,
  PeriodActivitySummary,
  WorkoutCategory,
  WorkoutRecord,
  formatTrainingDuration,
  getLast7DaysActivity,
  getPeriodActivitySummary,
  loadPeriodActivitySummary,
} from '../lib/activity';
import { ClubMembership } from '../lib/clubMembership';
import { findClubById, getCurrentUserAssignedDrill } from '../lib/clubStore';
import { PlanStatus } from '../lib/plan';
import { DEFAULT_USER_NAME, formatGreeting, sanitizeUserName } from '../lib/userProfile';
import { LIMITLESS_BOXING_CLUB } from '../data/clubs';
import { AI_FEATURE_NAMES } from '../lib/i18n';
import type { StudentAccessDecision } from '../lib/studentAccess';
import { PILOT_MODE } from '../config/pilot';
import { UserRole } from '../lib/rbac';
import {
  evaluateAiReviewLimit,
  getOpenClubDrillBlock,
} from '../lib/freeTierAndLimits';
import {
  AiReviewLimitBanner,
  OpenClubCard,
} from '../components/marketplace/OpenClubAndLimitsPanel';

interface HomeScreenProps {
  userName?: string;
  onChangeUserName?: (name: string) => void;
  planStatus?: PlanStatus;
  clubMembership?: ClubMembership | null;
  effectiveRole?: UserRole;
  activityVersion?: number;
  workouts?: WorkoutRecord[];
  onStartTraining: () => void;
  onOpenClubs: () => void;
  onOpenLiveBox: () => void;
  onOpenProgress?: () => void;
  /** Account creation or trial start ISO timestamp anchoring the 14-day Open Club drill block. */
  openClubAnchorIso?: string | null;
  aiReviewsUsedToday?: number;
  aiReviewsUsedThisMonth?: number;
  onOpenPlans?: () => void;
  onOpenCoaches?: () => void;
  studentAccess?: StudentAccessDecision;
}

const CATEGORY_META: Record<WorkoutCategory, { label: string; color: string; bg: string }> = {
  guided: { label: 'Guided', color: '#2557ff', bg: '#eef2ff' },
  club_video: { label: 'Club', color: '#16a34a', bg: '#dcfce7' },
  live_box: { label: AI_FEATURE_NAMES.en.featureName, color: '#ea580c', bg: '#ffedd5' },
};

export const HomeScreen: React.FC<HomeScreenProps> = ({
  userName = DEFAULT_USER_NAME,
  onChangeUserName,
  planStatus,
  clubMembership = null,
  effectiveRole,
  activityVersion = 0,
  workouts,
  onStartTraining,
  onOpenClubs,
  onOpenLiveBox,
  onOpenProgress,
  openClubAnchorIso = null,
  aiReviewsUsedToday = 0,
  aiReviewsUsedThisMonth = 0,
  onOpenPlans,
  onOpenCoaches,
  studentAccess,
}) => {
  const [period, setPeriod] = useState<ActivityPeriod>('week');
  const [summary, setSummary] = useState<PeriodActivitySummary>(() =>
    workouts ? getPeriodActivitySummary(workouts, 'week') : loadPeriodActivitySummary('week'),
  );
  const [last7Days, setLast7Days] = useState<DailyActivityPoint[]>(() =>
    getLast7DaysActivity({ workouts }),
  );
  const [assignedDrill, setAssignedDrill] = useState<string>(() => getCurrentUserAssignedDrill());
  const [localUserName, setLocalUserName] = useState<string>(() => sanitizeUserName(userName));
  const [editingName, setEditingName] = useState(false);
  const activeUserName = sanitizeUserName(onChangeUserName ? userName : localUserName);
  const [nameDraft, setNameDraft] = useState(activeUserName);

  useEffect(() => {
    setNameDraft(activeUserName);
  }, [activeUserName]);

  useEffect(() => {
    const refresh = () => {
      setSummary(
        workouts ? getPeriodActivitySummary(workouts, period) : loadPeriodActivitySummary(period),
      );
      setLast7Days(getLast7DaysActivity({ workouts }));
      setAssignedDrill(getCurrentUserAssignedDrill());
    };
    refresh();
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [period, activityVersion, clubMembership, workouts]);

  const handleSaveName = () => {
    const clean = sanitizeUserName(nameDraft);
    setLocalUserName(clean);
    onChangeUserName?.(clean);
    setNameDraft(clean);
    setEditingName(false);
  };

  const activeClub = findClubById(clubMembership?.clubId);
  const role: UserRole = effectiveRole ?? (activeClub ? 'student' : 'user');
  void planStatus;

  // Build crisp 7-column capsule bars (inspired directly by the reference UI)
  const chartBars =
    period === 'week'
      ? last7Days.map((d) => ({
          key: d.date,
          label: d.isToday ? 'Now' : d.dayLabel.slice(0, 1),
          value: d.minutes,
          highlight: d.isToday,
        }))
      : [
          { key: 'w1', label: 'W1', value: Math.round(summary.totalMinutes * 0.2), highlight: false },
          { key: 'w2', label: 'W2', value: Math.round(summary.totalMinutes * 0.25), highlight: false },
          { key: 'w3', label: 'W3', value: Math.round(summary.totalMinutes * 0.2), highlight: false },
          { key: 'w4', label: 'W4', value: Math.round(summary.totalMinutes * 0.35), highlight: true },
        ];

  const maxBar = Math.max(15, ...chartBars.map((b) => b.value));
  const peakIdx = chartBars.reduce(
    (bestIdx, bar, idx, arr) => (bar.value > arr[bestIdx].value ? idx : bestIdx),
    chartBars.length - 1,
  );

  return (
    <div
      data-testid="home-simple-screen"
      style={{ padding: '12px 18px 144px 18px', maxWidth: '480px', margin: '0 auto' }}
    >
      {/* 1. Reference-Style Greeting Header */}
      <header
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: '10px',
          marginBottom: '18px',
        }}
      >
        <div style={{ minWidth: 0, flex: 1 }}>
          {editingName ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <input
                type="text"
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSaveName();
                  if (e.key === 'Escape') {
                    setNameDraft(activeUserName);
                    setEditingName(false);
                  }
                }}
                aria-label="Your name"
                data-testid="user-name-input"
                maxLength={40}
                autoFocus
                style={{
                  flex: 1,
                  minWidth: 0,
                  minHeight: '36px',
                  backgroundColor: '#ffffff',
                  border: '1.5px solid #2557ff',
                  borderRadius: '10px',
                  color: '#111318',
                  padding: '4px 10px',
                  fontSize: '14px',
                  fontWeight: 700,
                }}
              />
              <button
                type="button"
                onClick={handleSaveName}
                data-testid="save-user-name-btn"
                style={{
                  minHeight: '36px',
                  padding: '0 12px',
                  borderRadius: '10px',
                  border: 'none',
                  backgroundColor: '#2557ff',
                  color: '#ffffff',
                  fontSize: '12px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                }}
              >
                <Check size={14} /> Save
              </button>
            </div>
          ) : (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span
                  data-testid="home-greeting"
                  style={{ fontSize: '13px', fontWeight: 600, color: '#64748b' }}
                >
                  {formatGreeting(activeUserName)}
                </span>
                {onChangeUserName && (
                  <button
                    type="button"
                    onClick={() => setEditingName(true)}
                    data-testid="edit-user-name-btn"
                    aria-label="Edit your name"
                    style={{
                      width: '22px',
                      height: '22px',
                      borderRadius: '6px',
                      border: '1px solid #e2e8f0',
                      backgroundColor: '#ffffff',
                      color: '#64748b',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                    }}
                  >
                    <Pencil size={10} />
                  </button>
                )}
                {role === 'student' && (
                  <span
                    data-testid="home-role-pill"
                    style={{
                      fontSize: '10px',
                      fontWeight: 800,
                      padding: '2px 8px',
                      borderRadius: '999px',
                      backgroundColor: '#dcfce7',
                      color: '#15803d',
                      letterSpacing: '0.02em',
                    }}
                  >
                    CLUB MEMBER
                  </span>
                )}
              </div>
              <h1
                style={{
                  margin: '2px 0 0 0',
                  fontSize: '23px',
                  fontWeight: 900,
                  color: '#111318',
                  letterSpacing: '-0.02em',
                }}
              >
                WELCOME BACK!
              </h1>
            </>
          )}
        </div>

        {/* Iconic Electric-Blue Lightning Streak Pill */}
        <div
          data-testid="home-streak-badge"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            backgroundColor: '#ffffff',
            border: '1px solid #e6ebf2',
            boxShadow: '0 4px 12px rgba(15, 23, 42, 0.05)',
            padding: '7px 12px',
            borderRadius: '999px',
            flexShrink: 0,
          }}
        >
          <Zap size={14} color="#2557ff" fill="#2557ff" />
          <span style={{ fontSize: '13px', fontWeight: 900, color: '#2557ff', whiteSpace: 'nowrap' }}>
            {summary.currentStreak}
          </span>
        </div>
      </header>

      {/* 2. Reference-Style Activity Bar Chart Card (This Week / This Month) */}
      <section
        data-testid="home-activity-card"
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #eceff5',
          borderRadius: '22px',
          padding: '18px',
          marginBottom: '14px',
          boxShadow: '0 10px 26px rgba(15, 23, 42, 0.05)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', marginBottom: '16px' }}>
          <div>
            <div style={{ fontSize: '11px', fontWeight: 700, color: '#8a94a6' }}>
              {period === 'week' ? 'Weekly Activity' : 'Monthly Activity'}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '7px', marginTop: '2px' }}>
              <span
                data-testid="home-stat-time"
                style={{ fontSize: '26px', fontWeight: 900, color: '#111318', letterSpacing: '-0.03em' }}
              >
                {formatTrainingDuration(summary.totalMinutes)}
              </span>
              <span
                style={{
                  width: '22px',
                  height: '22px',
                  borderRadius: '50%',
                  backgroundColor: '#eef2ff',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Zap size={12} color="#2557ff" fill="#2557ff" />
              </span>
            </div>
          </div>

          {/* Dark Pill Period Switcher (Reference-style) */}
          <div
            role="tablist"
            aria-label="Activity Timeframe"
            style={{
              display: 'inline-flex',
              backgroundColor: '#f1f4f9',
              borderRadius: '999px',
              padding: '3px',
              gap: '2px',
            }}
          >
            <button
              type="button"
              role="tab"
              aria-selected={period === 'week'}
              data-testid="period-toggle-week"
              onClick={() => setPeriod('week')}
              style={{
                minHeight: '28px',
                padding: '3px 11px',
                borderRadius: '999px',
                border: 'none',
                backgroundColor: period === 'week' ? '#111318' : 'transparent',
                color: period === 'week' ? '#ffffff' : '#64748b',
                fontSize: '11px',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              This Week
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={period === 'month'}
              data-testid="period-toggle-month"
              onClick={() => setPeriod('month')}
              style={{
                minHeight: '28px',
                padding: '3px 11px',
                borderRadius: '999px',
                border: 'none',
                backgroundColor: period === 'month' ? '#111318' : 'transparent',
                color: period === 'month' ? '#ffffff' : '#64748b',
                fontSize: '11px',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              This Month
            </button>
          </div>
        </div>

        {/* Capsule Vertical Bar Chart */}
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            height: '92px',
            gap: '8px',
            paddingTop: '20px',
            marginBottom: '6px',
          }}
        >
          {chartBars.map((bar, idx) => {
            const isBlue = idx === peakIdx || bar.highlight;
            const barH = bar.value > 0 ? Math.max(18, Math.round((bar.value / maxBar) * 62)) : 14;
            return (
              <div
                key={bar.key}
                style={{
                  flex: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'flex-end',
                  height: '100%',
                  position: 'relative',
                }}
              >
                {idx === peakIdx && bar.value > 0 && (
                  <span
                    style={{
                      position: 'absolute',
                      top: 0,
                      backgroundColor: '#2557ff',
                      color: '#ffffff',
                      fontSize: '9px',
                      fontWeight: 800,
                      padding: '2px 7px',
                      borderRadius: '999px',
                      whiteSpace: 'nowrap',
                      boxShadow: '0 4px 10px rgba(37, 87, 255, 0.28)',
                    }}
                  >
                    {bar.value}m
                  </span>
                )}
                <div
                  style={{
                    width: '8px',
                    height: `${barH}px`,
                    borderRadius: '999px',
                    backgroundColor: isBlue && bar.value > 0 ? '#2557ff' : isBlue ? '#93c5fd' : '#e2e8f0',
                    transition: 'height 0.25s ease',
                  }}
                />
              </div>
            );
          })}
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
          {chartBars.map((bar, idx) => (
            <div
              key={`${bar.key}-lbl`}
              style={{
                flex: 1,
                textAlign: 'center',
                fontSize: '10px',
                fontWeight: idx === peakIdx || bar.highlight ? 800 : 600,
                color: idx === peakIdx || bar.highlight ? '#111318' : '#94a3b8',
              }}
            >
              {bar.label}
            </div>
          ))}
        </div>
      </section>

      {/* 3. Reference-Style "Best Record 🔥" 2-Tile Stat Row */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '8px', paddingLeft: '2px' }}>
        <span style={{ fontSize: '13px', fontWeight: 800, color: '#111318' }}>Your Streak</span>
        <Flame size={14} color="#f59e0b" fill="#f59e0b" />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '16px' }}>
        <div
          style={{
            backgroundColor: '#ffffff',
            border: '1px solid #eceff5',
            borderRadius: '18px',
            padding: '14px',
            boxShadow: '0 6px 18px rgba(15, 23, 42, 0.04)',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
          }}
        >
          <div
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '50%',
              backgroundColor: '#eef2ff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Zap size={17} color="#2557ff" fill="#2557ff" />
          </div>
          <div>
            <div data-testid="home-stat-streak" style={{ fontSize: '20px', fontWeight: 900, color: '#111318', lineHeight: 1.1 }}>
              {summary.currentStreak} {summary.currentStreak === 1 ? 'Day' : 'Days'}
            </div>
            <div style={{ fontSize: '11px', fontWeight: 600, color: '#8a94a6', marginTop: '2px' }}>
              Current Streak
            </div>
          </div>
        </div>

        <div
          style={{
            backgroundColor: '#ffffff',
            border: '1px solid #eceff5',
            borderRadius: '18px',
            padding: '14px',
            boxShadow: '0 6px 18px rgba(15, 23, 42, 0.04)',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
          }}
        >
          <div
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '50%',
              backgroundColor: '#111318',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <CalendarDays size={16} color="#ffffff" />
          </div>
          <div>
            <div data-testid="home-stat-days" style={{ fontSize: '20px', fontWeight: 900, color: '#111318', lineHeight: 1.1 }}>
              {summary.daysTrained} {summary.daysTrained === 1 ? 'Day' : 'Days'}
            </div>
            <div style={{ fontSize: '11px', fontWeight: 600, color: '#8a94a6', marginTop: '2px' }}>
              Active {period === 'week' ? 'Week' : 'Month'}
            </div>
          </div>
        </div>
      </div>

      {/* 4. Single Club Card (Your Club or Limitless Boxing) */}
      {(() => {
        const displayClub = activeClub ?? LIMITLESS_BOXING_CLUB;
        return (
          <button
            type="button"
            onClick={onOpenClubs}
            data-testid="home-club-card"
            style={{
              width: '100%',
              textAlign: 'left',
              backgroundColor: '#ffffff',
              border: activeClub ? '1.5px solid #2557ff' : '1px solid #eceff5',
              borderRadius: '20px',
              padding: '14px 16px',
              marginBottom: '14px',
              boxShadow: '0 8px 22px rgba(15, 23, 42, 0.05)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
              <div
                style={{
                  width: '42px',
                  height: '42px',
                  borderRadius: '14px',
                  backgroundColor: activeClub ? '#2557ff' : '#eef2ff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Building2 size={19} color={activeClub ? '#ffffff' : '#2557ff'} />
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '10px', fontWeight: 800, color: '#2557ff', letterSpacing: '0.04em' }}>
                  {activeClub ? 'YOUR CLUB' : 'PARTNER BOXING CLUB'}
                </div>
                <div
                  style={{
                    fontSize: '15px',
                    fontWeight: 900,
                    color: '#111318',
                    marginTop: '2px',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {displayClub.name}
                </div>
                <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                  {displayClub.area}, {displayClub.city} &bull; {displayClub.openHours}
                </div>
              </div>
            </div>
            <ChevronRight size={18} color="#94a3b8" style={{ flexShrink: 0 }} />
          </button>
        );
      })()}

      {/* Coach-assigned focus drill banner when student */}
      {activeClub && assignedDrill && (
        <div
          data-testid="student-assigned-drill-banner"
          style={{
            backgroundColor: '#eef2ff',
            border: '1px solid #c7d2fe',
            borderRadius: '14px',
            padding: '10px 14px',
            marginBottom: '14px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
            <Sparkles size={15} color="#2557ff" style={{ flexShrink: 0 }} />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '10px', fontWeight: 800, color: '#2557ff' }}>COACH ASSIGNED DRILL</div>
              <div style={{ fontSize: '12px', fontWeight: 800, color: '#111318', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {assignedDrill}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenClubs}
            style={{
              minHeight: '30px',
              padding: '4px 10px',
              borderRadius: '999px',
              border: 'none',
              backgroundColor: '#2557ff',
              color: '#ffffff',
              fontSize: '11px',
              fontWeight: 800,
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            Open
          </button>
        </div>
      )}

      {/* 5. What You Trained (Clean White Rows) */}
      <section
        data-testid="home-what-trained"
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #eceff5',
          borderRadius: '20px',
          padding: '16px',
          marginBottom: '14px',
          boxShadow: '0 8px 22px rgba(15, 23, 42, 0.04)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
          <span style={{ fontSize: '13px', fontWeight: 800, color: '#111318' }}>
            What You Trained
          </span>
          {onOpenProgress && (
            <button
              type="button"
              onClick={onOpenProgress}
              style={{
                background: 'none',
                border: 'none',
                color: '#2557ff',
                fontSize: '11px',
                fontWeight: 800,
                cursor: 'pointer',
                padding: 0,
              }}
            >
              History →
            </button>
          )}
        </div>

        {summary.trainedItems.length === 0 ? (
          <p
            data-testid="home-what-trained-empty"
            style={{ margin: 0, fontSize: '12px', color: '#64748b', lineHeight: 1.45 }}
          >
            No workouts logged {period === 'week' ? 'this week' : 'this month'} yet. Tap Start Training below to begin your streak.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {summary.trainedItems.slice(0, 4).map((item) => {
              const meta = CATEGORY_META[item.category];
              return (
                <div
                  key={`${item.category}-${item.title}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    backgroundColor: '#f8fafc',
                    border: '1px solid #eef2f6',
                    borderRadius: '14px',
                    padding: '10px 12px',
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: '13px',
                        fontWeight: 800,
                        color: '#111318',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {item.title}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '3px' }}>
                      <span
                        style={{
                          fontSize: '10px',
                          fontWeight: 800,
                          color: meta.color,
                          backgroundColor: meta.bg,
                          padding: '1px 7px',
                          borderRadius: '999px',
                        }}
                      >
                        {meta.label}
                      </span>
                      <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>
                        {item.sessions} {item.sessions === 1 ? 'session' : 'sessions'}
                      </span>
                    </div>
                  </div>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', flexShrink: 0 }}>
                    <Clock size={12} color="#64748b" />
                    <span style={{ fontSize: '13px', fontWeight: 900, color: '#2557ff' }}>
                      {formatTrainingDuration(item.totalMinutes)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 6. Simple Primary Action Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '10px' }}>
        <button
          type="button"
          onClick={onStartTraining}
          data-testid="home-start-training-btn"
          className="touch-target"
          style={{
            minHeight: '50px',
            borderRadius: '16px',
            border: 'none',
            backgroundColor: '#2557ff',
            color: '#ffffff',
            fontSize: '15px',
            fontWeight: 800,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            boxShadow: '0 10px 24px rgba(37, 87, 255, 0.28)',
          }}
        >
          <Play size={16} fill="#ffffff" />
          Start Training
        </button>

        {(!studentAccess || studentAccess.canUseTrainWithAi) && (
          <button
            type="button"
            onClick={onOpenLiveBox}
            data-testid="home-live-box-btn"
            style={{
              minHeight: '50px',
              padding: '0 16px',
              borderRadius: '16px',
              border: '1px solid #e2e8f0',
              backgroundColor: '#111318',
              color: '#ffffff',
              fontSize: '13px',
              fontWeight: 800,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              whiteSpace: 'nowrap',
            }}
          >
            <Camera size={15} />
            {AI_FEATURE_NAMES.en.featureName}
          </button>
        )}
      </div>

      {studentAccess && !studentAccess.canUseTrainWithAi && studentAccess.hiddenAiRecoveryMessage && (
        <div
          data-testid="home-ai-hidden-card"
          style={{
            marginTop: '12px',
            backgroundColor: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: '14px',
            padding: '12px 14px',
            fontSize: '12px',
            color: '#475569',
            lineHeight: 1.45,
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
          }}
        >
          <span style={{ fontWeight: 700, color: '#111318' }}>
            {studentAccess.hiddenAiRecoveryMessage}
          </span>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={onOpenClubs}
              data-testid="home-ai-hidden-clubs-btn"
              style={{
                minHeight: '34px',
                padding: '0 12px',
                borderRadius: '999px',
                border: 'none',
                backgroundColor: '#2557ff',
                color: '#ffffff',
                fontSize: '12px',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              View clubs
            </button>
            {!PILOT_MODE && onOpenPlans && (
              <button
                type="button"
                onClick={onOpenPlans}
                style={{
                  minHeight: '34px',
                  padding: '0 12px',
                  borderRadius: '999px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#ffffff',
                  color: '#111318',
                  fontSize: '12px',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                View plans
              </button>
            )}
          </div>
        </div>
      )}

      {/* Marketplace v3: AI review limit banner & RoundOne Open Club (14-day drill block) */}
      {(planStatus || openClubAnchorIso) && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '14px' }}>
          {planStatus && (
            <AiReviewLimitBanner
              status={evaluateAiReviewLimit({
                tier: planStatus.isPro
                  ? 'pro'
                  : planStatus.subscriptionStatus === 'trial'
                    ? 'trial'
                    : 'free',
                usedToday: aiReviewsUsedToday,
                usedThisMonth: aiReviewsUsedThisMonth,
              })}
            />
          )}
          {openClubAnchorIso && !planStatus?.isPro && (
            <OpenClubCard
              block={getOpenClubDrillBlock(openClubAnchorIso)}
              onUpgradePro={() => onOpenPlans?.()}
              onContactCoaches={() => (onOpenCoaches ?? onOpenClubs)()}
            />
          )}
        </div>
      )}
    </div>
  );
};
