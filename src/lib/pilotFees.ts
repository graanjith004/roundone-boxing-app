/**
 * Part 8: UPI fee reminder, Mark paid, and numbered receipts.
 * Pilot rule: RoundOne NEVER handles, holds, or moves money. No card, bank account, or PAN fields.
 */
import {
  Firestore,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  setDoc,
  where,
} from 'firebase/firestore';
import { getFirestoreDb } from './firebase';

export const RECEIPT_DISCLAIMER = 'Paid directly to the coach. RoundOne did not handle this payment.';

export interface ClubFeeSettingsDoc {
  monthlyFeeInr: number;
  upiId: string;
  payeeName: string;
  dueDay: number; // 1..28
  updatedAt?: string;
}

export type FeeStatus = 'due' | 'student_paid' | 'paid';
export type PaymentMethod = 'upi' | 'cash';

export interface ClubFeeDoc {
  id: string; // `${YYYY-MM}_${uid}`
  uid: string;
  clubId: string;
  month: string; // YYYY-MM
  amountInr: number;
  status: FeeStatus;
  studentSaidPaidAt?: string | null;
  paidAt?: string | null;
  paidDate?: string | null;
  method?: PaymentMethod | null;
  upiRef?: string | null;
  receiptSerial?: string | null;
  updatedAt: string;
}

export interface ClubReceiptDoc {
  serial: string; // <CLUBCODE>-<YYYY>-<0001>
  number: number;
  clubId: string;
  clubName: string;
  coachName: string;
  uid: string;
  studentName: string;
  month: string;
  amountInr: number;
  method: PaymentMethod;
  upiRef: string | null;
  paidDate: string;
  createdAt: string;
  note: string;
}

export interface MarkPaidInput {
  clubId: string;
  clubCode: string;
  clubName: string;
  coachName: string;
  uid: string;
  studentName: string;
  month: string;
  amountInr: number;
  paidDate: string;
  method: PaymentMethod;
  upiRef?: string | null;
}

export interface FeeBackend {
  getFeeSettings(clubId: string): Promise<ClubFeeSettingsDoc | null>;
  saveFeeSettings(clubId: string, settings: ClubFeeSettingsDoc): Promise<void>;
  listMonthFees(clubId: string, month: string): Promise<ClubFeeDoc[]>;
  getStudentFee(clubId: string, month: string, uid: string): Promise<ClubFeeDoc | null>;
  markStudentSaidPaid(clubId: string, month: string, uid: string, amountInr: number, nowIso?: string): Promise<ClubFeeDoc>;
  markPaidAndCreateReceipt(input: MarkPaidInput, nowIso?: string): Promise<{ fee: ClubFeeDoc; receipt: ClubReceiptDoc }>;
  listClubReceipts(clubId: string): Promise<ClubReceiptDoc[]>;
  listStudentReceipts(clubId: string, uid: string): Promise<ClubReceiptDoc[]>;
}

/** Validates a UPI ID in name@bank format (no spaces, valid handle & PSP). */
export function isValidUpiId(raw: string | null | undefined): boolean {
  const s = (raw ?? '').trim();
  return /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z]{2,32}$/.test(s);
}

export function clampDueDay(day: number): number {
  if (!Number.isFinite(day)) return 5;
  return Math.min(28, Math.max(1, Math.round(day)));
}

