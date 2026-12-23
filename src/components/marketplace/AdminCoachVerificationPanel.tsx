import React, { useState } from 'react';
import { CheckCircle2, ShieldCheck, XCircle } from 'lucide-react';
import { COACH_TRUST_BADGES, CoachTrustBadgeId } from '../../config/marketplace';
import { CoachCertificateDoc, getCertificateLabel } from '../../lib/coachProfile';

interface AdminCoachVerificationPanelProps {
  certificates: CoachCertificateDoc[];
  coachBadgesByUid: Record<string, CoachTrustBadgeId[]>;
  onReviewCertificate: (certId: string, status: 'checked' | 'rejected', note: string) => Promise<void>;
  onToggleBadge: (coachUid: string, badgeId: CoachTrustBadgeId) => Promise<void>;
}

export const AdminCoachVerificationPanel: React.FC<AdminCoachVerificationPanelProps> = ({
  certificates,
  coachBadgesByUid,
  onReviewCertificate,
  onToggleBadge,
}) => {
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const uniqueCoachUids = Array.from(
    new Set([
      ...Object.keys(coachBadgesByUid),
      ...certificates.map((c) => c.coachUid),
    ]),
  );

  return (
    <section
      data-testid="admin-coach-verification-panel"
      style={{
        backgroundColor: '#ffffff',
        border: '1px solid #eceff5',
        borderRadius: '18px',
        padding: '16px',
        display: 'flex',
        flexDirection: 'column',
        gap: '14px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <ShieldCheck size={18} color="#2557ff" />
        <h2 style={{ margin: 0, fontSize: '16px', fontWeight: 900, color: '#111318' }}>
          Coach Certificates &amp; Trust Badges (Admin Only)
        </h2>
      </div>

      {certificates.length === 0 ? (
        <p style={{ margin: 0, fontSize: '14px', color: '#64748b' }}>
          No coach certificates uploaded yet.
        </p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {certificates.map((cert) => (
            <div
              key={cert.id}
              data-testid={`admin-cert-${cert.id}`}
              style={{
                backgroundColor: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '12px',
                padding: '12px',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                fontSize: '14px',
              }}
            >
              <div>
                <strong>{getCertificateLabel(cert.type)}</strong> ({cert.year}) &bull; Coach:{' '}
                <code>{cert.coachUid}</code>
                {cert.isIdDocument && (
                  <span
                    style={{
                      marginLeft: '6px',
                      backgroundColor: '#fee2e2',
                      color: '#991b1b',
                      padding: '2px 8px',
                      borderRadius: '999px',
                      fontSize: '12px',
                      fontWeight: 800,
                    }}
                  >
                    ID doc (admin only)
                  </span>
                )}
              </div>
              <div style={{ fontSize: '14px', color: '#475569' }}>
                File: {cert.fileName} &bull; Status: <strong>{cert.status}</strong>
              </div>
              <input
                type="text"
                value={notes[cert.id] ?? cert.adminNote ?? ''}
                onChange={(e) => setNotes((prev) => ({ ...prev, [cert.id]: e.target.value }))}
                placeholder="Admin review note"
                data-testid={`admin-cert-note-${cert.id}`}
                style={{
                  minHeight: '44px',
                  borderRadius: '10px',
                  border: '1px solid #cbd5e1',
                  padding: '0 10px',
                  fontSize: '14px',
                }}
              />
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  disabled={busyId === cert.id}
                  data-testid={`admin-cert-check-${cert.id}`}
                  onClick={async () => {
                    setBusyId(cert.id);
                    try {
                      await onReviewCertificate(cert.id, 'checked', notes[cert.id] ?? '');
                    } finally {
                      setBusyId(null);
                    }
                  }}
                  style={{
                    flex: 1,
                    minHeight: '44px',
                    borderRadius: '10px',
                    border: 'none',
                    backgroundColor: '#16a34a',
                    color: '#ffffff',
                    fontSize: '14px',
                    fontWeight: 800,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                  }}
                >
                  <CheckCircle2 size={15} /> Checked
                </button>
                <button
                  type="button"
                  disabled={busyId === cert.id}
                  data-testid={`admin-cert-reject-${cert.id}`}
                  onClick={async () => {
                    setBusyId(cert.id);
                    try {
                      await onReviewCertificate(cert.id, 'rejected', notes[cert.id] ?? '');
                    } finally {
                      setBusyId(null);
                    }
                  }}
                  style={{
                    flex: 1,
                    minHeight: '44px',
                    borderRadius: '10px',
                    border: 'none',
                    backgroundColor: '#dc2626',
                    color: '#ffffff',
                    fontSize: '14px',
                    fontWeight: 800,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                  }}
                >
                  <XCircle size={15} /> Rejected
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {uniqueCoachUids.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <strong style={{ fontSize: '14px', color: '#111318' }}>Assign Coach Badges</strong>
          {uniqueCoachUids.map((uid) => {
            const activeBadges = coachBadgesByUid[uid] ?? [];
            return (
              <div
                key={uid}
                data-testid={`admin-badges-coach-${uid}`}
                style={{
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '12px',
                  padding: '10px 12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                }}
              >
                <div style={{ fontSize: '14px', fontWeight: 800 }}>Coach: {uid}</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {COACH_TRUST_BADGES.map((badge) => {
                    const active = activeBadges.includes(badge.id);
                    return (
                      <button
                        key={badge.id}
                        type="button"
                        data-testid={`admin-badge-toggle-${uid}-${badge.id}`}
                        onClick={() => void onToggleBadge(uid, badge.id)}
                        style={{
                          minHeight: '44px',
                          padding: '0 12px',
                          borderRadius: '10px',
                          border: active ? '2px solid #16a34a' : '1px solid #cbd5e1',
                          backgroundColor: active ? '#dcfce7' : '#ffffff',
                          color: active ? '#166534' : '#334155',
                          fontSize: '14px',
                          fontWeight: 800,
                          cursor: 'pointer',
                        }}
                      >
                        {active ? '✓ ' : '+ '}
                        {badge.labelEn}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
