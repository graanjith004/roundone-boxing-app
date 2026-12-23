import React, { useState } from 'react';
import { CheckCircle2, Flag, MessageCircle, Send, Ticket } from 'lucide-react';
import { QrCodeCard } from '../pilot/QrCodeCard';
import {
  ChatMessageDoc,
  GymJoinCodeDoc,
  buildClubWhatsAppInviteUrl,
  sanitizeChatMessageText,
} from '../../lib/whatsappAndChat';
import type { Language } from '../../lib/i18n';

interface CoachWhatsAppAndJoinCodesPanelProps {
  clubName: string;
  inviteLink: string;
  joinedViaRoundOneCount: number;
  language?: Language;
  onRedeemCode: (code: string) => Promise<void>;
}

export const CoachWhatsAppAndJoinCodesPanel: React.FC<CoachWhatsAppAndJoinCodesPanelProps> = ({
  clubName,
  inviteLink,
  joinedViaRoundOneCount,
  language = 'en',
  onRedeemCode,
}) => {
  const [codeInput, setCodeInput] = useState('');
  const [redeemMsg, setRedeemMsg] = useState<string | null>(null);
  const waUrl = buildClubWhatsAppInviteUrl(clubName, inviteLink);

  return (
    <section
      data-testid="coach-whatsapp-join-codes-panel"
      style={{
        backgroundColor: '#ffffff',
        border: '1px solid #eceff5',
        borderRadius: '18px',
        padding: '16px',
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
        fontSize: '14px',
      }}
    >
      <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 900, color: '#111318' }}>
        {language === 'ta' ? 'WhatsApp அழைப்பு & நேரில் சேரும் குறியீடு' : 'WhatsApp Invite & Gym Join Codes'}
      </h3>

      <a
        href={waUrl}
        target="_blank"
        rel="noopener noreferrer"
        data-testid="invite-on-whatsapp-btn"
        style={{
          minHeight: '46px',
          borderRadius: '12px',
          backgroundColor: '#16a34a',
          color: '#ffffff',
          fontSize: '14px',
          fontWeight: 800,
          textDecoration: 'none',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '8px',
        }}
      >
        <MessageCircle size={16} />
        {language === 'ta' ? 'WhatsApp-இல் அழை' : 'Invite on WhatsApp'}
      </a>

      <QrCodeCard url={inviteLink} clubName={clubName} />

      <div
        data-testid="roundone-joined-count"
        style={{
          backgroundColor: '#eef2ff',
          borderRadius: '12px',
          padding: '10px 12px',
          fontWeight: 800,
          color: '#1e3a8a',
        }}
      >
        Students joined through RoundOne: {joinedViaRoundOneCount}
      </div>

      <div style={{ display: 'flex', gap: '8px' }}>
        <input
          type="text"
          value={codeInput}
          onChange={(e) => setCodeInput(e.target.value)}
          placeholder="Enter or scan student code (R1-...)"
          data-testid="redeem-gym-code-input"
          style={{ flex: 1, minHeight: '44px', borderRadius: '10px', border: '1px solid #cbd5e1', padding: '0 10px', fontSize: '14px' }}
        />
        <button
          type="button"
          disabled={!codeInput.trim()}
          data-testid="redeem-gym-code-btn"
          onClick={async () => {
            await onRedeemCode(codeInput.trim().toUpperCase());
            setRedeemMsg(`Code ${codeInput.trim().toUpperCase()} marked as used.`);
            setCodeInput('');
          }}
          style={{
            minHeight: '44px',
            padding: '0 14px',
            borderRadius: '10px',
            border: 'none',
            backgroundColor: '#111318',
            color: '#ffffff',
            fontSize: '14px',
            fontWeight: 800,
            cursor: 'pointer',
          }}
        >
          Mark used
        </button>
      </div>
      {redeemMsg && <div data-testid="redeem-gym-code-msg" style={{ color: '#166534', fontWeight: 700 }}>{redeemMsg}</div>}
    </section>
  );
};

