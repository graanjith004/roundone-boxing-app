import React, { useEffect, useState } from 'react';
import { Droplets, Minus, Plus, Pencil, Check } from 'lucide-react';
import {
  WaterState,
  MIN_WATER_GOAL,
  MAX_WATER_GOAL,
  loadWaterState,
  adjustWaterGlasses,
  setWaterGoal,
  msUntilNextMidnight,
} from '../lib/activity';

interface WaterTrackerCardProps {
  onWaterChange?: (state: WaterState) => void;
}

export const WaterTrackerCard: React.FC<WaterTrackerCardProps> = ({ onWaterChange }) => {
  const [water, setWater] = useState<WaterState>(() => loadWaterState());
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalDraft, setGoalDraft] = useState<string>(() => String(water.goal));

  // Automatically reset at local midnight and when returning to the app on a new day
  useEffect(() => {
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    const syncForToday = () => {
      const latest = loadWaterState();
      setWater((prev) => {
        if (
          prev.date !== latest.date ||
          prev.glasses !== latest.glasses ||
          prev.goal !== latest.goal
        ) {
          onWaterChange?.(latest);
          return latest;
        }
        return prev;
      });
    };

    const scheduleMidnightReset = () => {
      const waitMs = msUntilNextMidnight(new Date()) + 50;
      timeoutId = setTimeout(() => {
        syncForToday();
        scheduleMidnightReset();
      }, waitMs);
    };

    scheduleMidnightReset();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncForToday();
      }
    };
    const handleFocus = () => syncForToday();

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleFocus);

    return () => {
      if (timeoutId !== null) clearTimeout(timeoutId);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleFocus);
    };
  }, [onWaterChange]);

  const handleAdjust = (delta: number) => {
    const next = adjustWaterGlasses(delta);
    setWater(next);
    onWaterChange?.(next);
  };

  const handleStartEditGoal = () => {
    setGoalDraft(String(water.goal));
    setEditingGoal(true);
  };

  const handleSaveGoal = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const parsed = Number.parseInt(goalDraft, 10);
    if (!Number.isNaN(parsed)) {
      const next = setWaterGoal(parsed);
      setWater(next);
      setGoalDraft(String(next.goal));
      onWaterChange?.(next);
    }
    setEditingGoal(false);
  };

  const progress = water.goal > 0 ? Math.min(1, water.glasses / water.goal) : 0;
  const pct = Math.round(progress * 100);
  const goalReached = water.glasses >= water.goal;

  // Simple SVG progress ring geometry
  const size = 76;
  const strokeWidth = 7;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);
  const ringColor = goalReached ? '#34c759' : '#38bdf8';

  return (
    <div
      data-testid="water-tracker-card"
      style={{
        backgroundColor: '#131317',
        border: '1px solid #23232c',
        borderRadius: '14px',
        padding: '16px',
        marginBottom: '16px',
      }}
    >
      {/* Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '8px',
          marginBottom: '12px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Droplets size={18} color="#38bdf8" />
          <span style={{ fontSize: '13px', fontWeight: 800, color: '#e4e4e7', letterSpacing: '0.03em' }}>
            WATER TRACKER
          </span>
        </div>

        <button
          type="button"
          onClick={editingGoal ? () => handleSaveGoal() : handleStartEditGoal}
          data-testid="water-edit-goal-btn"
          aria-label="Edit daily water goal"
          style={{
            minHeight: '32px',
            padding: '4px 10px',
            borderRadius: '8px',
            border: '1px solid #2b3342',
            backgroundColor: '#161b26',
            color: '#93c5fd',
            fontSize: '11px',
            fontWeight: 700,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
          }}
        >
          <Pencil size={12} />
          Goal: {water.goal}
        </button>
      </div>

      {/* Ring + Controls */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
        {/* Progress Ring */}
        <div
          data-testid="water-progress-ring"
          style={{ position: 'relative', width: `${size}px`, height: `${size}px`, flexShrink: 0 }}
        >
          <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke="#1f2533"
              strokeWidth={strokeWidth}
            />
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={ringColor}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
              style={{ transition: 'stroke-dashoffset 0.25s ease, stroke 0.25s ease' }}
            />
          </svg>
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <span
              data-testid="water-count"
              style={{ fontSize: '20px', fontWeight: 900, color: '#fff', lineHeight: 1 }}
            >
              {water.glasses}
            </span>
            <span style={{ fontSize: '10px', fontWeight: 700, color: '#8e8e93', marginTop: '2px' }}>
              / {water.goal}
            </span>
          </div>
        </div>

        {/* Status + +/- Buttons */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: '15px', fontWeight: 800, color: '#fff', marginBottom: '2px' }}>
            {water.glasses} {water.glasses === 1 ? 'glass' : 'glasses'} today
          </div>
          <div style={{ fontSize: '12px', color: goalReached ? '#34c759' : '#9ba1a6', marginBottom: '10px' }}>
            {goalReached
              ? 'Daily goal reached! Resets at midnight.'
              : `${pct}% of daily goal · Resets at midnight`}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <button
              type="button"
              onClick={() => handleAdjust(-1)}
              disabled={water.glasses <= 0}
              data-testid="water-minus"
              aria-label="Remove one glass of water"
              style={{
                flex: 1,
                minHeight: '44px',
                borderRadius: '10px',
                border: '1px solid #2e2e3c',
                backgroundColor: water.glasses <= 0 ? '#111116' : '#1b1b24',
                color: water.glasses <= 0 ? '#52525b' : '#ffffff',
                cursor: water.glasses <= 0 ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 800,
              }}
            >
              <Minus size={18} />
            </button>

            <button
              type="button"
              onClick={() => handleAdjust(1)}
              data-testid="water-plus"
              aria-label="Add one glass of water"
              style={{
                flex: 1,
                minHeight: '44px',
                borderRadius: '10px',
                border: '1px solid #0284c7',
                backgroundColor: '#0c2d42',
                color: '#7dd3fc',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '4px',
                fontSize: '14px',
                fontWeight: 800,
              }}
            >
              <Plus size={18} />
              <span>1 glass</span>
            </button>
          </div>
        </div>
      </div>

      {/* Editable Daily Goal Form */}
      {editingGoal && (
        <form
          onSubmit={handleSaveGoal}
          data-testid="water-goal-editor"
          style={{
            marginTop: '12px',
            paddingTop: '12px',
            borderTop: '1px solid #23232c',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
          }}
        >
          <label
            htmlFor="water-goal-input"
            style={{ fontSize: '12px', fontWeight: 700, color: '#a1a1aa' }}
          >
            Daily goal ({MIN_WATER_GOAL}–{MAX_WATER_GOAL} glasses)
          </label>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <input
              id="water-goal-input"
              data-testid="water-goal-input"
              type="number"
              min={MIN_WATER_GOAL}
              max={MAX_WATER_GOAL}
              value={goalDraft}
              onChange={(e) => setGoalDraft(e.target.value)}
              style={{
                width: '64px',
                minHeight: '38px',
                borderRadius: '8px',
                border: '1px solid #38bdf8',
                backgroundColor: '#0c0c10',
                color: '#fff',
                textAlign: 'center',
                fontSize: '14px',
                fontWeight: 800,
              }}
            />
            <button
              type="submit"
              data-testid="water-goal-save"
              style={{
                minHeight: '38px',
                padding: '0 12px',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: '#38bdf8',
                color: '#082f49',
                fontSize: '12px',
                fontWeight: 800,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
              }}
            >
              <Check size={14} />
              Save
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
