import React, { useEffect, useState } from 'react';
import {
  Play,
  Lock,
  ArrowLeft,
  CheckCircle2,
  Camera,
  Dumbbell,
  ChevronRight,
  Timer,
} from 'lucide-react';
import { DrillsSection } from '../components/pilot/DrillsSection';
import { ThirtyDayPlan } from '../components/pilot/ThirtyDayPlan';
import { Stance, loadStance, saveStance } from '../live/reference';
import { RoundReview } from '../types';
import { AI_FEATURE_NAMES, Language, PROGRAMS_COPY } from '../lib/i18n';
import { WorkoutRecord, saveWorkout } from '../lib/activity';
import { VoiceCoachSetting } from '../components/VoiceCoachSetting';
import { HealthDisclaimer } from '../components/HealthDisclaimer';
import { VoiceCoach, audioQueue, loadVoiceCoach, saveVoiceCoach } from '../lib/audioQueue';
import { PlanStatus, loadOrInitPlan } from '../lib/plan';
import {
  SUBSCRIBE_TO_CONTINUE_MESSAGE,
  canUseLiveTrackingForSession,
  isProgramSessionUnlocked,
} from '../lib/featureAccess';
import { resolveClubFrameUrl } from '../data/clubs';
import {
  TRAINING_PROGRAMS,
  TrainingProgram,
  getCoachMoveClip,
  getProgramById,
} from '../data/programs';
import { WorkoutPlan, getWorkoutTotalSeconds } from '../data/workouts';
import {
  ProgramProgressState,
  getProgramProgressSummary,
  getSessionResumeSegmentIndex,
  loadProgramProgress,
  markProgramSessionCompleted,
  markProgramSessionSegmentCompleted,
  resetProgramSessionSegmentProgress,
  unmarkProgramSessionSegmentCompleted,
} from '../lib/programProgress';
import { formatRoundTimer } from '../live/audio';
import { WorkoutScreen } from './WorkoutScreen';
import { LiveCoachScreen } from './LiveCoachScreen';
import type { StudentAccessDecision } from '../lib/studentAccess';
import {
  ClubPlanMediaDoc,
  loadThirtyDayRealScores,
  saveThirtyDayRealScore,
} from '../lib/planMedia';
import { PILOT_MODE } from '../config/pilot';
import {
  DEFAULT_GEAR_MODE,
  DEFAULT_USER_NAME,
  GearMode,
  sanitizeUserName,
} from '../lib/userProfile';

export type TrainMode = 'guided' | 'live' | 'drills';

interface TrainScreenProps {
  initialMode?: TrainMode;
  initialProgramId?: string | null;
  language?: Language;
  voiceCoach?: VoiceCoach;
  onChangeVoiceCoach?: (voice: VoiceCoach) => void;
  planStatus?: PlanStatus;
  aiReviewsRemaining?: number;
  userName?: string;
  gearMode?: GearMode;
  onChangeGearMode?: (mode: GearMode) => void;
  healthAccepted?: boolean;
  onAcceptHealth?: () => void;
  onRoundScored?: (review: RoundReview) => void;
  onWorkoutSaved?: (workout: WorkoutRecord) => void;
  onWorkoutActiveChange?: (active: boolean) => void;
  onSessionLogged?: (info: {
    programId: string;
    programName: string;
    sessionNumber: number;
    minutes: number;
    avgFormScore?: number;
  }) => void;
  onFinishLiveRound: (review: RoundReview, startedAt?: string) => void;
  onOpenPlans?: () => void;
  onOpenClubs?: () => void;
  onBackHome?: () => void;
  /** Orthodox / Southpaw from Profile: flips the free drill animations and steps. */
  stance?: Stance;
  onChangeStance?: (stance: Stance) => void;
  /** Signed-in user id for isolating 30-day drill plan progress on device. */
  userId?: string | null;
  studentAccess?: StudentAccessDecision;
  /** Per-club coach video overrides for days 1..30 (Part 6). */
  clubPlanMedia?: Readonly<Record<number, ClubPlanMediaDoc | null | undefined>>;
}

