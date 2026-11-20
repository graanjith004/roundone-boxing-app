import React, { useEffect, useState } from 'react';
import { Camera, CameraOff, Pause, Play, SkipForward } from 'lucide-react';
import { WorkoutSegment, resolvePublicUrl } from '../data/workouts';
import { formatRoundTimer } from '../live/audio';

export interface RoundIntroProps {
  segment: WorkoutSegment;
  stepNumber: number;
  totalSteps: number;
  cameraEnabled?: boolean;
  onToggleCamera?: (enabled: boolean) => void;
  onStart: () => void;
  onSkip?: () => void;
}

const KIND_STYLE: Record<WorkoutSegment['kind'], { label: string; bg: string; color: string; border: string }> = {
  warmup: { label: 'WARM-UP', bg: '#221a0f', color: '#ff9500', border: '#4a3418' },
  round: { label: 'BOXING ROUND', bg: '#2b1313', color: '#ff3b30', border: '#5c2020' },
  rest: { label: 'REST', bg: '#132218', color: '#34c759', border: '#1f4a2c' },
  cooldown: { label: 'COOL-DOWN', bg: '#111d2b', color: '#5e9eff', border: '#213a5c' },
};

/**
 * Segment intro card shown before starting a workout segment:
 * displays a big looping visual demo (4 jab-cross frames for rounds,
 * or a clear move text card for warm-up/rest/cool-down), instructions, and a Start button.
 */
