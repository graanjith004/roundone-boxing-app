import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ShieldAlert,
  ShieldCheck,
  UserMinus,
  Users,
} from 'lucide-react';
import {
  FirestoreClubDoc,
  FirestoreClubMemberDoc,
  FirestoreUserDoc,
  StoreBackend,
  disableClub,
  enableClub,
  getDefaultStoreBackend,
  removeStudentFromClubAsCoach,
} from '../lib/firestoreStore';

export interface AdminScreenProps {
  user: FirestoreUserDoc;
  isAdmin: boolean;
  backend?: StoreBackend;
  initialClubs?: FirestoreClubDoc[];
  onClubsChanged?: () => void;
  onClose?: () => void;
}

export const AdminScreen: React.FC<AdminScreenProps> = ({
  user,
  isAdmin,
  backend,
  initialClubs,
  onClubsChanged,
  onClose,
}) => {
  const storeBackend = backend ?? getDefaultStoreBackend();
  const [clubs, setClubs] = useState<FirestoreClubDoc[]>(() => initialClubs ?? []);
  const [loading, setLoading] = useState<boolean>(!initialClubs);
  const [reasonByClub, setReasonByClub] = useState<Record<string, string>>({});
  const [expandedClubId, setExpandedClubId] = useState<string | null>(null);
  const [membersByClub, setMembersByClub] = useState<Record<string, FirestoreClubMemberDoc[]>>({});
  const [pendingRemove, setPendingRemove] = useState<{ clubId: string; uid: string; name: string; email: string } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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
    if (!isAdmin || initialClubs) return;
    void loadAllClubs();
  }, [isAdmin, user.uid]);

  if (!isAdmin) {
    return (
      <div
        data-testid="admin-access-denied"
        style={{ padding: '24px 18px 104px 18px', maxWidth: '480px', margin: '0 auto' }}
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
      setClubs((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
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
      setClubs((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      setToast(`Enabled ${updated.name}.`);
      onClubsChanged?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not enable club.');
    }
  };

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
      style={{ padding: '12px 18px 104px 18px', maxWidth: '480px', margin: '0 auto' }}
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
          <span style={{ fontSize: '11px', fontWeight: 800, color: '#2557ff', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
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
                  <div style={{ fontSize: '11px', color: '#7f1d1d', backgroundColor: '#fff1f2', padding: '7px 10px', borderRadius: '10px' }}>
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
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', backgroundColor: '#fff1f2', padding: '6px 8px', borderRadius: '8px' }}>
                                <span style={{ fontSize: '11px', fontWeight: 700, color: '#991b1b' }}>
                                  Remove {m.name}?
                                </span>
                                <div style={{ display: 'flex', gap: '6px' }}>
                                  <button
                                    type="button"
                                    onClick={() => setPendingRemove(null)}
                                    style={{ minHeight: '28px', padding: '2px 8px', borderRadius: '6px', border: '1px solid #e2e8f0', backgroundColor: '#fff', fontSize: '11px', fontWeight: 700, cursor: 'pointer' }}
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    onClick={handleConfirmRemoveMember}
                                    data-testid={`admin-confirm-remove-${club.id}-${m.uid}`}
                                    style={{ minHeight: '28px', padding: '2px 8px', borderRadius: '6px', border: 'none', backgroundColor: '#dc2626', color: '#fff', fontSize: '11px', fontWeight: 800, cursor: 'pointer' }}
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
    </div>
  );
};
