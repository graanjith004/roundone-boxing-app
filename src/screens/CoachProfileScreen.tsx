import React from 'react';
import {
  ArrowLeft,
  Award,
  Briefcase,
  CheckCircle2,
  Clock,
  Globe,
  MapPin,
  Play,
  Users,
} from 'lucide-react';
import { CLUB_PLAN_MAX_STUDENTS, formatPrice } from '../config/pricing';
import {
  CoachProfileDoc,
  PublicClubDoc,
  hasVerifiedQualification,
} from '../lib/coachProfiles';
import { FirestoreClubVideoDoc, getYouTubeEmbedUrl } from '../lib/firestoreStore';

export interface CoachProfileScreenProps {
  club: PublicClubDoc;
  coachProfile: CoachProfileDoc;
  videos?: FirestoreClubVideoDoc[];
  isAlreadyMember?: boolean;
  onBack: () => void;
  onJoinClub: () => void;
  onJoinWaitlist?: () => void;
}

export const CoachProfileScreen: React.FC<CoachProfileScreenProps> = ({
  club,
  coachProfile,
  videos = [],
  isAlreadyMember = false,
  onBack,
  onJoinClub,
  onJoinWaitlist,
}) => {
  const isVerified = hasVerifiedQualification(coachProfile);
  const maxStudents = club.maxStudents || CLUB_PLAN_MAX_STUDENTS;
  const isFull = club.studentCount >= maxStudents;
  const qualLine = coachProfile.qualifications.map((q) => q.title).slice(0, 2).join(' · ');
  const introEmbed = coachProfile.introVideoUrl ? getYouTubeEmbedUrl(coachProfile.introVideoUrl) : null;

  return (
    <div
      data-testid="coach-profile-screen"
      style={{ padding: '12px 16px 160px 16px', maxWidth: '520px', margin: '0 auto', color: '#111318' }}
    >
      <button
        type="button"
        onClick={onBack}
        data-testid="coach-profile-back-btn"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          background: 'none',
          border: 'none',
          color: '#64748b',
          fontSize: '13px',
          fontWeight: 700,
          cursor: 'pointer',
          padding: '4px 0',
          marginBottom: '10px',
        }}
      >
        <ArrowLeft size={16} /> Back to Clubs
      </button>

      {/* Top Practo-style Coach Card */}
      <section
        data-testid="coach-profile-hero"
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #eceff5',
          borderRadius: '20px',
          padding: '18px 16px',
          marginBottom: '12px',
          boxShadow: '0 8px 24px rgba(15, 23, 42, 0.05)',
        }}
      >
        <div style={{ display: 'flex', gap: '14px', alignItems: 'flex-start' }}>
          <div
            style={{
              width: '72px',
              height: '72px',
              borderRadius: '18px',
              backgroundColor: '#eef2ff',
              overflow: 'hidden',
              flexShrink: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '22px',
              fontWeight: 900,
              color: '#2557ff',
            }}
          >
            {coachProfile.photoUrl ? (
              <img
                src={coachProfile.photoUrl}
                alt={coachProfile.displayName}
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            ) : (
              coachProfile.displayName.slice(0, 2).toUpperCase()
            )}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
              <h1 style={{ margin: 0, fontSize: '20px', fontWeight: 900, color: '#111318' }}>
                {coachProfile.displayName}
              </h1>
              {isVerified && (
                <span
                  data-testid="coach-certificate-verified-badge"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    fontSize: '11px',
                    fontWeight: 800,
                    color: '#15803d',
                    backgroundColor: '#dcfce7',
                    border: '1px solid #86efac',
                    borderRadius: '999px',
                    padding: '2px 8px',
                  }}
                >
                  <CheckCircle2 size={12} color="#16a34a" />
                  Certificate verified
                </span>
              )}
            </div>
            <div style={{ fontSize: '13px', fontWeight: 700, color: '#475569', marginTop: '2px' }}>
              {coachProfile.headline || `Head Coach, ${club.name}`}
            </div>
            {qualLine && (
              <div style={{ fontSize: '12px', color: '#334155', fontWeight: 600, marginTop: '4px' }}>
                {qualLine}
              </div>
            )}
            <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
              {coachProfile.yearsCoaching} years coaching &bull; {club.name}
            </div>
          </div>
        </div>

        {coachProfile.specialities.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '12px' }}>
            {coachProfile.specialities.map((spec) => (
              <span
                key={spec}
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  padding: '3px 9px',
                  borderRadius: '999px',
                  backgroundColor: '#f1f5f9',
                  color: '#334155',
                }}
              >
                {spec}
              </span>
            ))}
          </div>
        )}
      </section>

      {/* About */}
      {coachProfile.bio?.trim() && (
        <section style={sectionStyle}>
          <h2 style={sectionHeadingStyle}>About</h2>
          <p style={{ margin: 0, fontSize: '13px', color: '#475569', lineHeight: 1.55 }}>
            {coachProfile.bio}
          </p>
        </section>
      )}

      {/* Qualifications & certificates */}
      <section data-testid="coach-qualifications-section" style={sectionStyle}>
        <h2 style={sectionHeadingStyle}>Qualifications &amp; certificates</h2>
        {coachProfile.qualifications.length === 0 ? (
          <p style={{ margin: 0, fontSize: '12px', color: '#64748b' }}>No qualifications listed yet.</p>
        ) : (
          <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {coachProfile.qualifications.map((q) => (
              <li
                key={q.id || q.title}
                data-testid={`qualification-item-${q.id || q.title}`}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '8px',
                  fontSize: '13px',
                }}
              >
                <div>
                  <div style={{ fontWeight: 800, color: '#111318' }}>{q.title}</div>
                  <div style={{ fontSize: '11px', color: '#64748b' }}>
                    {q.issuer} &bull; {q.year}
                  </div>
                </div>
                {q.verified === true && (
                  <span
                    data-testid="qualification-verified-tick"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      fontSize: '11px',
                      fontWeight: 800,
                      color: '#15803d',
                    }}
                  >
                    <CheckCircle2 size={14} color="#16a34a" />
                    Certificate verified
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Coach achievements */}
      {coachProfile.achievements.length > 0 && (
        <section data-testid="coach-achievements-section" style={sectionStyle}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '8px' }}>
            <Award size={16} color="#d97706" />
            <h2 style={{ ...sectionHeadingStyle, margin: 0 }}>Coach achievements</h2>
          </div>
          <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {coachProfile.achievements.map((a, idx) => (
              <li key={`${a.title}-${idx}`} style={{ fontSize: '13px', fontWeight: 700, color: '#334155' }}>
                {a.title} ({a.year})
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Experience */}
      {coachProfile.experience.length > 0 && (
        <section style={sectionStyle}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '8px' }}>
            <Briefcase size={15} color="#2557ff" />
            <h2 style={{ ...sectionHeadingStyle, margin: 0 }}>Experience</h2>
          </div>
          <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {coachProfile.experience.map((exp, idx) => (
              <li key={`${exp.role}-${idx}`} style={{ fontSize: '13px', color: '#334155' }}>
                <strong>{exp.role}</strong> — {exp.place} ({exp.fromYear}–{exp.toYear ?? 'Present'})
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Videos (intro first) */}
      {(coachProfile.introVideoUrl || videos.length > 0) && (
        <section style={sectionStyle}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '8px' }}>
            <Play size={15} color="#2557ff" />
            <h2 style={{ ...sectionHeadingStyle, margin: 0 }}>Videos</h2>
          </div>
          {introEmbed && (
            <div style={{ marginBottom: '10px', borderRadius: '12px', overflow: 'hidden', aspectRatio: '16 / 9' }}>
              <iframe
                src={introEmbed}
                title="Coach intro video"
                allowFullScreen
                style={{ width: '100%', height: '100%', border: 'none' }}
              />
            </div>
          )}
          {videos.map((v) => (
            <div key={v.id} style={{ fontSize: '12px', fontWeight: 700, color: '#334155', padding: '4px 0' }}>
              {v.title} · {v.durationMin} min ({v.level})
            </div>
          ))}
        </section>
      )}

      {/* Languages */}
      {coachProfile.languages.length > 0 && (
        <section style={sectionStyle}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px' }}>
            <Globe size={15} color="#2557ff" />
            <h2 style={{ ...sectionHeadingStyle, margin: 0 }}>Languages</h2>
          </div>
          <div style={{ fontSize: '13px', color: '#475569', fontWeight: 600 }}>
            {coachProfile.languages.join(', ')}
          </div>
        </section>
      )}

      {/* Reviews placeholder: intentionally hidden until real reviews exist (no fake ratings/counts) */}

      {/* Sticky Bottom Join Card */}
      <div
        data-testid="coach-profile-sticky-cta"
        style={{
          position: 'sticky',
          bottom: '76px',
          backgroundColor: '#111318',
          color: '#ffffff',
          borderRadius: '18px',
          padding: '14px 16px',
          boxShadow: '0 12px 30px rgba(15, 23, 42, 0.25)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          flexWrap: 'wrap',
        }}
      >
        <div>
          <div style={{ fontSize: '16px', fontWeight: 900 }}>
            {club.monthlyFeeInr > 0 ? `${formatPrice(club.monthlyFeeInr, 'IN')}/month` : 'Free club'}
          </div>
          <div style={{ fontSize: '11px', color: '#cbd5e1', display: 'flex', alignItems: 'center', gap: '8px', marginTop: '2px', flexWrap: 'wrap' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
              <Clock size={11} /> {club.openHours}
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
              <MapPin size={11} /> {club.area}
            </span>
          </div>
        </div>

        {isAlreadyMember ? (
          <span
            style={{
              padding: '8px 14px',
              borderRadius: '12px',
              backgroundColor: '#14532d',
              color: '#86efac',
              fontSize: '12px',
              fontWeight: 800,
            }}
          >
            Member
          </span>
        ) : isFull ? (
          <button
            type="button"
            onClick={onJoinWaitlist ?? onJoinClub}
            data-testid="coach-profile-waitlist-btn"
            style={{
              minHeight: '44px',
              padding: '0 16px',
              borderRadius: '12px',
              border: 'none',
              backgroundColor: '#f59e0b',
              color: '#111318',
              fontSize: '13px',
              fontWeight: 900,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <Users size={15} />
            Club full ({club.studentCount}/{maxStudents}) · Join waitlist
          </button>
        ) : (
          <button
            type="button"
            onClick={onJoinClub}
            data-testid="coach-profile-join-btn"
            style={{
              minHeight: '44px',
              padding: '0 20px',
              borderRadius: '12px',
              border: 'none',
              backgroundColor: '#2557ff',
              color: '#ffffff',
              fontSize: '14px',
              fontWeight: 900,
              cursor: 'pointer',
            }}
          >
            Join club
          </button>
        )}
      </div>
    </div>
  );
};

const sectionStyle: React.CSSProperties = {
  backgroundColor: '#ffffff',
  border: '1px solid #eceff5',
  borderRadius: '18px',
  padding: '14px 16px',
  marginBottom: '12px',
};

const sectionHeadingStyle: React.CSSProperties = {
  margin: '0 0 8px 0',
  fontSize: '14px',
  fontWeight: 900,
  color: '#111318',
};
