import React, { useState } from 'react';
import { CheckCircle2, Plus, Trash2 } from 'lucide-react';
import {
  COACH_LANGUAGES,
  COACH_SPECIALITIES,
  CoachAchievement,
  CoachExperience,
  CoachProfileDoc,
  CoachQualification,
  SUGGESTED_QUALIFICATIONS,
  computeProfileCompleteness,
} from '../lib/coachProfiles';

export interface CoachProfileEditorPanelProps {
  initialProfile: CoachProfileDoc | null;
  coachUid: string;
  coachName: string;
  clubId?: string | null;
  clubName?: string;
  onSave: (profileInput: Omit<CoachProfileDoc, 'uid' | 'verified' | 'updatedAt'>) => Promise<void>;
}

export const CoachProfileEditorPanel: React.FC<CoachProfileEditorPanelProps> = ({
  initialProfile,
  coachName,
  clubId = null,
  clubName = '',
  onSave,
}) => {
  const [displayName, setDisplayName] = useState(initialProfile?.displayName || coachName);
  const [photoUrl, setPhotoUrl] = useState(initialProfile?.photoUrl || '');
  const [headline, setHeadline] = useState(
    initialProfile?.headline || (clubName ? `Head Coach, ${clubName}` : 'Boxing Coach'),
  );
  const [yearsCoaching, setYearsCoaching] = useState(String(initialProfile?.yearsCoaching ?? 0));
  const [yearsBoxing, setYearsBoxing] = useState(String(initialProfile?.yearsBoxing ?? 0));
  const [bio, setBio] = useState(initialProfile?.bio || '');
  const [introVideoUrl, setIntroVideoUrl] = useState(initialProfile?.introVideoUrl || '');
  const [whatsappNumber, setWhatsappNumber] = useState(initialProfile?.whatsappNumber || '');
  const [showWhatsappOnWelcome, setShowWhatsappOnWelcome] = useState(
    Boolean(initialProfile?.showWhatsappOnWelcome),
  );
  const [specialities, setSpecialities] = useState<string[]>(initialProfile?.specialities ?? []);
  const [languages, setLanguages] = useState<string[]>(initialProfile?.languages ?? ['English']);
  const [qualifications, setQualifications] = useState<CoachQualification[]>(
    initialProfile?.qualifications ?? [],
  );
  const [achievements, setAchievements] = useState<CoachAchievement[]>(
    initialProfile?.achievements ?? [],
  );
  const [experience, setExperience] = useState<CoachExperience[]>(initialProfile?.experience ?? []);

  // Add-item drafts
  const [qualPicker, setQualPicker] = useState<string>(SUGGESTED_QUALIFICATIONS[0]);
  const [qualCustom, setQualCustom] = useState('');
  const [qualIssuer, setQualIssuer] = useState('');
  const [qualYear, setQualYear] = useState(String(new Date().getFullYear()));
  const [qualCertUrl, setQualCertUrl] = useState('');

  const [achTitle, setAchTitle] = useState('');
  const [achYear, setAchYear] = useState(String(new Date().getFullYear()));

  const [expRole, setExpRole] = useState('');
  const [expPlace, setExpPlace] = useState('');
  const [expFrom, setExpFrom] = useState('2020');
  const [expTo, setExpTo] = useState('');

  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const draftProfile: Partial<CoachProfileDoc> = {
    displayName,
    photoUrl,
    headline,
    yearsCoaching: Number(yearsCoaching) || 0,
    yearsBoxing: Number(yearsBoxing) || 0,
    qualifications,
    specialities,
    achievements,
    experience,
    languages,
    bio,
  };
  const completeness = computeProfileCompleteness(draftProfile);

  const handleAddQualification = () => {
    const title = qualCustom.trim() || qualPicker;
    if (!title) return;
    setQualifications((prev) => [
      ...prev,
      {
        id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title,
        issuer: qualIssuer.trim() || 'Certified',
        year: Number(qualYear) || new Date().getFullYear(),
        certificateUrl: qualCertUrl.trim() || null,
        verified: false,
      },
    ]);
    setQualCustom('');
    setQualIssuer('');
    setQualCertUrl('');
  };

  const handleAddAchievement = () => {
    if (!achTitle.trim()) return;
    setAchievements((prev) => [
      ...prev,
      { title: achTitle.trim(), year: Number(achYear) || new Date().getFullYear() },
    ]);
    setAchTitle('');
  };

  const handleAddExperience = () => {
    if (!expRole.trim() || !expPlace.trim()) return;
    setExperience((prev) => [
      ...prev,
      {
        role: expRole.trim(),
        place: expPlace.trim(),
        fromYear: Number(expFrom) || 2020,
        toYear: expTo.trim() ? Number(expTo) : null,
      },
    ]);
    setExpRole('');
    setExpPlace('');
    setExpTo('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    setSavedNotice(null);
    try {
      await onSave({
        clubId,
        displayName: displayName.trim() || coachName,
        photoUrl: photoUrl.trim(),
        headline: headline.trim(),
        yearsCoaching: Math.max(0, Math.round(Number(yearsCoaching) || 0)),
        yearsBoxing: Math.max(0, Math.round(Number(yearsBoxing) || 0)),
        qualifications,
        specialities,
        achievements,
        experience,
        languages,
        bio: bio.slice(0, 500),
        introVideoUrl: introVideoUrl.trim() || null,
        whatsappNumber: whatsappNumber.trim() || null,
        showWhatsappOnWelcome,
      });
      setSavedNotice('Coach profile saved.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save profile.');
    } finally {
      setSaving(false);
    }
  };

  const toggleItem = (list: string[], setList: React.Dispatch<React.SetStateAction<string[]>>, item: string) => {
    setList(list.includes(item) ? list.filter((i) => i !== item) : [...list, item]);
  };

  return (
    <form
      onSubmit={handleSave}
      data-testid="coach-profile-editor"
      style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}
    >
      {/* Completeness meter */}
      <div
        data-testid="coach-profile-completeness"
        style={{
          backgroundColor: completeness.isSearchEligible ? '#ecfdf5' : '#fffbeb',
          border: `1px solid ${completeness.isSearchEligible ? '#a7f3d0' : '#fde68a'}`,
          borderRadius: '14px',
          padding: '12px',
        }}
      >
        <div style={{ fontSize: '12px', fontWeight: 800, color: completeness.isSearchEligible ? '#15803d' : '#92400e' }}>
          {completeness.nextPrompt}
        </div>
        <div style={{ height: '6px', backgroundColor: '#e2e8f0', borderRadius: '999px', marginTop: '6px', overflow: 'hidden' }}>
          <div
            style={{
              width: `${completeness.percent}%`,
              height: '100%',
              backgroundColor: completeness.isSearchEligible ? '#16a34a' : '#f59e0b',
            }}
          />
        </div>
      </div>

      {savedNotice && (
        <div style={{ backgroundColor: '#ecfdf5', color: '#15803d', borderRadius: '10px', padding: '8px 10px', fontSize: '12px', fontWeight: 700 }}>
          {savedNotice}
        </div>
      )}
      {errorMsg && (
        <div role="alert" style={{ backgroundColor: '#fff1f2', color: '#b91c1c', borderRadius: '10px', padding: '8px 10px', fontSize: '12px', fontWeight: 700 }}>
          {errorMsg}
        </div>
      )}

      {/* Basics */}
      <div style={cardStyle}>
        <h3 style={headingStyle}>Coach details</h3>
        <input type="text" placeholder="Display name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} style={inputStyle} />
        <input type="url" placeholder="Photo URL (https://...)" value={photoUrl} onChange={(e) => setPhotoUrl(e.target.value)} style={inputStyle} />
        <input type="text" placeholder="Headline (e.g. Head Coach, Limitless Boxing)" value={headline} onChange={(e) => setHeadline(e.target.value)} style={inputStyle} />
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
          <input type="number" min={0} placeholder="Years coaching" value={yearsCoaching} onChange={(e) => setYearsCoaching(e.target.value)} style={inputStyle} />
          <input type="number" min={0} placeholder="Years boxing" value={yearsBoxing} onChange={(e) => setYearsBoxing(e.target.value)} style={inputStyle} />
        </div>
        <textarea
          placeholder="Short bio (max 500 characters)"
          maxLength={500}
          rows={3}
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          style={{ ...inputStyle, minHeight: '72px', padding: '8px 12px', fontFamily: 'inherit' }}
        />
        <input type="url" placeholder="Intro video link (YouTube or Google Drive)" value={introVideoUrl} onChange={(e) => setIntroVideoUrl(e.target.value)} style={inputStyle} />
        <input type="tel" placeholder="Coach WhatsApp number (optional)" value={whatsappNumber} onChange={(e) => setWhatsappNumber(e.target.value)} style={inputStyle} />
        <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', fontWeight: 700, color: '#334155' }}>
          <input type="checkbox" checked={showWhatsappOnWelcome} onChange={(e) => setShowWhatsappOnWelcome(e.target.checked)} />
          Show my WhatsApp button on student welcome screen
        </label>
      </div>

      {/* Qualifications */}
      <div style={cardStyle}>
        <h3 style={headingStyle}>Qualifications &amp; certificates</h3>
        {qualifications.map((q) => (
          <div key={q.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', padding: '6px 0', borderBottom: '1px solid #f1f5f9' }}>
            <div>
              <div style={{ fontSize: '12px', fontWeight: 800, color: '#111318', display: 'flex', alignItems: 'center', gap: '4px' }}>
                {q.title}
                {q.verified && <CheckCircle2 size={13} color="#16a34a" />}
              </div>
              <div style={{ fontSize: '11px', color: '#64748b' }}>
                {q.issuer} &bull; {q.year} {q.verified ? '· Certificate verified' : '· Pending admin verification'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setQualifications((prev) => prev.filter((item) => item.id !== q.id))}
              aria-label="Remove qualification"
              style={{ background: 'none', border: 'none', color: '#dc2626', cursor: 'pointer' }}
            >
              <Trash2 size={14} />
            </button>
          </div>
        ))}
        <select value={qualPicker} onChange={(e) => setQualPicker(e.target.value)} style={inputStyle}>
          {SUGGESTED_QUALIFICATIONS.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <input type="text" placeholder="Or enter custom qualification" value={qualCustom} onChange={(e) => setQualCustom(e.target.value)} style={inputStyle} />
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '8px' }}>
          <input type="text" placeholder="Issuer (e.g. SAI, BFI)" value={qualIssuer} onChange={(e) => setQualIssuer(e.target.value)} style={inputStyle} />
          <input type="number" placeholder="Year" value={qualYear} onChange={(e) => setQualYear(e.target.value)} style={inputStyle} />
        </div>
        <input type="url" placeholder="Certificate link (Drive / photo link, optional)" value={qualCertUrl} onChange={(e) => setQualCertUrl(e.target.value)} style={inputStyle} />
        <button type="button" onClick={handleAddQualification} style={secondaryBtnStyle}>
          <Plus size={14} /> Add qualification
        </button>
      </div>

      {/* Specialities & Languages */}
      <div style={cardStyle}>
        <h3 style={headingStyle}>Specialities</h3>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
          {COACH_SPECIALITIES.map((spec) => (
            <button
              key={spec}
              type="button"
              onClick={() => toggleItem(specialities, setSpecialities, spec)}
              style={chipStyle(specialities.includes(spec))}
            >
              {spec}
            </button>
          ))}
        </div>
        <h3 style={{ ...headingStyle, marginTop: '8px' }}>Languages</h3>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
          {COACH_LANGUAGES.map((lang) => (
            <button
              key={lang}
              type="button"
              onClick={() => toggleItem(languages, setLanguages, lang)}
              style={chipStyle(languages.includes(lang))}
            >
              {lang}
            </button>
          ))}
        </div>
      </div>

      {/* Achievements */}
      <div style={cardStyle}>
        <h3 style={headingStyle}>Coach achievements</h3>
        {achievements.map((a, i) => (
          <div key={`${a.title}-${i}`} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', fontWeight: 700 }}>
            <span>{a.title} ({a.year})</span>
            <button type="button" onClick={() => setAchievements((prev) => prev.filter((_, idx) => idx !== i))} style={{ background: 'none', border: 'none', color: '#dc2626', cursor: 'pointer' }}>
              <Trash2 size={13} />
            </button>
          </div>
        ))}
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '8px' }}>
          <input type="text" placeholder="e.g. State gold" value={achTitle} onChange={(e) => setAchTitle(e.target.value)} style={inputStyle} />
          <input type="number" placeholder="Year" value={achYear} onChange={(e) => setAchYear(e.target.value)} style={inputStyle} />
        </div>
        <button type="button" onClick={handleAddAchievement} style={secondaryBtnStyle}>
          <Plus size={14} /> Add achievement
        </button>
      </div>

      {/* Experience */}
      <div style={cardStyle}>
        <h3 style={headingStyle}>Experience</h3>
        {experience.map((e, i) => (
          <div key={`${e.role}-${i}`} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px' }}>
            <span><strong>{e.role}</strong> · {e.place} ({e.fromYear}–{e.toYear ?? 'Present'})</span>
            <button type="button" onClick={() => setExperience((prev) => prev.filter((_, idx) => idx !== i))} style={{ background: 'none', border: 'none', color: '#dc2626', cursor: 'pointer' }}>
              <Trash2 size={13} />
            </button>
          </div>
        ))}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
          <input type="text" placeholder="Role" value={expRole} onChange={(e) => setExpRole(e.target.value)} style={inputStyle} />
          <input type="text" placeholder="Gym / Academy" value={expPlace} onChange={(e) => setExpPlace(e.target.value)} style={inputStyle} />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
          <input type="number" placeholder="From year" value={expFrom} onChange={(e) => setExpFrom(e.target.value)} style={inputStyle} />
          <input type="number" placeholder="To year (blank=Present)" value={expTo} onChange={(e) => setExpTo(e.target.value)} style={inputStyle} />
        </div>
        <button type="button" onClick={handleAddExperience} style={secondaryBtnStyle}>
          <Plus size={14} /> Add experience
        </button>
      </div>

      <button
        type="submit"
        disabled={saving}
        data-testid="coach-profile-save-btn"
        style={{
          width: '100%',
          minHeight: '46px',
          borderRadius: '12px',
          border: 'none',
          backgroundColor: '#2557ff',
          color: '#ffffff',
          fontSize: '14px',
          fontWeight: 900,
          cursor: saving ? 'wait' : 'pointer',
        }}
      >
        {saving ? 'Saving...' : 'Save coach profile'}
      </button>
    </form>
  );
};

