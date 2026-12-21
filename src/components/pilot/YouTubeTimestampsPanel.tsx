import React, { useState } from 'react';
import { Scissors, Trash2 } from 'lucide-react';
import {
  YT_AUTO_SPLIT_ONLY_MESSAGE,
  YT_UPLOAD_INSTRUCTIONS,
  fetchYouTubeVideoMeta,
  isYouTubeUrl,
  parseYouTubeTimestampsToClips,
} from '../../lib/youtubeTimestamps';
import { formatSecondsToMmSs } from '../../lib/videoTrim';
import type { VideoCutSegment } from '../../lib/videoCutPlan';

interface YouTubeTimestampsPanelProps {
  disabled?: boolean;
  onSaveClips: (url: string, clips: VideoCutSegment[]) => Promise<void>;
}

/** Part 14B: Create soft-trimmed clips from a long YouTube video's timestamps. */
export const YouTubeTimestampsPanel: React.FC<YouTubeTimestampsPanelProps> = ({
  disabled = false,
  onSaveClips,
}) => {
  const [url, setUrl] = useState('');
  const [durationMin, setDurationMin] = useState('15');
  const [rawTimestamps, setRawTimestamps] = useState('');
  const [clips, setClips] = useState<VideoCutSegment[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [showHowTo, setShowHowTo] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleLoadAndParse = async () => {
    setInfoMsg(null);
    setWarnings([]);
    if (!isYouTubeUrl(url)) {
      setInfoMsg(YT_AUTO_SPLIT_ONLY_MESSAGE);
      return;
    }

    let text = rawTimestamps;
    let durSec = Math.max(1, Number(durationMin) || 15) * 60;

    if (!text.trim()) {
      const meta = await fetchYouTubeVideoMeta(url);
      if (meta.ok) {
        text = meta.description;
        if (meta.durationSec > 0) {
          durSec = meta.durationSec;
          setDurationMin(String(Math.ceil(meta.durationSec / 60)));
        }
        setRawTimestamps(text);
      } else {
        setInfoMsg(meta.message);
        return;
      }
    }

    const parsed = parseYouTubeTimestampsToClips(text, durSec);
    if (parsed.error) {
      setInfoMsg(parsed.error);
      return;
    }
    setClips(parsed.clips);
    setWarnings(parsed.warnings);
    if (parsed.clips.length === 0) {
      setInfoMsg('No valid clips found. Write one timestamp per line, like 0:45 Jab-cross.');
    }
  };

  const handleSave = async () => {
    if (clips.length === 0) return;
    setSaving(true);
    try {
      await onSaveClips(url.trim(), clips);
      setClips([]);
      setRawTimestamps('');
      setUrl('');
      setInfoMsg('Saved clips to club library.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      data-testid="yt-timestamps-panel"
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
          <Scissors size={16} color="#2557ff" />
          <strong style={{ fontSize: '14px', color: '#111318' }}>YouTube timestamps → clips</strong>
        </div>
        <button
          type="button"
          data-testid="yt-howto-toggle"
          onClick={() => setShowHowTo((v) => !v)}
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
          How to upload a long video
        </button>
      </div>

      {showHowTo && (
        <p data-testid="yt-howto-text" style={{ margin: 0, fontSize: '12px', color: '#334155', backgroundColor: '#f8fafc', padding: '10px', borderRadius: '10px', border: '1px solid #e2e8f0', lineHeight: 1.5 }}>
          {YT_UPLOAD_INSTRUCTIONS}
        </p>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 84px', gap: '6px' }}>
        <input
          type="url"
          value={url}
          disabled={disabled}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="Paste YouTube link"
          data-testid="yt-split-url-input"
          style={{ minHeight: '36px', borderRadius: '10px', border: '1px solid #dce3ee', padding: '0 10px', fontSize: '12px' }}
        />
        <input
          type="number"
          min={1}
          max={60}
          value={durationMin}
          disabled={disabled}
          onChange={(e) => setDurationMin(e.target.value)}
          placeholder="Min"
          aria-label="Video length in minutes"
          data-testid="yt-split-duration-input"
          style={{ minHeight: '36px', borderRadius: '10px', border: '1px solid #dce3ee', padding: '0 8px', fontSize: '12px' }}
        />
      </div>

      <textarea
        rows={3}
        value={rawTimestamps}
        disabled={disabled}
        onChange={(e) => setRawTimestamps(e.target.value)}
        placeholder={'Paste the timestamps manually (or leave empty to read from YouTube):\n0:45 Jab-cross\n2:10 Footwork'}
        data-testid="yt-split-timestamps-input"
        style={{ width: '100%', borderRadius: '10px', border: '1px solid #dce3ee', padding: '8px 10px', fontSize: '12px', boxSizing: 'border-box' }}
      />

      <button
        type="button"
        disabled={disabled || !url.trim()}
        data-testid="yt-split-preview-btn"
        onClick={() => void handleLoadAndParse()}
        style={{
          minHeight: '38px',
          borderRadius: '10px',
          border: '1px solid #c7d2fe',
          backgroundColor: '#eef2ff',
          color: '#2557ff',
          fontSize: '12px',
          fontWeight: 800,
          cursor: 'pointer',
        }}
      >
        Preview clips
      </button>

      {infoMsg && (
        <div data-testid="yt-split-info" style={{ fontSize: '12px', fontWeight: 700, color: '#92400e' }}>
          {infoMsg}
        </div>
      )}

      {warnings.map((w, i) => (
        <div key={i} style={{ fontSize: '11px', color: '#b45309' }}>
          {w}
        </div>
      ))}

      {clips.length > 0 && (
        <div data-testid="yt-split-clips-list" style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          {clips.map((c, idx) => (
            <div key={`${c.startSec}-${idx}`} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <input
                type="text"
                value={c.title}
                onChange={(e) =>
                  setClips((prev) => prev.map((x, i) => (i === idx ? { ...x, title: e.target.value } : x)))
                }
                style={{ flex: 1, minHeight: '32px', borderRadius: '8px', border: '1px solid #dce3ee', padding: '0 8px', fontSize: '12px' }}
              />
              <span style={{ fontSize: '11px', fontWeight: 700, color: '#475569', whiteSpace: 'nowrap' }}>
                {formatSecondsToMmSs(c.startSec)}–{formatSecondsToMmSs(c.endSec)}
              </span>
              <button
                type="button"
                aria-label="Remove clip"
                onClick={() => setClips((prev) => prev.filter((_, i) => i !== idx))}
                style={{ border: 'none', background: 'none', color: '#dc2626', cursor: 'pointer' }}
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
          <button
            type="button"
            disabled={saving}
            data-testid="yt-split-save-btn"
            onClick={() => void handleSave()}
            style={{
              minHeight: '40px',
              borderRadius: '10px',
              border: 'none',
              backgroundColor: '#2557ff',
              color: '#ffffff',
              fontSize: '12px',
              fontWeight: 900,
              cursor: 'pointer',
            }}
          >
            {saving ? 'Saving…' : `Save clips (${clips.length})`}
          </button>
        </div>
      )}
    </section>
  );
};
