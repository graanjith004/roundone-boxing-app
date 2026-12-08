import React from 'react';
import { CheckCircle2, AlertTriangle, XCircle, Camera } from 'lucide-react';
import type { CameraReadinessReport, ReadinessStatus } from '../live/cameraReadiness';
import type { CameraAngle } from '../live/referenceLibrary';

export interface CameraReadinessPanelProps {
  report: CameraReadinessReport | null;
  selectedAngle: CameraAngle;
  onSelectAngle?: (angle: CameraAngle) => void;
  compact?: boolean;
}

const ANGLE_OPTIONS: Array<{ value: CameraAngle; label: string; badge?: string }> = [
  { value: '45-degree', label: '45° Angle', badge: 'Best' },
  { value: 'side', label: 'Side' },
  { value: 'front', label: 'Front' },
];

function iconForStatus(status: ReadinessStatus) {
  if (status === 'pass') return <CheckCircle2 size={14} color="#34c759" style={{ flexShrink: 0 }} />;
  if (status === 'warn') return <AlertTriangle size={14} color="#ffb800" style={{ flexShrink: 0 }} />;
  return <XCircle size={14} color="#ff453a" style={{ flexShrink: 0 }} />;
}

export const CameraReadinessPanel: React.FC<CameraReadinessPanelProps> = ({
  report,
  selectedAngle,
  onSelectAngle,
  compact = false,
}) => {
  return (
    <div
      data-testid="camera-readiness-panel"
      style={{
        backgroundColor: 'rgba(10, 10, 15, 0.88)',
        border: `1px solid ${report?.ready ? '#1e4a2b' : '#4a3018'}`,
        borderRadius: '12px',
        padding: compact ? '10px 12px' : '12px 14px',
        color: '#fff',
        width: '100%',
        boxSizing: 'border-box',
      }}
    >
      {/* Header + Angle Picker */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <Camera size={14} color={report?.ready ? '#34c759' : '#ff9500'} />
          <span style={{ fontSize: '12px', fontWeight: 800, letterSpacing: '0.04em', color: report?.ready ? '#34c759' : '#ffb800' }}>
            {report?.ready ? 'CAMERA READY' : 'CAMERA READINESS CHECK'}
          </span>
        </div>
        {report && (
          <span
            data-testid="readiness-score"
            style={{
              fontSize: '11px',
              fontWeight: 800,
              color: report.ready ? '#a7f3d0' : '#ffd580',
              backgroundColor: report.ready ? '#0d2818' : '#2a1f0d',
              border: `1px solid ${report.ready ? '#1e4a2b' : '#5a4318'}`,
              borderRadius: '999px',
              padding: '2px 8px',
            }}
          >
            {report.readinessScore}%
          </span>
        )}
      </div>

      {/* Camera Angle Selector */}
      {onSelectAngle && (
        <div style={{ display: 'flex', gap: '6px', marginBottom: '8px' }}>
          {ANGLE_OPTIONS.map((opt) => {
            const active = selectedAngle === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onSelectAngle(opt.value)}
                data-testid={`angle-${opt.value}`}
                style={{
                  flex: 1,
                  minHeight: '34px',
                  padding: '4px 6px',
                  borderRadius: '8px',
                  border: active ? '1px solid #ff3b30' : '1px solid #2e2e3c',
                  backgroundColor: active ? '#2c1414' : '#16161f',
                  color: active ? '#fff' : '#a1a1aa',
                  fontSize: '11px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '4px',
                }}
              >
                <span>{opt.label}</span>
                {opt.badge && (
                  <span
                    style={{
                      fontSize: '9px',
                      backgroundColor: '#1e4a2b',
                      color: '#86efac',
                      padding: '1px 4px',
                      borderRadius: '4px',
                    }}
                  >
                    {opt.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Primary Actionable Instruction */}
      {report && (
        <div
          data-testid="readiness-primary-msg"
          style={{
            backgroundColor: report.ready ? '#0d2818' : '#261414',
            border: `1px solid ${report.ready ? '#1e4a2b' : '#5e2222'}`,
            borderRadius: '8px',
            padding: '8px 10px',
            fontSize: '12px',
            fontWeight: 700,
            color: report.ready ? '#bbf7d0' : '#fecaca',
            marginBottom: '8px',
            lineHeight: 1.35,
          }}
        >
          <div>{report.primaryMessage}</div>
          {report.lightingAssessment &&
            !report.lightingAssessment.allowScoring &&
            report.lightingAssessment.tips.length > 0 && (
              <div
                data-testid="readiness-lighting-tips"
                style={{
                  marginTop: '6px',
                  paddingTop: '6px',
                  borderTop: '1px solid rgba(254, 202, 202, 0.2)',
                  fontSize: '11px',
                  fontWeight: 600,
                  color: '#fef3c7',
                }}
              >
                {report.lightingAssessment.tips.slice(0, 2).map((tip, idx) => (
                  <div key={idx}>&bull; {tip}</div>
                ))}
              </div>
            )}
        </div>
      )}

      {/* Live Readiness Checklist */}
      {report && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: compact ? '1fr 1fr' : '1fr',
            gap: '5px 8px',
          }}
        >
          {report.items.map((item) => (
            <div
              key={item.id}
              data-testid={`readiness-item-${item.id}`}
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '6px',
                fontSize: '11px',
                color: item.status === 'pass' ? '#d1fae5' : item.status === 'warn' ? '#fde68a' : '#fca5a5',
              }}
            >
              <span style={{ marginTop: '1px' }}>{iconForStatus(item.status)}</span>
              <div>
                <div style={{ fontWeight: 700 }}>{item.label}</div>
                {!compact && <div style={{ fontSize: '10px', color: '#a1a1aa' }}>{item.detail}</div>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
