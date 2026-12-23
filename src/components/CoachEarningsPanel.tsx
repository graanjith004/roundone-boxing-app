import React from 'react';
import { Banknote, CheckCircle2, Info } from 'lucide-react';
import { formatPrice } from '../config/pricing';
import { CoachPayoutDoc, StudentPaymentDoc } from '../lib/coachProfiles';

export interface CoachEarningsPanelProps {
  payments: ReadonlyArray<StudentPaymentDoc>;
  payout: CoachPayoutDoc | null;
  onSetupPayouts?: () => void;
}

export const CoachEarningsPanel: React.FC<CoachEarningsPanelProps> = ({
  payments,
  payout,
  onSetupPayouts,
}) => {
  const activePayments = payments.filter((p) => p.status !== 'refunded' && p.status !== 'failed');
  const totalPaise = activePayments.reduce((sum, p) => sum + p.amountPaise, 0);
  const coachPaise = activePayments.reduce((sum, p) => sum + p.coachSharePaise, 0);
  const platformPaise = activePayments.reduce((sum, p) => sum + p.platformSharePaise, 0);
  const kycVerified = payout?.kycStatus === 'verified';

  return (
    <div data-testid="coach-earnings-panel" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      {/* Split banner */}
      <div
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #eceff5',
          borderRadius: '18px',
          padding: '16px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '14px', fontWeight: 900, color: '#111318' }}>
            <Banknote size={17} color="#16a34a" />
            Student Fee Earnings
          </div>
          <span style={{ fontSize: '11px', fontWeight: 800, color: '#2557ff', backgroundColor: '#eef2ff', borderRadius: '999px', padding: '3px 9px' }}>
            You get 70% · RoundOne 30%
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px', marginTop: '8px' }}>
          <div style={statBoxStyle}>
            <div style={statLabelStyle}>Total collected</div>
            <div style={statValStyle}>{formatPrice(totalPaise / 100, 'IN')}</div>
          </div>
          <div style={statBoxStyle}>
            <div style={statLabelStyle}>Your 70%</div>
            <div style={{ ...statValStyle, color: '#15803d' }}>{formatPrice(coachPaise / 100, 'IN')}</div>
          </div>
          <div style={statBoxStyle}>
            <div style={statLabelStyle}>RoundOne 30%</div>
            <div style={statValStyle}>{formatPrice(platformPaise / 100, 'IN')}</div>
          </div>
        </div>
        <div style={{ fontSize: '11px', color: '#64748b', marginTop: '8px' }}>
          Payment gateway fees come out of RoundOne&apos;s 30% share. You always receive exactly 70% of the fee you set.
        </div>
      </div>

      {/* Payout setup / KYC status */}
      <div
        data-testid="coach-payout-status-card"
        style={{
          backgroundColor: kycVerified ? '#ecfdf5' : '#fffbeb',
          border: `1px solid ${kycVerified ? '#a7f3d0' : '#fde68a'}`,
          borderRadius: '16px',
          padding: '14px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <div>
            <div style={{ fontSize: '13px', fontWeight: 900, color: kycVerified ? '#15803d' : '#92400e', display: 'flex', alignItems: 'center', gap: '6px' }}>
              {kycVerified ? <CheckCircle2 size={15} /> : <Info size={15} />}
              {kycVerified ? 'Online payments: active' : 'Online payments: not set up'}
            </div>
            <div style={{ fontSize: '11px', color: '#475569', marginTop: '3px' }}>
              {kycVerified
                ? `Linked account: ${payout?.linkedAccountId}`
                : 'Until KYC is completed on Razorpay, students can still join and pay you directly offline.'}
            </div>
          </div>
          {!kycVerified && (
            <button
              type="button"
              onClick={onSetupPayouts}
              data-testid="coach-setup-payouts-btn"
              style={{
                minHeight: '38px',
                padding: '6px 14px',
                borderRadius: '10px',
                border: 'none',
                backgroundColor: '#111318',
                color: '#ffffff',
                fontSize: '12px',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              Set up payouts
            </button>
          )}
        </div>
      </div>

      {/* Payments list */}
      <div style={{ backgroundColor: '#ffffff', border: '1px solid #eceff5', borderRadius: '18px', padding: '14px' }}>
        <h3 style={{ margin: '0 0 8px 0', fontSize: '13px', fontWeight: 900, color: '#111318' }}>
          Recent payments
        </h3>
        {payments.length === 0 ? (
          <div style={{ fontSize: '12px', color: '#64748b' }}>No student payments recorded yet.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {payments.map((p) => (
              <div
                key={p.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: '12px',
                  padding: '6px 0',
                  borderBottom: '1px solid #f1f5f9',
                }}
              >
                <div>
                  <div style={{ fontWeight: 800, color: '#111318' }}>{p.studentFirstName}</div>
                  <div style={{ fontSize: '11px', color: '#64748b' }}>{p.createdAt.slice(0, 10)}</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontWeight: 900, color: '#111318' }}>
                    {formatPrice(p.amountPaise / 100, 'IN')}
                  </div>
                  <div style={{ fontSize: '10px', fontWeight: 800, color: p.status === 'refunded' ? '#dc2626' : '#15803d', textTransform: 'uppercase' }}>
                    {p.status}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

const statBoxStyle: React.CSSProperties = {
  backgroundColor: '#f8fafc',
  border: '1px solid #e2e8f0',
  borderRadius: '12px',
  padding: '10px',
};

const statLabelStyle: React.CSSProperties = {
  fontSize: '10px',
  fontWeight: 700,
  color: '#64748b',
};

const statValStyle: React.CSSProperties = {
  fontSize: '16px',
  fontWeight: 900,
  color: '#111318',
  marginTop: '2px',
};
