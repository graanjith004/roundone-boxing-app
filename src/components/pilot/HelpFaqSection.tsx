import React, { useState } from 'react';
import { HelpCircle } from 'lucide-react';
import { PILOT_FAQ_ITEMS } from '../../data/faq';
import type { Language } from '../../lib/i18n';

interface HelpFaqSectionProps {
  lang?: Language;
}

/** Part 10: In-app Help & FAQ (Profile -> Help & FAQ) in English and Tamil. */
export const HelpFaqSection: React.FC<HelpFaqSectionProps> = ({ lang = 'en' }) => {
  const [openId, setOpenId] = useState<string | null>(PILOT_FAQ_ITEMS[0]?.id ?? null);
  const [activeLang, setActiveLang] = useState<Language>(lang);

  return (
    <section
      data-testid="profile-help-faq"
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
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <HelpCircle size={16} color="#2557ff" />
          <h3 style={{ margin: 0, fontSize: '14px', fontWeight: 900, color: '#111318' }}>
            {activeLang === 'ta' ? 'உதவி & கேள்விகள் (FAQ)' : 'Help & FAQ'}
          </h3>
        </div>
        <div style={{ display: 'inline-flex', gap: '4px' }}>
          {(['en', 'ta'] as const).map((code) => (
            <button
              key={code}
              type="button"
              data-testid={`faq-lang-${code}`}
              onClick={() => setActiveLang(code)}
              style={{
                minHeight: '26px',
                padding: '2px 8px',
                borderRadius: '999px',
                border: activeLang === code ? 'none' : '1px solid #e2e8f0',
                backgroundColor: activeLang === code ? '#2557ff' : '#f8fafc',
                color: activeLang === code ? '#ffffff' : '#475569',
                fontSize: '11px',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              {code === 'en' ? 'EN' : 'தமிழ்'}
            </button>
          ))}
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        {PILOT_FAQ_ITEMS.map((item) => {
          const isOpen = openId === item.id;
          return (
            <div
              key={item.id}
              data-testid={`faq-item-${item.id}`}
              style={{
                border: '1px solid #e2e8f0',
                borderRadius: '12px',
                overflow: 'hidden',
              }}
            >
              <button
                type="button"
                onClick={() => setOpenId(isOpen ? null : item.id)}
                data-testid={`faq-toggle-${item.id}`}
                style={{
                  width: '100%',
                  textAlign: 'left',
                  padding: '10px 12px',
                  border: 'none',
                  backgroundColor: isOpen ? '#f8fafc' : '#ffffff',
                  fontSize: '12px',
                  fontWeight: 800,
                  color: '#111318',
                  cursor: 'pointer',
                }}
              >
                {item.q[activeLang]}
              </button>
              {isOpen && (
                <div
                  data-testid={`faq-answer-${item.id}`}
                  style={{
                    padding: '0 12px 10px 12px',
                    fontSize: '12px',
                    color: '#475569',
                    lineHeight: 1.5,
                    backgroundColor: '#f8fafc',
                  }}
                >
                  {item.a[activeLang]}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};
