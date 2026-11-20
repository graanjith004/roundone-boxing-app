import React from 'react';
import { Flame, Play, ShieldAlert, Award, Sparkles } from 'lucide-react';
import { RoundReview } from '../types';

interface HomeScreenProps {
  lastRound: RoundReview;
  onStartRound: (demoMode: boolean) => void;
  onViewSummary: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  lastRound,
  onStartRound,
  onViewSummary,
}) => {
  const [demoMode, setDemoMode] = React.useState(false);

  return (
    <div style={{ padding: '20px 16px 90px 16px', maxWidth: '480px', margin: '0 auto' }}>
      {/* Brand Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
        <div>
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
              }}
            >
              R1
            </span>
            <h1 style={{ margin: 0, fontSize: '26px', fontWeight: 800, letterSpacing: '-0.02em' }}>
              ROUNDONE <span style={{ color: '#ff3b30' }}>AI</span>
            </h1>
          </div>
          <p style={{ margin: '2px 0 0 0', fontSize: '13px', color: '#8e8e93' }}>
            Phone Boxing Coach &bull; Buildathon 2026
          </p>
        </div>

        {/* Streak badge */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            backgroundColor: '#1f1915',
            border: '1px solid #422915',
            padding: '6px 12px',
            borderRadius: '20px',
          }}
        >
          <Flame size={18} color="#ff9500" />
          <span style={{ fontSize: '14px', fontWeight: 800, color: '#ff9500' }}>14 DAYS</span>
        </div>
      </div>

      {/* Hero CTA Card */}
      <div
        style={{
          background: 'linear-gradient(145deg, #18181f 0%, #111115 100%)',
          borderRadius: '16px',
          padding: '24px 20px',
          border: '1px solid #282834',
          marginBottom: '20px',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        <div style={{ position: 'absolute', top: -10, right: -10, opacity: 0.08, fontSize: '120px', fontWeight: 900, userSelect: 'none' }}>
          BOX
        </div>

        <span
          style={{
            display: 'inline-block',
            fontSize: '11px',
            fontWeight: 700,
            color: '#34c759',
            backgroundColor: '#112918',
            border: '1px solid #1e4a2b',
            padding: '4px 8px',
            borderRadius: '6px',
            marginBottom: '10px',
          }}
        >
          TODAY&apos;S WORKOUT &bull; ROUND 1 OF 3
        </span>

        <h2 style={{ fontSize: '28px', fontWeight: 800, margin: '4px 0 8px 0', lineHeight: 1.15 }}>
          60-SECOND FORM DRILL
        </h2>
        <p style={{ fontSize: '14px', color: '#a1a1aa', margin: '0 0 20px 0', lineHeight: 1.4 }}>
          Position your phone 6-8 feet away. Real-time form tracking alerts you when your guard drops or elbows flare.
        </p>

        {/* Demo Mode Toggle */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: '#14141a',
            border: '1px solid #282834',
            padding: '10px 14px',
            borderRadius: '10px',
            marginBottom: '16px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Sparkles size={16} color="#ffb800" />
            <span style={{ fontSize: '13px', fontWeight: 600 }}>Demo Mode (No Camera Replay)</span>
          </div>
          <input
            type="checkbox"
            checked={demoMode}
            onChange={(e) => setDemoMode(e.target.checked)}
            style={{ width: '20px', height: '20px', accentColor: '#ff3b30', cursor: 'pointer' }}
          />
        </div>

        <button
          onClick={() => onStartRound(demoMode)}
          className="touch-target"
          style={{
            width: '100%',
            backgroundColor: '#ff3b30',
            color: '#fff',
            border: 'none',
            borderRadius: '12px',
            fontSize: '17px',
            fontWeight: 800,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '10px',
            boxShadow: '0 4px 20px rgba(255, 59, 48, 0.4)',
          }}
        >
          <Play size={20} fill="#fff" />
          START 60s ROUND
        </button>
      </div>

      {/* Last Round Summary Teaser */}
      <div
        onClick={onViewSummary}
        style={{
          backgroundColor: '#131317',
          border: '1px solid #23232a',
          borderRadius: '14px',
          padding: '16px',
          cursor: 'pointer',
          marginBottom: '20px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Award size={18} color="#ff3b30" />
            <span style={{ fontSize: '14px', fontWeight: 700, color: '#e4e4e7' }}>LAST ROUND SCORE</span>
          </div>
          <span style={{ fontSize: '12px', color: '#a1a1aa' }}>Tap for full analysis &rarr;</span>
        </div>

        <div style={{ display: 'flex', alignItems: 'baseline', gap: '12px' }}>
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

        {/* Key fix warning */}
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
            <ShieldAlert size={16} color="#ff453a" />
            <span style={{ fontSize: '12px', color: '#ff9995', fontWeight: 500 }}>
              Primary Fix: <strong>{lastRound.top_fixes[0].title}</strong>
            </span>
          </div>
        )}
      </div>

      {/* Quick Tips */}
      <div
        style={{
          backgroundColor: '#101014',
          border: '1px solid #1e1e24',
          borderRadius: '12px',
          padding: '14px',
        }}
      >
        <div style={{ fontSize: '13px', fontWeight: 700, color: '#a1a1aa', marginBottom: '8px' }}>
          COACH TIPS FOR PHONE SETUP
        </div>
        <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '12px', color: '#71717a', lineHeight: 1.6 }}>
          <li>Prop your phone vertically at chest height against a water bottle.</li>
          <li>Ensure your full upper body and feet are in frame.</li>
          <li>Turn audio volume up so you hear live spoken cues.</li>
        </ul>
      </div>
    </div>
  );
};
