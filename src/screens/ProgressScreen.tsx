import React, { useEffect, useState } from 'react';
import { TrendingUp, AlertOctagon, Calendar, Zap, CheckCircle, Clock, Droplets } from 'lucide-react';
import { WeeklyTrend } from '../types';
import { dataService } from '../data';
import {
  DailyActivityPoint,
  getLast7DaysActivity,
  msUntilNextMidnight,
} from '../lib/activity';

export const ProgressScreen: React.FC = () => {
  const [trends, setTrends] = useState<WeeklyTrend[]>([]);
  const [last7Days, setLast7Days] = useState<DailyActivityPoint[]>(() => getLast7DaysActivity());

  useEffect(() => {
    dataService.getWeeklyTrends().then(setTrends);
  }, []);

  useEffect(() => {
    const refresh = () => setLast7Days(getLast7DaysActivity());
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
  const maxMinutes = Math.max(10, ...last7Days.map((d) => d.minutes));
  const waterGoal = last7Days[last7Days.length - 1]?.waterGoal ?? 8;
  const maxWater = Math.max(waterGoal, ...last7Days.map((d) => d.waterGlasses));
  const total7DayWater = last7Days.reduce((acc, d) => acc + d.waterGlasses, 0);
  const goalLinePercent = Math.min(100, Math.round((waterGoal / maxWater) * 100));

  return (
    <div style={{ padding: '20px 16px 90px 16px', maxWidth: '480px', margin: '0 auto' }}>
      {/* Header */}
      <div style={{ marginBottom: '20px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
          <TrendingUp size={20} color="#ff3b30" />
          <h1 style={{ fontSize: '24px', fontWeight: 800, margin: 0 }}>PROGRESS</h1>
        </div>
        <p style={{ margin: 0, fontSize: '13px', color: '#8e8e93' }}>
          Last 7 days on this device &amp; 8-week boxing progression
        </p>
      </div>

      {/* Last 7 Days: Training Minutes Bar Chart */}
      <div
        data-testid="last-7-days-minutes-chart"
        style={{
          backgroundColor: '#131317',
          border: '1px solid #23232c',
          borderRadius: '14px',
          padding: '16px',
          marginBottom: '16px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Clock size={15} color="#ff9500" />
            <span style={{ fontSize: '13px', fontWeight: 800, color: '#e4e4e7' }}>LAST 7 DAYS &middot; MINUTES</span>
          </div>
          <span style={{ fontSize: '12px', color: '#ff9500', fontWeight: 700 }}>{total7DayMinutes} min total</span>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            height: '126px',
            paddingTop: '18px',
            borderBottom: '1px solid #23232c',
            marginBottom: '8px',
            gap: '6px',
          }}
        >
          {last7Days.map((day) => {
            const barPx = day.minutes > 0 ? Math.max(10, Math.round((day.minutes / maxMinutes) * 90)) : 4;
            return (
              <div
                key={day.date}
                data-testid={`minutes-bar-${day.date}`}
                style={{
                  flex: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'flex-end',
                  height: '100%',
                }}
              >
                <span
                  style={{
                    fontSize: '10px',
                    color: day.minutes > 0 ? '#e4e4e7' : '#52525b',
                    fontWeight: 700,
                    marginBottom: '4px',
                  }}
                >
                  {day.minutes}
                </span>
                <div
                  style={{
                    width: '72%',
                    maxWidth: '30px',
                    height: `${barPx}px`,
                    background:
                      day.minutes > 0
                        ? day.isToday
                          ? 'linear-gradient(180deg, #ff9500 0%, #ff3b30 100%)'
                          : 'linear-gradient(180deg, #fb923c 0%, #c2410c 100%)'
                        : '#23232c',
                    borderRadius: '4px 4px 0 0',
                    transition: 'height 0.25s ease',
                  }}
                />
              </div>
            );
          })}
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '6px' }}>
          {last7Days.map((day) => (
            <div
              key={day.date}
              style={{
                flex: 1,
                textAlign: 'center',
                fontSize: '10px',
                color: day.isToday ? '#fff' : '#71717a',
                fontWeight: day.isToday ? 800 : 600,
              }}
            >
              {day.dayLabel}
            </div>
          ))}
        </div>

        {total7DayMinutes === 0 && (
          <p style={{ margin: '10px 0 0 0', fontSize: '11px', color: '#8e8e93' }}>
            Finish a round to track daily training minutes here.
          </p>
        )}
      </div>

      {/* Last 7 Days: Water Per Day Chart */}
      <div
        data-testid="last-7-days-water-chart"
        style={{
          backgroundColor: '#131317',
          border: '1px solid #23232c',
          borderRadius: '14px',
          padding: '16px',
          marginBottom: '20px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Droplets size={15} color="#38bdf8" />
            <span style={{ fontSize: '13px', fontWeight: 800, color: '#e4e4e7' }}>LAST 7 DAYS &middot; WATER</span>
          </div>
          <span style={{ fontSize: '12px', color: '#38bdf8', fontWeight: 700 }}>
            {total7DayWater} {total7DayWater === 1 ? 'glass' : 'glasses'} &middot; Goal {waterGoal}/d
          </span>
        </div>

        <div
          style={{
            position: 'relative',
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            height: '126px',
            paddingTop: '18px',
            borderBottom: '1px solid #23232c',
            marginBottom: '8px',
            gap: '6px',
          }}
        >
          {/* Daily Goal Reference Line */}
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: `${Math.round((goalLinePercent / 100) * 90)}px`,
              borderTop: '1px dashed rgba(56, 189, 248, 0.35)',
              pointerEvents: 'none',
            }}
          />

          {last7Days.map((day) => {
            const barPx = day.waterGlasses > 0 ? Math.max(10, Math.round((day.waterGlasses / maxWater) * 90)) : 4;
            const metGoal = day.waterGlasses >= day.waterGoal;
            return (
              <div
                key={day.date}
                data-testid={`water-bar-${day.date}`}
                style={{
                  flex: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'flex-end',
                  height: '100%',
                  position: 'relative',
                  zIndex: 1,
                }}
              >
                <span
                  style={{
                    fontSize: '10px',
                    color: metGoal ? '#34c759' : day.waterGlasses > 0 ? '#7dd3fc' : '#52525b',
                    fontWeight: 700,
                    marginBottom: '4px',
                  }}
                >
                  {day.waterGlasses}
                </span>
                <div
                  style={{
                    width: '72%',
                    maxWidth: '30px',
                    height: `${barPx}px`,
                    background:
                      day.waterGlasses > 0
                        ? metGoal
                          ? 'linear-gradient(180deg, #34c759 0%, #166534 100%)'
                          : 'linear-gradient(180deg, #38bdf8 0%, #0369a1 100%)'
                        : '#23232c',
                    borderRadius: '4px 4px 0 0',
                    transition: 'height 0.25s ease',
                  }}
                />
              </div>
            );
          })}
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '6px' }}>
          {last7Days.map((day) => (
            <div
              key={day.date}
              style={{
                flex: 1,
                textAlign: 'center',
                fontSize: '10px',
                color: day.isToday ? '#fff' : '#71717a',
                fontWeight: day.isToday ? 800 : 600,
              }}
            >
              {day.dayLabel}
            </div>
          ))}
        </div>
      </div>

      {/* Weakest Part Warning Card */}
      <div
        style={{
          backgroundColor: '#201314',
          border: '1px solid #4a1f21',
          borderRadius: '14px',
          padding: '16px',
          marginBottom: '20px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
          <AlertOctagon size={18} color="#ff453a" />
          <span style={{ fontSize: '13px', fontWeight: 800, color: '#ff453a', letterSpacing: '0.04em' }}>
            CRITICAL AREA: WEAKEST FORM ELEMENT
          </span>
        </div>
        <div style={{ fontSize: '16px', fontWeight: 700, color: '#fff', marginBottom: '4px' }}>
          Guard Discipline (Drops on combination punches)
        </div>
        <p style={{ fontSize: '12px', color: '#ffb3b0', margin: '0 0 10px 0', lineHeight: 1.4 }}>
          Detected in 42% of rounds. The lead hand consistently drops 6 inches below eye line when throwing rear hooks.
        </p>
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            backgroundColor: '#2d1416',
            padding: '4px 10px',
            borderRadius: '6px',
            fontSize: '11px',
            fontWeight: 700,
            color: '#ff9500',
          }}
        >
          <Zap size={13} /> Recommended: Tennis Ball Guard Drills
        </div>
      </div>

      {/* 8-Week Score Trend Visual Chart */}
      <div
        style={{
          backgroundColor: '#131317',
          border: '1px solid #23232c',
          borderRadius: '14px',
          padding: '18px 16px',
          marginBottom: '20px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <span style={{ fontSize: '13px', fontWeight: 800, color: '#a1a1aa' }}>AVG SCORE PER WEEK</span>
          <span style={{ fontSize: '12px', color: '#34c759', fontWeight: 700 }}>+21 pts since W1</span>
        </div>

        {/* Bar chart representation */}
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            height: '140px',
            paddingTop: '20px',
            borderBottom: '1px solid #23232c',
            marginBottom: '8px',
          }}
        >
          {trends.map((t) => {
            const heightPercent = Math.max(20, (t.avg_score / 100) * 100);
            return (
              <div
                key={t.week}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  width: '10%',
                }}
              >
                <span style={{ fontSize: '10px', color: '#9ba1a6', fontWeight: 700, marginBottom: '4px' }}>
                  {t.avg_score}
                </span>
                <div
                  style={{
                    width: '100%',
                    height: `${heightPercent}px`,
                    background: t.avg_score >= 80 ? 'linear-gradient(180deg, #34c759 0%, #1c542c 100%)' : 'linear-gradient(180deg, #ff9500 0%, #ff3b30 100%)',
                    borderRadius: '4px 4px 0 0',
                  }}
                />
              </div>
            );
          })}
        </div>

        {/* Labels */}
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          {trends.map((t) => (
            <div key={t.week} style={{ width: '10%', textAlign: 'center', fontSize: '10px', color: '#71717a', fontWeight: 600 }}>
              {t.week}
            </div>
          ))}
        </div>
      </div>

      {/* Aggregate Stats Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
        <div style={{ backgroundColor: '#131317', border: '1px solid #23232c', borderRadius: '12px', padding: '14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#a1a1aa', fontSize: '12px', marginBottom: '4px' }}>
            <Calendar size={14} /> Total Rounds
          </div>
          <div style={{ fontSize: '24px', fontWeight: 900, color: '#fff' }}>64</div>
          <div style={{ fontSize: '11px', color: '#34c759', fontWeight: 600 }}>100% completed</div>
        </div>

        <div style={{ backgroundColor: '#131317', border: '1px solid #23232c', borderRadius: '12px', padding: '14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#a1a1aa', fontSize: '12px', marginBottom: '4px' }}>
            <CheckCircle size={14} /> Sparring Readiness
          </div>
          <div style={{ fontSize: '24px', fontWeight: 900, color: '#ffb800' }}>82%</div>
          <div style={{ fontSize: '11px', color: '#9ba1a6', fontWeight: 600 }}>Estimated: 2 weeks</div>
        </div>
      </div>
    </div>
  );
};
