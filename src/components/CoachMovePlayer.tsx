import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Gauge,
  Pause,
  Play,
  Repeat,
  SkipForward,
} from 'lucide-react';
import { ClubMoveCategory, ClubMoveClip, resolveClubFrameUrl } from '../data/clubs';

export interface CoachMovePlayerProps {
  moves: readonly ClubMoveClip[];
  activeIndex: number;
  onChangeIndex: (nextIndex: number) => void;
  /** When true, auto-advances sequentially through all moves like a continuous 30s move-set reel. */
  playAllMode?: boolean;
  onTogglePlayAll?: (next: boolean) => void;
  /** Optional club / coach attribution line shown in the header. */
  coachLabel?: string;
  /** Optional completion action (used in Student Club view to log the move set to streak). */
  onComplete?: (move: ClubMoveClip) => void;
  completedIds?: readonly string[];
  compact?: boolean;
}

const CATEGORY_STYLE: Record<ClubMoveCategory, { bg: string; color: string }> = {
  Stance: { bg: '#eef2ff', color: '#2557ff' },
  Footwork: { bg: '#ecfdf5', color: '#15803d' },
  Punch: { bg: '#fff1f2', color: '#dc2626' },
  Hook: { bg: '#fff7ed', color: '#c2410c' },
  Defense: { bg: '#f5f3ff', color: '#6d28d9' },
};

