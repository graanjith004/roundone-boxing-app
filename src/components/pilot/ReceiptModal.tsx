import React from 'react';
import { Printer } from 'lucide-react';
import { ClubReceiptDoc, RECEIPT_DISCLAIMER } from '../../lib/pilotFees';

interface ReceiptCardProps {
  receipt: ClubReceiptDoc;
  onClose?: () => void;
}

/** Print-friendly receipt card ("Save as PDF" from the browser) for Part 8. */
export const ReceiptCard: React.FC<ReceiptCardProps> = ({ receipt, onClose }) => (
  <article
    data-testid={`receipt-card-${receipt.serial}`}
    style={{
      backgroundColor: '#ffffff',
      border: '2px solid #1e293b',
      borderRadius: '16px',
      padding: '16px',
      display: 'flex',
      flexDirection: 'column',
      gap: '8px',
    }}
  >
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
      <div>
        <div style={{ fontSize: '10px', fontWeight: 900, color: '#64748b', textTransform: 'uppercase' }}>
          Payment Receipt
        </div>
        <strong data-testid="receipt-serial" style={{ fontSize: '16px', color: '#111318' }}>
          {receipt.serial}
        </strong>
      </div>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          style={{ border: 'none', background: 'none', color: '#64748b', fontWeight: 800, cursor: 'pointer' }}
        >
          Close
        </button>
      )}
    </div>

    <dl
      style={{
        margin: 0,
        display: 'grid',
        gridTemplateColumns: '1fr 1fr',
        gap: '6px 10px',
        fontSize: '12px',
        color: '#1e293b',
      }}
    >
      <div><strong>Club:</strong> {receipt.clubName}</div>
      <div><strong>Coach:</strong> {receipt.coachName}</div>
      <div><strong>Student:</strong> {receipt.studentName}</div>
      <div><strong>Month:</strong> {receipt.month}</div>
      <div><strong>Amount:</strong> ₹{receipt.amountInr.toLocaleString('en-IN')}</div>
      <div><strong>Method:</strong> {receipt.method.toUpperCase()}</div>
      <div><strong>Paid date:</strong> {receipt.paidDate}</div>
      {receipt.upiRef && <div><strong>UPI ref:</strong> {receipt.upiRef}</div>}
    </dl>

    <div
      data-testid="receipt-disclaimer"
      style={{
        marginTop: '4px',
        padding: '8px 10px',
        borderRadius: '10px',
        backgroundColor: '#f8fafc',
        border: '1px solid #e2e8f0',
        fontSize: '11px',
        fontWeight: 700,
        color: '#475569',
      }}
    >
      {receipt.note || RECEIPT_DISCLAIMER}
    </div>

    <button
      type="button"
      data-testid={`receipt-print-${receipt.serial}`}
      onClick={() => {
        if (typeof window !== 'undefined' && typeof window.print === 'function') {
          window.print();
        }
      }}
      style={{
        minHeight: '38px',
        borderRadius: '10px',
        border: '1px solid #cbd5e1',
        backgroundColor: '#f8fafc',
        color: '#111318',
        fontSize: '12px',
        fontWeight: 800,
        cursor: 'pointer',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '6px',
      }}
    >
      <Printer size={14} /> Print / Save as PDF
    </button>
  </article>
);
