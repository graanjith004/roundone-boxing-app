import React, { useEffect, useState } from 'react';
import { Calendar, Film, Link2, RotateCcw, Upload, Video } from 'lucide-react';
import { THIRTY_DAY_PLAN } from '../../data/thirtyDayPlan';
import { LIMITLESS_BOXING_CLUB_ID, LIMITLESS_BOXING_MOVESET } from '../../data/clubs';
import { resolvePublicUrl } from '../../data/workouts';
import {
  ClubPlanMediaDoc,
  DEFAULT_LIMITLESS_PLAN_MEDIA,
  PlanMediaSourceType,
  buildYouTubeEmbedUrl,
} from '../../lib/planMedia';
import {
  FirestoreClubVideoDoc,
  FirestoreUserDoc,
  StoreBackend,
  revertClubPlanMediaToGifAsCoach,
  saveClubPlanMediaAsCoach,
} from '../../lib/firestoreStore';
import { LongVideoUploadPanel } from './LongVideoUploadPanel';

export interface CoachPlanMediaManagerProps {
  clubId: string;
  coachUser: FirestoreUserDoc;
  coachName: string;
  clubVideos: readonly FirestoreClubVideoDoc[];
  backend: StoreBackend;
  disabled?: boolean;
  /** Whether the long-video upload Cloud Function is deployed in this environment. */
  uploadFunctionDeployed?: boolean;
  onChanged?: () => void;
}

