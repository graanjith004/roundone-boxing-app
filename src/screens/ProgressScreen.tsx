import React, { useEffect, useState } from 'react';
import { TrendingUp, AlertOctagon, Calendar, Zap, CheckCircle } from 'lucide-react';
import { WeeklyTrend } from '../types';
import { dataService } from '../data';

export const ProgressScreen: React.FC = () => {
  const [trends, setTrends] = useState<WeeklyTrend[]>([]);

  useEffect(() => {
    dataService.getWeeklyTrends().then(setTrends);
  }, []);

  return (
    <div style={{ padding: '20px 16px 90px 16px', maxWidth: '480px', margin: '0 auto' }}>
      {/* Header */}
      <div style={{ marginBottom: '20px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
          <TrendingUp size={20} color="#ff3b30" />
          <h1 style={{ fontSize: '24px', fontWeight: 800, margin: 0 }}>8-WEEK PROGRESSION</h1>
        </div>
        <p style={{ margin: 0, fontSize: '13px', color: '#8e8e93' }}>
          Tracking form score, punch volume, and fault discipline over time
        </p>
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
