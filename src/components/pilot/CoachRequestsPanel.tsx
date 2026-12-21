import React, { useEffect, useState } from 'react';
import { Calendar, CheckCircle2, XCircle } from 'lucide-react';
import {
  ClubRequestDoc,
  ClubRequestSettingsDoc,
  RequestBackend,
  defaultRequestSettings,
  getDefaultRequestBackend,
} from '../../lib/pilotRequests';

interface CoachRequestsPanelProps {
  clubId: string;
  backend?: RequestBackend;
}

/** Part 9: Coach settings (sparring/review toggles + cancellation rule) and Requests queue. */
export const CoachRequestsPanel: React.FC<CoachRequestsPanelProps> = ({ clubId, backend }) => {
  const store = backend ?? getDefaultRequestBackend();
  const [settings, setSettings] = useState<ClubRequestSettingsDoc>(defaultRequestSettings);
  const [requests, setRequests] = useState<ClubRequestDoc[]>([]);
  const [declineReasonById, setDeclineReasonById] = useState<Record<string, string>>({});
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([store.getSettings(clubId), store.listClubRequests(clubId)]).then(([s, list]) => {
      if (cancelled) return;
      setSettings(s);
      setRequests(list);
    });
    return () => {
      cancelled = true;
    };
  }, [clubId, store]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await store.saveSettings(clubId, settings);
    setSavedNotice('Request settings saved.');
  };

  const handleStatus = async (
    req: ClubRequestDoc,
    status: 'confirmed' | 'declined' | 'done' | 'no_show',
  ) => {
    const updated: ClubRequestDoc = {
      ...req,
      status,
      declineReason: status === 'declined' ? (declineReasonById[req.id]?.trim() || null) : req.declineReason ?? null,
      updatedAt: new Date().toISOString(),
    };
    await store.updateRequest(clubId, updated);
    setRequests((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
  };

  return (
    <section
      data-testid="coach-requests-panel"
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
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
        <Calendar size={16} color="#2557ff" />
        <h3 style={{ margin: 0, fontSize: '14px', fontWeight: 900, color: '#111318' }}>
          Sparring &amp; Video Review Requests
        </h3>
      </div>

      <form onSubmit={(e) => void handleSaveSettings(e)} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', fontWeight: 800 }}>
          <input
            type="checkbox"
            checked={settings.sparringEnabled}
            data-testid="req-settings-sparring-toggle"
            onChange={(e) => setSettings((s) => ({ ...s, sparringEnabled: e.target.checked }))}
          />
          Allow sparring requests
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', fontWeight: 800 }}>
          <input
            type="checkbox"
            checked={settings.reviewEnabled}
            data-testid="req-settings-review-toggle"
            onChange={(e) => setSettings((s) => ({ ...s, reviewEnabled: e.target.checked }))}
          />
          Allow video review requests
        </label>
        <textarea
          rows={2}
          value={settings.cancellationRule}
          data-testid="req-settings-rule-input"
          onChange={(e) => setSettings((s) => ({ ...s, cancellationRule: e.target.value }))}
          style={{ width: '100%', borderRadius: '10px', border: '1px solid #dce3ee', padding: '8px', fontSize: '12px', boxSizing: 'border-box' }}
        />
        <button
          type="submit"
          data-testid="req-settings-save-btn"
          style={{
            minHeight: '36px',
            borderRadius: '10px',
            border: 'none',
            backgroundColor: '#2557ff',
            color: '#ffffff',
            fontSize: '12px',
            fontWeight: 800,
            cursor: 'pointer',
          }}
        >
          Save request settings
        </button>
        {savedNotice && <div style={{ fontSize: '11px', fontWeight: 700, color: '#15803d' }}>{savedNotice}</div>}
      </form>

      {requests.length === 0 ? (
        <div style={{ fontSize: '12px', color: '#64748b' }}>No requests yet.</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {requests.map((r) => (
            <div
              key={r.id}
              data-testid={`coach-request-card-${r.id}`}
              style={{
                border: '1px solid #e2e8f0',
                borderRadius: '12px',
                padding: '10px',
                backgroundColor: '#f8fafc',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                <strong style={{ fontSize: '13px', color: '#111318' }}>
                  {r.studentName} &bull; {r.type === 'sparring' ? 'Sparring' : 'Video review'}
                </strong>
                <span
                  data-testid={`coach-request-status-${r.id}`}
                  style={{ fontSize: '10px', fontWeight: 900, textTransform: 'uppercase', color: '#1d4ed8' }}
                >
                  {r.status.replace('_', ' ')}
                </span>
              </div>
              {r.date && (
                <div style={{ fontSize: '11px', color: '#475569' }}>
                  {r.date} {r.batch ? `· ${r.batch}` : ''}
                </div>
              )}
              {r.videoUrl && (
                <a href={r.videoUrl} target="_blank" rel="noopener noreferrer" style={{ fontSize: '11px', color: '#2557ff' }}>
                  {r.videoUrl}
                </a>
              )}
              {r.note && <div style={{ fontSize: '11px', color: '#334155' }}>Note: {r.note}</div>}

              {r.status === 'requested' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <input
                    type="text"
                    value={declineReasonById[r.id] ?? ''}
                    onChange={(e) => setDeclineReasonById((p) => ({ ...p, [r.id]: e.target.value }))}
                    placeholder="Decline reason (optional)"
                    data-testid={`coach-decline-reason-${r.id}`}
                    style={{ minHeight: '32px', borderRadius: '8px', border: '1px solid #dce3ee', padding: '0 8px', fontSize: '11px' }}
                  />
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button
                      type="button"
                      data-testid={`coach-confirm-req-${r.id}`}
                      onClick={() => void handleStatus(r, 'confirmed')}
                      style={{ flex: 1, minHeight: '34px', borderRadius: '8px', border: 'none', backgroundColor: '#16a34a', color: '#fff', fontSize: '11px', fontWeight: 800, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}
                    >
                      <CheckCircle2 size={13} /> Confirm
                    </button>
                    <button
                      type="button"
                      data-testid={`coach-decline-req-${r.id}`}
                      onClick={() => void handleStatus(r, 'declined')}
                      style={{ flex: 1, minHeight: '34px', borderRadius: '8px', border: '1px solid #fecaca', backgroundColor: '#fff1f2', color: '#b91c1c', fontSize: '11px', fontWeight: 800, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}
                    >
                      <XCircle size={13} /> Decline
                    </button>
                  </div>
                </div>
              )}

              {r.status === 'confirmed' && (
                <div style={{ display: 'flex', gap: '6px' }}>
                  <button
                    type="button"
                    data-testid={`coach-done-req-${r.id}`}
                    onClick={() => void handleStatus(r, 'done')}
                    style={{ flex: 1, minHeight: '34px', borderRadius: '8px', border: 'none', backgroundColor: '#2557ff', color: '#fff', fontSize: '11px', fontWeight: 800, cursor: 'pointer' }}
                  >
                    Done
                  </button>
                  <button
                    type="button"
                    data-testid={`coach-noshow-req-${r.id}`}
                    onClick={() => void handleStatus(r, 'no_show')}
                    style={{ flex: 1, minHeight: '34px', borderRadius: '8px', border: '1px solid #fde68a', backgroundColor: '#fffbeb', color: '#92400e', fontSize: '11px', fontWeight: 800, cursor: 'pointer' }}
                  >
                    No-show
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
