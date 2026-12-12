import React, { useEffect, useState } from 'react';
import { Camera, CameraOff, Pause, Play, SkipForward, Smartphone, Square, Video } from 'lucide-react';
import { WorkoutSegment, resolvePublicUrl } from '../data/workouts';
import { LIMITLESS_BOXING_MOVESET } from '../data/clubs';
import { getCoachMoveClip } from '../data/programs';
import { Language, PROGRAMS_COPY } from '../lib/i18n';
import { formatRoundTimer } from '../live/audio';
import { DEFAULT_GEAR_MODE, GearMode, resolveDrillIdForGear } from '../lib/userProfile';
import { CoachMovePlayer } from './CoachMovePlayer';
import { ExerciseAnimation } from './ExerciseAnimation';

export interface RoundIntroProps {
  segment: WorkoutSegment;
  stepNumber: number;
  totalSteps: number;
  language?: Language;
  gearMode?: GearMode;
  cameraEnabled?: boolean;
  onToggleCamera?: (enabled: boolean) => void;
  onStart: (startMoveIndex?: number) => void;
  onSkip?: () => void;
  onStop?: () => void;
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
 * or a clear move preview card for warm-up/rest/cool-down), instructions, and a Start button.
 */
export const RoundIntro: React.FC<RoundIntroProps> = ({
  segment,
  stepNumber,
  totalSteps,
  language = 'en',
  gearMode = DEFAULT_GEAR_MODE,
  cameraEnabled = false,
  onToggleCamera,
  onStart,
  onSkip,
  onStop,
}) => {
  const [frameIdx, setFrameIdx] = useState(0);
  const [looping, setLooping] = useState(true);
  const [userSelectedMove, setUserSelectedMove] = useState(false);
  const [missingImages, setMissingImages] = useState<Record<string, boolean>>({});
  const programsCopy = PROGRAMS_COPY[language] ?? PROGRAMS_COPY.en;

  // Reset frame index whenever segment or gear changes
  useEffect(() => {
    setFrameIdx(0);
    setLooping(true);
    setUserSelectedMove(false);
    setMissingImages({});
  }, [segment.id, gearMode]);

  const itemCount =
    segment.demo.type === 'frames'
      ? segment.demo.frames.length
      : segment.demo.type === 'card'
        ? segment.demo.moves.length
        : 1;

  useEffect(() => {
    // When user clicks an individual warm-up / cool-down exercise, stay locked on that exercise
    if (!looping || itemCount <= 1 || (segment.demo.type === 'card' && userSelectedMove)) return;
    const intervalMs = segment.demo.type === 'frames' ? 2200 : 3800;
    const id = setInterval(() => {
      setFrameIdx((prev) => (prev + 1) % itemCount);
    }, intervalMs);
    return () => clearInterval(id);
  }, [looping, itemCount, segment.demo.type, userSelectedMove]);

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
      {segment.demo.type === 'coach_clip' ? (
        <div data-testid="round-intro-coach-clip" style={{ marginBottom: '14px' }}>
          {(() => {
            const clip = getCoachMoveClip(segment.demo.moveId);
            if (!clip) return null;
            return (
              <CoachMovePlayer
                moves={[clip]}
                activeIndex={0}
                onChangeIndex={() => undefined}
                coachLabel={LIMITLESS_BOXING_MOVESET.coachName}
                compact
              />
            );
          })()}
        </div>
      ) : segment.demo.type === 'frames' ? (
        <div data-testid="round-intro-frames" style={{ marginBottom: '14px' }}>
          {(() => {
            const frames = segment.demo.frames;
            const current = frames[frameIdx % frames.length];
            const effectiveDrillId = resolveDrillIdForGear(segment.demo.drillId, gearMode);
            const imgKey = `${effectiveDrillId}/${current.image}`;
            const imgUrl = resolvePublicUrl(`drills/${effectiveDrillId}/${current.image}`);
            const isMissing = missingImages[imgKey];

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
                    <div
                      data-testid="round-intro-visual-fallback"
                      style={{ textAlign: 'center', color: '#a1a1aa', fontSize: '13px', padding: '18px', lineHeight: 1.45 }}
                    >
                      <div style={{ fontSize: '11px', fontWeight: 800, color: '#ff9500', letterSpacing: '0.05em', marginBottom: '6px' }}>
                        VISUAL GUIDE UNAVAILABLE
                      </div>
                      <strong style={{ color: '#ffffff', display: 'block', marginBottom: '6px' }}>{current.caption}</strong>
                      <span>{current.speech}</span>
                    </div>
                  ) : (
                    <img
                      data-testid="round-intro-frame-img"
                      src={imgUrl}
                      alt={current.caption}
                      onError={() => setMissingImages((prev) => ({ ...prev, [imgKey]: true }))}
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
                  <div
                    data-testid="round-intro-gear-badge"
                    style={{
                      position: 'absolute',
                      top: '10px',
                      right: '10px',
                      backgroundColor: gearMode === 'gloves' ? 'rgba(36,26,14,0.88)' : 'rgba(16,34,22,0.88)',
                      border: `1px solid ${gearMode === 'gloves' ? '#523818' : '#1f4a2c'}`,
                      borderRadius: '8px',
                      padding: '4px 9px',
                      fontSize: '11px',
                      fontWeight: 800,
                      color: gearMode === 'gloves' ? '#ffb800' : '#34c759',
                    }}
                  >
                    {gearMode === 'gloves' ? 'With Gloves' : 'Bare Hands'}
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
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
            <div>
              <div style={{ fontSize: '11px', fontWeight: 800, color: badge.color, letterSpacing: '0.05em', marginBottom: '2px' }}>
                {segment.demo.badge}
              </div>
              <div style={{ fontSize: '16px', fontWeight: 800, color: '#fff' }}>
                {segment.demo.title}
              </div>
              <div style={{ fontSize: '11px', color: '#8e8e93', marginTop: '2px' }}>
                Tap any exercise below to preview &amp; play its animation
              </div>
            </div>
            <button
              type="button"
              onClick={() => setLooping((p) => !p)}
              aria-label={looping ? 'Pause exercise animation' : 'Play exercise animation'}
              data-testid="round-intro-anim-toggle"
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

          {/* Live Nano Banana / animated character demonstrating the highlighted warm-up, rest, or cool-down move */}
          {(() => {
            const activeMove = segment.demo.moves[frameIdx % segment.demo.moves.length];
            if (!activeMove) return null;
            return (
              <div style={{ marginBottom: '12px' }}>
                <ExerciseAnimation
                  moveName={activeMove.name}
                  cue={activeMove.cue}
                  kind={segment.kind}
                  paused={!looping}
                  images={activeMove.images}
                />
              </div>
            );
          })()}

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {segment.demo.moves.map((move, i, allMoves) => {
              const highlighted = i === frameIdx % allMoves.length;
              return (
                <div
                  key={move.name}
                  style={{
                    display: 'flex',
                    alignItems: 'stretch',
                    gap: '6px',
                  }}
                >
                  <button
                    type="button"
                    data-testid={`intro-move-select-${i}`}
                    onClick={() => {
                      setFrameIdx(i);
                      setUserSelectedMove(true);
                      setLooping(true);
                    }}
                    style={{
                      flex: 1,
                      textAlign: 'left',
                      backgroundColor: highlighted ? '#181824' : '#12121a',
                      border: `1px solid ${highlighted ? badge.color : '#232330'}`,
                      borderRadius: '10px',
                      padding: '10px 12px',
                      cursor: 'pointer',
                      transition: 'border-color 0.2s ease, background-color 0.2s ease',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '3px', gap: '8px' }}>
                      <span style={{ fontSize: '14px', fontWeight: 800, color: '#fff' }}>
                        {i + 1}. {move.name}
                      </span>
                      <span style={{ fontSize: '12px', fontWeight: 700, color: badge.color, whiteSpace: 'nowrap' }}>
                        {formatRoundTimer(move.durationSec)}
                      </span>
                    </div>
                    <div style={{ fontSize: '12px', color: '#a1a1aa', lineHeight: 1.4 }}>{move.cue}</div>
                  </button>
                  {allMoves.length > 1 && (
                    <button
                      type="button"
                      data-testid={`intro-move-play-${i}`}
                      aria-label={`Play ${move.name}`}
                      onClick={() => onStart(i)}
                      style={{
                        minWidth: '52px',
                        borderRadius: '10px',
                        border: `1px solid ${highlighted ? badge.color : '#2e2e3e'}`,
                        backgroundColor: highlighted ? badge.bg : '#161622',
                        color: highlighted ? badge.color : '#d1d1d6',
                        fontSize: '11px',
                        fontWeight: 800,
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '3px',
                        padding: '6px',
                        flexShrink: 0,
                      }}
                    >
                      <Play size={14} fill="currentColor" />
                      <span>Play</span>
                    </button>
                  )}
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
          marginBottom: '12px',
        }}
      >
        <div style={{ fontSize: '11px', fontWeight: 800, color: '#8e8e93', letterSpacing: '0.05em', marginBottom: '4px' }}>
          INSTRUCTIONS
        </div>
        <p style={{ margin: 0, fontSize: '14px', color: '#e4e4e7', lineHeight: 1.45 }}>
          {segment.instructions}
        </p>
      </div>

      {/* Practice round notice when camera scoring is OFF for non-Jab-Cross drills */}
      {segment.kind === 'round' && !segment.supportsCamera && (
        <div
          data-testid="practice-round-notice"
          style={{
            marginBottom: '14px',
            padding: '10px 12px',
            borderRadius: '12px',
            border: '1px solid #262634',
            backgroundColor: '#161620',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
          }}
        >
          <Video size={18} color="#60a5fa" style={{ flexShrink: 0 }} />
          <div>
            <div style={{ fontSize: '13px', fontWeight: 800, color: '#ffffff' }}>
              {programsCopy.practiceRoundNotice}
            </div>
            <div style={{ fontSize: '11px', color: '#a1a1aa' }}>
              {programsCopy.practiceRoundSubtext}
            </div>
          </div>
        </div>
      )}

      {/* Optional live camera toggle ONLY for boxing rounds */}
      {segment.supportsCamera && onToggleCamera && (
        <div style={{ marginBottom: '14px' }}>
          <button
            type="button"
            onClick={() => onToggleCamera(!cameraEnabled)}
            data-testid="round-intro-camera-toggle"
            style={{
              width: '100%',
              minHeight: '48px',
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
                  {cameraEnabled ? 'Live AI Camera Score: ON (auto-starts)' : 'Live AI Camera Score: OFF'}
                </div>
                <div style={{ fontSize: '11px', color: '#a1a1aa' }}>
                  {cameraEnabled
                    ? 'Watch the demo above first. Camera opens with stand & guard setup when you tap Start.'
                    : 'Demo & timer only. Tap to enable live AI camera scoring.'}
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

          {cameraEnabled && (
            <div
              data-testid="camera-stand-guide"
              style={{
                marginTop: '8px',
                backgroundColor: '#101822',
                border: '1px solid #213a5c',
                borderRadius: '12px',
                padding: '10px 12px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px' }}>
                <Smartphone size={14} color="#5e9eff" />
                <span style={{ fontSize: '11px', fontWeight: 800, color: '#5e9eff', letterSpacing: '0.04em' }}>
                  HOW TO GET ACCURATE AI SCORING
                </span>
              </div>
              <ol
                style={{
                  margin: 0,
                  paddingLeft: '16px',
                  fontSize: '12px',
                  color: '#d1d1d6',
                  lineHeight: 1.5,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '2px',
                }}
              >
                <li>Place your phone on a stand (or lean it steady) ~1.5–2 m back at chest height.</li>
                <li>Hold your <strong>Guard Stance</strong> (hands up by cheekbones) so the AI locks on.</li>
                <li>Follow the live cues (Jab &rarr; Cross &rarr; repeat) until the timer ends.</li>
              </ol>
            </div>
          )}
        </div>
      )}

      {/* Primary Start Button */}
      <button
        type="button"
        onClick={() => onStart(segment.demo.type === 'card' && userSelectedMove ? frameIdx : 0)}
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
        {segment.demo.type === 'card' && userSelectedMove && segment.demo.moves[frameIdx]
          ? `Start ${segment.demo.moves[frameIdx].name}`
          : `Start ${segment.name}`}
      </button>

      {(onSkip || onStop) && (
        <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
          {onStop && (
            <button
              type="button"
              onClick={onStop}
              data-testid="round-intro-stop"
              style={{
                flex: 1,
                minHeight: '42px',
                borderRadius: '10px',
                border: '1px solid #523030',
                backgroundColor: '#221414',
                color: '#ff9995',
                fontSize: '13px',
                fontWeight: 800,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
              }}
            >
              <Square size={12} fill="#ff9995" />
              Stop Workout
            </button>
          )}
          {onSkip && (
            <button
              type="button"
              onClick={onSkip}
              data-testid="round-intro-skip"
              style={{
                flex: 1,
                minHeight: '42px',
                borderRadius: '10px',
                border: '1px solid #2a2a38',
                backgroundColor: '#161620',
                color: '#a1a1aa',
                fontSize: '13px',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
              }}
            >
              Skip segment <SkipForward size={14} />
            </button>
          )}
        </div>
      )}
    </div>
  );
};
