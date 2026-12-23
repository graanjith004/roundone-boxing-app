import React, { useState } from 'react';
import { ArrowDown, ArrowUp, CheckCircle2, Eye, EyeOff, Plus, Send } from 'lucide-react';
import {
  ClubAssignmentDoc,
  ClubLessonItem,
  addCustomClubLesson,
  renameClubLesson,
  reorderClubLesson,
  toggleHideClubLesson,
} from '../../lib/coachLessonsAndAssignments';
import type { Language } from '../../lib/i18n';

interface CoachLessonsPanelProps {
  lessons: ClubLessonItem[];
  onChangeLessons: (next: ClubLessonItem[]) => void;
  language?: Language;
}

export const CoachLessonsOrderPanel: React.FC<CoachLessonsPanelProps> = ({
  lessons,
  onChangeLessons,
  language = 'en',
}) => {
  const [newTitle, setNewTitle] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  const sorted = [...lessons].sort((a, b) => a.order - b.order);

  return (
    <section
      data-testid="coach-lessons-order-panel"
      style={{
        backgroundColor: '#ffffff',
        border: '1px solid #eceff5',
        borderRadius: '18px',
        padding: '16px',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        fontSize: '14px',
      }}
    >
      <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 900, color: '#111318' }}>
        {language === 'ta' ? 'பாட வரிசை' : 'Club Lesson Order'}
      </h3>
      {sorted.map((lesson, idx) => (
        <div
          key={lesson.id}
          data-testid={`lesson-row-${lesson.id}`}
          style={{
            backgroundColor: lesson.hidden ? '#f1f5f9' : '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: '12px',
            padding: '10px 12px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            opacity: lesson.hidden ? 0.65 : 1,
          }}
        >
          <div style={{ flex: 1, minWidth: 0 }}>
            {editingId === lesson.id ? (
              <div style={{ display: 'flex', gap: '6px' }}>
                <input
                  type="text"
                  value={renameDraft}
                  onChange={(e) => setRenameDraft(e.target.value)}
                  style={{ flex: 1, minHeight: '44px', borderRadius: '8px', border: '1px solid #2557ff', padding: '0 8px', fontSize: '14px' }}
                />
                <button
                  type="button"
                  onClick={() => {
                    onChangeLessons(renameClubLesson(lessons, lesson.id, renameDraft));
                    setEditingId(null);
                  }}
                  style={{ minHeight: '44px', padding: '0 10px', borderRadius: '8px', border: 'none', backgroundColor: '#2557ff', color: '#fff', fontWeight: 800, cursor: 'pointer' }}
                >
                  Save
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setEditingId(lesson.id);
                  setRenameDraft(lesson.title);
                }}
                style={{ background: 'none', border: 'none', padding: 0, textAlign: 'left', fontSize: '14px', fontWeight: 800, color: '#111318', cursor: 'pointer' }}
              >
                {idx + 1}. {lesson.title}
              </button>
            )}
          </div>
          <div style={{ display: 'flex', gap: '4px' }}>
            <button
              type="button"
              aria-label={`Move ${lesson.title} up`}
              disabled={idx === 0}
              onClick={() => onChangeLessons(reorderClubLesson(lessons, lesson.id, 'up'))}
              style={{ minWidth: '44px', minHeight: '44px', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: '#fff', cursor: 'pointer' }}
            >
              <ArrowUp size={15} />
            </button>
            <button
              type="button"
              aria-label={`Move ${lesson.title} down`}
              disabled={idx === sorted.length - 1}
              onClick={() => onChangeLessons(reorderClubLesson(lessons, lesson.id, 'down'))}
              style={{ minWidth: '44px', minHeight: '44px', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: '#fff', cursor: 'pointer' }}
            >
              <ArrowDown size={15} />
            </button>
            <button
              type="button"
              aria-label={lesson.hidden ? `Show ${lesson.title}` : `Hide ${lesson.title}`}
              onClick={() => onChangeLessons(toggleHideClubLesson(lessons, lesson.id))}
              style={{ minWidth: '44px', minHeight: '44px', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: '#fff', cursor: 'pointer' }}
            >
              {lesson.hidden ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
          </div>
        </div>
      ))}

      <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
        <input
          type="text"
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          placeholder="Add custom lesson..."
          data-testid="add-custom-lesson-input"
          style={{ flex: 1, minHeight: '44px', borderRadius: '10px', border: '1px solid #cbd5e1', padding: '0 10px', fontSize: '14px' }}
        />
        <button
          type="button"
          data-testid="add-custom-lesson-btn"
          onClick={() => {
            if (!newTitle.trim()) return;
            onChangeLessons(addCustomClubLesson(lessons, newTitle));
            setNewTitle('');
          }}
          style={{
            minHeight: '44px',
            padding: '0 14px',
            borderRadius: '10px',
            border: 'none',
            backgroundColor: '#2557ff',
            color: '#ffffff',
            fontSize: '14px',
            fontWeight: 800,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
          }}
        >
          <Plus size={15} /> Add
        </button>
      </div>
    </section>
  );
};

interface CoachAssignClipsPanelProps {
  students: ReadonlyArray<{ uid: string; name: string }>;
  assignments: ClubAssignmentDoc[];
  onAssign: (params: {
    studentUids: string[];
    title: string;
    note: string;
    dueDate: string;
  }) => Promise<void>;
}

