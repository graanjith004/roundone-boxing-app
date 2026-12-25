import React, { useState } from 'react';
import { Zap, Repeat, HeartHandshake, ArrowRight, ChevronDown, ChevronUp, Lock, ShieldCheck, Trophy } from 'lucide-react';
import { RoundReview } from '../types';
import { FormBars } from '../components/FormBars';
import { DrillDemo } from '../components/DrillDemo';
import { REFERENCE_LABEL, Stance } from '../live/reference';
import { getAttemptProgressSummary } from '../live/attemptHistory';
import { GEMINI_STATIC_NOTICE } from '../data/mode';
import { Language } from '../lib/i18n';
import { VoiceCoach } from '../lib/audioQueue';
import { PREMIUM_FEATURE_MESSAGE } from '../lib/featureAccess';
import {
  DEFAULT_GEAR_MODE,
  DEFAULT_USER_NAME,
  GearMode,
  formatPersonalScoreLine,
  sanitizeUserName,
} from '../lib/userProfile';

interface RoundSummaryScreenProps {
  review: RoundReview | null;
  language?: Language;
  voiceCoach?: VoiceCoach;
  userName?: string;
  gearMode?: GearMode;
  stance?: Stance;
  canAccessBox?: boolean;
  onStartNextRound: () => void;
  onWatchAgain?: () => void;
  onViewProgress: () => void;
  onOpenPlans?: () => void;
}

