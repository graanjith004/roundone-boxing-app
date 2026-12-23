import {
  Firestore,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { getFirestoreDb } from './firebase';
import {
  ClubAssignmentDoc,
  ClubLessonItem,
  buildDefaultClubLessons,
  markAssignmentCompleted,
} from './coachLessonsAndAssignments';
import { VideoSubtitleTracks } from './videoSubtitles';
import {
  ChatMessageDoc,
  GymJoinCodeDoc,
  buildChatThreadId,
  generateGymJoinCode,
} from './whatsappAndChat';
import { DisputeDoc, ReviewDoc } from './fairRules';

// ============================================================================
// 1. Lessons & Assignments Store
// ============================================================================
export interface LessonsAssignmentsStore {
  listLessons(clubId: string): Promise<ClubLessonItem[]>;
  saveLessons(clubId: string, lessons: ClubLessonItem[]): Promise<void>;
  listAssignmentsForClub(clubId: string): Promise<ClubAssignmentDoc[]>;
  listAssignmentsForStudent(clubId: string, studentUid: string): Promise<ClubAssignmentDoc[]>;
  saveAssignments(clubId: string, assignments: ClubAssignmentDoc[]): Promise<void>;
  markAssignmentDone(clubId: string, assignmentId: string): Promise<void>;
}

export function createMemoryLessonsAssignmentsStore(seed?: {
  lessonsByClub?: Record<string, ClubLessonItem[]>;
  assignmentsByClub?: Record<string, ClubAssignmentDoc[]>;
}): LessonsAssignmentsStore {
  const lessonsMap = new Map<string, ClubLessonItem[]>(
    Object.entries(seed?.lessonsByClub ?? {}).map(([k, v]) => [k, v.map((x) => ({ ...x }))]),
  );
  const assignmentsMap = new Map<string, ClubAssignmentDoc[]>(
    Object.entries(seed?.assignmentsByClub ?? {}).map(([k, v]) => [k, v.map((x) => ({ ...x }))]),
  );

  return {
    async listLessons(clubId) {
      const existing = lessonsMap.get(clubId);
      if (!existing || existing.length === 0) return buildDefaultClubLessons();
      return existing.map((l) => ({ ...l }));
    },
    async saveLessons(clubId, lessons) {
      lessonsMap.set(clubId, lessons.map((l) => ({ ...l })));
    },
    async listAssignmentsForClub(clubId) {
      return (assignmentsMap.get(clubId) ?? []).map((a) => ({ ...a }));
    },
    async listAssignmentsForStudent(clubId, studentUid) {
      return (assignmentsMap.get(clubId) ?? [])
        .filter((a) => a.studentUid === studentUid)
        .map((a) => ({ ...a }));
    },
    async saveAssignments(clubId, assignments) {
      const prev = assignmentsMap.get(clubId) ?? [];
      const next = [...prev];
      for (const a of assignments) {
        const idx = next.findIndex((x) => x.id === a.id);
        if (idx >= 0) next[idx] = { ...a };
        else next.push({ ...a });
      }
      assignmentsMap.set(clubId, next);
    },
    async markAssignmentDone(clubId, assignmentId) {
      const prev = assignmentsMap.get(clubId) ?? [];
      assignmentsMap.set(
        clubId,
        prev.map((a) => (a.id === assignmentId ? markAssignmentCompleted(a) : a)),
      );
    },
  };
}

export function createFirestoreLessonsAssignmentsStore(dbArg?: Firestore | null): LessonsAssignmentsStore {
  const db = dbArg ?? getFirestoreDb();
  if (!db) return createMemoryLessonsAssignmentsStore();
  return {
    async listLessons(clubId) {
      const snap = await getDocs(collection(db, 'clubs', clubId, 'lessons'));
      if (snap.empty) return buildDefaultClubLessons();
      return snap.docs.map((d) => d.data() as ClubLessonItem).sort((a, b) => a.order - b.order);
    },
    async saveLessons(clubId, lessons) {
      await Promise.all(
        lessons.map((l) => setDoc(doc(db, 'clubs', clubId, 'lessons', l.id), l)),
      );
    },
    async listAssignmentsForClub(clubId) {
      const snap = await getDocs(collection(db, 'clubs', clubId, 'assignments'));
      return snap.docs.map((d) => d.data() as ClubAssignmentDoc);
    },
    async listAssignmentsForStudent(clubId, studentUid) {
      const snap = await getDocs(
        query(collection(db, 'clubs', clubId, 'assignments'), where('studentUid', '==', studentUid)),
      );
      return snap.docs.map((d) => d.data() as ClubAssignmentDoc);
    },
    async saveAssignments(clubId, assignments) {
      await Promise.all(
        assignments.map((a) => setDoc(doc(db, 'clubs', clubId, 'assignments', a.id), a)),
      );
    },
    async markAssignmentDone(clubId, assignmentId) {
      await updateDoc(doc(db, 'clubs', clubId, 'assignments', assignmentId), {
        completed: true,
        completedAt: new Date().toISOString(),
      });
    },
  };
}

// ============================================================================
// 2. Video Subtitles Store
// ============================================================================
export interface VideoSubtitlesStore {
  getTracks(clubId: string, videoId: string): Promise<VideoSubtitleTracks>;
  saveTrack(clubId: string, videoId: string, lang: 'en' | 'ta', vttContent: string): Promise<VideoSubtitleTracks>;
  generateSubtitles(params: { clubId: string; videoId: string; includeTamil: boolean }): Promise<VideoSubtitleTracks>;
}

export function createMemoryVideoSubtitlesStore(
  seed?: Record<string, VideoSubtitleTracks>,
  generatorOverride?: (params: { clubId: string; videoId: string; includeTamil: boolean }) => Promise<VideoSubtitleTracks>,
): VideoSubtitlesStore {
  const map = new Map<string, VideoSubtitleTracks>(
    Object.entries(seed ?? {}).map(([k, v]) => [k, { ...v }]),
  );
  return {
    async getTracks(clubId, videoId) {
      return { ...(map.get(`${clubId}__${videoId}`) ?? {}) };
    },
    async saveTrack(clubId, videoId, lang, vttContent) {
      const key = `${clubId}__${videoId}`;
      const prev = map.get(key) ?? {};
      const next: VideoSubtitleTracks = lang === 'en' ? { ...prev, enVtt: vttContent } : { ...prev, taVtt: vttContent };
      map.set(key, next);
      return { ...next };
    },
    async generateSubtitles(params) {
      if (generatorOverride) {
        const generated = await generatorOverride(params);
        map.set(`${params.clubId}__${params.videoId}`, { ...generated });
        return { ...generated };
      }
      throw new Error('Automatic subtitle generation is not deployed yet. Upload a .vtt file instead.');
    },
  };
}

export function createFirestoreVideoSubtitlesStore(dbArg?: Firestore | null): VideoSubtitlesStore {
  const db = dbArg ?? getFirestoreDb();
  if (!db) return createMemoryVideoSubtitlesStore();
  return {
    async getTracks(clubId, videoId) {
      const snap = await getDoc(doc(db, 'clubs', clubId, 'videos', videoId));
      const data = snap.exists() ? (snap.data() as { subtitles?: VideoSubtitleTracks }) : null;
      return { ...(data?.subtitles ?? {}) };
    },
    async saveTrack(clubId, videoId, lang, vttContent) {
      const ref = doc(db, 'clubs', clubId, 'videos', videoId);
      const snap = await getDoc(ref);
      const prev = snap.exists() ? ((snap.data() as { subtitles?: VideoSubtitleTracks }).subtitles ?? {}) : {};
      const next: VideoSubtitleTracks = lang === 'en' ? { ...prev, enVtt: vttContent } : { ...prev, taVtt: vttContent };
      await setDoc(ref, { subtitles: next }, { merge: true });
      return next;
    },
    async generateSubtitles({ clubId, videoId, includeTamil }) {
      const resp = await fetch('/api/generateVideoSubtitles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clubId, videoId, includeTamil }),
      });
      if (!resp.ok) {
        throw new Error('Automatic subtitle generation is unavailable right now. You can upload a .vtt file instead.');
      }
      const tracks = (await resp.json()) as VideoSubtitleTracks;
      await setDoc(doc(db, 'clubs', clubId, 'videos', videoId), { subtitles: tracks }, { merge: true });
      return tracks;
    },
  };
}

