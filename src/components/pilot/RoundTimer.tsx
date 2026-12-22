import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import {
  ROUND_TIMER_LIMITS,
  RoundTimerConfig,
  TIMER_CUE_TEXT,
  TimerCue,
  clampTimerConfig,
  formatClock,
  getTimerCues,
  getTimerState,
} from '../../lib/roundTimer';
import { audioQueue } from '../../lib/audioQueue';
import { ScreenWakeLock } from '../../live/wakeLock';

interface RoundTimerProps {
  initialConfig?: Partial<RoundTimerConfig>;
  /** Tick length; tests pass a small number. */
  tickMs?: number;
  /** Optional title (e.g. the drill name). */
  title?: string;
  onClose?: () => void;
  /** Fired once when the timer finishes its last round. Closing early does not fire it. */
  onComplete?: () => void;
}

function beep(cue: TimerCue): void {
  try {
    const Ctx =
      (typeof window !== 'undefined' &&
        ((window as unknown as { AudioContext?: typeof AudioContext }).AudioContext ??
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext)) ||
      null;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = cue === 'ten_seconds' ? 660 : 880;
    gain.gain.value = 0.15;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (cue === 'round_end' || cue === 'workout_done' ? 0.6 : 0.2));
    osc.onended = () => void ctx.close().catch(() => undefined);
  } catch {
    // Audio is a nice-to-have; ignore failures.
  }
}

const field: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '4px',
  fontSize: '11px',
  fontWeight: 800,
  color: '#475569',
};

const input: React.CSSProperties = {
  minHeight: '38px',
  borderRadius: '10px',
  border: '1px solid #e2e8f0',
  padding: '0 10px',
  fontSize: '14px',
  fontWeight: 800,
  color: '#111318',
  backgroundColor: '#ffffff',
};

export const RoundTimer: React.FC<RoundTimerProps> = ({ initialConfig, tickMs = 1000, title, onClose, onComplete }) => {
  const [config, setConfig] = useState<RoundTimerConfig>(() => clampTimerConfig(initialConfig ?? {}));
  const [elapsed, setElapsed] = useState<number>(0);
  const [running, setRunning] = useState<boolean>(false);
  const [started, setStarted] = useState<boolean>(false);
  const wakeRef = useRef<ScreenWakeLock>(new ScreenWakeLock());
  const completedRef = useRef<boolean>(false);

  const state = getTimerState(config, elapsed);

  useEffect(() => {
    if (!running) return undefined;
    const id = setInterval(() => setElapsed((e) => e + 1), tickMs);
    return () => clearInterval(id);
  }, [running, tickMs]);

  useEffect(() => {
    if (!started) return;
    for (const cue of getTimerCues(config, elapsed)) {
      beep(cue);
      audioQueue.enqueue({ text: TIMER_CUE_TEXT[cue], kind: 'cue' });
    }
    if (getTimerState(config, elapsed).phase === 'done') {
      setRunning(false);
      void wakeRef.current.release();
      if (!completedRef.current) {
        completedRef.current = true;
        onComplete?.();
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elapsed, started]);

  useEffect(() => {
    const wake = wakeRef.current;
    return () => void wake.release();
  }, []);

  const start = () => {
    audioQueue.unlock();
    if (!started) {
      setStarted(true);
      setElapsed(0);
    }
    setRunning(true);
    void wakeRef.current.acquire();
  };

  const reset = () => {
    setRunning(false);
    setStarted(false);
    setElapsed(0);
    completedRef.current = false;
    void wakeRef.current.release();
  };

  const phaseColor = state.phase === 'round' ? '#2557ff' : state.phase === 'rest' ? '#16a34a' : '#64748b';

  return (
    <section
      data-testid="round-timer"
      style={{
        backgroundColor: '#ffffff',
        border: '1px solid #e2e8f0',
        borderRadius: '18px',
        padding: '14px',
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2 style={{ margin: 0, fontSize: '15px', fontWeight: 900, color: '#111318' }}>
          {title ? `Timer · ${title}` : 'Round timer'}
        </h2>
        {onClose && (
          <button
            type="button"
            onClick={() => {
              reset();
              onClose();
            }}
            data-testid="round-timer-close"
            style={{ background: 'none', border: 'none', color: '#64748b', fontWeight: 800, cursor: 'pointer' }}
          >
            Close
          </button>
        )}
      </div>

      {!started && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px' }}>
          <label style={field}>
            Rounds
            <input
              type="number"
              data-testid="timer-rounds-input"
              min={ROUND_TIMER_LIMITS.rounds.min}
              max={ROUND_TIMER_LIMITS.rounds.max}
              value={config.rounds}
              onChange={(e) => setConfig((c) => clampTimerConfig({ ...c, rounds: Number(e.target.value) }))}
              style={input}
            />
          </label>
          <label style={field}>
            Round (min)
            <select
              data-testid="timer-round-length"
              value={config.roundSec}
              onChange={(e) => setConfig((c) => clampTimerConfig({ ...c, roundSec: Number(e.target.value) }))}
              style={input}
            >
              <option value={60}>1</option>
              <option value={90}>1:30</option>
              <option value={120}>2</option>
              <option value={180}>3</option>
            </select>
          </label>
          <label style={field}>
            Rest (s)
            <select
              data-testid="timer-rest-length"
              value={config.restSec}
              onChange={(e) => setConfig((c) => clampTimerConfig({ ...c, restSec: Number(e.target.value) }))}
              style={input}
            >
              {[15, 30, 45, 60].map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      <div style={{ textAlign: 'center' }}>
        <div data-testid="timer-phase" style={{ fontSize: '13px', fontWeight: 900, color: phaseColor, letterSpacing: '0.06em' }}>
          {state.phase === 'done'
            ? 'DONE'
            : state.phase === 'rest'
              ? `REST · NEXT ROUND ${state.round}`
              : `ROUND ${state.round} OF ${config.rounds}`}
        </div>
        <div
          data-testid="timer-clock"
          style={{ fontSize: '64px', fontWeight: 900, color: '#111318', fontVariantNumeric: 'tabular-nums', lineHeight: 1.1 }}
        >
          {formatClock(started ? state.remainingSec : config.roundSec)}
        </div>
      </div>

      <div style={{ display: 'flex', gap: '8px' }}>
        {running ? (
          <button
            type="button"
            data-testid="timer-pause-btn"
            onClick={() => setRunning(false)}
            style={{ flex: 1, minHeight: '46px', borderRadius: '12px', border: 'none', backgroundColor: '#111318', color: '#fff', fontWeight: 900, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
          >
            <Pause size={16} /> Pause
          </button>
        ) : (
          <button
            type="button"
            data-testid="timer-start-btn"
            disabled={state.phase === 'done' && started}
            onClick={start}
            style={{ flex: 1, minHeight: '46px', borderRadius: '12px', border: 'none', backgroundColor: '#2557ff', color: '#fff', fontWeight: 900, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
          >
            <Play size={16} /> {started ? 'Resume' : 'Start'}
          </button>
        )}
        <button
          type="button"
          data-testid="timer-reset-btn"
          onClick={reset}
          style={{ minHeight: '46px', padding: '0 14px', borderRadius: '12px', border: '1px solid #e2e8f0', backgroundColor: '#f8fafc', color: '#111318', fontWeight: 800, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
        >
          <RotateCcw size={15} /> Reset
        </button>
      </div>
      <p style={{ margin: 0, fontSize: '11px', color: '#64748b' }}>
        Voice and beep at the start, at 10 seconds left and at the end. The screen stays awake if your browser allows it.
      </p>
    </section>
  );
};