export const RoundSummaryScreen: React.FC<RoundSummaryScreenProps> = ({
  review,
  language = 'en',
  voiceCoach,
  userName = DEFAULT_USER_NAME,
  gearMode = DEFAULT_GEAR_MODE,
  stance,
  canAccessBox = true,
  onStartNextRound,
  onWatchAgain,
  onViewProgress,
  onOpenPlans,
}) => {
  const [showMoreFixes, setShowMoreFixes] = useState(false);

  if (!review) {
    return (
      <div
        data-testid="round-summary-empty"
        style={{ padding: '24px 16px 96px 16px', maxWidth: '480px', margin: '0 auto', textAlign: 'center' }}
      >
        <div
          style={{
            backgroundColor: '#14141d',
            border: '1px solid #262634',
            borderRadius: '18px',
            padding: '24px 18px',
          }}
        >
          <Trophy size={28} color="#ffb800" style={{ marginBottom: '10px' }} />
          <h1 style={{ fontSize: '20px', fontWeight: 900, margin: '0 0 8px 0', color: '#fff' }}>
            ROUND SUMMARY
          </h1>
          <p style={{ fontSize: '13px', color: '#a1a1aa', margin: '0 0 18px 0', lineHeight: 1.5 }}>
            Your round summary appears after your first scored round.
          </p>
          <button
            type="button"
            onClick={onStartNextRound}
            className="touch-target"
            style={{
              width: '100%',
              minHeight: '48px',
              borderRadius: '12px',
              border: 'none',
              backgroundColor: '#ff3b30',
              color: '#fff',
              fontSize: '14px',
              fontWeight: 900,
              cursor: 'pointer',
            }}
          >
            Start a Round
          </button>
        </div>
      </div>
    );
  }
  const displayName = sanitizeUserName(userName);
  const displayScore: number | null = review.camera ? review.camera.avg_form_score : review.total_score;
  const jabProgress = getAttemptProgressSummary('jab');

  const guardPct = review.camera ? review.camera.avg_guard : Math.round((review.parts.guard / 20) * 100);
  const stancePct = review.camera
    ? (review.camera.avg_stance ?? null)
    : Math.round((review.parts.stance / 20) * 100);
  const jabPct = review.camera ? review.camera.avg_jab : Math.round((review.parts.technique / 20) * 100);
  const crossPct = review.camera ? review.camera.avg_cross : Math.round((review.parts.stance / 20) * 100);

  const topFix = review.top_fixes[0];
  const extraFixes = review.top_fixes.slice(1);

  return (
    <div style={{ padding: '12px 16px 96px 16px', maxWidth: '480px', margin: '0 auto' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', gap: '8px' }}>
        <div>
          <span style={{ fontSize: '11px', fontWeight: 700, color: '#ff3b30', letterSpacing: '0.05em' }}>
            ROUND COMPLETED &bull; {review.duration_sec}s
          </span>
          <h1 style={{ fontSize: '24px', fontWeight: 900, margin: '2px 0 0 0' }}>ROUND SUMMARY</h1>
        </div>
        <span
          style={{
            backgroundColor: '#1f1915',
            border: '1px solid #4a3018',
            color: '#ff9500',
            fontWeight: 800,
            fontSize: '12px',
            padding: '5px 10px',
            borderRadius: '8px',
            whiteSpace: 'nowrap',
          }}
        >
          {review.level}
        </span>
      </div>

      {/* 1. Score First & Big */}
      <div
        style={{
          background: 'linear-gradient(135deg, #1a1a24 0%, #111116 100%)',
          border: '1px solid #2e2e3c',
          borderRadius: '16px',
          padding: '22px 18px',
          textAlign: 'center',
          marginBottom: '16px',
        }}
      >
        <div
          data-testid="summary-personal-analysis"
          style={{
            fontSize: '14px',
            fontWeight: 800,
            color: '#a7f3d0',
            marginBottom: '8px',
          }}
        >
          {formatPersonalScoreLine(displayName, displayScore)}
        </div>
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'baseline', gap: '8px' }}>
          <span data-testid="summary-score" style={{ fontSize: '76px', fontWeight: 900, color: '#fff', lineHeight: 1 }}>
            {displayScore === null ? '—' : displayScore}
          </span>
          {displayScore !== null && (
            <span style={{ fontSize: '24px', color: '#71717a', fontWeight: 700 }}>/ 100</span>
          )}
        </div>
        <div style={{ fontSize: '12px', color: '#9ba1a6', marginTop: '6px' }}>
          {review.camera
            ? `Camera form score (${review.camera.stance}${review.camera.camera_angle ? ` · ${review.camera.camera_angle}` : ''} · ${review.camera.calibrated ? 'calibrated' : 'uncalibrated'}) · Round score ${review.total_score}/100`
            : `Computed deterministically · ${review.punch_count} punches in ${review.duration_sec}s`}
        </div>
        {review.camera?.confidence_level && (
          <div
            data-testid="summary-confidence-badge"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              marginTop: '8px',
              fontSize: '11px',
              fontWeight: 800,
              color:
                review.camera.confidence_level === 'High'
                  ? '#34c759'
                  : review.camera.confidence_level === 'Medium'
                    ? '#ffb800'
                    : '#ff453a',
              backgroundColor: '#12121a',
              border: '1px solid #2c2c3c',
              borderRadius: '999px',
              padding: '3px 10px',
            }}
          >
            <ShieldCheck size={12} />
            Analysis Confidence: {review.camera.confidence_level}
            {typeof review.camera.avg_confidence === 'number' ? ` (${review.camera.avg_confidence}%)` : ''}
          </div>
        )}
      </div>

      {review.passEvaluation && review.passEvaluation.status !== 'passed' && (
        <div
          data-testid="round-pass-card"
          style={{
            backgroundColor: review.passEvaluation.status === 'camera_issue' ? '#251e10' : '#161b2e',
            border:
              review.passEvaluation.status === 'camera_issue'
                ? '1px solid #854d0e'
                : '1px solid #3b82f6',
            borderRadius: '14px',
            padding: '14px',
            marginBottom: '16px',
          }}
        >
          <div
            style={{
              fontSize: '12px',
              fontWeight: 800,
              color: review.passEvaluation.status === 'camera_issue' ? '#fbbf24' : '#93c5fd',
              marginBottom: '4px',
            }}
          >
            {review.passEvaluation.headline}
          </div>
          <p
            data-testid="round-pass-message"
            style={{ fontSize: '14px', color: '#f8fafc', margin: '0 0 12px 0', lineHeight: 1.45 }}
          >
            {review.passEvaluation.message}
          </p>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {onWatchAgain && (
              <button
                type="button"
                data-testid="watch-again-btn"
                onClick={onWatchAgain}
                style={{
                  flex: 1,
                  minHeight: '44px',
                  borderRadius: '10px',
                  border: '1px solid #60a5fa',
                  backgroundColor: '#1d4ed8',
                  color: '#fff',
                  fontSize: '13px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  padding: '0 12px',
                }}
              >
                Watch again
              </button>
            )}
            <button
              type="button"
              data-testid="try-again-btn"
              onClick={onStartNextRound}
              style={{
                flex: 1,
                minHeight: '44px',
                borderRadius: '10px',
                border: '1px solid #334155',
                backgroundColor: '#1e293b',
                color: '#fff',
                fontSize: '13px',
                fontWeight: 800,
                cursor: 'pointer',
                padding: '0 12px',
              }}
            >
              Try again
            </button>
          </div>
        </div>
      )}

      {jabProgress.totalAttempts > 0 && (
        <div
          data-testid="summary-jab-progress"
          style={{
            backgroundColor: '#131317',
            border: '1px solid #2b2b3a',
            borderRadius: '14px',
            padding: '12px 14px',
            marginBottom: '16px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <div>
            <div style={{ fontSize: '11px', fontWeight: 800, color: '#a1a1aa' }}>JAB TECHNIQUE PROGRESS</div>
            <div style={{ fontSize: '13px', fontWeight: 700, color: '#fff', marginTop: '2px' }}>
              {jabProgress.totalAttempts} evaluated {jabProgress.totalAttempts === 1 ? 'attempt' : 'attempts'}
              {jabProgress.improvementFromFirst !== null
                ? ` · ${jabProgress.improvementFromFirst >= 0 ? `+${jabProgress.improvementFromFirst}` : jabProgress.improvementFromFirst} pts since #1`
                : ''}
            </div>
          </div>
          {jabProgress.personalBest && (
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '10px', color: '#ffb800', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                <Trophy size={11} /> PERSONAL BEST
              </div>
              <div style={{ fontSize: '20px', fontWeight: 900, color: '#fff', lineHeight: 1.1 }}>
                {jabProgress.personalBest.score}/100
              </div>
            </div>
          )}
        </div>
      )}

      {review.source === 'browser' && (
        <div
          data-testid="static-notice"
          style={{
            backgroundColor: '#2a1f0d',
            border: '1px solid #5a4318',
            color: '#ffb340',
            borderRadius: '10px',
            padding: '10px 12px',
            fontSize: '12px',
            marginBottom: '16px',
          }}
        >
          {GEMINI_STATIC_NOTICE}
        </div>
      )}

      {/* 2. Guard / Jab / Cross Bars */}
      <div
        data-testid={review.camera ? 'camera-results' : 'form-bars-card'}
        style={{
          backgroundColor: '#131317',
          border: '1px solid #2e2e3c',
          borderRadius: '14px',
          padding: '16px',
          marginBottom: '16px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
          <h3 style={{ fontSize: '13px', fontWeight: 800, color: '#ff9500', margin: 0, letterSpacing: '0.04em' }}>
            GUARD / STANCE / JAB / CROSS &bull; TRAINING ESTIMATE
          </h3>
        </div>
        <FormBars guard={guardPct} stance={stancePct} jab={jabPct} cross={crossPct} />
        <p style={{ fontSize: '11px', color: '#8e8e93', margin: '10px 0 0 0' }}>
          {REFERENCE_LABEL}
        </p>
      </div>

      {/* 3. Punch Counts by Type */}
      <div
        data-testid="punch-breakdown"
        style={{
          backgroundColor: '#131317',
          border: '1px solid #23232c',
          borderRadius: '14px',
          padding: '14px',
          marginBottom: '16px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
          <h3 style={{ fontSize: '12px', fontWeight: 800, color: '#a1a1aa', margin: 0, letterSpacing: '0.04em' }}>
            PUNCH COUNTS BY TYPE
          </h3>
          <span style={{ fontSize: '12px', fontWeight: 800, color: '#fff' }}>Total: {review.punch_count}</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px', textAlign: 'center' }}>
          {[
            { label: 'Jabs', value: review.camera ? review.camera.jab_count : Math.round(review.punch_count * 0.45) },
            { label: 'Crosses', value: review.camera ? review.camera.cross_count : Math.round(review.punch_count * 0.30) },
            { label: 'Hooks', value: review.camera ? review.camera.hook_count : Math.round(review.punch_count * 0.15) },
            { label: 'Uppercuts', value: review.camera ? review.camera.uppercut_count : Math.max(0, review.punch_count - Math.round(review.punch_count * 0.90)) },
          ].map((p) => (
            <div
              key={p.label}
              style={{
                backgroundColor: '#1a1a22',
                border: '1px solid #282834',
                borderRadius: '10px',
                padding: '10px 4px',
              }}
            >
              <div style={{ fontSize: '22px', fontWeight: 900, color: '#fff', lineHeight: 1 }}>{p.value}</div>
              <div style={{ fontSize: '10px', fontWeight: 700, color: '#8e8e93', marginTop: '4px' }}>{p.label}</div>
            </div>
          ))}
        </div>
        {!review.camera && (
          <div style={{ fontSize: '10px', color: '#71717a', marginTop: '8px' }}>
            Estimated punch split. Live camera rounds count each punch type individually.
          </div>
        )}
      </div>

      {/* 4. Single Top Fix with Its Drill */}
      {topFix && (
        <div style={{ marginBottom: '16px' }}>
          <h3 style={{ fontSize: '14px', fontWeight: 800, color: '#fff', margin: '0 0 10px 0', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Zap size={16} color="#ff3b30" />
            #1 PRIORITY FIX &amp; DRILL
          </h3>

          <div
            style={{
              backgroundColor: '#15151b',
              border: '1px solid #3a2024',
              borderRadius: '14px',
              padding: '16px',
            }}
          >
            <div style={{ fontSize: '16px', fontWeight: 800, color: '#fff', marginBottom: '8px' }}>
              {topFix.title}
            </div>
            <div style={{ fontSize: '13px', color: '#ff9995', marginBottom: '6px', lineHeight: 1.4 }}>
              <strong>Why:</strong> {topFix.why}
            </div>
            <div style={{ fontSize: '13px', color: '#d1d1d6', marginBottom: '12px', lineHeight: 1.4 }}>
              <strong>Fix:</strong> {topFix.fix}
            </div>

            <div
              style={{
                backgroundColor: '#1c1c24',
                border: '1px solid #323242',
                borderRadius: '10px',
                padding: '12px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px', gap: '8px', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Repeat size={14} color="#ffb800" />
                  <span style={{ fontSize: '13px', fontWeight: 800, color: '#ffb800' }}>{topFix.drill.name}</span>
                </div>
                <span style={{ fontSize: '11px', color: '#9ba1a6', fontWeight: 600 }}>
                  {topFix.drill.reps} &bull; Rest {topFix.drill.rest_sec}s
                </span>
              </div>
              <div style={{ fontSize: '12px', color: '#a1a1aa', lineHeight: 1.4 }}>{topFix.drill.description}</div>
            </div>
          </div>

          {extraFixes.length > 0 && (
            <div style={{ marginTop: '8px' }}>
              <button
                onClick={() => setShowMoreFixes((v) => !v)}
                style={{
                  width: '100%',
                  minHeight: '44px',
                  backgroundColor: '#131319',
                  border: '1px solid #262634',
                  borderRadius: '10px',
                  color: '#a1a1aa',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                }}
              >
                {showMoreFixes ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                {showMoreFixes ? 'Hide additional fixes' : `Show ${extraFixes.length} more fixes`}
              </button>

              {showMoreFixes && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '10px' }}>
                  {extraFixes.map((fix, idx) => (
                    <div
                      key={idx}
                      style={{
                        backgroundColor: '#15151b',
                        border: '1px solid #272733',
                        borderRadius: '12px',
                        padding: '12px',
                      }}
                    >
                      <div style={{ fontSize: '14px', fontWeight: 700, color: '#fff', marginBottom: '4px' }}>
                        {idx + 2}. {fix.title}
                      </div>
                      <div style={{ fontSize: '12px', color: '#d1d1d6', marginBottom: '6px' }}>{fix.fix}</div>
                      <div style={{ fontSize: '11px', color: '#ffb800', fontWeight: 700 }}>
                        Drill: {fix.drill.name} ({fix.drill.reps})
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 5. DrillDemo */}
      <DrillDemo voiceCoach={voiceCoach} language={language} gearMode={gearMode} stance={stance} />

      {/* Coach Encouragement */}
      <div
        style={{
          backgroundColor: '#111812',
          border: '1px solid #1c3620',
          borderRadius: '12px',
          padding: '14px',
          display: 'flex',
          gap: '12px',
          alignItems: 'flex-start',
          marginBottom: '20px',
        }}
      >
        <HeartHandshake size={20} color="#34c759" style={{ flexShrink: 0, marginTop: '2px' }} />
        <div>
          <div style={{ fontSize: '12px', fontWeight: 700, color: '#34c759', marginBottom: '2px' }}>
            COACH NOTE
          </div>
          <div style={{ fontSize: '13px', color: '#dcfce7', lineHeight: 1.4 }}>
            &ldquo;{review.encouragement}&rdquo;
          </div>
        </div>
      </div>

      {/* Actions */}
      <div style={{ display: 'flex', gap: '10px' }}>
        {canAccessBox ? (
          <button
            onClick={onStartNextRound}
            data-testid="summary-next-round-btn"
            className="touch-target"
            style={{
              flex: 1,
              minHeight: '48px',
              backgroundColor: '#ff3b30',
              color: '#fff',
              border: 'none',
              borderRadius: '12px',
              fontSize: '15px',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            START NEXT ROUND
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenPlans}
            data-testid="summary-box-locked-btn"
            title={PREMIUM_FEATURE_MESSAGE}
            className="touch-target"
            style={{
              flex: 1,
              minHeight: '48px',
              backgroundColor: '#1f1314',
              color: '#ff9995',
              border: '1px solid #632222',
              borderRadius: '12px',
              fontSize: '13px',
              fontWeight: 800,
              cursor: onOpenPlans ? 'pointer' : 'not-allowed',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              padding: '0 10px',
            }}
          >
            <Lock size={14} />
            Box · Premium
          </button>
        )}
        <button
          onClick={onViewProgress}
          className="touch-target"
          style={{
            flex: 1,
            minHeight: '48px',
            backgroundColor: '#1c1c24',
            color: '#fff',
            border: '1px solid #323242',
            borderRadius: '12px',
            fontSize: '15px',
            fontWeight: 700,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
          }}
        >
          TRENDS <ArrowRight size={16} />
        </button>
      </div>
    </div>
  );
};
