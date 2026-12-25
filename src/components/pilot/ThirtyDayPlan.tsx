import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Calendar, Camera, CheckCircle2, Lock, Play, RotateCcw, Timer } from 'lucide-react';
import { MOVE_LIBRARY } from '../../data/moveLibrary';
import {
  THIRTY_DAY_PLAN,
  ThirtyDayPlanDay,
  getDayCommonMistake,
  getDayDemoFrames,
  getDayGoal,
  getDaySouthpawTip,
  getDaySteps,
  getDayTitle,
  getThirtyDayPlanDay,
} from '../../data/thirtyDayPlan';
import { resolvePublicUrl } from '../../data/workouts';
import { FREE_DRILLS, getDrillTransform } from '../../lib/drills';
import { AI_FEATURE_NAMES, Language, THIRTY_DAY_COPY } from '../../lib/i18n';
import {
  ClubPlanMediaDoc,
  buildYouTubeEmbedUrl,
  isDayAiScorable,
  resolveCoachVideoForDay,
} from '../../lib/planMedia';
import type { StudentAccessDecision } from '../../lib/studentAccess';
import {
  TOTAL_PLAN_DAYS,
  ThirtyDayProgress,
  getNextPlanDay,
  getPlanDayStatus,
  isThirtyDayPlanComplete,
  loadThirtyDayProgress,
  markThirtyDayCompleted,
  resetThirtyDayProgress,
} from '../../lib/thirtyDayProgress';
import { Stance, saveStance } from '../../live/reference';
import { GuidedPointer, GuidedStepHeader, scrollElementIntoViewSafe } from '../GuidedStepRing';
import { RoundTimer } from './RoundTimer';

interface ThirtyDayPlanProps {
  stance: Stance;
  onChangeStance?: (stance: Stance) => void;
  language?: Language;
  userId?: string | null;
  /** Frame interval for the looping animation; tests pass a large value. */
  frameMs?: number;
  timerTickMs?: number;
  /** Unified student access decision (Part 4). */
  studentAccess?: StudentAccessDecision;
  /** Per-club coach video overrides for days 1..30 (Part 6). */
  clubPlanMedia?: Readonly<Record<number, ClubPlanMediaDoc | null | undefined>>;
  /** Real camera AI scores measured for each day (never invented). */
  dayScores?: Readonly<Record<number, number>>;
  /** Opens Train with AI for the given day after Step 2 is completed. */
  onStartAiForDay?: (day: ThirtyDayPlanDay) => void;
  /** Optional Clubs navigation for expired trial recovery card. */
  onOpenClubs?: () => void;
  /** Optional starting view (defaults to 'card'). */
  initialView?: 'card' | 'overview' | 'day';
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    try {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    try {
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      const handler = (e: MediaQueryListEvent) => setReduced(e.matches);
      if (typeof mq.addEventListener === 'function') {
        mq.addEventListener('change', handler);
        return () => mq.removeEventListener('change', handler);
      }
    } catch {
      // ignore
    }
    return undefined;
  }, []);

  return reduced;
}

