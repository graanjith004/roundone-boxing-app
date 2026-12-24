import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  KeyRound,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserMinus,
  Users,
} from 'lucide-react';
import { LIMITLESS_BOXING_CLUB_ID } from '../data/clubs';
import {
  FirestoreClaimCodeDoc,
  FirestoreClubDoc,
  FirestoreClubMemberDoc,
  FirestoreUserDoc,
  FirestoreWorkoutDoc,
  StoreBackend,
  addLimitlessOwnerEmailAsAdmin,
  approvePilotClubAsAdmin,
  createClubClaimCodeAsAdmin,
  disableClub,
  enableClub,
  getDefaultStoreBackend,
  markUserProActiveAsAdmin,
  rejectPilotClubAsAdmin,
  removeLimitlessOwnerEmailAsAdmin,
  removeStudentFromClubAsCoach,
  seedLimitlessBoxingClubAsAdmin,
  setClubVerifiedAsAdmin,
} from '../lib/firestoreStore';
import { PILOT_MAX_CLUBS } from '../config/pilot';
import { countApprovedPilotClubs, isClubVerified } from '../lib/pilotClubs';
import { VerifiedBadge } from '../components/pilot/VerifiedBadge';
import { ProBillingDoc } from '../lib/billing';
import { formatShortUtcDate } from '../lib/clubInvites';
import { addDaysToDateKey, toLocalDateKey } from '../lib/activity';
import { UsageDayDoc, createEmptyHoursArray, roundUsageMinutes } from '../lib/usageTimer';
import { AdminCoachVerificationPanel } from '../components/marketplace/AdminCoachVerificationPanel';
import {
  CoachCertificateDoc,
  CoachProfileStore,
  createFirestoreCoachProfileStore,
} from '../lib/coachProfile';
import type { CoachTrustBadgeId } from '../config/marketplace';
import { isFirebaseConfigured } from '../lib/firebase';

export interface UsageWindowStats {
  activePlayers: number;
  totalMinutes: number;
  avgMinutesPerPlayer: number;
  workoutsFinished: number;
  minutesByHour: number[];
}

export interface TopPlayerUsageRow {
  uid: string;
  name: string;
  minutesThisWeek: number;
  lastOpenAt: string | null;
  workoutsThisWeek: number;
}

export interface AdminUsageSummary {
  today: UsageWindowStats;
  last7Days: UsageWindowStats;
  topPlayers: TopPlayerUsageRow[];
}

export function buildAdminUsageSummary(
  usageDays: ReadonlyArray<UsageDayDoc>,
  workouts: ReadonlyArray<FirestoreWorkoutDoc>,
  users: ReadonlyArray<FirestoreUserDoc>,
  now: Date = new Date(),
): AdminUsageSummary {
  const todayKey = toLocalDateKey(now);
  const weekStartKey = addDaysToDateKey(todayKey, -6);

  const userNameByUid = new Map<string, string>();
  for (const u of users) {
    const label = u.name?.trim() || u.email?.trim() || u.uid;
    userNameByUid.set(u.uid, label);
  }

  const todayPlayers = new Set<string>();
  const weekPlayers = new Set<string>();
  let todayMinutes = 0;
  let weekMinutes = 0;
  const todayHours = createEmptyHoursArray();
  const weekHours = createEmptyHoursArray();

  const playerMap = new Map<
    string,
    { minutesThisWeek: number; lastOpenAt: string | null; workoutsThisWeek: number }
  >();

  const ensurePlayer = (uid: string) => {
    let row = playerMap.get(uid);
    if (!row) {
      row = { minutesThisWeek: 0, lastOpenAt: null, workoutsThisWeek: 0 };
      playerMap.set(uid, row);
    }
    return row;
  };

  for (const day of usageDays) {
    if (!day.date || day.date > todayKey || day.date < weekStartKey) continue;
    const mins = typeof day.activeMinutes === 'number' && Number.isFinite(day.activeMinutes) ? day.activeMinutes : 0;
    const hours = Array.isArray(day.minutesByHour) && day.minutesByHour.length === 24
      ? day.minutesByHour
      : createEmptyHoursArray();

    weekPlayers.add(day.uid);
    weekMinutes += mins;
    for (let h = 0; h < 24; h += 1) {
      weekHours[h] = roundUsageMinutes(weekHours[h] + (hours[h] ?? 0));
    }

    const pRow = ensurePlayer(day.uid);
    pRow.minutesThisWeek = roundUsageMinutes(pRow.minutesThisWeek + mins);
    const latestVisitOpen =
      Array.isArray(day.visits) && day.visits.length > 0
        ? day.visits[day.visits.length - 1]?.enteredAt
        : null;
    const candidateOpen = latestVisitOpen || day.firstOpenAt || day.lastExitAt || null;
    if (candidateOpen && (!pRow.lastOpenAt || candidateOpen > pRow.lastOpenAt)) {
      pRow.lastOpenAt = candidateOpen;
    }

    if (day.date === todayKey) {
      todayPlayers.add(day.uid);
      todayMinutes += mins;
      for (let h = 0; h < 24; h += 1) {
        todayHours[h] = roundUsageMinutes(todayHours[h] + (hours[h] ?? 0));
      }
    }
  }

  let todayWorkouts = 0;
  let weekWorkouts = 0;
  for (const w of workouts) {
    if (!w.date || w.date > todayKey || w.date < weekStartKey) continue;
    weekWorkouts += 1;
    if (w.date === todayKey) {
      todayWorkouts += 1;
    }
    if (w.uid) {
      const pRow = ensurePlayer(w.uid);
      pRow.workoutsThisWeek += 1;
    }
  }

  const topPlayers: TopPlayerUsageRow[] = Array.from(playerMap.entries())
    .map(([uid, stats]) => ({
      uid,
      name: userNameByUid.get(uid) ?? uid,
      minutesThisWeek: roundUsageMinutes(stats.minutesThisWeek),
      lastOpenAt: stats.lastOpenAt,
      workoutsThisWeek: stats.workoutsThisWeek,
    }))
    .sort((a, b) => {
      if (b.minutesThisWeek !== a.minutesThisWeek) return b.minutesThisWeek - a.minutesThisWeek;
      return b.workoutsThisWeek - a.workoutsThisWeek;
    })
    .slice(0, 20);

  return {
    today: {
      activePlayers: todayPlayers.size,
      totalMinutes: roundUsageMinutes(todayMinutes),
      avgMinutesPerPlayer:
        todayPlayers.size > 0 ? roundUsageMinutes(todayMinutes / todayPlayers.size) : 0,
      workoutsFinished: todayWorkouts,
      minutesByHour: todayHours,
    },
    last7Days: {
      activePlayers: weekPlayers.size,
      totalMinutes: roundUsageMinutes(weekMinutes),
      avgMinutesPerPlayer:
        weekPlayers.size > 0 ? roundUsageMinutes(weekMinutes / weekPlayers.size) : 0,
      workoutsFinished: weekWorkouts,
      minutesByHour: weekHours,
    },
    topPlayers,
  };
}

