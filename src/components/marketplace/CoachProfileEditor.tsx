import React, { useState } from 'react';
import { Award, Plus, Trash2, Upload } from 'lucide-react';
import {
  CERTIFICATE_TYPES,
  CertificateTypeId,
} from '../../config/marketplace';
import {
  CoachAchievement,
  CoachCertificateDoc,
  CoachProfileDoc,
  getCertificateLabel,
  sanitizeExternalHttpsUrl,
  validateCertificateFile,
} from '../../lib/coachProfile';
import type { Language } from '../../lib/i18n';

interface CoachProfileEditorProps {
  profile: CoachProfileDoc;
  certificates: CoachCertificateDoc[];
  language?: Language;
  onSaveProfile: (next: CoachProfileDoc) => Promise<void>;
  onUploadCertificate: (params: {
    type: CertificateTypeId;
    year: number;
    file: File;
  }) => Promise<void>;
}

const inputStyle: React.CSSProperties = {
  width: '100%',
  minHeight: '44px',
  borderRadius: '10px',
  border: '1px solid #cbd5e1',
  padding: '0 12px',
  fontSize: '14px',
  color: '#111318',
  boxSizing: 'border-box',
};

const labelStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '4px',
  fontSize: '14px',
  fontWeight: 700,
  color: '#334155',
};