export const CoachPlanMediaManager: React.FC<CoachPlanMediaManagerProps> = ({
  clubId,
  coachUser,
  coachName,
  clubVideos,
  backend,
  disabled = false,
  uploadFunctionDeployed = false,
  onChanged,
}) => {
  const [planMediaMap, setPlanMediaMap] = useState<Record<number, ClubPlanMediaDoc>>({});
  const [editingDay, setEditingDay] = useState<number | null>(null);
  const [sourceType, setSourceType] = useState<PlanMediaSourceType>('clip');
  const [selectedClipUrl, setSelectedClipUrl] = useState<string>('');
  const [selectedClipTitle, setSelectedClipTitle] = useState<string>('');
  const [selectedClipPoster, setSelectedClipPoster] = useState<string | null>(null);
  const [selectedClubVideoId, setSelectedClubVideoId] = useState<string | null>(null);
  const [youtubeUrl, setYoutubeUrl] = useState<string>('');
  const [startSecInput, setStartSecInput] = useState<string>('');
  const [endSecInput, setEndSecInput] = useState<string>('');
  const [titleInput, setTitleInput] = useState<string>('');
  const [saving, setSaving] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!backend.listClubPlanMedia) return;
      try {
        const docs = await backend.listClubPlanMedia(clubId);
        if (!active) return;
        const map: Record<number, ClubPlanMediaDoc> = {};
        for (const d of docs) {
          map[d.day] = d;
        }
        setPlanMediaMap(map);
      } catch {
        // ignore read error
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [backend, clubId]);

  // Available club clips: club's saved videos + Limitless bundled clips if this is limitless-boxing
  const clubClipOptions: {
    id: string;
    title: string;
    videoUrl?: string;
    youtubeUrl?: string;
    posterUrl?: string;
    startSec?: number | null;
    endSec?: number | null;
  }[] = [
    ...clubVideos.map((v) => ({
      id: v.id,
      title: v.title,
      videoUrl: v.sourceType === 'drive' ? v.url : undefined,
      youtubeUrl: v.sourceType === 'youtube' ? v.url : undefined,
      startSec: v.startSec ?? null,
      endSec: v.endSec ?? null,
    })),
    ...(clubId === LIMITLESS_BOXING_CLUB_ID
      ? LIMITLESS_BOXING_MOVESET.moves.map((m) => ({
          id: m.id,
          title: m.name,
          videoUrl: m.videoUrl,
          posterUrl: m.posterUrl,
        }))
      : []),
  ];

  const getEffectiveDayMedia = (day: number): { media: ClubPlanMediaDoc | null; isOverride: boolean } => {
    if (planMediaMap[day]) {
      return { media: planMediaMap[day], isOverride: true };
    }
    if (clubId === LIMITLESS_BOXING_CLUB_ID && DEFAULT_LIMITLESS_PLAN_MEDIA[day]) {
      return { media: DEFAULT_LIMITLESS_PLAN_MEDIA[day], isOverride: false };
    }
    return { media: null, isOverride: false };
  };

  const openEditor = (dayNum: number) => {
    const existing = getEffectiveDayMedia(dayNum).media;
    const dayObj = THIRTY_DAY_PLAN.find((d) => d.day === dayNum);
    setEditingDay(dayNum);
    setError(null);
    setStatusMsg(null);
    if (existing) {
      setSourceType(existing.sourceType);
      setTitleInput(existing.title);
      setYoutubeUrl(existing.youtubeUrl ?? '');
      setStartSecInput(existing.startSec != null ? String(existing.startSec) : '');
      setEndSecInput(existing.endSec != null ? String(existing.endSec) : '');
      setSelectedClipUrl(existing.videoUrl ?? '');
      setSelectedClipTitle(existing.title);
      setSelectedClipPoster(existing.posterUrl ?? null);
      setSelectedClubVideoId(existing.clubVideoId ?? null);
    } else {
      setSourceType(clubClipOptions.length > 0 ? 'clip' : 'youtube');
      setTitleInput(dayObj ? `Day ${dayNum}: ${dayObj.title}` : `Day ${dayNum} coach video`);
      setYoutubeUrl('');
      setStartSecInput('');
      setEndSecInput('');
      const first = clubClipOptions[0];
      setSelectedClipUrl(first?.videoUrl ?? '');
      setSelectedClipTitle(first?.title ?? '');
      setSelectedClipPoster(first?.posterUrl ?? null);
      setSelectedClubVideoId(first?.id ?? null);
    }
  };

  const parsedStart = startSecInput.trim() === '' ? null : Number(startSecInput);
  const parsedEnd = endSecInput.trim() === '' ? null : Number(endSecInput);
  const previewYoutubeUrl =
    sourceType === 'youtube' ? buildYouTubeEmbedUrl(youtubeUrl, parsedStart, parsedEnd) : null;
  const previewClipSrc =
    sourceType === 'clip' && selectedClipUrl
      ? selectedClipUrl.startsWith('http://') || selectedClipUrl.startsWith('https://')
        ? selectedClipUrl
        : resolvePublicUrl(selectedClipUrl)
      : null;

  const canSaveDraft =
    editingDay !== null &&
    !disabled &&
    !saving &&
    (sourceType === 'youtube' ? Boolean(previewYoutubeUrl) : Boolean(selectedClipUrl));

  const handleSave = async () => {
    if (editingDay === null || !canSaveDraft) return;
    setSaving(true);
    setError(null);
    try {
      const saved = await saveClubPlanMediaAsCoach(
        coachUser,
        clubId,
        {
          day: editingDay,
          sourceType,
          title: (titleInput.trim() || selectedClipTitle || `Day ${editingDay} coach video`).trim(),
          videoUrl: sourceType === 'youtube' ? null : selectedClipUrl || null,
          posterUrl: sourceType === 'clip' ? selectedClipPoster : null,
          youtubeUrl: sourceType === 'youtube' ? youtubeUrl.trim() : null,
          startSec: parsedStart !== null && Number.isFinite(parsedStart) ? parsedStart : null,
          endSec: parsedEnd !== null && Number.isFinite(parsedEnd) ? parsedEnd : null,
          clubVideoId: sourceType === 'clip' ? selectedClubVideoId : null,
          coachName,
        },
        backend,
      );
      setPlanMediaMap((prev) => ({ ...prev, [editingDay]: saved }));
      setStatusMsg(`Saved coach video for Day ${editingDay}.`);
      setEditingDay(null);
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save video for this day.');
    } finally {
      setSaving(false);
    }
  };

  const handleRevertToGif = async (dayNum: number) => {
    if (disabled) return;
    setSaving(true);
    setError(null);
    try {
      await revertClubPlanMediaToGifAsCoach(coachUser, clubId, dayNum, backend);
      setPlanMediaMap((prev) => {
        const next = { ...prev };
        delete next[dayNum];
        return next;
      });
      setStatusMsg(`Day ${dayNum} reverted to built-in GIF.`);
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not revert day to GIF.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      data-testid="coach-30day-plan-section"
      style={{
        backgroundColor: '#ffffff',
        border: '1px solid #dbe4ff',
        borderRadius: '18px',
        padding: '14px',
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
          <Calendar size={16} color="#2557ff" />
          <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 900, color: '#111318' }}>
            30-day plan
          </h3>
        </div>
        <span style={{ fontSize: '11px', fontWeight: 800, color: '#64748b' }}>
          Saved per club
        </span>
      </div>

      <p style={{ margin: 0, fontSize: '12px', color: '#475569', lineHeight: 1.45 }}>
        Replace any day&apos;s built-in GIF with your own coaching video. Your students see your video in Train; other clubs and built-in GIFs are never changed.
      </p>

      {statusMsg && (
        <div
          data-testid="coach-plan-media-status"
          style={{
            backgroundColor: '#ecfdf5',
            border: '1px solid #86efac',
            color: '#15803d',
            borderRadius: '10px',
            padding: '8px 10px',
            fontSize: '12px',
            fontWeight: 800,
          }}
        >
          {statusMsg}
        </div>
      )}

      {error && (
        <div
          role="alert"
          data-testid="coach-plan-media-error"
          style={{
            backgroundColor: '#fff1f2',
            border: '1px solid #fecaca',
            color: '#b91c1c',
            borderRadius: '10px',
            padding: '8px 10px',
            fontSize: '12px',
            fontWeight: 800,
          }}
        >
          {error}
        </div>
      )}

      {/* Editor drawer for the selected day */}
      {editingDay !== null && (
        <div
          data-testid="coach-plan-day-editor"
          style={{
            backgroundColor: '#f8fafc',
            border: '1.5px solid #2557ff',
            borderRadius: '16px',
            padding: '12px',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong style={{ fontSize: '14px', color: '#111318' }}>
              Day {editingDay} · Choose video source
            </strong>
            <button
              type="button"
              onClick={() => setEditingDay(null)}
              style={{
                background: 'none',
                border: 'none',
                color: '#64748b',
                fontSize: '12px',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              Cancel
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '6px' }}>
            <button
              type="button"
              data-testid="source-tab-clip"
              onClick={() => setSourceType('clip')}
              style={{
                minHeight: '38px',
                borderRadius: '10px',
                border: sourceType === 'clip' ? 'none' : '1px solid #cbd5e1',
                backgroundColor: sourceType === 'clip' ? '#2557ff' : '#ffffff',
                color: sourceType === 'clip' ? '#ffffff' : '#334155',
                fontSize: '12px',
                fontWeight: 800,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '4px',
              }}
            >
              <Film size={13} /> Club clip
            </button>
            <button
              type="button"
              data-testid="source-tab-youtube"
              onClick={() => setSourceType('youtube')}
              style={{
                minHeight: '38px',
                borderRadius: '10px',
                border: sourceType === 'youtube' ? 'none' : '1px solid #cbd5e1',
                backgroundColor: sourceType === 'youtube' ? '#2557ff' : '#ffffff',
                color: sourceType === 'youtube' ? '#ffffff' : '#334155',
                fontSize: '12px',
                fontWeight: 800,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '4px',
              }}
            >
              <Link2 size={13} /> YouTube
            </button>
            <button
              type="button"
              data-testid="source-tab-upload"
              onClick={() => setSourceType('upload')}
              style={{
                minHeight: '38px',
                borderRadius: '10px',
                border: sourceType === 'upload' ? 'none' : '1px solid #cbd5e1',
                backgroundColor: sourceType === 'upload' ? '#2557ff' : '#ffffff',
                color: sourceType === 'upload' ? '#ffffff' : '#334155',
                fontSize: '12px',
                fontWeight: 800,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '4px',
              }}
            >
              <Upload size={13} /> Upload
            </button>
          </div>

          <input
            type="text"
            value={titleInput}
            onChange={(e) => setTitleInput(e.target.value)}
            placeholder="Video title shown to students"
            data-testid="coach-plan-title-input"
            style={{
              width: '100%',
              minHeight: '40px',
              borderRadius: '10px',
              border: '1px solid #cbd5e1',
              padding: '0 10px',
              fontSize: '13px',
              boxSizing: 'border-box',
            }}
          />

          {sourceType === 'clip' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {clubClipOptions.length === 0 ? (
                <div style={{ fontSize: '12px', color: '#64748b' }}>
                  No clips in your club library yet. Use a YouTube link or add a club video below.
                </div>
              ) : (
                <select
                  data-testid="coach-plan-clip-select"
                  value={selectedClubVideoId ?? ''}
                  onChange={(e) => {
                    const picked = clubClipOptions.find((c) => c.id === e.target.value);
                    if (picked) {
                      setSelectedClubVideoId(picked.id);
                      setSelectedClipUrl(picked.videoUrl ?? picked.youtubeUrl ?? '');
                      setSelectedClipTitle(picked.title);
                      setSelectedClipPoster(picked.posterUrl ?? null);
                      setTitleInput(picked.title);
                    }
                  }}
                  style={{
                    width: '100%',
                    minHeight: '42px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    padding: '0 10px',
                    fontSize: '13px',
                    backgroundColor: '#ffffff',
                  }}
                >
                  {clubClipOptions.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.title}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          {sourceType === 'youtube' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <input
                type="url"
                value={youtubeUrl}
                onChange={(e) => setYoutubeUrl(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=..."
                data-testid="coach-plan-youtube-input"
                style={{
                  width: '100%',
                  minHeight: '40px',
                  borderRadius: '10px',
                  border: '1px solid #cbd5e1',
                  padding: '0 10px',
                  fontSize: '13px',
                  boxSizing: 'border-box',
                }}
              />
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: '8px' }}>
                <input
                  type="number"
                  min={0}
                  value={startSecInput}
                  onChange={(e) => setStartSecInput(e.target.value)}
                  placeholder="Start (sec)"
                  data-testid="coach-plan-start-sec"
                  style={{
                    width: '100%',
                    minWidth: 0,
                    boxSizing: 'border-box',
                    minHeight: '38px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    padding: '0 10px',
                    fontSize: '13px',
                  }}
                />
                <input
                  type="number"
                  min={0}
                  value={endSecInput}
                  onChange={(e) => setEndSecInput(e.target.value)}
                  placeholder="End (sec)"
                  data-testid="coach-plan-end-sec"
                  style={{
                    width: '100%',
                    minWidth: 0,
                    boxSizing: 'border-box',
                    minHeight: '38px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    padding: '0 10px',
                    fontSize: '13px',
                  }}
                />
              </div>
            </div>
          )}

          {sourceType === 'upload' && (
            <div data-testid="coach-plan-upload-notice" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {!uploadFunctionDeployed && (
                <div
                  style={{
                    backgroundColor: '#fffbeb',
                    border: '1px solid #fde68a',
                    color: '#92400e',
                    borderRadius: '10px',
                    padding: '8px 10px',
                    fontSize: '12px',
                    fontWeight: 700,
                    lineHeight: 1.4,
                  }}
                >
                  The video upload &amp; clip-cutting Cloud Function is not deployed in this environment yet. You can still use a Club clip or YouTube link right now.
                </div>
              )}
              <LongVideoUploadPanel clubId={clubId} disabled={disabled} />
            </div>
          )}

          {/* Student preview before saving */}
          {(previewYoutubeUrl || previewClipSrc) && (
            <div
              data-testid="coach-plan-student-preview"
              style={{
                backgroundColor: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: '12px',
                padding: '10px',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
              }}
            >
              <span style={{ fontSize: '11px', fontWeight: 900, color: '#2557ff' }}>
                STUDENT PREVIEW (DAY {editingDay})
              </span>
              {previewYoutubeUrl ? (
                <div style={{ width: '100%', aspectRatio: '16 / 9', borderRadius: '10px', overflow: 'hidden', backgroundColor: '#0f172a' }}>
                  <iframe
                    src={previewYoutubeUrl}
                    title={`Day ${editingDay} preview`}
                    style={{ width: '100%', height: '100%', border: 'none' }}
                  />
                </div>
              ) : (
                <div style={{ width: '100%', aspectRatio: '16 / 9', borderRadius: '10px', overflow: 'hidden', backgroundColor: '#0f172a' }}>
                  <video
                    src={previewClipSrc ?? undefined}
                    controls
                    playsInline
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            disabled={!canSaveDraft}
            onClick={() => void handleSave()}
            data-testid="coach-plan-save-btn"
            style={{
              minHeight: '44px',
              borderRadius: '12px',
              border: 'none',
              backgroundColor: canSaveDraft ? '#2557ff' : '#cbd5e1',
              color: '#ffffff',
              fontSize: '14px',
              fontWeight: 800,
              cursor: canSaveDraft ? 'pointer' : 'not-allowed',
            }}
          >
            {saving ? 'Saving...' : `Save for Day ${editingDay}`}
          </button>
        </div>
      )}

      {/* 30-day list */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '440px', overflowY: 'auto' }}>
        {THIRTY_DAY_PLAN.map((dayObj) => {
          const { media, isOverride } = getEffectiveDayMedia(dayObj.day);
          const hasVideo = Boolean(media);
          return (
            <div
              key={dayObj.day}
              data-testid={`coach-plan-day-row-${dayObj.day}`}
              style={{
                borderRadius: '12px',
                border: hasVideo ? '1px solid #bfdbfe' : '1px solid #e2e8f0',
                backgroundColor: hasVideo ? '#f8faff' : '#ffffff',
                padding: '10px 12px',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '13px', fontWeight: 900, color: '#111318' }}>
                    Day {dayObj.day}: {dayObj.title}
                  </div>
                  <div style={{ fontSize: '11px', fontWeight: 700, color: hasVideo ? '#1e40af' : '#64748b', marginTop: '2px' }}>
                    {hasVideo ? `Coach video: ${media!.title}` : 'Built-in GIF'}
                  </div>
                </div>
                <span
                  style={{
                    fontSize: '10px',
                    fontWeight: 800,
                    padding: '2px 7px',
                    borderRadius: '999px',
                    backgroundColor: hasVideo ? '#dbeafe' : '#f1f5f9',
                    color: hasVideo ? '#1d4ed8' : '#475569',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {hasVideo ? 'Video' : 'GIF'}
                </span>
              </div>

              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {!hasVideo ? (
                  <button
                    type="button"
                    disabled={disabled}
                    data-testid={`coach-replace-gif-btn-${dayObj.day}`}
                    onClick={() => openEditor(dayObj.day)}
                    style={{
                      minHeight: '34px',
                      padding: '4px 10px',
                      borderRadius: '9px',
                      border: 'none',
                      backgroundColor: '#2557ff',
                      color: '#ffffff',
                      fontSize: '12px',
                      fontWeight: 800,
                      cursor: disabled ? 'not-allowed' : 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                    }}
                  >
                    <Video size={13} /> Replace GIF with my video
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={disabled}
                      data-testid={`coach-change-video-btn-${dayObj.day}`}
                      onClick={() => openEditor(dayObj.day)}
                      style={{
                        minHeight: '34px',
                        padding: '4px 10px',
                        borderRadius: '9px',
                        border: '1px solid #cbd5e1',
                        backgroundColor: '#ffffff',
                        color: '#111318',
                        fontSize: '12px',
                        fontWeight: 800,
                        cursor: disabled ? 'not-allowed' : 'pointer',
                      }}
                    >
                      Change video
                    </button>
                    {isOverride && (
                      <button
                        type="button"
                        disabled={disabled || saving}
                        data-testid={`coach-use-gif-btn-${dayObj.day}`}
                        onClick={() => void handleRevertToGif(dayObj.day)}
                        style={{
                          minHeight: '34px',
                          padding: '4px 10px',
                          borderRadius: '9px',
                          border: '1px solid #fecaca',
                          backgroundColor: '#fff1f2',
                          color: '#b91c1c',
                          fontSize: '12px',
                          fontWeight: 800,
                          cursor: disabled || saving ? 'not-allowed' : 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                        }}
                      >
                        <RotateCcw size={12} /> Use GIF again
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
