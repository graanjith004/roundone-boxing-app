import React, { useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Check,
  KeyRound,
  LogOut,
  ShieldCheck,
  Trash2,
  UserRound,
} from 'lucide-react';
import { VoiceCoach } from '../lib/audioQueue';
import { GUIDED_ONBOARDING_COPY, Language } from '../lib/i18n';
import { HelpFaqSection } from '../components/pilot/HelpFaqSection';
import { GearMode } from '../lib/userProfile';
import { Stance } from '../live/reference';
import { VoiceCoachSetting } from '../components/VoiceCoachSetting';
import {
  AccountRole,
  CreateCoachClubInput,
  FirestoreUserDoc,
  UserAgeGroup,
  formatFirestoreActionError,
} from '../lib/firestoreStore';
import { COUNTRY_OPTIONS, normalizeCountryCode } from '../config/pricing';
import { ClubOnboardingPayload, ClubOnboardingWizard } from '../components/ClubOnboardingWizard';

export interface ProfileScreenProps {
  user: FirestoreUserDoc;
  language: Language;
  voiceCoach: VoiceCoach;
  gearMode: GearMode;
  stance: Stance;
  country?: string;
  onChangeCountry?: (nextCountry: string) => Promise<void> | void;
  onChangeName: (nextName: string) => Promise<void> | void;
  onChangeVoiceCoach: (next: VoiceCoach) => void;
  onChangeGearMode: (next: GearMode) => void;
  onToggleLanguage: () => void;
  onChangeStance: (next: Stance) => void;
  onChangeConsent: (consent: boolean) => Promise<void> | void;
  onChangeAgeGroup?: (ageGroup: UserAgeGroup, guardianConsent?: boolean) => Promise<void> | void;
  onChangeUsageTracking?: (enabled: boolean) => Promise<void> | void;
  onDeleteUsageHistory?: () => Promise<void> | void;
  onCreateClub: (input: CreateCoachClubInput) => Promise<void>;
  onStartCoachClub?: (payload: ClubOnboardingPayload) => Promise<void>;
  onClearClubJoinAnswers?: () => Promise<void>;
  onClaimClub?: (code: string) => Promise<void>;
  onSwitchRole?: (nextRole: AccountRole) => Promise<void>;
  onToggleCoachAlsoTrains?: (enabled: boolean) => Promise<void>;
  onReplayGuide?: () => void;
  /** When true, automatically expands the "Create your club" form on mount. */
  initialOpenCreateClub?: boolean;
  onSignOut: () => Promise<void>;
  onDeleteAccount: () => Promise<void>;
  onClose?: () => void;
}

