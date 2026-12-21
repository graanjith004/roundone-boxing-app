import React, { useEffect, useState } from 'react';
import { CheckCircle2, IndianRupee } from 'lucide-react';
import {
  ClubFeeDoc,
  ClubFeeSettingsDoc,
  ClubReceiptDoc,
  FeeBackend,
  buildUpiPayLink,
  formatDueDateLabel,
  getDefaultFeeBackend,
  isValidUpiId,
} from '../../lib/pilotFees';
import { QrCodeCard } from './QrCodeCard';
import { ReceiptCard } from './ReceiptModal';

interface StudentFeeCardProps {
  clubId: string;
  clubName: string;
  studentUid: string;
  backend?: FeeBackend;
  month?: string;
}

/** Part 8: Student club page fee card ("Pay with UPI", UPI QR code, "I have paid", and receipts). */
export const StudentFeeCard: React.FC<StudentFeeCardProps> = ({
  clubId,
  clubName,
  studentUid,
  backend,
  month: monthProp,
}) => {
  const store = backend ?? getDefaultFeeBackend();
  const month = monthProp ?? new Date().toISOString().slice(0, 7);
  const [settings, setSettings] = useState<ClubFeeSettingsDoc | null>(null);
  const [fee, setFee] = useState<ClubFeeDoc | null>(null);
  const [receipts, setReceipts] = useState<ClubReceiptDoc[]>([]);
  const [openReceipt, setOpenReceipt] = useState<ClubReceiptDoc | null>(null);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      store.getFeeSettings(clubId),
      store.getStudentFee(clubId, month, studentUid),
      store.listStudentReceipts(clubId, studentUid),
    ]).then(([s, f, r]) => {
      if (cancelled) return;
      setSettings(s);
      setFee(f);
      setReceipts(r);
    });
    return () => {
      cancelled = true;
    };
  }, [clubId, month, studentUid, store]);

  if (!settings || settings.monthlyFeeInr <= 0 || !isValidUpiId(settings.upiId)) {
    return null;
  }

  const dueDate = formatDueDateLabel(month, settings.dueDay);
  const upiLink = buildUpiPayLink({
    upiId: settings.upiId,
    payeeName: settings.payeeName,
    amountInr: settings.monthlyFeeInr,
    clubName,
    month,
  });

  const handleSaidPaid = async () => {
    const updated = await store.markStudentSaidPaid(clubId, month, studentUid, settings.monthlyFeeInr);
    setFee(updated);
  };

  return (
    <section
      data-testid="student-fee-card"
      style={{
        backgroundColor: '#ffffff',
        border: '1px solid #eceff5',
        borderRadius: '18px',
        padding: '14px',
        marginBottom: '14px',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
        <IndianRupee size={16} color="#2557ff" />
        <strong data-testid="student-fee-headline" style={{ fontSize: '14px', color: '#111318' }}>
          Fee for {month}: ₹{settings.monthlyFeeInr.toLocaleString('en-IN')}, due {dueDate}
        </strong>
      </div>
      <div style={{ fontSize: '11px', color: '#475569' }}>
        Pay directly to {settings.payeeName} ({settings.upiId}). RoundOne does not handle money.
      </div>

      {fee?.status === 'paid' ? (
        <div
          data-testid="student-fee-paid-badge"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            fontSize: '12px',
            fontWeight: 800,
            color: '#15803d',
          }}
        >
          <CheckCircle2 size={15} /> Paid ({fee.receiptSerial ?? 'Receipt issued'})
        </div>
      ) : (
        <>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <a
              href={upiLink}
              data-testid="student-pay-upi-link"
              style={{
                flex: 1,
                minHeight: '42px',
                borderRadius: '12px',
                backgroundColor: '#2557ff',
                color: '#ffffff',
                fontSize: '13px',
                fontWeight: 900,
                textDecoration: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              Pay with UPI
            </a>
            <button
              type="button"
              data-testid="student-i-have-paid-btn"
              disabled={fee?.status === 'student_paid'}
              onClick={() => void handleSaidPaid()}
              style={{
                minHeight: '42px',
                padding: '0 14px',
                borderRadius: '12px',
                border: '1px solid #cbd5e1',
                backgroundColor: fee?.status === 'student_paid' ? '#fef3c7' : '#f8fafc',
                color: fee?.status === 'student_paid' ? '#92400e' : '#111318',
                fontSize: '12px',
                fontWeight: 800,
                cursor: fee?.status === 'student_paid' ? 'default' : 'pointer',
              }}
            >
              {fee?.status === 'student_paid' ? 'Waiting for coach confirmation' : 'I have paid'}
            </button>
          </div>
          <QrCodeCard
            value={upiLink}
            title="Scan with any UPI app"
            subtitle="Pay from another phone"
            fileName={`upi-${clubId}-${month}.png`}
            testId="student-upi-qr"
          />
        </>
      )}

      {receipts.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <div style={{ fontSize: '11px', fontWeight: 900, color: '#475569', textTransform: 'uppercase' }}>
            Your receipts
          </div>
          {receipts.map((r) => (
            <button
              key={r.serial}
              type="button"
              data-testid={`student-receipt-btn-${r.serial}`}
              onClick={() => setOpenReceipt(r)}
              style={{
                minHeight: '36px',
                padding: '6px 10px',
                borderRadius: '10px',
                border: '1px solid #e2e8f0',
                backgroundColor: '#f8fafc',
                color: '#111318',
                fontSize: '12px',
                fontWeight: 800,
                textAlign: 'left',
                cursor: 'pointer',
              }}
            >
              {r.serial} &bull; {r.month} &bull; ₹{r.amountInr}
            </button>
          ))}
        </div>
      )}

      {openReceipt && <ReceiptCard receipt={openReceipt} onClose={() => setOpenReceipt(null)} />}
    </section>
  );
};
