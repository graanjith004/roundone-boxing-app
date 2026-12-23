import React from 'react';
import { Award, CheckCircle2, Clock, ExternalLink, MapPin, Share2, ShieldCheck, Star } from 'lucide-react';
import { COACH_TRUST_BADGES } from '../../config/marketplace';
import {
  CoachProfileDoc,
  buildCoachWhatsAppShareUrl,
  getCertificateLabel,
} from '../../lib/coachProfile';
import type { Language } from '../../lib/i18n';

interface CoachPublicProfileCardProps {
  profile: CoachProfileDoc;
  language?: Language;
}

export const CoachPublicProfileCard: React.FC<CoachPublicProfileCardProps> = ({
  profile,
  language = 'en',
}) => {
  const whatsappShareUrl = buildCoachWhatsAppShareUrl(profile);

  return (
    <section
      data-testid="coach-public-profile-card"
      style={{
        backgroundColor: '#ffffff',
        border: '1px solid #eceff5',
        borderRadius: '18px',
        padding: '16px',
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        {profile.photoUrl && (
          <img
            src={profile.photoUrl}
            alt={profile.displayName}
            style={{
              width: '56px',
              height: '56px',
              borderRadius: '999px',
              objectFit: 'cover',
              flexShrink: 0,
            }}
          />
        )}
        <div style={{ minWidth: 0, flex: 1 }}>
          <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 900, color: '#111318' }}>
            {profile.displayName}
          </h3>
          <div style={{ fontSize: '14px', color: '#475569', display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '2px' }}>
            {profile.yearsCoaching > 0 && <span>{profile.yearsCoaching} yrs coaching</span>}
            {profile.city && <span>&bull; {profile.city}</span>}
          </div>
        </div>
      </div>

      {/* Trust badges */}
      {(profile.badges.length > 0 || profile.isFoundingCoach) && (
        <div data-testid="coach-trust-badges" style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
          {profile.isFoundingCoach && (
            <span
              data-testid="badge-founding-coach"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '4px 10px',
                borderRadius: '999px',
                backgroundColor: '#fef3c7',
                color: '#92400e',
                fontSize: '14px',
                fontWeight: 800,
              }}
            >
              <Award size={14} /> {language === 'ta' ? 'நிறுவனப் பயிற்சியாளர்' : 'Founding Coach'}
            </span>
          )}
          {profile.badges.map((badgeId) => {
            const meta = COACH_TRUST_BADGES.find((b) => b.id === badgeId);
            if (!meta) return null;
            return (
              <span
                key={badgeId}
                data-testid={`coach-badge-${badgeId}`}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '4px 10px',
                  borderRadius: '999px',
                  backgroundColor: '#dcfce7',
                  color: '#166534',
                  fontSize: '14px',
                  fontWeight: 800,
                }}
              >
                <ShieldCheck size={14} /> {language === 'ta' ? meta.labelTa : meta.labelEn}
              </span>
            );
          })}
        </div>
      )}

      {/* Rating & response time */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', fontSize: '14px', color: '#334155', fontWeight: 700 }}>
        <span data-testid="coach-rating-summary" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
          <Star size={15} color="#f59e0b" fill="#f59e0b" />
          {profile.ratingCount > 0
            ? `${profile.averageRating.toFixed(1)} (${profile.ratingCount} ${profile.ratingCount === 1 ? 'review' : 'reviews'})`
            : language === 'ta' ? 'இன்னும் மதிப்பீடுகள் இல்லை' : 'New coach (0 reviews)'}
        </span>
        {profile.responseTimeLabel && (
          <span data-testid="coach-response-time" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <Clock size={15} color="#2557ff" />
            {profile.responseTimeLabel}
          </span>
        )}
      </div>

      {/* Free student offer (Part 7) */}
      {profile.freeStudentOffer && profile.freeStudentOffer.type !== 'none' && (
        <div
          data-testid="coach-free-offer-banner"
          style={{
            backgroundColor: '#eef2ff',
            border: '1px solid #c7d2fe',
            borderRadius: '12px',
            padding: '10px 12px',
            fontSize: '14px',
            fontWeight: 800,
            color: '#1e3a8a',
          }}
        >
          {profile.freeStudentOffer.type === 'videos_free_days'
            ? `Offer: My videos free for ${profile.freeStudentOffer.freeDays ?? 7} days`
            : 'Offer: First video review free'}
        </div>
      )}

      {profile.bio && (
        <p style={{ margin: 0, fontSize: '14px', color: '#334155', lineHeight: 1.5 }}>{profile.bio}</p>
      )}

      {/* Checked certificates (type and year only — NEVER the file itself) */}
      {profile.checkedCertificates.length > 0 && (
        <div data-testid="coach-checked-certificates" style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <strong style={{ fontSize: '14px', color: '#111318' }}>
            {language === 'ta' ? 'சரிபார்க்கப்பட்ட சான்றிதழ்கள்' : 'Checked certificates'}
          </strong>
          {profile.checkedCertificates.map((c) => (
            <div
              key={c.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '14px',
                color: '#166534',
                fontWeight: 700,
              }}
            >
              <CheckCircle2 size={15} />
              <span>
                {getCertificateLabel(c.type, language)} ({c.year})
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Achievements */}
      {profile.achievements.length > 0 && (
        <div data-testid="coach-achievements-list" style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <strong style={{ fontSize: '14px', color: '#111318' }}>
            {language === 'ta' ? 'சாதனைகள்' : 'Achievements'}
          </strong>
          {profile.achievements.map((a) => (
            <div key={a.id} style={{ fontSize: '14px', color: '#334155' }}>
              &bull; {a.title} ({a.year})
            </div>
          ))}
        </div>
      )}

      {profile.notableStudents.length > 0 && (
        <div style={{ fontSize: '14px', color: '#334155' }}>
          <strong>{language === 'ta' ? 'குறிப்பிடத்தக்க மாணவர்கள்:' : 'Notable students:'}</strong>{' '}
          {profile.notableStudents.join(', ')}
        </div>
      )}

      {profile.fightRecord && (
        <div style={{ fontSize: '14px', color: '#334155' }}>
          <strong>{language === 'ta' ? 'போட்டி பதிவு:' : 'Fight record:'}</strong> {profile.fightRecord}
          {profile.boxRecUrl && (
            <>
              {' '}
              <a href={profile.boxRecUrl} target="_blank" rel="noopener noreferrer" style={{ color: '#2557ff', fontWeight: 800 }}>
                BoxRec
              </a>
            </>
          )}
        </div>
      )}

      {/* Social & Map links */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
        {profile.mapsUrl && (
          <a
            href={profile.mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="coach-profile-maps-link"
            style={{
              minHeight: '44px',
              padding: '0 12px',
              borderRadius: '10px',
              border: '1px solid #cbd5e1',
              color: '#111318',
              fontSize: '14px',
              fontWeight: 800,
              textDecoration: 'none',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <MapPin size={15} color="#2557ff" /> Maps <ExternalLink size={13} />
          </a>
        )}
        {profile.instagramUrl && (
          <a href={profile.instagramUrl} target="_blank" rel="noopener noreferrer" style={{ minHeight: '44px', padding: '0 12px', borderRadius: '10px', border: '1px solid #cbd5e1', color: '#111318', fontSize: '14px', fontWeight: 800, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            Instagram <ExternalLink size={13} />
          </a>
        )}
        {profile.youtubeUrl && (
          <a href={profile.youtubeUrl} target="_blank" rel="noopener noreferrer" style={{ minHeight: '44px', padding: '0 12px', borderRadius: '10px', border: '1px solid #cbd5e1', color: '#111318', fontSize: '14px', fontWeight: 800, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            YouTube <ExternalLink size={13} />
          </a>
        )}
        {profile.facebookUrl && (
          <a href={profile.facebookUrl} target="_blank" rel="noopener noreferrer" style={{ minHeight: '44px', padding: '0 12px', borderRadius: '10px', border: '1px solid #cbd5e1', color: '#111318', fontSize: '14px', fontWeight: 800, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            Facebook <ExternalLink size={13} />
          </a>
        )}
      </div>

      {/* Share profile on WhatsApp (Part 3.5 & Part 9) */}
      <a
        href={whatsappShareUrl}
        target="_blank"
        rel="noopener noreferrer"
        data-testid="share-profile-whatsapp-btn"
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
        <Share2 size={16} />
        {language === 'ta' ? 'WhatsApp-இல் சுயவிவரத்தைப் பகிர்' : 'Share profile on WhatsApp'}
      </a>
    </section>
  );
};
