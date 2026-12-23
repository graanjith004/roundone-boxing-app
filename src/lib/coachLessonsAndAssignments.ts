import { STANDARD_LESSON_ORDER } from '../config/marketplace';
import { THIRTY_DAY_PLAN } from '../data/thirtyDayPlan';

export interface ClubLessonItem {
  id: string;
  title: string;
  order: number;
  hidden: boolean;
  isCustom: boolean;
  attachedClipIds: string[];
  d15DayNumbers: number[];
}

export interface ClubAssignmentDoc {
  id: string;
  clubId: string;
  coachUid: string;
  studentUid: string;
  studentName: string;
  lessonId?: string | null;
  clipId?: string | null;
  title: string;
  note?: string | null;
  dueDate?: string | null;
  completed: boolean;
  completedAt?: string | null;
  createdAt: string;
}

function matchD15DaysForLesson(lessonTitle: string): number[] {
  const key = lessonTitle.toLowerCase();
  const matched = THIRTY_DAY_PLAN.filter((d) => {
    const hay = `${d.titleEn} ${d.goalEn}`.toLowerCase();
    if (key === 'sparring prep') return hay.includes('sparring') || hay.includes('ring') || d.day >= 26;
    if (key === 'combinations') return hay.includes('combo') || hay.includes('1-2');
    if (key === 'defence') return hay.includes('slip') || hay.includes('roll') || hay.includes('parry') || hay.includes('defen');
    return hay.includes(key.replace(/s$/, ''));
  }).map((d) => d.day);
  return matched.slice(0, 3);
}

/** Gives every club the standard 10-lesson order mapped to d15 moves. */
export function buildDefaultClubLessons(): ClubLessonItem[] {
  return STANDARD_LESSON_ORDER.map((title, idx) => ({
    id: `lesson-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    title,
    order: idx,
    hidden: false,
    isCustom: false,
    attachedClipIds: [],
    d15DayNumbers: matchD15DaysForLesson(title),
  }));
}

export function reorderClubLesson(
  lessons: readonly ClubLessonItem[],
  lessonId: string,
  direction: 'up' | 'down',
): ClubLessonItem[] {
  const sorted = [...lessons].sort((a, b) => a.order - b.order);
  const idx = sorted.findIndex((l) => l.id === lessonId);
  if (idx < 0) return sorted;
  const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (swapIdx < 0 || swapIdx >= sorted.length) return sorted;
  const copy = [...sorted];
  [copy[idx], copy[swapIdx]] = [copy[swapIdx], copy[idx]];
  return copy.map((item, i) => ({ ...item, order: i }));
}

export function renameClubLesson(
  lessons: readonly ClubLessonItem[],
  lessonId: string,
  newTitle: string,
): ClubLessonItem[] {
  const clean = newTitle.trim();
  if (!clean) return [...lessons];
  return lessons.map((l) => (l.id === lessonId ? { ...l, title: clean } : l));
}

export function toggleHideClubLesson(
  lessons: readonly ClubLessonItem[],
  lessonId: string,
): ClubLessonItem[] {
  return lessons.map((l) => (l.id === lessonId ? { ...l, hidden: !l.hidden } : l));
}

export function addCustomClubLesson(
  lessons: readonly ClubLessonItem[],
  title: string,
  attachedClipIds: string[] = [],
): ClubLessonItem[] {
  const clean = title.trim();
  if (!clean) return [...lessons];
  const nextOrder = lessons.length;
  const id = `lesson-custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
  return [
    ...lessons,
    {
      id,
      title: clean,
      order: nextOrder,
      hidden: false,
      isCustom: true,
      attachedClipIds: [...attachedClipIds],
      d15DayNumbers: [],
    },
  ];
}

export function attachClipToLesson(
  lessons: readonly ClubLessonItem[],
  lessonId: string,
  clipId: string,
): ClubLessonItem[] {
  return lessons.map((l) =>
    l.id === lessonId && !l.attachedClipIds.includes(clipId)
      ? { ...l, attachedClipIds: [...l.attachedClipIds, clipId] }
      : l,
  );
}

/** Students see the coach's custom order with hidden lessons omitted. */
export function getStudentVisibleLessons(lessons: readonly ClubLessonItem[]): ClubLessonItem[] {
  return [...lessons].filter((l) => !l.hidden).sort((a, b) => a.order - b.order);
}

export function createAssignmentsForStudents(params: {
  clubId: string;
  coachUid: string;
  students: ReadonlyArray<{ uid: string; name: string }>;
  title: string;
  lessonId?: string | null;
  clipId?: string | null;
  note?: string | null;
  dueDate?: string | null;
  nowIso?: string;
}): ClubAssignmentDoc[] {
  const ts = params.nowIso ?? new Date().toISOString();
  return params.students.map((stu, idx) => ({
    id: `asgn-${Date.now().toString(36)}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
    clubId: params.clubId,
    coachUid: params.coachUid,
    studentUid: stu.uid,
    studentName: stu.name,
    lessonId: params.lessonId ?? null,
    clipId: params.clipId ?? null,
    title: params.title.trim(),
    note: params.note?.trim() || null,
    dueDate: params.dueDate?.trim() || null,
    completed: false,
    completedAt: null,
    createdAt: ts,
  }));
}

export function markAssignmentCompleted(
  assignment: ClubAssignmentDoc,
  nowIso: string = new Date().toISOString(),
): ClubAssignmentDoc {
  return {
    ...assignment,
    completed: true,
    completedAt: nowIso,
  };
}
