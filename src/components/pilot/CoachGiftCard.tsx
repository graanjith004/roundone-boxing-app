import React, { useEffect, useState } from 'react';
import { Gift, CheckCircle2 } from 'lucide-react';
import { GIFT_ENABLED, GIFT_PLACEHOLDER_TEXT } from '../../config/pilot';
import { ClubGiftDoc, GiftBackend, getDefaultGiftBackend } from '../../lib/pilotGift';

interface CoachGiftCardProps {
  clubId: string;
  ownerUid: string;
  backend?: GiftBackend;
  enabled?: boolean;
}

/** Part 13: Gift card shown on the coach's Club page after a new club is created (default ON). */
export const CoachGiftCard: React.FC<CoachGiftCardProps> = ({
  clubId,
  ownerUid,
  backend,
  enabled = GIFT_ENABLED,
}) => {
  const store = backend ?? getDefaultGiftBackend();
  const [giftDoc, setGiftDoc] = useState<ClubGiftDoc | null>(null);
  const [claiming, setClaiming] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    void store.getGift(clubId).then((g) => {
      if (!cancelled) setGiftDoc(g);
    });
    return () => {
      cancelled = true;
    };
  }, [clubId, enabled, store]);

  if (!enabled) return null;

  const handleClaim = async () => {
    setClaiming(true);
    try {
      const claimed = await store.claimGiftOnce(clubId, ownerUid);
      setGiftDoc(claimed);
    } finally {
      setClaiming(false);
    }
  };

  return (
    <section
      data-testid="coach-gift-card"
      style={{
        backgroundColor: '#eff6ff',
        border: '1px solid #bfdbfe',
        borderRadius: '18px',
        padding: '14px',
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
        <Gift size={16} color="#2557ff" />
        <strong style={{ fontSize: '14px', color: '#111318' }}>
          Your gift: {GIFT_PLACEHOLDER_TEXT}
        </strong>
      </div>
      <p style={{ margin: 0, fontSize: '12px', color: '#334155' }}>
        Thank you for creating your club on RoundOne. {GIFT_PLACEHOLDER_TEXT}.
      </p>
      {giftDoc ? (
        <div
          data-testid="coach-gift-claimed"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '12px', fontWeight: 800, color: '#15803d' }}
        >
          <CheckCircle2 size={14} /> Gift reserved ({giftDoc.createdAt.slice(0, 10)})
        </div>
      ) : (
        <button
          type="button"
          disabled={claiming}
          data-testid="coach-gift-claim-btn"
          onClick={() => void handleClaim()}
          style={{
            minHeight: '38px',
            borderRadius: '10px',
            border: 'none',
            backgroundColor: '#2557ff',
            color: '#ffffff',
            fontSize: '12px',
            fontWeight: 800,
            cursor: 'pointer',
          }}
        >
          {claiming ? 'Claiming…' : 'Claim club gift'}
        </button>
      )}
    </section>
  );
};
