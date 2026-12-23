import React from 'react';
import { Award, Check, Crown } from 'lucide-react';
import { COACH_PLAN_CONFIG } from '../../config/marketplace';
import {
  CLUB_PRO_EXTRA_FEATURES,
  CoachPlanSummary,
  PAYG_INCLUDED_FEATURES,
} from '../../lib/coachPlans';
import type { Language } from '../../lib/i18n';

interface CoachPlanCardProps {
  summary: CoachPlanSummary;
  language?: Language;
}

export const CoachPlanCard: React.FC<CoachPlanCardProps> = ({ summary, language = 'en' }) => (
  <section
    data-testid="coach-plan-card"
    style={{
      backgroundColor: '#ffffff',
      border: '1px solid #eceff5',
      borderRadius: '18px',
      padding: '16px',
      display: 'flex',
      flexDirection: 'column',
      gap: '12px',
      fontSize: '14px',
    }}
  >
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
        <Crown size={18} color="#f59e0b" />
        <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 900, color: '#111318' }}>
          {language === 'ta' ? 'உங்கள் பயிற்சியாளர் திட்டம்' : 'Your Coach Plan'}
        </h3>
      </div>
      {summary.isFoundingCoach && (
        <span
          data-testid="coach-plan-founding-badge"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            backgroundColor: '#fef3c7',
            color: '#92400e',
            borderRadius: '999px',
            padding: '4px 10px',
            fontWeight: 800,
          }}
        >
          <Award size={14} /> {summary.foundingBadgeLabel}
        </span>
      )}
    </div>

    <div
      data-testid="coach-plan-preview-banner"
      style={{
        backgroundColor: '#eff6ff',
        border: '1px solid #bfdbfe',
        borderRadius: '10px',
        padding: '8px 10px',
        color: '#1e40af',
        fontWeight: 800,
      }}
    >
      {summary.previewLabel}
    </div>

    <div
      style={{
        backgroundColor: '#f8fafc',
        border: '1px solid #e2e8f0',
        borderRadius: '14px',
        padding: '12px',
        display: 'flex',
        flexDirection: 'column',
        gap: '6px',
      }}
    >
      <div data-testid="coach-plan-name" style={{ fontWeight: 900, color: '#111318', fontSize: '15px' }}>
        {summary.planLabel}
      </div>
      {summary.freePeriodEndsAtIso && (
        <div data-testid="coach-plan-free-ends" style={{ color: '#166534', fontWeight: 700 }}>
          Free Club Pro period ends: {new Date(summary.freePeriodEndsAtIso).toLocaleDateString()}
        </div>
      )}
      <div data-testid="coach-preview-earnings" style={{ color: '#111318', fontWeight: 800 }}>
        Preview earnings this month: ₹{summary.previewEarningsThisMonthInr}
      </div>
    </div>

    <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '10px' }}>
      <div style={{ border: '1px solid #e2e8f0', borderRadius: '12px', padding: '12px' }}>
        <strong>
          Pay as you go — ₹{COACH_PLAN_CONFIG.payAsYouGo.monthlyInr}/month ({COACH_PLAN_CONFIG.payAsYouGo.platformFeePercent}% on bookings)
        </strong>
        <ul style={{ margin: '8px 0 0 0', padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '4px' }}>
          {PAYG_INCLUDED_FEATURES.map((f) => (
            <li key={f} style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#334155' }}>
              <Check size={14} color="#16a34a" /> {f}
            </li>
          ))}
        </ul>
      </div>

      <div style={{ border: '1.5px solid #2557ff', borderRadius: '12px', padding: '12px', backgroundColor: '#f8faff' }}>
        <strong>
          Club Pro — ₹{COACH_PLAN_CONFIG.clubPro.monthlyInr}/month or ₹{COACH_PLAN_CONFIG.clubPro.yearlyInr}/year
        </strong>
        <ul style={{ margin: '8px 0 0 0', padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '4px' }}>
          {CLUB_PRO_EXTRA_FEATURES.map((f) => (
            <li key={f} style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#1e3a8a' }}>
              <Check size={14} color="#2557ff" /> {f}
            </li>
          ))}
        </ul>
      </div>
    </div>
  </section>
);
