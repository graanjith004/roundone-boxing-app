import React, { useState } from 'react';
import { AlertTriangle, Flag, MessageSquare, Star } from 'lucide-react';
import {
  ReviewDoc,
  StudentRemovalReason,
  canCoachReplyToReview,
  evaluateDisputeWindow,
  evaluateStudentRemovalRefund,
  validateReviewInput,
} from '../../lib/fairRules';
import type { Language } from '../../lib/i18n';

interface DisputePanelProps {
  completedAtIso: string;
  language?: Language;
  onOpenDispute: (params: { reasonText: string; photoUrls: string[] }) => Promise<void>;
}

export const DisputePanel: React.FC<DisputePanelProps> = ({
  completedAtIso,
  language = 'en',
  onOpenDispute,
}) => {
  const windowStatus = evaluateDisputeWindow(completedAtIso);
  const [reasonText, setReasonText] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [submitted, setSubmitted] = useState(false);

  return (
    <section
      data-testid="dispute-panel"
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
        <AlertTriangle size={16} color="#d97706" />
        {language === 'ta' ? 'தகராறு / கட்டணப் பாதுகாப்பு' : 'Dispute & 48-hour payout hold'}
      </div>
      {windowStatus.canOpenDispute ? (
        <>
          <p style={{ margin: 0, color: '#475569' }}>
            Payout is held for {windowStatus.hoursRemaining}h more. An admin decides disputes within {windowStatus.adminSlaHours} hours. False disputes result in a strike.
          </p>
          <textarea
            rows={2}
            value={reasonText}
            onChange={(e) => setReasonText(e.target.value)}
            placeholder="Describe what happened..."
            data-testid="dispute-reason-input"
            style={{ width: '100%', borderRadius: '10px', border: '1px solid #cbd5e1', padding: '8px 10px', fontSize: '14px', boxSizing: 'border-box' }}
          />
          <input
            type="url"
            value={photoUrl}
            onChange={(e) => setPhotoUrl(e.target.value)}
            placeholder="Optional photo evidence URL (https://...)"
            style={{ minHeight: '44px', borderRadius: '10px', border: '1px solid #cbd5e1', padding: '0 10px', fontSize: '14px' }}
          />
          <button
            type="button"
            disabled={!reasonText.trim() || submitted}
            data-testid="dispute-submit-btn"
            onClick={async () => {
              await onOpenDispute({
                reasonText: reasonText.trim(),
                photoUrls: photoUrl.trim() ? [photoUrl.trim()] : [],
              });
              setSubmitted(true);
            }}
            style={{
              minHeight: '44px',
              borderRadius: '10px',
              border: 'none',
              backgroundColor: '#d97706',
              color: '#ffffff',
              fontSize: '14px',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            {submitted ? 'Dispute opened' : language === 'ta' ? 'தகராறு தொடங்கு' : 'Open dispute'}
          </button>
        </>
      ) : (
        <p style={{ margin: 0, color: '#64748b' }}>
          The 48-hour dispute window has ended and payout has been released.
        </p>
      )}
    </section>
  );
};

interface CoachReviewsPanelProps {
  reviews: ReviewDoc[];
  canLeaveReview: boolean;
  ineligibleReason?: string;
  isCoachOwner?: boolean;
  language?: Language;
  onSubmitReview?: (stars: number, text: string) => Promise<void>;
  onCoachReply?: (reviewId: string, reply: string) => Promise<void>;
  onReportCoach?: (reason: string) => Promise<void>;
}

export const CoachReviewsPanel: React.FC<CoachReviewsPanelProps> = ({
  reviews,
  canLeaveReview,
  ineligibleReason,
  isCoachOwner = false,
  language = 'en',
  onSubmitReview,
  onCoachReply,
  onReportCoach,
}) => {
  const [stars, setStars] = useState(5);
  const [text, setText] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [reportSent, setReportSent] = useState(false);

  return (
    <section
      data-testid="coach-reviews-panel"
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
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
        <strong style={{ fontSize: '16px', color: '#111318' }}>
          {language === 'ta' ? 'மதிப்பீடுகள்' : 'Reviews'} ({reviews.length})
        </strong>
        {onReportCoach && !isCoachOwner && (
          <button
            type="button"
            disabled={reportSent}
            data-testid="report-coach-btn"
            onClick={async () => {
              await onReportCoach('Reported by student for admin review');
              setReportSent(true);
            }}
            style={{
              minHeight: '44px',
              padding: '0 12px',
              borderRadius: '10px',
              border: '1px solid #fecaca',
              backgroundColor: '#fff1f2',
              color: '#b91c1c',
              fontSize: '14px',
              fontWeight: 800,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <Flag size={14} /> {reportSent ? 'Reported' : language === 'ta' ? 'புகார் செய்' : 'Report coach'}
          </button>
        )}
      </div>

      {!isCoachOwner && onSubmitReview && (
        canLeaveReview ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', backgroundColor: '#f8fafc', padding: '12px', borderRadius: '12px' }}>
            <div style={{ display: 'flex', gap: '6px' }}>
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  data-testid={`review-star-${n}`}
                  onClick={() => setStars(n)}
                  style={{
                    minWidth: '44px',
                    minHeight: '44px',
                    borderRadius: '10px',
                    border: stars >= n ? '2px solid #f59e0b' : '1px solid #cbd5e1',
                    backgroundColor: stars >= n ? '#fef3c7' : '#ffffff',
                    cursor: 'pointer',
                  }}
                >
                  <Star size={16} color="#f59e0b" fill={stars >= n ? '#f59e0b' : 'none'} />
                </button>
              ))}
            </div>
            <textarea
              rows={2}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={language === 'ta' ? 'உங்கள் அனுபவத்தை எழுதுங்கள்...' : 'Share your experience...'}
              data-testid="review-text-input"
              style={{ width: '100%', borderRadius: '10px', border: '1px solid #cbd5e1', padding: '8px 10px', fontSize: '14px', boxSizing: 'border-box' }}
            />
            {errorMsg && <div style={{ color: '#b91c1c', fontWeight: 700 }}>{errorMsg}</div>}
            <button
              type="button"
              data-testid="review-submit-btn"
              onClick={async () => {
                const check = validateReviewInput(stars, text);
                if (!check.ok) {
                  setErrorMsg(check.error);
                  return;
                }
                setErrorMsg(null);
                await onSubmitReview(stars, text.trim());
                setText('');
              }}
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
              {language === 'ta' ? 'மதிப்பீட்டைச் சமர்ப்பி' : 'Post review'}
            </button>
          </div>
        ) : (
          <div style={{ color: '#64748b' }}>
            {ineligibleReason ?? 'Complete a booking or be in the club for 30 days to leave a review.'}
          </div>
        )
      )}

      {reviews.map((rev) => (
        <div
          key={rev.id}
          data-testid={`review-card-${rev.id}`}
          style={{
            backgroundColor: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: '12px',
            padding: '12px',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
          }}
        >
          <div style={{ fontWeight: 800, color: '#111318' }}>
            {rev.studentName} &bull; {'★'.repeat(rev.stars)}
          </div>
          <p style={{ margin: 0, color: '#334155' }}>{rev.text}</p>
          {rev.coachReply && (
            <div style={{ backgroundColor: '#eef2ff', borderRadius: '10px', padding: '8px 10px', color: '#1e3a8a' }}>
              <strong>Coach reply:</strong> {rev.coachReply}
            </div>
          )}
          {isCoachOwner && onCoachReply && canCoachReplyToReview(rev.coachReply) && (
            <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
              <input
                type="text"
                value={replyDrafts[rev.id] ?? ''}
                onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [rev.id]: e.target.value }))}
                placeholder="Write a single reply..."
                style={{ flex: 1, minHeight: '44px', borderRadius: '10px', border: '1px solid #cbd5e1', padding: '0 10px', fontSize: '14px' }}
              />
              <button
                type="button"
                onClick={async () => {
                  const val = (replyDrafts[rev.id] ?? '').trim();
                  if (!val) return;
                  await onCoachReply(rev.id, val);
                }}
                style={{
                  minHeight: '44px',
                  padding: '0 12px',
                  borderRadius: '10px',
                  border: 'none',
                  backgroundColor: '#111318',
                  color: '#ffffff',
                  fontSize: '14px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <MessageSquare size={14} /> Reply
              </button>
            </div>
          )}
        </div>
      ))}
    </section>
  );
};

