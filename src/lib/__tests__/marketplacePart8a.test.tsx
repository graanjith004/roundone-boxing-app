// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  addCustomClubLesson,
  attachClipToLesson,
  buildDefaultClubLessons,
  createAssignmentsForStudents,
  getStudentVisibleLessons,
  markAssignmentCompleted,
  renameClubLesson,
  reorderClubLesson,
  toggleHideClubLesson,
} from '../coachLessonsAndAssignments';
import { StudentHomeAssignmentsCard } from '../../components/marketplace/CoachLessonsAndAssignmentsPanel';

afterEach(() => cleanup());

describe('Marketplace v3 Part 8.1: Coach lesson order & clip assignments', () => {
  it('initializes the standard 10-lesson order and supports reorder, rename, hide, custom lessons & clips', () => {
    const base = buildDefaultClubLessons();
    expect(base.map((l) => l.title)).toEqual([
      'Stance',
      'Guard',
      'Footwork',
      'Jab',
      'Cross',
      'Hooks',
      'Uppercuts',
      'Defence',
      'Combinations',
      'Sparring prep',
    ]);

    const moved = reorderClubLesson(base, base[1].id, 'up');
    expect(moved[0].title).toBe('Guard');
    expect(moved[1].title).toBe('Stance');

    const renamed = renameClubLesson(moved, moved[0].id, 'High Guard');
    expect(renamed[0].title).toBe('High Guard');

    const hidden = toggleHideClubLesson(renamed, renamed[9].id);
    const visible = getStudentVisibleLessons(hidden);
    expect(visible).toHaveLength(9);
    expect(visible.some((l) => l.title === 'Sparring prep')).toBe(false);

    const withCustom = addCustomClubLesson(hidden, 'Southpaw Footwork', ['clip-1']);
    const withClip = attachClipToLesson(withCustom, withCustom[0].id, 'clip-2');
    expect(withClip.find((l) => l.title === 'Southpaw Footwork')?.isCustom).toBe(true);
    expect(withClip[0].attachedClipIds).toContain('clip-2');
  });

  it('assigns clips to multiple students and lets students mark them done on Home', async () => {
    const assignments = createAssignmentsForStudents({
      clubId: 'club-1',
      coachUid: 'coach-1',
      students: [
        { uid: 'stu-1', name: 'Arjun' },
        { uid: 'stu-2', name: 'Deepa' },
      ],
      title: 'Jab-Cross Tempo Drill',
      note: '3 rounds x 2 min',
      dueDate: '2026-12-28',
    });
    expect(assignments).toHaveLength(2);
    expect(assignments[0].completed).toBe(false);

    let doneId: string | null = null;
    render(
      <StudentHomeAssignmentsCard
        assignments={[assignments[0]]}
        onMarkDone={async (id) => {
          doneId = id;
        }}
      />,
    );
    fireEvent.click(screen.getByTestId(`student-assignment-done-${assignments[0].id}`));
    await waitFor(() => expect(doneId).toBe(assignments[0].id));

    const completed = markAssignmentCompleted(assignments[0]);
    expect(completed.completed).toBe(true);
    expect(completed.completedAt).toBeTruthy();
  });
});