// ============================================================================
// 3. Gym Join Codes & 1:1 Coach-Student Chat Store
// ============================================================================
export interface WhatsAppChatStore {
  listJoinCodesForCoach(coachUid: string, clubId: string): Promise<GymJoinCodeDoc[]>;
  getJoinCodeForStudent(clubId: string, studentUid: string): Promise<GymJoinCodeDoc | null>;
  issueJoinCode(params: {
    clubId: string;
    coachUid: string;
    studentUid: string;
    studentName: string;
    discountPercent: number;
  }): Promise<GymJoinCodeDoc>;
  redeemJoinCode(coachUid: string, code: string): Promise<void>;
  listMessages(coachUid: string, studentUid: string): Promise<ChatMessageDoc[]>;
  sendMessage(params: {
    coachUid: string;
    studentUid: string;
    senderUid: string;
    text: string;
  }): Promise<ChatMessageDoc>;
  reportMessage(coachUid: string, studentUid: string, messageId: string, reporterUid: string): Promise<void>;
}

export function createMemoryWhatsAppChatStore(seed?: {
  joinCodes?: GymJoinCodeDoc[];
  messages?: ChatMessageDoc[];
}): WhatsAppChatStore {
  const codes = new Map<string, GymJoinCodeDoc>((seed?.joinCodes ?? []).map((c) => [c.code, { ...c }]));
  const threads = new Map<string, ChatMessageDoc[]>();
  for (const m of seed?.messages ?? []) {
    const list = threads.get(m.threadId) ?? [];
    list.push({ ...m });
    threads.set(m.threadId, list);
  }

  return {
    async listJoinCodesForCoach(coachUid, clubId) {
      return Array.from(codes.values())
        .filter((c) => c.coachUid === coachUid && c.clubId === clubId)
        .map((c) => ({ ...c }));
    },
    async getJoinCodeForStudent(clubId, studentUid) {
      const found = Array.from(codes.values()).find(
        (c) => c.clubId === clubId && c.studentUid === studentUid,
      );
      return found ? { ...found } : null;
    },
    async issueJoinCode({ clubId, coachUid, studentUid, studentName, discountPercent }) {
      const code = generateGymJoinCode(clubId, studentUid);
      const docData: GymJoinCodeDoc = {
        code,
        clubId,
        coachUid,
        studentUid,
        studentName,
        discountPercent,
        status: 'issued',
        usedAt: null,
        createdAt: new Date().toISOString(),
      };
      codes.set(code, docData);
      return { ...docData };
    },
    async redeemJoinCode(coachUid, code) {
      const clean = code.trim().toUpperCase();
      const existing = codes.get(clean);
      if (!existing || existing.coachUid !== coachUid) {
        throw new Error('Join code not found for this club.');
      }
      codes.set(clean, { ...existing, status: 'used', usedAt: new Date().toISOString() });
    },
    async listMessages(coachUid, studentUid) {
      const tid = buildChatThreadId(coachUid, studentUid);
      return (threads.get(tid) ?? []).map((m) => ({ ...m }));
    },
    async sendMessage({ coachUid, studentUid, senderUid, text }) {
      const threadId = buildChatThreadId(coachUid, studentUid);
      const msg: ChatMessageDoc = {
        id: `msg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        threadId,
        coachUid,
        studentUid,
        senderUid,
        text,
        reported: false,
        reportedByUid: null,
        createdAt: new Date().toISOString(),
      };
      const list = threads.get(threadId) ?? [];
      list.push(msg);
      threads.set(threadId, list);
      return { ...msg };
    },
    async reportMessage(coachUid, studentUid, messageId, reporterUid) {
      const threadId = buildChatThreadId(coachUid, studentUid);
      const list = threads.get(threadId) ?? [];
      threads.set(
        threadId,
        list.map((m) => (m.id === messageId ? { ...m, reported: true, reportedByUid: reporterUid } : m)),
      );
    },
  };
}

export function createFirestoreWhatsAppChatStore(dbArg?: Firestore | null): WhatsAppChatStore {
  const db = dbArg ?? getFirestoreDb();
  if (!db) return createMemoryWhatsAppChatStore();
  return {
    async listJoinCodesForCoach(coachUid, clubId) {
      const snap = await getDocs(
        query(collection(db, 'gymJoinCodes'), where('coachUid', '==', coachUid)),
      );
      return snap.docs
        .map((d) => d.data() as GymJoinCodeDoc)
        .filter((c) => c.clubId === clubId);
    },
    async getJoinCodeForStudent(clubId, studentUid) {
      const snap = await getDocs(
        query(collection(db, 'gymJoinCodes'), where('studentUid', '==', studentUid)),
      );
      const found = snap.docs
        .map((d) => d.data() as GymJoinCodeDoc)
        .find((c) => c.clubId === clubId);
      return found ?? null;
    },
    async issueJoinCode({ clubId, coachUid, studentUid, studentName, discountPercent }) {
      const code = generateGymJoinCode(clubId, studentUid);
      const docData: GymJoinCodeDoc = {
        code,
        clubId,
        coachUid,
        studentUid,
        studentName,
        discountPercent,
        status: 'issued',
        usedAt: null,
        createdAt: new Date().toISOString(),
      };
      await setDoc(doc(db, 'gymJoinCodes', code), docData);
      return docData;
    },
    async redeemJoinCode(_coachUid, code) {
      const clean = code.trim().toUpperCase();
      await updateDoc(doc(db, 'gymJoinCodes', clean), {
        status: 'used',
        usedAt: new Date().toISOString(),
      });
    },
    async listMessages(coachUid, studentUid) {
      const threadId = buildChatThreadId(coachUid, studentUid);
      const snap = await getDocs(collection(db, 'chatThreads', threadId, 'messages'));
      return snap.docs
        .map((d) => d.data() as ChatMessageDoc)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    },
    async sendMessage({ coachUid, studentUid, senderUid, text }) {
      const threadId = buildChatThreadId(coachUid, studentUid);
      await setDoc(
        doc(db, 'chatThreads', threadId),
        { threadId, coachUid, studentUid, updatedAt: new Date().toISOString() },
        { merge: true },
      );
      const msg: ChatMessageDoc = {
        id: `msg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        threadId,
        coachUid,
        studentUid,
        senderUid,
        text,
        reported: false,
        reportedByUid: null,
        createdAt: new Date().toISOString(),
      };
      await setDoc(doc(db, 'chatThreads', threadId, 'messages', msg.id), msg);
      return msg;
    },
    async reportMessage(coachUid, studentUid, messageId, reporterUid) {
      const threadId = buildChatThreadId(coachUid, studentUid);
      await updateDoc(doc(db, 'chatThreads', threadId, 'messages', messageId), {
        reported: true,
        reportedByUid: reporterUid,
      });
    },
  };
}

