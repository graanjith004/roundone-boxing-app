import React, { useEffect, useMemo, useState } from 'react';
import { getFirestoreDb } from '../../lib/firebase';
import {
  BookingStore,
  createFirestoreBookingStore,
  createMemoryBookingStore,
} from '../../lib/marketplaceBookings';
import {
  WhatsAppChatStore,
  createFirestoreWhatsAppChatStore,
  createMemoryWhatsAppChatStore,
} from '../../lib/marketplaceStores';
import {
  ChatMessageDoc,
  GymJoinCodeDoc,
  buildChatThreadId,
  sanitizeChatMessageText,
} from '../../lib/whatsappAndChat';
import type { Language } from '../../lib/i18n';
import {
  CoachStudentChatPanel,
  CoachWhatsAppAndJoinCodesPanel,
} from './WhatsAppJoinAndChatPanels';

export interface CoachStudentsMarketplaceSectionProps {
  coachUid: string;
  clubId: string;
  clubName: string;
  inviteLink: string;
  students: ReadonlyArray<{ uid: string; name: string }>;
  language?: Language;
  chatStore?: WhatsAppChatStore;
  bookingStore?: BookingStore;
}

const UNLOCKING_BOOKING_STATUSES = new Set(['confirmed', 'completed']);

/**
 * Coach-side Students tab marketplace panels:
 * - WhatsApp invite + QR + RoundOne gym join code redemption
 * - 1:1 Coach-Student direct chat (contact info redacted until booking or used join code)
 */
export const CoachStudentsMarketplaceSection: React.FC<CoachStudentsMarketplaceSectionProps> = ({
  coachUid,
  clubId,
  clubName,
  inviteLink,
  students,
  language = 'en',
  chatStore,
  bookingStore,
}) => {
  const hasFirestore = Boolean(getFirestoreDb());
  const waChat = useMemo(
    () =>
      chatStore ??
      (hasFirestore ? createFirestoreWhatsAppChatStore() : createMemoryWhatsAppChatStore()),
    [chatStore, hasFirestore],
  );
  const bookings = useMemo(
    () => bookingStore ?? (hasFirestore ? createFirestoreBookingStore() : createMemoryBookingStore()),
    [bookingStore, hasFirestore],
  );

  const [joinCodes, setJoinCodes] = useState<GymJoinCodeDoc[]>([]);
  const [unlockedStudentUids, setUnlockedStudentUids] = useState<Set<string>>(new Set());
  const [selectedStudentUid, setSelectedStudentUid] = useState<string>(students[0]?.uid ?? '');
  const [messages, setMessages] = useState<ChatMessageDoc[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedStudentUid && students[0]?.uid) {
      setSelectedStudentUid(students[0].uid);
    }
  }, [students, selectedStudentUid]);

  useEffect(() => {
    let cancelled = false;
    setLoadError(null);
    (async () => {
      try {
        const [codes, coachBookings] = await Promise.all([
          waChat.listJoinCodesForCoach(coachUid, clubId),
          bookings.listBookingsForCoach(coachUid),
        ]);
        if (cancelled) return;
        setJoinCodes(codes);
        const unlocked = new Set<string>();
        for (const b of coachBookings) {
          if (UNLOCKING_BOOKING_STATUSES.has(b.status)) unlocked.add(b.studentUid);
        }
        for (const c of codes) {
          if (c.status === 'used') unlocked.add(c.studentUid);
        }
        setUnlockedStudentUids(unlocked);
      } catch (err) {
        if (cancelled) return;
        setLoadError(err instanceof Error ? err.message : 'Could not load join codes & chat.');
      } finally {
        if (!cancelled) setLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [waChat, bookings, coachUid, clubId]);

  useEffect(() => {
    if (!selectedStudentUid || !coachUid) {
      setMessages([]);
      return;
    }
    let cancelled = false;
    // Ensure thread id helper is used consistently across coach and student views
    void buildChatThreadId(coachUid, selectedStudentUid);
    waChat
      .listMessages(coachUid, selectedStudentUid)
      .then((list) => {
        if (!cancelled) setMessages(list);
      })
      .catch(() => {
        if (!cancelled) setMessages([]);
      });
    return () => {
      cancelled = true;
    };
  }, [waChat, coachUid, selectedStudentUid]);

  if (!coachUid || !clubId) return null;
  if (!loaded) {
    return (
      <div data-testid="coach-students-marketplace-loading" style={{ fontSize: '13px', color: '#64748b' }}>
        Loading WhatsApp &amp; chat tools…
      </div>
    );
  }

  const joinedViaRoundOneCount = joinCodes.filter((c) => c.status === 'used').length;
  const contactUnlocked = selectedStudentUid ? unlockedStudentUids.has(selectedStudentUid) : false;

  return (
    <section
      data-testid="coach-students-marketplace-section"
      style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}
    >
      {loadError && (
        <div
          role="alert"
          data-testid="coach-students-marketplace-error"
          style={{ fontSize: '12px', color: '#b91c1c', backgroundColor: '#fee2e2', borderRadius: '10px', padding: '8px 10px' }}
        >
          {loadError}
        </div>
      )}

      <CoachWhatsAppAndJoinCodesPanel
        clubName={clubName}
        inviteLink={inviteLink}
        joinedViaRoundOneCount={joinedViaRoundOneCount}
        language={language}
        onRedeemCode={async (code) => {
          await waChat.redeemJoinCode(coachUid, code);
          const refreshed = await waChat.listJoinCodesForCoach(coachUid, clubId);
          setJoinCodes(refreshed);
          const nextUnlocked = new Set(unlockedStudentUids);
          for (const c of refreshed) {
            if (c.status === 'used') nextUnlocked.add(c.studentUid);
          }
          setUnlockedStudentUids(nextUnlocked);
        }}
      />

      {students.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {students.map((s) => (
              <button
                key={s.uid}
                type="button"
                data-testid={`chat-select-student-${s.uid}`}
                onClick={() => setSelectedStudentUid(s.uid)}
                style={{
                  minHeight: '36px',
                  padding: '0 12px',
                  borderRadius: '999px',
                  border: selectedStudentUid === s.uid ? 'none' : '1px solid #cbd5e1',
                  backgroundColor: selectedStudentUid === s.uid ? '#2557ff' : '#ffffff',
                  color: selectedStudentUid === s.uid ? '#ffffff' : '#334155',
                  fontSize: '12px',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                {s.name}
              </button>
            ))}
          </div>

          {selectedStudentUid && (
            <CoachStudentChatPanel
              currentUid={coachUid}
              contactUnlocked={contactUnlocked}
              messages={messages}
              onSendMessage={async (text) => {
                const clean = sanitizeChatMessageText(text, contactUnlocked);
                const sent = await waChat.sendMessage({
                  coachUid,
                  studentUid: selectedStudentUid,
                  senderUid: coachUid,
                  text: clean,
                });
                setMessages((prev) => [...prev, sent]);
              }}
              onReportMessage={async (messageId) => {
                await waChat.reportMessage(coachUid, selectedStudentUid, messageId, coachUid);
                setMessages((prev) =>
                  prev.map((m) => (m.id === messageId ? { ...m, reported: true } : m)),
                );
              }}
            />
          )}
        </div>
      )}
    </section>
  );
};
