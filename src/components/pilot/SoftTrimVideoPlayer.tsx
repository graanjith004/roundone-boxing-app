import React, { useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { getYouTubeEmbedUrl } from '../../lib/firestoreStore';
import {
  buildTrimmedYouTubeEmbedUrl,
  formatSecondsToMmSs,
  resolveVideoTrim,
  shouldPauseAtTrimEnd,
} from '../../lib/videoTrim';

interface SoftTrimVideoPlayerProps {
  title: string;
  url: string;
  sourceType?: 'clip' | 'youtube' | 'drive';
  startSec?: number | null;
  endSec?: number | null;
  poster?: string;
}

/**
 * Plays a club video with Part 5 soft trim:
 * - YouTube: embed with start/end params + "Play again" loops back to start.
 * - Direct MP4 / Drive: HTML5 video seeking to startSec on load and pausing at endSec.
 */
export const SoftTrimVideoPlayer: React.FC<SoftTrimVideoPlayerProps> = ({
  title,
  url,
  sourceType,
  startSec,
  endSec,
  poster,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [replayNonce, setReplayNonce] = useState(0);
  const [durationSec, setDurationSec] = useState<number | null>(null);
  const trim = resolveVideoTrim(startSec, endSec, durationSec);

  const ytEmbedBase = sourceType === 'youtube' || /youtu\.?be/.test(url) ? getYouTubeEmbedUrl(url) : null;

  const handlePlayAgain = () => {
    if (ytEmbedBase) {
      setReplayNonce((n) => n + 1);
      return;
    }
    const el = videoRef.current;
    if (!el) return;
    el.currentTime = trim.startSec ?? 0;
    void el.play().catch(() => undefined);
  };

  return (
    <div data-testid="soft-trim-player" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      {trim.warning && (
        <div
          data-testid="soft-trim-warning"
          style={{
            backgroundColor: '#fffbeb',
            border: '1px solid #fde68a',
            borderRadius: '10px',
            padding: '8px 10px',
            fontSize: '11px',
            fontWeight: 700,
            color: '#92400e',
          }}
        >
          {trim.warning}
        </div>
      )}

      {ytEmbedBase ? (
        <iframe
          key={`${ytEmbedBase}-${replayNonce}`}
          title={title}
          src={buildTrimmedYouTubeEmbedUrl(ytEmbedBase, trim.startSec, trim.endSec, replayNonce)}
          data-testid="soft-trim-youtube-iframe"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          style={{ width: '100%', aspectRatio: '16 / 9', border: 'none', borderRadius: '12px', backgroundColor: '#0f172a' }}
        />
      ) : (
        <video
          ref={videoRef}
          src={url}
          poster={poster}
          controls
          playsInline
          data-testid="soft-trim-html5-video"
          onLoadedMetadata={(e) => {
            const el = e.currentTarget;
            if (Number.isFinite(el.duration) && el.duration > 0) {
              setDurationSec(el.duration);
            }
            if (trim.startSec && trim.startSec > 0) {
              el.currentTime = trim.startSec;
            }
          }}
          onTimeUpdate={(e) => {
            const el = e.currentTarget;
            if (shouldPauseAtTrimEnd(el.currentTime, startSec, endSec, durationSec)) {
              el.pause();
            }
          }}
          style={{ width: '100%', aspectRatio: '16 / 9', borderRadius: '12px', backgroundColor: '#0f172a' }}
        />
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
        <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 700 }}>
          {trim.startSec !== null || trim.endSec !== null
            ? `Clip: ${formatSecondsToMmSs(trim.startSec ?? 0)} – ${trim.endSec !== null ? formatSecondsToMmSs(trim.endSec) : 'End'}`
            : 'Full video'}
        </span>
        <button
          type="button"
          data-testid="soft-trim-play-again"
          onClick={handlePlayAgain}
          style={{
            minHeight: '32px',
            padding: '4px 10px',
            borderRadius: '8px',
            border: '1px solid #cbd5e1',
            backgroundColor: '#ffffff',
            color: '#111318',
            fontSize: '11px',
            fontWeight: 800,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
          }}
        >
          <RotateCcw size={12} /> Play again
        </button>
      </div>
    </div>
  );
};