const LEVEL_BADGE_STYLE: Record<
  TrainingProgram['level'],
  { bg: string; color: string }
> = {
  Beginner: { bg: '#ecfdf5', color: '#15803d' },
  'Beginner+': { bg: '#eef2ff', color: '#2557ff' },
  Intermediate: { bg: '#fff7ed', color: '#c2410c' },
};

export const TrainScreen: React.FC<TrainScreenProps> = ({
  initialMode = 'guided',
  initialProgramId = null,
  language = 'en',
  voiceCoach,
  onChangeVoiceCoach,
  planStatus,
  aiReviewsRemaining,
  userName = DEFAULT_USER_NAME,
  gearMode = DEFAULT_GEAR_MODE,
  onChangeGearMode,
  healthAccepted,
  onAcceptHealth,
  onRoundScored,
  onWorkoutSaved,
  onWorkoutActiveChange,
  onSessionLogged,
  onFinishLiveRound,
  onOpenPlans,
  onOpenClubs,
  onBackHome,
  stance,
  onChangeStance,
  userId = null,
  studentAccess,
  clubPlanMedia,
}) => {
  const [mode, setMode] = useState<TrainMode>(initialMode);
  const [activeAiDay, setActiveAiDay] = useState<number | null>(null);
  const [dayScores, setDayScores] = useState<Record<number, number>>(() =>
    loadThirtyDayRealScores(userId),
  );
  useEffect(() => {
    setDayScores(loadThirtyDayRealScores(userId));
  }, [userId]);

  const handleFinishLiveRoundInTrain = (review: RoundReview, startedAt?: string) => {
    if (activeAiDay !== null && review.camera && typeof review.total_score === 'number') {
      const updated = saveThirtyDayRealScore(activeAiDay, review.total_score, userId);
      setDayScores(updated);
      setActiveAiDay(null);
    }
    onFinishLiveRound(review, startedAt);
  };
  const [localStance, setLocalStance] = useState<Stance>(() => stance ?? loadStance());
  useEffect(() => {
    if (stance) setLocalStance(stance);
  }, [stance]);
  const activeStance: Stance = stance ?? localStance;
  const handleChangeStance = (next: Stance) => {
    saveStance(next);
    setLocalStance(next);
    onChangeStance?.(next);
  };
  const [localVoiceCoach, setLocalVoiceCoach] = useState<VoiceCoach>(() => voiceCoach ?? loadVoiceCoach());
  const activeVoiceCoach: VoiceCoach = voiceCoach ?? localVoiceCoach;

  const [localGearMode, setLocalGearMode] = useState<GearMode>(gearMode);
  const activeGearMode: GearMode = onChangeGearMode ? gearMode : localGearMode;

  const [localHealthAccepted, setLocalHealthAccepted] = useState<boolean>(false);
  const isHealthAccepted = healthAccepted !== undefined ? healthAccepted : localHealthAccepted;
  const [healthRequiredWarning, setHealthRequiredWarning] = useState<boolean>(false);

  const [programProgress, setProgramProgress] = useState<ProgramProgressState>(() => loadProgramProgress());
  const [selectedProgramId, setSelectedProgramId] = useState<string | null>(initialProgramId);
  const [activeSession, setActiveSession] = useState<{
    programId: string;
    sessionNumber: number;
    workout: WorkoutPlan;
    startSegmentIndex: number;
    gearMode: GearMode;
  } | null>(null);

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
  const copy = PROGRAMS_COPY[language] ?? PROGRAMS_COPY.en;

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

  const handleStartProgramSession = (
    program: TrainingProgram,
    sessionNumber: number,
  ) => {
    const session = program.sessions.find((s) => s.sessionNumber === sessionNumber);
    if (!session) return;

    if (!isProgramSessionUnlocked(resolvedPlanStatus, program.id, sessionNumber)) {
      onOpenPlans?.();
      return;
    }

    if (!isHealthAccepted) {
      setHealthRequiredWarning(true);
      if (typeof document !== 'undefined') {
        document
          .getElementById('pre-session-health-check')
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      return;
    }

    setHealthRequiredWarning(false);
    const resumeIdx = getSessionResumeSegmentIndex(
      programProgress,
      session.workout.id,
      session.workout.segments,
    );
    setActiveSession({
      programId: program.id,
      sessionNumber: session.sessionNumber,
      workout: session.workout,
      startSegmentIndex: resumeIdx,
      gearMode: activeGearMode,
    });
    onWorkoutActiveChange?.(true);
  };

  const handleSegmentComplete = (segmentId: string) => {
    if (!activeSession) return;
    const allSegIds = activeSession.workout.segments.map((s) => s.id);
    const updated = markProgramSessionSegmentCompleted(
      activeSession.programId,
      activeSession.sessionNumber,
      activeSession.workout.id,
      segmentId,
      allSegIds,
    );
    setProgramProgress(updated);
  };

  const handleWorkoutComplete = (summary: {
    segmentsDone: number;
    totalSec: number;
    avgFormScore?: number;
    startedAt: string;
    skippedSegments: Array<{ segmentId: string; reason: string; timestamp?: string }>;
  }) => {
    if (!activeSession) return;
    const allSegIds = activeSession.workout.segments.map((s) => s.id);
    const updated = markProgramSessionCompleted(
      activeSession.programId,
      activeSession.sessionNumber,
      activeSession.workout.id,
      allSegIds,
    );
    setProgramProgress(updated);
    const minutes = Math.max(1, Math.round(summary.totalSec / 60));
    const saved = saveWorkout({
      startedAt: summary.startedAt,
      segmentsDone: summary.segmentsDone,
      minutes,
      avgFormScore: summary.avgFormScore ?? null,
      title: activeSession.workout.title,
      category: 'guided',
      programId: activeSession.programId,
      sessionNumber: activeSession.sessionNumber,
      skippedSegments: summary.skippedSegments,
    });
    onWorkoutSaved?.(saved);
    const program = getProgramById(activeSession.programId);
    onSessionLogged?.({
      programId: activeSession.programId,
      programName: program?.name ?? activeSession.workout.title,
      sessionNumber: activeSession.sessionNumber,
      minutes,
      avgFormScore: summary.avgFormScore,
    });
  };

  const handleRestartSession = () => {
    if (!activeSession) return;
    setProgramProgress(resetProgramSessionSegmentProgress(activeSession.workout.id));
  };

  const handleResetSingleSegment = (segmentId: string) => {
    if (!activeSession) return;
    setProgramProgress(
      unmarkProgramSessionSegmentCompleted(
        activeSession.programId,
        activeSession.sessionNumber,
        activeSession.workout.id,
        segmentId,
      ),
    );
  };

  if (activeSession) {
    return (
      <div style={{ backgroundColor: '#0a0a0c', color: '#ffffff', minHeight: 'calc(100vh - 56px)' }}>
        <WorkoutScreen
          workout={activeSession.workout}
          language={language}
          planStatus={resolvedPlanStatus}
          allowFreeSessionLiveTracking={canUseLiveTrackingForSession(
            resolvedPlanStatus,
            activeSession.programId,
            activeSession.sessionNumber,
          )}
          userName={activeUserName}
          gearMode={activeSession.gearMode}
          onChangeGearMode={(next) => {
            handleSelectGearMode(next);
            setActiveSession((prev) => (prev ? { ...prev, gearMode: next } : prev));
          }}
          initialSegmentIndex={activeSession.startSegmentIndex}
          startImmediately
          onSegmentComplete={handleSegmentComplete}
          onResetSegment={handleResetSingleSegment}
          onRoundScored={onRoundScored}
          onWorkoutComplete={handleWorkoutComplete}
          onRestartDay={handleRestartSession}
          onBackHome={() => {
            setActiveSession(null);
            onWorkoutActiveChange?.(false);
            setProgramProgress(loadProgramProgress());
          }}
          onOpenPlans={onOpenPlans}
        />
      </div>
    );
  }

  const selectedProgram = getProgramById(selectedProgramId) ?? null;

  return (
    <div
      data-testid="train-hub-screen"
      style={{ padding: '12px 18px 144px 18px', maxWidth: '480px', margin: '0 auto' }}
    >
      {/* Header + Clean Light Mode Switcher */}
      <div style={{ marginBottom: '14px' }}>
        <span style={{ fontSize: '12px', fontWeight: 700, color: '#64748b' }}>
          Workouts &amp; AI Camera
        </span>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', margin: '2px 0 12px 0' }}>
          <h1
            style={{
              margin: 0,
              fontSize: '23px',
              fontWeight: 900,
              color: '#111318',
              letterSpacing: '-0.02em',
            }}
          >
            TRAIN
          </h1>
          {onOpenClubs && (
            <button
              type="button"
              data-testid="train-your-coach-btn"
              onClick={onOpenClubs}
              style={{
                minHeight: '44px',
                padding: '0 12px',
                borderRadius: '12px',
                border: '1px solid #cbd5e1',
                backgroundColor: '#ffffff',
                color: '#1e40af',
                fontSize: '12px',
                fontWeight: 800,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              Your coach
            </button>
          )}
        </div>

        {studentAccess?.limitlessAccessBanner && (
          <div
            data-testid="limitless-trial-banner"
            style={{
              marginBottom: '10px',
              backgroundColor: '#eef2ff',
              border: '1px solid #c7d2fe',
              color: '#1e40af',
              borderRadius: '12px',
              padding: '8px 12px',
              fontSize: '12px',
              fontWeight: 800,
            }}
          >
            {studentAccess.limitlessAccessBanner}
          </div>
        )}

        <div
          role="tablist"
          aria-label="Training Mode"
          style={{
            display: 'grid',
            gridTemplateColumns:
              studentAccess && !studentAccess.canUseTrainWithAi ? '1fr 1fr' : '1fr 1fr 1fr',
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

          {(!studentAccess || studentAccess.canUseTrainWithAi) && (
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
              <Camera size={15} />
              {AI_FEATURE_NAMES.en.featureName}
            </button>
          )}

          <button
            type="button"
            role="tab"
            aria-selected={mode === 'drills'}
            data-testid="train-mode-drills"
            onClick={() => setMode('drills')}
            style={{
              minHeight: '40px',
              borderRadius: '10px',
              border: 'none',
              backgroundColor: mode === 'drills' ? '#2557ff' : 'transparent',
              color: mode === 'drills' ? '#ffffff' : '#64748b',
              fontSize: '13px',
              fontWeight: 800,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
            }}
          >
            <Timer size={15} />
            Drills
          </button>
        </div>

        {studentAccess && !studentAccess.canUseTrainWithAi && studentAccess.hiddenAiRecoveryMessage && (
          <div
            data-testid="train-ai-hidden-card"
            style={{
              marginTop: '10px',
              backgroundColor: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '14px',
              padding: '10px 12px',
              fontSize: '12px',
              color: '#475569',
              lineHeight: 1.45,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px',
              flexWrap: 'wrap',
            }}
          >
            <span style={{ fontWeight: 700, color: '#111318', flex: '1 1 200px' }}>
              {studentAccess.hiddenAiRecoveryMessage}
            </span>
            {onOpenClubs && (
              <button
                type="button"
                onClick={onOpenClubs}
                data-testid="train-ai-hidden-clubs-btn"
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
            )}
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
        )}
      </div>

      {mode === 'drills' ? (
        <DrillsSection
          stance={activeStance}
          onChangeStance={handleChangeStance}
          language={language}
          userId={userId}
          studentAccess={studentAccess}
          clubPlanMedia={clubPlanMedia}
          dayScores={dayScores}
          onStartAiForDay={(day) => {
            setActiveAiDay(day.day);
            setMode('live');
          }}
          onOpenClubs={onOpenClubs}
        />
      ) : mode === 'live' && (!studentAccess || studentAccess.canUseTrainWithAi) ? (
        <div style={{ margin: '0 -18px' }}>
          <LiveCoachScreen
            language={language}
            voiceCoach={activeVoiceCoach}
            onChangeVoiceCoach={handleVoiceCoachChange}
            planStatus={resolvedPlanStatus}
            aiReviewsRemaining={aiReviewsRemaining}
            userName={activeUserName}
            healthAccepted={isHealthAccepted}
            onAcceptHealth={handleAcceptHealth}
            onFinishRound={handleFinishLiveRoundInTrain}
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

          {/* Main Train flow: 30-day plan with coach videos, GIF fallback, and 3 guided steps */}
          {!selectedProgram && (
            <div style={{ marginBottom: '16px' }}>
              <ThirtyDayPlan
                stance={activeStance}
                onChangeStance={handleChangeStance}
                language={language}
                userId={userId}
                studentAccess={studentAccess}
                clubPlanMedia={clubPlanMedia}
                dayScores={dayScores}
                onStartAiForDay={(day) => {
                  setActiveAiDay(day.day);
                  setMode('live');
                }}
                onOpenClubs={onOpenClubs}
              />
            </div>
          )}

          {!selectedProgram ? (
            /* Programs List Section */
            <section data-testid="programs-section" style={{ marginBottom: '14px' }}>
              <div style={{ marginBottom: '10px' }}>
                <h2
                  style={{
                    margin: 0,
                    fontSize: '18px',
                    fontWeight: 900,
                    color: '#111318',
                    letterSpacing: '-0.01em',
                  }}
                >
                  {copy.sectionTitle}
                </h2>
                <p style={{ margin: '2px 0 0 0', fontSize: '12px', color: '#64748b' }}>
                  {copy.sectionSubtitle}
                </p>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {TRAINING_PROGRAMS.map((program) => {
                  const progSummary = getProgramProgressSummary(programProgress, program);
                  const levelStyle = LEVEL_BADGE_STYLE[program.level];
                  const pct =
                    progSummary.totalCount > 0
                      ? Math.round((progSummary.completedCount / progSummary.totalCount) * 100)
                      : 0;

                  return (
                    <article
                      key={program.id}
                      data-testid={`program-card-${program.id}`}
                      style={{
                        backgroundColor: '#ffffff',
                        border: '1px solid #eceff5',
                        borderRadius: '22px',
                        padding: '16px',
                        boxShadow: '0 10px 26px rgba(15, 23, 42, 0.05)',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '8px',
                          marginBottom: '8px',
                        }}
                      >
                        <span
                          data-testid={`program-level-${program.id}`}
                          style={{
                            fontSize: '10px',
                            fontWeight: 900,
                            color: levelStyle.color,
                            backgroundColor: levelStyle.bg,
                            padding: '4px 10px',
                            borderRadius: '999px',
                            letterSpacing: '0.03em',
                          }}
                        >
                          {copy.levels[program.level]}
                        </span>
                        <span
                          data-testid={`program-progress-${program.id}`}
                          style={{
                            fontSize: '12px',
                            fontWeight: 800,
                            color: progSummary.isCompleted ? '#15803d' : '#2557ff',
                          }}
                        >
                          {copy.sessionsProgress(progSummary.completedCount, progSummary.totalCount)}
                        </span>
                      </div>

                      <h3
                        style={{
                          margin: '0 0 4px 0',
                          fontSize: '19px',
                          fontWeight: 900,
                          color: '#111318',
                          letterSpacing: '-0.02em',
                        }}
                      >
                        {copy.programNames[program.id] ?? program.name}
                      </h3>
                      <p
                        style={{
                          margin: '0 0 10px 0',
                          fontSize: '13px',
                          color: '#64748b',
                          lineHeight: 1.4,
                        }}
                      >
                        {copy.programSummaries[program.id] ?? program.summary}
                      </p>

                      <div
                        style={{
                          fontSize: '12px',
                          fontWeight: 700,
                          color: '#475569',
                          marginBottom: '10px',
                        }}
                      >
                        {copy.durationAndDrills}
                      </div>

                      <div
                        style={{
                          height: '6px',
                          backgroundColor: '#e2e8f0',
                          borderRadius: '999px',
                          overflow: 'hidden',
                          marginBottom: '12px',
                        }}
                      >
                        <div
                          style={{
                            height: '100%',
                            width: `${pct}%`,
                            backgroundColor: progSummary.isCompleted ? '#16a34a' : '#2557ff',
                            borderRadius: '999px',
                            transition: 'width 250ms ease',
                          }}
                        />
                      </div>

                      <button
                        type="button"
                        onClick={() => setSelectedProgramId(program.id)}
                        data-testid={`view-program-${program.id}`}
                        className="touch-target"
                        style={{
                          width: '100%',
                          minHeight: '44px',
                          borderRadius: '12px',
                          border: '1px solid #c7d2fe',
                          backgroundColor: '#eef2ff',
                          color: '#2557ff',
                          fontSize: '13px',
                          fontWeight: 800,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px',
                        }}
                      >
                        {copy.viewProgram}
                        <ChevronRight size={15} />
                      </button>
                    </article>
                  );
                })}
              </div>
            </section>
          ) : (
            /* Program Detail Page */
            (() => {
              const progSummary = getProgramProgressSummary(programProgress, selectedProgram);
              const levelStyle = LEVEL_BADGE_STYLE[selectedProgram.level];
              const nextSessionNum = progSummary.nextSessionNumber;

              return (
                <section
                  data-testid={`program-detail-${selectedProgram.id}`}
                  style={{ marginBottom: '14px' }}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedProgramId(null)}
                    data-testid="program-back-btn"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      background: 'none',
                      border: 'none',
                      padding: '4px 0',
                      marginBottom: '10px',
                      color: '#2557ff',
                      fontSize: '13px',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    <ArrowLeft size={15} />
                    {copy.backToPrograms}
                  </button>

                  {/* Program Header Card */}
                  <div
                    style={{
                      backgroundColor: '#ffffff',
                      border: '1px solid #eceff5',
                      borderRadius: '22px',
                      padding: '18px 16px',
                      marginBottom: '12px',
                      boxShadow: '0 10px 26px rgba(15, 23, 42, 0.05)',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '8px',
                        marginBottom: '8px',
                      }}
                    >
                      <span
                        style={{
                          fontSize: '10px',
                          fontWeight: 900,
                          color: levelStyle.color,
                          backgroundColor: levelStyle.bg,
                          padding: '4px 10px',
                          borderRadius: '999px',
                        }}
                      >
                        {copy.levels[selectedProgram.level]}
                      </span>
                      <span
                        data-testid="program-detail-progress"
                        style={{
                          fontSize: '12px',
                          fontWeight: 800,
                          color: progSummary.isCompleted ? '#15803d' : '#2557ff',
                        }}
                      >
                        {copy.sessionsProgress(progSummary.completedCount, progSummary.totalCount)}
                      </span>
                    </div>

                    <h2
                      style={{
                        margin: '0 0 4px 0',
                        fontSize: '21px',
                        fontWeight: 900,
                        color: '#111318',
                        letterSpacing: '-0.02em',
                      }}
                    >
                      {copy.programNames[selectedProgram.id] ?? selectedProgram.name}
                    </h2>
                    <p
                      style={{
                        margin: '0 0 8px 0',
                        fontSize: '13px',
                        color: '#64748b',
                        lineHeight: 1.45,
                      }}
                    >
                      {copy.programSummaries[selectedProgram.id] ?? selectedProgram.summary}
                    </p>
                    <div style={{ fontSize: '12px', fontWeight: 700, color: '#475569' }}>
                      {copy.durationAndDrills}
                    </div>
                  </div>

                  {/* What You Will Learn (1 line per drill with coach clip thumbnail) */}
                  <div
                    data-testid="program-what-you-learn"
                    style={{
                      backgroundColor: '#ffffff',
                      border: '1px solid #eceff5',
                      borderRadius: '20px',
                      padding: '16px',
                      marginBottom: '12px',
                      boxShadow: '0 6px 18px rgba(15, 23, 42, 0.04)',
                    }}
                  >
                    <h3
                      style={{
                        margin: '0 0 10px 0',
                        fontSize: '14px',
                        fontWeight: 900,
                        color: '#111318',
                      }}
                    >
                      {copy.whatYouWillLearn}
                    </h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {selectedProgram.drills.map((drill) => {
                        const clip = getCoachMoveClip(drill.moveId);
                        const label = copy.drillLabels[drill.moveId] ?? drill.label;
                        const oneLiner = copy.drillOneLiners[drill.moveId] ?? drill.oneLiner;
                        return (
                          <div
                            key={drill.moveId}
                            data-testid={`program-drill-${drill.moveId}`}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '10px',
                              backgroundColor: '#f8fafc',
                              border: '1px solid #e2e8f0',
                              borderRadius: '14px',
                              padding: '8px 10px',
                            }}
                          >
                            {clip && (
                              <img
                                src={resolveClubFrameUrl(clip.posterUrl)}
                                alt={label}
                                style={{
                                  width: '60px',
                                  height: '45px',
                                  borderRadius: '10px',
                                  objectFit: 'cover',
                                  flexShrink: 0,
                                  backgroundColor: '#111318',
                                }}
                              />
                            )}
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontSize: '13px', fontWeight: 800, color: '#111318' }}>
                                {label}
                              </div>
                              <div
                                style={{
                                  fontSize: '12px',
                                  color: '#64748b',
                                  lineHeight: 1.35,
                                }}
                              >
                                {oneLiner}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* 6 Sessions in Order */}
                  <div
                    data-testid="program-sessions-list"
                    style={{
                      backgroundColor: '#ffffff',
                      border: '1px solid #eceff5',
                      borderRadius: '20px',
                      padding: '16px',
                      marginBottom: '12px',
                      boxShadow: '0 6px 18px rgba(15, 23, 42, 0.04)',
                    }}
                  >
                    <h3
                      style={{
                        margin: '0 0 10px 0',
                        fontSize: '14px',
                        fontWeight: 900,
                        color: '#111318',
                      }}
                    >
                      {copy.sessionsHeading}
                    </h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '12px' }}>
                      {selectedProgram.sessions.map((session) => {
                        const done = progSummary.completedSessionNumbers.includes(
                          session.sessionNumber,
                        );
                        const unlocked = isProgramSessionUnlocked(
                          resolvedPlanStatus,
                          selectedProgram.id,
                          session.sessionNumber,
                        );
                        const isNext = unlocked && !done && session.sessionNumber === nextSessionNum;
                        const totalSec = getWorkoutTotalSeconds(session.workout);

                        return (
                          <button
                            key={session.workout.id}
                            type="button"
                            onClick={() =>
                              handleStartProgramSession(selectedProgram, session.sessionNumber)
                            }
                            data-testid={`program-session-row-${session.sessionNumber}`}
                            data-locked={unlocked ? 'false' : 'true'}
                            style={{
                              width: '100%',
                              textAlign: 'left',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: '10px',
                              padding: '10px 12px',
                              borderRadius: '12px',
                              border: `1px solid ${!unlocked ? '#fecaca' : done ? '#86efac' : isNext ? '#93c5fd' : '#e2e8f0'}`,
                              backgroundColor: !unlocked
                                ? '#fff7f7'
                                : done
                                  ? '#f0fdf4'
                                  : isNext
                                    ? '#eef2ff'
                                    : '#f8fafc',
                              cursor: 'pointer',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                              {!unlocked ? (
                                <Lock size={16} color="#dc2626" style={{ flexShrink: 0 }} />
                              ) : done ? (
                                <CheckCircle2 size={18} color="#16a34a" style={{ flexShrink: 0 }} />
                              ) : (
                                <span
                                  style={{
                                    width: '22px',
                                    height: '22px',
                                    borderRadius: '50%',
                                    backgroundColor: isNext ? '#2557ff' : '#e2e8f0',
                                    color: isNext ? '#ffffff' : '#475569',
                                    fontSize: '11px',
                                    fontWeight: 900,
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    flexShrink: 0,
                                  }}
                                >
                                  {session.sessionNumber}
                                </span>
                              )}
                              <div style={{ minWidth: 0 }}>
                                <div style={{ fontSize: '13px', fontWeight: 800, color: '#111318' }}>
                                  {copy.sessionLabel(session.sessionNumber)} &bull;{' '}
                                  {copy.weekLabel(session.week)}
                                </div>
                                <div style={{ fontSize: '11px', color: !unlocked ? '#b91c1c' : '#64748b' }}>
                                  {!unlocked
                                    ? SUBSCRIBE_TO_CONTINUE_MESSAGE
                                    : `${copy.roundsCount(session.roundCount)} · ${formatRoundTimer(totalSec)}`}
                                </div>
                              </div>
                            </div>

                            <span
                              data-testid={`program-session-state-${session.sessionNumber}`}
                              style={{
                                fontSize: '10px',
                                fontWeight: 800,
                                padding: '3px 9px',
                                borderRadius: '999px',
                                whiteSpace: 'nowrap',
                                backgroundColor: !unlocked
                                  ? '#fee2e2'
                                  : done
                                    ? '#dcfce7'
                                    : isNext
                                      ? '#2557ff'
                                      : '#e2e8f0',
                                color: !unlocked
                                  ? '#b91c1c'
                                  : done
                                    ? '#15803d'
                                    : isNext
                                      ? '#ffffff'
                                      : '#475569',
                              }}
                            >
                              {!unlocked
                                ? SUBSCRIBE_TO_CONTINUE_MESSAGE
                                : done
                                  ? copy.doneBadge
                                  : isNext
                                    ? copy.nextBadge
                                    : copy.upcomingBadge}
                            </span>
                          </button>
                        );
                      })}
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
                        <span>Confirm the Pre-Session Health Check above before starting.</span>
                      </div>
                    )}

                    {(() => {
                      const nextUnlocked = isProgramSessionUnlocked(
                        resolvedPlanStatus,
                        selectedProgram.id,
                        nextSessionNum,
                      );
                      return (
                        <button
                          type="button"
                          onClick={() => handleStartProgramSession(selectedProgram, nextSessionNum)}
                          aria-disabled={nextUnlocked && !isHealthAccepted}
                          className="touch-target"
                          data-testid="program-start-session-btn"
                          style={{
                            width: '100%',
                            minHeight: '52px',
                            backgroundColor: !nextUnlocked
                              ? '#111318'
                              : isHealthAccepted
                                ? '#2557ff'
                                : '#cbd5e1',
                            color: !nextUnlocked || isHealthAccepted ? '#ffffff' : '#64748b',
                            border: 'none',
                            borderRadius: '16px',
                            fontSize: '15px',
                            fontWeight: 800,
                            cursor: !nextUnlocked || isHealthAccepted ? 'pointer' : 'not-allowed',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '8px',
                            boxShadow:
                              nextUnlocked && isHealthAccepted
                                ? '0 10px 24px rgba(37, 87, 255, 0.28)'
                                : 'none',
                          }}
                        >
                          {!nextUnlocked ? (
                            <>
                              <Lock size={16} />
                              {SUBSCRIBE_TO_CONTINUE_MESSAGE}
                            </>
                          ) : (
                            <>
                              {isHealthAccepted ? <Play size={18} fill="#ffffff" /> : <Lock size={16} />}
                              {copy.startSession(nextSessionNum)}
                            </>
                          )}
                        </button>
                      );
                    })()}
                  </div>
                </section>
              );
            })()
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