interface StudentRemovalReasonBoxProps {
  monthlyFeeInr: number;
  daysRemainingInMonth: number;
  onConfirmRemove: (reason: StudentRemovalReason, refundMarkedInr: number) => Promise<void>;
}

export const StudentRemovalReasonBox: React.FC<StudentRemovalReasonBoxProps> = ({
  monthlyFeeInr,
  daysRemainingInMonth,
  onConfirmRemove,
}) => {
  const [reason, setReason] = useState<StudentRemovalReason>('misconduct');
  const evaluation = evaluateStudentRemovalRefund({
    reason,
    monthlyFeeInr,
    daysRemainingInMonth,
  });

  return (
    <div
      data-testid="student-removal-reason-box"
      style={{
        backgroundColor: '#fff1f2',
        border: '1px solid #fecaca',
        borderRadius: '12px',
        padding: '12px',
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
        fontSize: '14px',
      }}
    >
      <label style={{ fontWeight: 800, color: '#991b1b', display: 'flex', flexDirection: 'column', gap: '4px' }}>
        Reason for removing student (required)
        <select
          value={reason}
          onChange={(e) => setReason(e.target.value as StudentRemovalReason)}
          data-testid="student-removal-reason-select"
          style={{ minHeight: '44px', borderRadius: '10px', border: '1px solid #fca5a5', padding: '0 10px', fontSize: '14px' }}
        >
          <option value="misconduct">Misconduct</option>
          <option value="unsafe_sparring">Unsafe sparring</option>
          <option value="non_payment">Non-payment</option>
          <option value="student_requested">Student requested</option>
          <option value="coach_preference">Coach preference (marks unused month for refund)</option>
          <option value="other">Other (marks unused month for refund)</option>
        </select>
      </label>
      {!evaluation.isFairReason && (
        <div style={{ color: '#991b1b', fontWeight: 700 }}>
          Unused month refund marked: ₹{evaluation.refundMarkedInr}
        </div>
      )}
      <button
        type="button"
        data-testid="student-removal-confirm-btn"
        onClick={() => void onConfirmRemove(reason, evaluation.refundMarkedInr)}
        style={{
          minHeight: '44px',
          borderRadius: '10px',
          border: 'none',
          backgroundColor: '#dc2626',
          color: '#ffffff',
          fontSize: '14px',
          fontWeight: 800,
          cursor: 'pointer',
        }}
      >
        Confirm removal
      </button>
    </div>
  );
};
