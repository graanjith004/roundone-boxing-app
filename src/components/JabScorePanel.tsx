import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  Trophy,
  TrendingUp,
  EyeOff,
  ShieldCheck,
} from 'lucide-react';
import type { JabAssessment, CriterionEvaluation } from '../live/jabAnalyzer';
import type { AttemptProgressSummary } from '../live/attemptHistory';
import {
  MovementPhaseId,
  ReferencePhasePose,
  STANDARD_JAB_PHASES,
  getReferenceProfile,
} from '../live/referenceLibrary';

export interface JabScorePanelProps {
  assessment: JabAssessment;
  progress: AttemptProgressSummary;
  onRetry?: () => void;
}

const CONFIDENCE_COLORS: Record<'High' | 'Medium' | 'Low', { bg: string; border: string; text: string }> = {
  High: { bg: '#0d2818', border: '#1e4a2b', text: '#34c759' },
  Medium: { bg: '#2a1f0d', border: '#5a4318', text: '#ffb800' },
  Low: { bg: '#2b1414', border: '#632222', text: '#ff453a' },
};

function scoreColor(score: number): string {
  if (score >= 80) return '#34c759';
  if (score >= 62) return '#ffb800';
  return '#ff453a';
}

/**
 * Compact normalized SVG skeleton renderer for side-by-side phase comparison (Phase 15).
 * Maps body-relative coordinates (torsoHeight = 1.0, shoulderMid = (0, 0)) into a 140x150 viewBox.
 */
const MiniSkeletonSvg: React.FC<{
  joints: ReferencePhasePose['joints'];
  strokeColor: string;
  label: string;
}> = ({ joints, strokeColor, label }) => {
  const mapPt = (p: { x: number; y: number }) => ({
    x: 48 + p.x * 54,
    y: 52 + p.y * 54,
  });

  const head = mapPt(joints.head);
  const ls = mapPt(joints.leadShoulder);
  const rs = mapPt(joints.rearShoulder);
  const le = mapPt(joints.leadElbow);
  const re = mapPt(joints.rearElbow);
  const lw = mapPt(joints.leadWrist);
  const rw = mapPt(joints.rearWrist);
  const lh = mapPt(joints.leadHip);
  const rh = mapPt(joints.rearHip);

  const bones: Array<[{ x: number; y: number }, { x: number; y: number }, boolean?]> = [
    [rs, ls],
    [rs, rh],
    [ls, lh],
    [rh, lh],
    [rs, re],
    [re, rw],
    [ls, le, true],
    [le, lw, true],
  ];

  return (
    <div style={{ textAlign: 'center', flex: 1 }}>
      <div style={{ fontSize: '10px', fontWeight: 800, color: '#a1a1aa', marginBottom: '4px', letterSpacing: '0.04em' }}>
        {label}
      </div>
      <svg
        viewBox="0 0 140 130"
        style={{
          width: '100%',
          height: '115px',
          backgroundColor: '#0e0e14',
          borderRadius: '10px',
          border: '1px solid #242432',
        }}
      >
        {/* Target horizontal chin/shoulder guide line */}
        <line x1="8" y1="44" x2="132" y2="44" stroke="#222230" strokeDasharray="3 3" strokeWidth="1" />
        {/* Head */}
        <circle cx={head.x} cy={head.y} r="8" fill="none" stroke={strokeColor} strokeWidth="2.2" />
        {/* Skeleton bones */}
        {bones.map(([a, b, isLead], idx) => (
          <line
            key={idx}
            x1={a.x}
            y1={a.y}
            x2={b.x}
            y2={b.y}
            stroke={isLead ? '#ff9500' : strokeColor}
            strokeWidth={isLead ? 3 : 2.2}
            strokeLinecap="round"
          />
        ))}
        {/* Fists highlighted */}
        <circle cx={lw.x} cy={lw.y} r="4.5" fill="#ff9500" />
        <circle cx={rw.x} cy={rw.y} r="4" fill={strokeColor} />
      </svg>
    </div>
  );
};

