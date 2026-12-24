import React, { useState } from 'react';
import { ArrowLeft, CheckCircle2, ChevronDown, ChevronUp, MessageCircle, ShieldCheck } from 'lucide-react';
import { formatPrice } from '../config/pricing';
import { BILLING_PREVIEW_MESSAGE } from '../lib/plan';
import {
  FastJoinAnswers,
  JOIN_AGE_GROUPS,
  JOIN_EXPERIENCE_LEVELS,
  JOIN_MAIN_GOALS,
  JoinAgeGroup,
  JoinExperienceLevel,
  JoinMainGoal,
  PublicClubDoc,
  isMinorJoinAgeGroup,
  validateFastJoinForm,
} from '../lib/coachProfiles';

export interface FastJoinModalProps {
  club: PublicClubDoc;
  defaultName?: string;
  coachWhatsappNumber?: string | null;
  showCoachWhatsapp?: boolean;
  onSubmit: (answers: FastJoinAnswers) => Promise<void>;
  onCancel: () => void;
  onDone?: () => void;
}

export const FastJoinModal: React.FC<FastJoinModalProps> = ({
  club,
  defaultName = '',
  coachWhatsappNumber = null,
  showCoachWhatsapp = false,
  onSubmit,
  onCancel,
  onDone,
}) => {
  const [name, setName] = useState(defaultName);
  const [phone, setPhone] = useState('');
  const [experienceLevel, setExperienceLevel] = useState<JoinExperienceLevel>('Never boxed');
  const [mainGoal, setMainGoal] = useState<JoinMainGoal>('Fitness');
  const [ageGroup, setAgeGroup] = useState<JoinAgeGroup>('18–30');
  const [hasMedicalCondition, setHasMedicalCondition] = useState(false);
  const [medicalNote, setMedicalNote] = useState('');
  const [coachShareConsent, setCoachShareConsent] = useState(true);
  const [guardianConsent, setGuardianConsent] = useState(false);
  const [showOptional, setShowOptional] = useState(false);
  const [emergencyContactName, setEmergencyContactName] = useState('');
  const [emergencyContactPhone, setEmergencyContactPhone] = useState('');
  const [preferredBatchTime, setPreferredBatchTime] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [joinedWelcome, setJoinedWelcome] = useState(false);

  const isPaidClub = club.monthlyFeeInr > 0;
  const isMinor = isMinorJoinAgeGroup(ageGroup);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    const payload: FastJoinAnswers = {
      name: name.trim(),
      phone: phone.trim(),
      experienceLevel,
      mainGoal,
      ageGroup,
      hasMedicalCondition,
      medicalNote: hasMedicalCondition ? medicalNote.trim() : null,
      coachShareConsent,
      guardianConsent: isMinor ? guardianConsent : undefined,
      emergencyContactName: emergencyContactName.trim() || null,
      emergencyContactPhone: emergencyContactPhone.trim() || null,
      preferredBatchTime: preferredBatchTime.trim() || null,
    };

    const validation = validateFastJoinForm(payload);
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    setErrors({});
    setBusy(true);
    try {
      await onSubmit({
        ...payload,
        phone: validation.normalizedPhone!,
      });
      setJoinedWelcome(true);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Could not join club. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  if (joinedWelcome) {
    const waDigits = (coachWhatsappNumber ?? '').replace(/\D/g, '');
    return (
      <div
        data-testid="fast-join-welcome"
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #d1fae5',
          borderRadius: '20px',
          padding: '22px 18px',
          maxWidth: '480px',
          margin: '12px auto',
          color: '#111318',
          textAlign: 'center',
        }}
      >
        <CheckCircle2 size={36} color="#16a34a" style={{ marginBottom: '8px' }} />
        <h2 style={{ margin: '0 0 6px 0', fontSize: '20px', fontWeight: 900 }}>
          Welcome to {club.name}!
        </h2>
        <p style={{ margin: '0 0 12px 0', fontSize: '13px', color: '#475569' }}>
          Club timings: <strong>{club.openHours}</strong> · {club.area}
        </p>
        {showCoachWhatsapp && waDigits.length >= 10 && (
          <a
            href={`https://wa.me/${waDigits}`}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="welcome-coach-whatsapp-btn"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              width: '100%',
              minHeight: '44px',
              borderRadius: '12px',
              backgroundColor: '#16a34a',
              color: '#ffffff',
              fontSize: '13px',
              fontWeight: 800,
              textDecoration: 'none',
              marginBottom: '10px',
            }}
          >
            <MessageCircle size={16} /> Message coach on WhatsApp
          </a>
        )}
        <button
          type="button"
          onClick={onDone ?? onCancel}
          data-testid="fast-join-welcome-done-btn"
          style={{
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
          Go to {club.name}
        </button>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      data-testid="fast-join-form"
      style={{
        backgroundColor: '#ffffff',
        border: '1px solid #eceff5',
        borderRadius: '20px',
        padding: '18px 16px',
        maxWidth: '480px',
        margin: '12px auto 144px auto',
        color: '#111318',
      }}
    >
      <button
        type="button"
        onClick={onCancel}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          background: 'none',
          border: 'none',
          color: '#64748b',
          fontSize: '12px',
          fontWeight: 700,
          cursor: 'pointer',
          padding: 0,
          marginBottom: '10px',
        }}
      >
        <ArrowLeft size={14} /> Back
      </button>

      <h2 style={{ margin: '0 0 4px 0', fontSize: '19px', fontWeight: 900 }}>
        Join {club.name}
      </h2>
      {isPaidClub && (
        <div
          data-testid="fast-join-fee-line"
          style={{ fontSize: '13px', fontWeight: 800, color: '#2557ff', marginBottom: '10px' }}
        >
          {formatPrice(club.monthlyFeeInr, 'IN')}/month to {club.name}
        </div>
      )}

      {submitError && (
        <div
          role="alert"
          data-testid="fast-join-submit-error"
          style={{
            backgroundColor: '#fff1f2',
            border: '1px solid #fecaca',
            color: '#b91c1c',
            borderRadius: '10px',
            padding: '8px 10px',
            fontSize: '12px',
            fontWeight: 700,
            marginBottom: '10px',
          }}
        >
          {submitError}
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <label style={labelStyle}>
          <span>Name *</span>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            data-testid="fast-join-name"
            style={inputStyle}
          />
          {errors.name && <span style={errStyle}>{errors.name}</span>}
        </label>

        <label style={labelStyle}>
          <span>Phone / WhatsApp (+91) *</span>
          <input
            type="tel"
            placeholder="+91 9876543210"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            data-testid="fast-join-phone"
            style={inputStyle}
          />
          {errors.phone && <span style={errStyle}>{errors.phone}</span>}
        </label>

        <label style={labelStyle}>
          <span>Experience level *</span>
          <select
            value={experienceLevel}
            onChange={(e) => setExperienceLevel(e.target.value as JoinExperienceLevel)}
            data-testid="fast-join-experience"
            style={inputStyle}
          >
            {JOIN_EXPERIENCE_LEVELS.map((lv) => (
              <option key={lv} value={lv}>
                {lv}
              </option>
            ))}
          </select>
        </label>

        <label style={labelStyle}>
          <span>Main goal *</span>
          <select
            value={mainGoal}
            onChange={(e) => setMainGoal(e.target.value as JoinMainGoal)}
            data-testid="fast-join-goal"
            style={inputStyle}
          >
            {JOIN_MAIN_GOALS.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </label>

        <label style={labelStyle}>
          <span>Age group *</span>
          <select
            value={ageGroup}
            onChange={(e) => setAgeGroup(e.target.value as JoinAgeGroup)}
            data-testid="fast-join-age-group"
            style={inputStyle}
          >
            {JOIN_AGE_GROUPS.map((ag) => (
              <option key={ag} value={ag}>
                {ag}
              </option>
            ))}
          </select>
        </label>

        {/* Health question */}
        <div>
          <div style={{ fontSize: '12px', fontWeight: 800, color: '#334155', marginBottom: '6px' }}>
            Any injury or medical condition your coach should know?
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              onClick={() => setHasMedicalCondition(false)}
              data-testid="fast-join-medical-no"
              style={chipBtnStyle(!hasMedicalCondition)}
            >
              No
            </button>
            <button
              type="button"
              onClick={() => setHasMedicalCondition(true)}
              data-testid="fast-join-medical-yes"
              style={chipBtnStyle(hasMedicalCondition)}
            >
              Yes
            </button>
          </div>
          {hasMedicalCondition && (
            <input
              type="text"
              placeholder="Short note (e.g. left wrist sprain)"
              value={medicalNote}
              onChange={(e) => setMedicalNote(e.target.value)}
              data-testid="fast-join-medical-note"
              style={{ ...inputStyle, marginTop: '8px' }}
            />
          )}
          {errors.medicalNote && <span style={errStyle}>{errors.medicalNote}</span>}
        </div>

        {/* Consent checkboxes */}
        <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', fontSize: '12px', fontWeight: 700, color: '#334155' }}>
          <input
            type="checkbox"
            checked={coachShareConsent}
            onChange={(e) => setCoachShareConsent(e.target.checked)}
            data-testid="fast-join-share-consent"
          />
          <span>Share my training summary with my coach (scores &amp; workout minutes — never video)</span>
        </label>
        {errors.coachShareConsent && <span style={errStyle}>{errors.coachShareConsent}</span>}

        {isMinor && (
          <div>
            <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', fontSize: '12px', fontWeight: 700, color: '#b45309' }}>
              <input
                type="checkbox"
                checked={guardianConsent}
                onChange={(e) => setGuardianConsent(e.target.checked)}
                data-testid="fast-join-guardian-consent"
              />
              <span>A parent or guardian agrees</span>
            </label>
            {errors.guardianConsent && <span style={errStyle}>{errors.guardianConsent}</span>}
          </div>
        )}

        {/* Optional fields collapsible */}
        <button
          type="button"
          onClick={() => setShowOptional((v) => !v)}
          data-testid="fast-join-optional-toggle"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            background: 'none',
            border: 'none',
            color: '#2557ff',
            fontSize: '12px',
            fontWeight: 800,
            cursor: 'pointer',
            padding: '4px 0',
            alignSelf: 'flex-start',
          }}
        >
          {showOptional ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          Add more (optional)
        </button>

        {showOptional && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <input
              type="text"
              placeholder="Emergency contact name"
              value={emergencyContactName}
              onChange={(e) => setEmergencyContactName(e.target.value)}
              style={inputStyle}
            />
            <input
              type="tel"
              placeholder="Emergency contact phone"
              value={emergencyContactPhone}
              onChange={(e) => setEmergencyContactPhone(e.target.value)}
              style={inputStyle}
            />
            <input
              type="text"
              placeholder={`Preferred batch time (club hours: ${club.openHours})`}
              value={preferredBatchTime}
              onChange={(e) => setPreferredBatchTime(e.target.value)}
              style={inputStyle}
            />
          </div>
        )}

        {isPaidClub && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: '#15803d', fontWeight: 700 }}>
            <ShieldCheck size={13} />
            <span>{BILLING_PREVIEW_MESSAGE}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={busy}
          data-testid="fast-join-submit-btn"
          style={{
            width: '100%',
            minHeight: '48px',
            borderRadius: '12px',
            border: 'none',
            backgroundColor: '#2557ff',
            color: '#ffffff',
            fontSize: '15px',
            fontWeight: 900,
            cursor: busy ? 'wait' : 'pointer',
            marginTop: '4px',
          }}
        >
          {busy
            ? 'Joining...'
            : isPaidClub
              ? `Pay & join (${formatPrice(club.monthlyFeeInr, 'IN')}/mo)`
              : `Join ${club.name}`}
        </button>
      </div>
    </form>
  );
};

const labelStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '4px',
  fontSize: '12px',
  fontWeight: 800,
  color: '#334155',
};

const inputStyle: React.CSSProperties = {
  width: '100%',
  minHeight: '42px',
  borderRadius: '10px',
  border: '1px solid #cbd5e1',
  backgroundColor: '#f8fafc',
  padding: '0 12px',
  fontSize: '13px',
  fontWeight: 600,
  color: '#111318',
  boxSizing: 'border-box',
};

const errStyle: React.CSSProperties = {
  fontSize: '11px',
  fontWeight: 700,
  color: '#dc2626',
};

const chipBtnStyle = (active: boolean): React.CSSProperties => ({
  minHeight: '34px',
  padding: '4px 14px',
  borderRadius: '999px',
  border: active ? '1.5px solid #2557ff' : '1px solid #cbd5e1',
  backgroundColor: active ? '#eef2ff' : '#f8fafc',
  color: active ? '#2557ff' : '#475569',
  fontSize: '12px',
  fontWeight: 800,
  cursor: 'pointer',
});
