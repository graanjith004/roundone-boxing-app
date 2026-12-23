/**
 * Part 14A: 2nd-gen Firebase Cloud Function (asia-south1, Node 20, 2 GiB, 540 s)
 * Triggered when a coach uploads a long video to Storage:
 *   coachUploads/{clubId}/{uploadId}/source.<ext>
 *
 * Cuts clips with ffmpeg (-ss start -to end -c copy, falling back to 720p H.264/AAC),
 * or auto-splits on scene changes + silence when no timestamps were provided,
 * uploads clips to clips/{clubId}/{clipId}.mp4, writes video docs, updates
 * coachUploads/{uploadId} status, and deletes the source file after success.
 */
import { onObjectFinalized } from 'firebase-functions/v2/storage';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import ffmpegPath from 'ffmpeg-static';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';

initializeApp();
const execFileAsync = promisify(execFile);

const AUTO_MIN_SEC = 10;
const AUTO_MAX_SEC = 180;

interface CutSegment {
  title: string;
  startSec: number;
  endSec: number;
  durationSec: number;
}

function parseTimestamp(token: string): number | null {
  const clean = token.trim();
  if (/^\d+$/.test(clean)) return Number(clean);
  const parts = clean.split(':');
  if (parts.length !== 2 && parts.length !== 3) return null;
  const nums = parts.map(Number);
  if (nums.some((n) => !Number.isFinite(n) || n < 0)) return null;
  return parts.length === 2 ? nums[0] * 60 + nums[1] : nums[0] * 3600 + nums[1] * 60 + nums[2];
}

function buildSegmentsFromTimestamps(raw: string, durationSec: number): CutSegment[] {
  const rows: { startSec: number; title: string }[] = [];
  const seen = new Set<number>();
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const m = trimmed.match(/^(\d+(?::\d{1,2}){0,2})\s*[-–—:]?\s*(.*)$/);
    if (!m) continue;
    const sec = parseTimestamp(m[1]);
    if (sec === null || seen.has(sec)) continue;
    seen.add(sec);
    rows.push({ startSec: sec, title: m[2].trim() || `Drill ${rows.length + 1}` });
  }
  rows.sort((a, b) => a.startSec - b.startSec);
  const out: CutSegment[] = [];
  for (let i = 0; i < rows.length; i += 1) {
    const startSec = rows[i].startSec;
    const endSec = Math.min(Math.floor(durationSec), i + 1 < rows.length ? rows[i + 1].startSec : Math.floor(durationSec));
    if (endSec - startSec >= AUTO_MIN_SEC) {
      out.push({ title: rows[i].title, startSec, endSec, durationSec: endSec - startSec });
    }
  }
  return out;
}

function buildSegmentsFromCuts(cuts: number[], durationSec: number): CutSegment[] {
  const total = Math.max(0, Math.floor(durationSec));
  if (total < AUTO_MIN_SEC) return [];
  const pts = Array.from(new Set(cuts.map((c) => Math.floor(c)).filter((c) => c > 0 && c < total))).sort((a, b) => a - b);
  const bounds = [0, ...pts, total];
  const merged: { startSec: number; endSec: number }[] = [];
  for (let i = 0; i < bounds.length - 1; i += 1) {
    const s = bounds[i];
    const e = bounds[i + 1];
    if (e - s < AUTO_MIN_SEC) {
      if (merged.length > 0) merged[merged.length - 1].endSec = e;
      else if (i + 2 < bounds.length) bounds[i + 1] = s;
      continue;
    }
    merged.push({ startSec: s, endSec: e });
  }
  const capped: { startSec: number; endSec: number }[] = [];
  for (const seg of merged) {
    let cur = seg.startSec;
    while (seg.endSec - cur > AUTO_MAX_SEC) {
      capped.push({ startSec: cur, endSec: cur + AUTO_MAX_SEC });
      cur += AUTO_MAX_SEC;
    }
    if (seg.endSec - cur >= AUTO_MIN_SEC) capped.push({ startSec: cur, endSec: seg.endSec });
    else if (capped.length > 0 && seg.endSec > cur) capped[capped.length - 1].endSec = seg.endSec;
  }
  return capped.map((s, idx) => ({
    title: `Drill ${idx + 1}`,
    startSec: s.startSec,
    endSec: s.endSec,
    durationSec: s.endSec - s.startSec,
  }));
}

async function probeDurationSec(bin: string, inputPath: string): Promise<number> {
  try {
    await execFileAsync(bin, ['-i', inputPath]);
  } catch (err: unknown) {
    const stderr = String((err as { stderr?: string })?.stderr ?? '');
    const match = stderr.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
    if (match) {
      return Number(match[1]) * 3600 + Number(match[2]) * 60 + Math.floor(Number(match[3]));
    }
  }
  return 0;
}

