import React, { useEffect, useState } from 'react';
import {
  Flame,
  Play,
  ShieldAlert,
  Award,
  CalendarDays,
  Clock,
  Activity,
  Crown,
  Lock,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Pencil,
  Check,
  UserRound,
} from 'lucide-react';
import { RoundReview } from '../types';
import { Language } from '../lib/i18n';
import { ActivitySummary, loadActivitySummary, saveWorkout } from '../lib/activity';
import { VoiceCoachSetting } from '../components/VoiceCoachSetting';
import { HealthDisclaimer } from '../components/HealthDisclaimer';
import { VoiceCoach, audioQueue, loadVoiceCoach, saveVoiceCoach } from '../lib/audioQueue';
import { PlanStatus } from '../lib/plan';
import { getFeatureFlags } from '../lib/featureAccess';
import {
  PROGRAM_TOTAL_DAYS,
  TRAINING_PROGRAM_14_DAYS,
  canStartProgramDay,
  getProgramDay,
  groupWorkoutSections,
} from '../data/program';
import {
  ProgramProgressState,
  getDayProgress,
  getProgramOverviewStats,
  loadProgramProgress,
  markDayCompleted,
  markSegmentCompleted,
  resetDayFullProgress,
  resetDaySegmentProgress,
  unmarkSegmentCompleted,
} from '../lib/programProgress';
import { formatRoundTimer } from '../live/audio';
import { WorkoutScreen } from './WorkoutScreen';
import {
  DEFAULT_GEAR_MODE,
  DEFAULT_USER_NAME,
  GearMode,
  formatPersonalScoreLine,
  sanitizeUserName,
} from '../lib/userProfile';

