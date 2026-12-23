import React, { useEffect, useMemo, useState } from 'react';
import { getFirestoreDb } from '../../lib/firebase';
import {
  ClubAssignmentDoc,
  ClubLessonItem,
  buildDefaultClubLessons,
  createAssignmentsForStudents,
} from '../../lib/coachLessonsAndAssignments';
import { VideoSubtitleTracks } from '../../lib/videoSubtitles';
import {
  LessonsAssignmentsStore,
  VideoSubtitlesStore,
  createFirestoreLessonsAssignmentsStore,
  createFirestoreVideoSubtitlesStore,
  createMemoryLessonsAssignmentsStore,
  createMemoryVideoSubtitlesStore,
} from '../../lib/marketplaceStores';
import type { Language } from '../../lib/i18n';
import { CoachAssignClipsPanel, CoachLessonsOrderPanel } from './CoachLessonsAndAssignmentsPanel';
import { CoachSubtitlesEditor } from './VideoSubtitlesControls';

export interface CoachVideosMarketplaceSectionProps {
  coachUid: string;
  clubId: string;
  students: ReadonlyArray<{ uid: string; name: string }>;
  videos: ReadonlyArray<{ id: string; title: string }>;
  language?: Language;
  lessonsStore?: LessonsAssignmentsStore;
  subtitlesStore?: VideoSubtitlesStore;
}

/**
 * Coach-side Videos tab marketplace panels:
 * 1) Club lesson order + clip/lesson assignments
 * 2) Per-video WebVTT subtitles editor (upload + graceful generateVideoSubtitles call)
 */
export const CoachVideosMarketplaceSection: React.FC<CoachVideosMarketplaceSectionProps> = ({
  coachUid,
  clubId,
  students,
  videos,
  language = 'en',
  lessonsStore,
  subtitlesStore,
}) => {
  const hasFirestore = Boolean(getFirestoreDb());
  const store = useMemo(
    () =>
      lessonsStore ??
      (hasFirestore ? createFirestoreLessonsAssignmentsStore() : createMemoryLessonsAssignmentsStore()),
    [lessonsStore, hasFirestore],
  );
  const subStore = useMemo(
    () =>
      subtitlesStore ??
      (hasFirestore ? createFirestoreVideoSubtitlesStore() : createMemoryVideoSubtitlesStore()),
    [subtitlesStore, hasFirestore],
  );

  const [lessons, setLessons] = useState<ClubLessonItem[] | null>(null);
  const [assignments, setAssignments] = useState<ClubAssignmentDoc[]>([]);
  const [tracksByVideo, setTracksByVideo] = useState<Record<string, VideoSubtitleTracks>>({});
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoadError(null);
    (async () => {
      try {
        const [loadedLessons, loadedAssignments] = await Promise.all([
          store.listLessons(clubId),
          store.listAssignmentsForClub(clubId),
        ]);
        const trackEntries = await Promise.all(
          videos.map(async (v) => [v.id, await subStore.getTracks(clubId, v.id)] as const),
        );
        if (cancelled) return;
        setLessons(loadedLessons);
        setAssignments(loadedAssignments);
        setTracksByVideo(Object.fromEntries(trackEntries));
      } catch (err) {
        if (cancelled) return;
        setLoadError(err instanceof Error ? err.message : 'Could not load lessons & subtitles.');
        setLessons(buildDefaultClubLessons());
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [store, subStore, clubId, videos]);

  if (!clubId || !coachUid) return null;
  if (!lessons) {
    return (
      <div data-testid="coach-videos-marketplace-loading" style={{ fontSize: '13px', color: '#64748b' }}>
        Loading lessons &amp; assignments…
      </div>
    );
  }

  return (
    <section
      data-testid="coach-videos-marketplace-section"
      style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}
    >
      {loadError && (
        <div
          role="alert"
          data-testid="coach-videos-marketplace-error"
          style={{ fontSize: '12px', color: '#b91c1c', backgroundColor: '#fee2e2', borderRadius: '10px', padding: '8px 10px' }}
        >
          {loadError}
        </div>
      )}

      {videos.length > 0 && (
        <div
          data-testid="coach-video-subtitles-list"
          style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}
        >
          {videos.map((v) => (
            <div key={v.id} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <div style={{ fontSize: '12px', fontWeight: 800, color: '#334155' }}>
                Subtitles for: {v.title}
              </div>
              <CoachSubtitlesEditor
                videoId={v.id}
                tracks={tracksByVideo[v.id] ?? {}}
                onUploadVtt={async (lang, vttContent) => {
                  const next = await subStore.saveTrack(clubId, v.id, lang, vttContent);
                  setTracksByVideo((prev) => ({ ...prev, [v.id]: next }));
                }}
                onMakeSubtitles={async ({ videoId, includeTamil }) => {
                  const next = await subStore.generateSubtitles({ clubId, videoId, includeTamil });
                  setTracksByVideo((prev) => ({ ...prev, [videoId]: next }));
                  return next;
                }}
              />
            </div>
          ))}
        </div>
      )}

      <CoachLessonsOrderPanel
        lessons={lessons}
        language={language}
        onChangeLessons={(next) => {
          setLessons(next);
          void store.saveLessons(clubId, next).catch((err) => {
            setLoadError(err instanceof Error ? err.message : 'Could not save lesson order.');
          });
        }}
      />

      <CoachAssignClipsPanel
        students={students}
        assignments={assignments}
        onAssign={async ({ studentUids, title, note, dueDate }) => {
          const picked = students.filter((s) => studentUids.includes(s.uid));
          const created = createAssignmentsForStudents({
            clubId,
            coachUid,
            students: picked,
            title,
            note,
            dueDate,
          });
          await store.saveAssignments(clubId, created);
          setAssignments((prev) => [...prev, ...created]);
        }}
      />
    </section>
  );
};
