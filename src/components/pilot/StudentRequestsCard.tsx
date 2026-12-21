import React, { useEffect, useState } from 'react';
import { Calendar, ShieldAlert } from 'lucide-react';
import {
  ClubRequestDoc,
  ClubRequestSettingsDoc,
  ClubRequestType,
  RequestBackend,
  SPARRING_WAIVER_TEXT,
  SPARRING_WAIVER_VERSION,
  canStudentRequestSparring,
  defaultRequestSettings,
  getDefaultRequestBackend,
  isLateCancellation,
} from '../../lib/pilotRequests';

interface StudentRequestsCardProps {
  clubId: string;
  studentUid: string;
  studentName: string;
  batchOptions?: string[];
  ageGroup?: 'adult' | 'under18';
  guardianSparringConsent?: boolean;
  backend?: RequestBackend;
  nowMs?: number;
}

/** Part 9 & 10: Student sparring & video review request form with cancellation rule + sparring waiver ticks. */
export const StudentRequestsCard: React.FC<StudentRequestsCardProps> = ({
  clubId,
  studentUid,
  studentName,
  batchOptions = [],
  ageGroup = 'adult',
  guardianSparringConsent = false,
  backend,
  nowMs,
}) => {
  const store = backend ?? getDefaultRequestBackend();
  const [settings, setSettings] = useState<ClubRequestSettingsDoc>(defaultRequestSettings);
  const [requests, setRequests] = useState<ClubRequestDoc[]>([]);
  const [mode, setMode] = useState<ClubRequestType | null>(null);
  const [date, setDate] = useState(() => new Date(Date.now() + 48 * 3600 * 1000).toISOString().slice(0, 10));
  const [batch, setBatch] = useState(batchOptions[0] ?? 'Morning batch');
  const [videoUrl, setVideoUrl] = useState('');
  const [note, setNote] = useState('');
  const [ruleAccepted, setRuleAccepted] = useState(false);
  const [waiverAccepted, setWaiverAccepted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([store.getSettings(clubId), store.listStudentRequests(clubId, studentUid)]).then(([s, list]) => {
      if (cancelled) return;
      setSettings(s);
      setRequests((prev) => (prev.length > 0 ? prev : list));
    });
    return () => {
      cancelled = true;
    };
  }, [clubId, studentUid, store]);

  if (!settings.sparringEnabled && !settings.reviewEnabled) return null;

  const sparringGate = canStudentRequestSparring({ ageGroup, guardianSparringConsent });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mode) return;
    setErrorMsg(null);
    if (!ruleAccepted) {
      setErrorMsg('Please accept the cancellation rule first.');
      return;
    }
    if (mode === 'sparring') {
      if (!sparringGate.allowed) {
        setErrorMsg(sparringGate.reason);
        return;
      }
      if (!waiverAccepted) {
        setErrorMsg('Please tick the sparring waiver before sending.');
        return;
      }
    }
    if (mode === 'review' && !videoUrl.trim()) {
      setErrorMsg('Please paste a video link for review.');
      return;
    }

    const nowIso = new Date(nowMs ?? Date.now()).toISOString();
    const doc: ClubRequestDoc = {
      id: `req-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      clubId,
      type: mode,
      studentUid,
      studentName,
      date: mode === 'sparring' ? date : null,
      batch: mode === 'sparring' ? batch : null,
      videoUrl: mode === 'review' ? videoUrl.trim() : null,
      note: note.trim().slice(0, 300),
      status: 'requested',
      declineReason: null,
      waiverVersion: mode === 'sparring' ? SPARRING_WAIVER_VERSION : null,
      waiverAcceptedAt: mode === 'sparring' ? nowIso : null,
      createdAt: nowIso,
      updatedAt: nowIso,
      cancelledAt: null,
    };
    const saved = await store.createRequest(doc);
    setRequests((prev) => [saved, ...prev]);
    setMode(null);
    setNote('');
    setVideoUrl('');
    setRuleAccepted(false);
    setWaiverAccepted(false);
  };

  const handleCancel = async (req: ClubRequestDoc) => {
    const late = isLateCancellation(req.date, settings.cancelWindowHours, nowMs ?? Date.now());
    const nowIso = new Date(nowMs ?? Date.now()).toISOString();
    const updated: ClubRequestDoc = {
      ...req,
      status: late ? 'late_cancel' : 'cancelled',
      cancelledAt: nowIso,
      updatedAt: nowIso,
    };
    await store.updateRequest(clubId, updated);
    setRequests((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
  };

  return (
    <section
      data-testid="student-requests-card"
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
        <Calendar size={16} color="#2557ff" />
        <strong style={{ fontSize: '14px', color: '#111318' }}>Sparring &amp; Video Review</strong>
      </div>

      <div style={{ display: 'flex', gap: '8px' }}>
        {settings.sparringEnabled && (
          <button
            type="button"
            data-testid="open-request-sparring-btn"
            onClick={() => {
              setMode('sparring');
              setErrorMsg(null);
            }}
            style={{ flex: 1, minHeight: '38px', borderRadius: '10px', border: 'none', backgroundColor: '#2557ff', color: '#fff', fontSize: '12px', fontWeight: 800, cursor: 'pointer' }}
          >
            Request sparring
          </button>
        )}
        {settings.reviewEnabled && (
          <button
            type="button"
            data-testid="open-request-review-btn"
            onClick={() => {
              setMode('review');
              setErrorMsg(null);
            }}
            style={{ flex: 1, minHeight: '38px', borderRadius: '10px', border: '1px solid #c7d2fe', backgroundColor: '#eef2ff', color: '#2557ff', fontSize: '12px', fontWeight: 800, cursor: 'pointer' }}
          >
            Request video review
          </button>
        )}
      </div>

      {mode && (
        <form onSubmit={(e) => void handleSubmit(e)} data-testid="student-request-form" style={{ display: 'flex', flexDirection: 'column', gap: '8px', padding: '10px', borderRadius: '12px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
          {mode === 'sparring' && !sparringGate.allowed && (
            <div data-testid="under18-sparring-blocked" style={{ fontSize: '12px', fontWeight: 700, color: '#b91c1c', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <ShieldAlert size={14} /> {sparringGate.reason}
            </div>
          )}

          {mode === 'sparring' ? (
            <>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} data-testid="request-sparring-date" style={{ minHeight: '36px', borderRadius: '8px', border: '1px solid #cbd5e1', padding: '0 8px', fontSize: '12px' }} />
              <select value={batch} onChange={(e) => setBatch(e.target.value)} data-testid="request-sparring-batch" style={{ minHeight: '36px', borderRadius: '8px', border: '1px solid #cbd5e1', padding: '0 8px', fontSize: '12px' }}>
                {(batchOptions.length > 0 ? batchOptions : ['Morning batch', 'Evening batch']).map((b) => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </select>
            </>
          ) : (
            <input type="url" value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)} placeholder="Paste video link (YouTube or Drive)" data-testid="request-review-url" style={{ minHeight: '36px', borderRadius: '8px', border: '1px solid #cbd5e1', padding: '0 8px', fontSize: '12px' }} />
          )}

          <input type="text" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note for coach (optional)" data-testid="request-note-input" style={{ minHeight: '36px', borderRadius: '8px', border: '1px solid #cbd5e1', padding: '0 8px', fontSize: '12px' }} />

          <div style={{ fontSize: '11px', color: '#475569', backgroundColor: '#ffffff', padding: '8px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
            <strong>Cancellation rule:</strong> {settings.cancellationRule}
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', fontWeight: 700 }}>
            <input type="checkbox" checked={ruleAccepted} data-testid="request-accept-rule" onChange={(e) => setRuleAccepted(e.target.checked)} />
            I understand the cancellation rule.
          </label>

          {mode === 'sparring' && (
            <>
              <div data-testid="sparring-waiver-box" style={{ fontSize: '11px', color: '#475569', backgroundColor: '#fffbeb', padding: '8px', borderRadius: '8px', border: '1px solid #fde68a' }}>
                <strong>Sparring waiver ({SPARRING_WAIVER_VERSION}):</strong> {SPARRING_WAIVER_TEXT}
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', fontWeight: 700 }}>
                <input type="checkbox" checked={waiverAccepted} data-testid="request-accept-waiver" onChange={(e) => setWaiverAccepted(e.target.checked)} />
                I accept the sparring waiver.
              </label>
            </>
          )}

          {errorMsg && <div role="alert" data-testid="student-request-error" style={{ fontSize: '12px', fontWeight: 700, color: '#b91c1c' }}>{errorMsg}</div>}

          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="submit"
              data-testid="submit-student-request-btn"
              disabled={(mode === 'sparring' && (!sparringGate.allowed || !waiverAccepted)) || !ruleAccepted}
              style={{ flex: 1, minHeight: '38px', borderRadius: '10px', border: 'none', backgroundColor: '#2557ff', color: '#fff', fontSize: '12px', fontWeight: 800, cursor: 'pointer' }}
            >
              Send request
            </button>
            <button type="button" onClick={() => setMode(null)} style={{ minHeight: '38px', padding: '0 12px', borderRadius: '10px', border: '1px solid #cbd5e1', backgroundColor: '#fff', fontSize: '12px', fontWeight: 800, cursor: 'pointer' }}>
              Cancel
            </button>
          </div>
        </form>
      )}

      {requests.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          {requests.map((r) => (
            <div key={r.id} data-testid={`student-request-row-${r.id}`} style={{ border: '1px solid #e2e8f0', borderRadius: '10px', padding: '8px 10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
              <div style={{ fontSize: '12px' }}>
                <strong>{r.type === 'sparring' ? 'Sparring' : 'Video review'}</strong>{' '}
                <span data-testid={`student-request-status-${r.id}`} style={{ fontWeight: 800, color: '#2557ff' }}>
                  ({r.status === 'late_cancel' ? 'Late cancel' : r.status})
                </span>
                {r.declineReason && <div style={{ fontSize: '11px', color: '#b91c1c' }}>{r.declineReason}</div>}
              </div>
              {(r.status === 'requested' || r.status === 'confirmed') && (
                <button
                  type="button"
                  data-testid={`student-cancel-req-${r.id}`}
                  onClick={() => void handleCancel(r)}
                  style={{ minHeight: '30px', padding: '2px 8px', borderRadius: '8px', border: '1px solid #fecaca', backgroundColor: '#fff1f2', color: '#b91c1c', fontSize: '11px', fontWeight: 800, cursor: 'pointer' }}
                >
                  Cancel
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
