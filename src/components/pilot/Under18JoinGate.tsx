import React, { useState } from 'react';
import type { GuardianConsentRecord, UserAgeGroup } from '../../lib/firestoreStore';

interface Under18JoinGateProps {
  initialAgeGroup?: UserAgeGroup;
  clubName: string;
  onConfirm: (result: { ageGroup: UserAgeGroup; guardianConsent: GuardianConsentRecord | null }) => void;
  onCancel?: () => void;
}

/**
 * Part 10: Under-18 consent gate at club join.
 * If age group is unknown, asks once "Are you 18 or older?".
 * Under-18 students must tick "My parent or guardian agrees" and provide guardian name & phone
 * (plus an optional separate tick for sparring permission).
 */
export const Under18JoinGate: React.FC<Under18JoinGateProps> = ({
  initialAgeGroup,
  clubName,
  onConfirm,
  onCancel,
}) => {
  const [ageGroup, setAgeGroup] = useState<UserAgeGroup | null>(initialAgeGroup ?? null);
  const [agreed, setAgreed] = useState(false);
  const [guardianName, setGuardianName] = useState('');
  const [guardianPhone, setGuardianPhone] = useState('');
  const [sparringAllowed, setSparringAllowed] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!ageGroup) {
      setError('Please answer whether you are 18 or older.');
      return;
    }
    if (ageGroup === 'adult') {
      onConfirm({ ageGroup: 'adult', guardianConsent: null });
      return;
    }
    if (!agreed) {
      setError('Parent or guardian agreement is required.');
      return;
    }
    if (!guardianName.trim() || guardianPhone.replace(/\D/g, '').length < 10) {
      setError('Enter your parent or guardian name and a valid 10-digit phone number.');
      return;
    }
    onConfirm({
      ageGroup: 'under18',
      guardianConsent: {
        agreed: true,
        name: guardianName.trim().slice(0, 80),
        phone: guardianPhone.trim().slice(0, 24),
        sparring: sparringAllowed,
        agreedAt: new Date().toISOString(),
      },
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      data-testid="under18-join-gate"
      style={{
        backgroundColor: '#ffffff',
        border: '1.5px solid #2557ff',
        borderRadius: '16px',
        padding: '14px',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
      }}
    >
      <strong style={{ fontSize: '14px', color: '#111318' }}>Before joining {clubName}</strong>

      {!initialAgeGroup && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <span style={{ fontSize: '12px', fontWeight: 800, color: '#334155' }}>Are you 18 or older?</span>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              data-testid="age-gate-adult"
              onClick={() => setAgeGroup('adult')}
              style={{
                flex: 1,
                minHeight: '36px',
                borderRadius: '10px',
                border: ageGroup === 'adult' ? 'none' : '1px solid #cbd5e1',
                backgroundColor: ageGroup === 'adult' ? '#2557ff' : '#f8fafc',
                color: ageGroup === 'adult' ? '#fff' : '#111318',
                fontSize: '12px',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              Yes, 18 or older
            </button>
            <button
              type="button"
              data-testid="age-gate-under18"
              onClick={() => setAgeGroup('under18')}
              style={{
                flex: 1,
                minHeight: '36px',
                borderRadius: '10px',
                border: ageGroup === 'under18' ? 'none' : '1px solid #cbd5e1',
                backgroundColor: ageGroup === 'under18' ? '#2557ff' : '#f8fafc',
                color: ageGroup === 'under18' ? '#fff' : '#111318',
                fontSize: '12px',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              Under 18
            </button>
          </div>
        </div>
      )}

      {ageGroup === 'under18' && (
        <div data-testid="under18-guardian-fields" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', fontWeight: 700 }}>
            <input
              type="checkbox"
              checked={agreed}
              data-testid="guardian-agree-checkbox"
              onChange={(e) => setAgreed(e.target.checked)}
            />
            My parent or guardian agrees
          </label>
          <input
            type="text"
            value={guardianName}
            onChange={(e) => setGuardianName(e.target.value)}
            placeholder="Parent / guardian name"
            data-testid="guardian-name-input"
            style={{ minHeight: '36px', borderRadius: '8px', border: '1px solid #cbd5e1', padding: '0 10px', fontSize: '12px' }}
          />
          <input
            type="tel"
            value={guardianPhone}
            onChange={(e) => setGuardianPhone(e.target.value)}
            placeholder="Parent / guardian phone"
            data-testid="guardian-phone-input"
            style={{ minHeight: '36px', borderRadius: '8px', border: '1px solid #cbd5e1', padding: '0 10px', fontSize: '12px' }}
          />
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', fontWeight: 700 }}>
            <input
              type="checkbox"
              checked={sparringAllowed}
              data-testid="guardian-sparring-checkbox"
              onChange={(e) => setSparringAllowed(e.target.checked)}
            />
            My parent or guardian also agrees to sparring sessions
          </label>
        </div>
      )}

      {error && (
        <div role="alert" data-testid="under18-gate-error" style={{ fontSize: '12px', fontWeight: 700, color: '#b91c1c' }}>
          {error}
        </div>
      )}

      <div style={{ display: 'flex', gap: '8px' }}>
        <button
          type="submit"
          data-testid="under18-gate-submit"
          style={{
            flex: 1,
            minHeight: '38px',
            borderRadius: '10px',
            border: 'none',
            backgroundColor: '#2557ff',
            color: '#fff',
            fontSize: '12px',
            fontWeight: 800,
            cursor: 'pointer',
          }}
        >
          Continue to join
        </button>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            style={{
              minHeight: '38px',
              padding: '0 12px',
              borderRadius: '10px',
              border: '1px solid #cbd5e1',
              backgroundColor: '#fff',
              fontSize: '12px',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            Cancel
          </button>
        )}
      </div>
    </form>
  );
};