export const CoachMovePlayer: React.FC<CoachMovePlayerProps> = ({
  moves,
  activeIndex,
  onChangeIndex,
  playAllMode = false,
  onTogglePlayAll,
  coachLabel,
  onComplete,
  completedIds = [],
  compact = false,
}) => {
  const safeIndex = moves.length > 0 ? Math.max(0, Math.min(moves.length - 1, activeIndex)) : 0;
  const move = moves[safeIndex];

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [playing, setPlaying] = useState<boolean>(true);
  const [slowMo, setSlowMo] = useState<boolean>(false);
  const [videoFailed, setVideoFailed] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setPlaying(true);
  }, [move?.id]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    el.playbackRate = slowMo ? 0.5 : 1;
  }, [slowMo, move?.id]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (playing) {
      const p = el.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          // Ignore autoplay promise rejections in headless/restricted environments
        });
      }
    } else {
      el.pause();
    }
  }, [playing, move?.id]);

  if (!move) {
    return null;
  }

  const videoSrc = resolveClubFrameUrl(move.videoUrl);
  const posterSrc = resolveClubFrameUrl(move.posterUrl);
  const catStyle = CATEGORY_STYLE[move.category];
  const isDone = completedIds.includes(move.id);
  const totalSec = Math.round(moves.reduce((sum, m) => sum + m.durationSec, 0) * 10) / 10;

  const handlePrev = () => {
    onChangeIndex((safeIndex - 1 + moves.length) % moves.length);
  };

  const handleNext = () => {
    onChangeIndex((safeIndex + 1) % moves.length);
  };

  const handleEnded = () => {
    if (playAllMode && moves.length > 1) {
      onChangeIndex((safeIndex + 1) % moves.length);
    }
  };

  return (
    <div
      data-testid="coach-move-player"
      data-active-move-id={move.id}
      style={{
        backgroundColor: '#ffffff',
        border: '1px solid #eceff5',
        borderRadius: '20px',
        overflow: 'hidden',
        boxShadow: '0 10px 26px rgba(15, 23, 42, 0.06)',
      }}
    >
      {/* Looping HD Coach Video Stage */}
      <div
        style={{
          position: 'relative',
          backgroundColor: '#111318',
          aspectRatio: '4 / 3',
          width: '100%',
          overflow: 'hidden',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {videoFailed[move.id] ? (
          <img
            src={posterSrc}
            alt={move.name}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        ) : (
          <video
            ref={videoRef}
            key={move.id}
            src={videoSrc}
            poster={posterSrc}
            autoPlay
            loop={!playAllMode}
            muted
            playsInline
            onEnded={handleEnded}
            onError={() => setVideoFailed((prev) => ({ ...prev, [move.id]: true }))}
            data-testid="coach-move-video"
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          />
        )}

        {/* Top-Left Move Counter & Category Badge */}
        <div
          style={{
            position: 'absolute',
            top: '10px',
            left: '10px',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            flexWrap: 'wrap',
          }}
        >
          <span
            style={{
              backgroundColor: 'rgba(17, 19, 24, 0.86)',
              color: '#ffffff',
              borderRadius: '999px',
              padding: '4px 10px',
              fontSize: '11px',
              fontWeight: 800,
              backdropFilter: 'blur(6px)',
            }}
          >
            Move {safeIndex + 1} / {moves.length}
          </span>
          <span
            style={{
              backgroundColor: catStyle.bg,
              color: catStyle.color,
              borderRadius: '999px',
              padding: '4px 9px',
              fontSize: '10px',
              fontWeight: 900,
              letterSpacing: '0.03em',
            }}
          >
            {move.category.toUpperCase()}
          </span>
        </div>

        {/* Top-Right Clip Duration & Source Timestamp */}
        <div
          style={{
            position: 'absolute',
            top: '10px',
            right: '10px',
            backgroundColor: 'rgba(17, 19, 24, 0.86)',
            color: '#ffffff',
            borderRadius: '999px',
            padding: '4px 9px',
            fontSize: '10px',
            fontWeight: 800,
          }}
        >
          {move.durationSec.toFixed(1)}s &bull; {move.sourceTimestampLabel}
        </div>

        {/* Bottom Overlay Move Name */}
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            padding: '22px 14px 10px 14px',
            background: 'linear-gradient(180deg, rgba(17,19,24,0) 0%, rgba(17,19,24,0.88) 100%)',
          }}
        >
          <div style={{ fontSize: '16px', fontWeight: 900, color: '#ffffff', lineHeight: 1.2 }}>
            {move.name}
          </div>
          {coachLabel && (
            <div style={{ fontSize: '11px', fontWeight: 600, color: '#cbd5e1', marginTop: '2px' }}>
              {coachLabel} &bull; {move.level}
            </div>
          )}
        </div>
      </div>

      {/* Playback Controls Strip */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '6px',
          padding: '10px 12px',
          borderBottom: '1px solid #f1f5f9',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            data-testid="move-player-play-toggle"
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
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
            }}
          >
            {playing ? <Pause size={13} /> : <Play size={13} />}
            {playing ? 'Pause' : 'Play'}
          </button>

          <button
            type="button"
            onClick={() => setSlowMo((s) => !s)}
            data-testid="move-player-slowmo-toggle"
            aria-pressed={slowMo}
            style={{
              minHeight: '34px',
              padding: '5px 10px',
              borderRadius: '999px',
              border: slowMo ? '1px solid #2557ff' : '1px solid #dce3ee',
              backgroundColor: slowMo ? '#eef2ff' : '#ffffff',
              color: slowMo ? '#2557ff' : '#475569',
              fontSize: '11px',
              fontWeight: 800,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
            }}
          >
            <Gauge size={13} />
            {slowMo ? '0.5× Slow' : '1× Speed'}
          </button>

          {onTogglePlayAll && moves.length > 1 && (
            <button
              type="button"
              onClick={() => onTogglePlayAll(!playAllMode)}
              data-testid="move-player-reel-toggle"
              aria-pressed={playAllMode}
              style={{
                minHeight: '34px',
                padding: '5px 10px',
                borderRadius: '999px',
                border: playAllMode ? '1px solid #16a34a' : '1px solid #dce3ee',
                backgroundColor: playAllMode ? '#ecfdf5' : '#ffffff',
                color: playAllMode ? '#15803d' : '#475569',
                fontSize: '11px',
                fontWeight: 800,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
              }}
            >
              {playAllMode ? <SkipForward size={13} /> : <Repeat size={13} />}
              {playAllMode ? `All (${totalSec}s)` : 'Loop'}
            </button>
          )}
        </div>

        {/* Prev / Next Move */}
        {moves.length > 1 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Previous move"
              data-testid="move-player-prev"
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '50%',
                border: '1px solid #dce3ee',
                backgroundColor: '#f8fafc',
                color: '#111318',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              onClick={handleNext}
              aria-label="Next move"
              data-testid="move-player-next"
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '50%',
                border: '1px solid #dce3ee',
                backgroundColor: '#f8fafc',
                color: '#111318',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        )}
      </div>

      {/* Quick Move Selector Pills */}
      {moves.length > 1 && (
        <div
          style={{
            display: 'flex',
            gap: '5px',
            padding: '8px 12px',
            overflowX: 'auto',
            borderBottom: '1px solid #f1f5f9',
          }}
        >
          {moves.map((m, idx) => {
            const active = idx === safeIndex;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onChangeIndex(idx)}
                data-testid={`move-pill-${idx + 1}`}
                style={{
                  minHeight: '28px',
                  padding: '3px 10px',
                  borderRadius: '999px',
                  border: active ? 'none' : '1px solid #e2e8f0',
                  backgroundColor: active ? '#2557ff' : '#f8fafc',
                  color: active ? '#ffffff' : '#475569',
                  fontSize: '11px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                {idx + 1}. {m.category}
              </button>
            );
          })}
        </div>
      )}

      {/* Coach Form Cue & Key Points */}
      <div style={{ padding: compact ? '12px' : '14px' }}>
        <div style={{ fontSize: '10px', fontWeight: 900, color: '#2557ff', letterSpacing: '0.05em', marginBottom: '4px' }}>
          COACH CUE
        </div>
        <p style={{ margin: '0 0 10px 0', fontSize: '13px', fontWeight: 700, color: '#111318', lineHeight: 1.45 }}>
          {move.coachCue}
        </p>

        {!compact && (
          <>
            <ul style={{ margin: '0 0 10px 0', paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
              {move.keyPoints.map((pt) => (
                <li key={pt} style={{ fontSize: '12px', color: '#475569', lineHeight: 1.4 }}>
                  {pt}
                </li>
              ))}
            </ul>

            <div
              style={{
                backgroundColor: '#fff7ed',
                border: '1px solid #fed7aa',
                borderRadius: '12px',
                padding: '9px 11px',
                display: 'flex',
                alignItems: 'flex-start',
                gap: '8px',
                marginBottom: onComplete ? '12px' : 0,
              }}
            >
              <AlertTriangle size={14} color="#c2410c" style={{ flexShrink: 0, marginTop: '2px' }} />
              <div style={{ fontSize: '11px', color: '#9a3412', lineHeight: 1.4 }}>
                <strong>Avoid:</strong> {move.commonMistake}
              </div>
            </div>
          </>
        )}

        {onComplete && (
          <button
            type="button"
            onClick={() => onComplete(move)}
            data-testid="move-player-complete-btn"
            style={{
              width: '100%',
              minHeight: '44px',
              borderRadius: '12px',
              border: 'none',
              backgroundColor: isDone ? '#16a34a' : '#2557ff',
              color: '#ffffff',
              fontSize: '13px',
              fontWeight: 800,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '7px',
              marginTop: compact ? '6px' : 0,
            }}
          >
            <CheckCircle2 size={16} />
            {isDone ? 'Practiced ✓ (Log Again)' : 'Mark Move Practiced (+1 min)'}
          </button>
        )}
      </div>
    </div>
  );
};
