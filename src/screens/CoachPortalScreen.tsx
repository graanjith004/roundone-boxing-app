import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Building2,
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  Play,
  Plus,
  RotateCcw,
  ShieldAlert,
  Trash2,
  UserMinus,
  UserPlus,
  Video,
} from 'lucide-react';
import {
  ClubVideoCategory,
  LIMITLESS_BOXING_CLUB,
  LIMITLESS_BOXING_CLUB_ID,
  getClubMoveSetDurationSec,
  resolveClubFrameUrl,
} from '../data/clubs';
import { UserRole, hasPermission } from '../lib/rbac';
import {
  EffectiveClubMove,
  getEffectiveClubMoves,
  reorderClubMoveAsCoach,
  resetClubMoveSetAsCoach,
  toggleClubMoveEnabledAsCoach,
} from '../lib/clubStore';
import { CoachMovePlayer } from '../components/CoachMovePlayer';
import { VerifiedBadge } from '../components/pilot/VerifiedBadge';
import { ClubPageEditor, type ClubPageFieldsUpdate } from '../components/pilot/ClubPageEditor';
import { SoftTrimVideoPlayer } from '../components/pilot/SoftTrimVideoPlayer';
import { QrCodeCard } from '../components/pilot/QrCodeCard';
import { CoachAttendanceCard } from '../components/pilot/CoachAttendanceCard';
import { CoachFeesPanel } from '../components/pilot/CoachFeesPanel';
import { CoachRequestsPanel } from '../components/pilot/CoachRequestsPanel';
import { CoachGiftCard } from '../components/pilot/CoachGiftCard';
import { LongVideoUploadPanel } from '../components/pilot/LongVideoUploadPanel';
import { CoachPlanMediaManager } from '../components/pilot/CoachPlanMediaManager';
import { CoachMarketplaceSection } from '../components/marketplace/CoachMarketplaceSection';
import { CoachVideosMarketplaceSection } from '../components/marketplace/CoachVideosMarketplaceSection';
import { CoachStudentsMarketplaceSection } from '../components/marketplace/CoachStudentsMarketplaceSection';
import { StudentRemovalReasonBox } from '../components/marketplace/FairRulesPanels';
import { YouTubeTimestampsPanel } from '../components/pilot/YouTubeTimestampsPanel';
import { buildClubJoinLink } from '../lib/clubInvites';
import { formatSecondsToMmSs, parseMmSsToSeconds, resolveVideoTrim } from '../lib/videoTrim';
import { CLUB_PENDING_MESSAGE, isClubVerified } from '../lib/pilotClubs';
import {
  CLUB_PLAN_MAX_STUDENTS,
  CLUB_PLAN_PRICE_MONTHLY_INR,
  formatPrice,
} from '../config/pricing';
import { BETA_PRICING_NOTICE, PILOT_MODE } from '../config/pilot';
import { BILLING_PREVIEW_MESSAGE } from '../lib/plan';
import {
  FirestoreClubDoc,
  FirestoreClubMemberDoc,
  FirestoreClubVideoDoc,
  FirestoreInviteDoc,
  FirestoreUserDoc,
  StoreBackend,
  addClubVideoAsCoach,
  createClubInviteAsCoach,
  deleteClubVideoAsCoach,
  disableClub,
  enableClub,
  formatFirestoreActionError,
  getClubTrialDaysLeft,
  getConsentedStudentMonitorRows,
  getDefaultStoreBackend,
  isClubOwner,
  removeStudentFromClubAsCoach,
  revokeClubInviteAsCoach,
  updateClubPlanPreviewAsCoach,
  updateClubVideoAsCoach,
  updateOwnedClub,
} from '../lib/firestoreStore';
import { ClubWaitlistDoc } from '../lib/coachProfiles';
import {
  MonitorSortKey,
  deriveStudentFlags,
  filterAndSortStudentSummaries,
} from '../lib/studentProgressSummary';
import { CoachMyPageSection } from '../components/marketplace/CoachMyPageSection';
import {
  buildInviteLink,
  buildInviteMessage,
  buildMailtoInviteUrl,
  buildWhatsAppInviteUrl,
  formatShortUtcDate,
} from '../lib/clubInvites';
import { SKIP_SHEET_COPY } from '../lib/i18n';
import type { SkipReasonId } from '../lib/skipReasons';

// Note: Direct video file upload requires Firebase Storage on the Blaze plan, which is not enabled.

export type CoachPortalSection =
  | 'my_page'
  | 'club'
  | 'videos'
  | 'students'
  | 'monitor'
  | 'overview'
  | 'clubs';

interface CoachPortalScreenProps {
  role: UserRole;
  section: CoachPortalSection;
  coachUser?: FirestoreUserDoc | null;
  coachName?: string;
  backend?: StoreBackend;
  initialClubs?: FirestoreClubDoc[];
  initialVideos?: FirestoreClubVideoDoc[];
  initialMembers?: FirestoreClubMemberDoc[];
  initialInvites?: FirestoreInviteDoc[];
  onChangeSection: (section: CoachPortalSection) => void;
  onStoreChanged?: () => void;
  onSwitchToBoxer?: () => void;
  pilotMode?: boolean;
}

function normalizeSection(
  sec: CoachPortalSection,
): 'my_page' | 'club' | 'videos' | 'students' | 'monitor' {
  if (sec === 'overview' || sec === 'clubs') return 'club';
  return sec;
}

function initials(name: string): string {
  return (
    name
      .split(/\s+/)
      .map((p) => p[0] ?? '')
      .join('')
      .toUpperCase()
      .slice(0, 2) || 'BX'
  );
}

function formatSkipReasonLabel(reason: string): string {
  const map = SKIP_SHEET_COPY.en.reasons as Record<string, string>;
  return map[reason] ?? reason;
}

