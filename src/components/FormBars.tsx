import React from 'react';

export interface FormBarsValues {
  guard: number | null;
  jab: number | null;
  cross: number | null;
}

const colorFor = (v: number) => (v >= 75 ? '#34c759' : v >= 50 ? '#ffcc00' : '#ff3b30');

export const FormBars: React.FC<FormBarsValues & { compact?: boolean }> = ({ guard, jab, cross, compact }) => {
  const rows: [string, number | null][] = [
    ['GUARD', guard],
    ['JAB', jab],
    ['CROSS', cross],
  ];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: compact ? '4px' : '10px' }}>
      {rows.map(([label, v]) => (
        <div key={label} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ width: compact ? '42px' : '56px', fontSize: compact ? '10px' : '12px', fontWeight: 800, color: '#d1d1d6' }}>
            {label}
          </span>
          <div style={{ flex: 1, height: compact ? '6px' : '8px', backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: '4px', overflow: 'hidden' }}>
            <div
              data-testid={`bar-${label.toLowerCase()}`}
              style={{
                height: '100%',
                width: `${v ?? 0}%`,
                backgroundColor: v === null ? 'transparent' : colorFor(v),
                transition: 'width 120ms linear',
              }}
            />
          </div>
          <span style={{ width: '30px', textAlign: 'right', fontSize: compact ? '11px' : '13px', fontWeight: 800, color: '#fff' }}>
            {v === null ? '--' : v}
          </span>
        </div>
      ))}
    </div>
  );
};
