import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Play, Volume2, VolumeX, SkipForward } from 'lucide-react';

export interface DrillFrame {
  /** File inside the drill folder, e.g. frame-1.png */
  image: string;
  /** Spoken line audio, e.g. voice-1.wav (made by scripts/generate-voice.ts). Optional. */
  audio: string;
  caption: string;
  /** Text for the browser-voice fallback. */
  speech: string;
}

export const JAB_CROSS_FRAMES: DrillFrame[] = [
  { image: 'frame-1.png', audio: 'voice-1.wav', caption: '1. Guard', speech: 'Start in your guard. Hands up by your chin, chin tucked, feet wider than your shoulders.' },
  { image: 'frame-2.png', audio: 'voice-2.wav', caption: '2. Jab', speech: 'Jab. Snap the lead hand straight out and bring it back fast. Keep your rear hand glued to your cheek.' },
  { image: 'frame-3.png', audio: 'voice-3.wav', caption: '3. Cross', speech: 'Cross. Turn your back foot and hip, and throw the rear hand straight down the middle.' },
  { image: 'frame-4.png', audio: 'voice-4.wav', caption: '4. Reset', speech: 'Back to your guard. Reset, breathe, and go again.' },
];

interface DrillDemoProps {
  drillId?: string;
  title?: string;
  frames?: DrillFrame[];
  /** Time each frame stays on screen. */
  intervalMs?: number;
  /** If true, play through all frames once and call onComplete. */
  playOnce?: boolean;
  /** Start with voice unmuted (allowed after a user tap gesture). */
  initialVoiceOn?: boolean;
  /** Fired after the last frame finishes when playOnce is true. */
  onComplete?: () => void;
  /** Renders a Skip demo button when provided. */
  onSkip?: () => void;
}

const base = () => ((import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/').replace(/\/?$/, '/');

/** Cycles 4 still frames on a timer, speaking one coaching line per frame. */
export const DrillDemo: React.FC<DrillDemoProps> = ({
  drillId = 'jab-cross',
  title = 'Drill demo: Jab-Cross',
  frames = JAB_CROSS_FRAMES,
  intervalMs = 3000,
  playOnce = false,
  initialVoiceOn = false,
  onComplete,
  onSkip,
}) => {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [voiceOn, setVoiceOn] = useState(initialVoiceOn);
  const [missing, setMissing] = useState<Record<string, boolean>>({});
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const completedRef = useRef(false);

  const folder = `${base()}drills/${drillId}/`;

  // Timer: advance one frame every intervalMs
  useEffect(() => {
    if (!playing) return;
    const id = setTimeout(() => {
      if (index + 1 >= frames.length) {
        if (playOnce) {
          if (!completedRef.current) {
            completedRef.current = true;
            onComplete?.();
          }
        } else {
          setIndex(0);
        }
      } else {
        setIndex(index + 1);
      }
    }, intervalMs);
    return () => clearTimeout(id);
  }, [index, playing, intervalMs, frames.length, playOnce, onComplete]);

  const speakFallback = useCallback((text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 1.05;
    window.speechSynthesis.speak(u);
  }, []);

  // Voice: try the Gemini-generated file, fall back to the browser voice
  useEffect(() => {
    if (!playing || !voiceOn) return;
    const frame = frames[index];
    audioRef.current?.pause();
    const audio = new Audio(folder + frame.audio);
    audioRef.current = audio;
    audio.addEventListener('error', () => speakFallback(frame.speech), { once: true });
    audio.play().catch(() => speakFallback(frame.speech));
    return () => {
      audio.pause();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
    };
  }, [index, playing, voiceOn, frames, folder, speakFallback]);

  const frame = frames[index];
  const imageMissing = missing[frame.image];

  return (
    <div
      data-testid="drill-demo"
      style={{ backgroundColor: '#131317', border: '1px solid #23232c', borderRadius: '14px', padding: '16px', marginBottom: '20px' }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px', gap: '8px' }}>
        <h3 style={{ fontSize: '13px', fontWeight: 800, color: '#a1a1aa', margin: 0, letterSpacing: '0.04em' }}>
          {title.toUpperCase()}
        </h3>
        {onSkip && (
          <button
            onClick={() => {
              audioRef.current?.pause();
              if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
              onSkip();
            }}
            data-testid="skip-demo-btn"
            style={{
              minHeight: '44px',
              padding: '6px 14px',
              borderRadius: '8px',
              border: '1px solid #3a3a4a',
              backgroundColor: '#1f1f2a',
              color: '#fff',
              fontSize: '13px',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              cursor: 'pointer',
            }}
          >
            Skip demo <SkipForward size={14} />
          </button>
        )}
      </div>

      <div
        style={{
          position: 'relative',
          width: '100%',
          aspectRatio: '4/3',
          backgroundColor: '#050508',
          borderRadius: '10px',
          overflow: 'hidden',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {imageMissing ? (
          <div data-testid="drill-placeholder" style={{ textAlign: 'center', color: '#71717a', fontSize: '12px', padding: '12px' }}>
            Image not added yet.
            <br />
            Put <code style={{ color: '#d1d1d6' }}>{frame.image}</code> in <code style={{ color: '#d1d1d6' }}>public/drills/{drillId}/</code>
          </div>
        ) : (
          <img
            data-testid="drill-frame"
            src={folder + frame.image}
            alt={frame.caption}
            onError={() => setMissing((m) => ({ ...m, [frame.image]: true }))}
            style={{ width: '100%', height: '100%', objectFit: 'contain' }}
          />
        )}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '10px' }}>
        <span data-testid="drill-caption" style={{ fontSize: '15px', fontWeight: 800 }}>
          {frame.caption}
        </span>
        <div style={{ display: 'flex', gap: '6px' }}>
          <button
            onClick={() => setVoiceOn((v) => !v)}
            aria-label={voiceOn ? 'Mute voice' : 'Unmute voice'}
            style={{ minWidth: '44px', minHeight: '44px', background: '#1f1f26', border: 'none', color: '#fff', borderRadius: '8px', padding: '8px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            {voiceOn ? <Volume2 size={18} /> : <VolumeX size={18} />}
          </button>
          <button
            onClick={() => setPlaying((p) => !p)}
            aria-label={playing ? 'Pause demo' : 'Play demo'}
            style={{ minWidth: '44px', minHeight: '44px', background: '#1f1f26', border: 'none', color: '#fff', borderRadius: '8px', padding: '8px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            {playing ? <Pause size={18} /> : <Play size={18} />}
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '6px', marginTop: '10px' }}>
        {frames.map((f, i) => (
          <button
            key={f.image}
            onClick={() => setIndex(i)}
            aria-label={`Show ${f.caption}`}
            style={{
              flex: 1,
              height: '6px',
              border: 'none',
              borderRadius: '3px',
              cursor: 'pointer',
              backgroundColor: i === index ? '#ff3b30' : '#2a2a34',
            }}
          />
        ))}
      </div>
    </div>
  );
};
