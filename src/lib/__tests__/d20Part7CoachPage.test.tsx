// @vitest-environment happy-dom
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import {
  addShowcasePost,
  calculateCoachOfferPrice,
  formatTrueCoachNumbers,
  getTrustLabel,
  isNowNoteVisibleToStudents,
  isOfferActive,
  reorderShowcasePost,
  sanitizeNowNote,
  toggleShowcasePublish,
  TRUST_LABEL_COACH,
  TRUST_LABEL_VERIFIED,
  type CoachServiceOffer,
} from '../coachMyPage';
import { CoachMyPageSection } from '../../components/marketplace/CoachMyPageSection';

describe('d20 Part 7: Coach My page, Showcase, Trust labels, Prices & Offers', () => {
  it('hides What Im doing now after 60 days and enforces 120-char max', () => {
    const longText = 'A'.repeat(180);
    const note = sanitizeNowNote(longText, '2026-10-01T00:00:00Z');
    expect(note.text.length).toBe(120);
    // Day 30: visible
    expect(isNowNoteVisibleToStudents(note, Date.parse('2026-10-31T00:00:00Z'))).toBe(true);
    // Day 61: automatically hidden
    expect(isNowNoteVisibleToStudents(note, Date.parse('2026-12-01T00:00:00Z'))).toBe(false);
  });

  it('supports up to 10 showcase posts with reorder and publish/unpublish', () => {
    let posts = addShowcasePost([], { title: 'Post 1', year: '2024', text: 'First', published: true });
    posts = addShowcasePost(posts, { title: 'Post 2', year: '2025', text: 'Second', published: true });
    const reordered = reorderShowcasePost(posts, 1, -1);
    expect(reordered[0].title).toBe('Post 2');
    const toggled = toggleShowcasePublish(reordered, reordered[0].id);
    expect(toggled[0].published).toBe(false);
  });

  it('uses honest trust labels and shows New on RoundOne when no sessions or reviews exist', () => {
    expect(getTrustLabel(false)).toBe(TRUST_LABEL_COACH);
    expect(getTrustLabel(true)).toBe(TRUST_LABEL_VERIFIED);
    expect(formatTrueCoachNumbers({ sessionsDone: 0, ratingCount: 0 }).badgeText).toBe('New on RoundOne');
    expect(
      formatTrueCoachNumbers({ sessionsDone: 12, ratingAverage: 4.8, ratingCount: 5 }).badgeText,
    ).toContain('4.8★ (5 reviews)');
  });

  it('takes coach offer discount from coach share, never stacks with Pro first-session discount, and auto-hides expired offers', () => {
    const activeOffer: CoachServiceOffer = {
      id: 'off-1',
      serviceIds: ['private_1on1'],
      discountPct: 25, // 25% of 800 = 200 (larger than Pro 10% first-session discount)
      startDateIso: '2026-12-01T00:00:00Z',
      endDateIso: '2026-12-31T23:59:59Z',
      active: true,
    };
    const now = Date.parse('2026-12-15T00:00:00Z');
    expect(isOfferActive(activeOffer, now)).toBe(true);

    // Coach offer wins (200 > Pro discount), comes from coach's own share (800 - 200 = 600), does NOT stack
    const res = calculateCoachOfferPrice(800, activeOffer, {
      serviceId: 'private_1on1',
      isProStudent: true,
      isFirstSessionWithCoach: true,
      nowMs: now,
    });
    expect(res.appliedDiscountSource).toBe('coach_offer');
    expect(res.youGet).toBe(600);
    expect(res.studentPays).toBe(res.baseStudentPrice - 200);

    // Expired offer automatically ignored
    const expiredRes = calculateCoachOfferPrice(800, activeOffer, {
      serviceId: 'private_1on1',
      nowMs: Date.parse('2027-01-05T00:00:00Z'),
    });
    expect(expiredRes.appliedDiscountSource).toBe('none');
    expect(expiredRes.youGet).toBe(800);
  });

  it('renders CoachMyPageSection with You get / Student pays / RoundOne fee, Preview as student, and PILOT_MODE notice', () => {
    render(
      <CoachMyPageSection
        coachName="Coach Vikram"
        clubName="Limitless Boxing"
        initialPriceInr={800}
      />,
    );

    expect(screen.getByTestId('price-you-get').textContent).toBe('₹800');
    expect(screen.getByTestId('price-student-pays').textContent).toContain('₹');
    expect(screen.getByTestId('price-roundone-fee').textContent).toContain('₹');
    expect(screen.getByTestId('offer-share-notice').textContent).toContain('out of your own share');
    expect(screen.getByTestId('pilot-no-payment-notice').textContent).toContain('Preview: no payment is taken');

    // Add showcase post and preview as student
    fireEvent.change(screen.getByTestId('showcase-title-input'), {
      target: { value: 'National championship 2024' },
    });
    fireEvent.click(screen.getByTestId('add-showcase-post-btn'));
    fireEvent.click(screen.getByTestId('preview-as-student-btn'));

    expect(screen.getByTestId('coach-student-preview')).toBeTruthy();
    expect(screen.getByTestId('preview-true-numbers').textContent).toBe('New on RoundOne');
    expect(screen.getByTestId('coach-student-preview').textContent).toContain('National championship 2024');
    expect(screen.getByTestId('coach-student-preview').textContent).toContain(TRUST_LABEL_COACH);
  });
});
