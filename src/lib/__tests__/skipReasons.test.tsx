import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { SkipReasonSheet, PainSafetyModal } from '../../components/SkipReasonSheet';
import { StorageLike } from '../programProgress';
import {
  SKIP_REASONS_STORAGE_KEY,
  SKIP_REASON_ORDER,
  loadSkipReasons,
  recordSkipReason,
  resolveSkipAction,
} from '../skipReasons';
import { SKIP_SHEET_COPY } from '../i18n';

function mem(): StorageLike {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
}

describe('Skip reason actions and storage', () => {
  it('resolves every skip sheet choice to the exact required behavior', () => {
    expect(resolveSkipAction('need_break')).toEqual({
      action: 'pause',
      saveReason: true,
      skipSegment: false,
      pauseSession: true,
      stopSession: false,
      showSafetyMessage: false,
      markSessionComplete: false,
    });

    for (const skipChoice of [
      'too_difficult',
      'no_space_or_equipment',
      'something_else',
    ] as const) {
      expect(resolveSkipAction(skipChoice)).toEqual({
        action: 'skip',
        saveReason: true,
        skipSegment: true,
        pauseSession: false,
        stopSession: false,
        showSafetyMessage: false,
        markSessionComplete: false,
      });
    }

    expect(resolveSkipAction('pain_or_discomfort')).toEqual({
      action: 'stop_pain',
      saveReason: true,
      skipSegment: false,
      pauseSession: true,
      stopSession: true,
      showSafetyMessage: true,
      markSessionComplete: false,
    });

    expect(resolveSkipAction('keep_going')).toEqual({
      action: 'keep_going',
      saveReason: false,
      skipSegment: false,
      pauseSession: false,
      stopSession: false,
      showSafetyMessage: false,
      markSessionComplete: false,
    });
  });

  it('saves each skip reason locally with timestamp and segment id', () => {
    const store = mem();
    expect(loadSkipReasons(store)).toEqual([]);

    recordSkipReason(
      {
        reason: 'too_difficult',
        segmentId: 'round-2',
        workoutId: 'day-1',
        timestamp: '2026-12-11T10:00:00.000Z',
      },
      store,
    );
    recordSkipReason(
      {
        reason: 'pain_or_discomfort',
        segmentId: 'hooks-and-pivots-s2-round-1',
        workoutId: 'hooks-and-pivots-s2',
        timestamp: '2026-12-11T10:05:00.000Z',
      },
      store,
    );

    const saved = loadSkipReasons(store);
    expect(saved).toHaveLength(2);
    expect(saved[0]).toEqual({
      reason: 'too_difficult',
      segmentId: 'round-2',
      workoutId: 'day-1',
      timestamp: '2026-12-11T10:00:00.000Z',
    });
    expect(saved[1]).toEqual({
      reason: 'pain_or_discomfort',
      segmentId: 'hooks-and-pivots-s2-round-1',
      workoutId: 'hooks-and-pivots-s2',
      timestamp: '2026-12-11T10:05:00.000Z',
    });
    expect(store.getItem(SKIP_REASONS_STORAGE_KEY)).toContain('pain_or_discomfort');
  });

  it('renders SkipReasonSheet and PainSafetyModal in English and Tamil', () => {
    const enHtml = renderToStaticMarkup(
      <SkipReasonSheet open language="en" onSelectReason={() => undefined} onKeepGoing={() => undefined} />,
    );
    expect(enHtml).toContain('Why are you skipping?');
    for (const r of SKIP_REASON_ORDER) {
      expect(enHtml).toContain(SKIP_SHEET_COPY.en.reasons[r]);
    }
    expect(enHtml).toContain('Keep going');

    const taHtml = renderToStaticMarkup(
      <SkipReasonSheet open language="ta" onSelectReason={() => undefined} onKeepGoing={() => undefined} />,
    );
    expect(taHtml).toContain(SKIP_SHEET_COPY.ta.title);
    expect(taHtml).toContain(SKIP_SHEET_COPY.ta.keepGoing);

    const safetyHtml = renderToStaticMarkup(
      <PainSafetyModal open language="en" onExit={() => undefined} />,
    );
    expect(safetyHtml).toContain('data-testid="pain-safety-notice"');
    expect(safetyHtml).toContain('see a doctor if pain continues');
  });
});
