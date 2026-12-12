import React from 'react';
import { ShieldCheck } from 'lucide-react';

export interface ConsentPromptModalProps {
  open: boolean;
  clubName?: string;
  onAnswer: (consent: boolean) => void;
}

export const ConsentPromptModal: React.FC<ConsentPromptModalProps> = ({
  open,
  clubName = 'Limitless Boxing',
  onAnswer,
}) => {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="coach-consent-title"
      data-testid="coach-consent-modal"
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.65)',
        zIndex: 120,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '18px',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '380px',
          backgroundColor: '#ffffff',
          border: '1px solid #eceff5',
          borderRadius: '22px',
          padding: '20px 18px',
          boxShadow: '0 18px 40px rgba(15, 23, 42, 0.2)',
        }}
      >
        <div
          style={{
            width: '44px',
            height: '44px',
            borderRadius: '14px',
            backgroundColor: '#eef2ff',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: '10px',
          }}
        >
          <ShieldCheck size={22} color="#2557ff" />
        </div>

        <h2
          id="coach-consent-title"
          style={{ margin: '0 0 8px 0', fontSize: '18px', fontWeight: 900, color: '#111318' }}
        >
          Share training summary with {clubName}?
        </h2>
        <p style={{ margin: '0 0 16px 0', fontSize: '13px', color: '#475569', lineHeight: 1.5 }}>
          Share your training summary (sessions, scores, skip reasons) with your club coach?
          Video and body landmarks are never uploaded. You can change this anytime in Profile.
        </p>

        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            type="button"
            onClick={() => onAnswer(false)}
            data-testid="coach-consent-no"
            style={{
              flex: 1,
              minHeight: '44px',
              borderRadius: '12px',
              border: '1px solid #e2e8f0',
              backgroundColor: '#f8fafc',
              color: '#475569',
              fontSize: '13px',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            Not now
          </button>
          <button
            type="button"
            onClick={() => onAnswer(true)}
            data-testid="coach-consent-yes"
            style={{
              flex: 1,
              minHeight: '44px',
              borderRadius: '12px',
              border: 'none',
              backgroundColor: '#2557ff',
              color: '#ffffff',
              fontSize: '13px',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            Yes
          </button>
        </div>
      </div>
    </div>
  );
};
