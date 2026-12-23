import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Upload, Film, CheckCircle2 } from 'lucide-react';
import {
  MAX_UPLOAD_SIZE_BYTES,
  RECORDING_INSTRUCTIONS,
  CoachUploadStatus,
} from '../../lib/videoCutPlan';
import {
  ReviewableClipItem,
  renameReviewClip,
  reorderReviewClip,
  shouldSkipCuttingForShortVideo,
  subscribeToCoachUploadStatus,
  updateReviewClipCutWindow,
} from '../../lib/coachVideoUpload';

interface LongVideoUploadPanelProps {
  clubId: string;
  disabled?: boolean;
  initialReviewClips?: ReviewableClipItem[];
  onStartUpload?: (params: { file: File; timestamps: string; durationSec?: number | null }) => Promise<{ uploadId: string }>;
  onPublishClips?: (clips: ReviewableClipItem[]) => Promise<void>;
}

/**
 * Part 14A: Coach UI for uploading a long MP4/MOV video (max 60 min, max 1 GB)
 * to Firebase Storage for server-side cutting into drill clips.
 */
export const LongVideoUploadPanel: React.FC<LongVideoUploadPanelProps> = ({
  clubId,
  disabled = false,
  initialReviewClips = [],
  onStartUpload,
  onPublishClips,
}) => {
  const [file, setFile] = useState<File | null>(null);
  const [timestamps, setTimestamps] = useState('');
  const [durationSec] = useState<number | null>(null);
  const [activeUploadId, setActiveUploadId] = useState<string | null>(null);
  const [status, setStatus] = useState<CoachUploadStatus | null>(null);
  const [progressPct, setProgressPct] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showInstructions, setShowInstructions] = useState(false);
  const [reviewClips, setReviewClips] = useState<ReviewableClipItem[]>(initialReviewClips);
  const [publishedMsg, setPublishedMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!activeUploadId) return undefined;
    return subscribeToCoachUploadStatus(activeUploadId, (live) => {
      setStatus(live.status);
    });
  }, [activeUploadId]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    const picked = e.target.files?.[0] ?? null;
    if (!picked) {
      setFile(null);
      return;
    }
    if (picked.size > MAX_UPLOAD_SIZE_BYTES) {
      setErrorMsg('File exceeds the 1 GB limit. Trim or compress before uploading.');
      setFile(null);
      return;
    }
    setFile(picked);
  };

  const handleUpload = async () => {
    if (!file) return;
    setErrorMsg(null);
    setStatus('queued');
    setProgressPct(10);
    try {
      if (onStartUpload) {
        const res = await onStartUpload({ file, timestamps, durationSec });
        setActiveUploadId(res.uploadId);
      }
      setProgressPct(100);
      setStatus(shouldSkipCuttingForShortVideo(durationSec) ? 'ready' : 'processing');
    } catch (err) {
      setStatus('failed');
      setErrorMsg(err instanceof Error ? err.message : 'Upload failed.');
    }
  };

  return (
    <section
      data-testid="long-video-upload-panel"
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
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <Film size={16} color="#2557ff" />
          <strong style={{ fontSize: '14px', color: '#111318' }}>Upload a long video (auto-clips)</strong>
        </div>
        <button
          type="button"
          data-testid="toggle-recording-instructions"
          onClick={() => setShowInstructions((v) => !v)}
          style={{
            border: '1px solid #c7d2fe',
            backgroundColor: '#eef2ff',
            color: '#2557ff',
            borderRadius: '8px',
            padding: '4px 8px',
            fontSize: '11px',
            fontWeight: 800,
            cursor: 'pointer',
          }}
        >
          How to record
        </button>
      </div>

      {showInstructions && (
        <ul
          data-testid="recording-instructions-list"
          style={{
            margin: 0,
            padding: '10px 12px 10px 26px',
            borderRadius: '12px',
            backgroundColor: '#f8fafc',
            border: '1px solid #e2e8f0',
            fontSize: '12px',
            color: '#334155',
            lineHeight: 1.5,
          }}
        >
          {RECORDING_INSTRUCTIONS.map((tip) => (
            <li key={tip}>{tip}</li>
          ))}
        </ul>
      )}

      <input
        type="file"
        accept="video/mp4,video/quicktime"
        disabled={disabled}
        data-testid="long-video-file-input"
        onChange={handleFileChange}
        style={{ fontSize: '12px' }}
      />

      <textarea
        rows={3}
        value={timestamps}
        disabled={disabled}
        onChange={(e) => setTimestamps(e.target.value)}
        placeholder={'Optional drill timestamps (one per line):\n0:45 Jab-cross\n2:10 Footwork\nLeave empty for automatic detection.'}
        data-testid="long-video-timestamps-input"
        style={{
          width: '100%',
          borderRadius: '10px',
          border: '1px solid #dce3ee',
          padding: '8px 10px',
          fontSize: '12px',
          boxSizing: 'border-box',
        }}
      />

      {errorMsg && (
        <div role="alert" data-testid="long-video-upload-error" style={{ fontSize: '12px', fontWeight: 700, color: '#b91c1c' }}>
          {errorMsg}
        </div>
      )}

      {status && (
        <div data-testid="long-video-upload-status" style={{ fontSize: '12px', fontWeight: 800, color: '#1d4ed8', display: 'flex', alignItems: 'center', gap: '6px' }}>
          <CheckCircle2 size={14} />
          Status: {status} ({progressPct}%) &bull; Target: coachUploads/{clubId}
        </div>
      )}

      <button
        type="button"
        disabled={disabled || !file}
        data-testid="long-video-upload-btn"
        onClick={() => void handleUpload()}
        style={{
          minHeight: '44px',
          borderRadius: '10px',
          border: 'none',
          backgroundColor: file && !disabled ? '#2557ff' : '#cbd5e1',
          color: '#ffffff',
          fontSize: '14px',
          fontWeight: 800,
          cursor: file && !disabled ? 'pointer' : 'not-allowed',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '6px',
        }}
      >
        <Upload size={14} />{' '}
        {shouldSkipCuttingForShortVideo(durationSec)
          ? 'Upload & publish directly (< 3 min)'
          : 'Upload & cut into clips'}
      </button>

      {reviewClips.length > 0 && (
        <div
          data-testid="clip-review-list"
          style={{
            marginTop: '8px',
            borderTop: '1px solid #e2e8f0',
            paddingTop: '10px',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
            fontSize: '14px',
          }}
        >
          <strong style={{ color: '#111318' }}>Clip Review List</strong>
          {[...reviewClips]
            .sort((a, b) => a.order - b.order)
            .map((clip, idx, arr) => (
              <div
                key={clip.id}
                data-testid={`review-clip-${clip.id}`}
                style={{
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '10px',
                  padding: '10px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                }}
              >
                <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                  <input
                    type="text"
                    value={clip.title}
                    data-testid={`review-clip-title-${clip.id}`}
                    onChange={(e) => setReviewClips((prev) => renameReviewClip(prev, clip.id, e.target.value))}
                    style={{ flex: 1, minHeight: '44px', borderRadius: '8px', border: '1px solid #cbd5e1', padding: '0 8px', fontSize: '14px' }}
                  />
                  <button
                    type="button"
                    aria-label="Move clip up"
                    disabled={idx === 0}
                    onClick={() => setReviewClips((prev) => reorderReviewClip(prev, clip.id, 'up'))}
                    style={{ minWidth: '44px', minHeight: '44px', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: '#fff', cursor: 'pointer' }}
                  >
                    <ArrowUp size={15} />
                  </button>
                  <button
                    type="button"
                    aria-label="Move clip down"
                    disabled={idx === arr.length - 1}
                    onClick={() => setReviewClips((prev) => reorderReviewClip(prev, clip.id, 'down'))}
                    style={{ minWidth: '44px', minHeight: '44px', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: '#fff', cursor: 'pointer' }}
                  >
                    <ArrowDown size={15} />
                  </button>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                  <label style={{ fontSize: '14px', color: '#475569' }}>
                    Start (s)
                    <input
                      type="number"
                      min={0}
                      value={clip.startSec}
                      onChange={(e) =>
                        setReviewClips((prev) =>
                          updateReviewClipCutWindow(prev, clip.id, Number(e.target.value), clip.endSec),
                        )
                      }
                      style={{ width: '100%', minHeight: '44px', borderRadius: '8px', border: '1px solid #cbd5e1', padding: '0 8px', fontSize: '14px', boxSizing: 'border-box' }}
                    />
                  </label>
                  <label style={{ fontSize: '14px', color: '#475569' }}>
                    End (s)
                    <input
                      type="number"
                      min={1}
                      value={clip.endSec}
                      onChange={(e) =>
                        setReviewClips((prev) =>
                          updateReviewClipCutWindow(prev, clip.id, clip.startSec, Number(e.target.value)),
                        )
                      }
                      style={{ width: '100%', minHeight: '44px', borderRadius: '8px', border: '1px solid #cbd5e1', padding: '0 8px', fontSize: '14px', boxSizing: 'border-box' }}
                    />
                  </label>
                </div>
              </div>
            ))}

          {publishedMsg && (
            <div data-testid="clips-published-msg" style={{ color: '#166534', fontWeight: 800 }}>
              {publishedMsg}
            </div>
          )}

          <button
            type="button"
            data-testid="publish-clips-btn"
            onClick={async () => {
              await onPublishClips?.(reviewClips);
              setPublishedMsg(`Published ${reviewClips.length} clip(s) to club.`);
            }}
            style={{
              minHeight: '46px',
              borderRadius: '10px',
              border: 'none',
              backgroundColor: '#16a34a',
              color: '#ffffff',
              fontSize: '14px',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            Publish to club
          </button>
        </div>
      )}
    </section>
  );
};
