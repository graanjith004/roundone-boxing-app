import React, { useEffect, useState } from 'react';
import { SegmentKind, resolvePublicUrl } from '../data/workouts';

export type ExerciseAnimKey =
  | 'arm-circles'
  | 'shoulder-rolls'
  | 'jumping-jacks'
  | 'shadow-footwork'
  | 'shoulder-stretch'
  | 'triceps-chest'
  | 'hip-calf'
  | 'recovery-breathing'
  | 'shake-out';

export function resolveExerciseAnimKey(moveName: string): ExerciseAnimKey {
  const n = moveName.toLowerCase();
  if (n.includes('arm circle')) return 'arm-circles';
  if (n.includes('shoulder roll')) return 'shoulder-rolls';
  if (n.includes('jumping jack')) return 'jumping-jacks';
  if (n.includes('footwork')) return 'shadow-footwork';
  if (n.includes('cross-body') || n.includes('shoulder stretch')) return 'shoulder-stretch';
  if (n.includes('triceps') || n.includes('chest')) return 'triceps-chest';
  if (n.includes('hip') || n.includes('calf')) return 'hip-calf';
  if (n.includes('breathing')) return 'recovery-breathing';
  return 'shake-out';
}

export interface ExerciseAnimationProps {
  moveName: string;
  cue?: string;
  kind?: SegmentKind;
  paused?: boolean;
  /** Sequential Nano Banana bare-hand demonstration frames (animates smoothly when available). */
  images?: string[];
}

const ACCENT: Record<SegmentKind, string> = {
  warmup: '#ff9500',
  round: '#ff3b30',
  rest: '#34c759',
  cooldown: '#5e9eff',
};

const ANIM_STYLES = `
@keyframes r1-arm-circle-l {
  0%   { transform: rotate(0deg); }
  100% { transform: rotate(-360deg); }
}
@keyframes r1-arm-circle-r {
  0%   { transform: rotate(0deg); }
  100% { transform: rotate(360deg); }
}
@keyframes r1-shrug-shoulders {
  0%, 100% { transform: translate(0px, 0px); }
  30%      { transform: translate(0px, -11px); }
  60%      { transform: translate(0px, -6px) scaleX(0.95); }
  85%      { transform: translate(0px, 3px) scaleX(1.03); }
}
@keyframes r1-jj-body {
  0%, 100% { transform: translateY(0px); }
  50%      { transform: translateY(-14px); }
}
@keyframes r1-jj-arm-l {
  0%, 100% { transform: rotate(12deg); }
  50%      { transform: rotate(150deg); }
}
@keyframes r1-jj-arm-r {
  0%, 100% { transform: rotate(-12deg); }
  50%      { transform: rotate(-150deg); }
}
@keyframes r1-jj-leg-l {
  0%, 100% { transform: rotate(2deg); }
  50%      { transform: rotate(24deg); }
}
@keyframes r1-jj-leg-r {
  0%, 100% { transform: rotate(-2deg); }
  50%      { transform: rotate(-24deg); }
}
@keyframes r1-footwork-step {
  0%, 100% { transform: translate(0px, 0px); }
  18%      { transform: translate(-14px, -7px); }
  36%      { transform: translate(-14px, 0px); }
  54%      { transform: translate(12px, -7px); }
  72%      { transform: translate(12px, 0px); }
  88%      { transform: translate(0px, -5px); }
}
@keyframes r1-cross-stretch-arm {
  0%, 100% { transform: rotate(-6deg); }
  50%      { transform: rotate(6deg); }
}
@keyframes r1-triceps-pulse {
  0%, 100% { transform: translateY(0px) rotate(0deg); }
  50%      { transform: translateY(-4px) rotate(-4deg); }
}
@keyframes r1-lunge-sink {
  0%, 100% { transform: translateY(0px); }
  50%      { transform: translateY(9px); }
}
@keyframes r1-breathe-ring {
  0%, 100% { transform: scale(0.72); opacity: 0.28; }
  40%      { transform: scale(1.16); opacity: 0.65; }
}
@keyframes r1-breathe-arm-l {
  0%, 100% { transform: rotate(14deg); }
  40%      { transform: rotate(118deg); }
}
@keyframes r1-breathe-arm-r {
  0%, 100% { transform: rotate(-14deg); }
  40%      { transform: rotate(-118deg); }
}
@keyframes r1-shake-l {
  0%, 100% { transform: rotate(10deg); }
  25%      { transform: rotate(22deg); }
  50%      { transform: rotate(6deg); }
  75%      { transform: rotate(20deg); }
}
@keyframes r1-shake-r {
  0%, 100% { transform: rotate(-10deg); }
  25%      { transform: rotate(-22deg); }
  50%      { transform: rotate(-6deg); }
  75%      { transform: rotate(-20deg); }
}
`;

