import React from 'react';
import { Check, Play } from 'lucide-react';
import { PASS_CRITERIA_CONFIG } from '../live/reference';

export interface CopyTheCoachCardProps {
  /** Title of the move / day being copied. */
  title: string;
  /** Optional looping coach video URL (MP4/WebM); falls back to looping GIF image when absent. */
  videoUrl?: string | null;
  /** Fallback GIF or image URL when no coach video is set. */
  gifUrl?: string | null;
  /** Valid slow repetitions counted so far (0..targetReps). */
  repsCompleted: number;
  /** Target slow repetitions (defaults to 5). */
  targetReps?: number;
  /** Called when the student is ready to start the full round (or skips warm-up). */
  onStartRound: () => void;
}

/**
 * d20 Part 4: "Copy the coach" pre-round slow practice card.
 * Loops the day's coach video or GIF beside the student's camera for 5 slow repetitions.
 * Counts valid repetitions only — never claims to compare the two bodies.
 */
export const CopyTheCoachCard: React.FC<CopyTheCoachCardProps> = ({
  title,
  videoUrl,
  gifUrl,
  repsCompleted,
  targetReps = PASS_CRITERIA_CONFIG.copyCoachTargetReps,
  onStartRound,
}) => {
  const clamped = Math.max(0, Math.min(targetReps, repsCompleted));
  const done = clamped >= targetReps;

  return (
    <div
      data-testid="copy-the-coach-card"
      style={{
        backgroundColor: '#121521',
        border: '1px solid #26314a',
        borderRadius: '14px',
        padding: '12px',
        marginBottom: '12px',
        color: '#fff',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', gap: '8px' }}>
        <div>
          <div style={{ fontSize: '11px', fontWeight: 800, color: '#60a5fa', letterSpacing: '0.04em' }}>
            COPY THE COACH &bull; {targetReps} SLOW REPS
          </div>
          <div style={{ fontSize: '14px', fontWeight: 800, color: '#fff', marginTop: '2px' }}>{title}</div>
        </div>
        <span
          data-testid="copy-coach-rep-count"
          style={{
            fontSize: '13px',
            fontWeight: 900,
            color: done ? '#34d399' : '#93c5fd',
            backgroundColor: done ? 'rgba(16,185,129,0.16)' : 'rgba(59,130,246,0.16)',
            padding: '4px 10px',
            borderRadius: '999px',
            whiteSpace: 'nowrap',
          }}
        >
          {clamped}/{targetReps}
        </span>
      </div>

      {/* Looping coach video or GIF */}
      {(videoUrl || gifUrl) && (
        <div
          style={{
            width: '100%',
            aspectRatio: '16 / 9',
            borderRadius: '10px',
            overflow: 'hidden',
            backgroundColor: '#090b10',
            marginBottom: '10px',
            border: '1px solid #1e293b',
          }}
        >
          {videoUrl ? (
            <video
              data-testid="copy-coach-video"
              src={videoUrl}
              autoPlay
              loop
              muted
              playsInline
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          ) : (
            <img
              data-testid="copy-coach-gif"
              src={gifUrl ?? ''}
              alt={`${title} guide`}
              style={{ width: '100%', height: '100%', objectFit: 'contain' }}
            />
          )}
        </div>
      )}

      {/* 5 Rep Ticks */}
      <div
        data-testid="copy-coach-ticks"
        style={{ display: 'flex', gap: '6px', justifyContent: 'center', marginBottom: '10px' }}
      >
        {Array.from({ length: targetReps }, (_, i) => {
          const filled = i < clamped;
          return (
            <div
              key={i}
              data-testid={`copy-rep-tick-${i + 1}`}
              aria-label={`Repetition ${i + 1} ${filled ? 'done' : 'pending'}`}
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '999px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: filled ? '#16a34a' : '#1e293b',
                border: filled ? '1.5px solid #4ade80' : '1.5px solid #334155',
                color: filled ? '#fff' : '#64748b',
                fontSize: '12px',
                fontWeight: 800,
              }}
            >
              {filled ? <Check size={16} /> : i + 1}
            </div>
          );
        })}
      </div>

      <p style={{ fontSize: '11px', color: '#94a3b8', margin: '0 0 10px 0', textAlign: 'center', lineHeight: 1.4 }}>
        Follow the loop at a slow pace. Each clean repetition earns a tick.
      </p>

      <button
        type="button"
        onClick={onStartRound}
        data-testid="copy-coach-start-round-btn"
        style={{
          width: '100%',
          minHeight: '44px',
          borderRadius: '10px',
          border: 'none',
          backgroundColor: done ? '#16a34a' : '#2563eb',
          color: '#fff',
          fontSize: '14px',
          fontWeight: 800,
          cursor: 'pointer',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '6px',
        }}
      >
        <Play size={15} />
        {done ? 'Start full round' : 'Skip warm-up & start round'}
      </button>
    </div>
  );
};
