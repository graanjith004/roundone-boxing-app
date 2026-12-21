import React from 'react';
import { BadgeCheck } from 'lucide-react';
import { VERIFIED_BADGE_TEXT } from '../../lib/pilotClubs';

interface VerifiedBadgeProps {
  compact?: boolean;
  testId?: string;
}

/** Shown on verified clubs, their club page, and their coach name (Part 3). */
export const VerifiedBadge: React.FC<VerifiedBadgeProps> = ({ compact = false, testId = 'verified-badge' }) => (
  <span
    data-testid={testId}
    style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: '4px',
      padding: compact ? '2px 7px' : '3px 9px',
      borderRadius: '999px',
      backgroundColor: '#eff6ff',
      border: '1px solid #bfdbfe',
      color: '#1d4ed8',
      fontSize: compact ? '10px' : '11px',
      fontWeight: 800,
      lineHeight: 1.2,
      whiteSpace: 'nowrap',
    }}
  >
    <BadgeCheck size={compact ? 12 : 13} />
    {VERIFIED_BADGE_TEXT}
  </span>
);