export const ExerciseAnimation: React.FC<ExerciseAnimationProps> = ({
  moveName,
  cue,
  kind = 'warmup',
  paused = false,
  images = [],
}) => {
  const animKey = resolveExerciseAnimKey(moveName);
  const accent = ACCENT[kind];
  const [phaseTick, setPhaseTick] = useState(0);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const validImages = images.filter((src) => Boolean(src) && !failedImages[src]);
  const useNanoFrames = validImages.length > 0;

  // Frame cadence matched to each exercise's real physical tempo
  const frameIntervalMs =
    animKey === 'jumping-jacks'
      ? 950
      : animKey === 'arm-circles' || animKey === 'shoulder-rolls' || animKey === 'shadow-footwork'
        ? 1350
        : animKey === 'recovery-breathing'
          ? 2400
          : 2200;

  useEffect(() => {
    setPhaseTick(0);
    if (paused) return;
    const id = setInterval(() => {
      setPhaseTick((p) => p + 1);
    }, frameIntervalMs);
    return () => clearInterval(id);
  }, [animKey, paused, frameIntervalMs]);

  const activePhotoIdx = validImages.length > 0 ? phaseTick % validImages.length : 0;

  const playState = paused ? 'paused' : 'running';

  const getMotionCueLabel = (): string => {
    switch (animKey) {
      case 'arm-circles':
        return phaseTick % 2 === 0 ? 'Forward circles — arms straight' : 'Reverse circles — open shoulders';
      case 'shoulder-rolls':
        return phaseTick % 2 === 0 ? 'Lift up & roll shoulders back' : 'Drop shoulders low & relax neck';
      case 'jumping-jacks':
        return 'Jump out arms overhead · Snap back together';
      case 'shadow-footwork':
        return 'Hands high · Light bounce on balls of feet';
      case 'shoulder-stretch':
        return phaseTick % 2 === 0 ? 'Right arm across chest — gentle hold' : 'Switch — Left arm across chest';
      case 'triceps-chest':
        return phaseTick % 2 === 0 ? 'Overhead triceps stretch — hold gently' : 'Clasp behind back — open chest';
      case 'hip-calf':
        return phaseTick % 2 === 0 ? 'Left leg forward lunge — press back heel' : 'Switch — Right leg forward lunge';
      case 'recovery-breathing': {
        const step = phaseTick % 5;
        return step < 2 ? 'Inhale slowly through nose (4 counts)...' : 'Exhale calmly through mouth (6 counts)...';
      }
      case 'shake-out':
      default:
        return 'Shake out loose arms & breathe deep';
    }
  };

  const switchedSide = phaseTick % 2 === 1;
  const skin = '#e6b18a';
  const hair = '#18181f';
  const tank = '#2d313c';
  const shorts = '#171920';
  const shoe = '#101218';

  const renderCharacter = () => {
    if (animKey === 'hip-calf') {
      // Side-profile lunge figure (mirrors smoothly when switching sides)
      return (
        <g transform={switchedSide ? 'translate(260, 0) scale(-1, 1)' : undefined}>
          {/* Ground mat */}
          <ellipse cx="130" cy="182" rx="74" ry="8" fill="rgba(0,0,0,0.45)" />
          <g
            style={{
              animation: 'r1-lunge-sink 2.6s ease-in-out infinite',
              animationPlayState: playState,
            }}
          >
            {/* Back extended leg (calf stretch) */}
            <path d="M 118 118 L 88 148 L 66 176" stroke={skin} strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <path d="M 118 118 L 101 135" stroke={shorts} strokeWidth="14" strokeLinecap="round" fill="none" />
            <ellipse cx="62" cy="178" rx="11" ry="5" fill={shoe} />

            {/* Front bent lunge leg */}
            <path d="M 128 118 L 160 138 L 162 175" stroke={skin} strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <path d="M 128 118 L 146 129" stroke={shorts} strokeWidth="14" strokeLinecap="round" fill="none" />
            <ellipse cx="168" cy="178" rx="11" ry="5" fill={shoe} />

            {/* Torso */}
            <rect x="114" y="68" width="22" height="48" rx="10" fill={tank} />
            {/* Arms resting on hips/thigh */}
            <path d="M 126 78 L 144 98 L 138 115" stroke={skin} strokeWidth="8.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <circle cx="138" cy="116" r="5" fill={skin} />

            {/* Head */}
            <circle cx="126" cy="48" r="14" fill={skin} />
            <path d="M 113 44 Q 124 31 139 40 Q 134 36 115 47 Z" fill={hair} />
          </g>
          {/* Stretch arrow cue */}
          <path d="M 54 166 L 74 166" stroke={accent} strokeWidth="2.5" strokeLinecap="round" strokeDasharray="3 3" />
          <text x="130" y="22" textAnchor="middle" fill={accent} fontSize="10" fontWeight="800" letterSpacing="0.06em">
            {switchedSide ? 'RIGHT LEG FORWARD' : 'LEFT LEG FORWARD'}
          </text>
        </g>
      );
    }

    if (animKey === 'shadow-footwork') {
      // Orthodox guard boxer bouncing light on feet
      return (
        <g>
          <ellipse cx="130" cy="182" rx="64" ry="8" fill="rgba(0,0,0,0.45)" />
          {/* Footwork floor arrows */}
          <path d="M 74 182 L 58 182 M 186 182 L 202 182" stroke={accent} strokeWidth="2.5" strokeLinecap="round" opacity="0.7" />
          <g
            style={{
              animation: 'r1-footwork-step 2.2s ease-in-out infinite',
              animationPlayState: playState,
            }}
          >
            {/* Legs in boxing stance */}
            <path d="M 118 118 L 106 148 L 96 176" stroke={skin} strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <path d="M 142 118 L 154 148 L 162 176" stroke={skin} strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <path d="M 114 112 L 146 112 L 152 136 L 132 136 L 130 125 L 128 136 L 108 136 Z" fill={shorts} />
            <ellipse cx="94" cy="178" rx="10" ry="5" fill={shoe} />
            <ellipse cx="164" cy="178" rx="10" ry="5" fill={shoe} />

            {/* Torso */}
            <rect x="112" y="64" width="36" height="50" rx="11" fill={tank} />
            {/* Head */}
            <circle cx="130" cy="46" r="14" fill={skin} />
            <path d="M 116 42 Q 130 28 144 42 Q 130 37 116 42 Z" fill={hair} />

            {/* High guard bare fists */}
            <path d="M 113 73 L 104 95 L 118 62" stroke={skin} strokeWidth="8.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <path d="M 147 73 L 154 95 L 142 62" stroke={skin} strokeWidth="8.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <circle cx="118" cy="59" r="6" fill={skin} stroke={accent} strokeWidth="1.5" />
            <circle cx="142" cy="59" r="6" fill={skin} stroke={accent} strokeWidth="1.5" />
          </g>
        </g>
      );
    }

    if (animKey === 'shoulder-stretch') {
      return (
        <g transform={switchedSide ? 'translate(260, 0) scale(-1, 1)' : undefined}>
          <ellipse cx="130" cy="182" rx="54" ry="7" fill="rgba(0,0,0,0.45)" />
          {/* Standing legs */}
          <path d="M 119 116 L 116 176" stroke={skin} strokeWidth="11" strokeLinecap="round" />
          <path d="M 141 116 L 144 176" stroke={skin} strokeWidth="11" strokeLinecap="round" />
          <path d="M 112 112 L 148 112 L 151 138 L 132 138 L 130 126 L 128 138 L 109 138 Z" fill={shorts} />
          <ellipse cx="114" cy="178" rx="10" ry="5" fill={shoe} />
          <ellipse cx="146" cy="178" rx="10" ry="5" fill={shoe} />

          {/* Torso + Head */}
          <rect x="112" y="64" width="36" height="50" rx="11" fill={tank} />
          <circle cx="130" cy="45" r="14" fill={skin} />
          <path d="M 116 41 Q 130 27 144 41 Q 130 36 116 41 Z" fill={hair} />

          {/* Animated cross-body pull */}
          <g
            style={{
              transformOrigin: '130px 76px',
              animation: 'r1-cross-stretch-arm 2.4s ease-in-out infinite',
              animationPlayState: playState,
            }}
          >
            {/* Straight arm across chest */}
            <path d="M 148 74 L 100 78" stroke={skin} strokeWidth="9" strokeLinecap="round" />
            <circle cx="98" cy="78" r="5" fill={skin} />
            {/* Supporting opposite arm hooking elbow */}
            <path d="M 112 74 L 108 98 L 122 82" stroke={skin} strokeWidth="8.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <circle cx="123" cy="80" r="5" fill={skin} stroke={accent} strokeWidth="1.5" />
          </g>
        </g>
      );
    }

    if (animKey === 'triceps-chest') {
      return (
        <g>
          <ellipse cx="130" cy="182" rx="54" ry="7" fill="rgba(0,0,0,0.45)" />
          <path d="M 119 116 L 116 176" stroke={skin} strokeWidth="11" strokeLinecap="round" />
          <path d="M 141 116 L 144 176" stroke={skin} strokeWidth="11" strokeLinecap="round" />
          <path d="M 112 112 L 148 112 L 151 138 L 132 138 L 130 126 L 128 138 L 109 138 Z" fill={shorts} />
          <ellipse cx="114" cy="178" rx="10" ry="5" fill={shoe} />
          <ellipse cx="146" cy="178" rx="10" ry="5" fill={shoe} />

          <rect x="112" y="64" width="36" height="50" rx="11" fill={tank} />
          <circle cx="130" cy="46" r="14" fill={skin} />
          <path d="M 116 42 Q 130 28 144 42 Q 130 37 116 42 Z" fill={hair} />

          {switchedSide ? (
            /* Chest opener: both arms sweeping wide and back */
            <g
              style={{
                transformOrigin: '130px 76px',
                animation: 'r1-triceps-pulse 2.4s ease-in-out infinite',
                animationPlayState: playState,
              }}
            >
              <path d="M 113 74 L 84 94 L 98 110" stroke={skin} strokeWidth="8.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
              <path d="M 147 74 L 176 94 L 162 110" stroke={skin} strokeWidth="8.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
              <circle cx="130" cy="86" r="18" fill="none" stroke={accent} strokeWidth="2" strokeDasharray="4 4" opacity="0.7" />
            </g>
          ) : (
            /* Overhead triceps stretch */
            <g
              style={{
                transformOrigin: '130px 58px',
                animation: 'r1-triceps-pulse 2.2s ease-in-out infinite',
                animationPlayState: playState,
              }}
            >
              <path d="M 146 72 L 148 30 L 130 40" stroke={skin} strokeWidth="8.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
              <path d="M 114 72 L 116 38 L 146 30" stroke={skin} strokeWidth="8.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
              <circle cx="147" cy="29" r="5.5" fill={skin} stroke={accent} strokeWidth="1.5" />
            </g>
          )}
        </g>
      );
    }

    // Front-facing athletic character for Arm Circles, Shoulder Rolls, Jumping Jacks, Deep Breathing, Shake-out
    const bodyAnim =
      animKey === 'jumping-jacks'
        ? { animation: 'r1-jj-body 1.05s ease-in-out infinite', animationPlayState: playState }
        : undefined;

    const shoulderAnim =
      animKey === 'shoulder-rolls'
        ? {
            transformOrigin: '130px 74px',
            animation: 'r1-shrug-shoulders 1.8s ease-in-out infinite',
            animationPlayState: playState,
          }
        : undefined;

    const leftArmAnim =
      animKey === 'arm-circles'
        ? {
            transformOrigin: '112px 74px',
            animation: `r1-arm-circle-l 1.9s linear infinite ${switchedSide ? 'reverse' : 'normal'}`,
            animationPlayState: playState,
          }
        : animKey === 'jumping-jacks'
          ? {
              transformOrigin: '112px 74px',
              animation: 'r1-jj-arm-l 1.05s ease-in-out infinite',
              animationPlayState: playState,
            }
          : animKey === 'recovery-breathing'
            ? {
                transformOrigin: '112px 74px',
                animation: 'r1-breathe-arm-l 5.0s ease-in-out infinite',
                animationPlayState: playState,
              }
            : animKey === 'shake-out'
              ? {
                  transformOrigin: '112px 74px',
                  animation: 'r1-shake-l 0.7s ease-in-out infinite',
                  animationPlayState: playState,
                }
              : undefined;

    const rightArmAnim =
      animKey === 'arm-circles'
        ? {
            transformOrigin: '148px 74px',
            animation: `r1-arm-circle-r 1.9s linear infinite ${switchedSide ? 'reverse' : 'normal'}`,
            animationPlayState: playState,
          }
        : animKey === 'jumping-jacks'
          ? {
              transformOrigin: '148px 74px',
              animation: 'r1-jj-arm-r 1.05s ease-in-out infinite',
              animationPlayState: playState,
            }
          : animKey === 'recovery-breathing'
            ? {
                transformOrigin: '148px 74px',
                animation: 'r1-breathe-arm-r 5.0s ease-in-out infinite',
                animationPlayState: playState,
              }
            : animKey === 'shake-out'
              ? {
                  transformOrigin: '148px 74px',
                  animation: 'r1-shake-r 0.7s ease-in-out infinite',
                  animationPlayState: playState,
                }
              : undefined;

    const leftLegAnim =
      animKey === 'jumping-jacks'
        ? {
            transformOrigin: '119px 118px',
            animation: 'r1-jj-leg-l 1.05s ease-in-out infinite',
            animationPlayState: playState,
          }
        : undefined;

    const rightLegAnim =
      animKey === 'jumping-jacks'
        ? {
            transformOrigin: '141px 118px',
            animation: 'r1-jj-leg-r 1.05s ease-in-out infinite',
            animationPlayState: playState,
          }
        : undefined;

    return (
      <g>
        {/* Breathing halo for deep recovery / shake-out */}
        {(animKey === 'recovery-breathing' || animKey === 'shake-out') && (
          <circle
            cx="130"
            cy="95"
            r="56"
            fill="none"
            stroke={accent}
            strokeWidth="3"
            style={{
              transformOrigin: '130px 95px',
              animation: 'r1-breathe-ring 5s ease-in-out infinite',
              animationPlayState: playState,
            }}
          />
        )}

        {/* Motion orbit guides for arm circles */}
        {animKey === 'arm-circles' && (
          <>
            <circle cx="112" cy="74" r="40" fill="none" stroke={accent} strokeWidth="1.6" strokeDasharray="4 5" opacity="0.45" />
            <circle cx="148" cy="74" r="40" fill="none" stroke={accent} strokeWidth="1.6" strokeDasharray="4 5" opacity="0.45" />
          </>
        )}

        {/* Floor shadow */}
        <ellipse cx="130" cy="182" rx="54" ry="7" fill="rgba(0,0,0,0.45)" />

        <g style={bodyAnim}>
          {/* Left Leg */}
          <g style={leftLegAnim}>
            <path d="M 119 116 L 116 175" stroke={skin} strokeWidth="11" strokeLinecap="round" />
            <path d="M 119 116 L 117 137" stroke={shorts} strokeWidth="14" strokeLinecap="round" />
            <ellipse cx="114" cy="177" rx="10" ry="5" fill={shoe} />
          </g>

          {/* Right Leg */}
          <g style={rightLegAnim}>
            <path d="M 141 116 L 144 175" stroke={skin} strokeWidth="11" strokeLinecap="round" />
            <path d="M 141 116 L 143 137" stroke={shorts} strokeWidth="14" strokeLinecap="round" />
            <ellipse cx="146" cy="177" rx="10" ry="5" fill={shoe} />
          </g>

          {/* Shorts waist */}
          <rect x="111" y="108" width="38" height="18" rx="6" fill={shorts} />

          {/* Torso */}
          <rect x="112" y="64" width="36" height="48" rx="11" fill={tank} />

          {/* Shoulders + Arms */}
          <g style={shoulderAnim}>
            {/* Shoulder roll arrows */}
            {animKey === 'shoulder-rolls' && (
              <>
                <circle cx="104" cy="70" r="9" fill="none" stroke={accent} strokeWidth="2" strokeDasharray="3 3" opacity="0.8" />
                <circle cx="156" cy="70" r="9" fill="none" stroke={accent} strokeWidth="2" strokeDasharray="3 3" opacity="0.8" />
              </>
            )}

            {/* Left arm (extends straight down from 112,74 by default, rotated by keyframes) */}
            <g style={leftArmAnim}>
              <path
                d={animKey === 'arm-circles' ? 'M 112 74 L 72 74' : 'M 112 74 L 104 114'}
                stroke={skin}
                strokeWidth="8.5"
                strokeLinecap="round"
              />
              <circle
                cx={animKey === 'arm-circles' ? 70 : 103}
                cy={animKey === 'arm-circles' ? 74 : 116}
                r="5.2"
                fill={skin}
                stroke={accent}
                strokeWidth="1.3"
              />
            </g>

            {/* Right arm */}
            <g style={rightArmAnim}>
              <path
                d={animKey === 'arm-circles' ? 'M 148 74 L 188 74' : 'M 148 74 L 156 114'}
                stroke={skin}
                strokeWidth="8.5"
                strokeLinecap="round"
              />
              <circle
                cx={animKey === 'arm-circles' ? 190 : 157}
                cy={animKey === 'arm-circles' ? 74 : 116}
                r="5.2"
                fill={skin}
                stroke={accent}
                strokeWidth="1.3"
              />
            </g>
          </g>

          {/* Head */}
          <circle cx="130" cy="45" r="14" fill={skin} />
          <path d="M 116 41 Q 130 27 144 41 Q 130 36 116 41 Z" fill={hair} />
        </g>
      </g>
    );
  };

  return (
    <div
      data-testid="exercise-animation"
      data-exercise={animKey}
      style={{
        position: 'relative',
        width: '100%',
        aspectRatio: '4/3',
        background: 'radial-gradient(circle at 50% 35%, #1d202d 0%, #0b0c12 80%)',
        borderRadius: '12px',
        border: `1px solid ${accent}55`,
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <style>{ANIM_STYLES}</style>

      {/* Top left live exercise pill */}
      <div
        style={{
          position: 'absolute',
          top: '10px',
          left: '10px',
          backgroundColor: 'rgba(0,0,0,0.72)',
          border: `1px solid ${accent}77`,
          borderRadius: '8px',
          padding: '4px 9px',
          fontSize: '11px',
          fontWeight: 800,
          color: '#fff',
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          zIndex: 4,
        }}
      >
        <span
          style={{
            width: '7px',
            height: '7px',
            borderRadius: '50%',
            backgroundColor: paused ? '#8e8e93' : accent,
            display: 'inline-block',
          }}
        />
        {moveName}
      </div>

      {/* Top right Bare Hands badge */}
      <div
        style={{
          position: 'absolute',
          top: '10px',
          right: '10px',
          backgroundColor: 'rgba(16,34,22,0.85)',
          border: '1px solid #1f4a2c',
          borderRadius: '8px',
          padding: '3px 8px',
          fontSize: '10px',
          fontWeight: 800,
          color: '#34c759',
          zIndex: 4,
        }}
      >
        {useNanoFrames ? 'Bare Hands · Live Motion' : 'Bare Hands · Animated'}
      </div>

      {useNanoFrames ? (
        <div
          data-testid="exercise-nano-frames"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            overflow: 'hidden',
            zIndex: 1,
          }}
        >
          {validImages.map((img, i) => {
            const isActive = i === activePhotoIdx;
            const kineticTransform =
              !paused && isActive
                ? animKey === 'jumping-jacks'
                  ? i % 2 === 1
                    ? 'scale(1.03) translateY(-4px)'
                    : 'scale(1.0) translateY(0px)'
                  : animKey === 'shadow-footwork'
                    ? i % 2 === 1
                      ? 'scale(1.02) translateX(4px)'
                      : 'scale(1.02) translateX(-4px)'
                    : animKey === 'recovery-breathing'
                      ? i % 2 === 0
                        ? 'scale(1.03)'
                        : 'scale(0.99)'
                      : 'scale(1.015)'
                : 'scale(1.0)';
            return (
              <img
                key={img}
                src={resolvePublicUrl(img)}
                alt={`${moveName} pose ${i + 1}`}
                onError={() => setFailedImages((prev) => ({ ...prev, [img]: true }))}
                style={{
                  position: 'absolute',
                  inset: 0,
                  width: '100%',
                  height: '100%',
                  objectFit: 'contain',
                  opacity: isActive ? 1 : 0,
                  transform: kineticTransform,
                  transition: 'opacity 320ms ease-in-out, transform 650ms ease-in-out',
                  pointerEvents: 'none',
                }}
              />
            );
          })}
        </div>
      ) : (
        <svg
          viewBox="0 0 260 200"
          role="img"
          aria-label={`Animated demonstration of ${moveName}`}
          style={{ width: '100%', height: '82%', maxHeight: '220px' }}
        >
          {renderCharacter()}
        </svg>
      )}

      {/* Bottom synchronized live motion instruction */}
      <div
        data-testid="exercise-animation-cue"
        style={{
          position: 'absolute',
          bottom: '8px',
          left: '10px',
          right: '10px',
          backgroundColor: 'rgba(10,10,16,0.86)',
          border: '1px solid #262636',
          borderRadius: '8px',
          padding: '6px 10px',
          textAlign: 'center',
          zIndex: 4,
        }}
      >
        <div style={{ fontSize: '11px', fontWeight: 800, color: accent }}>
          {getMotionCueLabel()}
        </div>
        {cue && (
          <div style={{ fontSize: '11px', color: '#d1d1d6', marginTop: '2px', lineHeight: 1.3 }}>
            {cue}
          </div>
        )}
      </div>
    </div>
  );
};
