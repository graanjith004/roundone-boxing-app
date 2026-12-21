import React, { useState } from 'react';
import { Upload, Film, CheckCircle2 } from 'lucide-react';
import {
  MAX_UPLOAD_SIZE_BYTES,
  RECORDING_INSTRUCTIONS,
  CoachUploadStatus,
} from '../../lib/videoCutPlan';

interface LongVideoUploadPanelProps {
  clubId: string;
  disabled?: boolean;
  onStartUpload?: (params: { file: File; timestamps: string }) => Promise<{ uploadId: string }>;
}

/**
 * Part 14A: Coach UI for uploading a long MP4/MOV video (max 60 min, max 1 GB)
 * to Firebase Storage for server-side cutting into drill clips.
 */
export const LongVideoUploadPanel: React.FC<LongVideoUploadPanelProps> = ({
  clubId,
  disabled = false,
  onStartUpload,
}) => {
  const [file, setFile] = useState<File | null>(null);
  const [timestamps, setTimestamps] = useState('');
  const [status, setStatus] = useState<CoachUploadStatus | null>(null);
  const [progressPct, setProgressPct] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showInstructions, setShowInstructions] = useState(false);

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
        await onStartUpload({ file, timestamps });
      }
      setProgressPct(100);
      setStatus('processing');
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
          minHeight: '40px',
          borderRadius: '10px',
          border: 'none',
          backgroundColor: file && !disabled ? '#2557ff' : '#cbd5e1',
          color: '#ffffff',
          fontSize: '12px',
          fontWeight: 800,
          cursor: file && !disabled ? 'pointer' : 'not-allowed',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '6px',
        }}
      >
        <Upload size={14} /> Upload &amp; cut into clips
      </button>
    </section>
  );
};
