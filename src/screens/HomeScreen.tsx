import React from 'react';
import { Flame, Play, ShieldAlert, Award, Sparkles, Camera, Sun, Smartphone, X, CalendarDays, Clock, Activity, Timer, Crown } from 'lucide-react';
import { RoundReview } from '../types';
import { Language, UI_COPY } from '../lib/i18n';
import { ActivitySummary, loadActivitySummary } from '../lib/activity';
import { WaterTrackerCard } from '../components/WaterTrackerCard';
import { VoiceCoachSetting } from '../components/VoiceCoachSetting';
import { VoiceCoach, audioQueue, loadVoiceCoach, saveVoiceCoach } from '../lib/audioQueue';
import { PlanStatus } from '../lib/plan';

interface HomeScreenProps {
  lastRound: RoundReview;
  language?: Language;
  voiceCoach?: VoiceCoach;
  onChangeVoiceCoach?: (voice: VoiceCoach) => void;
  planStatus?: PlanStatus;
  onStartRound: (demoMode: boolean) => void;
  onStartDay1?: () => void;
  onViewSummary: () => void;
  onOpenPlans?: () => void;
}

const HELP_SEEN_KEY = 'roundone_camera_help_seen';

function hasSeenHelp(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage?.getItem(HELP_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  lastRound,
  language = 'en',
  voiceCoach,
  onChangeVoiceCoach,
  planStatus,
  onStartRound,
  onStartDay1,
  onViewSummary,
  onOpenPlans,
}) => {
  const t = UI_COPY[language];
  const [demoMode, setDemoMode] = React.useState(false);
  const [localVoiceCoach, setLocalVoiceCoach] = React.useState<VoiceCoach>(() => voiceCoach ?? loadVoiceCoach());
  const activeVoiceCoach: VoiceCoach = voiceCoach ?? localVoiceCoach;
  const handleVoiceCoachChange = (next: VoiceCoach) => {
    setLocalVoiceCoach(next);
    saveVoiceCoach(next);
    audioQueue.setVoice(next);
    onChangeVoiceCoach?.(next);
  };
  const [showCameraHelp, setShowCameraHelp] = React.useState(() => !hasSeenHelp());
  const [activity, setActivity] = React.useState<ActivitySummary>(() => loadActivitySummary());

  React.useEffect(() => {
    const refresh = () => setActivity(loadActivitySummary());
    refresh();
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, []);

  const dismissCameraHelp = () => {
    setShowCameraHelp(false);
    try {
      window.localStorage?.setItem(HELP_SEEN_KEY, '1');
    } catch {
      // ignore storage errors
    }
  };

  return (
    <div style={{ padding: '12px 16px 96px 16px', maxWidth: '480px', margin: '0 auto' }}>
      {/* Brand Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px', gap: '8px' }}>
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
            On-Device Pose Coaching &bull; Video Stays on Phone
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

      {/* AI Coach Trial / Plan Banner */}
      {planStatus && onOpenPlans && (
      <button
        type="button"
        onClick={onOpenPlans}
        data-testid="home-trial-banner"
        style={{
          width: '100%',
          minHeight: '44px',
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
          padding: '10px 12px',
          marginBottom: '14px',
          cursor: 'pointer',
          textAlign: 'left',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
          <Crown
            size={16}
            color={planStatus.isPro ? '#34c759' : planStatus.daysLeft > 0 ? '#ffb800' : '#ff453a'}
            style={{ flexShrink: 0 }}
          />
          <span
            style={{
              fontSize: '13px',
              fontWeight: 800,
              color: planStatus.isPro ? '#34c759' : planStatus.daysLeft > 0 ? '#ffd166' : '#ff9995',
            }}
          >
            {planStatus.isPro
              ? 'AI Coach Pro · Active'
              : planStatus.daysLeft > 0
                ? `AI Coach trial: ${planStatus.daysLeft} days left`
                : 'AI Coach trial: 0 days left'}
          </span>
        </div>
        <span
          style={{
            fontSize: '12px',
            fontWeight: 800,
            color: '#fff',
            whiteSpace: 'nowrap',
            flexShrink: 0,
          }}
        >
          {planStatus.isPro ? 'Plans →' : planStatus.daysLeft > 0 ? 'Plans →' : 'Upgrade →'}
        </span>
      </button>
      )}

      {/* Hero CTA Card */}
      <div
        style={{
          background: 'linear-gradient(145deg, #18181f 0%, #111115 100%)',
          borderRadius: '16px',
          padding: '22px 18px',
          border: '1px solid #282834',
          marginBottom: '16px',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        <div style={{ position: 'absolute', top: -12, right: -8, opacity: 0.06, fontSize: '110px', fontWeight: 900, userSelect: 'none', pointerEvents: 'none' }}>
          BOX
        </div>

        <h2 style={{ fontSize: '28px', fontWeight: 900, margin: '0 0 10px 0', lineHeight: 1.12, letterSpacing: '-0.02em' }}>
          {t.headline}
        </h2>
        <p style={{ fontSize: '14px', color: '#a1a1aa', margin: '0 0 18px 0', lineHeight: 1.45 }}>
          {t.subtitle}
        </p>

        {/* Three-step strip: Stand back, Calibrate, Box */}
        <div
          data-testid="three-step-strip"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: '8px',
            marginBottom: '18px',
          }}
        >
          {[
            { step: '1', label: t.step1, sub: t.step1Sub },
            { step: '2', label: t.step2, sub: t.step2Sub },
            { step: '3', label: t.step3, sub: t.step3Sub },
          ].map((item) => (
            <div
              key={item.step}
              style={{
                backgroundColor: '#13131b',
                border: '1px solid #262634',
                borderRadius: '10px',
                padding: '10px 8px',
                textAlign: 'center',
              }}
            >
              <div style={{ fontSize: '11px', fontWeight: 900, color: '#ff3b30', marginBottom: '2px' }}>
                STEP {item.step}
              </div>
              <div style={{ fontSize: '13px', fontWeight: 800, color: '#fff' }}>{item.label}</div>
              <div style={{ fontSize: '11px', color: '#8e8e93', marginTop: '2px' }}>{item.sub}</div>
            </div>
          ))}
        </div>

        {/* Big Primary CTA */}
        <button
          onClick={() => onStartRound(demoMode)}
          className="touch-target"
          data-testid="start-round-cta"
          style={{
            width: '100%',
            minHeight: '54px',
            backgroundColor: '#ff3b30',
            color: '#fff',
            border: 'none',
            borderRadius: '12px',
            fontSize: '18px',
            fontWeight: 900,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '10px',
            boxShadow: '0 4px 20px rgba(255, 59, 48, 0.4)',
            marginBottom: '12px',
          }}
        >
          <Play size={20} fill="#fff" />
          {t.startRound}
        </button>

        {onStartDay1 && (
          <button
            onClick={onStartDay1}
            className="touch-target"
            data-testid="home-start-day1-cta"
            style={{
              width: '100%',
              minHeight: '48px',
              backgroundColor: '#1b1b26',
              color: '#fff',
              border: '1px solid #353548',
              borderRadius: '12px',
              fontSize: '15px',
              fontWeight: 800,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              marginBottom: '12px',
            }}
          >
            <Timer size={18} color="#ff9500" />
            Start Day 1 Guided Workout (13 min)
          </button>
        )}

        {/* Demo Mode Toggle */}
        <label
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: '#14141a',
            border: '1px solid #282834',
            padding: '10px 14px',
            borderRadius: '10px',
            minHeight: '44px',
            cursor: 'pointer',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Sparkles size={16} color="#ffb800" />
            <span style={{ fontSize: '13px', fontWeight: 600 }}>{t.demoToggle}</span>
          </div>
          <input
            type="checkbox"
            checked={demoMode}
            onChange={(e) => setDemoMode(e.target.checked)}
            style={{ width: '20px', height: '20px', accentColor: '#ff3b30', cursor: 'pointer' }}
          />
        </label>
      </div>

      {/* Voice Coach Setting (Female / Male + Play sample) */}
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
          padding: '16px',
          marginBottom: '16px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Activity size={17} color="#ff3b30" />
            <span style={{ fontSize: '13px', fontWeight: 800, color: '#e4e4e7', letterSpacing: '0.03em' }}>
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
            {activity.currentStreak > 0
              ? `${activity.currentStreak}-day streak`
              : '0-day streak'}
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
          <div
            style={{
              backgroundColor: '#181820',
              border: '1px solid #262634',
              borderRadius: '10px',
              padding: '10px 12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '11px', color: '#8e8e93', fontWeight: 700 }}>
              <CalendarDays size={13} color="#ff9500" />
              Days Trained
            </div>
            <div data-testid="stat-days-trained" style={{ fontSize: '24px', fontWeight: 900, color: '#fff', marginTop: '4px', lineHeight: 1.1 }}>
              {activity.daysTrained}
            </div>
            <div style={{ fontSize: '11px', color: '#ff9500', fontWeight: 600, marginTop: '2px' }}>
              Streak: {activity.currentStreak} {activity.currentStreak === 1 ? 'day' : 'days'}
            </div>
          </div>

          <div
            style={{
              backgroundColor: '#181820',
              border: '1px solid #262634',
              borderRadius: '10px',
              padding: '10px 12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '11px', color: '#8e8e93', fontWeight: 700 }}>
              <Award size={13} color="#ff3b30" />
              Total Workouts
            </div>
            <div data-testid="stat-total-workouts" style={{ fontSize: '24px', fontWeight: 900, color: '#fff', marginTop: '4px', lineHeight: 1.1 }}>
              {activity.totalWorkouts}
            </div>
            <div style={{ fontSize: '11px', color: '#8e8e93', fontWeight: 600, marginTop: '2px' }}>
              Saved on device
            </div>
          </div>

          <div
            style={{
              backgroundColor: '#181820',
              border: '1px solid #262634',
              borderRadius: '10px',
              padding: '10px 12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '11px', color: '#8e8e93', fontWeight: 700 }}>
              <Clock size={13} color="#34c759" />
              Total Minutes
            </div>
            <div data-testid="stat-total-minutes" style={{ fontSize: '24px', fontWeight: 900, color: '#fff', marginTop: '4px', lineHeight: 1.1 }}>
              {activity.totalMinutes}
            </div>
            <div style={{ fontSize: '11px', color: '#8e8e93', fontWeight: 600, marginTop: '2px' }}>
              All time
            </div>
          </div>

          <div
            style={{
              backgroundColor: '#181820',
              border: '1px solid #262634',
              borderRadius: '10px',
              padding: '10px 12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '11px', color: '#8e8e93', fontWeight: 700 }}>
              <Clock size={13} color="#38bdf8" />
              This Week
            </div>
            <div data-testid="stat-week-minutes" style={{ fontSize: '24px', fontWeight: 900, color: '#38bdf8', marginTop: '4px', lineHeight: 1.1 }}>
              {activity.thisWeekMinutes} <span style={{ fontSize: '13px', fontWeight: 700, color: '#8e8e93' }}>min</span>
            </div>
            <div style={{ fontSize: '11px', color: '#8e8e93', fontWeight: 600, marginTop: '2px' }}>
              Mon–Sun
            </div>
          </div>
        </div>
      </div>

      {/* Daily Water Tracker Card */}
      <WaterTrackerCard />

      {/* First-Run Camera Help Card */}
      {showCameraHelp ? (
        <div
          data-testid="camera-help-card"
          style={{
            backgroundColor: '#12151f',
            border: '1px solid #2a3450',
            borderRadius: '14px',
            padding: '14px',
            marginBottom: '16px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Camera size={16} color="#5e9eff" />
              <span style={{ fontSize: '13px', fontWeight: 800, color: '#e4e4e7' }}>QUICK CAMERA SETUP</span>
            </div>
            <button
              onClick={dismissCameraHelp}
              aria-label="Dismiss camera help"
              style={{
                minWidth: '36px',
                minHeight: '36px',
                background: 'none',
                border: 'none',
                color: '#8e8e93',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <X size={16} />
            </button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontSize: '12px', color: '#d1d1d6' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Smartphone size={14} color="#ff9500" style={{ flexShrink: 0 }} />
              <span>Phone at chest height</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Camera size={14} color="#34c759" style={{ flexShrink: 0 }} />
              <span>Stand 2 to 3 m away</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <ShieldAlert size={14} color="#ff3b30" style={{ flexShrink: 0 }} />
              <span>Full upper body visible</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Sun size={14} color="#ffcc00" style={{ flexShrink: 0 }} />
              <span>Good, even lighting</span>
            </div>
          </div>
        </div>
      ) : (
        <div style={{ textAlign: 'right', marginBottom: '12px' }}>
          <button
            onClick={() => setShowCameraHelp(true)}
            style={{
              background: 'none',
              border: 'none',
              color: '#8e8e93',
              fontSize: '12px',
              textDecoration: 'underline',
              cursor: 'pointer',
              minHeight: '36px',
            }}
          >
            Show camera setup tips
          </button>
        </div>
      )}

      {/* Last Round Summary Teaser */}
      <div
        onClick={onViewSummary}
        style={{
          backgroundColor: '#131317',
          border: '1px solid #23232a',
          borderRadius: '14px',
          padding: '16px',
          cursor: 'pointer',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Award size={18} color="#ff3b30" />
            <span style={{ fontSize: '13px', fontWeight: 700, color: '#e4e4e7' }}>LAST ROUND SCORE</span>
          </div>
          <span style={{ fontSize: '12px', color: '#a1a1aa' }}>Tap for summary &rarr;</span>
        </div>

        <div style={{ display: 'flex', alignItems: 'baseline', gap: '10px' }}>
          <span style={{ fontSize: '48px', fontWeight: 900, color: '#fff', lineHeight: 1 }}>
            {lastRound.total_score}
          </span>
          <span style={{ fontSize: '18px', color: '#71717a', fontWeight: 600 }}>/ 100</span>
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
              marginTop: '12px',
              padding: '10px 12px',
              backgroundColor: '#1f1516',
              border: '1px solid #3d1b1c',
              borderRadius: '8px',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
            }}
          >
            <ShieldAlert size={16} color="#ff453a" style={{ flexShrink: 0 }} />
            <span style={{ fontSize: '12px', color: '#ff9995', fontWeight: 500 }}>
              Top Fix: <strong>{lastRound.top_fixes[0].title}</strong>
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
