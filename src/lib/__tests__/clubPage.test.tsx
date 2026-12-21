// @vitest-environment happy-dom
import React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import {
  buildClubWhatsAppUrl,
  buildGoogleMapsUrl,
  MAX_CLUB_BIO_CHARS,
  normalizeImageLink,
  sanitizeClubBio,
} from '../clubPage';
import { ClubPageDetails } from '../../components/pilot/ClubPageDetails';
import { LIMITLESS_BOXING_CLUB, type BoxingClub } from '../../data/clubs';

describe('Part 4: Club page helpers and rendering', () => {
  it('normalizes Drive links, rejects javascript: URLs, builds Maps and WhatsApp links, and caps bio at 500 chars', () => {
    expect(normalizeImageLink('https://drive.google.com/file/d/abc123/view?usp=sharing')).toBe(
      'https://drive.google.com/uc?export=view&id=abc123',
    );
    expect(normalizeImageLink('javascript:alert(1)')).toBeNull();
    expect(buildGoogleMapsUrl(null, '6th Avenue, Anna Nagar West', 'Limitless Boxing')).toContain(
      'https://www.google.com/maps/search/?api=1&query=',
    );
    expect(buildGoogleMapsUrl('https://maps.google.com/?q=13.08,80.21', 'Ignored')).toBe(
      'https://maps.google.com/?q=13.08,80.21',
    );
    expect(buildClubWhatsAppUrl(false, '9876543210', 'Test Club')).toBeNull();
    expect(buildClubWhatsAppUrl(true, '9876543210', 'Test Club')).toContain('https://wa.me/919876543210');
    expect(sanitizeClubBio('a'.repeat(700))?.length).toBe(MAX_CLUB_BIO_CHARS);
  });

  it('hides empty fields and renders populated fields including Limitless Boxing details', () => {
    const emptyClub: BoxingClub = {
      ...LIMITLESS_BOXING_CLUB,
      address: undefined,
      bio: null,
      batches: [],
      coverUrl: null,
      coachPhotoUrl: null,
      mapsUrl: null,
      whatsappEnabled: false,
      whatsappNumber: null,
    };
    const { container, unmount } = render(<ClubPageDetails club={emptyClub} />);
    expect(container.innerHTML).toBe('');
    unmount();

    const fullClub: BoxingClub = {
      ...LIMITLESS_BOXING_CLUB,
      verified: true,
      coverUrl: 'https://example.com/cover.jpg',
      coachPhotoUrl: 'https://example.com/coach.jpg',
      whatsappEnabled: true,
      whatsappNumber: '+91 98765 43210',
    };
    render(<ClubPageDetails club={fullClub} />);
    expect(screen.getByTestId('club-page-cover')).toBeTruthy();
    expect(screen.getByTestId('club-page-coach-photo')).toBeTruthy();
    expect(screen.getByTestId('club-page-bio').textContent).toContain('Limitless Boxing');
    expect(screen.getByTestId('club-page-batches').textContent).toContain('7:00 AM');
    expect(screen.getByTestId('club-page-maps-link').getAttribute('href')).toContain('google.com/maps');
    expect(screen.getByTestId('club-page-whatsapp-btn').getAttribute('href')).toContain('wa.me/919876543210');
  });
});