export const RoundIntro: React.FC<RoundIntroProps> = ({
  segment,
  stepNumber,
  totalSteps,
  cameraEnabled = false,
  onToggleCamera,
  onStart,
  onSkip,
}) => {
  const [frameIdx, setFrameIdx] = useState(0);
  const [looping, setLooping] = useState(true);
  const [missingImages, setMissingImages] = useState<Record<string, boolean>>({});

  // Reset frame index whenever segment changes
  useEffect(() => {
    setFrameIdx(0);
    setLooping(true);
  }, [segment.id]);

  const itemCount =
    segment.demo.type === 'frames' ? segment.demo.frames.length : segment.demo.moves.length;

  useEffect(() => {
    if (!looping || itemCount <= 1) return;
    const intervalMs = segment.demo.type === 'frames' ? 2200 : 3200;
    const id = setInterval(() => {
      setFrameIdx((prev) => (prev + 1) % itemCount);
    }, intervalMs);
    return () => clearInterval(id);
  }, [looping, itemCount, segment.demo.type]);

  const badge = KIND_STYLE[segment.kind];

  return (
    <div
      data-testid="round-intro"
      style={{
        backgroundColor: '#131317',
        border: '1px solid #262632',
        borderRadius: '16px',
        padding: '16px',
      }}
    >
      {/* Header row */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          marginBottom: '8px',
        }}
      >
        <span
          style={{
            fontSize: '11px',
            fontWeight: 800,
            color: badge.color,
            backgroundColor: badge.bg,
            border: `1px solid ${badge.border}`,
            padding: '4px 8px',
            borderRadius: '6px',
            letterSpacing: '0.05em',
          }}
        >
          {badge.label}
        </span>
        <span style={{ fontSize: '12px', fontWeight: 700, color: '#a1a1aa' }}>
          STEP {stepNumber} / {totalSteps} &bull; {formatRoundTimer(segment.durationSec)}
        </span>
      </div>

      <h3
        data-testid="round-intro-title"
        style={{ fontSize: '24px', fontWeight: 900, margin: '0 0 14px 0', letterSpacing: '-0.02em', color: '#fff' }}
      >
        {segment.name}
      </h3>

      {/* Big Looping Demo */}
      {segment.demo.type === 'frames' ? (
        <div data-testid="round-intro-frames" style={{ marginBottom: '14px' }}>
          {(() => {
            const frames = segment.demo.frames;
            const current = frames[frameIdx % frames.length];
            const imgUrl = resolvePublicUrl(`drills/${segment.demo.drillId}/${current.image}`);
            const isMissing = missingImages[current.image];

            return (
              <>
                <div
                  style={{
                    position: 'relative',
                    width: '100%',
                    aspectRatio: '4/3',
                    backgroundColor: '#050508',
                    borderRadius: '12px',
                    border: '1px solid #262634',
                    overflow: 'hidden',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {isMissing ? (
                    <div style={{ textAlign: 'center', color: '#71717a', fontSize: '13px', padding: '16px' }}>
                      Demo frame: <strong style={{ color: '#e4e4e7' }}>{current.caption}</strong>
                    </div>
                  ) : (
                    <img
                      data-testid="round-intro-frame-img"
                      src={imgUrl}
                      alt={current.caption}
                      onError={() => setMissingImages((prev) => ({ ...prev, [current.image]: true }))}
                      style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                    />
                  )}
                  <div
                    style={{
                      position: 'absolute',
                      top: '10px',
                      left: '10px',
                      backgroundColor: 'rgba(0,0,0,0.78)',
                      border: '1px solid #323242',
                      borderRadius: '8px',
                      padding: '4px 10px',
                      fontSize: '12px',
                      fontWeight: 800,
                      color: '#fff',
                    }}
                  >
                    {current.caption}
                  </div>
                </div>

                {/* Controls & progress bars */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginTop: '10px' }}>
                  <p style={{ margin: 0, fontSize: '12px', color: '#d1d1d6', lineHeight: 1.4, flex: 1 }}>
                    {current.speech}
                  </p>
                  <button
                    type="button"
                    onClick={() => setLooping((p) => !p)}
                    aria-label={looping ? 'Pause demo loop' : 'Play demo loop'}
                    style={{
                      minWidth: '40px',
                      minHeight: '40px',
                      borderRadius: '8px',
                      border: '1px solid #2d2d3a',
                      backgroundColor: '#1a1a24',
                      color: '#fff',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                      flexShrink: 0,
                    }}
                  >
                    {looping ? <Pause size={16} /> : <Play size={16} />}
                  </button>
                </div>

                <div style={{ display: 'flex', gap: '6px', marginTop: '10px' }}>
                  {frames.map((f, i) => (
                    <button
                      type="button"
                      key={f.image}
                      onClick={() => setFrameIdx(i)}
                      aria-label={`Show ${f.caption}`}
                      style={{
                        flex: 1,
                        height: '6px',
                        border: 'none',
                        borderRadius: '3px',
                        cursor: 'pointer',
                        backgroundColor: i === frameIdx % frames.length ? '#ff3b30' : '#2a2a34',
                      }}
                    />
                  ))}
                </div>
              </>
            );
          })()}
        </div>
      ) : (
        <div
          data-testid="round-intro-card"
          style={{
            backgroundColor: '#0c0c12',
            border: '1px solid #262634',
            borderRadius: '12px',
            padding: '14px',
            marginBottom: '14px',
          }}
        >
          <div style={{ fontSize: '11px', fontWeight: 800, color: badge.color, letterSpacing: '0.05em', marginBottom: '4px' }}>
            {segment.demo.badge}
          </div>
          <div style={{ fontSize: '16px', fontWeight: 800, color: '#fff', marginBottom: '12px' }}>
            {segment.demo.title}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {segment.demo.moves.map((move, i) => {
              const highlighted = segment.demo.type === 'card' && segment.demo.moves.length > 1 && i === frameIdx % segment.demo.moves.length;
              return (
                <div
                  key={move.name}
                  style={{
                    backgroundColor: highlighted ? '#181824' : '#12121a',
                    border: `1px solid ${highlighted ? badge.color : '#232330'}`,
                    borderRadius: '10px',
                    padding: '10px 12px',
                    transition: 'border-color 0.2s ease, background-color 0.2s ease',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '3px' }}>
                    <span style={{ fontSize: '14px', fontWeight: 800, color: '#fff' }}>
                      {i + 1}. {move.name}
                    </span>
                    <span style={{ fontSize: '12px', fontWeight: 700, color: badge.color }}>
                      {formatRoundTimer(move.durationSec)}
                    </span>
                  </div>
                  <div style={{ fontSize: '12px', color: '#a1a1aa', lineHeight: 1.4 }}>{move.cue}</div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Segment Instructions */}
      <div
        data-testid="round-intro-instructions"
        style={{
          backgroundColor: '#101016',
          border: '1px solid #23232e',
          borderRadius: '12px',
          padding: '12px 14px',
          marginBottom: '14px',
        }}
      >
        <div style={{ fontSize: '11px', fontWeight: 800, color: '#8e8e93', letterSpacing: '0.05em', marginBottom: '4px' }}>
          INSTRUCTIONS
        </div>
        <p style={{ margin: 0, fontSize: '14px', color: '#e4e4e7', lineHeight: 1.45 }}>
          {segment.instructions}
        </p>
      </div>

      {/* Optional live camera toggle ONLY for boxing rounds */}
      {segment.supportsCamera && onToggleCamera && (
        <button
          type="button"
          onClick={() => onToggleCamera(!cameraEnabled)}
          data-testid="round-intro-camera-toggle"
          style={{
            width: '100%',
            minHeight: '48px',
            marginBottom: '14px',
            padding: '10px 12px',
            borderRadius: '12px',
            border: `1px solid ${cameraEnabled ? '#34c759' : '#2a2a38'}`,
            backgroundColor: cameraEnabled ? '#102216' : '#161620',
            color: '#fff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            cursor: 'pointer',
            textAlign: 'left',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            {cameraEnabled ? <Camera size={18} color="#34c759" /> : <CameraOff size={18} color="#8e8e93" />}
            <div>
              <div style={{ fontSize: '13px', fontWeight: 800 }}>
                {cameraEnabled ? 'Live camera form score: ON' : 'Live camera form score: OFF'}
              </div>
              <div style={{ fontSize: '11px', color: '#a1a1aa' }}>
                Optional on-device tracking. Video never leaves your phone.
              </div>
            </div>
          </div>
          <span
            style={{
              fontSize: '11px',
              fontWeight: 800,
              color: cameraEnabled ? '#34c759' : '#a1a1aa',
              padding: '4px 8px',
              borderRadius: '6px',
              backgroundColor: 'rgba(255,255,255,0.06)',
              flexShrink: 0,
            }}
          >
            {cameraEnabled ? 'ON' : 'OFF'}
          </span>
        </button>
      )}

      {/* Primary Start Button */}
      <button
        type="button"
        onClick={onStart}
        data-testid="round-intro-start"
        className="touch-target"
        style={{
          width: '100%',
          minHeight: '54px',
          backgroundColor: '#ff3b30',
          color: '#fff',
          border: 'none',
          borderRadius: '12px',
          fontSize: '17px',
          fontWeight: 900,
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '8px',
          boxShadow: '0 4px 20px rgba(255, 59, 48, 0.35)',
        }}
      >
        <Play size={18} fill="#fff" />
        Start {segment.name}
      </button>

      {onSkip && (
        <button
          type="button"
          onClick={onSkip}
          data-testid="round-intro-skip"
          style={{
            width: '100%',
            minHeight: '42px',
            marginTop: '8px',
            background: 'none',
            border: 'none',
            color: '#8e8e93',
            fontSize: '13px',
            fontWeight: 700,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
          }}
        >
          Skip to next segment <SkipForward size={14} />
        </button>
      )}
    </div>
  );
};
