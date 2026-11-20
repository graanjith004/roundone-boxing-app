import React from 'react';
import { Award, Zap, Repeat, ShieldCheck, HeartHandshake, ArrowRight } from 'lucide-react';
import { RoundReview } from '../types';
import { FormBars } from '../components/FormBars';
import { DrillDemo } from '../components/DrillDemo';
import { REFERENCE_LABEL } from '../live/reference';
import { GEMINI_STATIC_NOTICE } from '../data/mode';

interface RoundSummaryScreenProps {
  review: RoundReview;
  onStartNextRound: () => void;
  onViewProgress: () => void;
}

export const RoundSummaryScreen: React.FC<RoundSummaryScreenProps> = ({
  review,
  onStartNextRound,
  onViewProgress,
}) => {
  const parts = review.parts;

  const scoreBars = [
    { label: 'Guard Discipline', value: parts.guard, max: 20, color: '#ff3b30' },
    { label: 'Stance Stability', value: parts.stance, max: 20, color: '#ff9500' },
    { label: 'Punch Technique', value: parts.technique, max: 20, color: '#ffcc00' },
    { label: 'Footwork & Balance', value: parts.footwork, max: 20, color: '#34c759' },
    { label: 'Work Rate & Output', value: parts.work_rate, max: 20, color: '#007aff' },
  ];

  return (
    <div style={{ padding: '20px 16px 90px 16px', maxWidth: '480px', margin: '0 auto' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
        <div>
          <span style={{ fontSize: '11px', fontWeight: 700, color: '#ff3b30', letterSpacing: '0.05em' }}>
            ROUND COMPLETED &bull; 60 SECONDS
          </span>
          <h1 style={{ fontSize: '24px', fontWeight: 800, margin: '2px 0 0 0' }}>ROUNDONE SCORE</h1>
        </div>
        <span
          style={{
            backgroundColor: '#1f1915',
            border: '1px solid #4a3018',
            color: '#ff9500',
            fontWeight: 800,
            fontSize: '13px',
            padding: '4px 10px',
            borderRadius: '8px',
          }}
        >
          {review.level}
        </span>
      </div>

      {/* Main Score Card */}
      <div
        style={{
          background: 'linear-gradient(135deg, #1a1a24 0%, #111116 100%)',
          border: '1px solid #2e2e3c',
          borderRadius: '16px',
          padding: '24px 20px',
          textAlign: 'center',
          marginBottom: '20px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'baseline', gap: '8px' }}>
          <span style={{ fontSize: '72px', fontWeight: 900, color: '#fff', lineHeight: 1 }}>
            {review.total_score}
          </span>
          <span style={{ fontSize: '24px', color: '#71717a', fontWeight: 700 }}>/ 100</span>
        </div>

        <div style={{ display: 'flex', justifyContent: 'center', gap: '20px', marginTop: '12px' }}>
          <div>
            <div style={{ fontSize: '11px', color: '#9ba1a6', textTransform: 'uppercase' }}>Punches</div>
            <div style={{ fontSize: '18px', fontWeight: 800 }}>{review.punch_count}</div>
          </div>
          <div style={{ width: '1px', backgroundColor: '#282834' }} />
          <div>
            <div style={{ fontSize: '11px', color: '#9ba1a6', textTransform: 'uppercase' }}>Duration</div>
            <div style={{ fontSize: '18px', fontWeight: 800 }}>{review.duration_sec}s</div>
          </div>
          <div style={{ width: '1px', backgroundColor: '#282834' }} />
          <div>
            <div style={{ fontSize: '11px', color: '#9ba1a6', textTransform: 'uppercase' }}>Form Rating</div>
            <div style={{ fontSize: '18px', fontWeight: 800, color: '#ffb800' }}>{review.level}</div>
          </div>
        </div>
      </div>

      {review.source === 'browser' && (
        <div
          data-testid="static-notice"
          style={{
            backgroundColor: '#2a1f0d',
            border: '1px solid #5a4318',
            color: '#ffb340',
            borderRadius: '10px',
            padding: '10px 12px',
            fontSize: '12px',
            marginBottom: '16px',
          }}
        >
          {GEMINI_STATIC_NOTICE}
        </div>
      )}

      {/* Real camera results (training estimate) */}
      {review.camera && (
        <div
          data-testid="camera-results"
          style={{
            backgroundColor: '#131317',
            border: '1px solid #4a3018',
            borderRadius: '14px',
            padding: '16px',
            marginBottom: '20px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '12px' }}>
            <h3 style={{ fontSize: '13px', fontWeight: 800, color: '#ff9500', margin: 0, letterSpacing: '0.04em' }}>
              CAMERA RESULTS &bull; TRAINING ESTIMATE
            </h3>
            <span style={{ fontSize: '28px', fontWeight: 900, color: '#fff' }}>
              {review.camera.avg_form_score}
              <span style={{ fontSize: '13px', color: '#71717a' }}> / 100</span>
            </span>
          </div>
          <FormBars guard={review.camera.avg_guard} jab={review.camera.avg_jab} cross={review.camera.avg_cross} />
          <div style={{ display: 'flex', gap: '16px', marginTop: '12px', fontSize: '12px', color: '#d1d1d6' }}>
            <span>Jabs: <b>{review.camera.jab_count}</b></span>
            <span>Crosses: <b>{review.camera.cross_count}</b></span>
            <span>{review.camera.calibrated ? 'Calibrated to your guard' : 'Not calibrated'}</span>
          </div>
          <p style={{ fontSize: '11px', color: '#8e8e93', margin: '10px 0 0 0' }}>
            {REFERENCE_LABEL} One camera angle, so punches thrown straight at the lens can be missed or scored low.
          </p>
        </div>
      )}

      {/* Five Score Component Bars */}
      <div
        style={{
          backgroundColor: '#131317',
          border: '1px solid #23232c',
          borderRadius: '14px',
          padding: '16px',
          marginBottom: '20px',
        }}
      >
        <h3 style={{ fontSize: '13px', fontWeight: 800, color: '#a1a1aa', margin: '0 0 14px 0', letterSpacing: '0.04em' }}>
          FORM BREAKDOWN (EACH / 20)
        </h3>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {scoreBars.map((bar) => (
            <div key={bar.label}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '4px' }}>
                <span style={{ fontWeight: 600, color: '#d1d1d6' }}>{bar.label}</span>
                <span style={{ fontWeight: 800, color: '#fff' }}>
                  {bar.value} <span style={{ color: '#71717a' }}>/ {bar.max}</span>
                </span>
              </div>
              <div style={{ height: '8px', backgroundColor: '#1f1f26', borderRadius: '4px', overflow: 'hidden' }}>
                <div
                  style={{
                    height: '100%',
                    width: `${(bar.value / bar.max) * 100}%`,
                    backgroundColor: bar.color,
                    borderRadius: '4px',
                    transition: 'width 0.5s ease-out',
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Top 3 Fixes & Drills */}
      <div style={{ marginBottom: '20px' }}>
        <h3 style={{ fontSize: '14px', fontWeight: 800, color: '#fff', margin: '0 0 12px 0', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Zap size={16} color="#ff3b30" />
          TOP 3 PRIORITY FORM FIXES
        </h3>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {review.top_fixes.map((fix, idx) => (
            <div
              key={idx}
              style={{
                backgroundColor: '#15151b',
                border: '1px solid #272733',
                borderRadius: '12px',
                padding: '14px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                <span
                  style={{
                    backgroundColor: '#ff3b30',
                    color: '#fff',
                    borderRadius: '50%',
                    width: '20px',
                    height: '20px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '11px',
                    fontWeight: 900,
                  }}
                >
                  {idx + 1}
                </span>
                <span style={{ fontSize: '14px', fontWeight: 700, color: '#fff' }}>{fix.title}</span>
              </div>

              <div style={{ fontSize: '12px', color: '#ff9995', marginBottom: '6px', lineHeight: 1.4 }}>
                <strong>Why it matters:</strong> {fix.why}
              </div>

              <div style={{ fontSize: '12px', color: '#d1d1d6', marginBottom: '10px', lineHeight: 1.4 }}>
                <strong>How to fix:</strong> {fix.fix}
              </div>

              {/* Prescribed Drill */}
              <div
                style={{
                  backgroundColor: '#1c1c24',
                  border: '1px solid #323242',
                  borderRadius: '8px',
                  padding: '10px 12px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Repeat size={14} color="#ffb800" />
                    <span style={{ fontSize: '12px', fontWeight: 700, color: '#ffb800' }}>
                      {fix.drill.name}
                    </span>
                  </div>
                  <span style={{ fontSize: '11px', color: '#9ba1a6', fontWeight: 600 }}>
                    {fix.drill.reps} &bull; Rest {fix.drill.rest_sec}s
                  </span>
                </div>
                <div style={{ fontSize: '11px', color: '#a1a1aa' }}>{fix.drill.description}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <DrillDemo />

      {/* Coach Encouragement */}
      <div
        style={{
          backgroundColor: '#111812',
          border: '1px solid #1c3620',
          borderRadius: '12px',
          padding: '14px',
          display: 'flex',
          gap: '12px',
          alignItems: 'flex-start',
          marginBottom: '24px',
        }}
      >
        <HeartHandshake size={20} color="#34c759" style={{ flexShrink: 0, marginTop: '2px' }} />
        <div>
          <div style={{ fontSize: '12px', fontWeight: 700, color: '#34c759', marginBottom: '2px' }}>
            COACH DEEPMIND INSIGHT
          </div>
          <div style={{ fontSize: '13px', color: '#dcfce7', lineHeight: 1.4 }}>
            &ldquo;{review.encouragement}&rdquo;
          </div>
        </div>
      </div>

      {/* Actions */}
      <div style={{ display: 'flex', gap: '10px' }}>
        <button
          onClick={onStartNextRound}
          className="touch-target"
          style={{
            flex: 1,
            backgroundColor: '#ff3b30',
            color: '#fff',
            border: 'none',
            borderRadius: '12px',
            fontSize: '15px',
            fontWeight: 800,
            cursor: 'pointer',
          }}
        >
          START NEXT ROUND
        </button>
        <button
          onClick={onViewProgress}
          className="touch-target"
          style={{
            flex: 1,
            backgroundColor: '#1c1c24',
            color: '#fff',
            border: '1px solid #323242',
            borderRadius: '12px',
            fontSize: '15px',
            fontWeight: 700,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
          }}
        >
          TRENDS <ArrowRight size={16} />
        </button>
      </div>
    </div>
  );
};
