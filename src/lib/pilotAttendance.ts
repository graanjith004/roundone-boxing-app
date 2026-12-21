/**
 * Part 7: One-tap attendance stored in:
 * - clubs/{clubId}/attendance/{YYYY-MM-DD} -> { date, present: { [uid]: true }, updatedAt }
 * - clubs/{clubId}/attendanceByStudent/{uid}_{YYYY-MM} -> { uid, clubId, month, days: { [date]: true }, updatedAt }
 */
import {
  Firestore,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getFirestoreDb } from './firebase';

export interface AttendanceDayDoc {
  date: string; // YYYY-MM-DD
  present: Record<string, true>;
  updatedAt: string;
}

export interface StudentMonthAttendanceDoc {
  uid: string;
  clubId: string;
  month: string; // YYYY-MM
  days: Record<string, true>;
  updatedAt: string;
}

export interface AttendanceBackend {
  getDay(clubId: string, date: string): Promise<AttendanceDayDoc | null>;
  listMonthDays(clubId: string, month: string): Promise<AttendanceDayDoc[]>;
  getStudentMonth(clubId: string, uid: string, month: string): Promise<StudentMonthAttendanceDoc | null>;
  togglePresent(
    clubId: string,
    date: string,
    uid: string,
    present: boolean,
    nowIso?: string,
  ): Promise<{ day: AttendanceDayDoc; studentMonth: StudentMonthAttendanceDoc }>;
}

export function getMonthKeyFromDate(date: string): string {
  return date.slice(0, 7);
}

export function countMonthAttendanceByStudent(days: readonly AttendanceDayDoc[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const d of days) {
    for (const [uid, val] of Object.entries(d.present ?? {})) {
      if (val) counts[uid] = (counts[uid] ?? 0) + 1;
    }
  }
  return counts;
}

export function formatStudentAttendanceLine(count: number, clubName: string): string {
  const label = count === 1 ? 'session' : 'sessions';
  return `${count} ${label} this month at ${clubName}`;
}

export function createMemoryAttendanceBackend(): AttendanceBackend {
  const days = new Map<string, AttendanceDayDoc>(); // `${clubId}:${date}`
  const byStudent = new Map<string, StudentMonthAttendanceDoc>(); // `${clubId}:${uid}_${month}`

  return {
    async getDay(clubId, date) {
      const d = days.get(`${clubId}:${date}`);
      return d ? { ...d, present: { ...d.present } } : null;
    },
    async listMonthDays(clubId, month) {
      const prefix = `${clubId}:${month}`;
      const out: AttendanceDayDoc[] = [];
      for (const [k, v] of days.entries()) {
        if (k.startsWith(prefix)) out.push({ ...v, present: { ...v.present } });
      }
      return out.sort((a, b) => a.date.localeCompare(b.date));
    },
    async getStudentMonth(clubId, uid, month) {
      const d = byStudent.get(`${clubId}:${uid}_${month}`);
      return d ? { ...d, days: { ...d.days } } : null;
    },
    async togglePresent(clubId, date, uid, present, nowIso = new Date().toISOString()) {
      const month = getMonthKeyFromDate(date);
      const dayKey = `${clubId}:${date}`;
      const existingDay = days.get(dayKey) ?? { date, present: {}, updatedAt: nowIso };
      const nextPresent: Record<string, true> = { ...existingDay.present };
      if (present) nextPresent[uid] = true;
      else delete nextPresent[uid];
      const nextDay: AttendanceDayDoc = { date, present: nextPresent, updatedAt: nowIso };
      days.set(dayKey, nextDay);

      const smKey = `${clubId}:${uid}_${month}`;
      const existingSm = byStudent.get(smKey) ?? { uid, clubId, month, days: {}, updatedAt: nowIso };
      const nextDays: Record<string, true> = { ...existingSm.days };
      if (present) nextDays[date] = true;
      else delete nextDays[date];
      const nextSm: StudentMonthAttendanceDoc = { uid, clubId, month, days: nextDays, updatedAt: nowIso };
      byStudent.set(smKey, nextSm);

      return { day: { ...nextDay, present: { ...nextDay.present } }, studentMonth: { ...nextSm, days: { ...nextSm.days } } };
    },
  };
}

export function createFirestoreAttendanceBackend(db: Firestore): AttendanceBackend {
  return {
    async getDay(clubId, date) {
      const snap = await getDoc(doc(db, 'clubs', clubId, 'attendance', date));
      return snap.exists() ? (snap.data() as AttendanceDayDoc) : null;
    },
    async listMonthDays(clubId, month) {
      const snap = await getDocs(
        query(
          collection(db, 'clubs', clubId, 'attendance'),
          where('date', '>=', `${month}-01`),
          where('date', '<=', `${month}-31`),
        ),
      );
      return snap.docs.map((d) => d.data() as AttendanceDayDoc);
    },
    async getStudentMonth(clubId, uid, month) {
      const snap = await getDoc(doc(db, 'clubs', clubId, 'attendanceByStudent', `${uid}_${month}`));
      return snap.exists() ? (snap.data() as StudentMonthAttendanceDoc) : null;
    },
    async togglePresent(clubId, date, uid, present, nowIso = new Date().toISOString()) {
      const month = getMonthKeyFromDate(date);
      const dayRef = doc(db, 'clubs', clubId, 'attendance', date);
      const smRef = doc(db, 'clubs', clubId, 'attendanceByStudent', `${uid}_${month}`);
      const [daySnap, smSnap] = await Promise.all([getDoc(dayRef), getDoc(smRef)]);
      const existingDay = daySnap.exists() ? (daySnap.data() as AttendanceDayDoc) : { date, present: {}, updatedAt: nowIso };
      const existingSm = smSnap.exists()
        ? (smSnap.data() as StudentMonthAttendanceDoc)
        : { uid, clubId, month, days: {}, updatedAt: nowIso };

      const nextPresent: Record<string, true> = { ...(existingDay.present ?? {}) };
      if (present) nextPresent[uid] = true;
      else delete nextPresent[uid];
      const nextDay: AttendanceDayDoc = { date, present: nextPresent, updatedAt: nowIso };

      const nextDays: Record<string, true> = { ...(existingSm.days ?? {}) };
      if (present) nextDays[date] = true;
      else delete nextDays[date];
      const nextSm: StudentMonthAttendanceDoc = { uid, clubId, month, days: nextDays, updatedAt: nowIso };

      const batch = writeBatch(db);
      batch.set(dayRef, nextDay);
      batch.set(smRef, nextSm);
      await batch.commit();
      return { day: nextDay, studentMonth: nextSm };
    },
  };
}

let sharedMemoryAttendance: AttendanceBackend | null = null;
export function getDefaultAttendanceBackend(): AttendanceBackend {
  const db = getFirestoreDb();
  if (db) return createFirestoreAttendanceBackend(db);
  if (!sharedMemoryAttendance) sharedMemoryAttendance = createMemoryAttendanceBackend();
  return sharedMemoryAttendance;
}
