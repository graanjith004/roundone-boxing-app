// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
  buildChatThreadId,
  buildClubWhatsAppInviteUrl,
  generateGymJoinCode,
  getGymJoinCommitmentStatement,
  sanitizeChatMessageText,
  validateGymJoinDiscountPercent,
} from '../whatsappAndChat';
import { CoachStudentChatPanel } from '../../components/marketplace/WhatsAppJoinAndChatPanels';

afterEach(() => cleanup());

describe('Marketplace v3 Part 9: WhatsApp invites, gym join codes & coach chat', () => {
  it('builds free wa.me URL-encoded invite links and validates 10-20% gym join discount', () => {
    const url = buildClubWhatsAppInviteUrl('Limitless Boxing', 'https://roundone.app/join/abc');
    expect(url.startsWith('https://wa.me/?text=')).toBe(true);
    expect(decodeURIComponent(url)).toContain('Limitless Boxing');

    expect(validateGymJoinDiscountPercent(10).ok).toBe(true);
    expect(validateGymJoinDiscountPercent(20).ok).toBe(true);
    expect(validateGymJoinDiscountPercent(9).ok).toBe(false);
    expect(validateGymJoinDiscountPercent(25).ok).toBe(false);
    expect(getGymJoinCommitmentStatement(15)).toContain('at least 15% off their first month');
    expect(generateGymJoinCode('club-1', 'stu-1')).toMatch(/^R1-/);
  });

  it('redacts phone numbers and emails in chat until booking/code, and allows reporting messages', async () => {
    const raw = 'Call me at +91 98765 43210 or email boxer@example.com!';
    const hidden = sanitizeChatMessageText(raw, false);
    expect(hidden).not.toContain('98765');
    expect(hidden).not.toContain('boxer@example.com');
    expect(hidden).toContain('[hidden until booking]');

    const shown = sanitizeChatMessageText(raw, true);
    expect(shown).toBe(raw);
    expect(buildChatThreadId('coach-1', 'stu-1')).toBe('coach-1__stu-1');

    let reportedId: string | null = null;
    render(
      <CoachStudentChatPanel
        currentUid="stu-1"
        contactUnlocked={false}
        messages={[
          {
            id: 'm1',
            threadId: 'coach-1__stu-1',
            coachUid: 'coach-1',
            studentUid: 'stu-1',
            senderUid: 'coach-1',
            text: 'Reach me at coach@club.in',
            createdAt: '2026-12-23T00:00:00.000Z',
          },
        ]}
        onSendMessage={async () => undefined}
        onReportMessage={async (id) => {
          reportedId = id;
        }}
      />,
    );
    expect(screen.getByTestId('chat-msg-m1').textContent).toContain('[hidden until booking]');
    fireEvent.click(screen.getByTestId('report-msg-m1'));
    expect(reportedId).toBe('m1');
  });
});