async function detectSceneAndSilenceCuts(bin: string, inputPath: string): Promise<number[]> {
  const cuts: number[] = [];
  try {
    const { stderr } = await execFileAsync(bin, [
      '-i',
      inputPath,
      '-vf',
      "select='gt(scene,0.4)',showinfo",
      '-af',
      'silencedetect=noise=-35dB:d=1.5',
      '-f',
      'null',
      '-',
    ]);
    for (const m of stderr.matchAll(/pts_time:(\d+(?:\.\d+)?)/g)) {
      cuts.push(Number(m[1]));
    }
    for (const m of stderr.matchAll(/silence_end:\s*(\d+(?:\.\d+)?)/g)) {
      cuts.push(Number(m[1]));
    }
  } catch {
    // Fallback to fixed-interval splitting if detection fails
  }
  return cuts;
}

async function cutClip(bin: string, inputPath: string, outputPath: string, startSec: number, endSec: number): Promise<void> {
  try {
    await execFileAsync(bin, [
      '-y',
      '-ss',
      String(startSec),
      '-to',
      String(endSec),
      '-i',
      inputPath,
      '-c',
      'copy',
      '-movflags',
      '+faststart',
      outputPath,
    ]);
    const st = await fs.stat(outputPath);
    if (st.size > 1024) return;
  } catch {
    // Fall back to clean re-encode
  }
  await execFileAsync(bin, [
    '-y',
    '-ss',
    String(startSec),
    '-to',
    String(endSec),
    '-i',
    inputPath,
    '-vf',
    "scale='min(1280,iw)':-2",
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '23',
    '-c:a',
    'aac',
    '-movflags',
    '+faststart',
    outputPath,
  ]);
}

export const processCoachUpload = onObjectFinalized(
  {
    region: 'asia-south1',
    memory: '2GiB',
    timeoutSeconds: 540,
  },
  async (event) => {
    const objectPath = event.data.name ?? '';
    const match = objectPath.match(/^coachUploads\/([^/]+)\/([^/]+)\/source\.[^/]+$/);
    if (!match) return;

    const [, clubId, uploadId] = match;
    const db = getFirestore();
    const bucket = getStorage().bucket(event.data.bucket);
    const uploadRef = db.collection('coachUploads').doc(uploadId);
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'roundone-cut-'));

    try {
      await uploadRef.set(
        { clubId, status: 'processing', message: 'Cutting video into clips...', updatedAt: new Date().toISOString() },
        { merge: true },
      );

      const uploadSnap = await uploadRef.get();
      const timestampsText = String(uploadSnap.data()?.timestamps ?? '').trim();
      const bin = ffmpegPath ?? 'ffmpeg';
      const localSource = path.join(tmpDir, path.basename(objectPath));
      await bucket.file(objectPath).download({ destination: localSource });

      const durationSec = await probeDurationSec(bin, localSource);
      const isShortDirectPublish = durationSec > 0 && durationSec < AUTO_MAX_SEC && !timestampsText;
      let segments: CutSegment[];
      if (isShortDirectPublish) {
        // Part 8.4: Short videos under 3 minutes skip cutting and publish directly
        segments = [
          {
            title: String(uploadSnap.data()?.title ?? 'Coach Drill'),
            startSec: 0,
            endSec: Math.max(1, Math.floor(durationSec)),
            durationSec: Math.max(1, Math.floor(durationSec)),
          },
        ];
      } else if (timestampsText) {
        segments = buildSegmentsFromTimestamps(timestampsText, durationSec);
      } else {
        const detected = await detectSceneAndSilenceCuts(bin, localSource);
        segments = buildSegmentsFromCuts(detected, durationSec);
      }

      if (segments.length === 0) {
        throw new Error('No clips of at least 10 seconds could be created from this video.');
      }

      const clipIds: string[] = [];
      for (let i = 0; i < segments.length; i += 1) {
        const seg = segments[i];
        const clipId = `clip-${uploadId}-${String(i + 1).padStart(2, '0')}`;
        const localClip = path.join(tmpDir, `${clipId}.mp4`);
        if (isShortDirectPublish) {
          await fs.copyFile(localSource, localClip);
        } else {
          await cutClip(bin, localSource, localClip, seg.startSec, seg.endSec);
        }

        const storagePath = `clips/${clubId}/${clipId}.mp4`;
        await bucket.upload(localClip, {
          destination: storagePath,
          metadata: { contentType: 'video/mp4' },
        });

        await db
          .collection('clubs')
          .doc(clubId)
          .collection('videos')
          .doc(clipId)
          .set({
            id: clipId,
            clubId,
            title: seg.title,
            startSec: seg.startSec,
            endSec: seg.endSec,
            durationSec: seg.durationSec,
            durationMin: Math.max(1, Math.round(seg.durationSec / 60)),
            storagePath,
            sourceType: 'clip',
            level: 'All Levels',
            category: 'Technique',
            status: 'ready',
            published: isShortDirectPublish,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          });
        clipIds.push(clipId);
      }

      await uploadRef.set(
        {
          clubId,
          status: 'ready',
          clipIds,
          message: `Created ${clipIds.length} clips.`,
          updatedAt: new Date().toISOString(),
        },
        { merge: true },
      );

      // Delete source file after success to save Storage cost
      await bucket.file(objectPath).delete().catch(() => undefined);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Video cutting failed.';
      await uploadRef.set(
        { clubId, status: 'failed', message, updatedAt: new Date().toISOString() },
        { merge: true },
      );
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => undefined);
    }
  },
);

export { generateVideoSubtitles } from './subtitles.js';