/** Derives a 3–6 letter uppercase club code for receipt serials (e.g. "Limitless Boxing" -> "LBX" or "LIMITL"). */
export function deriveClubCode(clubName: string, savedCode?: string | null): string {
  const cleanSaved = (savedCode ?? '').replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 6);
  if (cleanSaved.length >= 3) return cleanSaved;
  const words = clubName
    .replace(/[^A-Za-z\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const initials = words.map((w) => w[0]?.toUpperCase() ?? '').join('');
  if (initials.length >= 3) return initials.slice(0, 6);
  const letters = clubName.replace(/[^A-Za-z]/g, '').toUpperCase();
  return (letters.slice(0, 4) || 'CLUB').padEnd(3, 'X');
}

export function formatReceiptSerial(clubCode: string, year: number | string, counterNumber: number): string {
  const code = deriveClubCode(clubCode, clubCode);
  const yyyy = String(year).slice(0, 4);
  const padded = String(Math.max(1, Math.floor(counterNumber))).padStart(4, '0');
  return `${code}-${yyyy}-${padded}`;
}

/** Builds a standard NPCI UPI deep link (`upi://pay?...`). */
export function buildUpiPayLink(params: {
  upiId: string;
  payeeName: string;
  amountInr: number;
  clubName: string;
  month: string;
}): string {
  const pa = encodeURIComponent(params.upiId.trim());
  const pn = encodeURIComponent(params.payeeName.trim() || params.clubName.trim());
  const am = encodeURIComponent(String(Math.max(1, Math.round(params.amountInr))));
  const tn = encodeURIComponent(`${params.clubName.trim()} fee ${params.month}`.slice(0, 60));
  return `upi://pay?pa=${pa}&pn=${pn}&am=${am}&cu=INR&tn=${tn}`;
}

export function formatDueDateLabel(month: string, dueDay: number): string {
  const day = String(clampDueDay(dueDay)).padStart(2, '0');
  return `${month}-${day}`;
}

/** Builds a bilingual (English + Tamil) WhatsApp fee reminder URL. */
export function buildFeeReminderWhatsAppUrl(params: {
  phone?: string | null;
  studentName: string;
  clubName: string;
  amountInr: number;
  dueDate: string;
  upiId: string;
  clubLink: string;
}): string {
  const en = `Hi ${params.studentName}, monthly fee for ${params.clubName} is ₹${params.amountInr}, due ${params.dueDate}. Pay directly to UPI: ${params.upiId}. Club page: ${params.clubLink}`;
  const ta = `வணக்கம் ${params.studentName}, ${params.clubName} மாதாந்திர கட்டணம் ₹${params.amountInr} (கடைசி தேதி ${params.dueDate}). UPI மூலம் நேரடியாக செலுத்தவும்: ${params.upiId}`;
  const text = `${en}\n\n${ta}`;
  const digits = (params.phone ?? '').replace(/\D/g, '');
  if (digits.length >= 10) {
    const normalized = digits.length === 10 ? `91${digits}` : digits;
    return `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`;
  }
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function createMemoryFeeBackend(): FeeBackend {
  const settings = new Map<string, ClubFeeSettingsDoc>();
  const fees = new Map<string, ClubFeeDoc>(); // `${clubId}:${month}_${uid}`
  const counters = new Map<string, number>(); // clubId -> count
  const receipts = new Map<string, ClubReceiptDoc[]>(); // clubId -> receipts

  return {
    async getFeeSettings(clubId) {
      const s = settings.get(clubId);
      return s ? { ...s } : null;
    },
    async saveFeeSettings(clubId, s) {
      if (!isValidUpiId(s.upiId)) {
        throw new Error('Enter a valid UPI ID (example: coachname@upi).');
      }
      settings.set(clubId, {
        monthlyFeeInr: Math.max(0, Math.round(s.monthlyFeeInr)),
        upiId: s.upiId.trim(),
        payeeName: s.payeeName.trim(),
        dueDay: clampDueDay(s.dueDay),
        updatedAt: new Date().toISOString(),
      });
    },
    async listMonthFees(clubId, month) {
      const prefix = `${clubId}:${month}_`;
      const out: ClubFeeDoc[] = [];
      for (const [k, v] of fees.entries()) {
        if (k.startsWith(prefix)) out.push({ ...v });
      }
      return out;
    },
    async getStudentFee(clubId, month, uid) {
      const f = fees.get(`${clubId}:${month}_${uid}`);
      return f ? { ...f } : null;
    },
    async markStudentSaidPaid(clubId, month, uid, amountInr, nowIso = new Date().toISOString()) {
      const id = `${month}_${uid}`;
      const existing = fees.get(`${clubId}:${id}`);
      if (existing?.status === 'paid') return { ...existing };
      const next: ClubFeeDoc = {
        id,
        uid,
        clubId,
        month,
        amountInr: Math.max(0, Math.round(amountInr)),
        status: 'student_paid',
        studentSaidPaidAt: nowIso,
        paidAt: existing?.paidAt ?? null,
        paidDate: existing?.paidDate ?? null,
        method: existing?.method ?? null,
        upiRef: existing?.upiRef ?? null,
        receiptSerial: existing?.receiptSerial ?? null,
        updatedAt: nowIso,
      };
      fees.set(`${clubId}:${id}`, next);
      return { ...next };
    },
    async markPaidAndCreateReceipt(input, nowIso = new Date().toISOString()) {
      const nextNum = (counters.get(input.clubId) ?? 0) + 1;
      counters.set(input.clubId, nextNum);
      const year = input.paidDate.slice(0, 4) || nowIso.slice(0, 4);
      const serial = formatReceiptSerial(input.clubCode, year, nextNum);
      const receipt: ClubReceiptDoc = {
        serial,
        number: nextNum,
        clubId: input.clubId,
        clubName: input.clubName,
        coachName: input.coachName,
        uid: input.uid,
        studentName: input.studentName,
        month: input.month,
        amountInr: Math.max(0, Math.round(input.amountInr)),
        method: input.method,
        upiRef: input.upiRef?.trim() || null,
        paidDate: input.paidDate,
        createdAt: nowIso,
        note: RECEIPT_DISCLAIMER,
      };
      const list = receipts.get(input.clubId) ?? [];
      list.push(receipt);
      receipts.set(input.clubId, list);

      const id = `${input.month}_${input.uid}`;
      const existing = fees.get(`${input.clubId}:${id}`);
      const fee: ClubFeeDoc = {
        id,
        uid: input.uid,
        clubId: input.clubId,
        month: input.month,
        amountInr: receipt.amountInr,
        status: 'paid',
        studentSaidPaidAt: existing?.studentSaidPaidAt ?? null,
        paidAt: nowIso,
        paidDate: input.paidDate,
        method: input.method,
        upiRef: receipt.upiRef,
        receiptSerial: serial,
        updatedAt: nowIso,
      };
      fees.set(`${input.clubId}:${id}`, fee);
      return { fee: { ...fee }, receipt: { ...receipt } };
    },
    async listClubReceipts(clubId) {
      return [...(receipts.get(clubId) ?? [])].sort((a, b) => b.number - a.number);
    },
    async listStudentReceipts(clubId, uid) {
      return [...(receipts.get(clubId) ?? [])]
        .filter((r) => r.uid === uid)
        .sort((a, b) => b.number - a.number);
    },
  };
}

export function createFirestoreFeeBackend(db: Firestore): FeeBackend {
  return {
    async getFeeSettings(clubId) {
      const snap = await getDoc(doc(db, 'clubs', clubId, 'settings', 'fees'));
      return snap.exists() ? (snap.data() as ClubFeeSettingsDoc) : null;
    },
    async saveFeeSettings(clubId, s) {
      if (!isValidUpiId(s.upiId)) {
        throw new Error('Enter a valid UPI ID (example: coachname@upi).');
      }
      await setDoc(doc(db, 'clubs', clubId, 'settings', 'fees'), {
        monthlyFeeInr: Math.max(0, Math.round(s.monthlyFeeInr)),
        upiId: s.upiId.trim(),
        payeeName: s.payeeName.trim(),
        dueDay: clampDueDay(s.dueDay),
        updatedAt: new Date().toISOString(),
      });
    },
    async listMonthFees(clubId, month) {
      const snap = await getDocs(
        query(collection(db, 'clubs', clubId, 'fees'), where('month', '==', month)),
      );
      return snap.docs.map((d) => d.data() as ClubFeeDoc);
    },
    async getStudentFee(clubId, month, uid) {
      const snap = await getDoc(doc(db, 'clubs', clubId, 'fees', `${month}_${uid}`));
      return snap.exists() ? (snap.data() as ClubFeeDoc) : null;
    },
    async markStudentSaidPaid(clubId, month, uid, amountInr, nowIso = new Date().toISOString()) {
      const id = `${month}_${uid}`;
      const ref = doc(db, 'clubs', clubId, 'fees', id);
      const snap = await getDoc(ref);
      const existing = snap.exists() ? (snap.data() as ClubFeeDoc) : null;
      if (existing?.status === 'paid') return existing;
      const next: ClubFeeDoc = {
        id,
        uid,
        clubId,
        month,
        amountInr: Math.max(0, Math.round(amountInr)),
        status: 'student_paid',
        studentSaidPaidAt: nowIso,
        paidAt: null,
        paidDate: null,
        method: null,
        upiRef: null,
        receiptSerial: null,
        updatedAt: nowIso,
      };
      await setDoc(ref, next, { merge: true });
      return next;
    },
    async markPaidAndCreateReceipt(input, nowIso = new Date().toISOString()) {
      const counterRef = doc(db, 'clubs', input.clubId, 'counters', 'receipts');
      const feeId = `${input.month}_${input.uid}`;
      const feeRef = doc(db, 'clubs', input.clubId, 'fees', feeId);

      return runTransaction(db, async (tx) => {
        const counterSnap = await tx.get(counterRef);
        const prev = counterSnap.exists() ? Number(counterSnap.data()?.count ?? 0) : 0;
        const nextNum = prev + 1;
        const year = input.paidDate.slice(0, 4) || nowIso.slice(0, 4);
        const serial = formatReceiptSerial(input.clubCode, year, nextNum);

        const receipt: ClubReceiptDoc = {
          serial,
          number: nextNum,
          clubId: input.clubId,
          clubName: input.clubName,
          coachName: input.coachName,
          uid: input.uid,
          studentName: input.studentName,
          month: input.month,
          amountInr: Math.max(0, Math.round(input.amountInr)),
          method: input.method,
          upiRef: input.upiRef?.trim() || null,
          paidDate: input.paidDate,
          createdAt: nowIso,
          note: RECEIPT_DISCLAIMER,
        };
        const fee: ClubFeeDoc = {
          id: feeId,
          uid: input.uid,
          clubId: input.clubId,
          month: input.month,
          amountInr: receipt.amountInr,
          status: 'paid',
          paidAt: nowIso,
          paidDate: input.paidDate,
          method: input.method,
          upiRef: receipt.upiRef,
          receiptSerial: serial,
          updatedAt: nowIso,
        };

        tx.set(counterRef, { count: nextNum, updatedAt: nowIso });
        tx.set(doc(db, 'clubs', input.clubId, 'receipts', serial), receipt);
        tx.set(feeRef, fee, { merge: true });
        return { fee, receipt };
      });
    },
    async listClubReceipts(clubId) {
      const snap = await getDocs(collection(db, 'clubs', clubId, 'receipts'));
      return snap.docs.map((d) => d.data() as ClubReceiptDoc).sort((a, b) => b.number - a.number);
    },
    async listStudentReceipts(clubId, uid) {
      const snap = await getDocs(
        query(collection(db, 'clubs', clubId, 'receipts'), where('uid', '==', uid)),
      );
      return snap.docs.map((d) => d.data() as ClubReceiptDoc).sort((a, b) => b.number - a.number);
    },
  };
}

let sharedMemoryFees: FeeBackend | null = null;
export function getDefaultFeeBackend(): FeeBackend {
  const db = getFirestoreDb();
  if (db) return createFirestoreFeeBackend(db);
  if (!sharedMemoryFees) sharedMemoryFees = createMemoryFeeBackend();
  return sharedMemoryFees;
}
