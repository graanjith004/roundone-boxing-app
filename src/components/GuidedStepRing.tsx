import React from 'react';
import { ArrowDown, CheckCircle2 } from 'lucide-react';

export interface GuidedPointerProps {
  label: string;
  testId?: string;
}

export const GuidedPointer: React.FC<GuidedPointerProps> = ({ label, testId }) => (
  <div style={{ marginBottom: '8px', display: 'flex', justifyContent: 'flex-start' }}>
    <span className="guided-pointer-pill" data-testid={testId}>
      <ArrowDown size={13} aria-hidden="true" />
      <span>{label}</span>
    </span>
  </div>
);

export interface GuidedStepHeaderProps {
  stepNumber: number;
  label: string;
  done: boolean;
  active: boolean;
  rightAction?: React.ReactNode;
}

export const GuidedStepHeader: React.FC<GuidedStepHeaderProps> = ({
  stepNumber,
  label,
  done,
  active,
  rightAction,
}) => (
  <div
    style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: '8px',
      marginBottom: '8px',
    }}
  >
    <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
      {done ? (
        <CheckCircle2
          size={18}
          color="#16a34a"
          aria-label={`Step ${stepNumber} complete`}
          data-testid={`guided-step-${stepNumber}-tick`}
          style={{ flexShrink: 0 }}
        />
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
          {stepNumber}
        </span>
      )}
      <span
        style={{
          fontSize: '12px',
          fontWeight: 900,
          color: done ? '#15803d' : active ? '#1e40af' : '#64748b',
          letterSpacing: '0.02em',
        }}
      >
        {label}
      </span>
    </div>
    {rightAction}
  </div>
);

export function scrollElementIntoViewSafe(el: HTMLElement | null): void {
  if (!el || typeof el.scrollIntoView !== 'function') return;
  const reduced =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  try {
    el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' });
  } catch {
    // Ignore in test DOMs that don't support ScrollIntoViewOptions
  }
}