export const ProfileScreen: React.FC<ProfileScreenProps> = ({
  user,
  language,
  voiceCoach,
  gearMode,
  stance,
  country,
  onChangeCountry,
  onChangeName,
  onChangeVoiceCoach,
  onChangeGearMode,
  onToggleLanguage,
  onChangeStance,
  onChangeConsent,
  onChangeAgeGroup,
  onChangeUsageTracking,
  onDeleteUsageHistory,
  onCreateClub,
  onStartCoachClub,
  onClearClubJoinAnswers: _onClearClubJoinAnswers,
  onClaimClub,
  onSwitchRole,
  onToggleCoachAlsoTrains,
  onReplayGuide,
  initialOpenCreateClub = false,
  onSignOut,
  onDeleteAccount,
  onClose,
}) => {
  const [nameDraft, setNameDraft] = useState(user.name);
  const [nameSaved, setNameSaved] = useState(false);

  // "Are you a coach? Create your club."
  const [showCreateClubForm, setShowCreateClubForm] = useState(initialOpenCreateClub);
  const [clubName, setClubName] = useState('');
  const [clubArea, setClubArea] = useState('');
  const [clubTimings, setClubTimings] = useState('6:00 AM – 9:00 PM');
  const [clubFee, setClubFee] = useState('');
  const [clubTagline, setClubTagline] = useState('');
  const [clubBusy, setClubBusy] = useState(false);
  const [clubError, setClubError] = useState<string | null>(null);

  // "Claim a club board"
  const [showClaimClubForm, setShowClaimClubForm] = useState(false);
  const [claimCode, setClaimCode] = useState('');
  const [claimBusy, setClaimBusy] = useState(false);
  const [claimError, setClaimError] = useState<string | null>(null);

  // Delete usage history feedback
  const [usageDeleteBusy, setUsageDeleteBusy] = useState(false);
  const [usageDeleteNotice, setUsageDeleteNotice] = useState<string | null>(null);

  // Role switcher state (Part 1)
  const [roleBusy, setRoleBusy] = useState(false);
  const [roleError, setRoleError] = useState<string | null>(null);

  // Delete account confirmation
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleSaveName = async () => {
    await onChangeName(nameDraft);
    setNameSaved(true);
    setTimeout(() => setNameSaved(false), 2000);
  };

  const handleSubmitClub = async (e: React.FormEvent) => {
    e.preventDefault();
    setClubError(null);
    if (!clubName.trim() || !clubArea.trim()) {
      setClubError('Please enter your club name and area.');
      return;
    }
    setClubBusy(true);
    try {
      const parsedFee = clubFee.trim() ? Number(clubFee) : 0;
      await onCreateClub({
        name: clubName,
        area: clubArea,
        openHours: clubTimings,
        monthlyFeeInr: Number.isFinite(parsedFee) && parsedFee > 0 ? Math.round(parsedFee) : 0,
        tagline: clubTagline || 'Structured boxing fundamentals and conditioning',
      });
      setShowCreateClubForm(false);
    } catch (err) {
      setClubError(formatFirestoreActionError(err, 'club_edit'));
    } finally {
      setClubBusy(false);
    }
  };

  const handleSubmitClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onClaimClub) return;
    setClaimError(null);
    if (!claimCode.trim()) {
      setClaimError('Please enter your club claim code.');
      return;
    }
    setClaimBusy(true);
    try {
      await onClaimClub(claimCode.trim());
      setClaimCode('');
      setShowClaimClubForm(false);
    } catch (err) {
      setClaimError(formatFirestoreActionError(err, 'claim'));
    } finally {
      setClaimBusy(false);
    }
  };

  const handleDeleteUsageHistory = async () => {
    if (!onDeleteUsageHistory) return;
    setUsageDeleteBusy(true);
    setUsageDeleteNotice(null);
    try {
      await onDeleteUsageHistory();
      setUsageDeleteNotice('Your usage history has been deleted.');
    } catch {
      setUsageDeleteNotice('Could not delete usage history right now. Please try again.');
    } finally {
      setUsageDeleteBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      await onDeleteAccount();
    } catch (err) {
      setDeleteError(
        err instanceof Error
          ? err.message
          : 'Could not delete account. Please sign out, sign back in, and try again.',
      );
      setDeleteBusy(false);
    }
  };

  return (
    <div
      data-testid="profile-screen"
      style={{ padding: '12px 18px 144px 18px', maxWidth: '480px', margin: '0 auto' }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '8px',
          marginBottom: '14px',
        }}
      >
        <div>
          <span style={{ fontSize: '12px', fontWeight: 700, color: '#64748b' }}>
            {user.email || 'Account'}
          </span>
          <h1
            style={{
              margin: '2px 0 0 0',
              fontSize: '23px',
              fontWeight: 900,
              color: '#111318',
              letterSpacing: '-0.02em',
            }}
          >
            PROFILE
          </h1>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            style={{
              minHeight: '34px',
              padding: '5px 12px',
              borderRadius: '999px',
              border: '1px solid #e2e8f0',
              backgroundColor: '#ffffff',
              color: '#111318',
              fontSize: '12px',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            Done
          </button>
        )}
      </div>

      {/* Editable Display Name */}
      <section
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #eceff5',
          borderRadius: '20px',
          padding: '16px',
          marginBottom: '12px',
          boxShadow: '0 8px 22px rgba(15, 23, 42, 0.04)',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            fontSize: '12px',
            fontWeight: 900,
            color: '#111318',
            marginBottom: '8px',
          }}
        >
          <UserRound size={14} color="#2557ff" />
          Display Name
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <input
            type="text"
            value={nameDraft}
            onChange={(e) => setNameDraft(e.target.value)}
            placeholder="Your name"
            maxLength={40}
            aria-label="Display Name"
            data-testid="profile-name-input"
            style={{
              flex: 1,
              minHeight: '40px',
              borderRadius: '10px',
              border: '1px solid #dce3ee',
              backgroundColor: '#f8fafc',
              padding: '0 12px',
              fontSize: '13px',
              fontWeight: 700,
              color: '#111318',
            }}
          />
          <button
            type="button"
            onClick={handleSaveName}
            data-testid="profile-save-name-btn"
            style={{
              minHeight: '40px',
              padding: '0 14px',
              borderRadius: '10px',
              border: 'none',
              backgroundColor: '#2557ff',
              color: '#ffffff',
              fontSize: '12px',
              fontWeight: 800,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
            }}
          >
            <Check size={14} />
            {nameSaved ? 'Saved' : 'Save'}
          </button>
        </div>
      </section>

      {/* Preferences: Gear, Language, Stance, Country */}
      <section
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #eceff5',
          borderRadius: '20px',
          padding: '16px',
          marginBottom: '12px',
          boxShadow: '0 8px 22px rgba(15, 23, 42, 0.04)',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '13px', fontWeight: 800, color: '#111318' }}>Hand Gear</span>
          <div style={{ display: 'flex', gap: '6px' }}>
            {(['bare', 'gloves'] as GearMode[]).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => onChangeGearMode(g)}
                data-testid={`profile-gear-${g}`}
                style={{
                  minHeight: '32px',
                  padding: '4px 10px',
                  borderRadius: '10px',
                  border: gearMode === g ? '1.5px solid #2557ff' : '1px solid #e2e8f0',
                  backgroundColor: gearMode === g ? '#eef2ff' : '#f8fafc',
                  color: gearMode === g ? '#2557ff' : '#64748b',
                  fontSize: '11px',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                {g === 'bare' ? 'Bare Hands' : 'Gloves'}
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '13px', fontWeight: 800, color: '#111318' }}>Stance</span>
          <div style={{ display: 'flex', gap: '6px' }}>
            {(['orthodox', 'southpaw'] as Stance[]).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => onChangeStance(s)}
                data-testid={`profile-stance-${s}`}
                style={{
                  minHeight: '32px',
                  padding: '4px 10px',
                  borderRadius: '10px',
                  border: stance === s ? '1.5px solid #2557ff' : '1px solid #e2e8f0',
                  backgroundColor: stance === s ? '#eef2ff' : '#f8fafc',
                  color: stance === s ? '#2557ff' : '#64748b',
                  fontSize: '11px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  textTransform: 'capitalize',
                }}
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '13px', fontWeight: 800, color: '#111318' }}>Language</span>
          <button
            type="button"
            onClick={onToggleLanguage}
            data-testid="profile-language-toggle"
            style={{
              minHeight: '32px',
              padding: '4px 12px',
              borderRadius: '10px',
              border: '1px solid #e2e8f0',
              backgroundColor: '#f8fafc',
              color: '#111318',
              fontSize: '11px',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            {language === 'en' ? 'English (Switch to தமிழ்)' : 'தமிழ் (Switch to English)'}
          </button>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '13px', fontWeight: 800, color: '#111318' }}>Country</span>
          <select
            aria-label="Country"
            data-testid="profile-country-select"
            value={normalizeCountryCode(country ?? user.country ?? 'IN')}
            onChange={(e) => onChangeCountry?.(e.target.value)}
            style={{
              minHeight: '34px',
              padding: '4px 10px',
              borderRadius: '10px',
              border: '1px solid #e2e8f0',
              backgroundColor: '#f8fafc',
              color: '#111318',
              fontSize: '12px',
              fontWeight: 800,
              cursor: 'pointer',
              maxWidth: '200px',
            }}
          >
            {COUNTRY_OPTIONS.map((opt) => (
              <option key={opt.code} value={opt.code}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Voice Coach */}
      <VoiceCoachSetting
        voiceCoach={voiceCoach}
        language={language}
        onChangeVoiceCoach={onChangeVoiceCoach}
      />

      {/* Club Coach Data Sharing Consent */}
      <section
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #eceff5',
          borderRadius: '20px',
          padding: '16px',
          marginBottom: '12px',
          boxShadow: '0 8px 22px rgba(15, 23, 42, 0.04)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px' }}>
          <ShieldCheck size={15} color="#2557ff" />
          <span style={{ fontSize: '13px', fontWeight: 900, color: '#111318' }}>
            Coach Summary Sharing
          </span>
        </div>
        <p style={{ margin: '0 0 10px 0', fontSize: '12px', color: '#64748b', lineHeight: 1.45 }}>
          Share your training summary (sessions, scores, skip reasons) with your club coach.
          Video and body landmarks stay on your device.
        </p>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            type="button"
            onClick={() => onChangeConsent(true)}
            data-testid="profile-consent-yes"
            style={{
              flex: 1,
              minHeight: '36px',
              borderRadius: '10px',
              border: user.coachShareConsent === true ? '1.5px solid #16a34a' : '1px solid #e2e8f0',
              backgroundColor: user.coachShareConsent === true ? '#dcfce7' : '#f8fafc',
              color: user.coachShareConsent === true ? '#15803d' : '#475569',
              fontSize: '12px',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            Yes, Share
          </button>
          <button
            type="button"
            onClick={() => onChangeConsent(false)}
            data-testid="profile-consent-no"
            style={{
              flex: 1,
              minHeight: '36px',
              borderRadius: '10px',
              border: user.coachShareConsent === false ? '1.5px solid #111318' : '1px solid #e2e8f0',
              backgroundColor: user.coachShareConsent === false ? '#111318' : '#f8fafc',
              color: user.coachShareConsent === false ? '#ffffff' : '#475569',
              fontSize: '12px',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            Not now
          </button>
        </div>
      </section>

      {/* Privacy & App Usage (Adults Only) */}
      <section
        data-testid="profile-usage-privacy-card"
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #eceff5',
          borderRadius: '20px',
          padding: '16px',
          marginBottom: '12px',
          boxShadow: '0 8px 22px rgba(15, 23, 42, 0.04)',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <ShieldCheck size={15} color="#2557ff" />
          <span style={{ fontSize: '13px', fontWeight: 900, color: '#111318' }}>
            Privacy &amp; App Usage
          </span>
        </div>
        <p
          data-testid="profile-privacy-statement"
          style={{ margin: 0, fontSize: '12px', color: '#475569', lineHeight: 1.45 }}
        >
          We record when you open and leave the app and how many minutes you train, to improve RoundOne. Adults only. You can turn it off and delete it in Profile.
        </p>

        {user.ageGroup === 'adult' ? (
          <>
            <label
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: '10px',
                backgroundColor: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '12px',
                padding: '10px 12px',
                cursor: 'pointer',
              }}
            >
              <div>
                <div style={{ fontSize: '12px', fontWeight: 800, color: '#111318' }}>
                  Help improve RoundOne: record how long I use the app
                </div>
                <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                  Only open/exit times and active minutes. No location, contacts, or camera frames.
                </div>
              </div>
              <input
                type="checkbox"
                role="switch"
                checked={user.usageTrackingEnabled !== false}
                onChange={(e) => onChangeUsageTracking?.(e.target.checked)}
                data-testid="profile-usage-tracking-switch"
                style={{ width: '18px', height: '18px', accentColor: '#2557ff', marginTop: '2px', flexShrink: 0 }}
              />
            </label>

            <button
              type="button"
              disabled={usageDeleteBusy}
              onClick={handleDeleteUsageHistory}
              data-testid="delete-usage-history-btn"
              style={{
                width: '100%',
                minHeight: '38px',
                borderRadius: '10px',
                border: '1px solid #fecaca',
                backgroundColor: '#fff1f2',
                color: '#b91c1c',
                fontSize: '12px',
                fontWeight: 800,
                cursor: usageDeleteBusy ? 'not-allowed' : 'pointer',
              }}
            >
              {usageDeleteBusy ? 'Deleting usage history...' : 'Delete my usage history'}
            </button>
            {usageDeleteNotice && (
              <div
                data-testid="delete-usage-history-notice"
                style={{ fontSize: '11px', fontWeight: 700, color: '#15803d' }}
              >
                {usageDeleteNotice}
              </div>
            )}
          </>
        ) : user.ageGroup === 'under18' ? (
          <div
            data-testid="profile-under18-usage-note"
            style={{
              backgroundColor: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '12px',
              padding: '10px 12px',
              fontSize: '12px',
              color: '#475569',
              lineHeight: 1.45,
            }}
          >
            App usage timing is disabled for under-18 accounts.
            {onChangeAgeGroup && (
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  marginTop: '8px',
                  fontSize: '12px',
                  fontWeight: 700,
                  color: '#111318',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={user.guardianConsent === true}
                  onChange={(e) => onChangeAgeGroup('under18', e.target.checked)}
                  data-testid="profile-guardian-consent-checkbox"
                />
                Parent/guardian consents to saving workout history in the cloud
              </label>
            )}
          </div>
        ) : (
          <div
            data-testid="profile-age-question"
            style={{
              backgroundColor: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '12px',
              padding: '10px 12px',
            }}
          >
            <div style={{ fontSize: '12px', fontWeight: 800, color: '#111318', marginBottom: '8px' }}>
              Are you 18 or older?
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                onClick={() => onChangeAgeGroup?.('adult')}
                data-testid="profile-age-adult-btn"
                style={{
                  flex: 1,
                  minHeight: '34px',
                  borderRadius: '9px',
                  border: '1px solid #2557ff',
                  backgroundColor: '#eef2ff',
                  color: '#2557ff',
                  fontSize: '12px',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                Yes, 18 or older
              </button>
              <button
                type="button"
                onClick={() => onChangeAgeGroup?.('under18', false)}
                data-testid="profile-age-under18-btn"
                style={{
                  flex: 1,
                  minHeight: '34px',
                  borderRadius: '9px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#ffffff',
                  color: '#334155',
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
      </section>

      {/* "Are you a coach? Create your club." */}
      <section
        data-testid="create-your-club-card"
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #dbe4ff',
          borderRadius: '20px',
          padding: '16px',
          marginBottom: '12px',
          boxShadow: '0 8px 22px rgba(37, 87, 255, 0.06)',
        }}
      >
        {!showCreateClubForm ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <Building2 size={18} color="#2557ff" style={{ flexShrink: 0 }} />
              <div>
                <div style={{ fontSize: '13px', fontWeight: 900, color: '#111318' }}>
                  Are you a coach? Start your club – free for 30 days
                </div>
                <div style={{ fontSize: '11px', color: '#64748b' }}>
                  Manage club videos, invite students, and view consented progress.
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowCreateClubForm(true)}
              data-testid="open-create-club-btn"
              style={{
                minHeight: '36px',
                padding: '6px 12px',
                borderRadius: '10px',
                border: 'none',
                backgroundColor: '#2557ff',
                color: '#ffffff',
                fontSize: '12px',
                fontWeight: 800,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              Start club
            </button>
          </div>
        ) : onStartCoachClub ? (
          <ClubOnboardingWizard
            defaultCoachName={user.name}
            onComplete={async (payload) => {
              await onStartCoachClub(payload);
              setShowCreateClubForm(false);
            }}
            onCancel={() => setShowCreateClubForm(false)}
          />
        ) : (
          <form
            onSubmit={handleSubmitClub}
            data-testid="profile-create-club-form"
            style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}
          >
            <div style={{ fontSize: '14px', fontWeight: 900, color: '#111318', marginBottom: '2px' }}>
              Create Your Club
            </div>
            {clubError && (
              <div
                role="alert"
                data-testid="profile-create-club-error"
                style={{ fontSize: '12px', color: '#b91c1c', fontWeight: 700 }}
              >
                {clubError}
              </div>
            )}
            <input
              type="text"
              value={clubName}
              onChange={(e) => setClubName(e.target.value)}
              placeholder="Club name"
              aria-label="Club name"
              data-testid="profile-club-name-input"
              style={{ minHeight: '38px', borderRadius: '10px', border: '1px solid #dce3ee', padding: '0 10px', fontSize: '13px' }}
            />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 126px', gap: '8px' }}>
              <input
                type="text"
                value={clubArea}
                onChange={(e) => setClubArea(e.target.value)}
                placeholder="Area"
                aria-label="Club area"
                data-testid="profile-club-area-input"
                style={{ minHeight: '38px', borderRadius: '10px', border: '1px solid #dce3ee', padding: '0 10px', fontSize: '13px' }}
              />
              <input
                type="number"
                value={clubFee}
                onChange={(e) => setClubFee(e.target.value)}
                placeholder="Gym fee (opt.)"
                aria-label="Gym fee (paid to the club)"
                data-testid="profile-club-fee-input"
                style={{ minHeight: '38px', borderRadius: '10px', border: '1px solid #dce3ee', padding: '0 10px', fontSize: '13px' }}
              />
            </div>
            <input
              type="text"
              value={clubTimings}
              onChange={(e) => setClubTimings(e.target.value)}
              placeholder="Timings (e.g. 6:00 AM – 9:00 PM)"
              aria-label="Timings"
              data-testid="profile-club-timings-input"
              style={{ minHeight: '38px', borderRadius: '10px', border: '1px solid #dce3ee', padding: '0 10px', fontSize: '13px' }}
            />
            <input
              type="text"
              value={clubTagline}
              onChange={(e) => setClubTagline(e.target.value)}
              placeholder="Short tagline"
              aria-label="Short tagline"
              data-testid="profile-club-tagline-input"
              style={{ minHeight: '38px', borderRadius: '10px', border: '1px solid #dce3ee', padding: '0 10px', fontSize: '13px' }}
            />
            <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
              <button
                type="button"
                onClick={() => setShowCreateClubForm(false)}
                style={{
                  flex: 1,
                  minHeight: '40px',
                  borderRadius: '10px',
                  border: '1px solid #e2e8f0',
                  backgroundColor: '#f8fafc',
                  color: '#475569',
                  fontSize: '12px',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={clubBusy}
                data-testid="profile-create-club-submit"
                style={{
                  flex: 1.4,
                  minHeight: '40px',
                  borderRadius: '10px',
                  border: 'none',
                  backgroundColor: '#2557ff',
                  color: '#ffffff',
                  fontSize: '12px',
                  fontWeight: 800,
                  cursor: clubBusy ? 'not-allowed' : 'pointer',
                }}
              >
                {clubBusy ? 'Creating...' : 'Create Club'}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Part 10: Help & FAQ (EN + TA) */}
      <div style={{ marginBottom: '12px' }}>
        <HelpFaqSection lang={language} />
      </div>

      {/* "Claim a club board" (next to Create your club) */}
      <section
        data-testid="claim-club-card"
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #eceff5',
          borderRadius: '20px',
          padding: '16px',
          marginBottom: '12px',
          boxShadow: '0 8px 22px rgba(15, 23, 42, 0.04)',
        }}
      >
        {!showClaimClubForm ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <KeyRound size={18} color="#2557ff" style={{ flexShrink: 0 }} />
              <div>
                <div style={{ fontSize: '13px', fontWeight: 900, color: '#111318' }}>
                  Claim a club board
                </div>
                <div style={{ fontSize: '11px', color: '#64748b' }}>
                  Have a one-time club code from RoundOne? Claim ownership here.
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowClaimClubForm(true)}
              data-testid="open-claim-club-btn"
              style={{
                minHeight: '36px',
                padding: '6px 12px',
                borderRadius: '10px',
                border: '1px solid #c7d2fe',
                backgroundColor: '#eef2ff',
                color: '#2557ff',
                fontSize: '12px',
                fontWeight: 800,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              Claim
            </button>
          </div>
        ) : (
          <form
            onSubmit={handleSubmitClaim}
            data-testid="profile-claim-club-form"
            style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}
          >
            <div style={{ fontSize: '14px', fontWeight: 900, color: '#111318', marginBottom: '2px' }}>
              Claim a Club Board
            </div>
            {claimError && (
              <div
                role="alert"
                data-testid="profile-claim-club-error"
                style={{ fontSize: '12px', color: '#b91c1c', fontWeight: 700 }}
              >
                {claimError}
              </div>
            )}
            <input
              type="text"
              value={claimCode}
              onChange={(e) => setClaimCode(e.target.value)}
              placeholder="Paste one-time club code"
              aria-label="Club claim code"
              data-testid="profile-claim-code-input"
              style={{
                minHeight: '38px',
                borderRadius: '10px',
                border: '1px solid #dce3ee',
                padding: '0 10px',
                fontSize: '13px',
                fontFamily: 'monospace',
              }}
            />
            <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
              <button
                type="button"
                onClick={() => {
                  setShowClaimClubForm(false);
                  setClaimError(null);
                }}
                style={{
                  flex: 1,
                  minHeight: '40px',
                  borderRadius: '10px',
                  border: '1px solid #e2e8f0',
                  backgroundColor: '#f8fafc',
                  color: '#475569',
                  fontSize: '12px',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={claimBusy}
                data-testid="profile-claim-club-submit"
                style={{
                  flex: 1.4,
                  minHeight: '40px',
                  borderRadius: '10px',
                  border: 'none',
                  backgroundColor: '#2557ff',
                  color: '#ffffff',
                  fontSize: '12px',
                  fontWeight: 800,
                  cursor: claimBusy ? 'not-allowed' : 'pointer',
                }}
              >
                {claimBusy ? 'Claiming...' : 'Claim Club Board'}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Role switcher & "I also train" for coaches (Marketplace v3 Part 1) */}
      {(onSwitchRole || onToggleCoachAlsoTrains) && (
        <section
          data-testid="profile-role-section"
          style={{
            backgroundColor: '#ffffff',
            border: '1px solid #eceff5',
            borderRadius: '18px',
            padding: '16px',
            marginBottom: '12px',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
          }}
        >
          <div style={{ fontSize: '14px', fontWeight: 900, color: '#111318' }}>
            {language === 'ta' ? 'உங்கள் பங்கு' : 'Your role'}
          </div>
          {onSwitchRole && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <button
                type="button"
                disabled={roleBusy}
                data-testid="profile-switch-student-btn"
                onClick={async () => {
                  setRoleBusy(true);
                  setRoleError(null);
                  try {
                    await onSwitchRole('boxer');
                  } catch (err) {
                    setRoleError(err instanceof Error ? err.message : 'Could not switch role.');
                  } finally {
                    setRoleBusy(false);
                  }
                }}
                style={{
                  minHeight: '44px',
                  borderRadius: '12px',
                  border: user.role === 'boxer' ? '2px solid #2557ff' : '1px solid #cbd5e1',
                  backgroundColor: user.role === 'boxer' ? '#eef2ff' : '#ffffff',
                  color: '#111318',
                  fontSize: '14px',
                  fontWeight: 800,
                  cursor: roleBusy ? 'not-allowed' : 'pointer',
                }}
              >
                {language === 'ta' ? 'மாணவர்' : 'Student'}
              </button>
              <button
                type="button"
                disabled={roleBusy}
                data-testid="profile-switch-coach-btn"
                onClick={async () => {
                  setRoleBusy(true);
                  setRoleError(null);
                  try {
                    await onSwitchRole('coach');
                  } catch (err) {
                    setRoleError(err instanceof Error ? err.message : 'Could not switch role.');
                  } finally {
                    setRoleBusy(false);
                  }
                }}
                style={{
                  minHeight: '44px',
                  borderRadius: '12px',
                  border: user.role === 'coach' ? '2px solid #2557ff' : '1px solid #cbd5e1',
                  backgroundColor: user.role === 'coach' ? '#eef2ff' : '#ffffff',
                  color: '#111318',
                  fontSize: '14px',
                  fontWeight: 800,
                  cursor: roleBusy ? 'not-allowed' : 'pointer',
                }}
              >
                {language === 'ta' ? 'பயிற்சியாளர்' : 'Coach'}
              </button>
            </div>
          )}
          {user.role === 'coach' && onToggleCoachAlsoTrains && (
            <label
              data-testid="profile-coach-also-trains-toggle"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
                minHeight: '44px',
                fontSize: '14px',
                fontWeight: 700,
                color: '#334155',
                cursor: 'pointer',
              }}
            >
              <span>{language === 'ta' ? 'நானும் பயிற்சி செய்கிறேன்' : 'I also train'}</span>
              <input
                type="checkbox"
                checked={Boolean(user.coachAlsoTrains)}
                onChange={(e) => void onToggleCoachAlsoTrains(e.target.checked)}
                style={{ width: '20px', height: '20px' }}
              />
            </label>
          )}
          {roleError && (
            <div role="alert" style={{ fontSize: '14px', fontWeight: 700, color: '#b91c1c' }}>
              {roleError}
            </div>
          )}
        </section>
      )}

      {/* Sign Out & Delete My Account */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '8px' }}>
        <button
          type="button"
          onClick={onSignOut}
          data-testid="sign-out-btn"
          style={{
            width: '100%',
            minHeight: '46px',
            borderRadius: '14px',
            border: '1px solid #e2e8f0',
            backgroundColor: '#ffffff',
            color: '#111318',
            fontSize: '13px',
            fontWeight: 800,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
          }}
        >
          <LogOut size={15} />
          Sign out
        </button>

        {onReplayGuide && (
          <button
            type="button"
            onClick={onReplayGuide}
            data-testid="replay-first-time-guide-btn"
            style={{
              width: '100%',
              minHeight: '44px',
              borderRadius: '14px',
              border: '1px solid #dbe4ff',
              backgroundColor: '#eef2ff',
              color: '#1e40af',
              fontSize: '13px',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            {(GUIDED_ONBOARDING_COPY[language] ?? GUIDED_ONBOARDING_COPY.en).guideReplayBtn}
          </button>
        )}

        {!showDeleteConfirm ? (
          <button
            type="button"
            onClick={() => setShowDeleteConfirm(true)}
            data-testid="delete-account-btn"
            style={{
              width: '100%',
              minHeight: '44px',
              borderRadius: '14px',
              border: '1px solid #fecaca',
              backgroundColor: '#fff1f2',
              color: '#dc2626',
              fontSize: '13px',
              fontWeight: 800,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
            }}
          >
            <Trash2 size={15} />
            Delete my account
          </button>
        ) : (
          <div
            data-testid="delete-account-confirm-box"
            style={{
              backgroundColor: '#fff1f2',
              border: '1px solid #fca5a5',
              borderRadius: '16px',
              padding: '14px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#b91c1c', fontSize: '13px', fontWeight: 900, marginBottom: '6px' }}>
              <AlertTriangle size={16} />
              Delete your account permanently?
            </div>
            <p style={{ margin: '0 0 12px 0', fontSize: '12px', color: '#7f1d1d', lineHeight: 1.45 }}>
              This deletes your profile, session summaries, and Firebase Auth account. This cannot be undone.
            </p>
            {deleteError && (
              <div style={{ fontSize: '12px', color: '#991b1b', fontWeight: 700, marginBottom: '8px' }}>
                {deleteError}
              </div>
            )}
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(false)}
                style={{
                  flex: 1,
                  minHeight: '40px',
                  borderRadius: '10px',
                  border: '1px solid #e2e8f0',
                  backgroundColor: '#ffffff',
                  color: '#111318',
                  fontSize: '12px',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteBusy}
                onClick={handleConfirmDelete}
                data-testid="confirm-delete-account-btn"
                style={{
                  flex: 1.3,
                  minHeight: '40px',
                  borderRadius: '10px',
                  border: 'none',
                  backgroundColor: '#dc2626',
                  color: '#ffffff',
                  fontSize: '12px',
                  fontWeight: 900,
                  cursor: deleteBusy ? 'not-allowed' : 'pointer',
                }}
              >
                {deleteBusy ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