function formatLastOpenTime(iso: string | null): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export interface AdminScreenProps {
  user: FirestoreUserDoc;
  isAdmin: boolean;
  backend?: StoreBackend;
  coachProfileStore?: CoachProfileStore;
  initialClubs?: FirestoreClubDoc[];
  onClubsChanged?: () => void;
  onClose?: () => void;
}

export const AdminScreen: React.FC<AdminScreenProps> = ({
  user,
  isAdmin,
  backend,
  coachProfileStore,
  initialClubs,
  onClubsChanged,
  onClose,
}) => {
  const storeBackend = backend ?? getDefaultStoreBackend();
  const [clubs, setClubs] = useState<FirestoreClubDoc[]>(() => initialClubs ?? []);
  const [coachCerts, setCoachCerts] = useState<CoachCertificateDoc[]>([]);
  const [coachBadgesByUid, setCoachBadgesByUid] = useState<Record<string, CoachTrustBadgeId[]>>({});

  useEffect(() => {
    if (!isAdmin) return;
    const store = coachProfileStore ?? (isFirebaseConfigured() ? createFirestoreCoachProfileStore() : null);
    if (!store) return;
    void store
      .listAllCertificates()
      .then((list) => setCoachCerts(list))
      .catch(() => undefined);
  }, [coachProfileStore, isAdmin]);
  const [loading, setLoading] = useState<boolean>(!initialClubs);
  const [reasonByClub, setReasonByClub] = useState<Record<string, string>>({});
  const [expandedClubId, setExpandedClubId] = useState<string | null>(null);
  const [membersByClub, setMembersByClub] = useState<Record<string, FirestoreClubMemberDoc[]>>({});
  const [pendingRemove, setPendingRemove] = useState<{
    clubId: string;
    uid: string;
    name: string;
    email: string;
  } | null>(null);
  const [limitlessOwnerInput, setLimitlessOwnerInput] = useState('');
  const [latestClaimByClub, setLatestClaimByClub] = useState<
    Record<string, FirestoreClaimCodeDoc>
  >({});
  const [toast, setToast] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [usageSummary, setUsageSummary] = useState<AdminUsageSummary | null>(null);
  const [usageLoading, setUsageLoading] = useState<boolean>(true);
  const [usageChartWindow, setUsageChartWindow] = useState<'today' | 'last7Days'>('last7Days');
  const [allProBillings, setAllProBillings] = useState<ProBillingDoc[]>([]);

  const loadAllClubs = async () => {
    try {
      setLoading(true);
      const list = await storeBackend.listAllClubs();
      setClubs(list);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not load clubs.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isAdmin) return;
    if (!initialClubs) {
      void loadAllClubs();
    }
    let cancelled = false;
    setUsageLoading(true);
    void Promise.all([
      storeBackend.listAllUsageDays().catch(() => []),
      storeBackend.listAllWorkouts().catch(() => []),
      storeBackend.listAllUsers().catch(() => []),
      storeBackend.listAllProBilling ? storeBackend.listAllProBilling().catch(() => []) : Promise.resolve([]),
    ])
      .then(([days, workouts, allUsers, proBillings]) => {
        if (cancelled) return;
        setUsageSummary(buildAdminUsageSummary(days, workouts, allUsers));
        setAllProBillings(proBillings);
      })
      .finally(() => {
        if (!cancelled) setUsageLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isAdmin, user.uid]);

  if (!isAdmin) {
    return (
      <div
        data-testid="admin-access-denied"
        style={{ padding: '24px 18px 144px 18px', maxWidth: '480px', margin: '0 auto' }}
      >
        <div
          style={{
            backgroundColor: '#ffffff',
            border: '1px solid #fecaca',
            borderRadius: '20px',
            padding: '22px',
            textAlign: 'center',
          }}
        >
          <ShieldAlert size={28} color="#dc2626" style={{ marginBottom: '8px' }} />
          <h1 style={{ margin: '0 0 6px 0', fontSize: '18px', fontWeight: 900, color: '#111318' }}>
            Admin Access Required
          </h1>
          <p style={{ margin: 0, fontSize: '13px', color: '#64748b' }}>
            Only active RoundOne admins can view or manage club status.
          </p>
        </div>
      </div>
    );
  }

  const limitlessClub = clubs.find((c) => c.id === LIMITLESS_BOXING_CLUB_ID) ?? null;

  const upsertClubInState = (updated: FirestoreClubDoc) => {
    setClubs((prev) => {
      const exists = prev.some((c) => c.id === updated.id);
      return exists ? prev.map((c) => (c.id === updated.id ? updated : c)) : [updated, ...prev];
    });
  };

  const handleSeedLimitless = async () => {
    setErrorMsg(null);
    setToast(null);
    try {
      const seeded = await seedLimitlessBoxingClubAsAdmin(user, storeBackend);
      upsertClubInState(seeded);
      setToast('Seeded Limitless Boxing in Firestore.');
      onClubsChanged?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not seed Limitless Boxing.');
    }
  };

  const handleAddLimitlessOwner = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setToast(null);
    try {
      const updated = await addLimitlessOwnerEmailAsAdmin(user, limitlessOwnerInput, storeBackend);
      upsertClubInState(updated);
      setLimitlessOwnerInput('');
      setToast(`Added Limitless owner email.`);
      onClubsChanged?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not add Limitless owner email.');
    }
  };

  const handleRemoveLimitlessOwner = async (email: string) => {
    setErrorMsg(null);
    setToast(null);
    try {
      const updated = await removeLimitlessOwnerEmailAsAdmin(user, email, storeBackend);
      upsertClubInState(updated);
      setToast(`Removed ${email} from Limitless owners.`);
      onClubsChanged?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not remove Limitless owner email.');
    }
  };

  const handleCreateClaimCode = async (club: FirestoreClubDoc) => {
    setErrorMsg(null);
    setToast(null);
    try {
      const claim = await createClubClaimCodeAsAdmin(user, club.id, storeBackend);
      setLatestClaimByClub((prev) => ({ ...prev, [club.id]: claim }));
      setToast(`Created one-time claim code for ${club.name} (valid 14 days).`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not create claim code.');
    }
  };

  const handleDisable = async (club: FirestoreClubDoc) => {
    setErrorMsg(null);
    setToast(null);
    try {
      const updated = await disableClub(
        user,
        club.id,
        { reason: reasonByClub[club.id], asRole: 'admin' },
        storeBackend,
      );
      upsertClubInState(updated);
      setToast(`Disabled ${updated.name}.`);
      onClubsChanged?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not disable club.');
    }
  };

  const handleEnable = async (club: FirestoreClubDoc) => {
    setErrorMsg(null);
    setToast(null);
    try {
      const updated = await enableClub(user, club.id, storeBackend);
      upsertClubInState(updated);
      setToast(`Enabled ${updated.name}.`);
      onClubsChanged?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not enable club.');
    }
  };

  const handleApprovePilotClub = async (club: FirestoreClubDoc) => {
    setErrorMsg(null);
    setToast(null);
    try {
      const updated = await approvePilotClubAsAdmin(user, club.id, storeBackend);
      upsertClubInState(updated);
      setToast(`Approved ${updated.name} for the pilot.`);
      onClubsChanged?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not approve club.');
    }
  };

  const handleRejectPilotClub = async (club: FirestoreClubDoc) => {
    setErrorMsg(null);
    setToast(null);
    try {
      const updated = await rejectPilotClubAsAdmin(user, club.id, reasonByClub[club.id] ?? '', storeBackend);
      upsertClubInState(updated);
      setToast(`Rejected ${updated.name}.`);
      onClubsChanged?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not reject club.');
    }
  };

  const handleToggleVerified = async (club: FirestoreClubDoc) => {
    setErrorMsg(null);
    setToast(null);
    try {
      const updated = await setClubVerifiedAsAdmin(user, club.id, !club.verified, storeBackend);
      upsertClubInState(updated);
      setToast(updated.verified ? `Marked ${updated.name} as Verified by RoundOne.` : `Removed Verified badge from ${updated.name}.`);
      onClubsChanged?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update Verified status.');
    }
  };

  const approvedPilotCount = countApprovedPilotClubs(clubs);

  const handleToggleMembers = async (clubId: string) => {
    if (expandedClubId === clubId) {
      setExpandedClubId(null);
      return;
    }
    setExpandedClubId(clubId);
    try {
      const mems = await storeBackend.listClubMembers(clubId);
      setMembersByClub((prev) => ({ ...prev, [clubId]: mems }));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not load club members.');
    }
  };

  const handleConfirmRemoveMember = async () => {
    if (!pendingRemove) return;
    setErrorMsg(null);
    setToast(null);
    try {
      await removeStudentFromClubAsCoach(
        user,
        pendingRemove.clubId,
        { uid: pendingRemove.uid, email: pendingRemove.email },
        storeBackend,
      );
      setMembersByClub((prev) => ({
        ...prev,
        [pendingRemove.clubId]: (prev[pendingRemove.clubId] ?? []).filter(
          (m) => m.uid !== pendingRemove.uid,
        ),
      }));
      setToast(`Removed ${pendingRemove.name || pendingRemove.email} from club.`);
      setPendingRemove(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not remove member.');
    }
  };

  return (
    <div
      data-testid="admin-screen"
      style={{ padding: '12px 18px 144px 18px', maxWidth: '480px', margin: '0 auto' }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '8px',
          marginBottom: '14px',
        }}
      >
        <div>
          <span
            style={{
              fontSize: '11px',
              fontWeight: 800,
              color: '#2557ff',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
            }}
          >
            <ShieldCheck size={13} /> ROUNDONE ADMIN
          </span>
          <h1 style={{ margin: '2px 0 0 0', fontSize: '22px', fontWeight: 900, color: '#111318' }}>
            Clubs Administration
          </h1>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            style={{
              minHeight: '34px',
              padding: '5px 12px',
              borderRadius: '999px',
              border: '1px solid #e2e8f0',
              backgroundColor: '#ffffff',
              color: '#111318',
              fontSize: '12px',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            Done
          </button>
        )}
      </div>

      {toast && (
        <div
          data-testid="admin-action-toast"
          style={{
            backgroundColor: '#ecfdf5',
            border: '1px solid #a7f3d0',
            borderRadius: '14px',
            padding: '10px 12px',
            marginBottom: '12px',
            fontSize: '12px',
            fontWeight: 700,
            color: '#15803d',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
          }}
        >
          <CheckCircle2 size={15} /> {toast}
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          data-testid="admin-action-error"
          style={{
            backgroundColor: '#fff1f2',
            border: '1px solid #fecaca',
            borderRadius: '14px',
            padding: '10px 12px',
            marginBottom: '12px',
            fontSize: '12px',
            fontWeight: 700,
            color: '#b91c1c',
          }}
        >
          {errorMsg}
        </div>
      )}

      {/* Owner Usage Card (Admin Only) */}
      <section
        data-testid="admin-usage-card"
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #dbe4ff',
          borderRadius: '20px',
          padding: '16px',
          marginBottom: '14px',
          boxShadow: '0 8px 22px rgba(37, 87, 255, 0.06)',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <BarChart3 size={15} color="#2557ff" />
            <h2 style={{ margin: 0, fontSize: '15px', fontWeight: 900, color: '#111318' }}>
              Usage
            </h2>
          </div>
          <div
            style={{
              display: 'inline-flex',
              backgroundColor: '#f1f4f9',
              borderRadius: '999px',
              padding: '2px',
              gap: '2px',
            }}
          >
            <button
              type="button"
              onClick={() => setUsageChartWindow('today')}
              data-testid="admin-usage-window-today"
              style={{
                minHeight: '26px',
                padding: '2px 9px',
                borderRadius: '999px',
                border: 'none',
                backgroundColor: usageChartWindow === 'today' ? '#111318' : 'transparent',
                color: usageChartWindow === 'today' ? '#ffffff' : '#64748b',
                fontSize: '10px',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setUsageChartWindow('last7Days')}
              data-testid="admin-usage-window-7d"
              style={{
                minHeight: '26px',
                padding: '2px 9px',
                borderRadius: '999px',
                border: 'none',
                backgroundColor: usageChartWindow === 'last7Days' ? '#111318' : 'transparent',
                color: usageChartWindow === 'last7Days' ? '#ffffff' : '#64748b',
                fontSize: '10px',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              Last 7 days
            </button>
          </div>
        </div>

        {usageLoading || !usageSummary ? (
          <div style={{ fontSize: '12px', color: '#64748b' }}>Loading usage metrics...</div>
        ) : (
          <>
            {/* Today vs Last 7 days summary grid */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <div
                data-testid="admin-usage-today-box"
                style={{
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '12px',
                  padding: '10px',
                }}
              >
                <div style={{ fontSize: '10px', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>
                  Today
                </div>
                <div style={{ fontSize: '16px', fontWeight: 900, color: '#111318', marginTop: '2px' }}>
                  {usageSummary.today.activePlayers} players &bull; {usageSummary.today.totalMinutes}m
                </div>
                <div style={{ fontSize: '11px', color: '#475569', marginTop: '2px' }}>
                  Avg {usageSummary.today.avgMinutesPerPlayer}m/player &bull; {usageSummary.today.workoutsFinished} workouts
                </div>
              </div>

              <div
                data-testid="admin-usage-week-box"
                style={{
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '12px',
                  padding: '10px',
                }}
              >
                <div style={{ fontSize: '10px', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>
                  Last 7 days
                </div>
                <div style={{ fontSize: '16px', fontWeight: 900, color: '#111318', marginTop: '2px' }}>
                  {usageSummary.last7Days.activePlayers} players &bull; {usageSummary.last7Days.totalMinutes}m
                </div>
                <div style={{ fontSize: '11px', color: '#475569', marginTop: '2px' }}>
                  Avg {usageSummary.last7Days.avgMinutesPerPlayer}m/player &bull; {usageSummary.last7Days.workoutsFinished} workouts
                </div>
              </div>
            </div>

            {/* 24-bar chart of minutes by hour of day */}
            {(() => {
              const activeHours =
                usageChartWindow === 'today'
                  ? usageSummary.today.minutesByHour
                  : usageSummary.last7Days.minutesByHour;
              const maxHourMin = Math.max(1, ...activeHours);
              return (
                <div data-testid="admin-usage-hourly-chart">
                  <div style={{ fontSize: '11px', fontWeight: 800, color: '#334155', marginBottom: '6px' }}>
                    Minutes by hour of day ({usageChartWindow === 'today' ? 'Today' : 'Last 7 days'})
                  </div>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(24, 1fr)',
                      alignItems: 'end',
                      gap: '3px',
                      height: '72px',
                      padding: '4px 2px 0 2px',
                      borderBottom: '1px solid #e2e8f0',
                    }}
                  >
                    {activeHours.map((mins, hour) => {
                      const heightPct = mins > 0 ? Math.max(8, Math.round((mins / maxHourMin) * 100)) : 4;
                      return (
                        <div
                          key={hour}
                          data-testid={`admin-usage-hour-bar-${hour}`}
                          title={`${String(hour).padStart(2, '0')}:00 — ${mins} min`}
                          aria-label={`Hour ${hour}: ${mins} minutes`}
                          style={{
                            height: `${heightPct}%`,
                            borderRadius: '3px 3px 0 0',
                            backgroundColor: mins > 0 ? '#2557ff' : '#e2e8f0',
                          }}
                        />
                      );
                    })}
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: '9px',
                      fontWeight: 700,
                      color: '#94a3b8',
                      marginTop: '3px',
                    }}
                  >
                    <span>0h</span>
                    <span>6h</span>
                    <span>12h</span>
                    <span>18h</span>
                    <span>23h</span>
                  </div>
                </div>
              );
            })()}

            {/* Top 20 players list */}
            <div data-testid="admin-usage-top-players">
              <div style={{ fontSize: '11px', fontWeight: 800, color: '#334155', marginBottom: '6px' }}>
                Top 20 players (this week)
              </div>
              {usageSummary.topPlayers.length === 0 ? (
                <div style={{ fontSize: '11px', color: '#64748b' }}>
                  No player usage recorded in the last 7 days yet.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {usageSummary.topPlayers.map((p, idx) => (
                    <div
                      key={p.uid}
                      data-testid={`admin-usage-player-row-${p.uid}`}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '8px',
                        backgroundColor: '#f8fafc',
                        border: '1px solid #e2e8f0',
                        borderRadius: '10px',
                        padding: '7px 10px',
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div
                          style={{
                            fontSize: '12px',
                            fontWeight: 800,
                            color: '#111318',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {idx + 1}. {p.name}
                        </div>
                        <div style={{ fontSize: '10px', color: '#64748b' }}>
                          Last open: {formatLastOpenTime(p.lastOpenAt)}
                        </div>
                      </div>
                      <div style={{ textAlign: 'right', flexShrink: 0 }}>
                        <div style={{ fontSize: '12px', fontWeight: 900, color: '#2557ff' }}>
                          {p.minutesThisWeek}m
                        </div>
                        <div style={{ fontSize: '10px', fontWeight: 700, color: '#475569' }}>
                          {p.workoutsThisWeek} {p.workoutsThisWeek === 1 ? 'workout' : 'workouts'}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </section>

      {/* Pilot Clubs Approval & Verification (Part 3) */}
      <section
        data-testid="admin-pilot-clubs"
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #dbe4ff',
          borderRadius: '20px',
          padding: '16px',
          marginBottom: '14px',
          boxShadow: '0 8px 22px rgba(37, 87, 255, 0.06)',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
          <h2 style={{ margin: 0, fontSize: '15px', fontWeight: 900, color: '#111318' }}>
            Pilot clubs
          </h2>
          <span
            data-testid="pilot-approved-count"
            style={{
              fontSize: '11px',
              fontWeight: 800,
              padding: '3px 9px',
              borderRadius: '999px',
              backgroundColor: approvedPilotCount >= PILOT_MAX_CLUBS ? '#fef2f2' : '#eff6ff',
              color: approvedPilotCount >= PILOT_MAX_CLUBS ? '#b91c1c' : '#1d4ed8',
            }}
          >
            {approvedPilotCount} / {PILOT_MAX_CLUBS} pilot clubs approved
          </span>
        </div>

        {clubs.length === 0 ? (
          <div style={{ fontSize: '12px', color: '#64748b' }}>No clubs yet.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {clubs.map((c) => {
              const status = c.status ?? 'active';
              const isApproved = c.pilotApproved === true && status === 'active';
              const isVerified = isClubVerified(c);
              const capReached = approvedPilotCount >= PILOT_MAX_CLUBS && !c.pilotApproved;
              return (
                <div
                  key={`pilot-${c.id}`}
                  data-testid={`admin-pilot-club-${c.id}`}
                  style={{
                    border: '1px solid #e2e8f0',
                    borderRadius: '12px',
                    padding: '10px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                    backgroundColor: status === 'pending' ? '#fffbeb' : '#f8fafc',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: '13px', color: '#111318' }}>{c.name}</strong>
                      {isVerified && <VerifiedBadge compact testId={`admin-verified-badge-${c.id}`} />}
                    </div>
                    <span
                      data-testid={`admin-pilot-status-${c.id}`}
                      style={{
                        fontSize: '10px',
                        fontWeight: 900,
                        textTransform: 'uppercase',
                        padding: '2px 8px',
                        borderRadius: '999px',
                        backgroundColor:
                          status === 'pending'
                            ? '#fef3c7'
                            : status === 'rejected'
                              ? '#fee2e2'
                              : isApproved
                                ? '#dcfce7'
                                : '#e2e8f0',
                        color:
                          status === 'pending'
                            ? '#92400e'
                            : status === 'rejected'
                              ? '#991b1b'
                              : isApproved
                                ? '#166534'
                                : '#475569',
                      }}
                    >
                      {isApproved ? 'approved' : status}
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    {!isApproved && status !== 'disabled' && (
                      <button
                        type="button"
                        data-testid={`admin-approve-club-${c.id}`}
                        disabled={capReached}
                        onClick={() => void handleApprovePilotClub(c)}
                        style={{
                          minHeight: '32px',
                          padding: '4px 10px',
                          borderRadius: '8px',
                          border: 'none',
                          backgroundColor: capReached ? '#cbd5e1' : '#16a34a',
                          color: '#ffffff',
                          fontSize: '11px',
                          fontWeight: 800,
                          cursor: capReached ? 'not-allowed' : 'pointer',
                        }}
                      >
                        Approve
                      </button>
                    )}
                    {status === 'pending' && (
                      <button
                        type="button"
                        data-testid={`admin-reject-club-${c.id}`}
                        onClick={() => void handleRejectPilotClub(c)}
                        style={{
                          minHeight: '32px',
                          padding: '4px 10px',
                          borderRadius: '8px',
                          border: '1px solid #fecaca',
                          backgroundColor: '#fff1f2',
                          color: '#b91c1c',
                          fontSize: '11px',
                          fontWeight: 800,
                          cursor: 'pointer',
                        }}
                      >
                        Reject
                      </button>
                    )}
                    <label
                      style={{
                        marginLeft: 'auto',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        fontSize: '11px',
                        fontWeight: 800,
                        color: '#334155',
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(c.verified)}
                        data-testid={`admin-verify-toggle-${c.id}`}
                        onChange={() => void handleToggleVerified(c)}
                      />
                      Verified
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Limitless Owners & Seed Section */}
      <section
        data-testid="admin-limitless-owners-section"
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #dbe4ff',
          borderRadius: '20px',
          padding: '16px',
          marginBottom: '14px',
          boxShadow: '0 8px 22px rgba(37, 87, 255, 0.06)',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Sparkles size={15} color="#2557ff" />
            <h2 style={{ margin: 0, fontSize: '15px', fontWeight: 900, color: '#111318' }}>
              Limitless owners
            </h2>
          </div>
          <button
            type="button"
            onClick={handleSeedLimitless}
            data-testid="admin-seed-limitless-btn"
            style={{
              minHeight: '34px',
              padding: '4px 12px',
              borderRadius: '10px',
              border: 'none',
              backgroundColor: '#2557ff',
              color: '#ffffff',
              fontSize: '11px',
              fontWeight: 800,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            Seed Limitless Boxing
          </button>
        </div>

        <p style={{ margin: 0, fontSize: '12px', color: '#64748b', lineHeight: 1.4 }}>
          Add Google email addresses for Limitless Boxing coaches. They receive coach access to Limitless Boxing on sign-in.
        </p>

        <form
          onSubmit={handleAddLimitlessOwner}
          data-testid="admin-limitless-owner-form"
          style={{ display: 'flex', gap: '8px' }}
        >
          <input
            type="email"
            value={limitlessOwnerInput}
            onChange={(e) => setLimitlessOwnerInput(e.target.value)}
            placeholder="coach@gmail.com"
            aria-label="Limitless owner email"
            data-testid="admin-add-limitless-owner-input"
            style={{
              flex: 1,
              minHeight: '38px',
              borderRadius: '10px',
              border: '1px solid #dce3ee',
              padding: '0 10px',
              fontSize: '12px',
            }}
          />
          <button
            type="submit"
            data-testid="admin-add-limitless-owner-btn"
            style={{
              minHeight: '38px',
              padding: '0 12px',
              borderRadius: '10px',
              border: 'none',
              backgroundColor: '#111318',
              color: '#ffffff',
              fontSize: '12px',
              fontWeight: 800,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
            }}
          >
            <Plus size={13} /> Add
          </button>
        </form>

        {limitlessClub && limitlessClub.ownerEmails.length > 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {limitlessClub.ownerEmails.map((email) => (
              <div
                key={email}
                data-testid={`admin-limitless-owner-row-${email}`}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '8px',
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '10px',
                  padding: '7px 10px',
                }}
              >
                <span style={{ fontSize: '12px', fontWeight: 700, color: '#111318' }}>{email}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveLimitlessOwner(email)}
                  data-testid={`admin-remove-limitless-owner-${email}`}
                  aria-label={`Remove ${email}`}
                  style={{
                    minHeight: '28px',
                    padding: '2px 8px',
                    borderRadius: '7px',
                    border: '1px solid #fecaca',
                    backgroundColor: '#fff1f2',
                    color: '#dc2626',
                    fontSize: '11px',
                    fontWeight: 800,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                >
                  <Trash2 size={11} /> Remove
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div style={{ fontSize: '11px', color: '#64748b' }}>
            {limitlessClub
              ? 'No Limitless owner emails added yet.'
              : 'Click "Seed Limitless Boxing" to create clubs/limitless-boxing in Firestore.'}
          </div>
        )}
      </section>

      {loading ? (
        <div style={{ fontSize: '13px', color: '#64748b', padding: '16px 0' }}>Loading clubs...</div>
      ) : clubs.length === 0 ? (
        <div style={{ fontSize: '13px', color: '#64748b', padding: '16px 0' }}>No clubs found.</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {clubs.map((club) => {
            const isDisabled = club.status === 'disabled';
            const members = membersByClub[club.id] ?? [];
            const isExpanded = expandedClubId === club.id;
            const latestClaim = latestClaimByClub[club.id] ?? null;

            return (
              <div
                key={club.id}
                data-testid={`admin-club-row-${club.id}`}
                style={{
                  backgroundColor: '#ffffff',
                  border: isDisabled ? '1px solid #fecaca' : '1px solid #eceff5',
                  borderRadius: '18px',
                  padding: '14px',
                  boxShadow: '0 6px 18px rgba(15, 23, 42, 0.04)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                  <div>
                    <div style={{ fontSize: '15px', fontWeight: 900, color: '#111318' }}>{club.name}</div>
                    <div style={{ fontSize: '11px', color: '#64748b' }}>
                      {club.area}, {club.city} &bull; {club.id}
                    </div>
                  </div>
                  <span
                    data-testid={`admin-club-status-${club.id}`}
                    style={{
                      fontSize: '10px',
                      fontWeight: 900,
                      padding: '3px 9px',
                      borderRadius: '999px',
                      backgroundColor: isDisabled ? '#fee2e2' : '#dcfce7',
                      color: isDisabled ? '#b91c1c' : '#15803d',
                      textTransform: 'uppercase',
                    }}
                  >
                    {isDisabled ? 'disabled' : 'active'}
                  </span>
                </div>

                {isDisabled && (
                  <div
                    style={{
                      fontSize: '11px',
                      color: '#7f1d1d',
                      backgroundColor: '#fff1f2',
                      padding: '7px 10px',
                      borderRadius: '10px',
                    }}
                  >
                    Disabled by <strong>{club.disabledBy ?? 'owner'}</strong>
                    {club.disabledReason ? ` — ${club.disabledReason}` : ''}
                  </div>
                )}

                {!isDisabled && (
                  <input
                    type="text"
                    value={reasonByClub[club.id] ?? ''}
                    onChange={(e) => setReasonByClub((prev) => ({ ...prev, [club.id]: e.target.value }))}
                    placeholder="Reason (optional)"
                    aria-label={`Disable reason for ${club.name}`}
                    data-testid={`admin-disable-reason-${club.id}`}
                    style={{
                      minHeight: '36px',
                      borderRadius: '10px',
                      border: '1px solid #dce3ee',
                      padding: '0 10px',
                      fontSize: '12px',
                    }}
                  />
                )}

                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {!isDisabled ? (
                    <button
                      type="button"
                      onClick={() => handleDisable(club)}
                      data-testid={`admin-disable-club-${club.id}`}
                      style={{
                        flex: 1,
                        minHeight: '38px',
                        borderRadius: '10px',
                        border: 'none',
                        backgroundColor: '#dc2626',
                        color: '#ffffff',
                        fontSize: '12px',
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      Disable
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleEnable(club)}
                      data-testid={`admin-enable-club-${club.id}`}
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
                      Enable
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleCreateClaimCode(club)}
                    data-testid={`admin-create-claim-code-${club.id}`}
                    style={{
                      minHeight: '38px',
                      padding: '0 11px',
                      borderRadius: '10px',
                      border: '1px solid #c7d2fe',
                      backgroundColor: '#eef2ff',
                      color: '#2557ff',
                      fontSize: '11px',
                      fontWeight: 800,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                    }}
                  >
                    <KeyRound size={12} /> Claim code
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleMembers(club.id)}
                    data-testid={`admin-members-toggle-${club.id}`}
                    style={{
                      minHeight: '38px',
                      padding: '0 12px',
                      borderRadius: '10px',
                      border: '1px solid #e2e8f0',
                      backgroundColor: '#f8fafc',
                      color: '#334155',
                      fontSize: '12px',
                      fontWeight: 800,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                    }}
                  >
                    <Users size={13} /> Members
                  </button>
                </div>

                {latestClaim && (
                  <div
                    data-testid={`admin-claim-code-box-${club.id}`}
                    style={{
                      backgroundColor: '#eef2ff',
                      border: '1px solid #c7d2fe',
                      borderRadius: '10px',
                      padding: '8px 10px',
                      fontSize: '11px',
                      color: '#1e3a8a',
                    }}
                  >
                    <div style={{ fontWeight: 800, marginBottom: '2px' }}>
                      One-time claim code (expires {formatShortUtcDate(latestClaim.expiresAt)}):
                    </div>
                    <div
                      data-testid={`admin-claim-code-value-${club.id}`}
                      style={{ fontFamily: 'monospace', fontWeight: 900, fontSize: '12px', wordBreak: 'break-all' }}
                    >
                      {latestClaim.code}
                    </div>
                  </div>
                )}

                {isExpanded && (
                  <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: '8px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {members.length === 0 ? (
                      <div style={{ fontSize: '12px', color: '#64748b' }}>No members in this club.</div>
                    ) : (
                      members.map((m) => {
                        const isConfirming =
                          pendingRemove?.clubId === club.id && pendingRemove.uid === m.uid;
                        return (
                          <div
                            key={m.uid}
                            style={{
                              backgroundColor: '#f8fafc',
                              border: '1px solid #e2e8f0',
                              borderRadius: '10px',
                              padding: '8px 10px',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '6px',
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                              <div style={{ minWidth: 0 }}>
                                <div style={{ fontSize: '12px', fontWeight: 800, color: '#111318' }}>{m.name}</div>
                                <div style={{ fontSize: '11px', color: '#64748b' }}>{m.email}</div>
                              </div>
                              {!isConfirming && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPendingRemove({ clubId: club.id, uid: m.uid, name: m.name, email: m.email })
                                  }
                                  data-testid={`admin-remove-member-${club.id}-${m.uid}`}
                                  style={{
                                    minHeight: '30px',
                                    padding: '3px 9px',
                                    borderRadius: '8px',
                                    border: '1px solid #fecaca',
                                    backgroundColor: '#fff1f2',
                                    color: '#dc2626',
                                    fontSize: '11px',
                                    fontWeight: 800,
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                  }}
                                >
                                  <UserMinus size={11} /> Remove
                                </button>
                              )}
                            </div>
                            {isConfirming && (
                              <div
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  gap: '6px',
                                  backgroundColor: '#fff1f2',
                                  padding: '6px 8px',
                                  borderRadius: '8px',
                                }}
                              >
                                <span style={{ fontSize: '11px', fontWeight: 700, color: '#991b1b' }}>
                                  Remove {m.name}?
                                </span>
                                <div style={{ display: 'flex', gap: '6px' }}>
                                  <button
                                    type="button"
                                    onClick={() => setPendingRemove(null)}
                                    style={{
                                      minHeight: '28px',
                                      padding: '2px 8px',
                                      borderRadius: '6px',
                                      border: '1px solid #e2e8f0',
                                      backgroundColor: '#fff',
                                      fontSize: '11px',
                                      fontWeight: 700,
                                      cursor: 'pointer',
                                    }}
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    onClick={handleConfirmRemoveMember}
                                    data-testid={`admin-confirm-remove-${club.id}-${m.uid}`}
                                    style={{
                                      minHeight: '28px',
                                      padding: '2px 8px',
                                      borderRadius: '6px',
                                      border: 'none',
                                      backgroundColor: '#dc2626',
                                      color: '#fff',
                                      fontSize: '11px',
                                      fontWeight: 800,
                                      cursor: 'pointer',
                                    }}
                                  >
                                    Confirm
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div style={{ marginTop: '16px' }}>
        <AdminCoachVerificationPanel
          certificates={coachCerts}
          coachBadgesByUid={coachBadgesByUid}
          onReviewCertificate={async (certId, status, note) => {
            const store =
              coachProfileStore ?? (isFirebaseConfigured() ? createFirestoreCoachProfileStore() : null);
            if (!store) return;
            const updated = await store.reviewCertificateAsAdmin({
              certId,
              status,
              adminNote: note,
              adminUid: user.uid,
            });
            setCoachCerts((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
          }}
          onToggleBadge={async (coachUid, badgeId) => {
            const store =
              coachProfileStore ?? (isFirebaseConfigured() ? createFirestoreCoachProfileStore() : null);
            if (!store) return;
            const current = coachBadgesByUid[coachUid] ?? [];
            const next = current.includes(badgeId)
              ? current.filter((b) => b !== badgeId)
              : [...current, badgeId];
            const updated = await store.setCoachBadgesAsAdmin({ coachUid, badges: next });
            setCoachBadgesByUid((prev) => ({ ...prev, [coachUid]: updated.badges }));
          }}
        />
      </div>

      {/* Pro ₹1 Trial & Billing Preview Summary */}
      <section
        data-testid="admin-revenue-pro-section"
        style={{
          marginTop: '16px',
          backgroundColor: '#ffffff',
          border: '1px solid #eceff5',
          borderRadius: '18px',
          padding: '16px',
        }}
      >
        <h2 style={{ margin: '0 0 10px 0', fontSize: '15px', fontWeight: 900, color: '#111318' }}>
          Pro ₹1 Trial &amp; Billing Preview
        </h2>
        {(() => {
          const proTrialsStarted = allProBillings.filter((b) => Boolean(b.trialStartIso)).length;
          const proConverted = allProBillings.filter((b) => b.proStatus === 'active').length;
          return (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '12px' }}>
                <div style={{ backgroundColor: '#f8fafc', borderRadius: '12px', padding: '10px' }}>
                  <div style={{ fontSize: '10px', color: '#64748b', fontWeight: 700 }}>Pro ₹1 trials started</div>
                  <div style={{ fontSize: '16px', fontWeight: 900, color: '#111318' }}>{proTrialsStarted}</div>
                </div>
                <div style={{ backgroundColor: '#f8fafc', borderRadius: '12px', padding: '10px' }}>
                  <div style={{ fontSize: '10px', color: '#64748b', fontWeight: 700 }}>Pro active / converted</div>
                  <div style={{ fontSize: '16px', fontWeight: 900, color: '#2557ff' }}>{proConverted}</div>
                </div>
              </div>

              {allProBillings.length > 0 && (
                <div>
                  <div style={{ fontSize: '12px', fontWeight: 800, color: '#334155', marginBottom: '6px' }}>
                    Pro billing preview accounts
                  </div>
                  {allProBillings.map((pb) => (
                    <div
                      key={pb.uid}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        fontSize: '12px',
                        padding: '5px 0',
                        borderBottom: '1px solid #f1f5f9',
                      }}
                    >
                      <span>
                        <strong>{pb.uid}</strong> · {pb.proStatus}
                      </span>
                      <button
                        type="button"
                        data-testid={`admin-mark-pro-active-${pb.uid}`}
                        onClick={async () => {
                          const updated = await markUserProActiveAsAdmin(
                            user,
                            pb.uid,
                            pb.proStatus !== 'active',
                            storeBackend,
                          );
                          setAllProBillings((prev) =>
                            prev.map((item) => (item.uid === updated.uid ? updated : item)),
                          );
                          setToast(`Updated Pro status for ${pb.uid} to ${updated.proStatus}.`);
                        }}
                        style={{
                          minHeight: '28px',
                          padding: '2px 10px',
                          borderRadius: '8px',
                          border: 'none',
                          backgroundColor: pb.proStatus === 'active' ? '#fee2e2' : '#16a34a',
                          color: pb.proStatus === 'active' ? '#b91c1c' : '#ffffff',
                          fontSize: '11px',
                          fontWeight: 800,
                          cursor: 'pointer',
                        }}
                      >
                        {pb.proStatus === 'active' ? 'Cancel Pro' : 'Mark Active'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </>
          );
        })()}
      </section>
    </div>
  );
};