export const JabScorePanel: React.FC<JabScorePanelProps> = ({ assessment, progress, onRetry }) => {
  const [animatedScore, setAnimatedScore] = useState<number>(assessment.score ?? 0);
  const [selectedPhase, setSelectedPhase] = useState<MovementPhaseId>('peak_extension');
  const [showTechDetails, setShowTechDetails] = useState(false);

  const profile = getReferenceProfile('jab');
  const confStyle = CONFIDENCE_COLORS[assessment.confidence.level];

  // Smooth animated score reveal (only when genuinely scored)
  useEffect(() => {
    if (!assessment.scored || assessment.score === null) {
      setAnimatedScore(0);
      return;
    }
    const target = assessment.score;
    if (typeof window === 'undefined' || typeof requestAnimationFrame === 'undefined') {
      setAnimatedScore(target);
      return;
    }
    let rafId = 0;
    const startMs = performance.now();
    const durationMs = 450;
    const tick = (now: number) => {
      const t = Math.min(1, (now - startMs) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      setAnimatedScore(Math.round(target * eased));
      if (t < 1) rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [assessment]);

  const activeRefPhase =
    STANDARD_JAB_PHASES.find((p) => p.phase === selectedPhase) ?? STANDARD_JAB_PHASES[3];
  const userPhasePose = assessment.phasePoses[selectedPhase];

  // Unscored / Rejected / Low Confidence Card (NEVER fabricates a score!)
  if (!assessment.scored || assessment.score === null) {
    return (
      <div
        data-testid="jab-assessment-unscored"
        style={{
          backgroundColor: '#171214',
          border: '1px solid #5e2626',
          borderRadius: '14px',
          padding: '16px',
          marginTop: '12px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#ff9500', fontWeight: 800, fontSize: '13px' }}>
            <AlertCircle size={16} />
            NO SCORE GENERATED
          </div>
          <span
            data-testid="analysis-confidence-badge"
            style={{
              fontSize: '11px',
              fontWeight: 800,
              backgroundColor: confStyle.bg,
              border: `1px solid ${confStyle.border}`,
              color: confStyle.text,
              borderRadius: '999px',
              padding: '2px 9px',
            }}
          >
            Confidence: {assessment.confidence.level}
          </span>
        </div>
        <div style={{ fontSize: '16px', fontWeight: 900, color: '#fff', marginBottom: '6px' }}>
          {assessment.headline}
        </div>
        {assessment.actionableInstruction && (
          <p style={{ fontSize: '13px', color: '#fecaca', margin: '0 0 12px 0', lineHeight: 1.45 }}>
            {assessment.actionableInstruction}
          </p>
        )}
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            data-testid="jab-retry-btn"
            style={{
              width: '100%',
              minHeight: '44px',
              backgroundColor: '#ff3b30',
              color: '#fff',
              border: 'none',
              borderRadius: '10px',
              fontSize: '14px',
              fontWeight: 800,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
            }}
          >
            <RotateCcw size={15} />
            Try Again
          </button>
        )}
      </div>
    );
  }

  const recentAttempts = progress.attempts.slice(-5);

  return (
    <div
      data-testid="jab-assessment-card"
      style={{
        backgroundColor: '#121218',
        border: '1px solid #2c2c3c',
        borderRadius: '16px',
        padding: '16px',
        marginTop: '12px',
        display: 'flex',
        flexDirection: 'column',
        gap: '14px',
      }}
    >
      {/* 1. Score & Confidence Header (Strictly Separate!) */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
        <div>
          <div style={{ fontSize: '11px', fontWeight: 800, color: '#a1a1aa', letterSpacing: '0.06em' }}>
            JAB TECHNIQUE SCORE &bull; {assessment.stance.toUpperCase()} &bull; {assessment.cameraAngle.toUpperCase()}
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px', marginTop: '2px' }}>
            <span
              data-testid="jab-score-value"
              style={{ fontSize: '52px', fontWeight: 900, lineHeight: 1, color: scoreColor(assessment.score) }}
            >
              {animatedScore}
            </span>
            <span style={{ fontSize: '18px', fontWeight: 700, color: '#71717a' }}>/ 100</span>
          </div>
        </div>

        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: '10px', fontWeight: 700, color: '#8e8e93', marginBottom: '4px' }}>
            ANALYSIS CONFIDENCE
          </div>
          <span
            data-testid="analysis-confidence-badge"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              fontSize: '12px',
              fontWeight: 800,
              backgroundColor: confStyle.bg,
              border: `1px solid ${confStyle.border}`,
              color: confStyle.text,
              borderRadius: '999px',
              padding: '4px 10px',
            }}
          >
            <ShieldCheck size={13} />
            {assessment.confidence.level} ({assessment.confidence.score}%)
          </span>
        </div>
      </div>

      {/* 2. Simple Evidence-Based Feedback First (Phase 13) */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {assessment.feedback.good.length > 0 && (
          <div
            data-testid="jab-feedback-good"
            style={{
              backgroundColor: '#0d2215',
              border: '1px solid #1d462b',
              borderRadius: '10px',
              padding: '10px 12px',
            }}
          >
            <div style={{ fontSize: '11px', fontWeight: 800, color: '#34c759', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '5px' }}>
              <CheckCircle2 size={13} /> GOOD
            </div>
            {assessment.feedback.good.map((line, i) => (
              <div key={i} style={{ fontSize: '12px', color: '#dcfce7', lineHeight: 1.4 }}>
                &bull; {line}
              </div>
            ))}
          </div>
        )}

        {assessment.feedback.needsImprovement.length > 0 && (
          <div
            data-testid="jab-feedback-improve"
            style={{
              backgroundColor: '#241415',
              border: '1px solid #522325',
              borderRadius: '10px',
              padding: '10px 12px',
            }}
          >
            <div style={{ fontSize: '11px', fontWeight: 800, color: '#ff6b63', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '5px' }}>
              <AlertCircle size={13} /> NEEDS IMPROVEMENT
            </div>
            {assessment.feedback.needsImprovement.map((line, i) => (
              <div key={i} style={{ fontSize: '12px', color: '#fecaca', lineHeight: 1.4 }}>
                &bull; {line}
              </div>
            ))}
          </div>
        )}

        <div
          data-testid="jab-feedback-next-action"
          style={{
            backgroundColor: '#1b1826',
            border: '1px solid #352f52',
            borderRadius: '10px',
            padding: '10px 12px',
          }}
        >
          <div style={{ fontSize: '11px', fontWeight: 800, color: '#c4b5fd', marginBottom: '3px', display: 'flex', alignItems: 'center', gap: '5px' }}>
            <ArrowRight size={13} /> NEXT ACTION
          </div>
          <div style={{ fontSize: '13px', fontWeight: 700, color: '#fff', lineHeight: 1.4 }}>
            {assessment.feedback.nextAction}
          </div>
        </div>
      </div>

      {/* 3. Real Attempt History & Improvement (Phase 14) */}
      {progress.totalAttempts > 0 && (
        <div
          data-testid="jab-attempt-history"
          style={{
            backgroundColor: '#16161f',
            border: '1px solid #262635',
            borderRadius: '12px',
            padding: '12px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', gap: '8px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '11px', fontWeight: 800, color: '#a1a1aa', letterSpacing: '0.05em' }}>
              ATTEMPT PROGRESS ({progress.totalAttempts})
            </span>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', fontSize: '11px', fontWeight: 800 }}>
              {progress.personalBest && (
                <span style={{ color: '#ffb800', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                  <Trophy size={12} /> Best: {progress.personalBest.score}
                </span>
              )}
              {progress.improvementFromFirst !== null && (
                <span
                  style={{
                    color: progress.improvementFromFirst >= 0 ? '#34c759' : '#ff6b63',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '3px',
                  }}
                >
                  <TrendingUp size={12} />
                  {progress.improvementFromFirst >= 0 ? `+${progress.improvementFromFirst}` : progress.improvementFromFirst} pts
                </span>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', gap: '6px', overflowX: 'auto' }}>
            {recentAttempts.map((att) => (
              <div
                key={att.id}
                style={{
                  flex: '1 1 56px',
                  backgroundColor: '#101016',
                  border: `1px solid ${att.id === progress.latest?.id ? '#ff3b30' : '#252533'}`,
                  borderRadius: '8px',
                  padding: '6px 4px',
                  textAlign: 'center',
                }}
              >
                <div style={{ fontSize: '10px', color: '#8e8e93', fontWeight: 700 }}>#{att.attemptNumber}</div>
                <div style={{ fontSize: '16px', fontWeight: 900, color: scoreColor(att.score) }}>{att.score}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. Camera-Aware Score Breakdown (Phase 9 & 10) */}
      <div>
        <div style={{ fontSize: '11px', fontWeight: 800, color: '#a1a1aa', letterSpacing: '0.05em', marginBottom: '8px' }}>
          SCORE BREAKDOWN
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
          {assessment.criteria.map((c: CriterionEvaluation) => (
            <div
              key={c.id}
              data-testid={`criterion-${c.id}`}
              style={{
                backgroundColor: '#16161f',
                border: '1px solid #242432',
                borderRadius: '8px',
                padding: '8px 10px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                <span style={{ fontSize: '12px', fontWeight: 700, color: '#e4e4e7' }}>
                  {c.label}
                  {c.observable && (
                    <span style={{ fontSize: '10px', color: '#71717a', marginLeft: '5px' }}>
                      ({Math.round(c.effectiveWeight * 100)}%)
                    </span>
                  )}
                </span>
                {c.observable && c.score !== null ? (
                  <span style={{ fontSize: '12px', fontWeight: 900, color: scoreColor(c.score) }}>
                    {c.score}/100
                  </span>
                ) : (
                  <span
                    data-testid={`criterion-unassessable-${c.id}`}
                    style={{
                      fontSize: '10px',
                      fontWeight: 700,
                      color: '#9ba1a6',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                    }}
                  >
                    <EyeOff size={11} />
                    Not assessable from this camera angle
                  </span>
                )}
              </div>
              {c.observable && c.score !== null && (
                <div style={{ height: '5px', backgroundColor: '#262635', borderRadius: '3px', overflow: 'hidden', marginBottom: '4px' }}>
                  <div style={{ width: `${c.score}%`, height: '100%', backgroundColor: scoreColor(c.score) }} />
                </div>
              )}
              <div style={{ fontSize: '11px', color: '#a1a1aa', lineHeight: 1.35 }}>{c.reason}</div>
            </div>
          ))}
        </div>
      </div>

      {/* 5. Side-by-Side Phase Reference Comparison (Phase 15) */}
      <div
        data-testid="jab-reference-comparison"
        style={{
          backgroundColor: '#15151e',
          border: '1px solid #262636',
          borderRadius: '12px',
          padding: '12px',
        }}
      >
        <div style={{ fontSize: '11px', fontWeight: 800, color: '#ff9500', letterSpacing: '0.05em', marginBottom: '8px' }}>
          MOVEMENT PHASE COMPARISON (YOU vs STANDARD REFERENCE)
        </div>

        {/* Phase selector pills */}
        <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', marginBottom: '10px' }}>
          {STANDARD_JAB_PHASES.map((ph) => {
            const active = selectedPhase === ph.phase;
            return (
              <button
                key={ph.phase}
                type="button"
                onClick={() => setSelectedPhase(ph.phase)}
                style={{
                  padding: '4px 8px',
                  borderRadius: '6px',
                  border: active ? '1px solid #ff9500' : '1px solid #2a2a38',
                  backgroundColor: active ? '#2b1f10' : '#101018',
                  color: active ? '#fff' : '#8e8e93',
                  fontSize: '10px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {ph.label}
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
          {userPhasePose ? (
            <MiniSkeletonSvg joints={userPhasePose.joints} strokeColor="#34c759" label="YOUR POSE" />
          ) : (
            <div style={{ flex: 1, fontSize: '11px', color: '#71717a', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              Phase pose unavailable
            </div>
          )}
          <MiniSkeletonSvg joints={activeRefPhase.joints} strokeColor="#60a5fa" label="ROUNDONE STANDARD" />
        </div>

        <div style={{ fontSize: '11px', color: '#d1d1d6', lineHeight: 1.4, marginBottom: '6px' }}>
          <strong>Key focus:</strong> {activeRefPhase.cue}
        </div>
        <div style={{ fontSize: '10px', color: '#71717a', lineHeight: 1.35 }}>
          Reference attribution: {profile.videoMetadata.attribution}
        </div>
      </div>

      {/* Optional Expandable Technical Biomechanics Details */}
      <button
        type="button"
        onClick={() => setShowTechDetails((v) => !v)}
        style={{
          width: '100%',
          minHeight: '38px',
          backgroundColor: '#16161f',
          border: '1px solid #282838',
          borderRadius: '8px',
          color: '#a1a1aa',
          fontSize: '11px',
          fontWeight: 700,
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '5px',
        }}
      >
        {showTechDetails ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        {showTechDetails ? 'Hide technical metrics' : 'Show technical details (optional)'}
      </button>

      {showTechDetails && (
        <div
          style={{
            backgroundColor: '#0f0f15',
            border: '1px solid #222230',
            borderRadius: '10px',
            padding: '10px',
            fontSize: '11px',
            color: '#a1a1aa',
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '6px',
          }}
        >
          <div>Total punch time: <strong style={{ color: '#fff' }}>{assessment.metrics.totalDurationMs} ms</strong></div>
          <div>Extension / Retraction: <strong style={{ color: '#fff' }}>{assessment.metrics.extensionMs} / {assessment.metrics.retractionMs} ms</strong></div>
          <div>Peak elbow angle: <strong style={{ color: '#fff' }}>{assessment.metrics.peakElbowAngleDeg !== null ? `${assessment.metrics.peakElbowAngleDeg}°` : 'N/A (Front)'}</strong></div>
          <div>Trajectory linearity: <strong style={{ color: '#fff' }}>{Math.round(assessment.metrics.trajectoryLinearity * 100)}%</strong></div>
          <div>Torso lean at peak: <strong style={{ color: '#fff' }}>{assessment.metrics.torsoLeanDeg}°</strong></div>
          <div>Frames analyzed: <strong style={{ color: '#fff' }}>{assessment.metrics.frameCount}</strong></div>
        </div>
      )}

      {/* Retry CTA */}
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          data-testid="jab-retry-btn"
          style={{
            width: '100%',
            minHeight: '46px',
            backgroundColor: '#ff3b30',
            color: '#fff',
            border: 'none',
            borderRadius: '12px',
            fontSize: '14px',
            fontWeight: 900,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
          }}
        >
          <RotateCcw size={15} />
          Throw Another Jab &amp; Beat Your Score
        </button>
      )}
    </div>
  );
};
