import React, { useEffect, useState } from 'react';
import { TrendingUp, AlertOctagon, Zap, Clock, Trophy, ArrowUpRight } from 'lucide-react';
import { WeeklyTrend } from '../types';
import { dataService } from '../data';
import {
  DailyActivityPoint,
  WorkoutRecord,
  getLast7DaysActivity,
  loadWorkouts,
  msUntilNextMidnight,
} from '../lib/activity';
import { AttemptProgressSummary, getAttemptProgressSummary } from '../live/attemptHistory';

interface ProgressScreenProps {
  onViewSummary?: () => void;
}

export const ProgressScreen: React.FC<ProgressScreenProps> = ({ onViewSummary }) => {
  const [trends, setTrends] = useState<WeeklyTrend[]>([]);
  const [last7Days, setLast7Days] = useState<DailyActivityPoint[]>(() => getLast7DaysActivity());
  const [workouts, setWorkouts] = useState<WorkoutRecord[]>(() => loadWorkouts());
  const [jabProgress, setJabProgress] = useState<AttemptProgressSummary>(() => getAttemptProgressSummary('jab'));

  useEffect(() => {
    dataService.getWeeklyTrends().then(setTrends);
  }, []);

  useEffect(() => {
    const refresh = () => {
      setLast7Days(getLast7DaysActivity());
      setWorkouts(loadWorkouts());
      setJabProgress(getAttemptProgressSummary('jab'));
    };
    refresh();

    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    const scheduleMidnight = () => {
      timeoutId = setTimeout(() => {
        refresh();
        scheduleMidnight();
      }, msUntilNextMidnight(new Date()) + 50);
    };
    scheduleMidnight();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      if (timeoutId !== null) clearTimeout(timeoutId);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  const total7DayMinutes = Math.round(last7Days.reduce((acc, d) => acc + d.minutes, 0) * 10) / 10;
  const maxMinutes = Math.max(15, ...last7Days.map((d) => d.minutes));

  // Build smooth SVG polyline coordinates for reference-style Workout History curve
  const chartW = 280;
  const chartH = 88;
  const pointsList = last7Days.map((d, idx) => {
    const x = last7Days.length > 1 ? Math.round((idx / (last7Days.length - 1)) * (chartW - 20) + 10) : chartW / 2;
    const y = Math.round(chartH - 12 - (d.minutes / maxMinutes) * (chartH - 26));
    return { x, y, minutes: d.minutes, label: d.isToday ? 'Now' : d.dayLabel.slice(0, 1), isToday: d.isToday, date: d.date };
  });
  const polylinePts = pointsList.map((p) => `${p.x},${p.y}`).join(' ');
  const peakPoint = pointsList.reduce((best, p) => (p.minutes >= best.minutes ? p : best), pointsList[pointsList.length - 1]);

  const recentWorkouts = [...workouts].reverse().slice(0, 6);

  return (
    <div style={{ padding: '12px 18px 104px 18px', maxWidth: '480px', margin: '0 auto' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', marginBottom: '16px' }}>
        <div>
          <span style={{ fontSize: '12px', fontWeight: 700, color: '#64748b' }}>Performance</span>
          <h1 style={{ fontSize: '23px', fontWeight: 900, margin: '2px 0 0 0', color: '#111318', letterSpacing: '-0.02em' }}>
            WORKOUT HISTORY
          </h1>
        </div>
        {onViewSummary && (
          <button
            type="button"
            onClick={onViewSummary}
            data-testid="progress-view-summary-btn"
            style={{
              minHeight: '34px',
              padding: '5px 12px',
              borderRadius: '999px',
              border: 'none',
              backgroundColor: '#111318',
              color: '#ffffff',
              fontSize: '11px',
              fontWeight: 800,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            Last Round →
          </button>
        )}
      </div>

      {/* Reference-Style Smooth Line Chart Card */}
      <div
        data-testid="last-7-days-minutes-chart"
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #eceff5',
          borderRadius: '22px',
          padding: '18px',
          marginBottom: '14px',
          boxShadow: '0 10px 26px rgba(15, 23, 42, 0.05)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', gap: '8px' }}>
          <div>
            <div style={{ fontSize: '11px', fontWeight: 700, color: '#8a94a6' }}>Last 7 Days</div>
            <div style={{ fontSize: '22px', fontWeight: 900, color: '#111318' }}>{total7DayMinutes} min</div>
          </div>
          <span
            style={{
              backgroundColor: '#111318',
              color: '#ffffff',
              borderRadius: '999px',
              padding: '5px 12px',
              fontSize: '11px',
              fontWeight: 800,
            }}
          >
            This Week
          </span>
        </div>

        <svg
          viewBox={`0 0 ${chartW} ${chartH}`}
          style={{ width: '100%', height: '98px', overflow: 'visible', display: 'block', marginBottom: '6px' }}
          aria-label="7-day training minutes chart"
        >
          <line x1="10" y1={chartH - 12} x2={chartW - 10} y2={chartH - 12} stroke="#eef2f6" strokeWidth="1.5" />
          <polyline
            fill="none"
            stroke="#2557ff"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={polylinePts}
          />
          {pointsList.map((p) => (
            <circle
              key={p.date}
              cx={p.x}
              cy={p.y}
              r={p.date === peakPoint.date ? 5 : 3}
              fill={p.date === peakPoint.date ? '#2557ff' : '#ffffff'}
              stroke="#2557ff"
              strokeWidth="2"
            />
          ))}
        </svg>

        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0 6px' }}>
          {pointsList.map((p) => (
            <span
              key={`${p.date}-x`}
              data-testid={`minutes-bar-${p.date}`}
              style={{
                fontSize: '10px',
                fontWeight: p.isToday ? 800 : 600,
                color: p.isToday ? '#2557ff' : '#94a3b8',
              }}
            >
              {p.label}
            </span>
          ))}
        </div>
      </div>

      {/* Reference-Style Latest Workouts White Rows */}
      <section style={{ marginBottom: '16px' }}>
        <div style={{ fontSize: '13px', fontWeight: 900, color: '#111318', marginBottom: '10px', paddingLeft: '2px' }}>
          Latest Workouts
        </div>

        {recentWorkouts.length === 0 ? (
          <div
            style={{
              backgroundColor: '#ffffff',
              border: '1px solid #eceff5',
              borderRadius: '18px',
              padding: '16px',
              fontSize: '12px',
              color: '#64748b',
              boxShadow: '0 6px 16px rgba(15, 23, 42, 0.04)',
            }}
          >
            Finish a guided round or club training video to log your workout history here.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {recentWorkouts.map((w) => (
              <div
                key={w.id}
                style={{
                  backgroundColor: '#ffffff',
                  border: '1px solid #eceff5',
                  borderRadius: '16px',
                  padding: '12px 14px',
                  boxShadow: '0 6px 16px rgba(15, 23, 42, 0.04)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '10px',
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '13px', fontWeight: 800, color: '#111318', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {w.title ?? 'Boxing Session'}
                  </div>
                  <div style={{ fontSize: '11px', color: '#8a94a6', marginTop: '2px' }}>{w.date}</div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '12px', fontWeight: 700, color: '#475569' }}>
                    <Clock size={12} color="#94a3b8" /> {w.minutes}m
                  </span>
                  <span style={{ fontSize: '13px', fontWeight: 900, color: '#2557ff' }}>
                    {w.avgFormScore ?? `${w.segmentsDone} seg`}
                  </span>
                  <ArrowUpRight size={14} color="#16a34a" />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Jab Technique Attempts */}
      <div
        data-testid="jab-progress-card"
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #eceff5',
          borderRadius: '20px',
          padding: '16px',
          marginBottom: '14px',
          boxShadow: '0 6px 18px rgba(15, 23, 42, 0.04)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Trophy size={15} color="#f59e0b" />
            <span style={{ fontSize: '13px', fontWeight: 900, color: '#111318' }}>Jab Technique Attempts</span>
          </div>
          {jabProgress.personalBest && (
            <span style={{ fontSize: '12px', color: '#16a34a', fontWeight: 800 }}>
              Best: {jabProgress.personalBest.score}/100
            </span>
          )}
        </div>

        {jabProgress.totalAttempts === 0 ? (
          <p style={{ margin: 0, fontSize: '12px', color: '#64748b', lineHeight: 1.45 }}>
            No evaluated Jab attempts yet on this device. Open Train → Live AI Box to track real form scores.
          </p>
        ) : (
          <div style={{ display: 'flex', gap: '6px', overflowX: 'auto' }}>
            {jabProgress.attempts.slice(-6).map((att) => (
              <div
                key={att.id}
                style={{
                  flex: '1 1 54px',
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '12px',
                  padding: '8px 4px',
                  textAlign: 'center',
                }}
              >
                <div style={{ fontSize: '10px', color: '#8a94a6', fontWeight: 700 }}>#{att.attemptNumber}</div>
                <div style={{ fontSize: '16px', fontWeight: 900, color: '#2557ff' }}>{att.score}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 8-Week Progression */}
      {trends.length > 0 && (
        <div
          style={{
            backgroundColor: '#ffffff',
            border: '1px solid #eceff5',
            borderRadius: '20px',
            padding: '16px',
            marginBottom: '14px',
            boxShadow: '0 6px 18px rgba(15, 23, 42, 0.04)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '13px', fontWeight: 900, color: '#111318' }}>
              <TrendingUp size={15} color="#2557ff" /> 8-Week Score Trend
            </span>
            <span style={{ fontSize: '11px', color: '#16a34a', fontWeight: 800 }}>+21 pts</span>
          </div>

          <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', height: '106px', gap: '6px', marginBottom: '6px' }}>
            {trends.map((t, idx) => {
              const barH = Math.max(18, Math.round((t.avg_score / 100) * 84));
              const isLatest = idx === trends.length - 1;
              return (
                <div key={t.week} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', height: '100%' }}>
                  <span style={{ fontSize: '10px', color: isLatest ? '#2557ff' : '#8a94a6', fontWeight: 800, marginBottom: '4px' }}>
                    {t.avg_score}
                  </span>
                  <div
                    style={{
                      width: '10px',
                      height: `${barH}px`,
                      borderRadius: '999px',
                      backgroundColor: isLatest ? '#2557ff' : '#cbd5e1',
                    }}
                  />
                </div>
              );
            })}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '6px' }}>
            {trends.map((t) => (
              <div key={`${t.week}-lbl`} style={{ flex: 1, textAlign: 'center', fontSize: '10px', color: '#94a3b8', fontWeight: 700 }}>
                {t.week}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Focus Area Hint */}
      <div
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #fed7aa',
          borderRadius: '18px',
          padding: '14px',
          boxShadow: '0 6px 16px rgba(15, 23, 42, 0.04)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px' }}>
          <AlertOctagon size={15} color="#ea580c" />
          <span style={{ fontSize: '11px', fontWeight: 800, color: '#ea580c', letterSpacing: '0.03em' }}>
            KEY FOCUS AREA
          </span>
        </div>
        <div style={{ fontSize: '14px', fontWeight: 800, color: '#111318', marginBottom: '4px' }}>
          Guard Discipline on Combinations
        </div>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '11px', fontWeight: 700, color: '#2557ff' }}>
          <Zap size={12} fill="#2557ff" /> Recommended: High Guard Return Drills
        </div>
      </div>
    </div>
  );
};