// ============================================================================
// 4. Reviews, Disputes & Coach Reports Store
// ============================================================================
export interface FairRulesStore {
  listReviewsForCoach(coachUid: string): Promise<ReviewDoc[]>;
  submitReview(review: Omit<ReviewDoc, 'id' | 'createdAt' | 'coachReply' | 'coachRepliedAt'>): Promise<ReviewDoc>;
  replyToReview(reviewId: string, reply: string): Promise<void>;
  openDispute(dispute: Omit<DisputeDoc, 'id' | 'status' | 'createdAt'>): Promise<DisputeDoc>;
  reportCoach(params: { coachUid: string; reporterUid: string; reason: string }): Promise<void>;
}

export function createMemoryFairRulesStore(seed?: {
  reviews?: ReviewDoc[];
  disputes?: DisputeDoc[];
}): FairRulesStore {
  const reviews: ReviewDoc[] = (seed?.reviews ?? []).map((r) => ({ ...r }));
  const disputes: DisputeDoc[] = (seed?.disputes ?? []).map((d) => ({ ...d }));
  const reports: Array<{ coachUid: string; reporterUid: string; reason: string; createdAt: string }> = [];

  return {
    async listReviewsForCoach(coachUid) {
      return reviews.filter((r) => r.coachUid === coachUid).map((r) => ({ ...r }));
    },
    async submitReview(input) {
      const docData: ReviewDoc = {
        ...input,
        id: `rev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        coachReply: null,
        coachRepliedAt: null,
        createdAt: new Date().toISOString(),
      };
      reviews.push(docData);
      return { ...docData };
    },
    async replyToReview(reviewId, reply) {
      const idx = reviews.findIndex((r) => r.id === reviewId);
      if (idx >= 0) {
        reviews[idx] = {
          ...reviews[idx],
          coachReply: reply,
          coachRepliedAt: new Date().toISOString(),
        };
      }
    },
    async openDispute(input) {
      const docData: DisputeDoc = {
        ...input,
        id: `disp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        status: 'open',
        decision: null,
        adminNote: null,
        createdAt: new Date().toISOString(),
        resolvedAt: null,
      };
      disputes.push(docData);
      return { ...docData };
    },
    async reportCoach({ coachUid, reporterUid, reason }) {
      reports.push({ coachUid, reporterUid, reason, createdAt: new Date().toISOString() });
    },
  };
}