interface HomeScreenProps {
  lastRound: RoundReview;
  language?: Language;
  voiceCoach?: VoiceCoach;
  onChangeVoiceCoach?: (voice: VoiceCoach) => void;
  planStatus?: PlanStatus;
  userName?: string;
  onChangeUserName?: (name: string) => void;
  gearMode?: GearMode;
  onChangeGearMode?: (mode: GearMode) => void;
  healthAccepted?: boolean;
  onAcceptHealth?: () => void;
  onRoundScored?: (review: RoundReview) => void;
  onViewSummary: () => void;
  onOpenPlans?: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  lastRound,
  language = 'en',
  voiceCoach,
  onChangeVoiceCoach,
  planStatus,
  userName = DEFAULT_USER_NAME,
  onChangeUserName,
  gearMode = DEFAULT_GEAR_MODE,
  onChangeGearMode,
  healthAccepted,
  onAcceptHealth,
  onRoundScored,
  onViewSummary,
  onOpenPlans,
}) => {
  const [localVoiceCoach, setLocalVoiceCoach] = useState<VoiceCoach>(() => voiceCoach ?? loadVoiceCoach());
  const activeVoiceCoach: VoiceCoach = voiceCoach ?? localVoiceCoach;
  const handleVoiceCoachChange = (next: VoiceCoach) => {
    setLocalVoiceCoach(next);
    saveVoiceCoach(next);
    audioQueue.setVoice(next);
    onChangeVoiceCoach?.(next);
  };

  const [localUserName, setLocalUserName] = useState<string>(() => sanitizeUserName(userName));
  const activeUserName = sanitizeUserName(onChangeUserName ? userName : localUserName);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(activeUserName);

  const [localGearMode, setLocalGearMode] = useState<GearMode>(gearMode);
  const activeGearMode: GearMode = onChangeGearMode ? gearMode : localGearMode;
  const handleSelectGearMode = (next: GearMode) => {
    setLocalGearMode(next);
    onChangeGearMode?.(next);
  };

  const [localHealthAccepted, setLocalHealthAccepted] = useState<boolean>(false);
  const isHealthAccepted = healthAccepted !== undefined ? healthAccepted : localHealthAccepted;
  const [healthRequiredWarning, setHealthRequiredWarning] = useState<boolean>(false);
  const handleAcceptHealth = () => {
    setHealthRequiredWarning(false);
    if (onAcceptHealth) {
      onAcceptHealth();
    } else {
      setLocalHealthAccepted(true);
    }
  };

  const [activity, setActivity] = useState<ActivitySummary>(() => loadActivitySummary());
  const [programProgress, setProgramProgress] = useState<ProgramProgressState>(() => loadProgramProgress());
  const [activeGuidedSession, setActiveGuidedSession] = useState<{
    dayNumber: number;
    startSegmentIndex: number;
    gearMode: GearMode;
  } | null>(null);
  const [showFullRoadmap, setShowFullRoadmap] = useState(false);

  useEffect(() => {
    setNameDraft(activeUserName);
  }, [activeUserName]);

  useEffect(() => {
    const refresh = () => {
      setActivity(loadActivitySummary());
      setProgramProgress(loadProgramProgress());
    };
    refresh();
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, []);

  const handleSaveName = () => {
    const clean = sanitizeUserName(nameDraft);
    setLocalUserName(clean);
    onChangeUserName?.(clean);
    setNameDraft(clean);
    setEditingName(false);
  };

  const overview = getProgramOverviewStats(programProgress);
  const day1 = overview.currentDay;
  const day2 = overview.nextDay ?? getProgramDay(2) ?? null;
  const day1Workout = day1.workout;
  const day1Progress = getDayProgress(programProgress, day1);
  const sections = day1Workout ? groupWorkoutSections(day1Workout) : null;
  const day1SegmentIds = day1Workout ? day1Workout.segments.map((s) => s.id) : [];
  const features = getFeatureFlags(planStatus);

  const warmupStartIdx = 0;
  const roundsStartIdx = Math.max(
    0,
    day1Workout?.segments.findIndex((s) => s.kind === 'round') ?? 1,
  );
  const cooldownStartIdx = Math.max(
    0,
    day1Workout?.segments.findIndex((s) => s.kind === 'cooldown') ?? 6,
  );

  // Quick-jump chips for the 5 key Day 1 segments (Warm-up, Round 1, Round 2, Round 3, Cool-down)
  const quickSegments = (day1Workout?.segments ?? [])
    .map((seg, index) => ({ seg, index }))
    .filter(({ seg }) => seg.kind !== 'rest');

  const handleStartGuidedDay = (dayNumber: number, startSegmentIndex: number = 0) => {
    const targetDay = getProgramDay(dayNumber);
    if (!canStartProgramDay(targetDay)) {
      return;
    }
    // Requirement: user MUST confirm the Pre-Session Health Check after every refresh before starting a workout
    if (!isHealthAccepted) {
      setHealthRequiredWarning(true);
      if (typeof document !== 'undefined') {
        document.getElementById('pre-session-health-check')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      return;
    }
    setHealthRequiredWarning(false);
    // Start with the selected gear mode; the in-session control can change it later.
    setActiveGuidedSession({
      dayNumber,
      startSegmentIndex,
      gearMode: activeGearMode,
    });
  };

  const handleSegmentComplete = (segmentId: string) => {
    if (!day1Workout) return;
    const updated = markSegmentCompleted(day1.dayNumber, day1.id, segmentId, day1SegmentIds);
    setProgramProgress(updated);
  };

  const handleWorkoutComplete = (summary: { segmentsDone: number; totalSec: number; avgFormScore?: number }) => {
    if (!day1Workout) return;
    const updated = markDayCompleted(day1.dayNumber, day1.id, day1SegmentIds);
    setProgramProgress(updated);
    saveWorkout({
      segmentsDone: summary.segmentsDone,
      minutes: Math.max(1, Math.round(summary.totalSec / 60)),
      avgFormScore: summary.avgFormScore ?? null,
    });
    setActivity(loadActivitySummary());
  };

  const handleRestartDay1 = () => {
    const updated = resetDaySegmentProgress(day1.id);
    setProgramProgress(updated);
  };

  const handleResetDay1Progress = () => {
    const updated = resetDayFullProgress(day1.dayNumber, day1.id);
    setProgramProgress(updated);
  };

  const handleResetSingleSegment = (segmentId: string) => {
    const updated = unmarkSegmentCompleted(day1.dayNumber, day1.id, segmentId);
    setProgramProgress(updated);
  };

  // Unified Step 1/7 (14%) progress display so bar, percentage, count, and CTA button always agree
  const currentStepNumber = day1Progress.isCompleted
    ? day1Progress.totalCount
    : Math.min(day1Progress.totalCount, day1Progress.completedCount + 1);
  const displayProgressPercent =
    day1Progress.totalCount > 0
      ? Math.min(100, Math.round((currentStepNumber / day1Progress.totalCount) * 100))
      : 0;

  const displayScore = lastRound.camera ? lastRound.camera.avg_form_score : lastRound.total_score;

  // Active guided training flow (Warm-up -> Boxing Rounds with Demo then AI Camera -> Cool-down)
  if (activeGuidedSession && day1Workout) {
    return (
      <WorkoutScreen
        language={language}
        planStatus={planStatus}
        userName={activeUserName}
        gearMode={activeGuidedSession.gearMode}
        onChangeGearMode={(next) => {
          handleSelectGearMode(next);
          setActiveGuidedSession((prev) =>
            prev ? { ...prev, gearMode: next } : prev,
          );
        }}
        initialSegmentIndex={activeGuidedSession.startSegmentIndex}
        startImmediately
        onSegmentComplete={handleSegmentComplete}
        onResetSegment={handleResetSingleSegment}
        onRoundScored={onRoundScored}
        onWorkoutComplete={handleWorkoutComplete}
        onRestartDay={handleRestartDay1}
        onBackHome={() => {
          setActiveGuidedSession(null);
          setProgramProgress(loadProgramProgress());
          setActivity(loadActivitySummary());
        }}
        onOpenPlans={onOpenPlans}
      />
    );
  }

  return (
    <div
      data-testid="home-guided-screen"
      style={{ padding: '12px 16px 96px 16px', maxWidth: '480px', margin: '0 auto' }}
    >
      {/* Brand Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', gap: '8px' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span
              style={{
                backgroundColor: '#ff3b30',
                color: '#fff',
                fontWeight: 900,
                fontSize: '12px',
                padding: '2px 6px',
                borderRadius: '4px',
                letterSpacing: '0.05em',
                flexShrink: 0,
              }}
            >
              R1
            </span>
            <h1 style={{ margin: 0, fontSize: '24px', fontWeight: 900, letterSpacing: '-0.02em' }}>
              ROUNDONE <span style={{ color: '#ff3b30' }}>AI</span>
            </h1>
          </div>
          <p style={{ margin: '2px 0 0 0', fontSize: '12px', color: '#8e8e93' }}>
            14-Day Guided Boxing Training
          </p>
        </div>

        {/* Streak badge */}
        <div
          data-testid="home-streak-badge"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '5px',
            backgroundColor: '#1f1915',
            border: '1px solid #422915',
            padding: '6px 10px',
            borderRadius: '20px',
            flexShrink: 0,
          }}
        >
          <Flame size={16} color="#ff9500" />
          <span style={{ fontSize: '12px', fontWeight: 800, color: '#ff9500', whiteSpace: 'nowrap' }}>
            {activity.currentStreak} {activity.currentStreak === 1 ? 'DAY' : 'DAYS'}
          </span>
        </div>
      </div>

      {/* Personalized Welcome Banner with Quick Inline Name Editor */}
      <div
        data-testid="welcome-user-banner"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          backgroundColor: '#14141d',
          border: '1px solid #282838',
          borderRadius: '12px',
          padding: '9px 12px',
          marginBottom: '12px',
        }}
      >
        {editingName ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', width: '100%' }}>
            <UserRound size={16} color="#ff9500" style={{ flexShrink: 0 }} />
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
              placeholder="Enter your name"
              style={{
                flex: 1,
                minHeight: '34px',
                backgroundColor: '#0c0c12',
                border: '1px solid #424258',
                borderRadius: '8px',
                color: '#fff',
                padding: '4px 10px',
                fontSize: '13px',
                fontWeight: 700,
              }}
            />
            <button
              type="button"
              onClick={handleSaveName}
              data-testid="save-user-name-btn"
              style={{
                minHeight: '34px',
                padding: '4px 10px',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: '#34c759',
                color: '#0a0a0c',
                fontSize: '12px',
                fontWeight: 900,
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
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
              <div
                style={{
                  width: '28px',
                  height: '28px',
                  borderRadius: '50%',
                  backgroundColor: '#251717',
                  border: '1px solid #5c2525',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <UserRound size={15} color="#ff6b63" />
              </div>
              <div style={{ minWidth: 0 }}>
                <div
                  data-testid="welcome-user-greeting"
                  style={{ fontSize: '14px', fontWeight: 900, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
                >
                  Welcome, {activeUserName}!
                </div>
                <div style={{ fontSize: '11px', color: '#8e8e93' }}>
                  Ready to sharpen your fundamentals today
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setEditingName(true)}
              data-testid="edit-user-name-btn"
              aria-label="Edit your name"
              style={{
                minHeight: '32px',
                padding: '4px 9px',
                borderRadius: '8px',
                border: '1px solid #2e2e3e',
                backgroundColor: '#1b1b26',
                color: '#d1d1d6',
                fontSize: '11px',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                flexShrink: 0,
              }}
            >
              <Pencil size={11} /> Edit
            </button>
          </>
        )}
      </div>

      {/* Subscription / Trial Status Banner */}
      {planStatus && onOpenPlans && (
        <button
          type="button"
          onClick={onOpenPlans}
          data-testid="home-trial-banner"
          style={{
            width: '100%',
            minHeight: '42px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            backgroundColor: planStatus.isPro
              ? '#0d2818'
              : planStatus.daysLeft > 0
                ? '#1e1910'
                : '#2b1414',
            border: `1px solid ${
              planStatus.isPro
                ? '#1e4a2b'
                : planStatus.daysLeft > 0
                  ? '#5a4318'
                  : '#632222'
            }`,
            borderRadius: '12px',
            padding: '8px 12px',
            marginBottom: '12px',
            cursor: 'pointer',
            textAlign: 'left',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
            <Crown
              size={15}
              color={planStatus.isPro ? '#34c759' : planStatus.daysLeft > 0 ? '#ffb800' : '#ff453a'}
              style={{ flexShrink: 0 }}
            />
            <span
              style={{
                fontSize: '12px',
                fontWeight: 800,
                color: planStatus.isPro ? '#34c759' : planStatus.daysLeft > 0 ? '#ffd166' : '#ff9995',
              }}
            >
              {planStatus.isPro
                ? 'AI Coach Pro · Live AI Camera & Box Active'
                : planStatus.daysLeft > 0
                  ? `AI Coach trial: ${planStatus.daysLeft} days left`
                  : 'Free Plan · Guided Drill Demo Only'}
            </span>
          </div>
          <span style={{ fontSize: '12px', fontWeight: 800, color: '#fff', whiteSpace: 'nowrap', flexShrink: 0 }}>
            {planStatus.isPro ? 'Plans →' : planStatus.daysLeft > 0 ? 'Plans →' : 'Subscribe →'}
          </span>
        </button>
      )}

      {/* Pre-Session Health & Safety Disclaimer (asked fresh on every page refresh & required before starting) */}
      <HealthDisclaimer
        userName={activeUserName}
        accepted={isHealthAccepted}
        highlightWarning={healthRequiredWarning}
        onAccept={handleAcceptHealth}
      />

      {/* Clean, Interactive Day 1 Guided Program Card */}
      <section
        data-testid="program-progress-card"
        style={{
          background: 'linear-gradient(145deg, #181822 0%, #111116 100%)',
          border: '1px solid #2a2a38',
          borderRadius: '16px',
          padding: '18px 16px',
          marginBottom: '14px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
          <span
            data-testid="current-training-day-label"
            style={{
              fontSize: '11px',
              fontWeight: 800,
              color: day1Progress.isCompleted ? '#34c759' : '#ff9500',
              backgroundColor: day1Progress.isCompleted ? '#0d2818' : '#221a0f',
              border: `1px solid ${day1Progress.isCompleted ? '#1e4a2b' : '#4a3418'}`,
              padding: '3px 8px',
              borderRadius: '6px',
              letterSpacing: '0.04em',
            }}
          >
            {day1Progress.isCompleted ? 'DAY 1 COMPLETED' : `DAY 1 OF ${PROGRAM_TOTAL_DAYS}`}
          </span>
          <span data-testid="program-days-completed" style={{ fontSize: '12px', fontWeight: 700, color: '#a1a1aa' }}>
            {overview.completedDaysCount}/{PROGRAM_TOTAL_DAYS} days &bull; {sections ? formatRoundTimer(sections.totalSec) : '13:00'}
          </span>
        </div>

        <h2 style={{ fontSize: '22px', fontWeight: 900, margin: '6px 0 6px 0', letterSpacing: '-0.02em' }}>
          {day1.title}
        </h2>
        <p data-testid="day1-introduction" style={{ fontSize: '13px', color: '#a1a1aa', margin: '0 0 12px 0', lineHeight: 1.45 }}>
          {day1Workout?.subtitle ?? day1.focus}
        </p>

        {/* Session-Wide Hand Gear Selector (Set BEFORE starting so entire Day 1 stays consistent) */}
        <div
          data-testid="session-gear-selector"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            backgroundColor: '#12121a',
            border: '1px solid #262636',
            borderRadius: '10px',
            padding: '8px 10px',
            marginBottom: '12px',
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '12px', fontWeight: 800, color: '#e4e4e7' }}>
              Drill Demo Style
            </div>
            <div style={{ fontSize: '10px', color: '#8e8e93' }}>
              Locked for entire session &bull; Bare hands default
            </div>
          </div>
          <div style={{ display: 'flex', gap: '5px', flexShrink: 0 }}>
            <button
              type="button"
              onClick={() => handleSelectGearMode('bare')}
              data-testid="gear-mode-bare"
              aria-pressed={activeGearMode === 'bare'}
              style={{
                minHeight: '34px',
                padding: '4px 10px',
                borderRadius: '8px',
                border: activeGearMode === 'bare' ? '1px solid #34c759' : '1px solid #2d2d3c',
                backgroundColor: activeGearMode === 'bare' ? '#102216' : '#181822',
                color: activeGearMode === 'bare' ? '#34c759' : '#a1a1aa',
                fontSize: '11px',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              Bare Hands
            </button>
            <button
              type="button"
              onClick={() => handleSelectGearMode('gloves')}
              data-testid="gear-mode-gloves"
              aria-pressed={activeGearMode === 'gloves'}
              style={{
                minHeight: '34px',
                padding: '4px 10px',
                borderRadius: '8px',
                border: activeGearMode === 'gloves' ? '1px solid #ff9500' : '1px solid #2d2d3c',
                backgroundColor: activeGearMode === 'gloves' ? '#241a0e' : '#181822',
                color: activeGearMode === 'gloves' ? '#ffb800' : '#a1a1aa',
                fontSize: '11px',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              Include Gloves
            </button>
          </div>
        </div>

        {/* Interactive 3-Stage Summary Strip (Tap any stage to open it directly!) */}
        {sections && (
          <div
            data-testid="day1-stage-strip"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: '8px',
              marginBottom: '10px',
            }}
          >
            <button
              type="button"
              onClick={() => handleStartGuidedDay(day1.dayNumber, warmupStartIdx)}
              data-testid="section-warmup"
              style={{
                backgroundColor: '#12121a',
                border: '1px solid #3d2c14',
                borderRadius: '10px',
                padding: '9px 8px',
                textAlign: 'center',
                cursor: 'pointer',
              }}
            >
              <div style={{ fontSize: '10px', fontWeight: 800, color: '#ff9500' }}>1. WARM-UP</div>
              <div style={{ fontSize: '13px', fontWeight: 800, color: '#fff', marginTop: '2px' }}>
                {formatRoundTimer(sections.warmupSec)}
              </div>
              <div style={{ fontSize: '10px', color: '#ffb800', marginTop: '2px', fontWeight: 700 }}>Tap to start</div>
            </button>

            <button
              type="button"
              onClick={() => handleStartGuidedDay(day1.dayNumber, roundsStartIdx)}
              data-testid="section-main-workout"
              style={{
                backgroundColor: '#12121a',
                border: '1px solid #4a1f21',
                borderRadius: '10px',
                padding: '9px 8px',
                textAlign: 'center',
                cursor: 'pointer',
              }}
            >
              <div style={{ fontSize: '10px', fontWeight: 800, color: '#ff3b30' }}>2. 3 ROUNDS</div>
              <div style={{ fontSize: '13px', fontWeight: 800, color: '#fff', marginTop: '2px' }}>
                {formatRoundTimer(sections.mainWorkoutSec)}
              </div>
              <div
                data-testid="main-workout-ai-badge"
                style={{ fontSize: '10px', color: features.aiCameraEnabled ? '#34c759' : '#ffb340', marginTop: '2px', fontWeight: 700 }}
              >
                {features.aiCameraEnabled ? 'Demo + AI Cam' : 'Demo only'}
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleStartGuidedDay(day1.dayNumber, cooldownStartIdx)}
              data-testid="section-cooldown"
              style={{
                backgroundColor: '#12121a',
                border: '1px solid #1f3452',
                borderRadius: '10px',
                padding: '9px 8px',
                textAlign: 'center',
                cursor: 'pointer',
              }}
            >
              <div style={{ fontSize: '10px', fontWeight: 800, color: '#5e9eff' }}>3. COOL-DOWN</div>
              <div style={{ fontSize: '13px', fontWeight: 800, color: '#fff', marginTop: '2px' }}>
                {formatRoundTimer(sections.cooldownSec)}
              </div>
              <div style={{ fontSize: '10px', color: '#5e9eff', marginTop: '2px', fontWeight: 700 }}>Tap to start</div>
            </button>
          </div>
        )}

        {/* Quick-Jump Segment Chips: Click Warm-up, Round 1, Round 2, Round 3, or Cool-down directly */}
        {quickSegments.length > 0 && (
          <div
            data-testid="day1-segment-picker"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '6px',
              marginBottom: '12px',
            }}
          >
            {quickSegments.map(({ seg, index }) => {
              const done = day1Progress.completedSegments.includes(seg.id);
              const shortLabel =
                seg.id === 'warmup'
                  ? 'Warm-up'
                  : seg.id === 'round-1'
                    ? 'Round 1: Jab'
                    : seg.id === 'round-2'
                      ? 'Round 2: Cross'
                      : seg.id === 'round-3'
                        ? 'Round 3: Combo'
                        : 'Cool-down';
              return (
                <button
                  key={seg.id}
                  type="button"
                  onClick={() => handleStartGuidedDay(day1.dayNumber, index)}
                  data-testid={`jump-segment-${seg.id}`}
                  style={{
                    minHeight: '30px',
                    padding: '4px 9px',
                    borderRadius: '999px',
                    border: `1px solid ${done ? '#1e4a2b' : '#2e2e3e'}`,
                    backgroundColor: done ? '#0d2416' : '#14141e',
                    color: done ? '#34c759' : '#d1d1d6',
                    fontSize: '11px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {done ? '✓ ' : ''}
                  {shortLabel}
                </button>
              );
            })}
          </div>
        )}

        {/* Day 1 Progress Bar + Explicit Reset Button (1/7 = 14% at Step 1: Warm-up) */}
        <div
          data-testid="day1-progress-tracker"
          style={{ marginBottom: '14px' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '5px' }}>
            <span style={{ fontSize: '11px', fontWeight: 700, color: '#a1a1aa' }}>Day 1 Progress</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span
                data-testid="day1-progress-count"
                style={{ fontSize: '11px', fontWeight: 800, color: day1Progress.isCompleted ? '#34c759' : '#ff9500' }}
              >
                {currentStepNumber}/{day1Progress.totalCount} segments ({displayProgressPercent}%)
              </span>
              <button
                type="button"
                onClick={handleResetDay1Progress}
                data-testid="day1-reset-progress-btn"
                title="Reset Day 1 progress back to 1/7 (14% · Warm-up)"
                style={{
                  minHeight: '26px',
                  padding: '2px 8px',
                  borderRadius: '6px',
                  border: '1px solid #323244',
                  backgroundColor: '#1a1a24',
                  color: '#d1d1d6',
                  fontSize: '10px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                }}
              >
                <RotateCcw size={10} />
                Reset
              </button>
            </div>
          </div>
          <div style={{ height: '6px', backgroundColor: '#232330', borderRadius: '3px', overflow: 'hidden' }}>
            <div
              data-testid="day1-progress-bar-fill"
              style={{
                height: '100%',
                width: `${displayProgressPercent}%`,
                backgroundColor: day1Progress.isCompleted ? '#34c759' : '#ff3b30',
                transition: 'width 250ms ease',
              }}
            />
          </div>
        </div>

        {/* Health Check requirement prompt before starting any workout */}
        {!isHealthAccepted && (
          <div
            data-testid="health-required-notice"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '7px',
              backgroundColor: healthRequiredWarning ? '#2b1414' : '#1f1910',
              border: `1px solid ${healthRequiredWarning ? '#ff453a' : '#5a4318'}`,
              borderRadius: '10px',
              padding: '8px 10px',
              marginBottom: '10px',
              fontSize: '11px',
              fontWeight: 800,
              color: healthRequiredWarning ? '#ffb3b0' : '#ffd166',
            }}
          >
            <Lock size={13} style={{ flexShrink: 0 }} />
            <span>Confirm the Pre-Session Health Check above before starting Day 1.</span>
          </div>
        )}

        {/* Primary CTA: Always synchronized with Step count & percentage */}
        <button
          type="button"
          onClick={() => handleStartGuidedDay(day1.dayNumber, day1Progress.resumeSegmentIndex)}
          aria-disabled={!isHealthAccepted}
          className="touch-target"
          data-testid="home-start-day1-cta"
          style={{
            width: '100%',
            minHeight: '54px',
            backgroundColor: isHealthAccepted ? '#ff3b30' : '#522220',
            color: isHealthAccepted ? '#fff' : '#d4b2b0',
            border: isHealthAccepted ? 'none' : '1px solid #78302c',
            borderRadius: '12px',
            fontSize: '17px',
            fontWeight: 900,
            cursor: isHealthAccepted ? 'pointer' : 'not-allowed',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '10px',
            boxShadow: isHealthAccepted ? '0 4px 20px rgba(255, 59, 48, 0.35)' : 'none',
          }}
        >
          {isHealthAccepted ? <Play size={20} fill="#fff" /> : <Lock size={18} />}
          {day1Progress.isCompleted
            ? 'Repeat Day 1 (Step 1/7 · Warm-up)'
            : day1Progress.isInProgress
              ? `Continue Day 1 (Step ${currentStepNumber}/${day1Progress.totalCount})`
              : `Start Day 1 (Step ${currentStepNumber}/${day1Progress.totalCount} · Warm-up)`}
        </button>
      </section>

      {/* Compact Upcoming Day 2 Card + Expandable 14-Day Schedule */}
      {day2 && (
        <section
          data-testid="program-day-2-card"
          aria-disabled="true"
          style={{
            backgroundColor: '#131317',
            border: '1px solid #252532',
            borderRadius: '14px',
            padding: '14px',
            marginBottom: '14px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
            <span style={{ fontSize: '11px', fontWeight: 800, color: '#8e8e93', letterSpacing: '0.04em' }}>
              UPCOMING &bull; DAY 2 OF {PROGRAM_TOTAL_DAYS}
            </span>
            <span
              data-testid="day2-status-badge"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '11px',
                fontWeight: 800,
                color: '#ffb800',
                backgroundColor: '#221b10',
                border: '1px solid #4a3418',
                borderRadius: '999px',
                padding: '2px 8px',
              }}
            >
              <Lock size={11} />
              {day2.availabilityLabel}
            </span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '15px', fontWeight: 800, color: '#e4e4e7' }}>{day2.title}</div>
              <div style={{ fontSize: '12px', color: '#71717a', marginTop: '2px' }}>
                Not completed yet &bull; Est. {day2.estimatedMinutes} min
              </div>
            </div>
            <button
              type="button"
              disabled
              data-testid="day2-locked-btn"
              style={{
                minHeight: '34px',
                padding: '4px 10px',
                borderRadius: '8px',
                border: '1px solid #2b2b3a',
                backgroundColor: '#191922',
                color: '#71717a',
                fontSize: '11px',
                fontWeight: 800,
                cursor: 'not-allowed',
                flexShrink: 0,
              }}
            >
              Locked
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowFullRoadmap((v) => !v)}
            data-testid="program-roadmap-toggle"
            style={{
              width: '100%',
              marginTop: '10px',
              paddingTop: '10px',
              borderTop: '1px solid #22222e',
              background: 'none',
              borderLeft: 'none',
              borderRight: 'none',
              borderBottom: 'none',
              color: '#a1a1aa',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <span>View 14-Day Program (Days 1–{PROGRAM_TOTAL_DAYS})</span>
            {showFullRoadmap ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </button>

          {showFullRoadmap && (
            <div
              data-testid="program-roadmap-list"
              style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '8px' }}
            >
              {TRAINING_PROGRAM_14_DAYS.map((day) => {
                const available = canStartProgramDay(day);
                const done = programProgress.completedDays.includes(day.dayNumber);
                return (
                  <div
                    key={day.id}
                    data-testid={`roadmap-day-${day.dayNumber}`}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '10px',
                      padding: '7px 10px',
                      borderRadius: '8px',
                      backgroundColor: available ? '#171722' : '#0f0f15',
                      border: `1px solid ${done ? '#1e4a2b' : available ? '#353548' : '#20202b'}`,
                      opacity: available ? 1 : 0.72,
                    }}
                  >
                    <div style={{ fontSize: '12px', fontWeight: 700, color: '#fff' }}>
                      Day {day.dayNumber}: {day.shortTitle}
                    </div>
                    <span
                      style={{
                        fontSize: '10px',
                        fontWeight: 800,
                        padding: '2px 7px',
                        borderRadius: '999px',
                        whiteSpace: 'nowrap',
                        backgroundColor: done ? '#0d2818' : available ? '#2b1414' : '#1b1b24',
                        color: done ? '#34c759' : available ? '#ff6b63' : '#8e8e93',
                      }}
                    >
                      {done ? 'Completed' : available ? 'Available' : 'Coming Soon'}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Voice Coach Setting */}
      <VoiceCoachSetting
        voiceCoach={activeVoiceCoach}
        language={language}
        onChangeVoiceCoach={handleVoiceCoachChange}
      />

      {/* Training Activity Summary Card */}
      <div
        data-testid="activity-card"
        style={{
          backgroundColor: '#131317',
          border: '1px solid #23232c',
          borderRadius: '14px',
          padding: '14px',
          marginBottom: '14px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Activity size={16} color="#ff3b30" />
            <span style={{ fontSize: '12px', fontWeight: 800, color: '#e4e4e7', letterSpacing: '0.03em' }}>
              TRAINING ACTIVITY
            </span>
          </div>
          <div
            data-testid="activity-streak-pill"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              backgroundColor: '#1f1915',
              border: '1px solid #422915',
              borderRadius: '999px',
              padding: '3px 9px',
              fontSize: '11px',
              fontWeight: 800,
              color: '#ff9500',
            }}
          >
            <Flame size={12} color="#ff9500" />
            {activity.currentStreak}-day streak
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
          <div style={{ backgroundColor: '#181820', border: '1px solid #262634', borderRadius: '10px', padding: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '11px', color: '#8e8e93', fontWeight: 700 }}>
              <CalendarDays size={13} color="#ff9500" /> Days Trained
            </div>
            <div data-testid="stat-days-trained" style={{ fontSize: '22px', fontWeight: 900, color: '#fff', marginTop: '2px' }}>
              {activity.daysTrained}
            </div>
          </div>

          <div style={{ backgroundColor: '#181820', border: '1px solid #262634', borderRadius: '10px', padding: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '11px', color: '#8e8e93', fontWeight: 700 }}>
              <Award size={13} color="#ff3b30" /> Total Workouts
            </div>
            <div data-testid="stat-total-workouts" style={{ fontSize: '22px', fontWeight: 900, color: '#fff', marginTop: '2px' }}>
              {activity.totalWorkouts}
            </div>
          </div>

          <div style={{ backgroundColor: '#181820', border: '1px solid #262634', borderRadius: '10px', padding: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '11px', color: '#8e8e93', fontWeight: 700 }}>
              <Clock size={13} color="#34c759" /> Total Minutes
            </div>
            <div data-testid="stat-total-minutes" style={{ fontSize: '22px', fontWeight: 900, color: '#fff', marginTop: '2px' }}>
              {activity.totalMinutes}
            </div>
          </div>

          <div style={{ backgroundColor: '#181820', border: '1px solid #262634', borderRadius: '10px', padding: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '11px', color: '#8e8e93', fontWeight: 700 }}>
              <Clock size={13} color="#38bdf8" /> This Week
            </div>
            <div data-testid="stat-week-minutes" style={{ fontSize: '22px', fontWeight: 900, color: '#38bdf8', marginTop: '2px' }}>
              {activity.thisWeekMinutes} <span style={{ fontSize: '12px', fontWeight: 700, color: '#8e8e93' }}>min</span>
            </div>
          </div>
        </div>
      </div>

      {/* Personalized Last Round Score & Analysis Teaser */}
      <div
        onClick={onViewSummary}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') onViewSummary();
        }}
        data-testid="home-last-round-card"
        style={{
          backgroundColor: '#131317',
          border: '1px solid #23232a',
          borderRadius: '14px',
          padding: '14px',
          cursor: 'pointer',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Award size={17} color="#ff3b30" />
            <span style={{ fontSize: '12px', fontWeight: 800, color: '#e4e4e7' }}>
              {activeUserName.toUpperCase()}&apos;S LAST ROUND SCORE
            </span>
          </div>
          <span style={{ fontSize: '12px', color: '#a1a1aa' }}>Tap for summary &rarr;</span>
        </div>

        <div
          data-testid="home-personal-analysis-line"
          style={{
            fontSize: '13px',
            fontWeight: 700,
            color: '#a7f3d0',
            backgroundColor: '#101a14',
            border: '1px solid #1e3d29',
            borderRadius: '8px',
            padding: '6px 10px',
            marginBottom: '10px',
          }}
        >
          {formatPersonalScoreLine(activeUserName, displayScore)} ({lastRound.level})
        </div>

        <div style={{ display: 'flex', alignItems: 'baseline', gap: '10px' }}>
          <span style={{ fontSize: '42px', fontWeight: 900, color: '#fff', lineHeight: 1 }}>
            {displayScore}
          </span>
          <span style={{ fontSize: '16px', color: '#71717a', fontWeight: 600 }}>/ 100</span>
          <span
            style={{
              marginLeft: 'auto',
              backgroundColor: '#1c1c24',
              border: '1px solid #323242',
              color: '#ffb800',
              padding: '4px 10px',
              borderRadius: '8px',
              fontSize: '12px',
              fontWeight: 700,
            }}
          >
            {lastRound.level}
          </span>
        </div>

        {lastRound.top_fixes[0] && (
          <div
            style={{
              marginTop: '10px',
              padding: '8px 10px',
              backgroundColor: '#1f1516',
              border: '1px solid #3d1b1c',
              borderRadius: '8px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <ShieldAlert size={15} color="#ff453a" style={{ flexShrink: 0 }} />
            <span style={{ fontSize: '12px', color: '#ff9995', fontWeight: 500 }}>
              Top Fix: <strong>{lastRound.top_fixes[0].title}</strong>
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
