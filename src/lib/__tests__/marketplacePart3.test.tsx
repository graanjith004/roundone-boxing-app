// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  buildCoachWhatsAppShareUrl,
  createEmptyCoachProfile,
  createMemoryCoachProfileStore,
  toPublicCertificates,
  validateCertificateFile,
} from '../coachProfile';
import { CoachPublicProfileCard } from '../../components/marketplace/CoachPublicProfileCard';
import { AdminCoachVerificationPanel } from '../../components/marketplace/AdminCoachVerificationPanel';

afterEach(() => cleanup());

describe('Marketplace v3 Part 3: Coach profile, certificates, achievements & badges', () => {
  it('validates certificate MIME type and 10 MB size cap', () => {
    expect(validateCertificateFile({ size: 500_000, type: 'application/pdf' }).ok).toBe(true);
    expect(validateCertificateFile({ size: 500_000, type: 'image/jpeg' }).ok).toBe(true);
    expect(validateCertificateFile({ size: 500_000, type: 'image/png' }).ok).toBe(true);
    expect(validateCertificateFile({ size: 500_000, type: 'video/mp4' }).ok).toBe(false);
    expect(validateCertificateFile({ size: 11 * 1024 * 1024, type: 'application/pdf' }).ok).toBe(false);
  });

  it('hides ID documents and file paths from student-facing public certificates', async () => {
    const store = createMemoryCoachProfileStore();
    const prof = createEmptyCoachProfile('coach-1', 'club-1', 'Coach Ravi');
    prof.city = 'Chennai';
    prof.achievements = [{ id: 'a1', title: 'State Champion', year: 2019 }];
    await store.saveProfile(prof);

    const bfiCert = await store.uploadCertificate({
      coachUid: 'coach-1',
      clubId: 'club-1',
      type: 'bfi_coaching_course',
      year: 2022,
      file: new File(['pdf-bytes'], 'bfi.pdf', { type: 'application/pdf' }),
    });
    const policeCert = await store.uploadCertificate({
      coachUid: 'coach-1',
      clubId: 'club-1',
      type: 'police_verification',
      year: 2025,
      file: new File(['img-bytes'], 'police-id.jpg', { type: 'image/jpeg' }),
    });

    await store.reviewCertificateAsAdmin({
      certId: bfiCert.id,
      status: 'checked',
      adminNote: 'Verified with BFI roster',
      adminUid: 'admin-1',
    });
    await store.reviewCertificateAsAdmin({
      certId: policeCert.id,
      status: 'checked',
      adminNote: 'ID matched',
      adminUid: 'admin-1',
    });

    const certs = await store.listCertificatesForCoach('coach-1');
    const pub = toPublicCertificates(certs);
    expect(pub).toHaveLength(1);
    expect(pub[0].type).toBe('bfi_coaching_course');
    expect(pub[0].year).toBe(2022);
    expect('storagePath' in pub[0]).toBe(false);

    const badged = await store.setCoachBadgesAsAdmin({
      coachUid: 'coach-1',
      badges: ['id_verified', 'certificate_checked', 'club_visited'],
    });
    expect(badged.badges).toEqual(['id_verified', 'certificate_checked', 'club_visited']);

    render(<CoachPublicProfileCard profile={badged} />);
    expect(screen.getByTestId('coach-badge-id_verified').textContent).toContain('ID verified');
    expect(screen.getByTestId('coach-badge-certificate_checked').textContent).toContain('Certificate checked');
    expect(screen.getByTestId('coach-badge-club_visited').textContent).toContain('Club visited');
    expect(screen.getByTestId('coach-checked-certificates').textContent).toContain('2022');
    expect(screen.getByTestId('coach-checked-certificates').textContent).not.toContain('bfi.pdf');
    expect(screen.getByTestId('coach-checked-certificates').textContent).not.toContain('Police verification');

    const waHref = screen.getByTestId('share-profile-whatsapp-btn').getAttribute('href') ?? '';
    expect(waHref).toContain('https://wa.me/?text=');
    expect(buildCoachWhatsAppShareUrl(badged, 'https://roundone.app')).toContain('https://wa.me/?text=');
  });

  it('lets admin mark certificates Checked/Rejected and toggle trust badges', async () => {
    const store = createMemoryCoachProfileStore();
    await store.saveProfile(createEmptyCoachProfile('coach-2', 'club-2', 'Coach Mani'));
    const cert = await store.uploadCertificate({
      coachUid: 'coach-2',
      clubId: 'club-2',
      type: 'sai_nis_diploma',
      year: 2021,
      file: new File(['ok'], 'sai.png', { type: 'image/png' }),
    });

    let reviewedStatus: string | null = null;
    let toggledBadge: string | null = null;

    render(
      <AdminCoachVerificationPanel
        certificates={[cert]}
        coachBadgesByUid={{ 'coach-2': [] }}
        onReviewCertificate={async (_id, status) => {
          reviewedStatus = status;
        }}
        onToggleBadge={async (_uid, badge) => {
          toggledBadge = badge;
        }}
      />,
    );

    fireEvent.click(screen.getByTestId(`admin-cert-check-${cert.id}`));
    await waitFor(() => expect(reviewedStatus).toBe('checked'));

    fireEvent.click(screen.getByTestId('admin-badge-toggle-coach-2-club_visited'));
    await waitFor(() => expect(toggledBadge).toBe('club_visited'));
  });
});