export const CoachProfileEditor: React.FC<CoachProfileEditorProps> = ({
  profile,
  certificates,
  language = 'en',
  onSaveProfile,
  onUploadCertificate,
}) => {
  const [photoUrl, setPhotoUrl] = useState(profile.photoUrl ?? '');
  const [bio, setBio] = useState(profile.bio);
  const [yearsCoaching, setYearsCoaching] = useState(String(profile.yearsCoaching || ''));
  const [city, setCity] = useState(profile.city);
  const [clubAddress, setClubAddress] = useState(profile.clubAddress);
  const [mapsUrl, setMapsUrl] = useState(profile.mapsUrl ?? '');
  const [instagramUrl, setInstagramUrl] = useState(profile.instagramUrl ?? '');
  const [youtubeUrl, setYoutubeUrl] = useState(profile.youtubeUrl ?? '');
  const [facebookUrl, setFacebookUrl] = useState(profile.facebookUrl ?? '');
  const [fightRecord, setFightRecord] = useState(profile.fightRecord);
  const [boxRecUrl, setBoxRecUrl] = useState(profile.boxRecUrl ?? '');
  const [notableStudentsText, setNotableStudentsText] = useState(
    profile.notableStudents.join(', '),
  );
  const [achievements, setAchievements] = useState<CoachAchievement[]>(profile.achievements);
  const [newAchTitle, setNewAchTitle] = useState('');
  const [newAchYear, setNewAchYear] = useState(String(new Date().getFullYear()));
  const [newAchPhoto, setNewAchPhoto] = useState('');

  // Certificate upload state
  const [certType, setCertType] = useState<CertificateTypeId>('bfi_coaching_course');
  const [certYear, setCertYear] = useState(String(new Date().getFullYear()));
  const [certFile, setCertFile] = useState<File | null>(null);
  const [certError, setCertError] = useState<string | null>(null);
  const [certBusy, setCertBusy] = useState(false);

  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const handleAddAchievement = () => {
    const title = newAchTitle.trim();
    if (!title) return;
    const yearNum = Number(newAchYear) || new Date().getFullYear();
    setAchievements((prev) => [
      ...prev,
      {
        id: `ach-${Date.now().toString(36)}`,
        title,
        year: yearNum,
        photoUrl: sanitizeExternalHttpsUrl(newAchPhoto),
      },
    ]);
    setNewAchTitle('');
    setNewAchPhoto('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    try {
      const next: CoachProfileDoc = {
        ...profile,
        photoUrl: sanitizeExternalHttpsUrl(photoUrl),
        bio: bio.trim(),
        yearsCoaching: Math.max(0, Math.min(80, Number(yearsCoaching) || 0)),
        city: city.trim(),
        clubAddress: clubAddress.trim(),
        mapsUrl: sanitizeExternalHttpsUrl(mapsUrl),
        instagramUrl: sanitizeExternalHttpsUrl(instagramUrl),
        youtubeUrl: sanitizeExternalHttpsUrl(youtubeUrl),
        facebookUrl: sanitizeExternalHttpsUrl(facebookUrl),
        achievements,
        notableStudents: notableStudentsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        fightRecord: fightRecord.trim(),
        boxRecUrl: sanitizeExternalHttpsUrl(boxRecUrl),
        updatedAt: new Date().toISOString(),
      };
      await onSaveProfile(next);
      setSavedMsg(language === 'ta' ? 'சுயவிவரம் சேமிக்கப்பட்டது.' : 'Coach profile saved.');
    } finally {
      setSaving(false);
    }
  };

  const handleCertSubmit = async () => {
    if (!certFile) return;
    setCertError(null);
    const check = validateCertificateFile(certFile);
    if (!check.ok) {
      setCertError(check.error);
      return;
    }
    setCertBusy(true);
    try {
      await onUploadCertificate({
        type: certType,
        year: Number(certYear) || new Date().getFullYear(),
        file: certFile,
      });
      setCertFile(null);
    } catch (err) {
      setCertError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setCertBusy(false);
    }
  };

  return (
    <div
      data-testid="coach-profile-editor"
      style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}
    >
      <form
        onSubmit={(e) => void handleSave(e)}
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #eceff5',
          borderRadius: '18px',
          padding: '16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
        }}
      >
        <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 900, color: '#111318' }}>
          {language === 'ta' ? 'பயிற்சியாளர் சுயவிவரம்' : 'Coach Profile & Credentials'}
        </h3>

        <label style={labelStyle}>
          {language === 'ta' ? 'புகைப்பட இணைப்பு (HTTPS)' : 'Photo URL (HTTPS)'}
          <input
            type="url"
            value={photoUrl}
            onChange={(e) => setPhotoUrl(e.target.value)}
            placeholder="https://..."
            data-testid="coach-profile-photo-input"
            style={inputStyle}
          />
        </label>

        <label style={labelStyle}>
          {language === 'ta' ? 'பயிற்சியாளர் அறிமுகம்' : 'Bio'}
          <textarea
            rows={3}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            data-testid="coach-profile-bio-input"
            style={{ ...inputStyle, minHeight: '80px', padding: '10px 12px' }}
          />
        </label>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
          <label style={labelStyle}>
            {language === 'ta' ? 'பயிற்சி ஆண்டுகள்' : 'Years coaching'}
            <input
              type="number"
              min={0}
              max={80}
              value={yearsCoaching}
              onChange={(e) => setYearsCoaching(e.target.value)}
              data-testid="coach-profile-years-input"
              style={inputStyle}
            />
          </label>
          <label style={labelStyle}>
            {language === 'ta' ? 'நகரம்' : 'City'}
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Chennai"
              data-testid="coach-profile-city-input"
              style={inputStyle}
            />
          </label>
        </div>

        <label style={labelStyle}>
          {language === 'ta' ? 'கிளப் முகவரி' : 'Club address'}
          <input
            type="text"
            value={clubAddress}
            onChange={(e) => setClubAddress(e.target.value)}
            data-testid="coach-profile-address-input"
            style={inputStyle}
          />
        </label>

        <label style={labelStyle}>
          {language === 'ta' ? 'Google Maps இணைப்பு' : 'Google Maps link'}
          <input
            type="url"
            value={mapsUrl}
            onChange={(e) => setMapsUrl(e.target.value)}
            placeholder="https://maps.google.com/..."
            data-testid="coach-profile-maps-input"
            style={inputStyle}
          />
        </label>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <label style={labelStyle}>
            Instagram
            <input
              type="url"
              value={instagramUrl}
              onChange={(e) => setInstagramUrl(e.target.value)}
              placeholder="https://instagram.com/..."
              data-testid="coach-profile-instagram-input"
              style={inputStyle}
            />
          </label>
          <label style={labelStyle}>
            YouTube
            <input
              type="url"
              value={youtubeUrl}
              onChange={(e) => setYoutubeUrl(e.target.value)}
              placeholder="https://youtube.com/..."
              data-testid="coach-profile-youtube-input"
              style={inputStyle}
            />
          </label>
          <label style={labelStyle}>
            Facebook
            <input
              type="url"
              value={facebookUrl}
              onChange={(e) => setFacebookUrl(e.target.value)}
              placeholder="https://facebook.com/..."
              data-testid="coach-profile-facebook-input"
              style={inputStyle}
            />
          </label>
        </div>

        <label style={labelStyle}>
          {language === 'ta' ? 'குறிப்பிடத்தக்க மாணவர்கள் (காற்புள்ளியால் பிரிக்கவும்)' : 'Notable students (comma separated)'}
          <input
            type="text"
            value={notableStudentsText}
            onChange={(e) => setNotableStudentsText(e.target.value)}
            placeholder="e.g. State Gold Medalist 2024"
            data-testid="coach-profile-notable-input"
            style={inputStyle}
          />
        </label>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
          <label style={labelStyle}>
            {language === 'ta' ? 'போட்டி பதிவு' : 'Fight record'}
            <input
              type="text"
              value={fightRecord}
              onChange={(e) => setFightRecord(e.target.value)}
              placeholder="e.g. 18-3-0 (10 KO)"
              data-testid="coach-profile-fight-record-input"
              style={inputStyle}
            />
          </label>
          <label style={labelStyle}>
            BoxRec link
            <input
              type="url"
              value={boxRecUrl}
              onChange={(e) => setBoxRecUrl(e.target.value)}
              placeholder="https://boxrec.com/..."
              data-testid="coach-profile-boxrec-input"
              style={inputStyle}
            />
          </label>
        </div>

        {/* Achievements */}
        <div
          style={{
            backgroundColor: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: '14px',
            padding: '12px',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '14px', fontWeight: 800 }}>
            <Award size={16} color="#2557ff" />
            {language === 'ta' ? 'சாதனைகள்' : 'Achievements'}
          </div>
          {achievements.map((ach) => (
            <div
              key={ach.id}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '8px',
                backgroundColor: '#ffffff',
                borderRadius: '10px',
                padding: '8px 10px',
                fontSize: '14px',
              }}
            >
              <span>
                <strong>{ach.title}</strong> ({ach.year})
              </span>
              <button
                type="button"
                aria-label={`Remove ${ach.title}`}
                onClick={() => setAchievements((prev) => prev.filter((a) => a.id !== ach.id))}
                style={{
                  minWidth: '44px',
                  minHeight: '44px',
                  border: 'none',
                  background: 'none',
                  color: '#dc2626',
                  cursor: 'pointer',
                }}
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 90px', gap: '8px' }}>
            <input
              type="text"
              value={newAchTitle}
              onChange={(e) => setNewAchTitle(e.target.value)}
              placeholder={language === 'ta' ? 'சாதனை தலைப்பு' : 'Achievement title'}
              data-testid="coach-achievement-title-input"
              style={inputStyle}
            />
            <input
              type="number"
              value={newAchYear}
              onChange={(e) => setNewAchYear(e.target.value)}
              placeholder="Year"
              data-testid="coach-achievement-year-input"
              style={inputStyle}
            />
          </div>
          <input
            type="url"
            value={newAchPhoto}
            onChange={(e) => setNewAchPhoto(e.target.value)}
            placeholder="Optional photo URL (https://...)"
            style={inputStyle}
          />
          <button
            type="button"
            onClick={handleAddAchievement}
            data-testid="coach-add-achievement-btn"
            style={{
              minHeight: '44px',
              borderRadius: '10px',
              border: '1px solid #2557ff',
              backgroundColor: '#eef2ff',
              color: '#2557ff',
              fontSize: '14px',
              fontWeight: 800,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
            }}
          >
            <Plus size={16} />
            {language === 'ta' ? 'சாதனை சேர்' : 'Add achievement'}
          </button>
        </div>

        {savedMsg && (
          <div data-testid="coach-profile-saved-msg" style={{ fontSize: '14px', fontWeight: 700, color: '#166534' }}>
            {savedMsg}
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          data-testid="coach-profile-save-btn"
          style={{
            minHeight: '48px',
            borderRadius: '12px',
            border: 'none',
            backgroundColor: '#2557ff',
            color: '#ffffff',
            fontSize: '15px',
            fontWeight: 800,
            cursor: saving ? 'not-allowed' : 'pointer',
          }}
        >
          {saving ? 'Saving...' : language === 'ta' ? 'சுயவிவரத்தை சேமி' : 'Save coach profile'}
        </button>
      </form>

      {/* Certificates Upload Section */}
      <section
        data-testid="coach-certificates-upload-section"
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #eceff5',
          borderRadius: '18px',
          padding: '16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
        }}
      >
        <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 900, color: '#111318' }}>
          {language === 'ta' ? 'சான்றிதழ்கள் & சரிபார்ப்பு' : 'Certificates & Verification'}
        </h3>
        <p style={{ margin: 0, fontSize: '14px', color: '#475569', lineHeight: 1.45 }}>
          {language === 'ta'
            ? 'JPEG, PNG அல்லது PDF (அதிகபட்சம் 10 MB). அடையாள ஆவணங்கள் நிர்வாகிகளுக்கு மட்டுமே தெரியும்.'
            : 'Upload JPEG, PNG, or PDF (max 10 MB). ID documents are visible to RoundOne admins only, never to students.'}
        </p>

        <label style={labelStyle}>
          {language === 'ta' ? 'சான்றிதழ் வகை' : 'Certificate type'}
          <select
            value={certType}
            onChange={(e) => setCertType(e.target.value as CertificateTypeId)}
            data-testid="coach-cert-type-select"
            style={inputStyle}
          >
            {CERTIFICATE_TYPES.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {language === 'ta' ? opt.labelTa : opt.labelEn}
              </option>
            ))}
          </select>
        </label>

        <label style={labelStyle}>
          {language === 'ta' ? 'ஆண்டு' : 'Year'}
          <input
            type="number"
            value={certYear}
            onChange={(e) => setCertYear(e.target.value)}
            data-testid="coach-cert-year-input"
            style={inputStyle}
          />
        </label>

        <input
          type="file"
          accept="image/jpeg,image/png,application/pdf"
          data-testid="coach-cert-file-input"
          onChange={(e) => {
            setCertError(null);
            setCertFile(e.target.files?.[0] ?? null);
          }}
          style={{ fontSize: '14px', minHeight: '44px' }}
        />

        {certError && (
          <div role="alert" data-testid="coach-cert-error" style={{ fontSize: '14px', fontWeight: 700, color: '#b91c1c' }}>
            {certError}
          </div>
        )}

        <button
          type="button"
          disabled={!certFile || certBusy}
          data-testid="coach-cert-upload-btn"
          onClick={() => void handleCertSubmit()}
          style={{
            minHeight: '46px',
            borderRadius: '12px',
            border: 'none',
            backgroundColor: certFile && !certBusy ? '#111318' : '#cbd5e1',
            color: '#ffffff',
            fontSize: '14px',
            fontWeight: 800,
            cursor: certFile && !certBusy ? 'pointer' : 'not-allowed',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
          }}
        >
          <Upload size={16} />
          {certBusy ? 'Uploading...' : language === 'ta' ? 'சான்றிதழைப் பதிவேற்று' : 'Upload certificate'}
        </button>

        {certificates.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '6px' }}>
            {certificates.map((c) => (
              <div
                key={c.id}
                data-testid={`coach-cert-row-${c.id}`}
                style={{
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '12px',
                  padding: '10px 12px',
                  fontSize: '14px',
                }}
              >
                <div style={{ fontWeight: 800, color: '#111318' }}>
                  {getCertificateLabel(c.type, language)} ({c.year})
                </div>
                <div style={{ fontSize: '14px', color: '#475569' }}>
                  Status:{' '}
                  <strong
                    style={{
                      color:
                        c.status === 'checked'
                          ? '#166534'
                          : c.status === 'rejected'
                            ? '#b91c1c'
                            : '#b45309',
                    }}
                  >
                    {c.status === 'checked' ? 'Checked' : c.status === 'rejected' ? 'Rejected' : 'Pending review'}
                  </strong>
                  {c.adminNote ? ` — ${c.adminNote}` : ''}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
