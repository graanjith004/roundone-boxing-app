import React, { useState } from 'react';
import { Eye, CheckCircle2, ArrowUp, ArrowDown, Plus, Tag, ShieldCheck } from 'lucide-react';
import { PILOT_MODE } from '../../config/pilot';
import {
  CoachNowNote,
  CoachServiceOffer,
  CoachShowcasePost,
  MAX_OFFER_DISCOUNT_PCT,
  MAX_SHOWCASE_POSTS,
  MIN_OFFER_DISCOUNT_PCT,
  NOW_NOTE_MAX_CHARS,
  TRUST_LABEL_COACH,
  TRUST_LABEL_VERIFIED,
  addShowcasePost,
  calculateCoachOfferPrice,
  formatTrueCoachNumbers,
  getMyPageMissingItems,
  getPublicShowcasePosts,
  isNowNoteVisibleToStudents,
  isOfferActive,
  reorderShowcasePost,
  sanitizeNowNote,
  toggleShowcasePublish,
} from '../../lib/coachMyPage';
import type { CoachProfileDoc } from '../../lib/coachProfile';

export interface CoachMyPageSectionProps {
  coachName: string;
  clubName: string;
  profile?: Partial<CoachProfileDoc> | null;
  initialPriceInr?: number;
  studentsCoached?: number;
  sessionsDone?: number;
  ratingAverage?: number | null;
  ratingCount?: number;
  onNotify?: (msg: string) => void;
}

const SERVICES = [
  { id: 'private_1on1', label: '1-on-1 Coaching Session' },
  { id: 'video_review', label: 'Personal Video Review' },
] as const;