const DayDemoPlayer: React.FC<{
  day: ThirtyDayPlanDay;
  stance: Stance;
  frameMs: number;
  language: Language;
}> = ({ day, stance, frameMs, language }) => {
  const frames = getDayDemoFrames(day);
  const reducedMotion = usePrefersReducedMotion();
  const [idx, setIdx] = useState(0);
  const copy = THIRTY_DAY_COPY[language];
  const title = getDayTitle(day, language);

  useEffect(() => {
    setIdx(0);
  }, [day.day]);

  useEffect(() => {
    if (reducedMotion || frames.length < 2) return undefined;
    const id = setInterval(() => setIdx((i) => (i + 1) % frames.length), frameMs);
    return () => clearInterval(id);
  }, [frames.length, frameMs, reducedMotion]);

  if (frames.length === 0) {
    return (
      <div
        data-testid="thirty-day-no-media"
        style={{
          backgroundColor: '#f8fafc',
          border: '1px solid #e2e8f0',
          borderRadius: '14px',
          padding: '14px',
          fontSize: '14px',
          color: '#334155',
          lineHeight: 1.5,
        }}
      >
        {copy.writtenOnlyNote}
      </div>
    );
  }

  const transform = getDrillTransform(stance);

  if (reducedMotion) {
    return (
      <div
        data-testid="thirty-day-reduced-motion-row"
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${Math.min(frames.length, 3)}, minmax(0, 1fr))`,
          gap: '8px',
        }}
      >
        {frames.map((frame, i) => (
          <figure key={`${frame}-${i}`} style={{ margin: 0 }}>
            <img
              src={resolvePublicUrl(frame)}
              alt={`${title} frame ${i + 1}`}
              data-testid={`thirty-day-frame-${i}`}
              style={{
                width: '100%',
                aspectRatio: '4 / 3',
                objectFit: 'cover',
                borderRadius: '10px',
                backgroundColor: '#1e293b',
                transform,
                display: 'block',
              }}
            />
            <figcaption
              data-testid={`thirty-day-frame-label-${i}`}
              style={{
                marginTop: '4px',
                fontSize: '14px',
                fontWeight: 700,
                color: '#475569',
                textAlign: 'center',
              }}
            >
              {i + 1} / {frames.length}
            </figcaption>
          </figure>
        ))}
      </div>
    );
  }

  const activeFrame = frames[idx] ?? frames[0];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      <div
        style={{
          width: '100%',
          aspectRatio: '4 / 3',
          borderRadius: '14px',
          overflow: 'hidden',
          backgroundColor: '#1e293b',
        }}
      >
        <img
          src={resolvePublicUrl(activeFrame)}
          alt={`${title} demonstration`}
          data-testid="thirty-day-demo-img"
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            transform,
            display: 'block',
          }}
        />
      </div>
      <div
        data-testid="thirty-day-demo-label"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          fontSize: '14px',
          fontWeight: 700,
          color: '#475569',
        }}
      >
        <span>{stance === 'southpaw' ? copy.stanceSouthpawDesc : copy.stanceOrthodoxDesc}</span>
        <span>
          {idx + 1} / {frames.length}
        </span>
      </div>
    </div>
  );
};

const PLAN_ROWS: readonly { labelKey: 'week' | 'final'; weekNum?: number; days: readonly number[] }[] = [
  { labelKey: 'week', weekNum: 1, days: [1, 2, 3, 4, 5, 6, 7] },
  { labelKey: 'week', weekNum: 2, days: [8, 9, 10, 11, 12, 13, 14] },
  { labelKey: 'week', weekNum: 3, days: [15, 16, 17, 18, 19, 20, 21] },
  { labelKey: 'week', weekNum: 4, days: [22, 23, 24, 25, 26, 27, 28] },
  { labelKey: 'final', days: [29, 30] },
];

export const ThirtyDayPlan: React.FC<ThirtyDayPlanProps> = ({
  stance,
  onChangeStance,
  language = 'en',
  userId = null,
  frameMs = 700,
  timerTickMs,
  studentAccess,
  clubPlanMedia,
  dayScores,
  onStartAiForDay,
  onOpenClubs,
  initialView = 'card',
}) => {
  const copy = THIRTY_DAY_COPY[language];
  const [progress, setProgress] = useState<ThirtyDayProgress>(() => loadThirtyDayProgress(userId));
  const [view, setView] = useState<'card' | 'overview' | 'day'>(initialView);
  const [selectedDayNum, setSelectedDayNum] = useState<number>(() => getNextPlanDay(loadThirtyDayProgress(userId)));
  const [timerOpen, setTimerOpen] = useState<boolean>(false);
  const [confirmReset, setConfirmReset] = useState<boolean>(false);
  const [justCompletedDay, setJustCompletedDay] = useState<number | null>(null);
  const [watchedCoach, setWatchedCoach] = useState<boolean>(false);
  const [practiceDone, setPracticeDone] = useState<boolean>(false);
  const [videoFailed, setVideoFailed] = useState<boolean>(false);
  const step2Ref = useRef<HTMLDivElement | null>(null);
  const step3Ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const loaded = loadThirtyDayProgress(userId);
    setProgress(loaded);
    setSelectedDayNum(getNextPlanDay(loaded));
    setTimerOpen(false);
    setJustCompletedDay(null);
    setWatchedCoach(false);
    setPracticeDone(false);
    setVideoFailed(false);
  }, [userId]);

  useEffect(() => {
    setVideoFailed(false);
    setWatchedCoach(false);
    setPracticeDone(false);
  }, [selectedDayNum]);

  const completedCount = progress.completedDays.length;
  const planComplete = isThirtyDayPlanComplete(progress);
  const nextDayNum = getNextPlanDay(progress);
  const todayPlan = getThirtyDayPlanDay(nextDayNum) ?? THIRTY_DAY_PLAN[0];
  const pct = Math.round((completedCount / TOTAL_PLAN_DAYS) * 100);

  const handleStanceSelect = (next: Stance) => {
    saveStance(next);
    onChangeStance?.(next);
  };

  const handleCompleteDay = (dayNumber: number) => {
    const updated = markThirtyDayCompleted(dayNumber, userId);
    setProgress(updated);
    setJustCompletedDay(dayNumber);
    setWatchedCoach(true);
    setPracticeDone(true);
    setTimerOpen(false);
    scrollElementIntoViewSafe(step3Ref.current);
  };

  const handleConfirmReset = () => {
    const cleared = resetThirtyDayProgress(userId);
    setProgress(cleared);
    setSelectedDayNum(1);
    setConfirmReset(false);
    setJustCompletedDay(null);
  };

  const openDay = (dayNumber: number) => {
    setSelectedDayNum(dayNumber);
    setTimerOpen(false);
    setJustCompletedDay(null);
    setView('day');
  };

  if (view === 'card') {
    return (
      <section
        data-testid="thirty-day-plan-card"
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #dbe4ff',
          borderRadius: '18px',
          padding: '16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
          boxShadow: '0 4px 16px rgba(37, 87, 255, 0.06)',
        }}
      >
        <button
          type="button"
          data-testid="thirty-day-open-overview"
          onClick={() => setView('overview')}
          style={{
            background: 'none',
            border: 'none',
            padding: 0,
            textAlign: 'left',
            cursor: 'pointer',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
            width: '100%',
            minHeight: '44px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '14px',
                fontWeight: 800,
                color: '#2557ff',
              }}
            >
              <Calendar size={16} />
              {copy.planTitle}
            </span>
            <span style={{ fontSize: '14px', fontWeight: 800, color: '#475569' }}>
              {planComplete ? copy.planCompleteTitle : copy.dayOfTotal(nextDayNum, TOTAL_PLAN_DAYS)}
            </span>
          </div>

          <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 900, color: '#111318', lineHeight: 1.3 }}>
            {planComplete ? copy.planCompleteTitle : getDayTitle(todayPlan, language)}
          </h2>

          {planComplete && (
            <p style={{ margin: 0, fontSize: '14px', color: '#475569', lineHeight: 1.4 }}>
              {copy.planCompleteSubtitle}
            </p>
          )}

          <div
            role="progressbar"
            aria-valuenow={completedCount}
            aria-valuemin={0}
            aria-valuemax={TOTAL_PLAN_DAYS}
            aria-label={copy.progressSummary(completedCount, TOTAL_PLAN_DAYS)}
            style={{
              width: '100%',
              height: '10px',
              borderRadius: '999px',
              backgroundColor: '#e2e8f0',
              overflow: 'hidden',
            }}
          >
            <div
              data-testid="thirty-day-progress-fill"
              style={{
                width: `${pct}%`,
                height: '100%',
                backgroundColor: planComplete ? '#16a34a' : '#2557ff',
                transition: 'width 0.25s ease',
              }}
            />
          </div>

          <div style={{ fontSize: '14px', color: '#475569', fontWeight: 600 }}>
            {copy.progressSummary(completedCount, TOTAL_PLAN_DAYS)}
          </div>
        </button>

        {planComplete ? (
          confirmReset ? (
            <div
              data-testid="thirty-day-reset-confirm"
              style={{
                backgroundColor: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '12px',
                padding: '12px',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
              }}
            >
              <p style={{ margin: 0, fontSize: '14px', color: '#111318', fontWeight: 700 }}>
                {copy.startAgainConfirm}
              </p>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  data-testid="thirty-day-reset-yes"
                  onClick={handleConfirmReset}
                  style={{
                    flex: 1,
                    minHeight: '44px',
                    borderRadius: '10px',
                    border: 'none',
                    backgroundColor: '#2557ff',
                    color: '#ffffff',
                    fontSize: '14px',
                    fontWeight: 800,
                    cursor: 'pointer',
                    padding: '0 14px',
                  }}
                >
                  {copy.confirmYes}
                </button>
                <button
                  type="button"
                  data-testid="thirty-day-reset-cancel"
                  onClick={() => setConfirmReset(false)}
                  style={{
                    flex: 1,
                    minHeight: '44px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#ffffff',
                    color: '#111318',
                    fontSize: '14px',
                    fontWeight: 800,
                    cursor: 'pointer',
                    padding: '0 14px',
                  }}
                >
                  {copy.confirmCancel}
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              data-testid="thirty-day-start-again-btn"
              onClick={() => setConfirmReset(true)}
              style={{
                minHeight: '46px',
                borderRadius: '12px',
                border: '1px solid #cbd5e1',
                backgroundColor: '#f8fafc',
                color: '#111318',
                fontSize: '15px',
                fontWeight: 900,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
              }}
            >
              <RotateCcw size={16} />
              {copy.startAgainBtn}
            </button>
          )
        ) : (
          <button
            type="button"
            data-testid="thirty-day-card-start-btn"
            onClick={() => openDay(nextDayNum)}
            style={{
              minHeight: '46px',
              borderRadius: '12px',
              border: 'none',
              backgroundColor: '#2557ff',
              color: '#ffffff',
              fontSize: '15px',
              fontWeight: 900,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
            }}
          >
            <Play size={16} />
            {copy.startBtn}
          </button>
        )}
      </section>
    );
  }

  if (view === 'overview') {
    return (
      <section
        data-testid="thirty-day-overview"
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #eceff5',
          borderRadius: '18px',
          padding: '16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            data-testid="thirty-day-back-drills"
            onClick={() => setView('card')}
            style={{
              minHeight: '44px',
              padding: '0 12px',
              borderRadius: '10px',
              border: '1px solid #e2e8f0',
              backgroundColor: '#f8fafc',
              color: '#111318',
              fontSize: '14px',
              fontWeight: 800,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <ArrowLeft size={16} />
            {copy.backToDrills}
          </button>
          <span style={{ fontSize: '14px', fontWeight: 800, color: '#2557ff' }}>
            {copy.progressSummary(completedCount, TOTAL_PLAN_DAYS)}
          </span>
        </div>

        <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 900, color: '#111318' }}>
          {copy.planTitle}
        </h2>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {PLAN_ROWS.map((row, rowIdx) => (
            <div
              key={rowIdx}
              data-testid={`thirty-day-row-${rowIdx + 1}`}
              style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}
            >
              <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 800, color: '#334155' }}>
                {row.labelKey === 'week' && row.weekNum
                  ? copy.weekRowLabel(row.weekNum)
                  : copy.finalDaysRowLabel}
              </h3>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(78px, 1fr))',
                  gap: '8px',
                }}
              >
                {row.days.map((dayNum) => {
                  const status = getPlanDayStatus(dayNum, progress);
                  const dayItem = getThirtyDayPlanDay(dayNum);
                  const bg =
                    status === 'done'
                      ? '#ecfdf5'
                      : status === 'today'
                        ? '#2557ff'
                        : '#f8fafc';
                  const border =
                    status === 'done'
                      ? '1px solid #86efac'
                      : status === 'today'
                        ? '1px solid #2557ff'
                        : '1px solid #e2e8f0';
                  const fg = status === 'today' ? '#ffffff' : '#111318';
                  const badgeColor =
                    status === 'done' ? '#15803d' : status === 'today' ? '#dbeafe' : '#64748b';
                  const statusLabel =
                    status === 'done'
                      ? copy.completedBadge
                      : status === 'today'
                        ? copy.todayBadge
                        : copy.upcomingBadge;

                  return (
                    <button
                      key={dayNum}
                      type="button"
                      data-testid={`thirty-day-tile-${dayNum}`}
                      data-status={status}
                      onClick={() => openDay(dayNum)}
                      style={{
                        minHeight: '60px',
                        minWidth: '44px',
                        padding: '8px 6px',
                        borderRadius: '12px',
                        border,
                        backgroundColor: bg,
                        color: fg,
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '2px',
                        textAlign: 'center',
                      }}
                    >
                      <span style={{ fontSize: '15px', fontWeight: 900 }}>
                        {dayNum}
                      </span>
                      <span style={{ fontSize: '14px', fontWeight: 700, color: badgeColor }}>
                        {dayItem?.isRecovery && status !== 'done' ? copy.recoveryBadge : statusLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>
    );
  }

  // view === 'day'
  const day = getThirtyDayPlanDay(selectedDayNum) ?? THIRTY_DAY_PLAN[0];
  const dayDone = progress.completedDays.includes(day.day);
  const steps = getDaySteps(day, stance, language);
  const mistake = getDayCommonMistake(day, language);
  const southpawTip = getDaySouthpawTip(day, stance, language);
  const warmupDrill = day.warmupId ? FREE_DRILLS.find((d) => d.id === day.warmupId) : null;
  const cooldownDrills = day.cooldownIds
    .map((id) => FREE_DRILLS.find((d) => d.id === id))
    .filter((d): d is NonNullable<typeof d> => Boolean(d));

  return (
    <section
      data-testid={`thirty-day-page-${day.day}`}
      style={{
        backgroundColor: '#ffffff',
        border: '1px solid #eceff5',
        borderRadius: '18px',
        padding: '16px',
        display: 'flex',
        flexDirection: 'column',
        gap: '14px',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
        <button
          type="button"
          data-testid="thirty-day-back-overview"
          onClick={() => {
            setTimerOpen(false);
            setView('overview');
          }}
          style={{
            minHeight: '44px',
            padding: '0 12px',
            borderRadius: '10px',
            border: '1px solid #e2e8f0',
            backgroundColor: '#f8fafc',
            color: '#111318',
            fontSize: '14px',
            fontWeight: 800,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
          }}
        >
          <ArrowLeft size={16} />
          {copy.backToPlan}
        </button>

        <span
          style={{
            fontSize: '14px',
            fontWeight: 800,
            color: dayDone ? '#15803d' : '#2557ff',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
          }}
        >
          {dayDone && <CheckCircle2 size={16} />}
          {copy.dayOfTotal(day.day, TOTAL_PLAN_DAYS)}
        </span>
      </div>

      <div>
        <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 900, color: '#111318', lineHeight: 1.3 }}>
          {getDayTitle(day, language)}
        </h2>
        <p style={{ margin: '4px 0 0 0', fontSize: '14px', color: '#475569', lineHeight: 1.45 }}>
          {getDayGoal(day, language)}
        </p>
      </div>

      {/* Orthodox / Southpaw switch */}
      <div
        role="group"
        aria-label="Stance"
        data-testid="thirty-day-stance-switch"
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: '6px',
          backgroundColor: '#f1f5f9',
          borderRadius: '12px',
          padding: '4px',
        }}
      >
        <button
          type="button"
          data-testid="stance-btn-orthodox"
          aria-pressed={stance === 'orthodox'}
          onClick={() => handleStanceSelect('orthodox')}
          style={{
            minHeight: '44px',
            borderRadius: '10px',
            border: 'none',
            backgroundColor: stance === 'orthodox' ? '#2557ff' : 'transparent',
            color: stance === 'orthodox' ? '#ffffff' : '#334155',
            fontSize: '14px',
            fontWeight: 800,
            cursor: 'pointer',
          }}
        >
          {copy.stanceOrthodox}
        </button>
        <button
          type="button"
          data-testid="stance-btn-southpaw"
          aria-pressed={stance === 'southpaw'}
          onClick={() => handleStanceSelect('southpaw')}
          style={{
            minHeight: '44px',
            borderRadius: '10px',
            border: 'none',
            backgroundColor: stance === 'southpaw' ? '#2557ff' : 'transparent',
            color: stance === 'southpaw' ? '#ffffff' : '#334155',
            fontSize: '14px',
            fontWeight: 800,
            cursor: 'pointer',
          }}
        >
          {copy.stanceSouthpaw}
        </button>
      </div>

      {/* STEP 1: Watch the coach (coach video if allowed & present, otherwise GIF; video error falls back to GIF) */}
      {(() => {
        const canWatchVideos = studentAccess ? studentAccess.canWatchCoachVideos : true;
        const videoClubId = studentAccess ? studentAccess.coachVideoClubId : 'limitless-boxing';
        const coachVideo = resolveCoachVideoForDay({
          day: day.day,
          canWatchCoachVideos: canWatchVideos,
          coachVideoClubId: videoClubId,
          clubPlanMedia,
        });
        const showCoachVideo = Boolean(coachVideo) && !videoFailed;
        const youtubeEmbedUrl =
          showCoachVideo && coachVideo?.sourceType === 'youtube'
            ? buildYouTubeEmbedUrl(coachVideo.youtubeUrl, coachVideo.startSec, coachVideo.endSec)
            : null;
        const directVideoSrc =
          showCoachVideo && coachVideo && coachVideo.sourceType !== 'youtube' && coachVideo.videoUrl
            ? coachVideo.videoUrl.startsWith('http://') || coachVideo.videoUrl.startsWith('https://')
              ? coachVideo.videoUrl
              : resolvePublicUrl(coachVideo.videoUrl)
            : null;
        const hasPlayableCoachVideo = Boolean(youtubeEmbedUrl || directVideoSrc);
        const step2Finished = practiceDone || dayDone;
        const activeDayStep: 1 | 2 | 3 = !watchedCoach && !step2Finished ? 1 : !step2Finished ? 2 : 3;
        const aiScorable = isDayAiScorable(day);
        const canUseAi = studentAccess ? studentAccess.canUseTrainWithAi : true;
        const realScore = dayScores?.[day.day];

        return (
          <>
            <div
              data-testid="day-step-1-watch"
              className={activeDayStep === 1 ? 'guided-ring-active' : undefined}
              style={{
                borderRadius: '16px',
                border: watchedCoach || step2Finished ? '1.5px solid #86efac' : '1.5px solid #e2e8f0',
                padding: '12px',
                backgroundColor: '#ffffff',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
              }}
            >
              {activeDayStep === 1 && (
                <GuidedPointer label="Watch first" testId="day-pointer-step-1" />
              )}
              <GuidedStepHeader
                stepNumber={1}
                label="Step 1 · Watch the coach"
                done={watchedCoach || step2Finished}
                active={activeDayStep === 1}
              />

              {hasPlayableCoachVideo && coachVideo ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {youtubeEmbedUrl ? (
                    <div
                      style={{
                        width: '100%',
                        aspectRatio: '16 / 9',
                        borderRadius: '14px',
                        overflow: 'hidden',
                        backgroundColor: '#0f172a',
                      }}
                    >
                      <iframe
                        src={youtubeEmbedUrl}
                        title={coachVideo.title}
                        data-testid="day-coach-youtube-player"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                        style={{ width: '100%', height: '100%', border: 'none', display: 'block' }}
                      />
                    </div>
                  ) : (
                    <div
                      style={{
                        width: '100%',
                        aspectRatio: '16 / 9',
                        borderRadius: '14px',
                        overflow: 'hidden',
                        backgroundColor: '#0f172a',
                      }}
                    >
                      <video
                        src={directVideoSrc ?? undefined}
                        poster={
                          coachVideo.posterUrl
                            ? coachVideo.posterUrl.startsWith('http')
                              ? coachVideo.posterUrl
                              : resolvePublicUrl(coachVideo.posterUrl)
                            : undefined
                        }
                        controls
                        playsInline
                        loop
                        data-testid="day-coach-video-player"
                        onError={() => setVideoFailed(true)}
                        onPlay={() => setWatchedCoach(true)}
                        style={{
                          width: '100%',
                          height: '100%',
                          objectFit: 'cover',
                          display: 'block',
                          transform: 'none',
                        }}
                      />
                    </div>
                  )}
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '8px',
                      flexWrap: 'wrap',
                      fontSize: '12px',
                      fontWeight: 700,
                      color: '#334155',
                    }}
                  >
                    <span>
                      {coachVideo.title}
                      {coachVideo.coachName ? ` · ${coachVideo.coachName}` : ''}
                    </span>
                    {stance === 'southpaw' && (
                      <span
                        data-testid="coach-orthodox-notice"
                        style={{
                          backgroundColor: '#eef2ff',
                          color: '#1e40af',
                          borderRadius: '999px',
                          padding: '3px 9px',
                          fontSize: '11px',
                          fontWeight: 800,
                        }}
                      >
                        Coach shown in orthodox
                      </span>
                    )}
                  </div>
                </div>
              ) : (
                <DayDemoPlayer day={day} stance={stance} frameMs={frameMs} language={language} />
              )}

              {activeDayStep === 1 && (
                <button
                  type="button"
                  data-testid="day-step-1-done-btn"
                  onClick={() => {
                    setWatchedCoach(true);
                    scrollElementIntoViewSafe(step2Ref.current);
                  }}
                  style={{
                    minHeight: '42px',
                    borderRadius: '12px',
                    border: 'none',
                    backgroundColor: '#2557ff',
                    color: '#ffffff',
                    fontSize: '14px',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  Next: Practise with the guide
                </button>
              )}
            </div>

            {/* STEP 2: Practise with the guide */}
            <div
              ref={step2Ref}
              data-testid="day-step-2-practice"
              className={activeDayStep === 2 ? 'guided-ring-active' : undefined}
              style={{
                borderRadius: '16px',
                border: step2Finished ? '1.5px solid #86efac' : '1.5px solid #e2e8f0',
                padding: '12px',
                backgroundColor: '#ffffff',
                opacity: activeDayStep === 1 ? 0.7 : 1,
                display: 'flex',
                flexDirection: 'column',
                gap: '12px',
              }}
            >
              {activeDayStep === 2 && (
                <GuidedPointer label="Now practise" testId="day-pointer-step-2" />
              )}
              <GuidedStepHeader
                stepNumber={2}
                label="Step 2 · Practise with the guide"
                done={step2Finished}
                active={activeDayStep === 2}
              />

              {/* Warm-up / moves / cool-down summary */}
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                  backgroundColor: '#f8fafc',
                  borderRadius: '12px',
                  padding: '12px',
                  fontSize: '14px',
                  color: '#334155',
                }}
              >
                {warmupDrill && (
                  <div>
                    <strong>{copy.warmupLabel}:</strong> {warmupDrill.name}
                  </div>
                )}
                {day.moves.length > 0 && (
                  <div>
                    <strong>{copy.movesLabel}:</strong>{' '}
                    {day.moves.map((id) => (language === 'ta' ? MOVE_LIBRARY[id].nameTa : MOVE_LIBRARY[id].name)).join(' → ')}
                  </div>
                )}
                {cooldownDrills.length > 0 && (
                  <div>
                    <strong>{copy.cooldownLabel}:</strong> {cooldownDrills.map((d) => d.name).join(', ')}
                  </div>
                )}
              </div>

              {/* Steps */}
              <div>
                <h3 style={{ margin: '0 0 8px 0', fontSize: '16px', fontWeight: 900, color: '#111318' }}>
                  {copy.stepsHeading}
                </h3>
                <ol
                  data-testid="thirty-day-steps"
                  style={{ margin: 0, paddingLeft: '20px', fontSize: '14px', color: '#1e293b', lineHeight: 1.55 }}
                >
                  {steps.map((step, i) => (
                    <li key={i} style={{ marginBottom: '6px' }}>
                      {step}
                    </li>
                  ))}
                </ol>
              </div>

              {/* Common mistake */}
              <div
                data-testid="thirty-day-common-mistake"
                style={{
                  backgroundColor: '#fff7ed',
                  border: '1px solid #fed7aa',
                  borderRadius: '12px',
                  padding: '12px',
                  fontSize: '14px',
                  color: '#7c2d12',
                  lineHeight: 1.5,
                }}
              >
                <strong style={{ display: 'block', marginBottom: '2px' }}>{copy.commonMistakeHeading}</strong>
                {mistake}
              </div>

              {/* Optional Southpaw tip */}
              {southpawTip && (
                <div
                  data-testid="thirty-day-southpaw-tip"
                  style={{
                    backgroundColor: '#eef2ff',
                    border: '1px solid #c7d2fe',
                    borderRadius: '12px',
                    padding: '12px',
                    fontSize: '14px',
                    color: '#1e3a8a',
                    lineHeight: 1.5,
                  }}
                >
                  <strong style={{ display: 'block', marginBottom: '2px' }}>{copy.southpawTipHeading}</strong>
                  {southpawTip}
                </div>
              )}

              {justCompletedDay === day.day && (
                <div
                  data-testid="thirty-day-completed-banner"
                  style={{
                    backgroundColor: '#ecfdf5',
                    border: '1px solid #86efac',
                    borderRadius: '12px',
                    padding: '12px',
                    fontSize: '14px',
                    fontWeight: 800,
                    color: '#15803d',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                  }}
                >
                  <CheckCircle2 size={18} />
                  {copy.completedToast(day.day)}
                </div>
              )}

              {/* Action: Start day N (RoundTimer) OR Mark done (recovery day) */}
              {day.isRecovery ? (
                <button
                  type="button"
                  data-testid="thirty-day-mark-done-btn"
                  onClick={() => handleCompleteDay(day.day)}
                  style={{
                    minHeight: '48px',
                    borderRadius: '12px',
                    border: 'none',
                    backgroundColor: dayDone ? '#16a34a' : '#2557ff',
                    color: '#ffffff',
                    fontSize: '15px',
                    fontWeight: 900,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                  }}
                >
                  <CheckCircle2 size={18} />
                  {dayDone ? copy.completedBadge : copy.markDoneBtn}
                </button>
              ) : timerOpen && day.timerPreset ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <RoundTimer
                    key={`day-${day.day}`}
                    title={`Day ${day.day} · ${getDayTitle(day, language)}`}
                    initialConfig={day.timerPreset}
                    tickMs={timerTickMs}
                    onComplete={() => handleCompleteDay(day.day)}
                    onClose={() => setTimerOpen(false)}
                  />
                  <button
                    type="button"
                    data-testid="thirty-day-finish-practice-btn"
                    onClick={() => handleCompleteDay(day.day)}
                    style={{
                      minHeight: '42px',
                      borderRadius: '10px',
                      border: '1px solid #86efac',
                      backgroundColor: '#f0fdf4',
                      color: '#15803d',
                      fontSize: '13px',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    I finished practising · Unlock Step 3
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  data-testid="thirty-day-start-day-btn"
                  onClick={() => {
                    setWatchedCoach(true);
                    setTimerOpen(true);
                  }}
                  style={{
                    minHeight: '48px',
                    borderRadius: '12px',
                    border: 'none',
                    backgroundColor: '#2557ff',
                    color: '#ffffff',
                    fontSize: '15px',
                    fontWeight: 900,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                  }}
                >
                  <Timer size={18} />
                  {copy.startDayBtn(day.day)}
                </button>
              )}
            </div>

            {/* STEP 3: Train with AI (locked until Step 2 is finished) */}
            <div
              ref={step3Ref}
              data-testid="day-step-3-ai"
              data-locked={!step2Finished ? 'true' : 'false'}
              className={
                step2Finished && aiScorable && canUseAi && typeof realScore !== 'number'
                  ? 'guided-ring-active'
                  : undefined
              }
              style={{
                borderRadius: '16px',
                border:
                  typeof realScore === 'number'
                    ? '1.5px solid #86efac'
                    : step2Finished && aiScorable && canUseAi
                      ? '2px solid #2557ff'
                      : '1.5px solid #e2e8f0',
                padding: '12px',
                backgroundColor: '#ffffff',
                opacity: step2Finished ? 1 : 0.5,
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
              }}
            >
              {step2Finished && aiScorable && canUseAi && typeof realScore !== 'number' && (
                <GuidedPointer
                  label={`Now ${AI_FEATURE_NAMES.en.featureName}`}
                  testId="day-pointer-step-3"
                />
              )}
              <GuidedStepHeader
                stepNumber={3}
                label={`Step 3 · ${AI_FEATURE_NAMES.en.featureName}`}
                done={typeof realScore === 'number' || (step2Finished && !aiScorable)}
                active={step2Finished && aiScorable && canUseAi && typeof realScore !== 'number'}
              />

              {!step2Finished ? (
                <div
                  data-testid="day-step-3-locked-msg"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    fontSize: '13px',
                    fontWeight: 700,
                    color: '#64748b',
                  }}
                >
                  <Lock size={15} />
                  <span>Finish Step 2 first to unlock {AI_FEATURE_NAMES.en.featureName}.</span>
                </div>
              ) : !aiScorable ? (
                <div
                  data-testid="day-ai-not-available"
                  style={{
                    fontSize: '13px',
                    fontWeight: 700,
                    color: '#475569',
                    backgroundColor: '#f8fafc',
                    borderRadius: '10px',
                    padding: '10px 12px',
                    lineHeight: 1.45,
                  }}
                >
                  AI scoring is not available for this move yet. Your day is complete without a score.
                </div>
              ) : !canUseAi ? (
                <div
                  data-testid="day-ai-hidden-card"
                  style={{
                    fontSize: '13px',
                    color: '#475569',
                    backgroundColor: '#f8fafc',
                    borderRadius: '10px',
                    padding: '10px 12px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                  }}
                >
                  <span style={{ fontWeight: 700, color: '#111318' }}>
                    {studentAccess?.hiddenAiRecoveryMessage}
                  </span>
                  {onOpenClubs && (
                    <button
                      type="button"
                      onClick={onOpenClubs}
                      style={{
                        alignSelf: 'flex-start',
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
                </div>
              ) : (
                <>
                  {typeof realScore === 'number' && (
                    <div
                      data-testid="day-real-score"
                      style={{
                        backgroundColor: '#ecfdf5',
                        border: '1px solid #86efac',
                        color: '#15803d',
                        borderRadius: '12px',
                        padding: '10px 12px',
                        fontSize: '14px',
                        fontWeight: 900,
                      }}
                    >
                      Day {day.day} AI score: {realScore} / 100
                    </div>
                  )}
                  <button
                    type="button"
                    data-testid="day-step-3-start-ai-btn"
                    onClick={() => onStartAiForDay?.(day)}
                    style={{
                      minHeight: '46px',
                      borderRadius: '12px',
                      border: 'none',
                      backgroundColor: '#111318',
                      color: '#ffffff',
                      fontSize: '15px',
                      fontWeight: 900,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                    }}
                  >
                    <Camera size={17} />
                    {typeof realScore === 'number'
                      ? `Retry ${AI_FEATURE_NAMES.en.featureName}`
                      : `Start ${AI_FEATURE_NAMES.en.featureName}`}
                  </button>
                </>
              )}
            </div>
          </>
        );
      })()}
    </section>
  );
};