const cardStyle: React.CSSProperties = {
  backgroundColor: '#ffffff',
  border: '1px solid #eceff5',
  borderRadius: '18px',
  padding: '14px',
  display: 'flex',
  flexDirection: 'column',
  gap: '8px',
};

const headingStyle: React.CSSProperties = {
  margin: 0,
  fontSize: '13px',
  fontWeight: 900,
  color: '#111318',
};

const inputStyle: React.CSSProperties = {
  width: '100%',
  minHeight: '38px',
  borderRadius: '10px',
  border: '1px solid #cbd5e1',
  backgroundColor: '#f8fafc',
  padding: '0 10px',
  fontSize: '12px',
  fontWeight: 600,
  color: '#111318',
  boxSizing: 'border-box',
};

const secondaryBtnStyle: React.CSSProperties = {
  minHeight: '36px',
  padding: '0 12px',
  borderRadius: '10px',
  border: '1px solid #cbd5e1',
  backgroundColor: '#f8fafc',
  color: '#334155',
  fontSize: '12px',
  fontWeight: 800,
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '4px',
};

const chipStyle = (active: boolean): React.CSSProperties => ({
  padding: '4px 10px',
  borderRadius: '999px',
  border: active ? '1.5px solid #2557ff' : '1px solid #cbd5e1',
  backgroundColor: active ? '#eef2ff' : '#f8fafc',
  color: active ? '#2557ff' : '#475569',
  fontSize: '11px',
  fontWeight: 700,
  cursor: 'pointer',
});
