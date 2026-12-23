import React, { useState } from 'react';
import { Calendar, CheckCircle2, MapPin, ShieldCheck } from 'lucide-react';
import {
  BOOKING_PROTECTION_LINE,
  MARKETPLACE_SERVICES,
  PREVIEW_NO_PAYMENT_LABEL,
} from '../../config/marketplace';
import { PILOT_MODE } from '../../config/pilot';
import {
  CoachSlotDoc,
  calculateBookingPrice,
} from '../../lib/marketplaceBookings';
import { COUNTRY_OPTIONS } from '../../config/pricing';
import type { Language } from '../../lib/i18n';

interface StudentBookingPanelProps {
  slots: CoachSlotDoc[];
  clubName: string;
  clubCity: string;
  clubAddress?: string;
  mapsUrl?: string | null;
  studentCountry?: string;
  isProStudent?: boolean;
  isFirstSessionWithCoach?: boolean;
  isUnder18?: boolean;
  pilotMode?: boolean;
  language?: Language;
  onConfirmBooking: (params: {
    slotId: string;
    waiverAcceptedAt: string | null;
    guardianConsent: boolean | null;
    indiaCheckConfirmed: boolean;
  }) => Promise<void>;
}

export const StudentBookingPanel: React.FC<StudentBookingPanelProps> = ({
  slots,
  clubName,
  clubCity,
  clubAddress,
  mapsUrl,
  studentCountry = 'IN',
  isProStudent = false,
  isFirstSessionWithCoach = true,
  isUnder18 = false,
  pilotMode = PILOT_MODE,
  language = 'en',
  onConfirmBooking,
}) => {
  const freeSlots = slots.filter((s) => s.bookedByUid === null);
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(freeSlots[0]?.id ?? null);
  const [waiverAccepted, setWaiverAccepted] = useState(false);
  const [guardianConsent, setGuardianConsent] = useState(false);
  const [pickedCountry, setPickedCountry] = useState(studentCountry);
  const [canAttendInIndia, setCanAttendInIndia] = useState<'yes' | 'no' | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [bookedMsg, setBookedMsg] = useState<string | null>(null);

  const selectedSlot = freeSlots.find((s) => s.id === selectedSlotId) ?? null;
  const serviceMeta = selectedSlot
    ? MARKETPLACE_SERVICES.find((m) => m.id === selectedSlot.serviceType)
    : null;
  const price = selectedSlot
    ? calculateBookingPrice(selectedSlot.coachPriceInr, {
        isProStudent,
        isFirstSessionWithCoach,
      })
    : null;

  const needsIndiaCheck = Boolean(serviceMeta?.requiresIndiaCheck);
  const needsWaiver = Boolean(serviceMeta?.requiresWaiver);
  const indiaBlocked = needsIndiaCheck && canAttendInIndia === 'no';

  const handleBook = async () => {
    if (!selectedSlot || indiaBlocked) return;
    setErrorMsg(null);
    setBookedMsg(null);
    setBusy(true);
    try {
      await onConfirmBooking({
        slotId: selectedSlot.id,
        waiverAcceptedAt: needsWaiver && waiverAccepted ? new Date().toISOString() : null,
        guardianConsent: isUnder18 ? guardianConsent : null,
        indiaCheckConfirmed: needsIndiaCheck ? canAttendInIndia === 'yes' : true,
      });
      setBookedMsg(
        language === 'ta'
          ? 'முன்பதிவு கோரிக்கை அனுப்பப்பட்டது!'
          : 'Booking requested! Status: requested (no payment taken in preview mode).',
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not book this slot.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      data-testid="student-booking-panel"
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
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <Calendar size={18} color="#2557ff" />
        <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 900, color: '#111318' }}>
          {language === 'ta' ? 'நேர இடைவெளி முன்பதிவு' : 'Book a session'}
        </h3>
      </div>

      {pilotMode && (
        <div
          data-testid="booking-preview-label"
          style={{
            backgroundColor: '#eff6ff',
            border: '1px solid #bfdbfe',
            borderRadius: '10px',
            padding: '8px 10px',
            fontSize: '14px',
            fontWeight: 700,
            color: '#1e40af',
          }}
        >
          {PREVIEW_NO_PAYMENT_LABEL}
        </div>
      )}

      {freeSlots.length === 0 ? (
        <p style={{ margin: 0, fontSize: '14px', color: '#64748b' }}>
          {language === 'ta' ? 'இப்போது காலியான நேரங்கள் இல்லை.' : 'No open slots right now.'}
        </p>
      ) : (
        <>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {freeSlots.map((slot) => {
              const meta = MARKETPLACE_SERVICES.find((m) => m.id === slot.serviceType);
              const p = calculateBookingPrice(slot.coachPriceInr, {
                isProStudent,
                isFirstSessionWithCoach,
              });
              const active = slot.id === selectedSlotId;
              return (
                <button
                  key={slot.id}
                  type="button"
                  data-testid={`booking-slot-${slot.id}`}
                  onClick={() => {
                    setSelectedSlotId(slot.id);
                    setErrorMsg(null);
                  }}
                  style={{
                    minHeight: '56px',
                    padding: '10px 12px',
                    borderRadius: '12px',
                    border: active ? '2px solid #2557ff' : '1px solid #cbd5e1',
                    backgroundColor: active ? '#eef2ff' : '#ffffff',
                    textAlign: 'left',
                    cursor: 'pointer',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '8px',
                  }}
                >
                  <div>
                    <div style={{ fontSize: '14px', fontWeight: 800, color: '#111318' }}>
                      {language === 'ta' ? meta?.labelTa : meta?.labelEn} ({slot.durationMin}m)
                    </div>
                    <div style={{ fontSize: '14px', color: '#475569' }}>
                      {new Date(slot.startIso).toLocaleString()}
                    </div>
                  </div>
                  <div style={{ fontSize: '15px', fontWeight: 900, color: '#111318' }}>
                    ₹{p.studentPrice}
                  </div>
                </button>
              );
            })}
          </div>

          {selectedSlot && price && (
            <div
              data-testid="booking-price-summary"
              style={{
                backgroundColor: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '12px',
                padding: '12px',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
                fontSize: '14px',
              }}
            >
              <div style={{ fontWeight: 900, color: '#111318' }}>
                Total: ₹{price.studentPrice}
                {price.discount > 0 && (
                  <span style={{ marginLeft: '8px', color: '#166534', fontWeight: 800 }}>
                    (Pro 10% first-session discount: -₹{price.discount})
                  </span>
                )}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#166534', fontWeight: 700 }}>
                <ShieldCheck size={15} />
                {BOOKING_PROTECTION_LINE}
              </div>
              <div data-testid="booking-cancellation-rule" style={{ color: '#475569', lineHeight: 1.45 }}>
                Fair rule: Cancel 24h+ before for 100% refund; 1–24h before for 50% refund; under 1h or no-show: no refund. Rain, power cut, or club closed: free reschedule.
              </div>
            </div>
          )}

          {/* India in-person check (Part 6) */}
          {needsIndiaCheck && selectedSlot && (
            <div
              data-testid="booking-india-check"
              style={{
                backgroundColor: '#fffbeb',
                border: '1px solid #fde68a',
                borderRadius: '12px',
                padding: '12px',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                fontSize: '14px',
              }}
            >
              <label style={{ fontWeight: 800, color: '#92400e', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                Which country are you in?
                <select
                  value={pickedCountry}
                  onChange={(e) => setPickedCountry(e.target.value)}
                  data-testid="booking-country-select"
                  style={{ minHeight: '44px', borderRadius: '10px', border: '1px solid #fcd34d', padding: '0 10px', fontSize: '14px' }}
                >
                  {COUNTRY_OPTIONS.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>

              <div style={{ fontWeight: 800, color: '#92400e' }}>
                Can you be at {clubName}, {clubCity || 'Chennai'}, India on{' '}
                {new Date(selectedSlot.startIso).toLocaleDateString()}?
              </div>

              {(clubAddress || mapsUrl) && (
                <div style={{ color: '#78350f', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                  <MapPin size={14} />
                  <span>{clubAddress || `${clubName}, ${clubCity}`}</span>
                  {mapsUrl && (
                    <a href={mapsUrl} target="_blank" rel="noopener noreferrer" style={{ color: '#2557ff', fontWeight: 800 }}>
                      Open map
                    </a>
                  )}
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <button
                  type="button"
                  data-testid="india-check-yes-btn"
                  onClick={() => setCanAttendInIndia('yes')}
                  style={{
                    minHeight: '44px',
                    borderRadius: '10px',
                    border: canAttendInIndia === 'yes' ? '2px solid #16a34a' : '1px solid #cbd5e1',
                    backgroundColor: canAttendInIndia === 'yes' ? '#dcfce7' : '#ffffff',
                    fontSize: '14px',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  Yes, I can attend
                </button>
                <button
                  type="button"
                  data-testid="india-check-no-btn"
                  onClick={() => setCanAttendInIndia('no')}
                  style={{
                    minHeight: '44px',
                    borderRadius: '10px',
                    border: canAttendInIndia === 'no' ? '2px solid #dc2626' : '1px solid #cbd5e1',
                    backgroundColor: canAttendInIndia === 'no' ? '#fee2e2' : '#ffffff',
                    fontSize: '14px',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  No
                </button>
              </div>

              {indiaBlocked && (
                <div
                  role="alert"
                  data-testid="india-check-blocked-msg"
                  style={{ color: '#b91c1c', fontWeight: 800 }}
                >
                  In-person sparring at {clubName} requires attending in India. Live 1:1 online sessions, video reviews, and coach tips are still available from anywhere!
                </div>
              )}
            </div>
          )}

          {/* Sparring waiver & under-18 consent */}
          {needsWaiver && !indiaBlocked && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '14px' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', minHeight: '44px', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={waiverAccepted}
                  data-testid="booking-waiver-checkbox"
                  onChange={(e) => setWaiverAccepted(e.target.checked)}
                  style={{ width: '20px', height: '20px' }}
                />
                <span>I accept the sparring safety waiver (gloves &amp; mouthguard required).</span>
              </label>
              {isUnder18 && (
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', minHeight: '44px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={guardianConsent}
                    data-testid="booking-guardian-checkbox"
                    onChange={(e) => setGuardianConsent(e.target.checked)}
                    style={{ width: '20px', height: '20px' }}
                  />
                  <span>Parent or guardian has given consent for under-18 sparring.</span>
                </label>
              )}
            </div>
          )}

          {errorMsg && (
            <div role="alert" data-testid="booking-error-msg" style={{ fontSize: '14px', fontWeight: 700, color: '#b91c1c' }}>
              {errorMsg}
            </div>
          )}

          {bookedMsg && (
            <div data-testid="booking-success-msg" style={{ fontSize: '14px', fontWeight: 700, color: '#166534', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <CheckCircle2 size={16} /> {bookedMsg}
            </div>
          )}

          <button
            type="button"
            disabled={busy || !selectedSlot || indiaBlocked}
            data-testid="confirm-booking-btn"
            onClick={() => void handleBook()}
            style={{
              minHeight: '48px',
              borderRadius: '12px',
              border: 'none',
              backgroundColor: !selectedSlot || indiaBlocked ? '#cbd5e1' : '#2557ff',
              color: '#ffffff',
              fontSize: '15px',
              fontWeight: 800,
              cursor: !selectedSlot || indiaBlocked || busy ? 'not-allowed' : 'pointer',
            }}
          >
            {busy ? 'Booking...' : language === 'ta' ? 'முன்பதிவை உறுதிப்படுத்து' : 'Confirm booking (preview)'}
          </button>
        </>
      )}
    </section>
  );
};
