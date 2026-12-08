import React from 'react';
import { Sun, SunDim, AlertTriangle } from 'lucide-react';
import type { LightingAssessment } from '../live/cameraReadiness';

export interface LightingGuidanceOverlayProps {
  assessment: LightingAssessment;
  /** True when lighting is unusable and live scoring is actively paused. */
  paused: boolean;
}

/**
 * Live boxing lighting guidance overlay (used on both Box Direct and Guided Workout cameras).
 * Explains WHY scoring is paused when light is missing/backlit/glaring and gives clear,
 * step-by-step instructions so the boxer gets reliable, predictable posture scores.
 */
export const LightingGuidanceOverlay: React.FC<LightingGuidanceOverlayProps> = ({
  assessment,
  paused,
}) => {
  // Subtle non-blocking caution pill when lighting is merely dim
  if (!paused && assessment.condition === 'dim') {
    return (
      <div
        data-testid="lighting-dim-banner"
        style={{
          position: 'absolute',
          top: '56px',
          left: '12px',
          right: '12px',
          backgroundColor: 'rgba(42, 31, 13, 0.92)',
          border: '1px solid #ffb800',
          color: '#fde68a',
          borderRadius: '10px',
          padding: '7px 10px',
          fontSize: '11px',
          fontWeight: 700,
          display: 'flex',
          alignItems: 'center',
          gap: '7px',
          zIndex: 13,
        }}
      >
        <SunDim size={15} color="#ffb800" style={{ flexShrink: 0 }} />
        <span>Dim light detected — face a brighter light for steadier, more accurate scores.</span>
      </div>
    );
  }

  if (!paused) return null;

  const badgeText =
    assessment.condition === 'backlight'
      ? 'STRONG BACKLIGHT · SCORING PAUSED'
      : assessment.condition === 'overexposed'
        ? 'CAMERA GLARE · SCORING PAUSED'
        : 'LOW LIGHT · SCORING PAUSED';

  return (
    <div
      data-testid="lighting-paused-overlay"
      role="alert"
      style={{
        position: 'absolute',
        inset: '12px',
        backgroundColor: 'rgba(10, 10, 15, 0.92)',
        border: '2px solid #ffb800',
        borderRadius: '14px',
        padding: '16px 14px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
        textAlign: 'center',
        zIndex: 15,
        color: '#fff',
      }}
    >
      <div
        style={{
          width: '44px',
          height: '44px',
          borderRadius: '50%',
          backgroundColor: '#2a1f0d',
          border: '1px solid #ffb800',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: '10px',
        }}
      >
        {assessment.condition === 'too_dark' ? (
          <Sun size={22} color="#ffb800" />
        ) : (
          <AlertTriangle size={22} color="#ffb800" />
        )}
      </div>

      <div
        style={{
          fontSize: '11px',
          fontWeight: 900,
          color: '#ffb800',
          letterSpacing: '0.07em',
          marginBottom: '4px',
        }}
      >
        {badgeText}
      </div>

      <div style={{ fontSize: '17px', fontWeight: 900, color: '#fff', marginBottom: '6px', lineHeight: 1.25 }}>
        {assessment.headline}
      </div>

      <p style={{ fontSize: '12px', color: '#e4e4e7', margin: '0 0 12px 0', lineHeight: 1.45, maxWidth: '300px' }}>
        Poor lighting makes body posture tracking unpredictable, so scoring is paused to keep your score accurate.
      </p>

      {assessment.tips.length > 0 && (
        <div
          style={{
            width: '100%',
            maxWidth: '320px',
            backgroundColor: '#161620',
            border: '1px solid #2e2e3e',
            borderRadius: '10px',
            padding: '10px 12px',
            textAlign: 'left',
          }}
        >
          <div style={{ fontSize: '10px', fontWeight: 800, color: '#a1a1aa', letterSpacing: '0.05em', marginBottom: '6px' }}>
            HOW TO FIX LIGHTING
          </div>
          {assessment.tips.map((tip, idx) => (
            <div
              key={idx}
              style={{
                fontSize: '12px',
                color: '#fef3c7',
                lineHeight: 1.4,
                marginBottom: idx < assessment.tips.length - 1 ? '4px' : 0,
              }}
            >
              {idx + 1}. {tip}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
