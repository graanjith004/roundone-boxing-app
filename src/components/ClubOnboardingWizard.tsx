import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Building2, CheckCircle2, ShieldCheck } from 'lucide-react';
import {
  CLUB_PLAN_MAX_STUDENTS,
  CLUB_PLAN_PRICE_MONTHLY_INR,
  CLUB_PLAN_TRIAL_DAYS,
  formatPrice,
} from '../config/pricing';
import { BILLING_PREVIEW_MESSAGE, computeTrialEndDate, formatBillingDate } from '../lib/plan';
import { CERTIFICATE_TYPES } from '../config/marketplace';
import {
  COACH_SPECIALITIES,
  CoachProfileDoc,
} from '../lib/coachProfiles';

export interface ClubOnboardingPayload {
  club: {
    name: string;
    area: string;
    openHours: string;
    monthlyFeeInr: number;
    tagline: string;
  };
  coachProfile: Omit<CoachProfileDoc, 'coachUid' | 'badges' | 'checkedCertificates' | 'updatedAt'>;
}

export interface ClubOnboardingWizardProps {
  defaultCoachName?: string;
  onComplete: (payload: ClubOnboardingPayload) => Promise<void>;
  onCancel: () => void;
}

export const ClubOnboardingWizard: React.FC<ClubOnboardingWizardProps> = ({
  defaultCoachName = '',
  onComplete,
  onCancel,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Step 1: Club basics
  const [clubName, setClubName] = useState('');
  const [clubArea, setClubArea] = useState('');
  const [clubTimings, setClubTimings] = useState('6:00 AM – 9:00 PM');
  const [clubFee, setClubFee] = useState('1500');
  const [clubTagline, setClubTagline] = useState('');

  // Step 2: Coach profile (name, photo, experience, 1 qualification required)
  const [coachName, setCoachName] = useState(defaultCoachName);
  const [photoUrl, setPhotoUrl] = useState('');
  const [yearsCoaching, setYearsCoaching] = useState('5');
  const [qualificationTitle, setQualificationTitle] = useState<string>(CERTIFICATE_TYPES[0].labelEn);
  const [customQualification, setCustomQualification] = useState('');
  const [qualificationIssuer, setQualificationIssuer] = useState('SAI / BFI');
  const [qualificationYear, setQualificationYear] = useState('2021');
  const [selectedSpecialities, setSelectedSpecialities] = useState<string[]>(['Beginners']);

  const trialEndLabel = formatBillingDate(computeTrialEndDate(Date.now(), CLUB_PLAN_TRIAL_DAYS));
  const clubPriceLabel = formatPrice(CLUB_PLAN_PRICE_MONTHLY_INR, 'IN');

  const handleNextFromStep1 = () => {
    setError(null);
    if (!clubName.trim() || !clubArea.trim()) {
      setError('Please enter your club name and area/city.');
      return;
    }
    setStep(2);
  };

  const handleNextFromStep2 = () => {
    setError(null);
    const finalQual = customQualification.trim() || qualificationTitle.trim();
    if (!coachName.trim()) {
      setError('Please enter your coach name.');
      return;
    }
    if (!photoUrl.trim()) {
      setError('Please add a profile photo URL.');
      return;
    }
    const yrs = Number(yearsCoaching);
    if (!Number.isFinite(yrs) || yrs <= 0) {
      setError('Please enter your years of coaching experience.');
      return;
    }
    if (!finalQual) {
      setError('Please select or enter at least one coaching qualification.');
      return;
    }
    setStep(3);
  };

  const handleSubmit = async () => {
    setError(null);
    setBusy(true);
    try {
      const parsedFee = clubFee.trim() ? Number(clubFee) : 0;
      const finalQual = customQualification.trim() || qualificationTitle.trim();
      await onComplete({
        club: {
          name: clubName.trim(),
          area: clubArea.trim(),
          openHours: clubTimings.trim() || '6:00 AM – 9:00 PM',
          monthlyFeeInr: Number.isFinite(parsedFee) && parsedFee > 0 ? Math.round(parsedFee) : 0,
          tagline: clubTagline.trim() || 'Structured boxing fundamentals and conditioning',
        },
        coachProfile: {
          clubId: '',
          displayName: coachName.trim(),
          photoUrl: photoUrl.trim(),
          headline: `Head Coach, ${clubName.trim()}`,
          yearsCoaching: Math.max(1, Math.round(Number(yearsCoaching) || 1)),
          yearsBoxing: Math.max(1, Math.round(Number(yearsCoaching) || 1)),
          city: clubArea.trim(),
          clubAddress: clubArea.trim(),
          mapsUrl: null,
          batches: [],
          instagramUrl: null,
          youtubeUrl: null,
          facebookUrl: null,
          achievements: [],
          notableStudents: [],
          fightRecord: '',
          boxRecUrl: null,
          averageRating: 0,
          ratingCount: 0,
          responseTimeLabel: 'Usually replies within a few hours',
          specialities: selectedSpecialities.length > 0 ? selectedSpecialities : ['Beginners'],
          languages: ['English'],
          bio: finalQual ? `${finalQual} (${qualificationIssuer.trim() || 'Certified'}, ${qualificationYear || new Date().getFullYear()})` : '',
        },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start your club right now.');
    } finally {
      setBusy(false);
    }
  };

  const toggleSpeciality = (spec: string) => {
    setSelectedSpecialities((prev) =>
      prev.includes(spec) ? prev.filter((s) => s !== spec) : [...prev, spec],
    );
  };

  return (
    <div
      data-testid="club-onboarding-wizard"
      style={{
        backgroundColor: '#ffffff',
        border: '1px solid #eceff5',
        borderRadius: '20px',
        padding: '18px 16px',
        marginBottom: '14px',
        boxShadow: '0 10px 26px rgba(15, 23, 42, 0.06)',
        color: '#111318',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Building2 size={18} color="#2557ff" />
          <h2 style={{ margin: 0, fontSize: '16px', fontWeight: 900 }}>
            Start your club · Step {step} of 3
          </h2>
        </div>
        <button
          type="button"
          onClick={onCancel}
          style={{
            background: 'none',
            border: 'none',
            color: '#64748b',
            fontSize: '12px',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          Cancel
        </button>
      </div>

      {/* Progress bar */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '6px', marginBottom: '14px' }}>
        {[1, 2, 3].map((n) => (
          <div
            key={n}
            style={{
              height: '4px',
              borderRadius: '999px',
              backgroundColor: n <= step ? '#2557ff' : '#e2e8f0',
            }}
          />
        ))}
      </div>

      {error && (
        <div
          role="alert"
          data-testid="club-onboarding-error"
          style={{
            backgroundColor: '#fff1f2',
            border: '1px solid #fecaca',
            color: '#b91c1c',
            borderRadius: '10px',
            padding: '8px 10px',
            fontSize: '12px',
            fontWeight: 700,
            marginBottom: '12px',
          }}
        >
          {error}
        </div>
      )}

      {step === 1 && (
        <div data-testid="club-onboarding-step-1" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ fontSize: '13px', fontWeight: 800, color: '#334155' }}>Step 1: Club basics</div>
          <input
            type="text"
            placeholder="Club name (e.g. Marina Boxing Club)"
            value={clubName}
            onChange={(e) => setClubName(e.target.value)}
            data-testid="wizard-club-name"
            style={inputStyle}
          />
          <input
            type="text"
            placeholder="Area / City (e.g. Adyar, Chennai)"
            value={clubArea}
            onChange={(e) => setClubArea(e.target.value)}
            data-testid="wizard-club-area"
            style={inputStyle}
          />
          <input
            type="text"
            placeholder="Timings (e.g. 6:00 AM – 9:00 PM)"
            value={clubTimings}
            onChange={(e) => setClubTimings(e.target.value)}
            data-testid="wizard-club-timings"
            style={inputStyle}
          />
          <input
            type="number"
            min={0}
            placeholder="Monthly fee students pay (₹)"
            value={clubFee}
            onChange={(e) => setClubFee(e.target.value)}
            data-testid="wizard-club-fee"
            style={inputStyle}
          />
          <input
            type="text"
            placeholder="Tagline (optional)"
            value={clubTagline}
            onChange={(e) => setClubTagline(e.target.value)}
            data-testid="wizard-club-tagline"
            style={inputStyle}
          />
          <button
            type="button"
            onClick={handleNextFromStep1}
            data-testid="wizard-next-step-1"
            style={primaryBtnStyle}
          >
            Next: Coach Profile <ArrowRight size={15} />
          </button>
        </div>
      )}

      {step === 2 && (
        <div data-testid="club-onboarding-step-2" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ fontSize: '13px', fontWeight: 800, color: '#334155' }}>
            Step 2: Coach profile (required to appear in search)
          </div>
          <input
            type="text"
            placeholder="Coach display name"
            value={coachName}
            onChange={(e) => setCoachName(e.target.value)}
            data-testid="wizard-coach-name"
            style={inputStyle}
          />
          <input
            type="url"
            placeholder="Coach photo URL (https://...)"
            value={photoUrl}
            onChange={(e) => setPhotoUrl(e.target.value)}
            data-testid="wizard-coach-photo"
            style={inputStyle}
          />
          <input
            type="number"
            min={1}
            placeholder="Years coaching"
            value={yearsCoaching}
            onChange={(e) => setYearsCoaching(e.target.value)}
            data-testid="wizard-coach-years"
            style={inputStyle}
          />
          <select
            aria-label="Qualification"
            value={qualificationTitle}
            onChange={(e) => setQualificationTitle(e.target.value)}
            data-testid="wizard-coach-qualification"
            style={inputStyle}
          >
            {CERTIFICATE_TYPES.map((ct) => (
              <option key={ct.id} value={ct.labelEn}>
                {ct.labelEn}
              </option>
            ))}
          </select>
          <input
            type="text"
            placeholder="Or type another qualification (optional)"
            value={customQualification}
            onChange={(e) => setCustomQualification(e.target.value)}
            data-testid="wizard-coach-custom-qual"
            style={inputStyle}
          />
          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '8px' }}>
            <input
              type="text"
              placeholder="Issuer (e.g. SAI)"
              value={qualificationIssuer}
              onChange={(e) => setQualificationIssuer(e.target.value)}
              style={inputStyle}
            />
            <input
              type="number"
              placeholder="Year"
              value={qualificationYear}
              onChange={(e) => setQualificationYear(e.target.value)}
              style={inputStyle}
            />
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {COACH_SPECIALITIES.map((spec) => {
              const active = selectedSpecialities.includes(spec);
              return (
                <button
                  key={spec}
                  type="button"
                  onClick={() => toggleSpeciality(spec)}
                  style={{
                    padding: '4px 10px',
                    borderRadius: '999px',
                    border: active ? '1.5px solid #2557ff' : '1px solid #cbd5e1',
                    backgroundColor: active ? '#eef2ff' : '#f8fafc',
                    color: active ? '#2557ff' : '#475569',
                    fontSize: '11px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {spec}
                </button>
              );
            })}
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button type="button" onClick={() => setStep(1)} style={secondaryBtnStyle}>
              <ArrowLeft size={14} /> Back
            </button>
            <button
              type="button"
              onClick={handleNextFromStep2}
              data-testid="wizard-next-step-2"
              style={{ ...primaryBtnStyle, flex: 1 }}
            >
              Next: Club Plan <ArrowRight size={15} />
            </button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div data-testid="club-onboarding-step-3" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ fontSize: '13px', fontWeight: 800, color: '#334155' }}>Step 3: Club plan</div>
          <div
            data-testid="wizard-plan-summary"
            style={{
              backgroundColor: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '14px',
              padding: '14px',
            }}
          >
            <div style={{ fontSize: '15px', fontWeight: 900, color: '#111318', marginBottom: '4px' }}>
              Free for {CLUB_PLAN_TRIAL_DAYS} days. {clubPriceLabel}/month from {trialEndLabel}. Up to {CLUB_PLAN_MAX_STUDENTS} students.
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: '#15803d', fontWeight: 700, marginTop: '6px' }}>
              <ShieldCheck size={14} />
              <span>{BILLING_PREVIEW_MESSAGE}</span>
            </div>
          </div>
          <div style={{ fontSize: '12px', color: '#475569', lineHeight: 1.45 }}>
            <strong>{clubName}</strong> ({clubArea}) · Student fee: ₹{Number(clubFee) || 0}/month · Coach: {coachName}
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button type="button" onClick={() => setStep(2)} style={secondaryBtnStyle}>
              <ArrowLeft size={14} /> Back
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleSubmit}
              data-testid="wizard-start-club-btn"
              style={{ ...primaryBtnStyle, flex: 1 }}
            >
              <CheckCircle2 size={15} />
              {busy ? 'Creating club...' : 'Start my club'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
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

const primaryBtnStyle: React.CSSProperties = {
  minHeight: '44px',
  padding: '0 16px',
  borderRadius: '12px',
  border: 'none',
  backgroundColor: '#2557ff',
  color: '#ffffff',
  fontSize: '13px',
  fontWeight: 800,
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '6px',
};

const secondaryBtnStyle: React.CSSProperties = {
  minHeight: '44px',
  padding: '0 14px',
  borderRadius: '12px',
  border: '1px solid #cbd5e1',
  backgroundColor: '#ffffff',
  color: '#334155',
  fontSize: '13px',
  fontWeight: 800,
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '4px',
};
