import React from 'react';
import { Crown, Lock, MessageCircle, Sparkles, Video } from 'lucide-react';
import {
  AiReviewLimitStatus,
  ClubJoinLimitResult,
  OpenClubDrillBlock,
} from '../../lib/freeTierAndLimits';
import type { Language } from '../../lib/i18n';

interface OpenClubCardProps {
  block: OpenClubDrillBlock;
  language?: Language;
  onUpgradePro: () => void;
  onContactCoaches: () => void;
}

export const OpenClubCard: React.FC<OpenClubCardProps> = ({
  block,
  language = 'en',
  onUpgradePro,
  onContactCoaches,
}) => (
  <section
    data-testid="open-club-card"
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
      <strong style={{ fontSize: '16px', color: '#111318' }}>{block.clubName}</strong>
      <span style={{ backgroundColor: '#eef2ff', color: '#2557ff', borderRadius: '999px', padding: '4px 10px', fontWeight: 800 }}>
        Block {block.blockNumber} &bull; {block.days.length} days
      </span>
    </div>
    <p style={{ margin: 0, color: '#475569', lineHeight: 1.45 }}>
      {language === 'ta'
        ? `உங்கள் 14 நாள் GIF பயிற்சி தொகுப்பு. அடுத்த தொகுப்பு ${block.daysUntilNextBlock} நாட்களில் தொடங்கும்.`
        : `Your 14-day GIF drill block. Next block starts in ${block.daysUntilNextBlock} days.`}
    </p>

    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
      {block.days.slice(0, 4).map((d) => (
        <div
          key={d.day}
          style={{
            backgroundColor: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: '10px',
            padding: '8px 10px',
            fontWeight: 700,
            color: '#111318',
          }}
        >
          Day {d.day}: {d.titleEn}
        </div>
      ))}
    </div>

    {/* Upgrade to Pro lock card */}
    <div
      data-testid="open-club-upgrade-card"
      style={{
        backgroundColor: '#fefce8',
        border: '1px solid #fde047',
        borderRadius: '14px',
        padding: '12px',
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 900, color: '#854d0e' }}>
        <Lock size={15} /> AI Coach &amp; Guided Sessions locked
      </div>
      <button
        type="button"
        data-testid="open-club-upgrade-btn"
        onClick={onUpgradePro}
        style={{
          minHeight: '44px',
          borderRadius: '10px',
          border: 'none',
          backgroundColor: '#2557ff',
          color: '#ffffff',
          fontSize: '14px',
          fontWeight: 800,
          cursor: 'pointer',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '6px',
        }}
      >
        <Crown size={15} /> {language === 'ta' ? 'Pro-வுக்கு மேம்படுத்து' : 'Upgrade to Pro'}
      </button>
    </div>

    <button
      type="button"
      data-testid="open-club-contact-coaches-btn"
      onClick={onContactCoaches}
      style={{
        minHeight: '44px',
        borderRadius: '10px',
        border: '1px solid #cbd5e1',
        backgroundColor: '#ffffff',
        color: '#111318',
        fontSize: '14px',
        fontWeight: 800,
        cursor: 'pointer',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '8px',
      }}
    >
      <Video size={15} /> <MessageCircle size={15} /> Send video for paid review or contact coaches
    </button>
  </section>
);

export const AiReviewLimitBanner: React.FC<{ status: AiReviewLimitStatus }> = ({ status }) => (
  <div
    data-testid="ai-review-limit-banner"
    style={{
      backgroundColor: status.canStart ? '#eef2ff' : '#fff1f2',
      border: status.canStart ? '1px solid #c7d2fe' : '1px solid #fecaca',
      borderRadius: '12px',
      padding: '10px 12px',
      fontSize: '14px',
      color: status.canStart ? '#1e3a8a' : '#991b1b',
      display: 'flex',
      flexDirection: 'column',
      gap: '4px',
    }}
  >
    <div style={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: '6px' }}>
      <Sparkles size={15} /> {status.bannerText}
    </div>
    {status.limitReachedMessage && <div data-testid="ai-review-limit-reached">{status.limitReachedMessage}</div>}
    <div style={{ fontSize: '14px', color: '#475569' }}>{status.extraPackPreviewLabel}</div>
  </div>
);

export const ClubLimitsNotice: React.FC<{ status: ClubJoinLimitResult }> = ({ status }) => (
  <div
    data-testid="club-limits-notice"
    style={{
      backgroundColor: '#f8fafc',
      border: '1px solid #e2e8f0',
      borderRadius: '12px',
      padding: '10px 12px',
      fontSize: '14px',
      color: '#334155',
      fontWeight: 700,
    }}
  >
    {status.preLimitNotice}
  </div>
);
