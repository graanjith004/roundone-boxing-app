import React, { useState } from 'react';
import { Captions, Sparkles, Upload } from 'lucide-react';
import {
  VideoSubtitleTracks,
  getActiveSubtitleCue,
  isValidWebVtt,
  parseWebVttCues,
} from '../../lib/videoSubtitles';

interface CoachSubtitlesEditorProps {
  videoId: string;
  tracks: VideoSubtitleTracks;
  onUploadVtt: (lang: 'en' | 'ta', vttContent: string) => Promise<void>;
  onMakeSubtitles: (params: { videoId: string; includeTamil: boolean }) => Promise<VideoSubtitleTracks>;
}

export const CoachSubtitlesEditor: React.FC<CoachSubtitlesEditorProps> = ({
  videoId,
  tracks,
  onUploadVtt,
  onMakeSubtitles,
}) => {
  const [includeTamil, setIncludeTamil] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.vtt')) {
      setErrorMsg('Please upload a .vtt (WebVTT) file.');
      return;
    }
    const text = await file.text();
    if (!isValidWebVtt(text)) {
      setErrorMsg('Invalid WebVTT file: must start with WEBVTT.');
      return;
    }
    setBusy(true);
    try {
      await onUploadVtt('en', text);
      setStatusMsg('Subtitles uploaded (.vtt).');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      data-testid="coach-subtitles-editor"
      style={{
        backgroundColor: '#f8fafc',
        border: '1px solid #e2e8f0',
        borderRadius: '14px',
        padding: '12px',
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
        fontSize: '14px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 800, color: '#111318' }}>
        <Captions size={16} color="#2557ff" /> Subtitles (WebVTT)
      </div>

      <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', minHeight: '44px', cursor: 'pointer' }}>
        <Upload size={15} />
        <span>Upload .vtt file</span>
        <input
          type="file"
          accept=".vtt,text/vtt"
          data-testid="upload-vtt-input"
          onChange={(e) => void handleFile(e)}
          style={{ fontSize: '14px' }}
        />
      </label>

      <label style={{ display: 'flex', alignItems: 'center', gap: '8px', minHeight: '44px', cursor: 'pointer' }}>
        <input
          type="checkbox"
          checked={includeTamil}
          onChange={(e) => setIncludeTamil(e.target.checked)}
          style={{ width: '18px', height: '18px' }}
        />
        <span>Include Tamil translation (optional)</span>
      </label>

      <button
        type="button"
        disabled={busy}
        data-testid="make-subtitles-btn"
        onClick={async () => {
          setBusy(true);
          setErrorMsg(null);
          setStatusMsg(null);
          try {
            await onMakeSubtitles({ videoId, includeTamil });
            setStatusMsg('Subtitles generated with Gemini (WebVTT).');
          } catch (err) {
            setErrorMsg(err instanceof Error ? err.message : 'Could not generate subtitles.');
          } finally {
            setBusy(false);
          }
        }}
        style={{
          minHeight: '44px',
          borderRadius: '10px',
          border: 'none',
          backgroundColor: '#2557ff',
          color: '#ffffff',
          fontSize: '14px',
          fontWeight: 800,
          cursor: busy ? 'not-allowed' : 'pointer',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '6px',
        }}
      >
        <Sparkles size={15} /> {busy ? 'Making subtitles...' : 'Make subtitles'}
      </button>

      {errorMsg && <div role="alert" style={{ color: '#b91c1c', fontWeight: 700 }}>{errorMsg}</div>}
      {statusMsg && <div data-testid="subtitles-status-msg" style={{ color: '#166534', fontWeight: 700 }}>{statusMsg}</div>}
      {(tracks.enVtt || tracks.taVtt) && (
        <div style={{ color: '#475569' }}>
          Available tracks: {[tracks.enVtt ? 'English' : null, tracks.taVtt ? 'Tamil' : null].filter(Boolean).join(', ')}
        </div>
      )}
    </div>
  );
};

export const VideoCcOverlayAndButton: React.FC<{
  tracks: VideoSubtitleTracks;
  currentTimeSec: number;
}> = ({ tracks, currentTimeSec }) => {
  const [ccMode, setCcMode] = useState<'off' | 'en' | 'ta'>('off');
  const hasEn = Boolean(tracks.enVtt);
  const hasTa = Boolean(tracks.taVtt);

  const cycleCc = () => {
    if (ccMode === 'off') {
      if (hasEn) setCcMode('en');
      else if (hasTa) setCcMode('ta');
    } else if (ccMode === 'en') {
      setCcMode(hasTa ? 'ta' : 'off');
    } else {
      setCcMode('off');
    }
  };

  const activeRaw = ccMode === 'en' ? tracks.enVtt : ccMode === 'ta' ? tracks.taVtt : null;
  const activeCue = activeRaw ? getActiveSubtitleCue(parseWebVttCues(activeRaw), currentTimeSec) : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
      {activeCue && (
        <div
          data-testid="video-cc-caption"
          style={{
            backgroundColor: 'rgba(15, 23, 42, 0.88)',
            color: '#ffffff',
            borderRadius: '8px',
            padding: '8px 12px',
            fontSize: '14px',
            fontWeight: 700,
            textAlign: 'center',
          }}
        >
          {activeCue.text}
        </div>
      )}
      <button
        type="button"
        disabled={!hasEn && !hasTa}
        data-testid="video-cc-btn"
        onClick={cycleCc}
        style={{
          alignSelf: 'flex-start',
          minHeight: '44px',
          padding: '0 12px',
          borderRadius: '10px',
          border: ccMode !== 'off' ? '2px solid #2557ff' : '1px solid #cbd5e1',
          backgroundColor: ccMode !== 'off' ? '#eef2ff' : '#ffffff',
          color: '#111318',
          fontSize: '14px',
          fontWeight: 800,
          cursor: hasEn || hasTa ? 'pointer' : 'not-allowed',
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
        }}
      >
        <Captions size={16} /> CC: {ccMode.toUpperCase()}
      </button>
    </div>
  );
};
