import React, { useState } from 'react';
import { Calendar, Plus } from 'lucide-react';
import {
  MARKETPLACE_SERVICES,
  MarketplaceServiceType,
  PREVIEW_NO_PAYMENT_LABEL,
} from '../../config/marketplace';
import { PILOT_MODE } from '../../config/pilot';
import {
  CoachServicePricingConfig,
  CoachSlotDoc,
  calculateBookingPrice,
} from '../../lib/marketplaceBookings';
import type { Language } from '../../lib/i18n';

interface CoachCalendarEditorProps {
  coachUid: string;
  clubId: string;
  language?: Language;
  pilotMode?: boolean;
  initialServices?: CoachServicePricingConfig[];
  onSaveServices?: (services: CoachServicePricingConfig[]) => Promise<void>;
  onAddSlot?: (slot: CoachSlotDoc) => Promise<void>;
}

const DEFAULT_SERVICES: CoachServicePricingConfig[] = MARKETPLACE_SERVICES.map((s) => ({
  serviceType: s.id,
  enabled: true,
  coachPriceInr: s.id === 'sparring' ? 350 : s.id === 'live_online_1to1' ? 400 : s.id === 'video_review' ? 200 : 100,
  durationMin: s.defaultDurationMin,
}));

export const CoachCalendarEditor: React.FC<CoachCalendarEditorProps> = ({
  coachUid,
  clubId,
  language = 'en',
  pilotMode = PILOT_MODE,
  initialServices = DEFAULT_SERVICES,
  onSaveServices,
  onAddSlot,
}) => {
  const [services, setServices] = useState<CoachServicePricingConfig[]>(initialServices);
  const [slotService, setSlotService] = useState<MarketplaceServiceType>('sparring');
  const [slotDate, setSlotDate] = useState('2026-12-26');
  const [slotStartTime, setSlotStartTime] = useState('17:00');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const updateService = (
    serviceType: MarketplaceServiceType,
    patch: Partial<CoachServicePricingConfig>,
  ) => {
    setServices((prev) =>
      prev.map((s) => (s.serviceType === serviceType ? { ...s, ...patch } : s)),
    );
  };

  const handleAddOneOffSlot = async () => {
    if (!onAddSlot) return;
    const cfg = services.find((s) => s.serviceType === slotService) ?? DEFAULT_SERVICES[0];
    const start = new Date(`${slotDate}T${slotStartTime}:00`);
    const end = new Date(start.getTime() + cfg.durationMin * 60 * 1000);
    const slot: CoachSlotDoc = {
      id: `slot-${Date.now().toString(36)}`,
      coachUid,
      clubId,
      serviceType: slotService,
      startIso: start.toISOString(),
      endIso: end.toISOString(),
      durationMin: cfg.durationMin,
      coachPriceInr: cfg.coachPriceInr,
      bookedByUid: null,
      bookingId: null,
      isOneOff: true,
      createdAt: new Date().toISOString(),
    };
    await onAddSlot(slot);
    setSavedNotice(language === 'ta' ? 'நேர இடைவெளி சேர்க்கப்பட்டது.' : 'Slot added to your calendar.');
  };

  return (
    <section
      data-testid="coach-calendar-editor"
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
          {language === 'ta' ? 'சேவைகள், விலை & நேர அட்டவணை' : 'Services, Pricing & Calendar'}
        </h3>
      </div>

      {pilotMode && (
        <div
          data-testid="coach-calendar-preview-label"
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

      {services.map((svc) => {
        const meta = MARKETPLACE_SERVICES.find((m) => m.id === svc.serviceType);
        const breakdown = calculateBookingPrice(svc.coachPriceInr);
        return (
          <div
            key={svc.serviceType}
            data-testid={`coach-service-row-${svc.serviceType}`}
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
            <div style={{ fontSize: '14px', fontWeight: 900, color: '#111318' }}>
              {language === 'ta' ? meta?.labelTa : meta?.labelEn}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <label style={{ fontSize: '14px', fontWeight: 700, color: '#334155' }}>
                Your take-home (₹)
                <input
                  type="number"
                  min={0}
                  value={svc.coachPriceInr}
                  data-testid={`coach-price-input-${svc.serviceType}`}
                  onChange={(e) =>
                    updateService(svc.serviceType, {
                      coachPriceInr: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  style={{
                    width: '100%',
                    minHeight: '44px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    padding: '0 10px',
                    fontSize: '14px',
                    boxSizing: 'border-box',
                  }}
                />
              </label>
              <label style={{ fontSize: '14px', fontWeight: 700, color: '#334155' }}>
                Duration (min)
                <input
                  type="number"
                  min={5}
                  value={svc.durationMin}
                  onChange={(e) =>
                    updateService(svc.serviceType, {
                      durationMin: Math.max(5, Number(e.target.value) || 15),
                    })
                  }
                  style={{
                    width: '100%',
                    minHeight: '44px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    padding: '0 10px',
                    fontSize: '14px',
                    boxSizing: 'border-box',
                  }}
                />
              </label>
            </div>
            <div
              data-testid={`coach-price-preview-${svc.serviceType}`}
              style={{ fontSize: '14px', fontWeight: 800, color: '#166534' }}
            >
              {breakdown.coachPreviewLine}
            </div>
          </div>
        );
      })}

      {onSaveServices && (
        <button
          type="button"
          data-testid="coach-save-services-btn"
          onClick={async () => {
            await onSaveServices(services);
            setSavedNotice(language === 'ta' ? 'விலைகள் சேமிக்கப்பட்டன.' : 'Service prices saved.');
          }}
          style={{
            minHeight: '46px',
            borderRadius: '12px',
            border: 'none',
            backgroundColor: '#2557ff',
            color: '#ffffff',
            fontSize: '14px',
            fontWeight: 800,
            cursor: 'pointer',
          }}
        >
          {language === 'ta' ? 'விலைகளை சேமி' : 'Save prices'}
        </button>
      )}

      {/* Add one-off slot */}
      <div
        style={{
          borderTop: '1px solid #e2e8f0',
          paddingTop: '12px',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
        }}
      >
        <strong style={{ fontSize: '14px', color: '#111318' }}>
          {language === 'ta' ? 'ஒருமுறை நேர இடைவெளி சேர்' : 'Add a one-off slot'}
        </strong>
        <select
          value={slotService}
          onChange={(e) => setSlotService(e.target.value as MarketplaceServiceType)}
          style={{ minHeight: '44px', borderRadius: '10px', border: '1px solid #cbd5e1', padding: '0 10px', fontSize: '14px' }}
        >
          {MARKETPLACE_SERVICES.map((s) => (
            <option key={s.id} value={s.id}>
              {language === 'ta' ? s.labelTa : s.labelEn}
            </option>
          ))}
        </select>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
          <input
            type="date"
            value={slotDate}
            onChange={(e) => setSlotDate(e.target.value)}
            style={{ minHeight: '44px', borderRadius: '10px', border: '1px solid #cbd5e1', padding: '0 10px', fontSize: '14px' }}
          />
          <input
            type="time"
            value={slotStartTime}
            onChange={(e) => setSlotStartTime(e.target.value)}
            style={{ minHeight: '44px', borderRadius: '10px', border: '1px solid #cbd5e1', padding: '0 10px', fontSize: '14px' }}
          />
        </div>
        <button
          type="button"
          data-testid="coach-add-slot-btn"
          onClick={() => void handleAddOneOffSlot()}
          style={{
            minHeight: '46px',
            borderRadius: '12px',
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
          <Plus size={16} /> Add slot
        </button>
      </div>

      {savedNotice && (
        <div data-testid="coach-calendar-saved-notice" style={{ fontSize: '14px', fontWeight: 700, color: '#166534' }}>
          {savedNotice}
        </div>
      )}
    </section>
  );
};