export const CoachMyPageSection: React.FC<CoachMyPageSectionProps> = ({
  coachName,
  clubName,
  profile,
  initialPriceInr = 800,
  studentsCoached = 0,
  sessionsDone = 0,
  ratingAverage = null,
  ratingCount = 0,
  onNotify,
}) => {
  const [previewAsStudent, setPreviewAsStudent] = useState(false);

  // What I'm doing now (120 chars, auto-hidden after 60 days)
  const [nowText, setNowText] = useState('');
  const [savedNowNote, setSavedNowNote] = useState<CoachNowNote | null>(null);

  // Showcase posts (up to 10)
  const [posts, setPosts] = useState<CoachShowcasePost[]>([]);
  const [postTitle, setPostTitle] = useState('');
  const [postYear, setPostYear] = useState('2025');
  const [postText, setPostText] = useState('');
  const [postMediaUrl, setPostMediaUrl] = useState('');

  // My prices
  const [servicePriceInr, setServicePriceInr] = useState<number>(initialPriceInr);

  // My offers (5–50% off chosen services with start/end dates)
  const todayIso = new Date().toISOString().slice(0, 10);
  const nextMonthIso = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
  const [offerEnabled, setOfferEnabled] = useState(false);
  const [offerPct, setOfferPct] = useState(15);
  const [offerStart, setOfferStart] = useState(todayIso);
  const [offerEnd, setOfferEnd] = useState(nextMonthIso);
  const [offerServices, setOfferServices] = useState<string[]>(['private_1on1']);
  const [savedOffer, setSavedOffer] = useState<CoachServiceOffer | null>(null);

  const activeDraftOffer: CoachServiceOffer | null = offerEnabled
    ? {
        id: 'draft-offer',
        serviceIds: offerServices,
        discountPct: Math.max(MIN_OFFER_DISCOUNT_PCT, Math.min(MAX_OFFER_DISCOUNT_PCT, offerPct)),
        startDateIso: `${offerStart}T00:00:00Z`,
        endDateIso: `${offerEnd}T23:59:59Z`,
        active: true,
      }
    : null;

  const basePrice = calculateCoachOfferPrice(servicePriceInr, null);
  const offerPreview = calculateCoachOfferPrice(servicePriceInr, activeDraftOffer, {
    serviceId: 'private_1on1',
  });
  const liveStudentPrice = calculateCoachOfferPrice(servicePriceInr, savedOffer, {
    serviceId: 'private_1on1',
  });

  const trueNumbers = formatTrueCoachNumbers({
    yearsCoaching: profile?.yearsCoaching ?? 0,
    studentsCoached,
    sessionsDone,
    ratingAverage,
    ratingCount,
  });

  const missingItems = getMyPageMissingItems({
    profile,
    nowNote: savedNowNote,
    showcaseCount: posts.length,
    servicePriceInr,
  });

  const handleSaveNowNote = () => {
    const clean = sanitizeNowNote(nowText);
    setSavedNowNote(clean.text ? clean : null);
    onNotify?.("Updated 'What I'm doing now'.");
  };

  const handleAddPost = () => {
    if (!postTitle.trim() || posts.length >= MAX_SHOWCASE_POSTS) return;
    setPosts((prev) =>
      addShowcasePost(prev, {
        title: postTitle,
        year: postYear,
        text: postText,
        mediaUrl: postMediaUrl || undefined,
        published: true,
      }),
    );
    setPostTitle('');
    setPostText('');
    setPostMediaUrl('');
    onNotify?.('Showcase post added.');
  };

  const handleSaveOffer = () => {
    if (!offerEnabled) {
      setSavedOffer(null);
      onNotify?.('Offer turned off.');
      return;
    }
    const clampedPct = Math.max(MIN_OFFER_DISCOUNT_PCT, Math.min(MAX_OFFER_DISCOUNT_PCT, offerPct));
    setSavedOffer({
      id: `offer-${Date.now()}`,
      serviceIds: offerServices,
      discountPct: clampedPct,
      startDateIso: `${offerStart}T00:00:00Z`,
      endDateIso: `${offerEnd}T23:59:59Z`,
      active: true,
    });
    onNotify?.(`Offer saved (${clampedPct}% off). Discount comes out of your share.`);
  };

  if (previewAsStudent) {
    const publicPosts = getPublicShowcasePosts(posts);
    const showNow = isNowNoteVisibleToStudents(savedNowNote);
    const checkedCerts = profile?.checkedCertificates ?? [];

    return (
      <div data-testid="coach-student-preview" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div
          style={{
            backgroundColor: '#eff6ff',
            border: '1px solid #93c5fd',
            borderRadius: '14px',
            padding: '10px 12px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <span style={{ fontSize: '12px', fontWeight: 800, color: '#1d4ed8' }}>
            Student preview — this is what students see
          </span>
          <button
            type="button"
            data-testid="exit-student-preview-btn"
            onClick={() => setPreviewAsStudent(false)}
            style={{
              minHeight: '44px',
              padding: '0 12px',
              borderRadius: '10px',
              border: 'none',
              backgroundColor: '#1d4ed8',
              color: '#fff',
              fontSize: '12px',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            Back to edit
          </button>
        </div>

        <div style={{ backgroundColor: '#fff', border: '1px solid #eceff5', borderRadius: '18px', padding: '16px' }}>
          <div style={{ fontSize: '18px', fontWeight: 900, color: '#111318' }}>{coachName}</div>
          <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>{clubName}</div>

          {/* True numbers only */}
          <div
            data-testid="preview-true-numbers"
            style={{
              marginTop: '10px',
              display: 'inline-block',
              fontSize: '12px',
              fontWeight: 800,
              color: '#1e40af',
              backgroundColor: '#eef2ff',
              padding: '4px 10px',
              borderRadius: '999px',
            }}
          >
            {trueNumbers.badgeText}
          </div>

          {checkedCerts.length > 0 && (
            <div style={{ marginTop: '10px', display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              {checkedCerts.map((c) => (
                <span
                  key={c.id}
                  data-testid="trust-label-checked"
                  style={{
                    fontSize: '11px',
                    fontWeight: 800,
                    color: '#166534',
                    backgroundColor: '#dcfce7',
                    padding: '3px 8px',
                    borderRadius: '999px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                >
                  <ShieldCheck size={12} /> {c.type} ({c.year}) · {TRUST_LABEL_VERIFIED}
                </span>
              ))}
            </div>
          )}

          {showNow && savedNowNote && (
            <div
              data-testid="preview-now-note"
              style={{
                marginTop: '12px',
                backgroundColor: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '12px',
                padding: '10px',
              }}
            >
              <div style={{ fontSize: '11px', fontWeight: 800, color: '#475569' }}>
                What I&apos;m doing now &bull; {TRUST_LABEL_COACH}
              </div>
              <div style={{ fontSize: '13px', color: '#111318', marginTop: '4px' }}>{savedNowNote.text}</div>
            </div>
          )}

          {publicPosts.length > 0 && (
            <div style={{ marginTop: '14px' }}>
              <div style={{ fontSize: '12px', fontWeight: 900, color: '#111318', marginBottom: '6px' }}>
                Showcase ({TRUST_LABEL_COACH})
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {publicPosts.map((p) => (
                  <div
                    key={p.id}
                    data-testid={`preview-showcase-${p.id}`}
                    style={{
                      backgroundColor: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      borderRadius: '12px',
                      padding: '10px',
                    }}
                  >
                    <div style={{ fontSize: '13px', fontWeight: 800, color: '#111318' }}>
                      {p.title} {p.year ? `(${p.year})` : ''}
                    </div>
                    {p.text && <div style={{ fontSize: '12px', color: '#475569', marginTop: '2px' }}>{p.text}</div>}
                    <div style={{ fontSize: '10px', fontWeight: 700, color: '#64748b', marginTop: '4px' }}>
                      {TRUST_LABEL_COACH}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div
            data-testid="preview-price-box"
            style={{
              marginTop: '14px',
              backgroundColor: '#f8fafc',
              borderRadius: '12px',
              padding: '10px 12px',
              border: '1px solid #e2e8f0',
            }}
          >
            <div style={{ fontSize: '12px', fontWeight: 800, color: '#111318' }}>
              1-on-1 Coaching: ₹{liveStudentPrice.studentPays}
              {isOfferActive(savedOffer) && savedOffer ? ` (${savedOffer.discountPct}% off)` : ''}
            </div>
            {PILOT_MODE && (
              <div style={{ fontSize: '11px', color: '#64748b', marginTop: '4px' }}>
                Preview: no payment is taken
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div data-testid="coach-my-page-section" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      {/* Header + Preview as student */}
      <div
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #eceff5',
          borderRadius: '18px',
          padding: '14px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '10px',
          flexWrap: 'wrap',
        }}
      >
        <div>
          <div style={{ fontSize: '16px', fontWeight: 900, color: '#111318' }}>My page</div>
          <div style={{ fontSize: '12px', color: '#64748b' }}>
            {trueNumbers.badgeText} &bull; {TRUST_LABEL_COACH}
          </div>
        </div>
        <button
          type="button"
          data-testid="preview-as-student-btn"
          onClick={() => setPreviewAsStudent(true)}
          style={{
            minHeight: '44px',
            padding: '0 14px',
            borderRadius: '12px',
            border: '1px solid #2557ff',
            backgroundColor: '#eef2ff',
            color: '#2557ff',
            fontSize: '13px',
            fontWeight: 800,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
          }}
        >
          <Eye size={15} /> Preview as student
        </button>
      </div>

      {/* Missing items checklist */}
      {missingItems.length > 0 && (
        <div
          data-testid="my-page-checklist"
          style={{
            backgroundColor: '#fffbeb',
            border: '1px solid #fde68a',
            borderRadius: '16px',
            padding: '12px 14px',
          }}
        >
          <div style={{ fontSize: '12px', fontWeight: 900, color: '#92400e', marginBottom: '6px' }}>
            What&apos;s missing on your page
          </div>
          <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '12px', color: '#78350f', lineHeight: 1.6 }}>
            {missingItems.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      )}

      {/* What I'm doing now (120 chars, hides after 60 days) */}
      <div style={{ backgroundColor: '#fff', border: '1px solid #eceff5', borderRadius: '18px', padding: '14px' }}>
        <div style={{ fontSize: '13px', fontWeight: 900, color: '#111318', marginBottom: '4px' }}>
          What I&apos;m doing now
        </div>
        <div style={{ fontSize: '11px', color: '#64748b', marginBottom: '8px' }}>
          Up to {NOW_NOTE_MAX_CHARS} characters. Automatically hidden from students after 60 days. Shows &ldquo;{TRUST_LABEL_COACH}&rdquo;.
        </div>
        <div style={{ display: 'flex', gap: '6px' }}>
          <input
            type="text"
            maxLength={NOW_NOTE_MAX_CHARS}
            data-testid="now-note-input"
            placeholder="e.g. Coaching beginners for the March amateur bouts"
            value={nowText}
            onChange={(e) => setNowText(e.target.value)}
            style={{
              flex: 1,
              minHeight: '44px',
              borderRadius: '10px',
              border: '1px solid #cbd5e1',
              padding: '0 10px',
              fontSize: '13px',
            }}
          />
          <button
            type="button"
            data-testid="save-now-note-btn"
            onClick={handleSaveNowNote}
            style={{
              minHeight: '44px',
              padding: '0 14px',
              borderRadius: '10px',
              border: 'none',
              backgroundColor: '#111318',
              color: '#fff',
              fontSize: '12px',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            Save
          </button>
        </div>
      </div>

      {/* Showcase (up to 10 posts) */}
      <div style={{ backgroundColor: '#fff', border: '1px solid #eceff5', borderRadius: '18px', padding: '14px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
          <div style={{ fontSize: '13px', fontWeight: 900, color: '#111318' }}>
            Showcase ({posts.length}/{MAX_SHOWCASE_POSTS})
          </div>
          <span style={{ fontSize: '11px', color: '#64748b' }}>{TRUST_LABEL_COACH}</span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '10px' }}>
          <div style={{ display: 'flex', gap: '6px' }}>
            <input
              type="text"
              data-testid="showcase-title-input"
              placeholder="Title (e.g. National championship 2024)"
              value={postTitle}
              onChange={(e) => setPostTitle(e.target.value)}
              style={{
                flex: 1,
                minHeight: '44px',
                borderRadius: '10px',
                border: '1px solid #cbd5e1',
                padding: '0 10px',
                fontSize: '13px',
              }}
            />
            <input
              type="text"
              data-testid="showcase-year-input"
              placeholder="Year"
              value={postYear}
              onChange={(e) => setPostYear(e.target.value)}
              style={{
                width: '78px',
                minHeight: '44px',
                borderRadius: '10px',
                border: '1px solid #cbd5e1',
                padding: '0 10px',
                fontSize: '13px',
              }}
            />
          </div>
          <input
            type="text"
            data-testid="showcase-text-input"
            placeholder="Short note about this highlight..."
            value={postText}
            onChange={(e) => setPostText(e.target.value)}
            style={{
              minHeight: '44px',
              borderRadius: '10px',
              border: '1px solid #cbd5e1',
              padding: '0 10px',
              fontSize: '13px',
            }}
          />
          <input
            type="url"
            data-testid="showcase-media-input"
            placeholder="Optional photo or link URL"
            value={postMediaUrl}
            onChange={(e) => setPostMediaUrl(e.target.value)}
            style={{
              minHeight: '44px',
              borderRadius: '10px',
              border: '1px solid #cbd5e1',
              padding: '0 10px',
              fontSize: '13px',
            }}
          />
          <button
            type="button"
            data-testid="add-showcase-post-btn"
            disabled={posts.length >= MAX_SHOWCASE_POSTS || !postTitle.trim()}
            onClick={handleAddPost}
            style={{
              minHeight: '44px',
              borderRadius: '10px',
              border: 'none',
              backgroundColor: '#2557ff',
              color: '#fff',
              fontSize: '13px',
              fontWeight: 800,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
            }}
          >
            <Plus size={15} /> Add showcase post
          </button>
        </div>

        {posts.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {posts.map((p, idx) => (
              <div
                key={p.id}
                data-testid={`showcase-item-${idx}`}
                style={{
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '12px',
                  padding: '10px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '8px',
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '13px', fontWeight: 800, color: '#111318' }}>
                    {p.title} {p.year ? `(${p.year})` : ''}
                  </div>
                  <div style={{ fontSize: '11px', color: '#64748b' }}>
                    {p.published ? 'Published' : 'Unpublished'} &bull; {TRUST_LABEL_COACH}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '4px', flexShrink: 0 }}>
                  <button
                    type="button"
                    aria-label="Move up"
                    onClick={() => setPosts((prev) => reorderShowcasePost(prev, idx, -1))}
                    style={{ minHeight: '44px', minWidth: '44px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}
                  >
                    <ArrowUp size={14} />
                  </button>
                  <button
                    type="button"
                    aria-label="Move down"
                    onClick={() => setPosts((prev) => reorderShowcasePost(prev, idx, 1))}
                    style={{ minHeight: '44px', minWidth: '44px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}
                  >
                    <ArrowDown size={14} />
                  </button>
                  <button
                    type="button"
                    data-testid={`toggle-showcase-${idx}`}
                    onClick={() => setPosts((prev) => toggleShowcasePublish(prev, p.id))}
                    style={{
                      minHeight: '44px',
                      padding: '0 10px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      background: '#fff',
                      fontSize: '11px',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    {p.published ? 'Unpublish' : 'Publish'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* My prices (always shows You get, Student pays, RoundOne fee via calculateBookingPrice) */}
      <div
        data-testid="coach-my-prices-card"
        style={{ backgroundColor: '#fff', border: '1px solid #eceff5', borderRadius: '18px', padding: '14px' }}
      >
        <div style={{ fontSize: '13px', fontWeight: 900, color: '#111318', marginBottom: '8px' }}>
          My prices
        </div>
        <label style={{ display: 'block', fontSize: '12px', color: '#475569', marginBottom: '4px' }}>
          Your price per 1-on-1 session (₹100 – ₹25,000)
        </label>
        <input
          type="number"
          min={100}
          max={25000}
          step={50}
          data-testid="coach-service-price-input"
          value={servicePriceInr}
          onChange={(e) => setServicePriceInr(Number(e.target.value) || 0)}
          style={{
            width: '100%',
            minHeight: '44px',
            borderRadius: '10px',
            border: '1px solid #cbd5e1',
            padding: '0 10px',
            fontSize: '14px',
            fontWeight: 800,
            marginBottom: '10px',
            boxSizing: 'border-box',
          }}
        />
        <div
          data-testid="coach-price-breakdown"
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr 1fr',
            gap: '6px',
            backgroundColor: '#f8fafc',
            borderRadius: '12px',
            padding: '10px',
          }}
        >
          <div>
            <div style={{ fontSize: '10px', color: '#64748b', fontWeight: 700 }}>You get</div>
            <div data-testid="price-you-get" style={{ fontSize: '15px', fontWeight: 900, color: '#16a34a' }}>
              ₹{basePrice.youGet}
            </div>
          </div>
          <div>
            <div style={{ fontSize: '10px', color: '#64748b', fontWeight: 700 }}>Student pays</div>
            <div data-testid="price-student-pays" style={{ fontSize: '15px', fontWeight: 900, color: '#111318' }}>
              ₹{basePrice.studentPays}
            </div>
          </div>
          <div>
            <div style={{ fontSize: '10px', color: '#64748b', fontWeight: 700 }}>RoundOne fee</div>
            <div data-testid="price-roundone-fee" style={{ fontSize: '15px', fontWeight: 900, color: '#475569' }}>
              ₹{basePrice.roundOneFee}
            </div>
          </div>
        </div>
      </div>

      {/* My offers (5–50% off chosen services with start/end dates & live preview) */}
      <div
        data-testid="coach-my-offers-card"
        style={{ backgroundColor: '#fff', border: '1px solid #eceff5', borderRadius: '18px', padding: '14px' }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
          <div style={{ fontSize: '13px', fontWeight: 900, color: '#111318', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <Tag size={14} color="#2557ff" /> My offers (5–50% off)
          </div>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 800 }}>
            <input
              type="checkbox"
              data-testid="offer-enable-checkbox"
              checked={offerEnabled}
              onChange={(e) => setOfferEnabled(e.target.checked)}
            />
            Active
          </label>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {SERVICES.map((svc) => {
              const checked = offerServices.includes(svc.id);
              return (
                <label key={svc.id} style={{ fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) =>
                      setOfferServices((prev) =>
                        e.target.checked ? [...prev, svc.id] : prev.filter((x) => x !== svc.id),
                      )
                    }
                  />
                  {svc.label}
                </label>
              );
            })}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '6px' }}>
            <div>
              <label style={{ fontSize: '10px', fontWeight: 700, color: '#64748b' }}>Discount %</label>
              <input
                type="number"
                min={MIN_OFFER_DISCOUNT_PCT}
                max={MAX_OFFER_DISCOUNT_PCT}
                data-testid="offer-pct-input"
                value={offerPct}
                onChange={(e) => setOfferPct(Number(e.target.value) || MIN_OFFER_DISCOUNT_PCT)}
                style={{ width: '100%', minHeight: '44px', borderRadius: '8px', border: '1px solid #cbd5e1', padding: '0 8px', boxSizing: 'border-box' }}
              />
            </div>
            <div>
              <label style={{ fontSize: '10px', fontWeight: 700, color: '#64748b' }}>Start</label>
              <input
                type="date"
                value={offerStart}
                onChange={(e) => setOfferStart(e.target.value)}
                style={{ width: '100%', minHeight: '44px', borderRadius: '8px', border: '1px solid #cbd5e1', padding: '0 6px', boxSizing: 'border-box' }}
              />
            </div>
            <div>
              <label style={{ fontSize: '10px', fontWeight: 700, color: '#64748b' }}>End</label>
              <input
                type="date"
                value={offerEnd}
                onChange={(e) => setOfferEnd(e.target.value)}
                style={{ width: '100%', minHeight: '44px', borderRadius: '8px', border: '1px solid #cbd5e1', padding: '0 6px', boxSizing: 'border-box' }}
              />
            </div>
          </div>

          <div
            data-testid="offer-live-preview"
            style={{
              backgroundColor: '#f8fafc',
              borderRadius: '10px',
              padding: '8px 10px',
              fontSize: '12px',
              color: '#334155',
            }}
          >
            <strong>Live preview:</strong> You get ₹{offerPreview.youGet} &bull; Student pays ₹{offerPreview.studentPays} &bull; RoundOne fee ₹{offerPreview.roundOneFee}
          </div>

          <div
            data-testid="offer-share-notice"
            style={{ fontSize: '11px', color: '#92400e', backgroundColor: '#fffbeb', padding: '6px 8px', borderRadius: '8px' }}
          >
            The discount comes out of your own share. It does not stack with the Pro first-session discount (students get the larger one). Expired offers disappear automatically.
          </div>

          <button
            type="button"
            data-testid="save-offer-btn"
            onClick={handleSaveOffer}
            style={{
              minHeight: '44px',
              borderRadius: '10px',
              border: 'none',
              backgroundColor: '#111318',
              color: '#fff',
              fontSize: '13px',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            Save offer
          </button>
        </div>
      </div>

      {/* How you earn */}
      <div
        data-testid="how-you-earn-card"
        style={{ backgroundColor: '#fff', border: '1px solid #eceff5', borderRadius: '18px', padding: '14px' }}
      >
        <div style={{ fontSize: '13px', fontWeight: 900, color: '#111318', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '6px' }}>
          <CheckCircle2 size={15} color="#16a34a" /> How you earn
        </div>
        <p style={{ fontSize: '12px', color: '#475569', margin: '0 0 8px 0', lineHeight: 1.5 }}>
          Example from your price (₹{servicePriceInr}): Student pays <strong>₹{basePrice.studentPays}</strong>,
          RoundOne fee is <strong>₹{basePrice.roundOneFee}</strong>, and you get <strong>₹{basePrice.youGet}</strong>.
        </p>
        <p style={{ fontSize: '12px', color: '#475569', margin: '0 0 8px 0', lineHeight: 1.5 }}>
          A student&apos;s RoundOne plan includes the 30-day boxing program, Train with AI camera coaching, and club access. RoundOne plan prices are set by RoundOne.
        </p>
        {PILOT_MODE && (
          <div
            data-testid="pilot-no-payment-notice"
            style={{
              fontSize: '12px',
              fontWeight: 800,
              color: '#1e40af',
              backgroundColor: '#eff6ff',
              borderRadius: '10px',
              padding: '8px 10px',
            }}
          >
            Preview: no payment is taken
          </div>
        )}
      </div>
    </div>
  );
};
