import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, Volume2, VolumeX, SkipForward } from 'lucide-react';
import {
  VoiceCoach,
  audioQueue,
  loadVoiceCoach,
  voiceFileForDrillFrame,
} from '../lib/audioQueue';
import { Language, speechLocale } from '../lib/i18n';
import { getDrillTransform } from '../lib/drills';
import { DEFAULT_GEAR_MODE, GearMode, resolveDrillIdForGear } from '../lib/userProfile';
import { Stance, loadStance } from '../live/reference';

export interface DrillFrame {
  /** File inside the drill folder, e.g. frame-1.png */
  image: string;
  /** Spoken line audio inside public/voice/<gender>/, e.g. voice-1.wav. Optional. */
  audio: string;
  caption: string;
  /** Text for the browser-voice fallback. */
  speech: string;
  /** Optional Tamil text for browser-voice fallback when language === 'ta'. */
  speechTa?: string;
}

export const JAB_CROSS_FRAMES: DrillFrame[] = [
  {
    image: 'frame-1.png',
    audio: 'voice-1.wav',
    caption: '1. Guard',
    speech: 'Start in your guard. Hands up by your chin, chin tucked, feet wider than your shoulders.',
    speechTa: 'உங்கள் கார்ட் நிலையில் தொடங்குங்கள். கைகள் கன்னத்தின் அருகே, தாடை கீழே, கால்கள் தோள்பட்டையை விட அகலமாக இருக்கட்டும்.',
  },
  {
    image: 'frame-2.png',
    audio: 'voice-2.wav',
    caption: '2. Jab',
    speech: 'Jab. Snap the lead hand straight out and bring it back fast. Keep your rear hand glued to your cheek.',
    speechTa: 'ஜாப். முன் கையை நேராக வேகமாக அடித்து திரும்பக் கொண்டு வாருங்கள். பின் கை கன்னத்தில் ஒட்டியிருக்கட்டும்.',
  },
  {
    image: 'frame-3.png',
    audio: 'voice-3.wav',
    caption: '3. Cross',
    speech: 'Cross. Turn your back foot and hip, and throw the rear hand straight down the middle.',
    speechTa: 'கிராஸ். பின் காலையும் இடுப்பையும் சுழற்றி பின் கையை நடுவில் நேராக அடியுங்கள்.',
  },
  {
    image: 'frame-4.png',
    audio: 'voice-4.wav',
    caption: '4. Reset',
    speech: 'Back to your guard. Reset, breathe, and go again.',
    speechTa: 'மீண்டும் கார்ட் நிலைக்கு வாருங்கள். மூச்சு விட்டு அடுத்த காம்போவுக்கு தயாராகுங்கள்.',
  },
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
  /** Selected voice coach folder (defaults to saved device preference). */
  voiceCoach?: VoiceCoach;
  /** Selected language for voice audio and fallback speech. */
  language?: Language;
  /** Session-wide hand gear preference ('bare' default or 'gloves'). */
  gearMode?: GearMode;
  /** Boxer stance: mirrors ONLY the drill picture when 'southpaw'. */
  stance?: Stance;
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
  voiceCoach,
  language = 'en',
  gearMode = DEFAULT_GEAR_MODE,
  stance,
  onComplete,
  onSkip,
}) => {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [voiceOn, setVoiceOn] = useState(initialVoiceOn);
  const [missing, setMissing] = useState<Record<string, boolean>>({});
  const completedRef = useRef(false);

  const activeStance: Stance = stance ?? loadStance();
  const activeVoice: VoiceCoach = voiceCoach ?? loadVoiceCoach();
  const effectiveDrillId = resolveDrillIdForGear(drillId, gearMode);
  const folder = `${base()}drills/${effectiveDrillId}/`;

  useEffect(() => {
    setMissing({});
  }, [effectiveDrillId]);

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

  // Voice: play from public/voice/<female|male>/ via audioQueue, falling back to matching browser voice
  useEffect(() => {
    if (!playing || !voiceOn) return;
    const frame = frames[index];
    const audioFile =
      language === 'ta'
        ? voiceFileForDrillFrame(index, 'ta')
        : frame.audio || voiceFileForDrillFrame(index, 'en');
    const speechText = language === 'ta' && frame.speechTa ? frame.speechTa : frame.speech;
    audioQueue.playNow({
      file: audioFile,
      text: speechText,
      locale: speechLocale(language),
      rate: 1.05,
      voice: activeVoice,
    });
    return () => {
      audioQueue.stop();
    };
  }, [index, playing, voiceOn, frames, activeVoice, language]);

  const frame = frames[index];
  const imageMissing = missing[frame.image];

  return (
    <div
      data-testid="drill-demo"
      style={{ backgroundColor: '#131317', border: '1px solid #23232c', borderRadius: '14px', padding: '16px', marginBottom: '20px' }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px', gap: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <h3 style={{ fontSize: '13px', fontWeight: 800, color: '#a1a1aa', margin: 0, letterSpacing: '0.04em' }}>
            {title.toUpperCase()}
          </h3>
          <span
            data-testid="drill-gear-badge"
            style={{
              fontSize: '10px',
              fontWeight: 800,
              color: gearMode === 'gloves' ? '#ff9500' : '#34c759',
              backgroundColor: gearMode === 'gloves' ? '#241a0e' : '#102216',
              border: `1px solid ${gearMode === 'gloves' ? '#523818' : '#1f4a2c'}`,
              borderRadius: '999px',
              padding: '2px 7px',
              letterSpacing: '0.03em',
            }}
          >
            {gearMode === 'gloves' ? 'With Gloves' : 'Bare Hands'}
          </span>
        </div>
        {onSkip && (
          <button
            onClick={() => {
              audioQueue.stop();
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
          <div data-testid="drill-placeholder" style={{ textAlign: 'center', color: '#a1a1aa', fontSize: '12px', padding: '16px', lineHeight: 1.45 }}>
            <div style={{ fontSize: '11px', fontWeight: 800, color: '#ff9500', letterSpacing: '0.05em', marginBottom: '6px' }}>
              VISUAL GUIDE UNAVAILABLE
            </div>
            <strong style={{ color: '#fff', display: 'block', marginBottom: '4px' }}>{frame.caption}</strong>
            <span>{frame.speech}</span>
          </div>
        ) : (
          <img
            data-testid="drill-frame"
            src={folder + frame.image}
            alt={frame.caption}
            onError={() => setMissing((m) => ({ ...m, [frame.image]: true }))}
            style={{ width: '100%', height: '100%', objectFit: 'contain', transform: getDrillTransform(activeStance) }}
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
