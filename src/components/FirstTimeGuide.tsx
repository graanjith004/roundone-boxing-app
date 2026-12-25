import React, { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { GUIDED_ONBOARDING_COPY, type Language } from '../lib/i18n';
import { GuidedPointer } from './GuidedStepRing';

export type GuideRole = 'student' | 'coach';

const GUIDE_STORAGE_PREFIX = 'roundone_first_time_guide_seen_v1_';

function getGuideKey(uid: string, role: GuideRole): string {
  return `${GUIDE_STORAGE_PREFIX}${uid || 'anon'}_${role}`;
}

export function hasSeenFirstTimeGuide(uid: string, role: GuideRole): boolean {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(getGuideKey(uid, role)) === '1';
    }
  } catch {
    // ignore
  }
  return false;
}

export function markFirstTimeGuideSeen(uid: string, role: GuideRole): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(getGuideKey(uid, role), '1');
    }
  } catch {
    // ignore
  }
}

export function resetFirstTimeGuide(uid: string, role: GuideRole): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(getGuideKey(uid, role));
    }
  } catch {
    // ignore
  }
}

export interface FirstTimeGuideProps {
  role: GuideRole;
  language?: Language;
  onDismiss: () => void;
}

export const FirstTimeGuide: React.FC<FirstTimeGuideProps> = ({
  role,
  language = 'en',
  onDismiss,
}) => {
  const copy = GUIDED_ONBOARDING_COPY[language] ?? GUIDED_ONBOARDING_COPY.en;
  const steps = role === 'coach' ? copy.coachGuideSteps : copy.studentGuideSteps;
  const title = role === 'coach' ? copy.coachGuideTitle : copy.studentGuideTitle;
  const [activeIndex, setActiveIndex] = useState(0);

  const isLast = activeIndex >= steps.length - 1;

  const handleNext = () => {
    if (isLast) {
      onDismiss();
    } else {
      setActiveIndex((prev) => Math.min(prev + 1, steps.length - 1));
    }
  };

  return (
    <div
      data-testid="first-time-guide"
      role="dialog"
      aria-label={title}
      style={{
        maxWidth: '480px',
        margin: '8px auto 0 auto',
        padding: '0 18px',
      }}
    >
      <div
        style={{
          backgroundColor: '#ffffff',
          border: '1.5px solid #dbe4ff',
          borderRadius: '20px',
          padding: '16px',
          boxShadow: '0 12px 28px rgba(37, 87, 255, 0.12)',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            marginBottom: '12px',
          }}
        >
          <strong style={{ fontSize: '15px', fontWeight: 900, color: '#111318' }}>
            {title}
          </strong>
          <button
            type="button"
            onClick={onDismiss}
            data-testid="guide-skip-btn"
            style={{
              background: 'none',
              border: 'none',
              color: '#64748b',
              fontSize: '13px',
              fontWeight: 800,
              cursor: 'pointer',
              padding: '4px 8px',
            }}
          >
            {copy.guideSkip}
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {steps.map((step, idx) => {
            const done = idx < activeIndex;
            const active = idx === activeIndex;
            const upcoming = idx > activeIndex;
            return (
              <div
                key={step.title}
                data-testid={`guide-step-${idx + 1}`}
                className={active ? 'guided-ring-active' : undefined}
                style={{
                  borderRadius: '14px',
                  border: done
                    ? '1.5px solid #86efac'
                    : active
                      ? '2px solid #2557ff'
                      : '1px solid #e2e8f0',
                  backgroundColor: done ? '#f0fdf4' : active ? '#eef2ff' : '#f8fafc',
                  opacity: upcoming ? 0.55 : 1,
                  padding: '12px',
                }}
              >
                {active && (
                  <GuidedPointer
                    label={`${idx + 1} / ${steps.length}`}
                    testId="guide-active-pointer"
                  />
                )}
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  {done ? (
                    <CheckCircle2 size={17} color="#16a34a" style={{ flexShrink: 0 }} />
                  ) : (
                    <span
                      style={{
                        width: '20px',
                        height: '20px',
                        borderRadius: '50%',
                        backgroundColor: active ? '#2557ff' : '#cbd5e1',
                        color: '#ffffff',
                        fontSize: '11px',
                        fontWeight: 900,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      {idx + 1}
                    </span>
                  )}
                  <span style={{ fontSize: '14px', fontWeight: 900, color: '#111318' }}>
                    {step.title}
                  </span>
                </div>
                <p
                  style={{
                    margin: '6px 0 0 28px',
                    fontSize: '13px',
                    color: '#475569',
                    lineHeight: 1.4,
                  }}
                >
                  {step.detail}
                </p>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={handleNext}
          data-testid="guide-next-btn"
          style={{
            marginTop: '12px',
            width: '100%',
            minHeight: '44px',
            borderRadius: '12px',
            border: 'none',
            backgroundColor: '#2557ff',
            color: '#ffffff',
            fontSize: '14px',
            fontWeight: 800,
            cursor: 'pointer',
          }}
        >
          {isLast ? copy.guideDone : copy.guideNext}
        </button>
      </div>
    </div>
  );
};