export const StudentJoinInPersonCard: React.FC<{
  clubName: string;
  discountPercent: number;
  issuedCode: GymJoinCodeDoc | null;
  onRequestCode: () => Promise<void>;
}> = ({ clubName, discountPercent, issuedCode, onRequestCode }) => (
  <section
    data-testid="student-join-in-person-card"
    style={{
      backgroundColor: '#ffffff',
      border: '1px solid #eceff5',
      borderRadius: '16px',
      padding: '14px',
      display: 'flex',
      flexDirection: 'column',
      gap: '8px',
      fontSize: '14px',
    }}
  >
    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 900, color: '#111318' }}>
      <Ticket size={16} color="#2557ff" /> Join {clubName} in person
    </div>
    <p style={{ margin: 0, color: '#475569' }}>
      Get {discountPercent}% off your first month when you show your RoundOne code at the gym.
    </p>
    {issuedCode ? (
      <div
        data-testid="issued-gym-join-code"
        style={{
          backgroundColor: '#dcfce7',
          border: '1px solid #86efac',
          borderRadius: '12px',
          padding: '10px 12px',
          color: '#166534',
          fontWeight: 900,
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
        }}
      >
        <CheckCircle2 size={16} /> Your code: <code>{issuedCode.code}</code> ({issuedCode.status})
      </div>
    ) : (
      <button
        type="button"
        data-testid="join-in-person-btn"
        onClick={() => void onRequestCode()}
        style={{
          minHeight: '44px',
          borderRadius: '10px',
          border: 'none',
          backgroundColor: '#2557ff',
          color: '#ffffff',
          fontSize: '14px',
          fontWeight: 800,
          cursor: 'pointer',
        }}
      >
        Join this club in person
      </button>
    )}
  </section>
);

export const CoachStudentChatPanel: React.FC<{
  currentUid: string;
  contactUnlocked: boolean;
  messages: ChatMessageDoc[];
  onSendMessage: (sanitizedText: string) => Promise<void>;
  onReportMessage: (messageId: string) => Promise<void>;
}> = ({ currentUid, contactUnlocked, messages, onSendMessage, onReportMessage }) => {
  const [draft, setDraft] = useState('');

  return (
    <section
      data-testid="coach-student-chat-panel"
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
      <strong style={{ fontSize: '16px', color: '#111318' }}>Direct Chat</strong>
      {!contactUnlocked && (
        <div style={{ fontSize: '14px', color: '#475569', backgroundColor: '#f8fafc', padding: '8px 10px', borderRadius: '10px' }}>
          Phone numbers and emails are hidden until you have a confirmed booking or join with a code.
        </div>
      )}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '240px', overflowY: 'auto' }}>
        {messages.map((m) => (
          <div
            key={m.id}
            data-testid={`chat-msg-${m.id}`}
            style={{
              alignSelf: m.senderUid === currentUid ? 'flex-end' : 'flex-start',
              backgroundColor: m.senderUid === currentUid ? '#eef2ff' : '#f1f5f9',
              borderRadius: '12px',
              padding: '8px 12px',
              maxWidth: '85%',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
            }}
          >
            <span>{sanitizeChatMessageText(m.text, contactUnlocked)}</span>
            {m.senderUid !== currentUid && (
              <button
                type="button"
                data-testid={`report-msg-${m.id}`}
                disabled={Boolean(m.reported)}
                onClick={() => void onReportMessage(m.id)}
                style={{
                  alignSelf: 'flex-start',
                  minHeight: '32px',
                  border: 'none',
                  background: 'none',
                  color: '#b91c1c',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                }}
              >
                <Flag size={12} /> {m.reported ? 'Reported' : 'Report'}
              </button>
            )}
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', gap: '8px' }}>
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Type a message..."
          data-testid="chat-input"
          style={{ flex: 1, minHeight: '44px', borderRadius: '10px', border: '1px solid #cbd5e1', padding: '0 10px', fontSize: '14px' }}
        />
        <button
          type="button"
          disabled={!draft.trim()}
          data-testid="chat-send-btn"
          onClick={async () => {
            const clean = sanitizeChatMessageText(draft.trim(), contactUnlocked);
            await onSendMessage(clean);
            setDraft('');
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
          <Send size={15} /> Send
        </button>
      </div>
    </section>
  );
};