export function createFirestoreFairRulesStore(dbArg?: Firestore | null): FairRulesStore {
  const db = dbArg ?? getFirestoreDb();
  if (!db) return createMemoryFairRulesStore();
  return {
    async listReviewsForCoach(coachUid) {
      const snap = await getDocs(
        query(collection(db, 'reviews'), where('coachUid', '==', coachUid)),
      );
      return snap.docs.map((d) => d.data() as ReviewDoc);
    },
    async submitReview(input) {
      const docData: ReviewDoc = {
        ...input,
        id: `rev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        coachReply: null,
        coachRepliedAt: null,
        createdAt: new Date().toISOString(),
      };
      await setDoc(doc(db, 'reviews', docData.id), docData);
      return docData;
    },
    async replyToReview(reviewId, reply) {
      await updateDoc(doc(db, 'reviews', reviewId), {
        coachReply: reply,
        coachRepliedAt: new Date().toISOString(),
      });
    },
    async openDispute(input) {
      const docData: DisputeDoc = {
        ...input,
        id: `disp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        status: 'open',
        decision: null,
        adminNote: null,
        createdAt: new Date().toISOString(),
        resolvedAt: null,
      };
      await setDoc(doc(db, 'disputes', docData.id), docData);
      return docData;
    },
    async reportCoach({ coachUid, reporterUid, reason }) {
      const id = `rep-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      await setDoc(doc(db, 'coachReports', id), {
        id,
        coachUid,
        reporterUid,
        reason,
        createdAt: new Date().toISOString(),
      });
    },
  };
}