export const CoachPortalScreen: React.FC<CoachPortalScreenProps> = ({
  role,
  section,
  coachUser,
  coachName,
  backend,
  initialClubs,
  initialVideos,
  initialMembers,
  initialInvites,
  onChangeSection,
  onStoreChanged,
  onSwitchToBoxer,
  pilotMode = PILOT_MODE,
}) => {
  // Strict RBAC guard at component boundary
  if (!hasPermission(role, 'access_coach_portal')) {
    return (
      <div
        data-testid="coach-rbac-denied"
        style={{ padding: '24px 18px 104px 18px', maxWidth: '480px', margin: '0 auto' }}
      >
        <div
          style={{
            backgroundColor: '#ffffff',
            border: '1px solid #fecaca',
            borderRadius: '22px',
            padding: '24px 20px',
            textAlign: 'center',
            boxShadow: '0 10px 26px rgba(15, 23, 42, 0.05)',
          }}
        >
          <div
            style={{
              width: '52px',
              height: '52px',
              borderRadius: '50%',
              backgroundColor: '#fee2e2',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: '12px',
            }}
          >
            <ShieldAlert size={24} color="#ef4444" />
          </div>
          <h1 style={{ margin: '0 0 6px 0', fontSize: '20px', fontWeight: 900, color: '#111318' }}>
            Coach Access Required
          </h1>
          <p style={{ margin: '0 0 16px 0', fontSize: '13px', color: '#64748b', lineHeight: 1.5 }}>
            Only club coaches can edit club details, manage videos, invite students, and view consented progress.
          </p>
          {onSwitchToBoxer && (
            <button
              type="button"
              onClick={onSwitchToBoxer}
              style={{
                minHeight: '44px',
                padding: '0 18px',
                borderRadius: '12px',
                border: 'none',
                backgroundColor: '#111318',
                color: '#ffffff',
                fontSize: '13px',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              Return to Home
            </button>
          )}
        </div>
      </div>
    );
  }

  const activeSection = normalizeSection(section);
  const storeBackend = backend ?? getDefaultStoreBackend();
  const resolvedActor: FirestoreUserDoc = coachUser ?? {
    uid: 'coach-local',
    name: coachName || 'Coach',
    email: '',
    role: 'coach',
    clubIds: [LIMITLESS_BOXING_CLUB_ID],
    primaryClubId: LIMITLESS_BOXING_CLUB_ID,
    coachShareConsent: null,
    createdAt: new Date().toISOString(),
  };

  const [clubs, setClubs] = useState<FirestoreClubDoc[]>(() => initialClubs ?? []);
  const [selectedClubId, setSelectedClubId] = useState<string>(
    initialClubs?.[0]?.id ?? resolvedActor.primaryClubId ?? resolvedActor.clubIds[0] ?? LIMITLESS_BOXING_CLUB_ID,
  );
  const [videos, setVideos] = useState<FirestoreClubVideoDoc[]>(() => initialVideos ?? []);
  const [members, setMembers] = useState<FirestoreClubMemberDoc[]>(() => initialMembers ?? []);
  const [invites, setInvites] = useState<FirestoreInviteDoc[]>(() => initialInvites ?? []);
  const [consentedRows, setConsentedRows] = useState<FirestoreClubMemberDoc[]>(() =>
    (initialMembers ?? []).filter((m) => m.coachShareConsent === true),
  );
  const [toast, setToast] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // d20 Part 6: Monitor search, sort, student detail, private notes, feedback
  const [monitorSearch, setMonitorSearch] = useState('');
  const [monitorSort, setMonitorSort] = useState<MonitorSortKey>('last_trained');
  const [selectedMonitorUid, setSelectedMonitorUid] = useState<string | null>(null);
  const [privateNotesByUid, setPrivateNotesByUid] = useState<Record<string, string>>({});
  const [feedbackDraftByUid, setFeedbackDraftByUid] = useState<Record<string, string>>({});

  // Club editor fields
  const [editName, setEditName] = useState('');
  const [editArea, setEditArea] = useState('');
  const [editTimings, setEditTimings] = useState('');
  const [editFee, setEditFee] = useState('');
  const [editTagline, setEditTagline] = useState('');

  // Video form state
  const [editingVideoId, setEditingVideoId] = useState<string | null>(null);
  const [videoTitle, setVideoTitle] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [videoLevel, setVideoLevel] = useState<'Beginner' | 'Intermediate' | 'All Levels'>('Beginner');
  const [videoCategory, setVideoCategory] = useState<ClubVideoCategory>('Technique');
  const [videoMinutes, setVideoMinutes] = useState('5');
  const [videoStartText, setVideoStartText] = useState('');
  const [videoEndText, setVideoEndText] = useState('');
  const [showTrimPreview, setShowTrimPreview] = useState(false);
  const [videoError, setVideoError] = useState<string | null>(null);

  // Student invite & removal confirmation state
  const [inviteMethod, setInviteMethod] = useState<'email' | 'phone'>('email');
  const [inviteEmail, setInviteEmail] = useState('');
  const [invitePhone, setInvitePhone] = useState('');
  const [lastInviteShare, setLastInviteShare] = useState<{
    label: string;
    link: string;
    actionUrl: string;
    actionLabel: string;
  } | null>(null);
  const [pendingRemoveMember, setPendingRemoveMember] = useState<{
    uid: string;
    email: string;
    name: string;
  } | null>(null);

  // Club disable/enable confirmation state
  const [confirmDisableClub, setConfirmDisableClub] = useState<boolean>(false);
  const [disableReason, setDisableReason] = useState<string>('');

  // Limitless Boxing Move Set curation state
  const [partnerMoveIdx, setPartnerMoveIdx] = useState<number>(0);
  const [partnerPlayAll, setPartnerPlayAll] = useState<boolean>(false);
  const [moveSetVersion, setMoveSetVersion] = useState<number>(0);
  const [waitlist, setWaitlist] = useState<ClubWaitlistDoc[]>([]);

  const ownedClubs = useMemo(
    () => clubs.filter((c) => isClubOwner(c, resolvedActor)),
    [clubs, resolvedActor],
  );

  const selectedClub =
    ownedClubs.find((c) => c.id === selectedClubId) ??
    ownedClubs[0] ??
    clubs[0] ??
    null;

  const isSelectedClubDisabled = selectedClub?.status === 'disabled';
  const isDisabledByAdmin = isSelectedClubDisabled && selectedClub?.disabledBy === 'admin';
  const canEditSelected = selectedClub
    ? isClubOwner(selectedClub, resolvedActor) && !isSelectedClubDisabled
    : false;
  const isSelectedOwner = selectedClub ? isClubOwner(selectedClub, resolvedActor) : false;
  const studentMembers = useMemo(
    () => (selectedClub ? members.filter((m) => !isClubOwner(selectedClub, m)) : members),
    [members, selectedClub],
  );
  const isClubAtStudentCap = studentMembers.length >= CLUB_PLAN_MAX_STUDENTS;

  const loadData = async () => {
    try {
      const list = await storeBackend.listClubsForUser(resolvedActor);
      const owned = list.filter((c) => isClubOwner(c, resolvedActor));
      setClubs(owned.length > 0 ? owned : list);
      const targetId =
        (owned.find((c) => c.id === selectedClubId) ?? owned[0] ?? list[0])?.id ??
        LIMITLESS_BOXING_CLUB_ID;
      if (targetId && targetId !== selectedClubId) {
        setSelectedClubId(targetId);
      }

      if (targetId) {
        const [vids, mems, invs] = await Promise.all([
          storeBackend.listClubVideos(targetId),
          storeBackend.listClubMembers(targetId),
          storeBackend.listInvites(targetId),
        ]);
        setVideos(vids);
        setMembers(mems);
        setInvites(invs);
        const targetClub = (owned.length > 0 ? owned : list).find((c) => c.id === targetId);
        if (targetClub && isClubOwner(targetClub, resolvedActor)) {
          const rows = await getConsentedStudentMonitorRows(resolvedActor, targetId, storeBackend);
          setConsentedRows(rows);
        } else {
          setConsentedRows([]);
        }
        if (storeBackend.listClubWaitlist) {
          const wl = await storeBackend.listClubWaitlist(targetId).catch(() => []);
          setWaitlist(wl);
        }
      }
    } catch {
      // Keep current state cleanly if offline
    }
  };

  useEffect(() => {
    setToast(null);
    setErrorMsg(null);
  }, [activeSection]);

  useEffect(() => {
    if (initialClubs) return;
    void loadData();
  }, [activeSection, resolvedActor.uid]);

  useEffect(() => {
    if (!selectedClub) return;
    setEditName(selectedClub.name);
    setEditArea(selectedClub.area);
    setEditTimings(selectedClub.openHours);
    setEditFee(selectedClub.monthlyFeeInr > 0 ? String(selectedClub.monthlyFeeInr) : '');
    setEditTagline(selectedClub.tagline);
  }, [selectedClub?.id, selectedClub?.name, selectedClub?.area, selectedClub?.openHours, selectedClub?.monthlyFeeInr, selectedClub?.tagline]);

  const partnerClubMoves: EffectiveClubMove[] = useMemo(() => {
    if (selectedClub?.id !== LIMITLESS_BOXING_CLUB_ID) return [];
    return getEffectiveClubMoves(LIMITLESS_BOXING_CLUB, { includeHidden: true });
  }, [selectedClub?.id, moveSetVersion]);

  const publishedPartnerMoves = useMemo(
    () => partnerClubMoves.filter((m) => m.enabled),
    [partnerClubMoves],
  );

  const handleSaveClub = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClub) return;
    setErrorMsg(null);
    setToast(null);
    try {
      const updated = await updateOwnedClub(
        resolvedActor,
        selectedClub.id,
        {
          name: editName,
          area: editArea,
          openHours: editTimings,
          monthlyFeeInr: Number(editFee) || 0,
          tagline: editTagline,
        },
        storeBackend,
      );
      setClubs((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      setToast(`Saved details for ${updated.name}.`);
      onStoreChanged?.();
    } catch (err) {
      setErrorMsg(formatFirestoreActionError(err, 'club_edit'));
    }
  };

  const handleUpdateClubPlan = async (nextStatus: 'active' | 'cancelled') => {
    if (!selectedClub) return;
    setErrorMsg(null);
    setToast(null);
    try {
      const updated = await updateClubPlanPreviewAsCoach(
        resolvedActor,
        selectedClub.id,
        nextStatus,
        storeBackend,
      );
      setClubs((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      setToast(
        nextStatus === 'active'
          ? `Club plan set to Active (preview) for ${updated.name}.`
          : `Club plan cancelled for ${updated.name}.`,
      );
      onStoreChanged?.();
    } catch (err) {
      setErrorMsg(formatFirestoreActionError(err, 'club_plan'));
    }
  };

  const handleSaveVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClub) return;
    setVideoError(null);
    setToast(null);
    try {
      const parsedStart = parseMmSsToSeconds(videoStartText);
      const parsedEnd = parseMmSsToSeconds(videoEndText);
      const trimCheck = resolveVideoTrim(parsedStart, parsedEnd);
      if (editingVideoId) {
        const updated = await updateClubVideoAsCoach(
          resolvedActor,
          selectedClub.id,
          editingVideoId,
          {
            title: videoTitle,
            url: videoUrl,
            level: videoLevel,
            category: videoCategory,
            durationMin: Number(videoMinutes) || 5,
            startSec: trimCheck.startSec,
            endSec: trimCheck.endSec,
          },
          storeBackend,
        );
        setVideos((prev) => prev.map((v) => (v.id === updated.id ? updated : v)));
        setToast(trimCheck.warning ? `Updated "${updated.title}". ${trimCheck.warning}` : `Updated video "${updated.title}".`);
      } else {
        const created = await addClubVideoAsCoach(
          resolvedActor,
          selectedClub.id,
          {
            title: videoTitle,
            url: videoUrl,
            level: videoLevel,
            category: videoCategory,
            durationMin: Number(videoMinutes) || 5,
            startSec: trimCheck.startSec,
            endSec: trimCheck.endSec,
          },
          storeBackend,
        );
        setVideos((prev) => [created, ...prev]);
        setToast(trimCheck.warning ? `Added "${created.title}". ${trimCheck.warning}` : `Added video "${created.title}".`);
      }
      setEditingVideoId(null);
      setVideoTitle('');
      setVideoUrl('');
      setVideoMinutes('5');
      setVideoStartText('');
      setVideoEndText('');
      setShowTrimPreview(false);
      onStoreChanged?.();
    } catch (err) {
      setVideoError(err instanceof Error ? err.message : 'Could not save video.');
    }
  };

  const handleDeleteVideo = async (videoId: string) => {
    if (!selectedClub) return;
    setErrorMsg(null);
    try {
      await deleteClubVideoAsCoach(resolvedActor, selectedClub.id, videoId, storeBackend);
      setVideos((prev) => prev.filter((v) => v.id !== videoId));
      if (editingVideoId === videoId) {
        setEditingVideoId(null);
        setVideoTitle('');
        setVideoUrl('');
      }
      setToast('Deleted video.');
      onStoreChanged?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not delete video.');
    }
  };

  const getAppBaseUrl = (): string => {
    if (typeof window !== 'undefined' && window.location?.origin) {
      return window.location.origin;
    }
    return 'https://roundone-ai-live.web.app';
  };

  const handleInviteStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClub) return;
    setErrorMsg(null);
    setToast(null);
    setLastInviteShare(null);
    try {
      const inv = await createClubInviteAsCoach(
        resolvedActor,
        selectedClub.id,
        inviteMethod === 'phone'
          ? { method: 'phone', phone: invitePhone }
          : { method: 'email', email: inviteEmail },
        storeBackend,
      );

      setInvites((prev) => [inv, ...prev.filter((i) => i.id !== inv.id)]);
      setInviteEmail('');
      setInvitePhone('');

      if (inv.code) {
        const inviteLink = buildInviteLink(getAppBaseUrl(), selectedClub.id, inv.code);
        const message = buildInviteMessage(selectedClub.name, inviteLink);
        if (inv.method === 'phone' && inv.phone) {
          const waUrl = buildWhatsAppInviteUrl(inv.phone, message);
          setLastInviteShare({
            label: inv.phone,
            link: inviteLink,
            actionUrl: waUrl,
            actionLabel: 'Open WhatsApp',
          });
          if (typeof window !== 'undefined' && typeof window.open === 'function') {
            window.open(waUrl, '_blank', 'noopener,noreferrer');
          }
          setToast(`Invite created for ${inv.phone}. Share via WhatsApp below (valid 14 days).`);
        } else if (inv.email) {
          const mailtoUrl = buildMailtoInviteUrl(inv.email, message, selectedClub.name);
          setLastInviteShare({
            label: inv.email,
            link: inviteLink,
            actionUrl: mailtoUrl,
            actionLabel: 'Open Email',
          });
          if (typeof window !== 'undefined' && typeof window.open === 'function') {
            window.open(mailtoUrl, '_self');
          }
          setToast(`Invite created for ${inv.email}. Share via email below (valid 14 days).`);
        }
      } else {
        setToast(`Invited ${inv.email ?? inv.id} to ${selectedClub.name}.`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not invite student.');
    }
  };

  const handleRevokeInvite = async (inv: FirestoreInviteDoc) => {
    if (!selectedClub) return;
    setErrorMsg(null);
    setToast(null);
    try {
      const revoked = await revokeClubInviteAsCoach(resolvedActor, selectedClub.id, inv.id, storeBackend);
      setInvites((prev) => prev.map((i) => (i.id === revoked.id ? revoked : i)));
      setToast(`Revoked invite for ${inv.email ?? inv.phone ?? inv.id}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not revoke invite.');
    }
  };

  const handleRemoveStudent = async (target: { uid?: string; email?: string; name?: string }) => {
    if (!selectedClub) return;
    setErrorMsg(null);
    try {
      await removeStudentFromClubAsCoach(resolvedActor, selectedClub.id, target, storeBackend);
      if (target.uid) setMembers((prev) => prev.filter((m) => m.uid !== target.uid));
      if (target.email && !target.uid) {
        setInvites((prev) => prev.filter((i) => i.email !== target.email?.toLowerCase()));
      }
      setConsentedRows((prev) => prev.filter((m) => m.uid !== target.uid));
      setPendingRemoveMember(null);
      setToast(`Removed ${target.name || target.email || 'student'} from ${selectedClub.name}.`);
      onStoreChanged?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not remove student.');
    }
  };

  const handleDisableSelectedClub = async () => {
    if (!selectedClub) return;
    setErrorMsg(null);
    setToast(null);
    try {
      const updated = await disableClub(
        resolvedActor,
        selectedClub.id,
        { reason: disableReason, asRole: 'owner' },
        storeBackend,
      );
      setClubs((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      setInvites((prev) =>
        prev.map((inv) => (inv.status === 'pending' ? { ...inv, status: 'revoked' } : inv)),
      );
      setConfirmDisableClub(false);
      setDisableReason('');
      setToast(`${updated.name} is now disabled.`);
      onStoreChanged?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not disable club.');
    }
  };

  const handleEnableSelectedClub = async () => {
    if (!selectedClub) return;
    setErrorMsg(null);
    setToast(null);
    try {
      const updated = await enableClub(resolvedActor, selectedClub.id, storeBackend);
      setClubs((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      setToast(`${updated.name} is active again.`);
      onStoreChanged?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not enable club.');
    }
  };

  return (
    <div
      data-testid="coach-portal-screen"
      style={{ padding: '12px 18px 144px 18px', maxWidth: '480px', margin: '0 auto' }}
    >
      {/* Header */}
      <header
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: '10px',
          marginBottom: '14px',
        }}
      >
        <div>
          <span style={{ fontSize: '12px', fontWeight: 700, color: '#64748b' }}>
            {resolvedActor.name || resolvedActor.email || 'Coach'}
          </span>
          <h1
            style={{
              margin: '2px 0 0 0',
              fontSize: '23px',
              fontWeight: 900,
              color: '#111318',
              letterSpacing: '-0.02em',
            }}
          >
            {activeSection === 'my_page'
              ? 'MY PAGE'
              : activeSection === 'club'
                ? 'YOUR CLUB'
                : activeSection === 'videos'
                  ? 'CLUB VIDEOS'
                  : activeSection === 'students'
                    ? 'STUDENTS'
                    : 'MONITOR'}
          </h1>
        </div>
        {selectedClub && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            <span
              style={{
                backgroundColor: '#eef2ff',
                color: '#2557ff',
                borderRadius: '999px',
                padding: '6px 11px',
                fontSize: '11px',
                fontWeight: 900,
                whiteSpace: 'nowrap',
              }}
            >
              {selectedClub.name}
            </span>
            {isClubVerified(selectedClub) && <VerifiedBadge compact testId="coach-header-verified-badge" />}
          </div>
        )}
      </header>

      {/* Owned Clubs Switcher (only when coach owns >1 club) */}
      {ownedClubs.length > 1 && (
        <div style={{ display: 'flex', gap: '6px', overflowX: 'auto', marginBottom: '12px' }}>
          {ownedClubs.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setSelectedClubId(c.id)}
              style={{
                minHeight: '32px',
                padding: '4px 12px',
                borderRadius: '999px',
                border: c.id === selectedClub?.id ? 'none' : '1px solid #e2e8f0',
                backgroundColor: c.id === selectedClub?.id ? '#111318' : '#ffffff',
                color: c.id === selectedClub?.id ? '#ffffff' : '#475569',
                fontSize: '12px',
                fontWeight: 800,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              {c.name}
            </button>
          ))}
        </div>
      )}

      {/* Sub-navigation switcher (My page is the first coach tab — d20 Part 7) */}
      <div
        role="tablist"
        aria-label="Coach Sections"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(5, 1fr)',
          gap: '4px',
          backgroundColor: '#ffffff',
          border: '1px solid #eceff5',
          borderRadius: '14px',
          padding: '4px',
          marginBottom: '14px',
          boxShadow: '0 4px 14px rgba(15, 23, 42, 0.04)',
        }}
      >
        {(
          [
            { id: 'my_page', label: 'My page' },
            { id: 'club', label: 'Club' },
            { id: 'videos', label: 'Videos' },
            { id: 'students', label: 'Students' },
            { id: 'monitor', label: 'Monitor' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeSection === tab.id}
            data-testid={`coach-subtab-${tab.id}`}
            onClick={() => onChangeSection(tab.id)}
            style={{
              minHeight: '34px',
              borderRadius: '10px',
              border: 'none',
              backgroundColor: activeSection === tab.id ? '#2557ff' : 'transparent',
              color: activeSection === tab.id ? '#ffffff' : '#64748b',
              fontSize: '11px',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {toast && (
        <div
          data-testid="coach-action-toast"
          style={{
            backgroundColor: '#ecfdf5',
            border: '1px solid #a7f3d0',
            borderRadius: '14px',
            padding: '10px 12px',
            marginBottom: '14px',
            fontSize: '12px',
            fontWeight: 700,
            color: '#15803d',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <CheckCircle2 size={15} /> {toast}
          </span>
          <button
            type="button"
            onClick={() => setToast(null)}
            style={{ background: 'none', border: 'none', color: '#15803d', fontWeight: 800, cursor: 'pointer', fontSize: '11px' }}
          >
            OK
          </button>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          data-testid="coach-action-error"
          style={{
            backgroundColor: '#fff1f2',
            border: '1px solid #fecaca',
            borderRadius: '14px',
            padding: '10px 12px',
            marginBottom: '14px',
            fontSize: '12px',
            fontWeight: 700,
            color: '#b91c1c',
          }}
        >
          {errorMsg}
        </div>
      )}

      {/* ================================================================= */}
      {/* 0. MY PAGE (d20 Part 7: Profile, Showcase, Prices, Offers, Earn)  */}
      {/* ================================================================= */}
      {activeSection === 'my_page' && (
        <CoachMyPageSection
          coachName={resolvedActor.name || 'Coach'}
          clubName={selectedClub?.name || 'My Boxing Club'}
          studentsCoached={members.length}
          sessionsDone={0}
          ratingAverage={null}
          ratingCount={0}
          onNotify={(msg) => setToast(msg)}
        />
      )}

      {/* ================================================================= */}
      {/* 1. CLUB (Edit own club only)                                      */}
      {/* ================================================================= */}
      {activeSection === 'club' && (
        <div data-testid="coach-clubs-section" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {selectedClub ? (
            <form
              onSubmit={handleSaveClub}
              data-testid="coach-edit-club-form"
              style={{
                backgroundColor: '#ffffff',
                border: '1px solid #eceff5',
                borderRadius: '20px',
                padding: '16px',
                boxShadow: '0 8px 22px rgba(15, 23, 42, 0.05)',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Building2 size={16} color="#2557ff" />
                  <span style={{ fontSize: '14px', fontWeight: 900, color: '#111318' }}>
                    Edit {selectedClub.name}
                  </span>
                </div>
                <span
                  data-testid="coach-club-status-badge"
                  style={{
                    fontSize: '10px',
                    fontWeight: 900,
                    padding: '3px 9px',
                    borderRadius: '999px',
                    backgroundColor:
                      selectedClub.status === 'pending'
                        ? '#fef3c7'
                        : selectedClub.status === 'rejected' || isSelectedClubDisabled
                          ? '#fee2e2'
                          : '#dcfce7',
                    color:
                      selectedClub.status === 'pending'
                        ? '#92400e'
                        : selectedClub.status === 'rejected' || isSelectedClubDisabled
                          ? '#b91c1c'
                          : '#15803d',
                    textTransform: 'uppercase',
                  }}
                >
                  {selectedClub.status ?? 'active'}
                </span>
              </div>

              {selectedClub.status === 'pending' && (
                <div
                  data-testid="coach-club-pending-banner"
                  style={{
                    backgroundColor: '#fffbeb',
                    border: '1px solid #fde68a',
                    borderRadius: '12px',
                    padding: '10px 12px',
                    fontSize: '12px',
                    fontWeight: 700,
                    color: '#92400e',
                  }}
                >
                  {CLUB_PENDING_MESSAGE}
                </div>
              )}

              {selectedClub.status === 'rejected' && (
                <div
                  data-testid="coach-club-rejected-banner"
                  style={{
                    backgroundColor: '#fff1f2',
                    border: '1px solid #fecaca',
                    borderRadius: '12px',
                    padding: '10px 12px',
                    fontSize: '12px',
                    fontWeight: 700,
                    color: '#991b1b',
                  }}
                >
                  This club was not approved for the pilot.
                  {selectedClub.rejectedReason ? ` (${selectedClub.rejectedReason})` : ''}
                </div>
              )}

              {!isSelectedOwner && (
                <div style={{ fontSize: '12px', color: '#b91c1c', fontWeight: 700 }}>
                  You can only edit clubs you own.
                </div>
              )}

              {isSelectedClubDisabled && (
                <div
                  data-testid="coach-club-disabled-banner"
                  style={{
                    backgroundColor: '#fff1f2',
                    border: '1px solid #fecaca',
                    borderRadius: '12px',
                    padding: '10px 12px',
                    fontSize: '12px',
                    fontWeight: 700,
                    color: '#991b1b',
                  }}
                >
                  {isDisabledByAdmin
                    ? 'Disabled by RoundOne. Contact support.'
                    : `${selectedClub.name} is currently disabled. Re-enable it below to edit details, schedule, or videos.`}
                  {selectedClub.disabledReason ? ` (${selectedClub.disabledReason})` : ''}
                </div>
              )}

              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                disabled={!canEditSelected}
                placeholder="Club name"
                aria-label="Club name"
                data-testid="coach-club-name-input"
                style={{ minHeight: '40px', borderRadius: '10px', border: '1px solid #dce3ee', padding: '0 12px', fontSize: '13px' }}
              />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 110px', gap: '8px' }}>
                <input
                  type="text"
                  value={editArea}
                  onChange={(e) => setEditArea(e.target.value)}
                  disabled={!canEditSelected}
                  placeholder="Area"
                  aria-label="Area"
                  data-testid="coach-club-area-input"
                  style={{ minHeight: '40px', borderRadius: '10px', border: '1px solid #dce3ee', padding: '0 12px', fontSize: '13px' }}
                />
                <input
                  type="number"
                  value={editFee}
                  onChange={(e) => setEditFee(e.target.value)}
                  disabled={!canEditSelected}
                  placeholder="Gym fee (opt.)"
                  aria-label="Gym fee (paid to the club)"
                  data-testid="coach-club-fee-input"
                  style={{ minHeight: '40px', borderRadius: '10px', border: '1px solid #dce3ee', padding: '0 12px', fontSize: '13px' }}
                />
              </div>
              <input
                type="text"
                value={editTimings}
                onChange={(e) => setEditTimings(e.target.value)}
                disabled={!canEditSelected}
                placeholder="Timings"
                aria-label="Timings"
                data-testid="coach-club-timings-input"
                style={{ minHeight: '40px', borderRadius: '10px', border: '1px solid #dce3ee', padding: '0 12px', fontSize: '13px' }}
              />
              <input
                type="text"
                value={editTagline}
                onChange={(e) => setEditTagline(e.target.value)}
                disabled={!canEditSelected}
                placeholder="Short tagline"
                aria-label="Short tagline"
                data-testid="coach-club-tagline-input"
                style={{ minHeight: '40px', borderRadius: '10px', border: '1px solid #dce3ee', padding: '0 12px', fontSize: '13px' }}
              />
              <button
                type="submit"
                disabled={!canEditSelected}
                data-testid="coach-save-club-btn"
                style={{
                  minHeight: '44px',
                  borderRadius: '12px',
                  border: 'none',
                  backgroundColor: canEditSelected ? '#2557ff' : '#cbd5e1',
                  color: '#ffffff',
                  fontSize: '13px',
                  fontWeight: 800,
                  cursor: canEditSelected ? 'pointer' : 'not-allowed',
                }}
              >
                Save Club Details
              </button>
            </form>
          ) : (
            <div
              style={{
                backgroundColor: '#ffffff',
                border: '1px solid #eceff5',
                borderRadius: '18px',
                padding: '16px',
                fontSize: '13px',
                color: '#64748b',
              }}
            >
              No owned club found yet.
            </div>
          )}

          {selectedClub && (
            <ClubPageEditor
              club={selectedClub}
              disabled={!canEditSelected}
              onSave={async (fields: ClubPageFieldsUpdate) => {
                setErrorMsg(null);
                setToast(null);
                try {
                  const updated = await updateOwnedClub(resolvedActor, selectedClub.id, fields, storeBackend);
                  setClubs((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
                  setToast(`Saved club page for ${updated.name}.`);
                  onStoreChanged?.();
                } catch (err) {
                  setErrorMsg(formatFirestoreActionError(err, 'club_edit'));
                }
              }}
            />
          )}

          {selectedClub && (
            <CoachFeesPanel
              club={selectedClub}
              members={members.filter((m) => m.uid !== selectedClub.ownerUid)}
              clubPageLink={buildClubJoinLink(getAppBaseUrl(), selectedClub.id)}
            />
          )}

          {selectedClub && <CoachRequestsPanel clubId={selectedClub.id} />}

          {selectedClub && (
            <CoachGiftCard clubId={selectedClub.id} ownerUid={resolvedActor.uid} />
          )}

          {/* Club Plan Card (hidden pricing during beta/pilot mode) */}
          {selectedClub && isSelectedOwner && (() => {
            if (pilotMode) {
              return (
                <section
                  data-testid="coach-club-plan-card"
                  style={{
                    backgroundColor: '#ecfdf5',
                    border: '1px solid #a7f3d0',
                    borderRadius: '20px',
                    padding: '16px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px',
                  }}
                >
                  <div style={{ fontSize: '14px', fontWeight: 900, color: '#15803d' }}>
                    Beta Testing · Free Club Access
                  </div>
                  <div style={{ fontSize: '12px', color: '#334155', lineHeight: 1.45 }}>
                    Up to {CLUB_PLAN_MAX_STUDENTS} students included during beta testing. {BETA_PRICING_NOTICE}
                  </div>
                </section>
              );
            }
            const clubPlanStatus = selectedClub.planStatus ?? 'trial';
            const trialDaysLeft = getClubTrialDaysLeft(selectedClub);
            const clubPriceLabel = formatPrice(
              selectedClub.pricePerMonthInr ?? CLUB_PLAN_PRICE_MONTHLY_INR,
              'IN',
            );
            const isPlanEntitled = clubPlanStatus === 'active' || (clubPlanStatus === 'trial' && trialDaysLeft > 0);
            return (
              <section
                data-testid="coach-club-plan-card"
                style={{
                  backgroundColor: '#ffffff',
                  border: '1px solid #dbe4ff',
                  borderRadius: '20px',
                  padding: '16px',
                  boxShadow: '0 8px 22px rgba(37, 87, 255, 0.06)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                  <div>
                    <div style={{ fontSize: '14px', fontWeight: 900, color: '#111318' }}>Club plan</div>
                    <div style={{ fontSize: '12px', fontWeight: 800, color: '#2557ff', marginTop: '2px' }}>
                      {clubPriceLabel} / month &bull; Up to {CLUB_PLAN_MAX_STUDENTS} students included
                    </div>
                  </div>
                  <span
                    data-testid="coach-club-plan-status"
                    style={{
                      fontSize: '10px',
                      fontWeight: 900,
                      padding: '3px 9px',
                      borderRadius: '999px',
                      backgroundColor: isPlanEntitled ? '#dcfce7' : '#fee2e2',
                      color: isPlanEntitled ? '#15803d' : '#b91c1c',
                      textTransform: 'uppercase',
                    }}
                  >
                    {clubPlanStatus}
                  </span>
                </div>

                <div style={{ fontSize: '12px', color: '#475569', lineHeight: 1.45 }}>
                  {clubPlanStatus === 'trial'
                    ? `Free club trial: ${trialDaysLeft} days left. All members have full subscriber access.`
                    : clubPlanStatus === 'active'
                      ? 'Active on this device and club. All members have full subscriber access (all programs, live tracking, 30 AI reviews/month).'
                      : 'Club plan inactive. Members revert to free access (Session 1) while keeping their history.'}
                </div>

                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={() => handleUpdateClubPlan('active')}
                    data-testid="coach-club-plan-subscribe-btn"
                    style={{
                      flex: 1.3,
                      minHeight: '40px',
                      borderRadius: '11px',
                      border: 'none',
                      backgroundColor: clubPlanStatus === 'active' ? '#16a34a' : '#2557ff',
                      color: '#ffffff',
                      fontSize: '12px',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    {clubPlanStatus === 'active' ? 'Subscribed (preview)' : 'Subscribe (preview)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleUpdateClubPlan('cancelled')}
                    data-testid="coach-club-plan-cancel-btn"
                    style={{
                      flex: 1,
                      minHeight: '40px',
                      borderRadius: '11px',
                      border: '1px solid #e2e8f0',
                      backgroundColor: '#f8fafc',
                      color: '#475569',
                      fontSize: '12px',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    Cancel
                  </button>
                </div>

                <div
                  data-testid="coach-club-plan-preview-note"
                  style={{ fontSize: '11px', color: '#64748b', fontWeight: 700 }}
                >
                  {BILLING_PREVIEW_MESSAGE}.
                </div>
              </section>
            );
          })()}

          {/* Owner Disable / Re-enable Club Controls */}
          {selectedClub && isSelectedOwner && (
            <section
              data-testid="coach-club-status-controls"
              style={{
                backgroundColor: '#ffffff',
                border: '1px solid #eceff5',
                borderRadius: '20px',
                padding: '16px',
                boxShadow: '0 6px 18px rgba(15, 23, 42, 0.04)',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
              }}
            >
              <div style={{ fontSize: '13px', fontWeight: 900, color: '#111318' }}>
                Club Availability
              </div>

              {!isSelectedClubDisabled ? (
                !confirmDisableClub ? (
                  <>
                    <input
                      type="text"
                      value={disableReason}
                      onChange={(e) => setDisableReason(e.target.value)}
                      placeholder="Reason (optional)"
                      aria-label="Reason for disabling club"
                      data-testid="owner-disable-reason-input"
                      style={{
                        minHeight: '38px',
                        borderRadius: '10px',
                        border: '1px solid #dce3ee',
                        padding: '0 10px',
                        fontSize: '12px',
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => setConfirmDisableClub(true)}
                      data-testid="owner-disable-club-btn"
                      style={{
                        minHeight: '42px',
                        borderRadius: '12px',
                        border: '1px solid #fecaca',
                        backgroundColor: '#fff1f2',
                        color: '#dc2626',
                        fontSize: '13px',
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      Disable Club
                    </button>
                  </>
                ) : (
                  <div
                    data-testid="owner-disable-club-confirm"
                    style={{
                      backgroundColor: '#fff1f2',
                      border: '1px solid #fca5a5',
                      borderRadius: '14px',
                      padding: '12px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px',
                    }}
                  >
                    <div style={{ fontSize: '13px', fontWeight: 900, color: '#991b1b' }}>
                      Disable {selectedClub.name}?
                    </div>
                    <p style={{ margin: 0, fontSize: '12px', color: '#7f1d1d', lineHeight: 1.45 }}>
                      {selectedClub.name} will be hidden from club lists, pending invites will be revoked, and members can join another club straight away. Videos and training history are kept safely.
                    </p>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button
                        type="button"
                        onClick={() => setConfirmDisableClub(false)}
                        style={{
                          flex: 1,
                          minHeight: '38px',
                          borderRadius: '10px',
                          border: '1px solid #e2e8f0',
                          backgroundColor: '#ffffff',
                          color: '#111318',
                          fontSize: '12px',
                          fontWeight: 800,
                          cursor: 'pointer',
                        }}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleDisableSelectedClub}
                        data-testid="confirm-disable-club-btn"
                        style={{
                          flex: 1.3,
                          minHeight: '38px',
                          borderRadius: '10px',
                          border: 'none',
                          backgroundColor: '#dc2626',
                          color: '#ffffff',
                          fontSize: '12px',
                          fontWeight: 900,
                          cursor: 'pointer',
                        }}
                      >
                        Confirm Disable
                      </button>
                    </div>
                  </div>
                )
              ) : isDisabledByAdmin ? (
                <div
                  data-testid="club-disabled-by-admin-notice"
                  style={{
                    backgroundColor: '#fff1f2',
                    border: '1px solid #fecaca',
                    borderRadius: '12px',
                    padding: '12px',
                    fontSize: '13px',
                    fontWeight: 800,
                    color: '#991b1b',
                  }}
                >
                  Disabled by RoundOne. Contact support.
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleEnableSelectedClub}
                  data-testid="owner-enable-club-btn"
                  style={{
                    minHeight: '42px',
                    borderRadius: '12px',
                    border: 'none',
                    backgroundColor: '#16a34a',
                    color: '#ffffff',
                    fontSize: '13px',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  Enable {selectedClub.name}
                </button>
              )}
            </section>
          )}
          {selectedClub && (
            <CoachMarketplaceSection
              coachUid={resolvedActor.uid}
              clubId={selectedClub.id}
              coachName={resolvedActor.name}
              approvedAtIso={selectedClub.approvedAt ?? null}
              pilotMode={pilotMode}
            />
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* 2. VIDEOS (Add / Edit / Delete YouTube or Drive links + Move Set) */}
      {/* ================================================================= */}
      {activeSection === 'videos' && (
        <div data-testid="coach-videos-section" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {isSelectedClubDisabled && (
            <div
              data-testid="coach-videos-disabled-notice"
              style={{
                backgroundColor: '#fff1f2',
                border: '1px solid #fecaca',
                borderRadius: '14px',
                padding: '10px 12px',
                fontSize: '12px',
                fontWeight: 700,
                color: '#991b1b',
              }}
            >
              {isDisabledByAdmin
                ? 'Disabled by RoundOne. Contact support. Videos cannot be edited.'
                : 'This club is disabled. Videos cannot be edited until re-enabled.'}
            </div>
          )}
          {selectedClub && (
            <CoachPlanMediaManager
              clubId={selectedClub.id}
              coachUser={resolvedActor}
              coachName={coachName || resolvedActor.name || 'Coach'}
              clubVideos={videos}
              backend={storeBackend}
              disabled={isSelectedClubDisabled}
              onChanged={onStoreChanged}
            />
          )}
          {selectedClub && (
            <LongVideoUploadPanel clubId={selectedClub.id} disabled={isSelectedClubDisabled} />
          )}

          {selectedClub && (
            <YouTubeTimestampsPanel
              disabled={isSelectedClubDisabled}
              onSaveClips={async (ytUrl, clips) => {
                const createdList: FirestoreClubVideoDoc[] = [];
                for (const c of clips) {
                  const created = await addClubVideoAsCoach(
                    resolvedActor,
                    selectedClub.id,
                    {
                      title: c.title,
                      url: ytUrl,
                      level: 'All Levels',
                      category: 'Technique',
                      durationMin: Math.max(1, Math.round(c.durationSec / 60)),
                      startSec: c.startSec,
                      endSec: c.endSec,
                    },
                    storeBackend,
                  );
                  createdList.push(created);
                }
                setVideos((prev) => [...createdList, ...prev]);
                setToast(`Saved ${createdList.length} clips from YouTube timestamps.`);
                onStoreChanged?.();
              }}
            />
          )}

          <form
            onSubmit={handleSaveVideo}
            data-testid="coach-video-form"
            style={{
              backgroundColor: '#ffffff',
              border: '1px solid #eceff5',
              borderRadius: '20px',
              padding: '16px',
              boxShadow: '0 8px 22px rgba(15, 23, 42, 0.05)',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '2px' }}>
              <Video size={16} color="#2557ff" />
              <span style={{ fontSize: '14px', fontWeight: 900, color: '#111318' }}>
                {editingVideoId ? 'Edit Club Video' : 'Add Club Video (YouTube or Drive)'}
              </span>
            </div>

            {videoError && (
              <div
                data-testid="coach-video-error"
                role="alert"
                style={{
                  backgroundColor: '#fff1f2',
                  border: '1px solid #fecaca',
                  borderRadius: '10px',
                  padding: '8px 10px',
                  fontSize: '12px',
                  fontWeight: 700,
                  color: '#b91c1c',
                }}
              >
                {videoError}
              </div>
            )}

            <input
              type="text"
              value={videoTitle}
              onChange={(e) => setVideoTitle(e.target.value)}
              placeholder="Video title (e.g. Slip & Counter 1-2)"
              aria-label="Video title"
              data-testid="coach-video-title-input"
              style={{ minHeight: '38px', borderRadius: '10px', border: '1px solid #dce3ee', padding: '0 10px', fontSize: '13px' }}
            />
            <input
              type="url"
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              placeholder="https://youtube.com/watch?v=... or https://drive.google.com/..."
              aria-label="Video link"
              data-testid="coach-video-url-input"
              style={{ minHeight: '38px', borderRadius: '10px', border: '1px solid #dce3ee', padding: '0 10px', fontSize: '13px' }}
            />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 78px', gap: '6px' }}>
              <select
                value={videoLevel}
                onChange={(e) => setVideoLevel(e.target.value as 'Beginner' | 'Intermediate' | 'All Levels')}
                aria-label="Video level"
                style={{ minHeight: '36px', borderRadius: '10px', border: '1px solid #dce3ee', padding: '0 6px', fontSize: '12px' }}
              >
                <option value="Beginner">Beginner</option>
                <option value="Intermediate">Intermediate</option>
                <option value="All Levels">All Levels</option>
              </select>
              <select
                value={videoCategory}
                onChange={(e) => setVideoCategory(e.target.value as ClubVideoCategory)}
                aria-label="Video category"
                style={{ minHeight: '36px', borderRadius: '10px', border: '1px solid #dce3ee', padding: '0 6px', fontSize: '12px' }}
              >
                <option value="Technique">Technique</option>
                <option value="Defense">Defense</option>
                <option value="Footwork">Footwork</option>
                <option value="Conditioning">Conditioning</option>
              </select>
              <input
                type="number"
                value={videoMinutes}
                onChange={(e) => setVideoMinutes(e.target.value)}
                min={1}
                placeholder="Min"
                aria-label="Length in minutes"
                style={{ minHeight: '36px', borderRadius: '10px', border: '1px solid #dce3ee', padding: '0 8px', fontSize: '12px' }}
              />
            </div>

            {/* Part 5: Soft trim start/end (mm:ss) + Preview */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: '6px', alignItems: 'center' }}>
              <input
                type="text"
                value={videoStartText}
                onChange={(e) => setVideoStartText(e.target.value)}
                placeholder="Start (mm:ss)"
                aria-label="Trim start time"
                data-testid="coach-video-start-input"
                style={{ minHeight: '36px', borderRadius: '10px', border: '1px solid #dce3ee', padding: '0 8px', fontSize: '12px' }}
              />
              <input
                type="text"
                value={videoEndText}
                onChange={(e) => setVideoEndText(e.target.value)}
                placeholder="End (mm:ss)"
                aria-label="Trim end time"
                data-testid="coach-video-end-input"
                style={{ minHeight: '36px', borderRadius: '10px', border: '1px solid #dce3ee', padding: '0 8px', fontSize: '12px' }}
              />
              <button
                type="button"
                disabled={!videoUrl.trim()}
                data-testid="coach-video-preview-trim-btn"
                onClick={() => setShowTrimPreview((v) => !v)}
                style={{
                  minHeight: '36px',
                  padding: '0 10px',
                  borderRadius: '10px',
                  border: '1px solid #c7d2fe',
                  backgroundColor: '#eef2ff',
                  color: '#2557ff',
                  fontSize: '11px',
                  fontWeight: 800,
                  cursor: videoUrl.trim() ? 'pointer' : 'not-allowed',
                }}
              >
                {showTrimPreview ? 'Hide preview' : 'Preview'}
              </button>
            </div>
            {(() => {
              const trimCheck = resolveVideoTrim(
                parseMmSsToSeconds(videoStartText),
                parseMmSsToSeconds(videoEndText),
              );
              return trimCheck.warning ? (
                <div data-testid="coach-video-trim-warning" style={{ fontSize: '11px', fontWeight: 700, color: '#92400e' }}>
                  {trimCheck.warning}
                </div>
              ) : null;
            })()}
            {showTrimPreview && videoUrl.trim() && (
              <SoftTrimVideoPlayer
                title={videoTitle || 'Preview'}
                url={videoUrl.trim()}
                startSec={parseMmSsToSeconds(videoStartText)}
                endSec={parseMmSsToSeconds(videoEndText)}
              />
            )}

            <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
              {editingVideoId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingVideoId(null);
                    setVideoTitle('');
                    setVideoUrl('');
                    setVideoError(null);
                  }}
                  style={{
                    flex: 1,
                    minHeight: '40px',
                    borderRadius: '10px',
                    border: '1px solid #e2e8f0',
                    backgroundColor: '#f8fafc',
                    color: '#475569',
                    fontSize: '12px',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
              )}
              <button
                type="submit"
                disabled={isSelectedClubDisabled}
                data-testid="coach-video-submit-btn"
                style={{
                  flex: 1.5,
                  minHeight: '40px',
                  borderRadius: '10px',
                  border: 'none',
                  backgroundColor: isSelectedClubDisabled ? '#cbd5e1' : '#2557ff',
                  color: '#ffffff',
                  fontSize: '13px',
                  fontWeight: 800,
                  cursor: isSelectedClubDisabled ? 'not-allowed' : 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '5px',
                }}
              >
                <Plus size={15} />
                {editingVideoId ? 'Save Changes' : 'Add Video'}
              </button>
            </div>
          </form>

          {/* Published Coach Video Links */}
          <section
            style={{
              backgroundColor: '#ffffff',
              border: '1px solid #eceff5',
              borderRadius: '20px',
              padding: '16px',
              boxShadow: '0 6px 18px rgba(15, 23, 42, 0.04)',
            }}
          >
            <div style={{ fontSize: '13px', fontWeight: 900, color: '#111318', marginBottom: '10px' }}>
              Added Video Links ({videos.length})
            </div>
            {videos.length === 0 ? (
              <p style={{ margin: 0, fontSize: '12px', color: '#64748b' }}>
                No video links added yet. Add a YouTube or Google Drive link above.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {videos.map((v) => (
                  <div
                    key={v.id}
                    data-testid={`coach-video-row-${v.id}`}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '8px',
                      backgroundColor: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      borderRadius: '12px',
                      padding: '10px 12px',
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '13px', fontWeight: 800, color: '#111318' }}>{v.title}</div>
                      <div style={{ fontSize: '11px', color: '#64748b' }}>
                        {v.sourceType.toUpperCase()} &bull; {v.level} &bull; {v.category} &bull; {v.durationMin}m
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingVideoId(v.id);
                          setVideoTitle(v.title);
                          setVideoUrl(v.url);
                          setVideoStartText(formatSecondsToMmSs(v.startSec));
                          setVideoEndText(formatSecondsToMmSs(v.endSec));
                          setVideoLevel(v.level);
                          setVideoCategory(v.category);
                          setVideoMinutes(String(v.durationMin));
                          setVideoError(null);
                        }}
                        data-testid={`edit-video-${v.id}`}
                        aria-label={`Edit ${v.title}`}
                        style={{
                          width: '32px',
                          height: '32px',
                          borderRadius: '8px',
                          border: '1px solid #dce3ee',
                          backgroundColor: '#ffffff',
                          color: '#2557ff',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: 'pointer',
                        }}
                      >
                        <Edit3 size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteVideo(v.id)}
                        data-testid={`delete-video-${v.id}`}
                        aria-label={`Delete ${v.title}`}
                        style={{
                          width: '32px',
                          height: '32px',
                          borderRadius: '8px',
                          border: '1px solid #fecaca',
                          backgroundColor: '#fff1f2',
                          color: '#dc2626',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: 'pointer',
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Limitless Boxing 30s Move Set Studio (for Limitless Boxing owners) */}
          {selectedClub?.id === LIMITLESS_BOXING_CLUB_ID && partnerClubMoves.length > 0 && (
            <section
              data-testid="coach-limitless-boxing-studio"
              style={{
                backgroundColor: '#ffffff',
                border: '1.5px solid #c7d2fe',
                borderRadius: '22px',
                padding: '16px',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                <div>
                  <span style={{ fontSize: '10px', fontWeight: 900, color: '#2557ff' }}>
                    LIMITLESS BOXING MOVE SET &bull; {publishedPartnerMoves.length}/{partnerClubMoves.length} LIVE ({getClubMoveSetDurationSec(publishedPartnerMoves)}s)
                  </span>
                </div>
                <div style={{ display: 'flex', gap: '5px' }}>
                  <button
                    type="button"
                    onClick={() => {
                      setPartnerMoveIdx(0);
                      setPartnerPlayAll((p) => !p);
                    }}
                    style={{
                      minHeight: '30px',
                      padding: '4px 10px',
                      borderRadius: '999px',
                      border: 'none',
                      backgroundColor: '#111318',
                      color: '#ffffff',
                      fontSize: '11px',
                      fontWeight: 800,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                    }}
                  >
                    <Play size={11} fill="#ffffff" />
                    {partnerPlayAll ? 'Playing 30s' : 'Play 30s'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      resetClubMoveSetAsCoach(role, LIMITLESS_BOXING_CLUB_ID);
                      setMoveSetVersion((v) => v + 1);
                    }}
                    aria-label="Reset move set"
                    style={{
                      width: '30px',
                      height: '30px',
                      borderRadius: '50%',
                      border: '1px solid #dce3ee',
                      backgroundColor: '#f8fafc',
                      color: '#475569',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                    }}
                  >
                    <RotateCcw size={12} />
                  </button>
                </div>
              </div>

              <CoachMovePlayer
                moves={partnerClubMoves}
                activeIndex={partnerMoveIdx}
                onChangeIndex={setPartnerMoveIdx}
                playAllMode={partnerPlayAll}
                onTogglePlayAll={setPartnerPlayAll}
                coachLabel={LIMITLESS_BOXING_CLUB.moveSet?.coachName}
                compact
              />

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {partnerClubMoves.map((mv, idx) => (
                  <div
                    key={mv.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '8px',
                      padding: '7px 8px',
                      borderRadius: '12px',
                      backgroundColor: '#f8fafc',
                      border: '1px solid #e2e8f0',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                      <img
                        src={resolveClubFrameUrl(mv.posterUrl)}
                        alt={mv.name}
                        style={{ width: '48px', height: '36px', borderRadius: '6px', objectFit: 'cover', flexShrink: 0 }}
                      />
                      <div style={{ fontSize: '12px', fontWeight: 800, color: '#111318', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {mv.name}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '4px', flexShrink: 0 }}>
                      <button
                        type="button"
                        onClick={() => {
                          reorderClubMoveAsCoach(role, LIMITLESS_BOXING_CLUB_ID, mv.id, 'up');
                          setMoveSetVersion((v) => v + 1);
                        }}
                        disabled={idx === 0}
                        aria-label={`Move ${mv.name} up`}
                        style={{ width: '26px', height: '26px', borderRadius: '6px', border: '1px solid #dce3ee', backgroundColor: '#fff', cursor: 'pointer' }}
                      >
                        <ArrowUp size={11} />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          reorderClubMoveAsCoach(role, LIMITLESS_BOXING_CLUB_ID, mv.id, 'down');
                          setMoveSetVersion((v) => v + 1);
                        }}
                        disabled={idx === partnerClubMoves.length - 1}
                        aria-label={`Move ${mv.name} down`}
                        style={{ width: '26px', height: '26px', borderRadius: '6px', border: '1px solid #dce3ee', backgroundColor: '#fff', cursor: 'pointer' }}
                      >
                        <ArrowDown size={11} />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          toggleClubMoveEnabledAsCoach(role, LIMITLESS_BOXING_CLUB_ID, mv.id);
                          setMoveSetVersion((v) => v + 1);
                        }}
                        style={{
                          minHeight: '26px',
                          padding: '2px 7px',
                          borderRadius: '6px',
                          border: 'none',
                          backgroundColor: mv.enabled ? '#dcfce7' : '#e2e8f0',
                          color: mv.enabled ? '#15803d' : '#475569',
                          fontSize: '10px',
                          fontWeight: 800,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '3px',
                        }}
                      >
                        {mv.enabled ? <Eye size={11} /> : <EyeOff size={11} />}
                        {mv.enabled ? 'Live' : 'Hidden'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
          {selectedClub && (
            <CoachVideosMarketplaceSection
              coachUid={resolvedActor.uid}
              clubId={selectedClub.id}
              students={studentMembers.map((m) => ({ uid: m.uid, name: m.name }))}
              videos={videos.map((v) => ({ id: v.id, title: v.title }))}
            />
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* 3. STUDENTS (Invite by email, list, remove membership only)       */}
      {/* ================================================================= */}
      {activeSection === 'students' && (
        <div data-testid="coach-students-section" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {selectedClub && (
            <CoachAttendanceCard
              clubId={selectedClub.id}
              members={members.filter((m) => m.uid !== selectedClub.ownerUid)}
            />
          )}

          {selectedClub && (
            <QrCodeCard
              value={buildClubJoinLink(getAppBaseUrl(), selectedClub.id)}
              title={`Join ${selectedClub.name} QR code`}
              subtitle="Print or share this QR code so students can join in one tap."
              fileName={`${selectedClub.id}-qr.png`}
              testId="coach-club-qr-card"
            />
          )}

          <form
            onSubmit={handleInviteStudent}
            data-testid="invite-student-form"
            style={{
              backgroundColor: '#ffffff',
              border: '1px solid #eceff5',
              borderRadius: '18px',
              padding: '14px',
              boxShadow: '0 6px 16px rgba(15, 23, 42, 0.04)',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <div style={{ fontSize: '13px', fontWeight: 900, color: '#111318', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <UserPlus size={15} color="#2557ff" />
              Invite Student (Club Access Included)
            </div>

            <div style={{ display: 'flex', gap: '6px' }}>
              {(['email', 'phone'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setInviteMethod(m)}
                  data-testid={`invite-method-${m}`}
                  style={{
                    flex: 1,
                    minHeight: '32px',
                    borderRadius: '10px',
                    border: inviteMethod === m ? '1.5px solid #2557ff' : '1px solid #e2e8f0',
                    backgroundColor: inviteMethod === m ? '#eef2ff' : '#f8fafc',
                    color: inviteMethod === m ? '#2557ff' : '#64748b',
                    fontSize: '11px',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  {m === 'email' ? 'By Email (mailto:)' : 'By Mobile (WhatsApp)'}
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', gap: '8px' }}>
              {inviteMethod === 'phone' ? (
                <input
                  type="tel"
                  value={invitePhone}
                  onChange={(e) => setInvitePhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  aria-label="Student mobile number"
                  data-testid="invite-student-phone-input"
                  style={{
                    flex: 1,
                    minHeight: '40px',
                    borderRadius: '10px',
                    border: '1px solid #dce3ee',
                    padding: '0 12px',
                    fontSize: '13px',
                  }}
                />
              ) : (
                <input
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="student@gmail.com"
                  aria-label="Student email"
                  data-testid="invite-student-email-input"
                  style={{
                    flex: 1,
                    minHeight: '40px',
                    borderRadius: '10px',
                    border: '1px solid #dce3ee',
                    padding: '0 12px',
                    fontSize: '13px',
                  }}
                />
              )}
              <button
                type="submit"
                data-testid="invite-student-submit-btn"
                style={{
                  minHeight: '40px',
                  padding: '0 14px',
                  borderRadius: '10px',
                  border: 'none',
                  backgroundColor: '#2557ff',
                  color: '#ffffff',
                  fontSize: '12px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                Invite
              </button>
            </div>

            {lastInviteShare && (
              <div
                data-testid="invite-share-banner"
                style={{
                  backgroundColor: '#eef2ff',
                  border: '1px solid #c7d2fe',
                  borderRadius: '12px',
                  padding: '10px 12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                  fontSize: '11px',
                  color: '#1e3a8a',
                }}
              >
                <div style={{ fontWeight: 800 }}>
                  Invite link for {lastInviteShare.label} (valid 14 days, single-use):
                </div>
                <div style={{ wordBreak: 'break-all', fontFamily: 'monospace', fontSize: '10px', color: '#334155' }}>
                  {lastInviteShare.link}
                </div>
                <a
                  href={lastInviteShare.actionUrl}
                  target={lastInviteShare.actionUrl.startsWith('https://') ? '_blank' : undefined}
                  rel={lastInviteShare.actionUrl.startsWith('https://') ? 'noopener noreferrer' : undefined}
                  data-testid="invite-share-action-link"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    minHeight: '32px',
                    padding: '4px 12px',
                    borderRadius: '9px',
                    backgroundColor: '#2557ff',
                    color: '#ffffff',
                    fontWeight: 800,
                    fontSize: '11px',
                    textDecoration: 'none',
                    alignSelf: 'flex-start',
                  }}
                >
                  {lastInviteShare.actionLabel}
                </a>
              </div>
            )}
          </form>

          {/* Active Club Members */}
          <section
            style={{
              backgroundColor: '#ffffff',
              border: '1px solid #eceff5',
              borderRadius: '20px',
              padding: '16px',
              boxShadow: '0 8px 22px rgba(15, 23, 42, 0.04)',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '8px',
                marginBottom: '10px',
              }}
            >
              <div
                data-testid="coach-students-count"
                style={{ fontSize: '13px', fontWeight: 900, color: '#111318' }}
              >
                Students: {studentMembers.length} / {CLUB_PLAN_MAX_STUDENTS}
              </div>
              {isClubAtStudentCap && (
                <span
                  data-testid="coach-students-full-badge"
                  style={{
                    fontSize: '10px',
                    fontWeight: 900,
                    padding: '2px 8px',
                    borderRadius: '999px',
                    backgroundColor: '#fee2e2',
                    color: '#b91c1c',
                  }}
                >
                  Full
                </span>
              )}
            </div>
            {studentMembers.length === 0 ? (
              <p style={{ margin: 0, fontSize: '12px', color: '#64748b' }}>
                No students joined yet. Invite a student by email or mobile above.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {studentMembers.map((m) => {
                  const isConfirming = pendingRemoveMember?.uid === m.uid;
                  return (
                    <div
                      key={m.uid}
                      data-testid={`club-student-row-${m.uid}`}
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '8px',
                        backgroundColor: '#f8fafc',
                        border: '1px solid #e2e8f0',
                        borderRadius: '12px',
                        padding: '10px 12px',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '10px',
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: '13px', fontWeight: 800, color: '#111318' }}>{m.name}</div>
                          <div style={{ fontSize: '11px', color: '#64748b' }}>{m.email}</div>
                        </div>
                        {!isConfirming && (
                          <button
                            type="button"
                            onClick={() =>
                              setPendingRemoveMember({ uid: m.uid, email: m.email, name: m.name })
                            }
                            data-testid={`remove-student-btn-${m.uid}`}
                            style={{
                              minHeight: '32px',
                              padding: '4px 10px',
                              borderRadius: '9px',
                              border: '1px solid #fecaca',
                              backgroundColor: '#fff1f2',
                              color: '#dc2626',
                              fontSize: '11px',
                              fontWeight: 800,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                            }}
                          >
                            <UserMinus size={12} /> Remove
                          </button>
                        )}
                      </div>
                      {isConfirming && (
                        <div
                          data-testid={`remove-student-confirm-${m.uid}`}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '8px',
                            backgroundColor: '#fff1f2',
                            border: '1px solid #fca5a5',
                            borderRadius: '10px',
                            padding: '8px 10px',
                            flexWrap: 'wrap',
                          }}
                        >
                          <span style={{ fontSize: '11px', fontWeight: 700, color: '#991b1b' }}>
                            Remove {m.name} from {selectedClub?.name ?? 'this club'}?
                          </span>
                          <div style={{ width: '100%' }}>
                            <StudentRemovalReasonBox
                              monthlyFeeInr={selectedClub?.monthlyFeeInr ?? 0}
                              daysRemainingInMonth={Math.max(1, 30 - new Date().getUTCDate())}
                              onConfirmRemove={async () => {
                                await handleRemoveStudent({ uid: m.uid, email: m.email, name: m.name });
                              }}
                            />
                          </div>
                          <div style={{ display: 'flex', gap: '6px' }}>
                            <button
                              type="button"
                              onClick={() => setPendingRemoveMember(null)}
                              style={{
                                minHeight: '28px',
                                padding: '2px 9px',
                                borderRadius: '7px',
                                border: '1px solid #e2e8f0',
                                backgroundColor: '#ffffff',
                                color: '#111318',
                                fontSize: '11px',
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveStudent({ uid: m.uid, email: m.email, name: m.name })}
                              data-testid={`confirm-remove-student-${m.uid}`}
                              style={{
                                minHeight: '28px',
                                padding: '2px 9px',
                                borderRadius: '7px',
                                border: 'none',
                                backgroundColor: '#dc2626',
                                color: '#ffffff',
                                fontSize: '11px',
                                fontWeight: 800,
                                cursor: 'pointer',
                              }}
                            >
                              Confirm Remove
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Pending Invites (Email & Phone) */}
          {invites.filter((i) => i.status === 'pending').length > 0 && (
            <section
              data-testid="pending-invites-section"
              style={{
                backgroundColor: '#ffffff',
                border: '1px solid #eceff5',
                borderRadius: '20px',
                padding: '16px',
                boxShadow: '0 6px 18px rgba(15, 23, 42, 0.04)',
              }}
            >
              <div style={{ fontSize: '13px', fontWeight: 900, color: '#111318', marginBottom: '10px' }}>
                Pending Invites ({invites.filter((i) => i.status === 'pending').length})
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {invites
                  .filter((i) => i.status === 'pending')
                  .map((inv) => {
                    const targetLabel = inv.phone || inv.email || inv.id;
                    const inviteLink =
                      inv.code && selectedClub
                        ? buildInviteLink(getAppBaseUrl(), selectedClub.id, inv.code)
                        : null;
                    const shareHref =
                      inviteLink && selectedClub
                        ? inv.method === 'phone' && inv.phone
                          ? buildWhatsAppInviteUrl(inv.phone, buildInviteMessage(selectedClub.name, inviteLink))
                          : inv.email
                            ? buildMailtoInviteUrl(inv.email, buildInviteMessage(selectedClub.name, inviteLink), selectedClub.name)
                            : null
                        : null;
                    return (
                      <div
                        key={inv.id}
                        data-testid={`pending-invite-row-${inv.id}`}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '8px',
                          backgroundColor: '#f8fafc',
                          border: '1px solid #e2e8f0',
                          borderRadius: '12px',
                          padding: '9px 12px',
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: '12px', fontWeight: 700, color: '#111318' }}>
                            {targetLabel}
                          </div>
                          <div style={{ fontSize: '10px', color: '#64748b' }}>
                            {inv.method === 'phone' ? 'WhatsApp' : 'Email'}
                            {inv.expiresAt ? ` · Expires ${formatShortUtcDate(inv.expiresAt)}` : ''}
                          </div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                          {shareHref && (
                            <a
                              href={shareHref}
                              target={shareHref.startsWith('https://') ? '_blank' : undefined}
                              rel={shareHref.startsWith('https://') ? 'noopener noreferrer' : undefined}
                              style={{
                                minHeight: '28px',
                                padding: '3px 8px',
                                borderRadius: '8px',
                                border: '1px solid #c7d2fe',
                                backgroundColor: '#eef2ff',
                                color: '#2557ff',
                                fontSize: '11px',
                                fontWeight: 800,
                                textDecoration: 'none',
                                display: 'inline-flex',
                                alignItems: 'center',
                              }}
                            >
                              {inv.method === 'phone' ? 'WhatsApp' : 'Email'}
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => handleRevokeInvite(inv)}
                            data-testid={`revoke-invite-btn-${inv.id}`}
                            style={{
                              minHeight: '28px',
                              padding: '3px 8px',
                              borderRadius: '8px',
                              border: '1px solid #fecaca',
                              backgroundColor: '#fff1f2',
                              color: '#dc2626',
                              fontSize: '11px',
                              fontWeight: 800,
                              cursor: 'pointer',
                            }}
                          >
                            Revoke
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </section>
          )}
          {selectedClub && (
            <CoachStudentsMarketplaceSection
              coachUid={resolvedActor.uid}
              clubId={selectedClub.id}
              clubName={selectedClub.name}
              inviteLink={buildInviteLink(
                typeof window !== 'undefined' ? window.location.origin : 'https://roundone-ai-live.web.app',
                selectedClub.id,
                '',
              )}
              students={studentMembers.map((m) => ({ uid: m.uid, name: m.name }))}
            />
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* 4. MONITOR (Consented students ONLY + Ask to share for non-consenting members) */}
      {/* ================================================================= */}
      {activeSection === 'monitor' && (() => {
        const consentedUids = new Set(consentedRows.map((r) => r.uid));
        const nonConsentedMembers = members.filter((m) => !consentedUids.has(m.uid));
        const enrichedConsented = consentedRows.map((st) => {
          const daysDone = Math.min(30, st.sessionsCompleted);
          const flags = deriveStudentFlags({
            lastTrainedDate: st.lastSessionDate,
            latestScore: st.latestJabCrossScore,
            daysRetried: [],
            skipReasons: st.skipReasons,
          });
          return {
            ...st,
            daysDone,
            lastTrainedDate: st.lastSessionDate,
            latestScore: st.latestJabCrossScore,
            flags,
          };
        });
        const sortedConsented = filterAndSortStudentSummaries(enrichedConsented, monitorSearch, monitorSort);
        const filteredNonConsented = monitorSearch.trim()
          ? nonConsentedMembers.filter((m) => m.name.toLowerCase().includes(monitorSearch.trim().toLowerCase()))
          : nonConsentedMembers;

        return (
        <div data-testid="coach-monitor-section" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {/* Search & Sort bar */}
          {(consentedRows.length > 0 || nonConsentedMembers.length > 0) && (
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <input
                type="text"
                data-testid="monitor-search-input"
                placeholder="Search student..."
                value={monitorSearch}
                onChange={(e) => setMonitorSearch(e.target.value)}
                style={{
                  flex: 1,
                  minWidth: '150px',
                  minHeight: '44px',
                  borderRadius: '12px',
                  border: '1px solid #cbd5e1',
                  padding: '0 12px',
                  fontSize: '13px',
                  backgroundColor: '#fff',
                }}
              />
              <select
                data-testid="monitor-sort-select"
                aria-label="Sort students"
                value={monitorSort}
                onChange={(e) => setMonitorSort(e.target.value as MonitorSortKey)}
                style={{
                  minHeight: '44px',
                  borderRadius: '12px',
                  border: '1px solid #cbd5e1',
                  padding: '0 10px',
                  fontSize: '13px',
                  fontWeight: 700,
                  backgroundColor: '#fff',
                  color: '#1e293b',
                }}
              >
                <option value="last_trained">Last trained</option>
                <option value="score_low">Lowest score</option>
                <option value="days_done">Days done</option>
                <option value="name">Name (A–Z)</option>
              </select>
            </div>
          )}

          {consentedRows.length === 0 && nonConsentedMembers.length === 0 ? (
            <div
              data-testid="coach-monitor-empty"
              style={{
                backgroundColor: '#ffffff',
                border: '1px solid #eceff5',
                borderRadius: '20px',
                padding: '18px',
                fontSize: '13px',
                color: '#64748b',
                lineHeight: 1.5,
                boxShadow: '0 6px 18px rgba(15, 23, 42, 0.04)',
              }}
            >
              No consenting students to display yet. Students appear here only if they agree to share their training summary with their club coach.
            </div>
          ) : (
            <>
              {sortedConsented.map((st) => {
                const isOpen = selectedMonitorUid === st.uid;
                return (
                <div
                  key={st.uid}
                  data-testid={`monitor-student-${st.uid}`}
                  style={{
                    backgroundColor: '#ffffff',
                    border: '1px solid #eceff5',
                    borderRadius: '18px',
                    padding: '14px',
                    boxShadow: '0 6px 18px rgba(15, 23, 42, 0.04)',
                  }}
                >
                  <button
                    type="button"
                    data-testid={`monitor-open-${st.uid}`}
                    onClick={() => setSelectedMonitorUid(isOpen ? null : st.uid)}
                    style={{
                      width: '100%',
                      background: 'transparent',
                      border: 'none',
                      padding: 0,
                      textAlign: 'left',
                      cursor: 'pointer',
                    }}
                  >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                      <div
                        style={{
                          width: '38px',
                          height: '38px',
                          borderRadius: '50%',
                          backgroundColor: '#eef2ff',
                          color: '#2557ff',
                          fontSize: '13px',
                          fontWeight: 900,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        {initials(st.name)}
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: '14px', fontWeight: 900, color: '#111318' }}>{st.name}</div>
                        <div style={{ fontSize: '11px', color: '#64748b' }}>
                          {st.daysDone}/30 days &bull; {st.programProgressSummary}
                        </div>
                      </div>
                    </div>
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <div style={{ fontSize: '10px', color: '#8a94a6', fontWeight: 700 }}>Latest score</div>
                      <div style={{ fontSize: '16px', fontWeight: 900, color: '#2557ff' }}>
                        {st.latestJabCrossScore !== null ? `${st.latestJabCrossScore}/100` : '—'}
                      </div>
                    </div>
                  </div>
                  </button>

                  {/* Status markers */}
                  {(st.flags.needsHelp || st.flags.inactive7Days) && (
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '8px' }}>
                      {st.flags.needsHelp && (
                        <span
                          data-testid={`monitor-needs-help-${st.uid}`}
                          style={{
                            fontSize: '11px',
                            fontWeight: 800,
                            padding: '2px 8px',
                            borderRadius: '999px',
                            backgroundColor: '#fef3c7',
                            color: '#92400e',
                          }}
                        >
                          Needs help
                        </span>
                      )}
                      {st.flags.inactive7Days && (
                        <span
                          data-testid={`monitor-inactive-${st.uid}`}
                          style={{
                            fontSize: '11px',
                            fontWeight: 800,
                            padding: '2px 8px',
                            borderRadius: '999px',
                            backgroundColor: '#f1f5f9',
                            color: '#475569',
                          }}
                        >
                          Inactive 7 days
                        </span>
                      )}
                    </div>
                  )}

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '6px', marginBottom: '10px' }}>
                    <div style={{ backgroundColor: '#f8fafc', borderRadius: '10px', padding: '7px 9px' }}>
                      <div style={{ fontSize: '10px', color: '#8a94a6', fontWeight: 700 }}>Days / 30</div>
                      <div style={{ fontSize: '13px', fontWeight: 900, color: '#111318' }}>{st.daysDone}/30</div>
                    </div>
                    <div style={{ backgroundColor: '#f8fafc', borderRadius: '10px', padding: '7px 9px' }}>
                      <div style={{ fontSize: '10px', color: '#8a94a6', fontWeight: 700 }}>Sessions</div>
                      <div style={{ fontSize: '13px', fontWeight: 900, color: '#111318' }}>
                        {st.sessionsCompleted}
                      </div>
                    </div>
                    <div style={{ backgroundColor: '#f8fafc', borderRadius: '10px', padding: '7px 9px' }}>
                      <div style={{ fontSize: '10px', color: '#8a94a6', fontWeight: 700 }}>Last trained</div>
                      <div style={{ fontSize: '12px', fontWeight: 800, color: '#111318' }}>
                        {st.lastSessionDate ?? '—'}
                      </div>
                    </div>
                  </div>

                  {st.skipReasons.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: isOpen ? '10px' : '0' }}>
                      {st.skipReasons.map((sr, idx) => {
                        const isPain = (sr.reason as SkipReasonId) === 'pain_or_discomfort';
                        return (
                          <span
                            key={`${sr.segmentId}-${idx}`}
                            data-testid={isPain ? 'monitor-pain-highlight' : undefined}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              fontSize: '11px',
                              fontWeight: 800,
                              padding: '3px 9px',
                              borderRadius: '999px',
                              backgroundColor: isPain ? '#fee2e2' : '#f1f5f9',
                              border: isPain ? '1px solid #fca5a5' : '1px solid #e2e8f0',
                              color: isPain ? '#b91c1c' : '#475569',
                            }}
                          >
                            {isPain && <AlertTriangle size={11} />}
                            {formatSkipReasonLabel(sr.reason)}
                          </span>
                        );
                      })}
                    </div>
                  )}

                  {/* Expandable Student Detail Drawer */}
                  {isOpen && (
                    <div
                      data-testid={`monitor-detail-${st.uid}`}
                      style={{
                        borderTop: '1px solid #e2e8f0',
                        paddingTop: '10px',
                        marginTop: '6px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '10px',
                      }}
                    >
                      <div style={{ fontSize: '12px', color: '#475569' }}>
                        <strong>Numbers only (no camera video):</strong> {st.sessionsCompleted} sessions &bull; Latest score:{' '}
                        {st.latestJabCrossScore !== null ? `${st.latestJabCrossScore}/100` : 'Not measured'}
                      </div>

                      {/* Coach private note */}
                      <div>
                        <label style={{ display: 'block', fontSize: '11px', fontWeight: 800, color: '#475569', marginBottom: '4px' }}>
                          Coach&apos;s private note (only you can see this)
                        </label>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <input
                            type="text"
                            data-testid={`coach-private-note-${st.uid}`}
                            placeholder="Add private coaching note..."
                            value={privateNotesByUid[st.uid] ?? ''}
                            onChange={(e) =>
                              setPrivateNotesByUid((prev) => ({ ...prev, [st.uid]: e.target.value }))
                            }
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
                            data-testid={`save-private-note-${st.uid}`}
                            onClick={() => setToast(`Private note saved for ${st.name}.`)}
                            style={{
                              minHeight: '44px',
                              padding: '0 12px',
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

                      {/* Send feedback */}
                      <div>
                        <label style={{ display: 'block', fontSize: '11px', fontWeight: 800, color: '#475569', marginBottom: '4px' }}>
                          Send feedback to {st.name}
                        </label>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <input
                            type="text"
                            data-testid={`monitor-feedback-input-${st.uid}`}
                            placeholder="Short message or tip..."
                            value={feedbackDraftByUid[st.uid] ?? ''}
                            onChange={(e) =>
                              setFeedbackDraftByUid((prev) => ({ ...prev, [st.uid]: e.target.value }))
                            }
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
                            data-testid={`monitor-send-feedback-${st.uid}`}
                            onClick={() => {
                              const msg = (feedbackDraftByUid[st.uid] ?? '').trim();
                              if (!msg) return;
                              setFeedbackDraftByUid((prev) => ({ ...prev, [st.uid]: '' }));
                              setToast(`Feedback sent to ${st.name}.`);
                            }}
                            style={{
                              minHeight: '44px',
                              padding: '0 12px',
                              borderRadius: '10px',
                              border: 'none',
                              backgroundColor: '#2557ff',
                              color: '#fff',
                              fontSize: '12px',
                              fontWeight: 800,
                              cursor: 'pointer',
                            }}
                          >
                            Send feedback
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
                );
              })}

              {/* Non-consenting club members: show "Has not shared progress" + "Ask to share" */}
              {filteredNonConsented.map((m) => (
                <div
                  key={m.uid}
                  data-testid={`monitor-unshared-${m.uid}`}
                  style={{
                    backgroundColor: '#f8fafc',
                    border: '1px dashed #cbd5e1',
                    borderRadius: '16px',
                    padding: '12px 14px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '10px',
                  }}
                >
                  <div>
                    <div style={{ fontSize: '14px', fontWeight: 800, color: '#1e293b' }}>{m.name}</div>
                    <div style={{ fontSize: '12px', color: '#64748b' }}>Has not shared progress</div>
                  </div>
                  <button
                    type="button"
                    data-testid={`ask-to-share-${m.uid}`}
                    onClick={() => setToast(`Share request sent to ${m.name}.`)}
                    style={{
                      minHeight: '44px',
                      padding: '0 12px',
                      borderRadius: '10px',
                      border: '1px solid #2557ff',
                      backgroundColor: '#eef2ff',
                      color: '#2557ff',
                      fontSize: '12px',
                      fontWeight: 800,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    Ask to share
                  </button>
                </div>
              ))}
            </>
          )}
        </div>
        );
      })()}

      {/* Waitlist visibility on Students tab */}
      {activeSection === 'students' && waitlist.length > 0 && (
        <section
          data-testid="coach-students-waitlist"
          style={{
            marginTop: '14px',
            backgroundColor: '#ffffff',
            border: '1px solid #fde68a',
            borderRadius: '18px',
            padding: '14px',
          }}
        >
          <h3 style={{ margin: '0 0 8px 0', fontSize: '13px', fontWeight: 900, color: '#92400e' }}>
            Waitlist ({waitlist.length})
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {waitlist.map((w) => (
              <div key={w.uid} style={{ fontSize: '12px', color: '#334155', display: 'flex', justifyContent: 'space-between' }}>
                <span><strong>{w.name}</strong> ({w.email})</span>
                <span style={{ color: '#64748b' }}>{w.phone ?? ''}</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
