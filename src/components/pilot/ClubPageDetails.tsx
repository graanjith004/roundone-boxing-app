import React from 'react';
import { Clock, ExternalLink, MapPin, MessageCircle } from 'lucide-react';
import type { BoxingClub } from '../../data/clubs';
import {
  buildClubWhatsAppUrl,
  buildGoogleMapsUrl,
  normalizeImageLink,
} from '../../lib/clubPage';
import { isClubVerified } from '../../lib/pilotClubs';
import { VerifiedBadge } from './VerifiedBadge';

interface ClubPageDetailsProps {
  club: BoxingClub;
}

/**
 * Renders the pilot Club Page details (Part 4): cover photo, coach photo, bio,
 * batch timings, location + Open in Google Maps link, and optional WhatsApp button.
 * Empty fields are hidden — never shown as blanks.
 */
export const ClubPageDetails: React.FC<ClubPageDetailsProps> = ({ club }) => {
  const coverSrc = normalizeImageLink(club.coverUrl);
  const coachPhotoSrc = normalizeImageLink(club.coachPhotoUrl);
  const bioText = (club.bio ?? '').trim();
  const batches = (club.batches ?? []).filter((b) => b.days.trim() && (b.from.trim() || b.to.trim()));
  const mapsHref = buildGoogleMapsUrl(club.mapsUrl, club.address, club.name);
  const whatsappHref = buildClubWhatsAppUrl(club.whatsappEnabled, club.whatsappNumber, club.name);
  const verified = isClubVerified(club);

  if (!coverSrc && !coachPhotoSrc && !bioText && batches.length === 0 && !mapsHref && !whatsappHref) {
    return null;
  }

  return (
    <div data-testid="club-page-details" style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '10px' }}>
      {coverSrc && (
        <img
          src={coverSrc}
          alt={`${club.name} cover`}
          data-testid="club-page-cover"
          style={{
            width: '100%',
            height: '160px',
            objectFit: 'cover',
            borderRadius: '14px',
            backgroundColor: '#f1f5f9',
          }}
        />
      )}

      {coachPhotoSrc && (
        <div data-testid="club-page-coach-row" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <img
            src={coachPhotoSrc}
            alt={club.coaches[0]?.name ?? 'Coach'}
            data-testid="club-page-coach-photo"
            style={{
              width: '40px',
              height: '40px',
              borderRadius: '999px',
              objectFit: 'cover',
              backgroundColor: '#e2e8f0',
            }}
          />
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '13px', fontWeight: 800, color: '#111318' }}>
              {club.coaches[0]?.name ?? 'Head Coach'}
            </span>
            {verified && <VerifiedBadge compact testId="club-page-coach-verified" />}
          </div>
        </div>
      )}

      {bioText && (
        <p data-testid="club-page-bio" style={{ margin: 0, fontSize: '13px', color: '#334155', lineHeight: 1.5 }}>
          {bioText}
        </p>
      )}

      {batches.length > 0 && (
        <div
          data-testid="club-page-batches"
          style={{
            backgroundColor: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: '12px',
            padding: '10px 12px',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '11px', fontWeight: 900, color: '#334155', textTransform: 'uppercase' }}>
            <Clock size={12} color="#2557ff" /> Timings
          </div>
          {batches.map((b, idx) => (
            <div key={`${b.days}-${b.from}-${idx}`} style={{ fontSize: '12px', color: '#111318', fontWeight: 600 }}>
              <strong>{b.days}</strong>: {b.from}
              {b.to ? ` – ${b.to}` : ''}
            </div>
          ))}
        </div>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
        {mapsHref && (
          <a
            href={mapsHref}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="club-page-maps-link"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              minHeight: '36px',
              padding: '6px 12px',
              borderRadius: '10px',
              border: '1px solid #cbd5e1',
              backgroundColor: '#ffffff',
              color: '#1e293b',
              fontSize: '12px',
              fontWeight: 800,
              textDecoration: 'none',
            }}
          >
            <MapPin size={14} color="#2557ff" /> Open in Google Maps <ExternalLink size={12} />
          </a>
        )}
        {whatsappHref && (
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="club-page-whatsapp-btn"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              minHeight: '36px',
              padding: '6px 12px',
              borderRadius: '10px',
              border: 'none',
              backgroundColor: '#16a34a',
              color: '#ffffff',
              fontSize: '12px',
              fontWeight: 800,
              textDecoration: 'none',
            }}
          >
            <MessageCircle size={14} /> Contact on WhatsApp
          </a>
        )}
      </div>
    </div>
  );
};
