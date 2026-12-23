import { doc, onSnapshot, setDoc, writeBatch } from 'firebase/firestore';
import { getStorage, ref, uploadBytesResumable } from 'firebase/storage';
import { SHORT_VIDEO_MAX_SECONDS } from '../config/marketplace';
import { getFirebaseApp, getFirestoreDb } from './firebase';
import type { CoachUploadStatus } from './videoCutPlan';

export interface ReviewableClipItem {
  id: string;
  clubId: string;
  title: string;
  startSec: number;
  endSec: number;
  order: number;
  published: boolean;
}

export interface CoachUploadLiveState {
  uploadId: string;
  status: CoachUploadStatus;
  message?: string;
  clipIds?: string[];
  skipCutting?: boolean;
}

/** Videos under 3 minutes (180 s) skip cutting and publish directly. */
export function shouldSkipCuttingForShortVideo(durationSec: number | null | undefined): boolean {
  if (durationSec === null || durationSec === undefined || !Number.isFinite(durationSec)) {
    return false;
  }
  return durationSec > 0 && durationSec < SHORT_VIDEO_MAX_SECONDS;
}

export function renameReviewClip(
  clips: readonly ReviewableClipItem[],
  clipId: string,
  title: string,
): ReviewableClipItem[] {
  const clean = title.trim();
  if (!clean) return [...clips];
  return clips.map((c) => (c.id === clipId ? { ...c, title: clean } : c));
}

export function reorderReviewClip(
  clips: readonly ReviewableClipItem[],
  clipId: string,
  direction: 'up' | 'down',
): ReviewableClipItem[] {
  const sorted = [...clips].sort((a, b) => a.order - b.order);
  const idx = sorted.findIndex((c) => c.id === clipId);
  if (idx < 0) return sorted;
  const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (swapIdx < 0 || swapIdx >= sorted.length) return sorted;
  const copy = [...sorted];
  [copy[idx], copy[swapIdx]] = [copy[swapIdx], copy[idx]];
  return copy.map((c, i) => ({ ...c, order: i }));
}

export function updateReviewClipCutWindow(
  clips: readonly ReviewableClipItem[],
  clipId: string,
  startSec: number,
  endSec: number,
): ReviewableClipItem[] {
  const safeStart = Math.max(0, Math.floor(startSec));
  const safeEnd = Math.max(safeStart + 1, Math.floor(endSec));
  return clips.map((c) =>
    c.id === clipId ? { ...c, startSec: safeStart, endSec: safeEnd } : c,
  );
}

export async function uploadCoachVideoResumable(params: {
  clubId: string;
  ownerUid: string;
  file: File;
  timestamps: string;
  durationSec?: number | null;
  onProgress?: (pct: number) => void;
}): Promise<{ uploadId: string; skipCutting: boolean }> {
  const db = getFirestoreDb();
  const app = getFirebaseApp();
  if (!db || !app) {
    throw new Error('Firebase is not configured.');
  }
  const uploadId = `up-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const ext = params.file.name.toLowerCase().endsWith('.mov') ? 'mov' : 'mp4';
  const skipCutting = shouldSkipCuttingForShortVideo(params.durationSec);
  const nowIso = new Date().toISOString();

  await setDoc(doc(db, 'coachUploads', uploadId), {
    uploadId,
    clubId: params.clubId,
    ownerUid: params.ownerUid,
    status: 'queued',
    timestamps: params.timestamps.trim(),
    durationSec: params.durationSec ?? null,
    skipCutting,
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  const storage = getStorage(app);
  const storageRef = ref(storage, `coachUploads/${params.clubId}/${uploadId}/source.${ext}`);
  await new Promise<void>((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, params.file, {
      contentType: params.file.type || 'video/mp4',
    });
    task.on(
      'state_changed',
      (snap: { totalBytes: number; bytesTransferred: number }) => {
        const pct = snap.totalBytes > 0 ? Math.round((snap.bytesTransferred / snap.totalBytes) * 100) : 0;
        params.onProgress?.(pct);
      },
      (err: unknown) => reject(err),
      () => resolve(),
    );
  });

  return { uploadId, skipCutting };
}

export function subscribeToCoachUploadStatus(
  uploadId: string,
  onUpdate: (state: CoachUploadLiveState) => void,
): () => void {
  const db = getFirestoreDb();
  if (!db) return () => undefined;
  return onSnapshot(doc(db, 'coachUploads', uploadId), (snap) => {
    if (!snap.exists()) return;
    const data = snap.data();
    onUpdate({
      uploadId,
      status: (data.status as CoachUploadStatus) ?? 'queued',
      message: typeof data.message === 'string' ? data.message : undefined,
      clipIds: Array.isArray(data.clipIds) ? (data.clipIds as string[]) : undefined,
      skipCutting: Boolean(data.skipCutting),
    });
  });
}

export async function publishReviewedClipsToClub(
  clubId: string,
  clips: readonly ReviewableClipItem[],
): Promise<void> {
  const db = getFirestoreDb();
  if (!db) return;
  const batch = writeBatch(db);
  const nowIso = new Date().toISOString();
  for (const clip of clips) {
    batch.set(
      doc(db, 'clubs', clubId, 'videos', clip.id),
      {
        title: clip.title,
        startSec: clip.startSec,
        endSec: clip.endSec,
        order: clip.order,
        published: true,
        updatedAt: nowIso,
      },
      { merge: true },
    );
  }
  await batch.commit();
}
