import React, { useEffect, useState } from 'react';
import { CheckCircle2, IndianRupee, MessageCircle } from 'lucide-react';
import type { FirestoreClubDoc, FirestoreClubMemberDoc } from '../../lib/firestoreStore';
import {
  ClubFeeDoc,
  ClubFeeSettingsDoc,
  ClubReceiptDoc,
  FeeBackend,
  PaymentMethod,
  buildFeeReminderWhatsAppUrl,
  clampDueDay,
  deriveClubCode,
  formatDueDateLabel,
  getDefaultFeeBackend,
  isValidUpiId,
} from '../../lib/pilotFees';
import { ReceiptCard } from './ReceiptModal';

interface CoachFeesPanelProps {
  club: FirestoreClubDoc;
  members: readonly FirestoreClubMemberDoc[];
  clubPageLink: string;
  backend?: FeeBackend;
  initialMonth?: string;
}

const inputStyle: React.CSSProperties = {
  width: '100%',
  minHeight: '36px',
  borderRadius: '10px',
  border: '1px solid #dce3ee',
  padding: '0 10px',
  fontSize: '12px',
  boxSizing: 'border-box',
};

/** Part 8: Coach UPI fee settings, monthly status list, WhatsApp reminder, Mark paid, and numbered receipts. */
export const CoachFeesPanel: React.FC<CoachFeesPanelProps> = ({
  club,
  members,
  clubPageLink,
  backend,
  initialMonth,
}) => {
  const store = backend ?? getDefaultFeeBackend();
  const [month, setMonth] = useState(initialMonth ?? new Date().toISOString().slice(0, 7));
  const [monthlyFeeInr, setMonthlyFeeInr] = useState(String(club.monthlyFeeInr || 1500));
  const [upiId, setUpiId] = useState('');
  const [payeeName, setPayeeName] = useState(club.coaches[0]?.name ?? club.name);
  const [dueDay, setDueDay] = useState('5');
  const [settingsSaved, setSettingsSaved] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [feesByUid, setFeesByUid] = useState<Record<string, ClubFeeDoc>>({});
  const [receipts, setReceipts] = useState<ClubReceiptDoc[]>([]);
  const [activeReceipt, setActiveReceipt] = useState<ClubReceiptDoc | null>(null);

  // Mark paid form state for a selected student
  const [markingStudent, setMarkingStudent] = useState<FirestoreClubMemberDoc | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [payMethod, setPayMethod] = useState<PaymentMethod>('upi');
  const [payUpiRef, setPayUpiRef] = useState('');

  const loadAll = async () => {
    const [settings, monthFees, clubReceipts] = await Promise.all([
      store.getFeeSettings(club.id),
      store.listMonthFees(club.id, month),
      store.listClubReceipts(club.id),
    ]);
    if (settings) {
      setMonthlyFeeInr(String(settings.monthlyFeeInr));
      setUpiId(settings.upiId);
      setPayeeName(settings.payeeName);
      setDueDay(String(settings.dueDay));
    }
    const map: Record<string, ClubFeeDoc> = {};
    for (const f of monthFees) map[f.uid] = f;
    setFeesByUid(map);
    setReceipts(clubReceipts);
  };

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [club.id, month]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSettingsSaved(null);
    if (!isValidUpiId(upiId)) {
      setErrorMsg('Enter a valid UPI ID (example: coach@okaxis).');
      return;
    }
    const payload: ClubFeeSettingsDoc = {
      monthlyFeeInr: Math.max(0, Math.round(Number(monthlyFeeInr) || 0)),
      upiId: upiId.trim(),
      payeeName: payeeName.trim() || club.name,
      dueDay: clampDueDay(Number(dueDay)),
    };
    await store.saveFeeSettings(club.id, payload);
    setSettingsSaved('Fee settings saved. Students pay directly to your UPI ID.');
  };

  const handleMarkPaidSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!markingStudent) return;
    setErrorMsg(null);
    const { fee, receipt } = await store.markPaidAndCreateReceipt({
      clubId: club.id,
      clubCode: deriveClubCode(club.name, club.clubCode),
      clubName: club.name,
      coachName: club.coaches[0]?.name ?? club.name,
      uid: markingStudent.uid,
      studentName: markingStudent.name || markingStudent.email,
      month,
      amountInr: Number(payAmount) || Number(monthlyFeeInr) || 0,
      paidDate: payDate,
      method: payMethod,
      upiRef: payUpiRef.trim() || null,
    });
    setFeesByUid((prev) => ({ ...prev, [fee.uid]: fee }));
    setReceipts((prev) => [receipt, ...prev]);
    setActiveReceipt(receipt);
    setMarkingStudent(null);
    setPayUpiRef('');
  };

  const dueDateLabel = formatDueDateLabel(month, Number(dueDay));
  const feeNum = Math.max(0, Math.round(Number(monthlyFeeInr) || 0));

  return (
    <section
      data-testid="coach-fees-panel"
      style={{
        backgroundColor: '#ffffff',
        border: '1px solid #eceff5',
        borderRadius: '18px',
        padding: '14px',
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <IndianRupee size={16} color="#2557ff" />
          <h3 style={{ margin: 0, fontSize: '14px', fontWeight: 900, color: '#111318' }}>
            Club Fees (Direct UPI)
          </h3>
        </div>
        <input
          type="month"
          value={month}
          aria-label="Fee month"
          data-testid="coach-fees-month-input"
          onChange={(e) => {
            if (e.target.value) setMonth(e.target.value);
          }}
          style={{ minHeight: '32px', borderRadius: '8px', border: '1px solid #cbd5e1', padding: '0 8px', fontSize: '12px' }}
        />
      </div>

      <p style={{ margin: 0, fontSize: '11px', color: '#475569' }}>
        Students pay your UPI ID directly. RoundOne never holds or moves money.
      </p>

      <form onSubmit={(e) => void handleSaveSettings(e)} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
        <input
          type="number"
          value={monthlyFeeInr}
          onChange={(e) => setMonthlyFeeInr(e.target.value)}
          placeholder="Monthly fee (₹)"
          aria-label="Monthly fee"
          data-testid="fee-settings-amount"
          style={inputStyle}
        />
        <input
          type="number"
          min={1}
          max={28}
          value={dueDay}
          onChange={(e) => setDueDay(e.target.value)}
          placeholder="Due day (1-28)"
          aria-label="Due day"
          data-testid="fee-settings-due-day"
          style={inputStyle}
        />
        <input
          type="text"
          value={upiId}
          onChange={(e) => setUpiId(e.target.value)}
          placeholder="Coach UPI ID (name@bank)"
          aria-label="Coach UPI ID"
          data-testid="fee-settings-upi"
          style={inputStyle}
        />
        <input
          type="text"
          value={payeeName}
          onChange={(e) => setPayeeName(e.target.value)}
          placeholder="Payee name"
          aria-label="Payee name"
          data-testid="fee-settings-payee"
          style={inputStyle}
        />
        <button
          type="submit"
          data-testid="fee-settings-save-btn"
          style={{
            gridColumn: '1 / -1',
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
          Save fee settings
        </button>
      </form>

      {errorMsg && (
        <div role="alert" data-testid="coach-fees-error" style={{ fontSize: '12px', fontWeight: 700, color: '#b91c1c' }}>
          {errorMsg}
        </div>
      )}
      {settingsSaved && (
        <div data-testid="coach-fees-saved" style={{ fontSize: '12px', fontWeight: 700, color: '#15803d', display: 'flex', alignItems: 'center', gap: '5px' }}>
          <CheckCircle2 size={14} /> {settingsSaved}
        </div>
      )}

      {/* Monthly students list */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {members.map((m) => {
          const fee = feesByUid[m.uid];
          const status = fee?.status ?? 'due';
          const statusLabel = status === 'paid' ? 'Paid' : status === 'student_paid' ? 'Student says paid' : 'Due';
          const reminderHref = buildFeeReminderWhatsAppUrl({
            studentName: m.name || m.email,
            clubName: club.name,
            amountInr: feeNum,
            dueDate: dueDateLabel,
            upiId: upiId || 'your-upi@bank',
            clubLink: clubPageLink,
          });
          const studentReceipt = fee?.receiptSerial
            ? receipts.find((r) => r.serial === fee.receiptSerial) ?? null
            : null;

          return (
            <div
              key={m.uid}
              data-testid={`coach-fee-row-${m.uid}`}
              style={{
                border: '1px solid #e2e8f0',
                borderRadius: '12px',
                padding: '10px',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
                backgroundColor: status === 'paid' ? '#f0fdf4' : status === 'student_paid' ? '#fffbeb' : '#f8fafc',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                <strong style={{ fontSize: '13px', color: '#111318' }}>{m.name || m.email}</strong>
                <span
                  data-testid={`coach-fee-status-${m.uid}`}
                  style={{
                    fontSize: '10px',
                    fontWeight: 900,
                    padding: '2px 8px',
                    borderRadius: '999px',
                    backgroundColor: status === 'paid' ? '#dcfce7' : status === 'student_paid' ? '#fef3c7' : '#e2e8f0',
                    color: status === 'paid' ? '#166534' : status === 'student_paid' ? '#92400e' : '#334155',
                  }}
                >
                  {statusLabel}
                </span>
              </div>

              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {status !== 'paid' && (
                  <>
                    <a
                      href={reminderHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-testid={`send-fee-reminder-${m.uid}`}
                      style={{
                        minHeight: '32px',
                        padding: '4px 10px',
                        borderRadius: '8px',
                        border: '1px solid #bbf7d0',
                        backgroundColor: '#f0fdf4',
                        color: '#15803d',
                        fontSize: '11px',
                        fontWeight: 800,
                        textDecoration: 'none',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                    >
                      <MessageCircle size={12} /> Send reminder
                    </a>
                    <button
                      type="button"
                      data-testid={`open-mark-paid-${m.uid}`}
                      onClick={() => {
                        setMarkingStudent(m);
                        setPayAmount(String(feeNum));
                      }}
                      style={{
                        minHeight: '32px',
                        padding: '4px 10px',
                        borderRadius: '8px',
                        border: 'none',
                        backgroundColor: '#2557ff',
                        color: '#ffffff',
                        fontSize: '11px',
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      Mark paid
                    </button>
                  </>
                )}
                {studentReceipt && (
                  <button
                    type="button"
                    data-testid={`view-receipt-${m.uid}`}
                    onClick={() => setActiveReceipt(studentReceipt)}
                    style={{
                      minHeight: '32px',
                      padding: '4px 10px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      backgroundColor: '#ffffff',
                      color: '#111318',
                      fontSize: '11px',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    Receipt {studentReceipt.serial}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Mark paid form */}
      {markingStudent && (
        <form
          onSubmit={(e) => void handleMarkPaidSubmit(e)}
          data-testid="mark-paid-form"
          style={{
            border: '1.5px solid #2557ff',
            borderRadius: '14px',
            padding: '12px',
            backgroundColor: '#f8fafc',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
          }}
        >
          <strong style={{ fontSize: '13px', color: '#111318' }}>
            Mark paid: {markingStudent.name || markingStudent.email} ({month})
          </strong>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            <input
              type="number"
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              placeholder="Amount (₹)"
              data-testid="mark-paid-amount"
              style={inputStyle}
            />
            <input
              type="date"
              value={payDate}
              onChange={(e) => setPayDate(e.target.value)}
              data-testid="mark-paid-date"
              style={inputStyle}
            />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            <select
              value={payMethod}
              onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
              data-testid="mark-paid-method"
              style={inputStyle}
            >
              <option value="upi">UPI</option>
              <option value="cash">Cash</option>
            </select>
            <input
              type="text"
              value={payUpiRef}
              onChange={(e) => setPayUpiRef(e.target.value)}
              placeholder="UPI ref (optional)"
              data-testid="mark-paid-ref"
              style={inputStyle}
            />
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="submit"
              data-testid="mark-paid-confirm-btn"
              style={{
                flex: 1,
                minHeight: '38px',
                borderRadius: '10px',
                border: 'none',
                backgroundColor: '#16a34a',
                color: '#ffffff',
                fontSize: '12px',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              Confirm & create receipt
            </button>
            <button
              type="button"
              onClick={() => setMarkingStudent(null)}
              style={{
                minHeight: '38px',
                padding: '0 12px',
                borderRadius: '10px',
                border: '1px solid #cbd5e1',
                backgroundColor: '#ffffff',
                color: '#334155',
                fontSize: '12px',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {activeReceipt && <ReceiptCard receipt={activeReceipt} onClose={() => setActiveReceipt(null)} />}
    </section>
  );
};
