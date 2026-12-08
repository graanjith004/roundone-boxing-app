import React, { useEffect, useState } from 'react';
import {
  Play,
  Lock,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Camera,
  Dumbbell,
} from 'lucide-react';
import { RoundReview } from '../types';
import { Language } from '../lib/i18n';
import { saveWorkout } from '../lib/activity';
import { VoiceCoachSetting } from '../components/VoiceCoachSetting';
import { HealthDisclaimer } from '../components/HealthDisclaimer';
import { VoiceCoach, audioQueue, loadVoiceCoach, saveVoiceCoach } from '../lib/audioQueue';
import { PlanStatus, loadOrInitPlan } from '../lib/plan';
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
import { LiveCoachScreen } from './LiveCoachScreen';
import {
  DEFAULT_GEAR_MODE,
  DEFAULT_USER_NAME,
  GearMode,
  sanitizeUserName,
} from '../lib/userProfile';

export type TrainMode = 'guided' | 'live';

interface TrainScreenProps {
  initialMode?: TrainMode;
  language?: Language;
  voiceCoach?: VoiceCoach;
  onChangeVoiceCoach?: (voice: VoiceCoach) => void;
  planStatus?: PlanStatus;
  userName?: string;
  gearMode?: GearMode;
  onChangeGearMode?: (mode: GearMode) => void;
  healthAccepted?: boolean;
  onAcceptHealth?: () => void;
  onRoundScored?: (review: RoundReview) => void;
  onFinishLiveRound: (review: RoundReview) => void;
  onOpenPlans?: () => void;
  onBackHome?: () => void;
}

