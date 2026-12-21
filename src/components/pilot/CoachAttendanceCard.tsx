import React, { useEffect, useState } from 'react';
import { CalendarCheck, Check } from 'lucide-react';
import type { FirestoreClubMemberDoc } from '../../lib/firestoreStore';
import {
  AttendanceBackend,
  AttendanceDayDoc,
  countMonthAttendanceByStudent,
  getDefaultAttendanceBackend,
  getMonthKeyFromDate,
} from '../../lib/pilotAttendance';

interface CoachAttendanceCardProps {
  clubId: string;
  members: readonly FirestoreClubMemberDoc[];
  backend?: AttendanceBackend;
  initialDate?: string;
}

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Part 7: One-tap Today attendance with date picker and monthly totals per student. */
export const CoachAttendanceCard: React.FC<CoachAttendanceCardProps> = ({
  clubId,
  members,
  backend,
  initialDate,
}) => {
  const store = backend ?? getDefaultAttendanceBackend();
  const [selectedDate, setSelectedDate] = useState<string>(initialDate ?? todayIsoDate());
  const [dayDoc, setDayDoc] = useState<AttendanceDayDoc | null>(null);
  const [monthTotals, setMonthTotals] = useState<Record<string, number>>({});
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const seqRef = React.useRef(0);

  const month = getMonthKeyFromDate(selectedDate);

  const reload = async () => {
    const seq = ++seqRef.current;
    const [d, allDays] = await Promise.all([
      store.getDay(clubId, selectedDate),
      store.listMonthDays(clubId, month),
    ]);
    if (seq !== seqRef.current) return;
    setDayDoc(d);
    setMonthTotals(countMonthAttendanceByStudent(allDays));
  };

  useEffect(() => {
    void reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clubId, selectedDate]);

  const handleToggle = async (uid: string) => {
    setBusyUid(uid);
    const seq = ++seqRef.current;
    try {
      const currentlyPresent = Boolean(dayDoc?.present?.[uid]);
      const { day } = await store.togglePresent(clubId, selectedDate, uid, !currentlyPresent);
      if (seq !== seqRef.current) return;
      setDayDoc(day);
      const allDays = await store.listMonthDays(clubId, month);
      if (seq !== seqRef.current) return;
      setMonthTotals(countMonthAttendanceByStudent(allDays));
    } finally {
      setBusyUid(null);
    }
  };

  return (
    <section
      data-testid="coach-attendance-card"
      style={{
        backgroundColor: '#ffffff',
        border: '1px solid #eceff5',
        borderRadius: '18px',
        padding: '14px',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <CalendarCheck size={16} color="#2557ff" />
          <h3 style={{ margin: 0, fontSize: '14px', fontWeight: 900, color: '#111318' }}>
            Attendance · {selectedDate === todayIsoDate() ? 'Today' : selectedDate}
          </h3>
        </div>
        <input
          type="date"
          value={selectedDate}
          aria-label="Attendance date"
          data-testid="attendance-date-picker"
          onChange={(e) => {
            if (e.target.value) setSelectedDate(e.target.value);
          }}
          style={{
            minHeight: '32px',
            borderRadius: '8px',
            border: '1px solid #cbd5e1',
            padding: '0 8px',
            fontSize: '12px',
            fontWeight: 700,
          }}
        />
      </div>

      {members.length === 0 ? (
        <div style={{ fontSize: '12px', color: '#64748b' }}>No students in this club yet.</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {members.map((m) => {
            const isPresent = Boolean(dayDoc?.present?.[m.uid]);
            const monthly = monthTotals[m.uid] ?? 0;
            return (
              <div
                key={m.uid}
                data-testid={`attendance-row-${m.uid}`}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '10px',
                  padding: '10px',
                  borderRadius: '12px',
                  border: '1px solid #e2e8f0',
                  backgroundColor: isPresent ? '#f0fdf4' : '#f8fafc',
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 }}>
                  <strong style={{ fontSize: '13px', color: '#111318' }}>{m.name || m.email}</strong>
                  <span style={{ fontSize: '11px', color: '#475569' }}>
                    {m.ageGroup === 'under18' ? 'Under 18' : '18+'} &bull; Joined{' '}
                    {m.joinedAt ? m.joinedAt.slice(0, 10) : '—'} &bull; Last training:{' '}
                    {m.lastSessionDate ?? 'None'}
                  </span>
                  <span data-testid={`attendance-meta-${m.uid}`} style={{ fontSize: '11px', color: '#334155', fontWeight: 700 }}>
                    Attendance this month: {monthly} &bull; AI progress:{' '}
                    {m.coachShareConsent ? 'shared' : 'not shared'}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={busyUid === m.uid}
                  data-testid={`attendance-toggle-${m.uid}`}
                  onClick={() => void handleToggle(m.uid)}
                  style={{
                    minHeight: '36px',
                    padding: '4px 12px',
                    borderRadius: '10px',
                    border: isPresent ? 'none' : '1px solid #cbd5e1',
                    backgroundColor: isPresent ? '#16a34a' : '#ffffff',
                    color: isPresent ? '#ffffff' : '#111318',
                    fontSize: '12px',
                    fontWeight: 800,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {isPresent && <Check size={14} />}
                  {isPresent ? 'Present' : 'Mark present'}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
