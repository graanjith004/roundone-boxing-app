import React from 'react';
import { AlertTriangle, Coffee, HelpCircle, Maximize2, ShieldAlert, X } from 'lucide-react';
import { Language, SKIP_SHEET_COPY } from '../lib/i18n';
import { SKIP_REASON_ORDER, SkipReasonId } from '../lib/skipReasons';

export interface SkipReasonSheetProps {
  open: boolean;
  language?: Language;
  onSelectReason: (reason: SkipReasonId) => void;
  onKeepGoing: () => void;
}

const REASON_ICON: Record<SkipReasonId, React.ReactNode> = {
  need_break: <Coffee size={16} color="#ff9500" />,
  too_difficult: <ShieldAlert size={16} color="#60a5fa" />,
  no_space_or_equipment: <Maximize2 size={16} color="#a78bfa" />,
  pain_or_discomfort: <AlertTriangle size={16} color="#ff453a" />,
  something_else: <HelpCircle size={16} color="#94a3b8" />,
};

export const SkipReasonSheet: React.FC<SkipReasonSheetProps> = ({
  open,
  language = 'en',
  onSelectReason,
  onKeepGoing,
}) => {
  if (!open) return null;
  const copy = SKIP_SHEET_COPY[language] ?? SKIP_SHEET_COPY.en;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="skip-reason-sheet-title"
      data-testid="skip-reason-sheet"
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(6, 6, 10, 0.82)',
        zIndex: 110,
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'center',
        padding: '12px',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '460px',
          backgroundColor: '#14141d',
          border: '1px solid #2b2b3a',
          borderRadius: '20px',
          padding: '18px 16px 16px 16px',
          boxShadow: '0 -12px 36px rgba(0, 0, 0, 0.55)',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: '10px',
            marginBottom: '12px',
          }}
        >
          <div>
            <h3
              id="skip-reason-sheet-title"
              style={{ margin: 0, fontSize: '18px', fontWeight: 900, color: '#ffffff' }}
            >
              {copy.title}
            </h3>
            <p style={{ margin: '3px 0 0 0', fontSize: '11px', color: '#8e8e93' }}>
              {copy.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onKeepGoing}
            aria-label={copy.keepGoing}
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '8px',
              border: '1px solid #2b2b3a',
              backgroundColor: '#1b1b26',
              color: '#a1a1aa',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            <X size={16} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '12px' }}>
          {SKIP_REASON_ORDER.map((reason) => {
            const isPain = reason === 'pain_or_discomfort';
            return (
              <button
                key={reason}
                type="button"
                onClick={() => onSelectReason(reason)}
                data-testid={`skip-reason-${reason}`}
                style={{
                  width: '100%',
                  minHeight: '46px',
                  padding: '10px 14px',
                  borderRadius: '12px',
                  border: isPain ? '1px solid #5c2020' : '1px solid #262634',
                  backgroundColor: isPain ? '#221214' : '#191924',
                  color: isPain ? '#ffb3b0' : '#ffffff',
                  fontSize: '14px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  textAlign: 'left',
                }}
              >
                {REASON_ICON[reason]}
                <span>{copy.reasons[reason]}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onKeepGoing}
          data-testid="skip-sheet-keep-going"
          className="touch-target"
          style={{
            width: '100%',
            minHeight: '48px',
            borderRadius: '12px',
            border: 'none',
            backgroundColor: '#2557ff',
            color: '#ffffff',
            fontSize: '14px',
            fontWeight: 900,
            cursor: 'pointer',
          }}
        >
          {copy.keepGoing}
        </button>
      </div>
    </div>
  );
};

export interface PainSafetyModalProps {
  open: boolean;
  language?: Language;
  onExit: () => void;
}

export const PainSafetyModal: React.FC<PainSafetyModalProps> = ({
  open,
  language = 'en',
  onExit,
}) => {
  if (!open) return null;
  const copy = SKIP_SHEET_COPY[language] ?? SKIP_SHEET_COPY.en;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pain-safety-title"
      data-testid="pain-safety-notice"
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(6, 6, 10, 0.88)',
        zIndex: 120,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '380px',
          backgroundColor: '#14141d',
          border: '1px solid #632222',
          borderRadius: '18px',
          padding: '20px 18px',
          textAlign: 'center',
        }}
      >
        <div
          style={{
            width: '50px',
            height: '50px',
            borderRadius: '50%',
            backgroundColor: '#2b1414',
            border: '1px solid #632222',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 12px auto',
          }}
        >
          <AlertTriangle size={22} color="#ff453a" />
        </div>
        <h3
          id="pain-safety-title"
          style={{ margin: '0 0 8px 0', fontSize: '20px', fontWeight: 900, color: '#ffffff' }}
        >
          {copy.safetyTitle}
        </h3>
        <p
          data-testid="pain-safety-message"
          style={{ margin: '0 0 18px 0', fontSize: '13px', color: '#e4e4e7', lineHeight: 1.55 }}
        >
          {copy.safetyMessage}
        </p>
        <button
          type="button"
          onClick={onExit}
          data-testid="pain-safety-exit-btn"
          className="touch-target"
          style={{
            width: '100%',
            minHeight: '48px',
            borderRadius: '12px',
            border: 'none',
            backgroundColor: '#ff3b30',
            color: '#ffffff',
            fontSize: '14px',
            fontWeight: 900,
            cursor: 'pointer',
          }}
        >
          {copy.safetyExit}
        </button>
      </div>
    </div>
  );
};
