import React from 'react';
import { Crown, Sparkles } from 'lucide-react';
import { PricingRegion } from '../../config/pricing';
import { PILOT_MODE } from '../../config/pilot';
import { buildMarketplacePlansView } from '../../lib/regionPricing';
import type { Language } from '../../lib/i18n';

interface MarketplacePlansPanelProps {
  region: PricingRegion;
  pilotMode?: boolean;
  language?: Language;
  onSelectInterval?: (interval: string) => void;
}

export const MarketplacePlansPanel: React.FC<MarketplacePlansPanelProps> = ({
  region,
  pilotMode = PILOT_MODE,
  language = 'en',
  onSelectInterval,
}) => {
  const view = buildMarketplacePlansView(region);

  return (
    <section
      data-testid="marketplace-pro-plans-panel"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        marginBottom: '16px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <Crown size={18} color="#f59e0b" />
          <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 900 }}>
            {language === 'ta' ? 'RoundOne Pro திட்டங்கள்' : 'RoundOne Pro Plans'}
          </h2>
        </div>
        {view.outsideIndiaFreeTrialLabel && (
          <span
            data-testid="outside-india-trial-badge"
            style={{
              backgroundColor: '#1e3a8a',
              color: '#dbeafe',
              borderRadius: '999px',
              padding: '4px 10px',
              fontSize: '14px',
              fontWeight: 800,
            }}
          >
            {view.outsideIndiaFreeTrialLabel}
          </span>
        )}
      </div>

      {pilotMode && (
        <div
          data-testid="plans-preview-no-payment-label"
          style={{
            backgroundColor: '#1e293b',
            border: '1px solid #334155',
            color: '#93c5fd',
            borderRadius: '12px',
            padding: '10px 12px',
            fontSize: '14px',
            fontWeight: 800,
          }}
        >
          {view.previewLabel}
        </div>
      )}

      {view.tiers.map((tier) => {
        const isYearly = tier.interval === 'yearly';
        return (
          <div
            key={tier.interval}
            data-testid={`pro-tier-${tier.interval}`}
            style={{
              backgroundColor: isYearly ? '#182038' : '#131317',
              border: isYearly ? '2px solid #2557ff' : '1px solid #23232c',
              borderRadius: '16px',
              padding: '14px 16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <strong style={{ fontSize: '16px', color: '#ffffff' }}>
                  {language === 'ta' ? tier.labelTa : tier.labelEn}
                </strong>
                {tier.badgeEn && (
                  <span
                    data-testid={`pro-tier-badge-${tier.interval}`}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      backgroundColor: '#2557ff',
                      color: '#ffffff',
                      borderRadius: '999px',
                      padding: '3px 10px',
                      fontSize: '14px',
                      fontWeight: 800,
                    }}
                  >
                    <Sparkles size={13} />
                    {language === 'ta' ? tier.badgeTa : tier.badgeEn}
                  </span>
                )}
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '18px', fontWeight: 900, color: '#ffffff' }}>
                  {tier.totalFormatted}
                </div>
                <div
                  data-testid={`pro-tier-per-month-${tier.interval}`}
                  style={{ fontSize: '14px', color: '#94a3b8', fontWeight: 700 }}
                >
                  {tier.perMonthFormatted}
                </div>
              </div>
            </div>

            {pilotMode ? (
              <div style={{ fontSize: '14px', color: '#93c5fd', fontWeight: 700 }}>
                {view.previewLabel}
              </div>
            ) : (
              onSelectInterval && (
                <button
                  type="button"
                  data-testid={`select-pro-tier-${tier.interval}`}
                  onClick={() => onSelectInterval(tier.interval)}
                  style={{
                    minHeight: '44px',
                    borderRadius: '10px',
                    border: 'none',
                    backgroundColor: isYearly ? '#2557ff' : '#27273a',
                    color: '#ffffff',
                    fontSize: '14px',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  {language === 'ta' ? 'தேர்ந்தெடு' : 'Choose plan'}
                </button>
              )
            )}
          </div>
        );
      })}
    </section>
  );
};