export const CoachAssignClipsPanel: React.FC<CoachAssignClipsPanelProps> = ({
  students,
  assignments,
  onAssign,
}) => {
  const [selectedUids, setSelectedUids] = useState<string[]>([]);
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [dueDate, setDueDate] = useState('');

  const toggleStudent = (uid: string) => {
    setSelectedUids((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid],
    );
  };

  return (
    <section
      data-testid="coach-assign-clips-panel"
      style={{
        backgroundColor: '#ffffff',
        border: '1px solid #eceff5',
        borderRadius: '18px',
        padding: '16px',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        fontSize: '14px',
      }}
    >
      <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 900, color: '#111318' }}>
        Assign clip or lesson to students
      </h3>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
        {students.map((s) => {
          const picked = selectedUids.includes(s.uid);
          return (
            <button
              key={s.uid}
              type="button"
              data-testid={`assign-pick-student-${s.uid}`}
              onClick={() => toggleStudent(s.uid)}
              style={{
                minHeight: '44px',
                padding: '0 12px',
                borderRadius: '10px',
                border: picked ? '2px solid #2557ff' : '1px solid #cbd5e1',
                backgroundColor: picked ? '#eef2ff' : '#ffffff',
                fontSize: '14px',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              {picked ? '✓ ' : ''}
              {s.name}
            </button>
          );
        })}
      </div>
      <input
        type="text"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Lesson or clip title"
        data-testid="assign-title-input"
        style={{ minHeight: '44px', borderRadius: '10px', border: '1px solid #cbd5e1', padding: '0 10px', fontSize: '14px' }}
      />
      <input
        type="text"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Optional coach note"
        style={{ minHeight: '44px', borderRadius: '10px', border: '1px solid #cbd5e1', padding: '0 10px', fontSize: '14px' }}
      />
      <input
        type="date"
        value={dueDate}
        onChange={(e) => setDueDate(e.target.value)}
        style={{ minHeight: '44px', borderRadius: '10px', border: '1px solid #cbd5e1', padding: '0 10px', fontSize: '14px' }}
      />
      <button
        type="button"
        disabled={selectedUids.length === 0 || !title.trim()}
        data-testid="assign-submit-btn"
        onClick={async () => {
          await onAssign({ studentUids: selectedUids, title: title.trim(), note, dueDate });
          setTitle('');
          setNote('');
          setSelectedUids([]);
        }}
        style={{
          minHeight: '46px',
          borderRadius: '12px',
          border: 'none',
          backgroundColor: selectedUids.length > 0 && title.trim() ? '#2557ff' : '#cbd5e1',
          color: '#ffffff',
          fontSize: '14px',
          fontWeight: 800,
          cursor: 'pointer',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '6px',
        }}
      >
        <Send size={15} /> Assign to {selectedUids.length} student(s)
      </button>

      {assignments.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '6px' }}>
          {assignments.map((a) => (
            <div
              key={a.id}
              style={{
                backgroundColor: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '10px',
                padding: '8px 10px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <span>
                <strong>{a.studentName}</strong>: {a.title}
                {a.dueDate ? ` (due ${a.dueDate})` : ''}
              </span>
              <span style={{ fontWeight: 800, color: a.completed ? '#166534' : '#b45309' }}>
                {a.completed ? 'Done' : 'Pending'}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};

export const StudentHomeAssignmentsCard: React.FC<{
  assignments: ClubAssignmentDoc[];
  onMarkDone: (assignmentId: string) => Promise<void>;
}> = ({ assignments, onMarkDone }) => {
  if (assignments.length === 0) return null;
  return (
    <section
      data-testid="student-home-assignments-card"
      style={{
        backgroundColor: '#ffffff',
        border: '1px solid #eceff5',
        borderRadius: '18px',
        padding: '16px',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        fontSize: '14px',
      }}
    >
      <strong style={{ fontSize: '16px', color: '#111318' }}>Assigned by your coach</strong>
      {assignments.map((a) => (
        <div
          key={a.id}
          data-testid={`student-assignment-${a.id}`}
          style={{
            backgroundColor: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: '12px',
            padding: '10px 12px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <div>
            <div style={{ fontWeight: 800, color: '#111318' }}>{a.title}</div>
            {a.note && <div style={{ color: '#475569' }}>{a.note}</div>}
            {a.dueDate && <div style={{ color: '#64748b' }}>Due: {a.dueDate}</div>}
          </div>
          <button
            type="button"
            disabled={a.completed}
            data-testid={`student-assignment-done-${a.id}`}
            onClick={() => void onMarkDone(a.id)}
            style={{
              minHeight: '44px',
              padding: '0 12px',
              borderRadius: '10px',
              border: 'none',
              backgroundColor: a.completed ? '#dcfce7' : '#2557ff',
              color: a.completed ? '#166534' : '#ffffff',
              fontSize: '14px',
              fontWeight: 800,
              cursor: a.completed ? 'default' : 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <CheckCircle2 size={15} /> {a.completed ? 'Done' : 'Mark done'}
          </button>
        </div>
      ))}
    </section>
  );
};
