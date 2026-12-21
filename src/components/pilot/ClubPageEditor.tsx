import React, { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { ClubBatch, FirestoreClubDoc } from '../../lib/firestoreStore';
import { MAX_CLUB_BIO_CHARS } from '../../lib/clubPage';

export interface ClubPageFieldsUpdate {
  coverUrl: string | null;
  coachPhotoUrl: string | null;
  bio: string | null;
  batches: ClubBatch[];
  address: string;
  mapsUrl: string | null;
  whatsappEnabled: boolean;
  whatsappNumber: string | null;
}

interface ClubPageEditorProps {
  club: FirestoreClubDoc;
  disabled?: boolean;
  onSave: (fields: ClubPageFieldsUpdate) => Promise<void>;
}

const inputStyle: React.CSSProperties = {
  width: '100%',
  minHeight: '38px',
  borderRadius: '10px',
  border: '1px solid #dce3ee',
  padding: '0 10px',
  fontSize: '12px',
  color: '#111318',
  boxSizing: 'border-box',
};

const labelStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '4px',
  fontSize: '11px',
  fontWeight: 800,
  color: '#475569',
};

/** Coach editor for Part 4 Club page fields (cover, coach photo, bio, batches, address/Maps, WhatsApp). */
export const ClubPageEditor: React.FC<ClubPageEditorProps> = ({ club, disabled = false, onSave }) => {
  const [coverUrl, setCoverUrl] = useState(club.coverUrl ?? '');
  const [coachPhotoUrl, setCoachPhotoUrl] = useState(club.coachPhotoUrl ?? '');
  const [bio, setBio] = useState(club.bio ?? '');
  const [address, setAddress] = useState(club.address ?? '');
  const [mapsUrl, setMapsUrl] = useState(club.mapsUrl ?? '');
  const [whatsappEnabled, setWhatsappEnabled] = useState(Boolean(club.whatsappEnabled));
  const [whatsappNumber, setWhatsappNumber] = useState(club.whatsappNumber ?? '');
  const [batches, setBatches] = useState<ClubBatch[]>(() =>
    Array.isArray(club.batches) ? club.batches.map((b) => ({ ...b })) : [],
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setCoverUrl(club.coverUrl ?? '');
    setCoachPhotoUrl(club.coachPhotoUrl ?? '');
    setBio(club.bio ?? '');
    setAddress(club.address ?? '');
    setMapsUrl(club.mapsUrl ?? '');
    setWhatsappEnabled(Boolean(club.whatsappEnabled));
    setWhatsappNumber(club.whatsappNumber ?? '');
    setBatches(Array.isArray(club.batches) ? club.batches.map((b) => ({ ...b })) : []);
  }, [club.id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({
        coverUrl: coverUrl.trim() || null,
        coachPhotoUrl: coachPhotoUrl.trim() || null,
        bio: bio.trim().slice(0, MAX_CLUB_BIO_CHARS) || null,
        batches,
        address: address.trim(),
        mapsUrl: mapsUrl.trim() || null,
        whatsappEnabled,
        whatsappNumber: whatsappNumber.trim() || null,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      data-testid="club-page-editor"
      style={{
        backgroundColor: '#ffffff',
        border: '1px solid #eceff5',
        borderRadius: '18px',
        padding: '14px',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
      }}
    >
      <h3 style={{ margin: 0, fontSize: '14px', fontWeight: 900, color: '#111318' }}>
        Club page details
      </h3>
      <p style={{ margin: 0, fontSize: '11px', color: '#64748b' }}>
        Shown to your members and invited students. Leave any field empty to hide it.
      </p>

      <label style={labelStyle}>
        Cover photo link (Drive, Photos or direct image URL)
        <input
          type="url"
          value={coverUrl}
          disabled={disabled}
          onChange={(e) => setCoverUrl(e.target.value)}
          placeholder="https://..."
          data-testid="club-page-cover-input"
          style={inputStyle}
        />
      </label>

      <label style={labelStyle}>
        Coach photo link
        <input
          type="url"
          value={coachPhotoUrl}
          disabled={disabled}
          onChange={(e) => setCoachPhotoUrl(e.target.value)}
          placeholder="https://..."
          data-testid="club-page-coach-photo-input"
          style={inputStyle}
        />
      </label>

      <label style={labelStyle}>
        Short bio ({bio.length}/{MAX_CLUB_BIO_CHARS})
        <textarea
          value={bio}
          disabled={disabled}
          maxLength={MAX_CLUB_BIO_CHARS}
          rows={3}
          onChange={(e) => setBio(e.target.value.slice(0, MAX_CLUB_BIO_CHARS))}
          placeholder="Tell students about your coaching style and gym."
          data-testid="club-page-bio-input"
          style={{ ...inputStyle, minHeight: '72px', padding: '8px 10px', resize: 'vertical' }}
        />
      </label>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: '11px', fontWeight: 800, color: '#475569' }}>Timings / Batches</span>
          <button
            type="button"
            disabled={disabled}
            data-testid="club-page-add-batch-btn"
            onClick={() => setBatches((prev) => [...prev, { days: '', from: '', to: '' }])}
            style={{
              minHeight: '28px',
              padding: '2px 8px',
              borderRadius: '8px',
              border: '1px solid #c7d2fe',
              backgroundColor: '#eef2ff',
              color: '#2557ff',
              fontSize: '11px',
              fontWeight: 800,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
            }}
          >
            <Plus size={12} /> Add batch
          </button>
        </div>
        {batches.map((b, i) => (
          <div key={i} style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr 1fr auto', gap: '6px', alignItems: 'center' }}>
            <input
              type="text"
              value={b.days}
              disabled={disabled}
              placeholder="Mon-Fri"
              data-testid={`club-batch-days-${i}`}
              onChange={(e) =>
                setBatches((prev) => prev.map((x, idx) => (idx === i ? { ...x, days: e.target.value } : x)))
              }
              style={inputStyle}
            />
            <input
              type="text"
              value={b.from}
              disabled={disabled}
              placeholder="6:30 AM"
              data-testid={`club-batch-from-${i}`}
              onChange={(e) =>
                setBatches((prev) => prev.map((x, idx) => (idx === i ? { ...x, from: e.target.value } : x)))
              }
              style={inputStyle}
            />
            <input
              type="text"
              value={b.to}
              disabled={disabled}
              placeholder="8:00 AM"
              data-testid={`club-batch-to-${i}`}
              onChange={(e) =>
                setBatches((prev) => prev.map((x, idx) => (idx === i ? { ...x, to: e.target.value } : x)))
              }
              style={inputStyle}
            />
            <button
              type="button"
              disabled={disabled}
              aria-label="Remove batch"
              onClick={() => setBatches((prev) => prev.filter((_, idx) => idx !== i))}
              style={{ border: 'none', background: 'none', color: '#dc2626', cursor: 'pointer', padding: '4px' }}
            >
              <Trash2 size={14} />
            </button>
          </div>
        ))}
      </div>

      <label style={labelStyle}>
        Address
        <input
          type="text"
          value={address}
          disabled={disabled}
          onChange={(e) => setAddress(e.target.value)}
          placeholder="Street, area, city"
          data-testid="club-page-address-input"
          style={inputStyle}
        />
      </label>

      <label style={labelStyle}>
        Google Maps link (optional — otherwise built from address)
        <input
          type="url"
          value={mapsUrl}
          disabled={disabled}
          onChange={(e) => setMapsUrl(e.target.value)}
          placeholder="https://maps.google.com/..."
          data-testid="club-page-maps-input"
          style={inputStyle}
        />
      </label>

      <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', fontWeight: 800, color: '#111318' }}>
        <input
          type="checkbox"
          checked={whatsappEnabled}
          disabled={disabled}
          data-testid="club-page-whatsapp-toggle"
          onChange={(e) => setWhatsappEnabled(e.target.checked)}
        />
        Show WhatsApp contact button on club page
      </label>

      {whatsappEnabled && (
        <label style={labelStyle}>
          WhatsApp phone number
          <input
            type="tel"
            value={whatsappNumber}
            disabled={disabled}
            onChange={(e) => setWhatsappNumber(e.target.value)}
            placeholder="+91 98765 43210"
            data-testid="club-page-whatsapp-number-input"
            style={inputStyle}
          />
        </label>
      )}

      <button
        type="submit"
        disabled={disabled || saving}
        data-testid="club-page-save-btn"
        style={{
          minHeight: '42px',
          borderRadius: '12px',
          border: 'none',
          backgroundColor: '#2557ff',
          color: '#ffffff',
          fontWeight: 900,
          fontSize: '13px',
          cursor: disabled || saving ? 'not-allowed' : 'pointer',
        }}
      >
        {saving ? 'Saving…' : 'Save club page'}
      </button>
    </form>
  );
};