export const TrainScreen: React.FC<TrainScreenProps> = ({
  initialMode = 'guided',
  language = 'en',
  voiceCoach,
  onChangeVoiceCoach,
  planStatus,
  userName = DEFAULT_USER_NAME,
  gearMode = DEFAULT_GEAR_MODE,
  onChangeGearMode,
  healthAccepted,
  onAcceptHealth,
  onRoundScored,
  onFinishLiveRound,
  onOpenPlans,
  onBackHome,
}) => {
  const [mode, setMode] = useState<TrainMode>(initialMode);
  const [localVoiceCoach, setLocalVoiceCoach] = useState<VoiceCoach>(() => voiceCoach ?? loadVoiceCoach());
  const activeVoiceCoach: VoiceCoach = voiceCoach ?? localVoiceCoach;

  const [localGearMode, setLocalGearMode] = useState<GearMode>(gearMode);
  const activeGearMode: GearMode = onChangeGearMode ? gearMode : localGearMode;

  const [localHealthAccepted, setLocalHealthAccepted] = useState<boolean>(false);
  const isHealthAccepted = healthAccepted !== undefined ? healthAccepted : localHealthAccepted;
  const [healthRequiredWarning, setHealthRequiredWarning] = useState<boolean>(false);

  const [programProgress, setProgramProgress] = useState<ProgramProgressState>(() => loadProgramProgress());
  const [activeGuidedSession, setActiveGuidedSession] = useState<{
    dayNumber: number;
    startSegmentIndex: number;
    gearMode: GearMode;
  } | null>(null);
  const [showFullRoadmap, setShowFullRoadmap] = useState(false);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    const refresh = () => setProgramProgress(loadProgramProgress());
    refresh();
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, []);

  const activeUserName = sanitizeUserName(userName);
  const resolvedPlanStatus = planStatus ?? loadOrInitPlan();
  const features = getFeatureFlags(resolvedPlanStatus);

  const handleVoiceCoachChange = (next: VoiceCoach) => {
    setLocalVoiceCoach(next);
    saveVoiceCoach(next);
    audioQueue.setVoice(next);
    onChangeVoiceCoach?.(next);
  };

  const handleSelectGearMode = (next: GearMode) => {
    setLocalGearMode(next);
    onChangeGearMode?.(next);
  };

  const handleAcceptHealth = () => {
    setHealthRequiredWarning(false);
    if (onAcceptHealth) {
      onAcceptHealth();
    } else {
      setLocalHealthAccepted(true);
    }
  };

  const overview = getProgramOverviewStats(programProgress);
  const day1 = overview.currentDay;
  const day2 = overview.nextDay ?? getProgramDay(2) ?? null;
  const day1Workout = day1.workout;
  const day1Progress = getDayProgress(programProgress, day1);
  const sections = day1Workout ? groupWorkoutSections(day1Workout) : null;
  const day1SegmentIds = day1Workout ? day1Workout.segments.map((s) => s.id) : [];

  const warmupStartIdx = 0;
  const roundsStartIdx = Math.max(
    0,
    day1Workout?.segments.findIndex((s) => s.kind === 'round') ?? 1,
  );
  const cooldownStartIdx = Math.max(
    0,
    day1Workout?.segments.findIndex((s) => s.kind === 'cooldown') ?? 6,
  );

  const quickSegments = (day1Workout?.segments ?? [])
    .map((seg, index) => ({ seg, index }))
    .filter(({ seg }) => seg.kind !== 'rest');

  const handleStartGuidedDay = (dayNumber: number, startSegmentIndex = 0) => {
    const targetDay = getProgramDay(dayNumber);
    if (!canStartProgramDay(targetDay)) return;

    if (!isHealthAccepted) {
      setHealthRequiredWarning(true);
      if (typeof document !== 'undefined') {
        document.getElementById('pre-session-health-check')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      return;
    }

    setHealthRequiredWarning(false);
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
      title: day1.title,
      category: 'guided',
    });
  };

  const handleRestartDay1 = () => {
    setProgramProgress(resetDaySegmentProgress(day1.id));
  };

  const handleResetDay1Progress = () => {
    setProgramProgress(resetDayFullProgress(day1.dayNumber, day1.id));
  };

  const handleResetSingleSegment = (segmentId: string) => {
    setProgramProgress(unmarkSegmentCompleted(day1.dayNumber, day1.id, segmentId));
  };

  const currentStepNumber = day1Progress.isCompleted
    ? day1Progress.totalCount
    : Math.min(day1Progress.totalCount, day1Progress.completedCount + 1);
  const displayProgressPercent =
    day1Progress.totalCount > 0
      ? Math.min(100, Math.round((currentStepNumber / day1Progress.totalCount) * 100))
      : 0;

  if (activeGuidedSession && day1Workout) {
    return (
      <div style={{ backgroundColor: '#0a0a0c', color: '#ffffff', minHeight: 'calc(100vh - 56px)' }}>
        <WorkoutScreen
          language={language}
          planStatus={resolvedPlanStatus}
          userName={activeUserName}
          gearMode={activeGuidedSession.gearMode}
          onChangeGearMode={(next) => {
            handleSelectGearMode(next);
            setActiveGuidedSession((prev) => (prev ? { ...prev, gearMode: next } : prev));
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
          }}
          onOpenPlans={onOpenPlans}
        />
      </div>
    );
  }

  return (
    <div data-testid="train-hub-screen" style={{ padding: '12px 18px 104px 18px', maxWidth: '480px', margin: '0 auto' }}>
      {/* Header + Clean Light Mode Switcher */}
      <div style={{ marginBottom: '14px' }}>
        <span style={{ fontSize: '12px', fontWeight: 700, color: '#64748b' }}>Workouts &amp; AI Camera</span>
        <h1 style={{ margin: '2px 0 12px 0', fontSize: '23px', fontWeight: 900, color: '#111318', letterSpacing: '-0.02em' }}>
          TRAIN
        </h1>

        <div
          role="tablist"
          aria-label="Training Mode"
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '6px',
            backgroundColor: '#ffffff',
            border: '1px solid #eceff5',
            borderRadius: '14px',
            padding: '4px',
            boxShadow: '0 4px 14px rgba(15, 23, 42, 0.04)',
          }}
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'guided'}
            data-testid="train-mode-guided"
            onClick={() => setMode('guided')}
            style={{
              minHeight: '40px',
              borderRadius: '10px',
              border: 'none',
              backgroundColor: mode === 'guided' ? '#2557ff' : 'transparent',
              color: mode === 'guided' ? '#ffffff' : '#64748b',
              fontSize: '13px',
              fontWeight: 800,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
            }}
          >
            <Dumbbell size={15} />
            Guided Plan
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={mode === 'live'}
            data-testid="train-mode-live"
            onClick={() => setMode('live')}
            style={{
              minHeight: '40px',
              borderRadius: '10px',
              border: 'none',
              backgroundColor: mode === 'live' ? '#2557ff' : 'transparent',
              color: mode === 'live' ? '#ffffff' : '#64748b',
              fontSize: '13px',
              fontWeight: 800,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
            }}
          >
            {features.boxDirectTrainingEnabled ? <Camera size={15} /> : <Lock size={14} />}
            Live AI Box
          </button>
        </div>
      </div>

      {mode === 'live' ? (
        <div style={{ margin: '0 -18px' }}>
          <LiveCoachScreen
            language={language}
            voiceCoach={activeVoiceCoach}
            onChangeVoiceCoach={handleVoiceCoachChange}
            planStatus={resolvedPlanStatus}
            userName={activeUserName}
            healthAccepted={isHealthAccepted}
            onAcceptHealth={handleAcceptHealth}
            onFinishRound={onFinishLiveRound}
            onOpenPlans={onOpenPlans}
            onBackHome={onBackHome}
          />
        </div>
      ) : (
        <div>
          {/* Pre-Session Health & Safety Disclaimer */}
          <HealthDisclaimer
            userName={activeUserName}
            accepted={isHealthAccepted}
            highlightWarning={healthRequiredWarning}
            onAccept={handleAcceptHealth}
          />

          {/* Day 1 Guided Program Card (Clean Light Athletic Style) */}
          <section
            data-testid="program-progress-card"
            style={{
              backgroundColor: '#ffffff',
              border: '1px solid #eceff5',
              borderRadius: '22px',
              padding: '18px 16px',
              marginBottom: '14px',
              boxShadow: '0 10px 26px rgba(15, 23, 42, 0.05)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
              <span
                data-testid="current-training-day-label"
                style={{
                  fontSize: '10px',
                  fontWeight: 900,
                  color: day1Progress.isCompleted ? '#15803d' : '#2557ff',
                  backgroundColor: day1Progress.isCompleted ? '#dcfce7' : '#eef2ff',
                  padding: '4px 10px',
                  borderRadius: '999px',
                  letterSpacing: '0.04em',
                }}
              >
                {day1Progress.isCompleted ? 'DAY 1 COMPLETED' : `DAY 1 OF ${PROGRAM_TOTAL_DAYS}`}
              </span>
              <span data-testid="program-days-completed" style={{ fontSize: '12px', fontWeight: 700, color: '#64748b' }}>
                {overview.completedDaysCount}/{PROGRAM_TOTAL_DAYS} days &bull; {sections ? formatRoundTimer(sections.totalSec) : '13:00'}
              </span>
            </div>

            <h2 style={{ fontSize: '21px', fontWeight: 900, margin: '8px 0 4px 0', color: '#111318', letterSpacing: '-0.02em' }}>
              {day1.title}
            </h2>
            <p data-testid="day1-introduction" style={{ fontSize: '13px', color: '#64748b', margin: '0 0 14px 0', lineHeight: 1.45 }}>
              {day1Workout?.subtitle ?? day1.focus}
            </p>

            {/* Gear Selector */}
            <div
              data-testid="session-gear-selector"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '8px',
                backgroundColor: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '14px',
                padding: '10px 12px',
                marginBottom: '12px',
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '12px', fontWeight: 800, color: '#111318' }}>Drill Demo Style</div>
                <div style={{ fontSize: '10px', color: '#64748b' }}>Bare hands default</div>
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
                    borderRadius: '10px',
                    border: activeGearMode === 'bare' ? '1.5px solid #2557ff' : '1px solid #e2e8f0',
                    backgroundColor: activeGearMode === 'bare' ? '#eef2ff' : '#ffffff',
                    color: activeGearMode === 'bare' ? '#2557ff' : '#64748b',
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
                    borderRadius: '10px',
                    border: activeGearMode === 'gloves' ? '1.5px solid #2557ff' : '1px solid #e2e8f0',
                    backgroundColor: activeGearMode === 'gloves' ? '#eef2ff' : '#ffffff',
                    color: activeGearMode === 'gloves' ? '#2557ff' : '#64748b',
                    fontSize: '11px',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  Include Gloves
                </button>
              </div>
            </div>

            {/* 3-Stage Strip */}
            {sections && (
              <div
                data-testid="day1-stage-strip"
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(3, 1fr)',
                  gap: '8px',
                  marginBottom: '12px',
                }}
              >
                <button
                  type="button"
                  onClick={() => handleStartGuidedDay(day1.dayNumber, warmupStartIdx)}
                  data-testid="section-warmup"
                  style={{
                    backgroundColor: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    borderRadius: '14px',
                    padding: '10px 8px',
                    textAlign: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ fontSize: '10px', fontWeight: 800, color: '#64748b' }}>1. WARM-UP</div>
                  <div style={{ fontSize: '15px', fontWeight: 900, color: '#111318', marginTop: '2px' }}>
                    {formatRoundTimer(sections.warmupSec)}
                  </div>
                  <div style={{ fontSize: '10px', color: '#2557ff', marginTop: '2px', fontWeight: 800 }}>Tap to start</div>
                </button>

                <button
                  type="button"
                  onClick={() => handleStartGuidedDay(day1.dayNumber, roundsStartIdx)}
                  data-testid="section-main-workout"
                  style={{
                    backgroundColor: '#eef2ff',
                    border: '1px solid #c7d2fe',
                    borderRadius: '14px',
                    padding: '10px 8px',
                    textAlign: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ fontSize: '10px', fontWeight: 800, color: '#2557ff' }}>2. 3 ROUNDS</div>
                  <div style={{ fontSize: '15px', fontWeight: 900, color: '#111318', marginTop: '2px' }}>
                    {formatRoundTimer(sections.mainWorkoutSec)}
                  </div>
                  <div
                    data-testid="main-workout-ai-badge"
                    style={{
                      fontSize: '10px',
                      color: features.aiCameraEnabled ? '#15803d' : '#b45309',
                      marginTop: '2px',
                      fontWeight: 800,
                    }}
                  >
                    {features.aiCameraEnabled ? 'Demo + AI Cam' : 'Demo only'}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleStartGuidedDay(day1.dayNumber, cooldownStartIdx)}
                  data-testid="section-cooldown"
                  style={{
                    backgroundColor: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    borderRadius: '14px',
                    padding: '10px 8px',
                    textAlign: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ fontSize: '10px', fontWeight: 800, color: '#64748b' }}>3. COOL-DOWN</div>
                  <div style={{ fontSize: '15px', fontWeight: 900, color: '#111318', marginTop: '2px' }}>
                    {formatRoundTimer(sections.cooldownSec)}
                  </div>
                  <div style={{ fontSize: '10px', color: '#2557ff', marginTop: '2px', fontWeight: 800 }}>Tap to start</div>
                </button>
              </div>
            )}

            {/* Quick-Jump Segment Chips */}
            {quickSegments.length > 0 && (
              <div
                data-testid="day1-segment-picker"
                style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '14px' }}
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
                        padding: '4px 11px',
                        borderRadius: '999px',
                        border: `1px solid ${done ? '#86efac' : '#e2e8f0'}`,
                        backgroundColor: done ? '#dcfce7' : '#f8fafc',
                        color: done ? '#15803d' : '#475569',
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

            {/* Progress bar + Reset */}
            <div data-testid="day1-progress-tracker" style={{ marginBottom: '14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                <span style={{ fontSize: '11px', fontWeight: 700, color: '#64748b' }}>Day 1 Progress</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span
                    data-testid="day1-progress-count"
                    style={{ fontSize: '11px', fontWeight: 800, color: day1Progress.isCompleted ? '#15803d' : '#2557ff' }}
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
                      padding: '2px 9px',
                      borderRadius: '999px',
                      border: '1px solid #e2e8f0',
                      backgroundColor: '#f8fafc',
                      color: '#475569',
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
              <div style={{ height: '7px', backgroundColor: '#e2e8f0', borderRadius: '999px', overflow: 'hidden' }}>
                <div
                  data-testid="day1-progress-bar-fill"
                  style={{
                    height: '100%',
                    width: `${displayProgressPercent}%`,
                    backgroundColor: day1Progress.isCompleted ? '#16a34a' : '#2557ff',
                    borderRadius: '999px',
                    transition: 'width 250ms ease',
                  }}
                />
              </div>
            </div>

            {!isHealthAccepted && (
              <div
                data-testid="health-required-notice"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '7px',
                  backgroundColor: healthRequiredWarning ? '#fee2e2' : '#fef3c7',
                  border: `1px solid ${healthRequiredWarning ? '#fca5a5' : '#fde68a'}`,
                  borderRadius: '12px',
                  padding: '8px 12px',
                  marginBottom: '12px',
                  fontSize: '11px',
                  fontWeight: 800,
                  color: healthRequiredWarning ? '#b91c1c' : '#92400e',
                }}
              >
                <Lock size={13} style={{ flexShrink: 0 }} />
                <span>Confirm the Pre-Session Health Check above before starting Day 1.</span>
              </div>
            )}

            <button
              type="button"
              onClick={() => handleStartGuidedDay(day1.dayNumber, day1Progress.resumeSegmentIndex)}
              aria-disabled={!isHealthAccepted}
              className="touch-target"
              data-testid="train-start-day1-cta"
              style={{
                width: '100%',
                minHeight: '52px',
                backgroundColor: isHealthAccepted ? '#2557ff' : '#cbd5e1',
                color: isHealthAccepted ? '#ffffff' : '#64748b',
                border: 'none',
                borderRadius: '16px',
                fontSize: '15px',
                fontWeight: 800,
                cursor: isHealthAccepted ? 'pointer' : 'not-allowed',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                boxShadow: isHealthAccepted ? '0 10px 24px rgba(37, 87, 255, 0.28)' : 'none',
              }}
            >
              {isHealthAccepted ? <Play size={18} fill="#ffffff" /> : <Lock size={16} />}
              {day1Progress.isCompleted
                ? 'Repeat Day 1 (Step 1/7 · Warm-up)'
                : day1Progress.isInProgress
                  ? `Continue Day 1 (Step ${currentStepNumber}/${day1Progress.totalCount})`
                  : `Start Day 1 (Step ${currentStepNumber}/${day1Progress.totalCount} · Warm-up)`}
            </button>
          </section>

          {/* Upcoming Day 2 + Expandable 14-Day Roadmap */}
          {day2 && (
            <section
              data-testid="program-day-2-card"
              aria-disabled="true"
              style={{
                backgroundColor: '#ffffff',
                border: '1px solid #eceff5',
                borderRadius: '20px',
                padding: '16px',
                marginBottom: '14px',
                boxShadow: '0 6px 18px rgba(15, 23, 42, 0.04)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                <span style={{ fontSize: '10px', fontWeight: 800, color: '#8a94a6', letterSpacing: '0.04em' }}>
                  UPCOMING &bull; DAY 2 OF {PROGRAM_TOTAL_DAYS}
                </span>
                <span
                  data-testid="day2-status-badge"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    fontSize: '10px',
                    fontWeight: 800,
                    color: '#b45309',
                    backgroundColor: '#fef3c7',
                    borderRadius: '999px',
                    padding: '2px 8px',
                  }}
                >
                  <Lock size={10} />
                  {day2.availabilityLabel}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '15px', fontWeight: 800, color: '#111318' }}>{day2.title}</div>
                  <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
                    Not completed yet &bull; Est. {day2.estimatedMinutes} min
                  </div>
                </div>
                <button
                  type="button"
                  disabled
                  data-testid="day2-locked-btn"
                  style={{
                    minHeight: '34px',
                    padding: '4px 12px',
                    borderRadius: '10px',
                    border: '1px solid #e2e8f0',
                    backgroundColor: '#f1f5f9',
                    color: '#94a3b8',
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
                  marginTop: '12px',
                  paddingTop: '10px',
                  borderTop: '1px solid #f1f5f9',
                  background: 'none',
                  borderLeft: 'none',
                  borderRight: 'none',
                  borderBottom: 'none',
                  color: '#2557ff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  fontSize: '12px',
                  fontWeight: 800,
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
                          padding: '8px 10px',
                          borderRadius: '10px',
                          backgroundColor: available ? '#eef2ff' : '#f8fafc',
                          border: `1px solid ${done ? '#86efac' : available ? '#c7d2fe' : '#eef2f6'}`,
                          opacity: available ? 1 : 0.78,
                        }}
                      >
                        <div style={{ fontSize: '12px', fontWeight: 700, color: '#111318' }}>
                          Day {day.dayNumber}: {day.shortTitle}
                        </div>
                        <span
                          style={{
                            fontSize: '10px',
                            fontWeight: 800,
                            padding: '2px 8px',
                            borderRadius: '999px',
                            whiteSpace: 'nowrap',
                            backgroundColor: done ? '#dcfce7' : available ? '#2557ff' : '#e2e8f0',
                            color: done ? '#15803d' : available ? '#ffffff' : '#64748b',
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
        </div>
      )}
    </div>
  );
};
