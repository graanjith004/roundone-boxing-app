import React, { useEffect, useState } from 'react';
import { Timer } from 'lucide-react';
import { FREE_DRILLS, FreeDrill, getDrillSteps, getDrillTransform } from '../../lib/drills';
import type { Language } from '../../lib/i18n';
import { resolvePublicUrl } from '../../data/workouts';
import type { Stance } from '../../live/reference';
import type { ThirtyDayPlanDay } from '../../data/thirtyDayPlan';
import type { ClubPlanMediaDoc } from '../../lib/planMedia';
import type { StudentAccessDecision } from '../../lib/studentAccess';
import { RoundTimer } from './RoundTimer';
import { ThirtyDayPlan } from './ThirtyDayPlan';

interface DrillsSectionProps {
  stance: Stance;
  onChangeStance?: (stance: Stance) => void;
  language?: Language;
  userId?: string | null;
  /** Frame interval for the looping animation; tests pass a large value. */
  frameMs?: number;
  timerTickMs?: number;
  studentAccess?: StudentAccessDecision;
  clubPlanMedia?: Readonly<Record<number, ClubPlanMediaDoc | null | undefined>>;
  dayScores?: Readonly<Record<number, number>>;
  onStartAiForDay?: (day: ThirtyDayPlanDay) => void;
  onOpenClubs?: () => void;
}

const DrillAnimation: React.FC<{ drill: FreeDrill; stance: Stance; frameMs: number }> = ({ drill, stance, frameMs }) => {
  const [idx, setIdx] = useState(0);
  useEffect(() => {
    if (drill.frames.length < 2) return undefined;
    const id = setInterval(() => setIdx((i) => (i + 1) % drill.frames.length), frameMs);
    return () => clearInterval(id);
  }, [drill.frames.length, frameMs]);
  return (
    <img
      src={resolvePublicUrl(drill.frames[idx] ?? drill.frames[0])}
      alt={`${drill.name} demonstration`}
      data-testid={`drill-anim-${drill.id}`}
      style={{
        width: '100%',
        aspectRatio: '4 / 3',
        objectFit: 'cover',
        borderRadius: '12px',
        backgroundColor: '#f1f5f9',
        transform: getDrillTransform(stance),
      }}
    />
  );
};

/** Free GIF-style drills and the round timer: every signed-in user, no camera, no trial needed. */
export const DrillsSection: React.FC<DrillsSectionProps> = ({
  stance,
  onChangeStance,
  language = 'en',
  userId = null,
  frameMs = 700,
  timerTickMs,
  studentAccess,
  clubPlanMedia,
  dayScores,
  onStartAiForDay,
  onOpenClubs,
}) => {
  const [localStance, setLocalStance] = useState<Stance>(stance);
  useEffect(() => {
    setLocalStance(stance);
  }, [stance]);
  const activeStance: Stance = onChangeStance ? stance : localStance;
  const handleStanceChange = (next: Stance) => {
    setLocalStance(next);
    onChangeStance?.(next);
  };

  const [timerFor, setTimerFor] = useState<FreeDrill | null>(null);
  const [plainTimer, setPlainTimer] = useState(false);

  return (
    <div data-testid="drills-section" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <ThirtyDayPlan
        stance={activeStance}
        onChangeStance={handleStanceChange}
        language={language}
        userId={userId}
        frameMs={frameMs}
        timerTickMs={timerTickMs}
        studentAccess={studentAccess}
        clubPlanMedia={clubPlanMedia}
        dayScores={dayScores}
        onStartAiForDay={onStartAiForDay}
        onOpenClubs={onOpenClubs}
      />

      <div style={{ fontSize: '14px', color: '#475569', lineHeight: 1.45 }}>
        Free for everyone, no camera needed.{' '}
        {activeStance === 'southpaw' ? 'Shown for a southpaw (right foot forward).' : 'Shown for an orthodox stance (left foot forward).'}
      </div>

      {(timerFor || plainTimer) && (
        <RoundTimer
          key={timerFor?.id ?? 'plain'}
          title={timerFor?.name}
          initialConfig={timerFor?.preset}
          tickMs={timerTickMs}
          onClose={() => {
            setTimerFor(null);
            setPlainTimer(false);
          }}
        />
      )}

      {!timerFor && !plainTimer && (
        <button
          type="button"
          data-testid="open-round-timer-btn"
          onClick={() => setPlainTimer(true)}
          style={{ minHeight: '44px', borderRadius: '12px', border: '1px solid #c7d2fe', backgroundColor: '#eef2ff', color: '#2557ff', fontWeight: 900, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
        >
          <Timer size={16} /> Round timer
        </button>
      )}

      {FREE_DRILLS.map((drill) => (
        <article
          key={drill.id}
          data-testid={`drill-card-${drill.id}`}
          style={{ backgroundColor: '#ffffff', border: '1px solid #eceff5', borderRadius: '16px', padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}
        >
          <DrillAnimation drill={drill} stance={activeStance} frameMs={frameMs} />
          <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 900, color: '#111318' }}>{drill.name}</h3>
          <ol style={{ margin: 0, paddingLeft: '18px', fontSize: '14px', color: '#334155', lineHeight: 1.5 }}>
            {getDrillSteps(drill, activeStance).map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <button
            type="button"
            data-testid={`drill-start-timer-${drill.id}`}
            onClick={() => {
              setPlainTimer(false);
              setTimerFor(drill);
              if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
                try {
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                } catch {
                  // ignore
                }
              }
            }}
            style={{ minHeight: '40px', borderRadius: '10px', border: 'none', backgroundColor: '#2557ff', color: '#ffffff', fontWeight: 900, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
          >
            <Timer size={15} /> Start timer
          </button>
        </article>
      ))}
    </div>
  );
};
