import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Gauge,
  MapPin,
  Pause,
  Play,
  Search,
  Sparkles,
  Users,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  COACH_SPECIALITIES,
  CoachProfileDoc,
  FastJoinAnswers,
  FeeRangeFilter,
  LIMITLESS_DEFAULT_COACH_PROFILE,
  PublicClubDoc,
  buildPublicClubProjection,
  filterAndSortPublicClubs,
  getSpotsLeftLabel,
} from '../lib/coachProfiles';
import { ClubOnboardingPayload, ClubOnboardingWizard } from '../components/ClubOnboardingWizard';
import { CoachPublicProfileCard } from '../components/marketplace/CoachPublicProfileCard';
import { FastJoinModal } from '../components/FastJoinModal';
import {
  BoxingClub,
  ClubMoveClip,
  ClubTrainingVideo,
  ClubVideoCategory,
  LIMITLESS_BOXING_CLUB,
  LIMITLESS_BOXING_CLUB_ID,
  getClubMoveSetDurationSec,
  resolveClubFrameUrl,
} from '../data/clubs';
import {
  ClubMembership,
  joinClub,
  leaveClub,
  loadCompletedClubVideos,
  markClubVideoCompleted,
} from '../lib/clubMembership';
import { getEffectiveClubMoves } from '../lib/clubStore';
import {
  CLUB_FULL_MESSAGE,
  formatFirestoreActionError,
  getYouTubeEmbedUrl,
} from '../lib/firestoreStore';
import { WorkoutRecord, saveWorkout } from '../lib/activity';
import { CoachMovePlayer } from '../components/CoachMovePlayer';
import { VerifiedBadge } from '../components/pilot/VerifiedBadge';
import { ClubPageDetails } from '../components/pilot/ClubPageDetails';
import { SoftTrimVideoPlayer } from '../components/pilot/SoftTrimVideoPlayer';
import { StudentFeeCard } from '../components/pilot/StudentFeeCard';
import { StudentRequestsCard } from '../components/pilot/StudentRequestsCard';
import { StudentMarketplaceSection } from '../components/marketplace/StudentMarketplaceSection';
import { ClubLimitsNotice } from '../components/marketplace/OpenClubAndLimitsPanel';
import { evaluateClubJoinLimit } from '../lib/freeTierAndLimits';
import { PILOT_CLUB_FULL_MESSAGE, isClubFull, isClubVerified } from '../lib/pilotClubs';
import {
  applyPreservesPitch,
  loadCoachSoundPreference,
  saveCoachSoundPreference,
  shouldAutoUnmuteOnFirstTap,
} from '../lib/coachSound';
import {
  CLUB_PLAN_MAX_STUDENTS,
  COACH_LADDER_ORDER,
  COACH_PAYMENT_TRUST_LINE,
  COMING_SOON_IN_COUNTRY_MESSAGE,
  PricingRegion,
  formatPrice,
  getPrices,
  priceForUser,
} from '../config/pricing';
import { formatShortUtcDate, getHomeClubSwitchStatus } from '../lib/clubInvites';
import { BETA_PRICING_NOTICE, PILOT_MODE } from '../config/pilot';

type MemberSubTab = 'videos' | 'parts';

interface ClubsScreenProps {
  membership: ClubMembership | null;
  onMembershipChange: (next: ClubMembership | null) => void;
  onActivityLogged?: () => void;
  onWorkoutSaved?: (workout: WorkoutRecord) => void;
  /** Clubs accessible to this signed-in user (Limitless Boxing + any clubs a coach invited them to). */
  availableClubs?: readonly BoxingClub[];
  /** Optional callback when user joins a club (triggers Firestore membership + consent prompt). */
  onJoinClubInCloud?: (club: BoxingClub) => Promise<void> | void;
  /** Optional callback when user leaves their home club. */
  onLeaveClubInCloud?: (club: BoxingClub) => Promise<void> | void;
  /** Optional initial club ID to display. */
  initialClubId?: string | null;
  /** Regional pricing tier derived from user's country. */
  region?: PricingRegion;
  /** True only for active subscribers (not trial, not expired). */
  isSubscriber?: boolean;
  /** ISO timestamp of the last home club join/switch/leave. */
  homeClubChangedAt?: string | null;
  /** True when user is exempt from the 30-day switch limit (removed or club disabled). */
  clubSwitchExempt?: boolean;
  /** Whether the monthly coach credit has already been used this calendar month. */
  creditUsedThisMonth?: boolean;
  /** Callback to navigate to PlansScreen when needed. */
  onOpenPlans?: () => void;
  /** Callback to open the Coach "Create your club" form directly from the Clubs tab. */
  onOpenCreateClub?: () => void;
  /** Hides pricing numbers during beta/pilot when true. */
  pilotMode?: boolean;
  /** Signed-in user UID for fees, receipts, and sparring/review requests. */
  authUserId?: string | null;
  /** Display name used on marketplace bookings. */
  studentName?: string;
  /** ISO country code; drives the India in-person booking check. */
  studentCountry?: string;
  /** Under-18 students need guardian consent before booking sparring. */
  isUnder18?: boolean;
  /** Signed-in user's club IDs (used for ClubLimitsNotice). */
  currentClubIds?: readonly string[];
  /** ISO timestamps of the user's recent club joins (used for ClubLimitsNotice). */
  clubJoinHistoryIso?: readonly string[];
  /** Public club projections for search (no private/billing/email/phone fields). */
  publicClubs?: readonly PublicClubDoc[];
  /** Coach profiles keyed by coach uid (for public coach profile view). */
  coachProfilesByUid?: Record<string, CoachProfileDoc>;
  /** Signed-in user's display name for prefilling fast join & coach onboarding. */
  userName?: string;
  /** Called when a user completes the 60-second Fast Join form. */
  onFastJoinClub?: (club: PublicClubDoc, answers: FastJoinAnswers) => Promise<void>;
  /** Called when a user joins a full club's waitlist. */
  onJoinWaitlist?: (club: PublicClubDoc) => Promise<void>;
  /** Called when a coach finishes the 3-step club onboarding flow. */
  onStartCoachClub?: (payload: ClubOnboardingPayload) => Promise<void>;
}

const VIDEO_CATEGORIES: readonly (ClubVideoCategory | 'All')[] = [
  'All',
  'Technique',
  'Defense',
  'Footwork',
  'Conditioning',
];

export const ClubsScreen: React.FC<ClubsScreenProps> = ({
  membership,
  onMembershipChange,
  onActivityLogged,
  onWorkoutSaved,
  availableClubs,
  onJoinClubInCloud,
  onLeaveClubInCloud,
  initialClubId = null,
  region = 'IN',
  isSubscriber = false,
  homeClubChangedAt = null,
  clubSwitchExempt = false,
  creditUsedThisMonth = false,
  onOpenPlans: _onOpenPlans,
  onOpenCreateClub,
  pilotMode = PILOT_MODE,
  authUserId = null,
  studentName,
  studentCountry,
  isUnder18 = false,
  currentClubIds,
  clubJoinHistoryIso,
  publicClubs,
  coachProfilesByUid = {},
  userName = '',
  onFastJoinClub,
  onJoinWaitlist,
  onStartCoachClub,
}) => {
  // Normal users see ONLY active clubs (Limitless Boxing + approved pilot clubs + any active club they belong to).
  const accessibleClubs = useMemo(() => {
    const source = availableClubs !== undefined ? availableClubs : [LIMITLESS_BOXING_CLUB];
    return source.filter((c) => c.status !== 'disabled' && c.status !== 'pending' && c.status !== 'rejected');
  }, [availableClubs]);

  const defaultClubId =
    initialClubId && accessibleClubs.some((c) => c.id === initialClubId)
      ? initialClubId
      : membership?.clubId && accessibleClubs.some((c) => c.id === membership.clubId)
        ? membership.clubId
        : accessibleClubs[0]?.id ?? LIMITLESS_BOXING_CLUB_ID;

  const [selectedClubId, setSelectedClubId] = useState<string>(defaultClubId);

  useEffect(() => {
    if (!accessibleClubs.some((c) => c.id === selectedClubId)) {
      setSelectedClubId(accessibleClubs[0]?.id ?? LIMITLESS_BOXING_CLUB_ID);
    }
  }, [accessibleClubs, selectedClubId]);

  const currentClub =
    accessibleClubs.find((c) => c.id === selectedClubId) ??
    accessibleClubs[0] ??
    LIMITLESS_BOXING_CLUB;

  const isMember = membership?.clubId === currentClub.id || accessibleClubs.some((c) => c.id === currentClub.id && c.id !== LIMITLESS_BOXING_CLUB_ID);

  // Player & tab state
  const [subTab, setSubTab] = useState<MemberSubTab>('videos');
  const [videoCategory, setVideoCategory] = useState<ClubVideoCategory | 'All'>('All');
  const [activeVideo, setActiveVideo] = useState<ClubTrainingVideo | null>(null);
  const [videoPlaying, setVideoPlaying] = useState<boolean>(true);
  const [videoSlowMo, setVideoSlowMo] = useState<boolean>(false);
  const [videoMuted, setVideoMuted] = useState<boolean>(true);
  const [frameIdx, setFrameIdx] = useState<number>(0);
  const [activeMoveIdx, setActiveMoveIdx] = useState<number>(0);
  const [playAllMoves, setPlayAllMoves] = useState<boolean>(false);
  const [completedVideoIds, setCompletedVideoIds] = useState<string[]>(() => loadCompletedClubVideos());
  const [justLoggedBanner, setJustLoggedBanner] = useState<string | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [selectedPlanId] = useState<string | null>(null);
  const activeVideoRef = useRef<HTMLVideoElement | null>(null);
  const videoInteractedRef = useRef<boolean>(false);

  // Search, coach profile, fast join, waitlist & coach onboarding state
  const [searchQuery, setSearchQuery] = useState('');
  const [areaFilter, setAreaFilter] = useState('all');
  const [specialityFilter, setSpecialityFilter] = useState('all');
  const [levelFilter, setLevelFilter] = useState('all');
  const [feeFilter, setFeeFilter] = useState<FeeRangeFilter>('all');
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [viewingPublicClub, setViewingPublicClub] = useState<PublicClubDoc | null>(null);
  const [fastJoinClub, setFastJoinClub] = useState<PublicClubDoc | null>(null);
  const [showCoachWizard, setShowCoachWizard] = useState(false);
  const [waitlistJoinedClubIds, setWaitlistJoinedClubIds] = useState<string[]>([]);

  const searchablePublicClubs = useMemo<PublicClubDoc[]>(() => {
    if (publicClubs && publicClubs.length > 0) {
      return [...publicClubs];
    }
    return accessibleClubs.map((c) =>
      buildPublicClubProjection(
        {
          id: c.id,
          name: c.name,
          area: c.area,
          city: c.city,
          openHours: c.openHours,
          monthlyFeeInr: c.monthlyFeeInr,
          tagline: c.tagline,
          ownerUid: c.id === LIMITLESS_BOXING_CLUB_ID ? LIMITLESS_DEFAULT_COACH_PROFILE.coachUid : 'coach-local',
          status: c.status,
          planStatus: c.planStatus ?? 'active',
          trialEndsAtMs: c.trialEndsAtMs ?? null,
          studentCount: c.studentCount ?? 0,
        },
        c.id === LIMITLESS_BOXING_CLUB_ID ? LIMITLESS_DEFAULT_COACH_PROFILE : null,
      ),
    );
  }, [publicClubs, accessibleClubs]);

  const filteredPublicClubs = useMemo(
    () =>
      filterAndSortPublicClubs(searchablePublicClubs, {
        query: searchQuery,
        area: areaFilter,
        speciality: specialityFilter,
        level: levelFilter,
        feeRange: feeFilter,
        verifiedOnly,
      }),
    [searchablePublicClubs, searchQuery, areaFilter, specialityFilter, levelFilter, feeFilter, verifiedOnly],
  );

  const uniqueAreas = useMemo(
    () => Array.from(new Set(searchablePublicClubs.filter((c) => c.isListed).map((c) => c.area).filter(Boolean))),
    [searchablePublicClubs],
  );

  const resolveCoachProfileForClub = (club: PublicClubDoc): CoachProfileDoc => {
    if (coachProfilesByUid[club.ownerUid]) return coachProfilesByUid[club.ownerUid];
    if (club.clubId === LIMITLESS_BOXING_CLUB_ID) return LIMITLESS_DEFAULT_COACH_PROFILE;
    return {
      coachUid: club.ownerUid,
      clubId: club.clubId,
      displayName: club.coachName,
      photoUrl: club.coachPhotoUrl || null,
      headline: club.coachHeadline,
      yearsCoaching: club.yearsCoaching,
      yearsBoxing: club.yearsCoaching,
      city: club.city,
      clubAddress: club.area,
      mapsUrl: null,
      batches: [],
      instagramUrl: null,
      youtubeUrl: null,
      facebookUrl: null,
      achievements: club.firstAchievement
        ? [{ id: 'ach-1', title: club.firstAchievement, year: 2023 }]
        : [],
      notableStudents: [],
      fightRecord: '',
      boxRecUrl: null,
      badges: club.verified ? ['id_verified'] : [],
      checkedCertificates: [],
      averageRating: 0,
      ratingCount: 0,
      responseTimeLabel: 'Usually replies within a few hours',
      specialities: club.specialities,
      languages: ['English'],
      bio: club.tagline,
      updatedAt: club.updatedAt,
    };
  };

  const handleJoinWaitlistClick = async (club: PublicClubDoc) => {
    try {
      await onJoinWaitlist?.(club);
      setWaitlistJoinedClubIds((prev) => Array.from(new Set([...prev, club.clubId])));
      setJustLoggedBanner(`Added you to the waitlist for ${club.name}.`);
    } catch (err) {
      setJoinError(formatFirestoreActionError(err, 'join'));
    }
  };

  const clubMoves = useMemo(
    () => getEffectiveClubMoves(currentClub, { includeHidden: false }),
    [currentClub],
  );

  useEffect(() => {
    if (!activeVideo || activeVideo.videoClip || activeVideo.externalUrl || !videoPlaying || activeVideo.frames.length <= 1) {
      return;
    }
    const timer = setInterval(() => {
      setFrameIdx((prev) => (prev + 1) % activeVideo.frames.length);
    }, 950);
    return () => clearInterval(timer);
  }, [activeVideo, videoPlaying]);

  useEffect(() => {
    const el = activeVideoRef.current;
    if (!el || !activeVideo?.videoClip) return;
    el.muted = videoMuted;
    applyPreservesPitch(el, true);
    el.playbackRate = videoSlowMo ? 0.5 : 1;
    if (videoPlaying) {
      const p = el.play();
      if (p && typeof p.catch === 'function') p.catch(() => undefined);
    } else {
      el.pause();
    }
  }, [activeVideo?.videoClip, activeVideo?.id, videoPlaying, videoSlowMo, videoMuted]);

  const videoStartedAtRef = useRef<string | null>(null);

  const handleOpenVideo = (video: ClubTrainingVideo) => {
    setActiveVideo(video);
    setFrameIdx(0);
    setVideoPlaying(true);
    setVideoSlowMo(false);
    setVideoMuted(true);
    videoInteractedRef.current = false;
    videoStartedAtRef.current = new Date().toISOString();
    setJustLoggedBanner(null);
  };

  const handleCompleteMoveClip = (club: BoxingClub, move: ClubMoveClip) => {
    const updated = markClubVideoCompleted(move.id);
    setCompletedVideoIds(updated);
    const saved = saveWorkout({
      startedAt: new Date(Date.now() - Math.max(1000, Math.round(move.durationSec * 1000))).toISOString(),
      segmentsDone: move.keyPoints.length || 1,
      minutes: 1,
      title: `${club.name}: ${move.name}`,
      category: 'club_video',
      clubId: club.id,
    });
    onWorkoutSaved?.(saved);
    onActivityLogged?.();
    setJustLoggedBanner(`Logged "${move.name}" (${move.durationSec.toFixed(1)}s) to your streak!`);
  };

  const handleCompleteVideo = (club: BoxingClub, video: ClubTrainingVideo) => {
    const updated = markClubVideoCompleted(video.id);
    setCompletedVideoIds(updated);
    const saved = saveWorkout({
      startedAt: videoStartedAtRef.current ?? new Date(Date.now() - video.durationMin * 60_000).toISOString(),
      segmentsDone: video.cues.length || 1,
      minutes: video.durationMin,
      title: `${club.name}: ${video.title}`,
      category: 'club_video',
      clubId: club.id,
    });
    onWorkoutSaved?.(saved);
    onActivityLogged?.();
    setJustLoggedBanner(`Logged "${video.title}" (${video.durationMin} min) to your streak!`);
  };

  const handleJoinCurrentClub = async (planId?: string) => {
    setJoinError(null);
    if (currentClub.status === 'disabled') {
      setJoinError('This club is no longer active.');
      return;
    }
    if (isClubFull(currentClub)) {
      setJoinError(pilotMode ? PILOT_CLUB_FULL_MESSAGE : CLUB_FULL_MESSAGE);
      return;
    }
    try {
      await onJoinClubInCloud?.(currentClub);
      const next = joinClub(currentClub.id, planId, undefined, new Date(), currentClub);
      onMembershipChange(next);
      setJustLoggedBanner(`Joined ${currentClub.name}.`);
    } catch (err) {
      setJoinError(formatFirestoreActionError(err, 'join'));
    }
  };

  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);

  const handleLeaveClub = async () => {
    setJoinError(null);
    if (!clubSwitchExempt) {
      const switchStatus = getHomeClubSwitchStatus(homeClubChangedAt);
      if (!switchStatus.allowed && switchStatus.nextAllowedAt) {
        setJoinError(
          `You can leave or switch your home club after ${formatShortUtcDate(switchStatus.nextAllowedAt)}.`,
        );
        return;
      }
    }
    try {
      await onLeaveClubInCloud?.(currentClub);
      leaveClub();
      onMembershipChange(null);
      setActiveVideo(null);
      setJustLoggedBanner(null);
    } catch (err) {
      setJoinError(formatFirestoreActionError(err, 'leave'));
    }
  };

  const regionalPrices = getPrices(region);
  const homeClubSwitchStatus = clubSwitchExempt
    ? { allowed: true, nextAllowedAt: null, daysRemaining: 0 }
    : getHomeClubSwitchStatus(homeClubChangedAt);
  const nextClubChangeDateLabel = homeClubSwitchStatus.nextAllowedAt
    ? formatShortUtcDate(homeClubSwitchStatus.nextAllowedAt)
    : null;

  // =========================================================================
  // 1. ACTIVE VIDEO PLAYER (Coach clip, YouTube embed, or Drive link)
  // =========================================================================
  if (activeVideo) {
    const isDone = completedVideoIds.includes(activeVideo.id);
    const ytEmbed = activeVideo.externalUrl ? getYouTubeEmbedUrl(activeVideo.externalUrl) : null;
    const currentFrame = activeVideo.frames[frameIdx] ?? activeVideo.frames[0];

    return (
      <div
        data-testid="club-video-player"
        style={{ padding: '12px 18px 144px 18px', maxWidth: '480px', margin: '0 auto' }}
      >
        <button
          type="button"
          onClick={() => setActiveVideo(null)}
          data-testid="club-video-back-btn"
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
          <ArrowLeft size={16} /> Back to {currentClub.name}
        </button>

        <div style={{ marginBottom: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px', flexWrap: 'wrap' }}>
            <span
              style={{
                fontSize: '10px',
                fontWeight: 800,
                padding: '2px 9px',
                borderRadius: '999px',
                backgroundColor: '#eef2ff',
                color: '#2557ff',
              }}
            >
              {activeVideo.category.toUpperCase()}
            </span>
            <span style={{ fontSize: '12px', color: '#64748b', fontWeight: 600 }}>
              {activeVideo.durationMin} min &bull; {activeVideo.level} &bull; {activeVideo.coachName}
            </span>
          </div>
          <h1 style={{ margin: 0, fontSize: '21px', fontWeight: 900, color: '#111318' }}>
            {activeVideo.title}
          </h1>
        </div>

        <div
          style={{
            backgroundColor: '#ffffff',
            border: '1px solid #eceff5',
            borderRadius: '22px',
            overflow: 'hidden',
            marginBottom: '14px',
            boxShadow: '0 10px 26px rgba(15, 23, 42, 0.06)',
          }}
        >
          {ytEmbed ? (
            <div style={{ padding: '10px' }} data-testid="club-youtube-embed">
              <SoftTrimVideoPlayer
                title={activeVideo.title}
                url={activeVideo.externalUrl ?? ytEmbed}
                sourceType="youtube"
                startSec={activeVideo.startSec}
                endSec={activeVideo.endSec}
              />
            </div>
          ) : activeVideo.externalUrl ? (
            <div style={{ padding: '12px', backgroundColor: '#f8fafc', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <SoftTrimVideoPlayer
                title={activeVideo.title}
                url={activeVideo.externalUrl}
                sourceType={activeVideo.sourceType}
                startSec={activeVideo.startSec}
                endSec={activeVideo.endSec}
                poster={activeVideo.poster}
              />
              <a
                href={activeVideo.externalUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="club-external-video-link"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  minHeight: '38px',
                  padding: '6px 14px',
                  borderRadius: '10px',
                  backgroundColor: '#2557ff',
                  color: '#ffffff',
                  fontSize: '12px',
                  fontWeight: 800,
                  textDecoration: 'none',
                }}
              >
                Open Video <ExternalLink size={14} />
              </a>
            </div>
          ) : (
            <>
              <div
                style={{
                  position: 'relative',
                  backgroundColor: '#111318',
                  aspectRatio: activeVideo.videoClip ? '4 / 3' : '16 / 10',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                }}
              >
                {activeVideo.videoClip ? (
                  <video
                    ref={activeVideoRef}
                    src={resolveClubFrameUrl(activeVideo.videoClip)}
                    poster={activeVideo.poster ? resolveClubFrameUrl(activeVideo.poster) : undefined}
                    autoPlay
                    loop
                    muted={videoMuted}
                    playsInline
                    data-testid="club-active-video-element"
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                  />
                ) : (
                  currentFrame && (
                    <img
                      src={resolveClubFrameUrl(currentFrame)}
                      alt={`${activeVideo.title} step ${frameIdx + 1}`}
                      style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                    />
                  )
                )}
                {activeVideo.videoClip && videoMuted && (
                  <button
                    type="button"
                    onClick={() => {
                      videoInteractedRef.current = true;
                      setVideoMuted(false);
                      saveCoachSoundPreference('on');
                      if (activeVideoRef.current) activeVideoRef.current.muted = false;
                    }}
                    data-testid="club-video-tap-sound"
                    style={{
                      position: 'absolute',
                      bottom: '12px',
                      right: '12px',
                      minHeight: '34px',
                      padding: '6px 12px',
                      borderRadius: '999px',
                      border: '1px solid rgba(255,255,255,0.28)',
                      backgroundColor: 'rgba(37, 87, 255, 0.94)',
                      color: '#ffffff',
                      fontSize: '11px',
                      fontWeight: 800,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                    }}
                  >
                    <VolumeX size={14} />
                    Tap for sound
                  </button>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '12px 14px' }}>
                <button
                  type="button"
                  onClick={() => {
                    if (activeVideo.videoClip && !videoInteractedRef.current) {
                      videoInteractedRef.current = true;
                      if (shouldAutoUnmuteOnFirstTap(loadCoachSoundPreference())) {
                        setVideoMuted(false);
                        saveCoachSoundPreference('on');
                        if (activeVideoRef.current) activeVideoRef.current.muted = false;
                      }
                    }
                    setVideoPlaying((p) => !p);
                  }}
                  data-testid="club-video-play-toggle"
                  style={{
                    minHeight: '38px',
                    padding: '6px 14px',
                    borderRadius: '999px',
                    border: 'none',
                    backgroundColor: '#111318',
                    color: '#ffffff',
                    fontSize: '12px',
                    fontWeight: 800,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  {videoPlaying ? <Pause size={14} /> : <Play size={14} />}
                  {videoPlaying ? 'Pause' : 'Play'}
                </button>

                {activeVideo.videoClip && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        videoInteractedRef.current = true;
                        const nextMuted = !videoMuted;
                        setVideoMuted(nextMuted);
                        saveCoachSoundPreference(nextMuted ? 'off' : 'on');
                        if (activeVideoRef.current) activeVideoRef.current.muted = nextMuted;
                      }}
                      data-testid="club-video-sound-toggle"
                      style={{
                        minHeight: '38px',
                        padding: '6px 12px',
                        borderRadius: '999px',
                        border: videoMuted ? '1px solid #dce3ee' : '1px solid #2557ff',
                        backgroundColor: videoMuted ? '#ffffff' : '#eef2ff',
                        color: videoMuted ? '#475569' : '#2557ff',
                        fontSize: '12px',
                        fontWeight: 800,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                    >
                      {videoMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
                      {videoMuted ? 'Muted' : 'Sound'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setVideoSlowMo((s) => !s)}
                      style={{
                        minHeight: '38px',
                        padding: '6px 12px',
                        borderRadius: '999px',
                        border: videoSlowMo ? '1px solid #2557ff' : '1px solid #dce3ee',
                        backgroundColor: videoSlowMo ? '#eef2ff' : '#ffffff',
                        color: videoSlowMo ? '#2557ff' : '#475569',
                        fontSize: '12px',
                        fontWeight: 800,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                    >
                      <Gauge size={14} />
                      {videoSlowMo ? '0.5× Slow' : '1×'}
                    </button>
                  </>
                )}
              </div>
            </>
          )}
        </div>

        {activeVideo.cues.length > 0 && (
          <div
            style={{
              backgroundColor: '#ffffff',
              border: '1px solid #eceff5',
              borderRadius: '18px',
              padding: '16px',
              marginBottom: '14px',
              boxShadow: '0 6px 18px rgba(15, 23, 42, 0.04)',
            }}
          >
            <div style={{ fontSize: '11px', fontWeight: 800, color: '#2557ff', marginBottom: '6px' }}>
              COACH CUES
            </div>
            <p style={{ margin: '0 0 10px 0', fontSize: '13px', color: '#111318', lineHeight: 1.45, fontWeight: 600 }}>
              {activeVideo.summary}
            </p>
            <ol style={{ margin: 0, paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {activeVideo.cues.map((cue) => (
                <li key={cue} style={{ fontSize: '12px', color: '#475569', lineHeight: 1.45 }}>
                  {cue}
                </li>
              ))}
            </ol>
          </div>
        )}

        {justLoggedBanner && (
          <div
            data-testid="club-video-logged-banner"
            style={{
              backgroundColor: '#ecfdf5',
              border: '1px solid #a7f3d0',
              borderRadius: '14px',
              padding: '10px 12px',
              marginBottom: '12px',
              fontSize: '12px',
              fontWeight: 800,
              color: '#15803d',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <CheckCircle2 size={16} />
            <span>{justLoggedBanner}</span>
          </div>
        )}

        <button
          type="button"
          onClick={() => handleCompleteVideo(currentClub, activeVideo)}
          data-testid="club-video-complete-btn"
          className="touch-target"
          style={{
            width: '100%',
            minHeight: '50px',
            borderRadius: '16px',
            border: 'none',
            backgroundColor: isDone ? '#16a34a' : '#2557ff',
            color: '#ffffff',
            fontSize: '15px',
            fontWeight: 800,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
          }}
        >
          <CheckCircle2 size={18} />
          {isDone ? `Log Again (+${activeVideo.durationMin} min)` : `Complete & Log (${activeVideo.durationMin} min)`}
        </button>
      </div>
    );
  }

  if (accessibleClubs.length === 0) {
    return (
      <div
        data-testid="no-active-clubs"
        style={{ padding: '24px 18px 104px 18px', maxWidth: '480px', margin: '0 auto' }}
      >
        <div
          style={{
            backgroundColor: '#ffffff',
            border: '1px solid #eceff5',
            borderRadius: '20px',
            padding: '20px',
            textAlign: 'center',
            fontSize: '13px',
            color: '#64748b',
          }}
        >
          No active boxing clubs available right now.
        </div>
      </div>
    );
  }

  // =========================================================================
  // 2. SINGLE CLUB PAGE (Limitless Boxing or Coach-Invited Club)
  // =========================================================================
  const visibleVideos = currentClub.trainingVideos.filter(
    (v) => videoCategory === 'All' || v.category === videoCategory,
  );
  const activePlan =
    currentClub.membershipPlans.find((p) => p.id === selectedPlanId) ??
    currentClub.membershipPlans.find((p) => p.recommended) ??
    currentClub.membershipPlans[0];

  if (fastJoinClub) {
    const profile = resolveCoachProfileForClub(fastJoinClub);
    return (
      <FastJoinModal
        club={fastJoinClub}
        defaultName={userName}
        coachWhatsappNumber={profile.whatsappNumber ?? null}
        showCoachWhatsapp={Boolean(profile.showWhatsappOnWelcome)}
        onSubmit={async (answers) => {
          if (onFastJoinClub) {
            await onFastJoinClub(fastJoinClub, answers);
          } else {
            const targetClub = accessibleClubs.find((c) => c.id === fastJoinClub.clubId) ?? currentClub;
            await onJoinClubInCloud?.(targetClub);
            const next = joinClub(fastJoinClub.clubId, undefined, undefined, new Date(), targetClub);
            onMembershipChange(next);
          }
          setSelectedClubId(fastJoinClub.clubId);
        }}
        onCancel={() => setFastJoinClub(null)}
        onDone={() => {
          setFastJoinClub(null);
          setViewingPublicClub(null);
        }}
      />
    );
  }

  if (viewingPublicClub) {
    const profile = resolveCoachProfileForClub(viewingPublicClub);
    const isAlreadyMember = membership?.clubId === viewingPublicClub.clubId;
    const isViewingClubFull =
      viewingPublicClub.studentCount >= (viewingPublicClub.maxStudents || CLUB_PLAN_MAX_STUDENTS);
    return (
      <div
        data-testid="coach-profile-screen"
        style={{ padding: '12px 18px 144px 18px', maxWidth: '480px', margin: '0 auto' }}
      >
        <button
          type="button"
          onClick={() => setViewingPublicClub(null)}
          data-testid="coach-profile-back-btn"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            marginBottom: '12px',
            border: '1px solid #e2e8f0',
            backgroundColor: '#ffffff',
            borderRadius: '10px',
            padding: '6px 12px',
            fontSize: '12px',
            fontWeight: 800,
            color: '#111318',
            cursor: 'pointer',
          }}
        >
          <ArrowLeft size={14} /> Back to Clubs
        </button>

        <CoachPublicProfileCard profile={profile} />

        {!isAlreadyMember && (
          <div style={{ marginTop: '14px' }}>
            {isViewingClubFull ? (
              <button
                type="button"
                data-testid="coach-profile-waitlist-btn"
                onClick={() => void handleJoinWaitlistClick(viewingPublicClub)}
                style={{
                  width: '100%',
                  minHeight: '46px',
                  borderRadius: '14px',
                  border: 'none',
                  backgroundColor: '#f59e0b',
                  color: '#111318',
                  fontSize: '14px',
                  fontWeight: 900,
                  cursor: 'pointer',
                }}
              >
                Club full — Join waitlist
              </button>
            ) : (
              <button
                type="button"
                data-testid="coach-profile-join-btn"
                onClick={() => setFastJoinClub(viewingPublicClub)}
                style={{
                  width: '100%',
                  minHeight: '46px',
                  borderRadius: '14px',
                  border: 'none',
                  backgroundColor: '#2557ff',
                  color: '#ffffff',
                  fontSize: '14px',
                  fontWeight: 900,
                  cursor: 'pointer',
                }}
              >
                Join {viewingPublicClub.name}
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      data-testid={isMember ? 'your-club-screen' : 'club-detail-screen'}
      style={{ padding: '12px 18px 144px 18px', maxWidth: '480px', margin: '0 auto' }}
    >
      {/* Coach onboarding CTA + 3-step wizard (Part A2) */}
      {showCoachWizard ? (
        <ClubOnboardingWizard
          defaultCoachName={userName}
          onComplete={async (payload) => {
            await onStartCoachClub?.(payload);
            setShowCoachWizard(false);
          }}
          onCancel={() => setShowCoachWizard(false)}
        />
      ) : (
        <button
          type="button"
          onClick={() => setShowCoachWizard(true)}
          data-testid="clubs-start-your-club-btn"
          style={{
            width: '100%',
            minHeight: '44px',
            padding: '10px 14px',
            marginBottom: '12px',
            borderRadius: '14px',
            border: '1.5px solid #2557ff',
            backgroundColor: '#eef2ff',
            color: '#1d4ed8',
            fontSize: '13px',
            fontWeight: 900,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
          }}
        >
          <Building2 size={16} />
          Are you a coach? Start your club – free for 30 days
        </button>
      )}

      {/* Search & "Join a new club" discovery section (Part C) */}
      <section
        data-testid="clubs-search-section"
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #eceff5',
          borderRadius: '20px',
          padding: '16px',
          marginBottom: '14px',
          boxShadow: '0 6px 18px rgba(15, 23, 42, 0.04)',
        }}
      >
        <h2 style={{ margin: '0 0 10px 0', fontSize: '17px', fontWeight: 900, color: '#111318' }}>
          Join a new club
        </h2>

        {/* Search box */}
        <div style={{ position: 'relative', marginBottom: '10px' }}>
          <Search
            size={15}
            color="#64748b"
            style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }}
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search club, coach or area..."
            aria-label="Search clubs"
            data-testid="clubs-search-input"
            style={{
              width: '100%',
              minHeight: '40px',
              padding: '0 12px 0 36px',
              borderRadius: '12px',
              border: '1px solid #cbd5e1',
              backgroundColor: '#f8fafc',
              fontSize: '13px',
              fontWeight: 600,
              color: '#111318',
              boxSizing: 'border-box',
            }}
          />
        </div>

        {/* Filter chips */}
        <div
          data-testid="clubs-search-filters"
          style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '12px' }}
        >
          <select
            aria-label="Filter by area"
            value={areaFilter}
            onChange={(e) => setAreaFilter(e.target.value)}
            data-testid="clubs-filter-area"
            style={filterSelectStyle}
          >
            <option value="all">All areas</option>
            {uniqueAreas.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by speciality"
            value={specialityFilter}
            onChange={(e) => setSpecialityFilter(e.target.value)}
            data-testid="clubs-filter-speciality"
            style={filterSelectStyle}
          >
            <option value="all">All specialities</option>
            {COACH_SPECIALITIES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by level"
            value={levelFilter}
            onChange={(e) => setLevelFilter(e.target.value)}
            data-testid="clubs-filter-level"
            style={filterSelectStyle}
          >
            <option value="all">All levels</option>
            <option value="Beginner">Beginner</option>
            <option value="Intermediate">Intermediate</option>
            <option value="All Levels">All Levels</option>
          </select>

          <select
            aria-label="Filter by fee"
            value={feeFilter}
            onChange={(e) => setFeeFilter(e.target.value as FeeRangeFilter)}
            data-testid="clubs-filter-fee"
            style={filterSelectStyle}
          >
            <option value="all">Any fee</option>
            <option value="free">Free</option>
            <option value="under_1500">Under ₹1,500</option>
            <option value="1500_3000">₹1,500–₹3,000</option>
            <option value="over_3000">Over ₹3,000</option>
          </select>

          <button
            type="button"
            onClick={() => setVerifiedOnly((v) => !v)}
            data-testid="clubs-filter-verified"
            style={{
              minHeight: '30px',
              padding: '4px 10px',
              borderRadius: '999px',
              border: verifiedOnly ? '1.5px solid #16a34a' : '1px solid #cbd5e1',
              backgroundColor: verifiedOnly ? '#dcfce7' : '#f8fafc',
              color: verifiedOnly ? '#15803d' : '#475569',
              fontSize: '11px',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            Verified only
          </button>
        </div>

        {/* Search result cards */}
        <div data-testid="clubs-search-results" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {filteredPublicClubs.length === 0 ? (
            <div style={{ fontSize: '12px', color: '#64748b', textAlign: 'center', padding: '12px 0' }}>
              No matching clubs found. Try clearing a filter.
            </div>
          ) : (
            filteredPublicClubs.map((pc) => {
              const spotsLabel = getSpotsLeftLabel(pc.studentCount, pc.maxStudents);
              const isFull = pc.studentCount >= (pc.maxStudents || CLUB_PLAN_MAX_STUDENTS);
              const onWaitlist = waitlistJoinedClubIds.includes(pc.clubId);
              return (
                <div
                  key={pc.clubId}
                  data-testid={`club-search-card-${pc.clubId}`}
                  onClick={() => setViewingPublicClub(pc)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setViewingPublicClub(pc);
                    }
                  }}
                  style={{
                    border: '1px solid #e2e8f0',
                    borderRadius: '16px',
                    padding: '12px',
                    backgroundColor: '#f8fafc',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                    <div
                      style={{
                        width: '48px',
                        height: '48px',
                        borderRadius: '14px',
                        backgroundColor: '#eef2ff',
                        overflow: 'hidden',
                        flexShrink: 0,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '14px',
                        fontWeight: 900,
                        color: '#2557ff',
                      }}
                    >
                      {pc.coachPhotoUrl ? (
                        <img
                          src={pc.coachPhotoUrl}
                          alt={pc.coachName}
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                      ) : (
                        pc.coachName.slice(0, 2).toUpperCase()
                      )}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                        <div style={{ fontSize: '15px', fontWeight: 900, color: '#111318' }}>{pc.name}</div>
                        <div style={{ fontSize: '12px', fontWeight: 900, color: '#2557ff', whiteSpace: 'nowrap' }}>
                          {pc.monthlyFeeInr > 0 ? `${formatPrice(pc.monthlyFeeInr, 'IN')}/mo` : 'Free'}
                        </div>
                      </div>
                      <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                        {pc.area} &bull; {pc.coachName} &bull; {pc.yearsCoaching} yrs coaching
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center', marginTop: '4px' }}>
                        {pc.topQualification && (
                          <span style={{ fontSize: '11px', fontWeight: 700, color: '#334155' }}>
                            {pc.topQualification}
                          </span>
                        )}
                        {pc.verified && (
                          <span
                            data-testid={`club-card-verified-${pc.clubId}`}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '3px',
                              fontSize: '10px',
                              fontWeight: 800,
                              color: '#15803d',
                              backgroundColor: '#dcfce7',
                              borderRadius: '999px',
                              padding: '1px 7px',
                            }}
                          >
                            <CheckCircle2 size={10} /> Verified
                          </span>
                        )}
                        {spotsLabel && (
                          <span
                            data-testid={`club-card-spots-${pc.clubId}`}
                            style={{
                              fontSize: '10px',
                              fontWeight: 800,
                              color: isFull ? '#b91c1c' : '#b45309',
                              backgroundColor: isFull ? '#fee2e2' : '#fef3c7',
                              borderRadius: '999px',
                              padding: '1px 7px',
                            }}
                          >
                            {spotsLabel}
                          </span>
                        )}
                      </div>
                      {pc.firstAchievement && (
                        <div style={{ fontSize: '11px', color: '#475569', fontWeight: 600, marginTop: '3px' }}>
                          {pc.firstAchievement}
                        </div>
                      )}
                      {isFull && (
                        <div
                          onClick={(e) => {
                            e.stopPropagation();
                            if (!onWaitlist) void handleJoinWaitlistClick(pc);
                          }}
                          data-testid={`club-card-waitlist-${pc.clubId}`}
                          style={{
                            marginTop: '6px',
                            fontSize: '11px',
                            fontWeight: 800,
                            color: onWaitlist ? '#15803d' : '#b45309',
                          }}
                        >
                          {onWaitlist
                            ? 'On waitlist'
                            : `This club is full (${pc.studentCount}/${pc.maxStudents || CLUB_PLAN_MAX_STUDENTS}). Join the waitlist?`}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>
      {/* Switcher only if user has been invited to additional clubs besides Limitless Boxing */}
      {accessibleClubs.length > 1 && (
        <div
          data-testid="invited-clubs-switcher"
          style={{ display: 'flex', gap: '6px', overflowX: 'auto', marginBottom: '12px' }}
        >
          {accessibleClubs.map((c) => {
            const active = c.id === currentClub.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedClubId(c.id)}
                style={{
                  minHeight: '32px',
                  padding: '4px 12px',
                  borderRadius: '999px',
                  border: active ? 'none' : '1px solid #e2e8f0',
                  backgroundColor: active ? '#2557ff' : '#ffffff',
                  color: active ? '#ffffff' : '#475569',
                  fontSize: '12px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                {c.name}
              </button>
            );
          })}
        </div>
      )}

      {/* Club Header Card */}
      <div
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #eceff5',
          borderRadius: '22px',
          padding: '18px',
          marginBottom: '14px',
          boxShadow: '0 10px 26px rgba(15, 23, 42, 0.05)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
          <div>
            <span
              style={{
                fontSize: '10px',
                fontWeight: 900,
                color: '#2557ff',
                letterSpacing: '0.04em',
              }}
            >
              {isMember ? 'YOUR CLUB' : 'BOXING CLUB'}
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '2px' }}>
              <h1 style={{ margin: 0, fontSize: '23px', fontWeight: 900, color: '#111318', letterSpacing: '-0.02em' }}>
                {currentClub.name}
              </h1>
              {isClubVerified(currentClub) && <VerifiedBadge testId="club-page-verified-badge" />}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
              <MapPin size={13} color="#2557ff" style={{ flexShrink: 0 }} />
              <span>
                {currentClub.area}, {currentClub.city} &bull; {currentClub.openHours}
              </span>
            </div>
            {currentClub.address && (
              <div
                data-testid="club-detail-address"
                style={{ fontSize: '12px', color: '#475569', marginTop: '4px', lineHeight: 1.4, fontWeight: 600 }}
              >
                {currentClub.address}
              </div>
            )}
          </div>
          {!pilotMode && currentClub.monthlyFeeInr > 0 && (
            <span
              data-testid="club-gym-fee-badge"
              style={{
                display: 'inline-flex',
                flexDirection: 'column',
                alignItems: 'flex-end',
                backgroundColor: '#eef2ff',
                color: '#2557ff',
                borderRadius: '12px',
                padding: '5px 10px',
                fontSize: '12px',
                fontWeight: 900,
                flexShrink: 0,
                textAlign: 'right',
              }}
            >
              <span style={{ fontSize: '9px', fontWeight: 800, color: '#475569' }}>
                Gym fee (paid to the club)
              </span>
              <span>₹{currentClub.monthlyFeeInr.toLocaleString('en-IN')}/mo</span>
            </span>
          )}
        </div>

        <p style={{ margin: '10px 0 10px 0', fontSize: '13px', color: '#475569', lineHeight: 1.5 }}>
          {currentClub.about || currentClub.tagline}
        </p>

        {/* Coaches */}
        {currentClub.coaches.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {currentClub.coaches.map((coach) => (
              <span
                key={coach.name}
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  padding: '3px 10px',
                  borderRadius: '999px',
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  color: '#111318',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                Coach {coach.name}
                {isClubVerified(currentClub) && <VerifiedBadge compact testId={`coach-verified-badge-${coach.name}`} />}
              </span>
            ))}
          </div>
        )}

        {/* Club page details (Part 4: cover, coach photo, bio, timings, Maps, WhatsApp) */}
        <ClubPageDetails club={currentClub} />
      </div>

      {/* Membership Banner or Join CTA */}
      {(currentClubIds !== undefined || clubJoinHistoryIso !== undefined) && (
        <div style={{ marginBottom: '12px' }}>
          <ClubLimitsNotice
            status={evaluateClubJoinLimit({
              isPro: isSubscriber,
              currentClubIds: currentClubIds ?? (membership ? [membership.clubId] : []),
              joinHistoryTimestampsIso: clubJoinHistoryIso ?? [],
              targetClubId: currentClub.id,
            })}
          />
        </div>
      )}
      {membership && membership.clubId === currentClub.id ? (
        <div
          data-testid="club-membership-card"
          style={{
            background: 'linear-gradient(135deg, #2557ff 0%, #1d4ed8 100%)',
            borderRadius: '20px',
            padding: '15px 16px',
            marginBottom: '14px',
            color: '#ffffff',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '10px',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '2px' }}>
              <CreditCard size={14} color="#bfdbfe" />
              <span style={{ fontSize: '14px', fontWeight: 900 }}>{membership.planName}</span>
            </div>
            <div style={{ fontSize: '11px', color: '#dbeafe', fontWeight: 600 }}>
              Member ID: {membership.memberId}
              {nextClubChangeDateLabel && (
                <span> &bull; Next club change allowed: {nextClubChangeDateLabel}</span>
              )}
            </div>
          </div>
          <span
            style={{
              fontSize: '10px',
              fontWeight: 900,
              color: '#15803d',
              backgroundColor: '#ffffff',
              borderRadius: '999px',
              padding: '4px 10px',
            }}
          >
            HOME CLUB
          </span>
        </div>
      ) : (
        <div
          style={{
            backgroundColor: '#ffffff',
            border: '1px solid #eceff5',
            borderRadius: '18px',
            padding: '14px',
            marginBottom: '14px',
            boxShadow: '0 6px 18px rgba(15, 23, 42, 0.04)',
          }}
        >
          {joinError && (
            <div
              role="alert"
              data-testid="club-join-error"
              style={{
                backgroundColor: '#fff1f2',
                border: '1px solid #fecaca',
                borderRadius: '10px',
                padding: '8px 10px',
                marginBottom: '10px',
                fontSize: '12px',
                fontWeight: 700,
                color: '#b91c1c',
              }}
            >
              {joinError}
            </div>
          )}
          {isClubFull(currentClub) ? (
            <div
              role="alert"
              data-testid="club-full-notice"
              style={{
                backgroundColor: '#fffbeb',
                border: '1px solid #fde68a',
                borderRadius: '12px',
                padding: '10px 12px',
                fontSize: '12px',
                fontWeight: 800,
                color: '#92400e',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }}
            >
              <span>
                This club is full ({currentClub.studentCount ?? CLUB_PLAN_MAX_STUDENTS}/{CLUB_PLAN_MAX_STUDENTS}). Join the waitlist?
              </span>
              <button
                type="button"
                data-testid="club-join-waitlist-btn"
                onClick={() => {
                  const pc = searchablePublicClubs.find((c) => c.clubId === currentClub.id);
                  if (pc) void handleJoinWaitlistClick(pc);
                }}
                style={{
                  alignSelf: 'flex-start',
                  minHeight: '36px',
                  padding: '6px 14px',
                  borderRadius: '10px',
                  border: 'none',
                  backgroundColor: '#f59e0b',
                  color: '#111318',
                  fontSize: '12px',
                  fontWeight: 900,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <Users size={14} />
                {waitlistJoinedClubIds.includes(currentClub.id) ? 'Joined waitlist' : 'Join waitlist'}
              </button>
            </div>
          ) : !homeClubSwitchStatus.allowed && nextClubChangeDateLabel ? (
            <div data-testid="club-switch-cooldown-notice">
              <div style={{ fontSize: '12px', color: '#9a3412', fontWeight: 700 }}>
                You can switch or leave your home club once every 30 days. Next change allowed: {nextClubChangeDateLabel}.
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                const pc = searchablePublicClubs.find((c) => c.clubId === currentClub.id);
                if (pc && onFastJoinClub) {
                  setFastJoinClub(pc);
                } else {
                  void handleJoinCurrentClub(activePlan?.id);
                }
              }}
              data-testid="join-club-confirm-btn"
              className="touch-target"
              style={{
                width: '100%',
                minHeight: '46px',
                borderRadius: '14px',
                border: 'none',
                backgroundColor: '#2557ff',
                color: '#ffffff',
                fontSize: '14px',
                fontWeight: 800,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
              }}
            >
              <Check size={16} />
              {currentClub.monthlyFeeInr > 0
                ? `Pay & join ${currentClub.name}`
                : `Join ${currentClub.name}`}
            </button>
          )}
        </div>
      )}

      {/* Coach Onboarding CTA: Register / Create a Club */}
      {onOpenCreateClub && (
        <section
          data-testid="clubs-create-club-cta"
          style={{
            backgroundColor: '#ffffff',
            border: '1px solid #dbe4ff',
            borderRadius: '18px',
            padding: '12px 14px',
            marginBottom: '14px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            boxShadow: '0 6px 18px rgba(37, 87, 255, 0.06)',
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '13px', fontWeight: 900, color: '#111318' }}>
              Are you a boxing coach?
            </div>
            <div style={{ fontSize: '11px', color: '#64748b', lineHeight: 1.35, marginTop: '2px' }}>
              Create your club page, upload training videos &amp; invite students.
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenCreateClub}
            data-testid="clubs-create-club-btn"
            style={{
              minHeight: '38px',
              padding: '6px 14px',
              borderRadius: '12px',
              border: 'none',
              backgroundColor: '#2557ff',
              color: '#ffffff',
              fontSize: '12px',
              fontWeight: 800,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              flexShrink: 0,
            }}
          >
            + Create Club
          </button>
        </section>
      )}

      {/* Coach Ladder (hidden in beta/pilot mode; prices will be updated later) */}
      {pilotMode ? (
        <section
          data-testid="club-beta-pricing-notice"
          style={{
            backgroundColor: '#ecfdf5',
            border: '1px solid #a7f3d0',
            borderRadius: '20px',
            padding: '14px 16px',
            marginBottom: '14px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
            <Sparkles size={15} color="#15803d" />
            <h2 style={{ margin: 0, fontSize: '14px', fontWeight: 900, color: '#15803d' }}>
              Beta Testing
            </h2>
          </div>
          <p style={{ margin: 0, fontSize: '12px', color: '#334155', lineHeight: 1.45 }}>
            {BETA_PRICING_NOTICE}
          </p>
        </section>
      ) : (
      <section
        data-testid="club-coach-ladder"
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #eceff5',
          borderRadius: '20px',
          padding: '16px',
          marginBottom: '14px',
          boxShadow: '0 6px 18px rgba(15, 23, 42, 0.04)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Sparkles size={15} color="#2557ff" />
            <h2 style={{ margin: 0, fontSize: '15px', fontWeight: 900, color: '#111318' }}>
              Work With a Coach
            </h2>
          </div>
          <span
            style={{
              fontSize: '10px',
              fontWeight: 800,
              color: '#2557ff',
              backgroundColor: '#eef2ff',
              borderRadius: '999px',
              padding: '3px 8px',
              whiteSpace: 'nowrap',
            }}
          >
            {formatPrice(regionalPrices.monthlyCoachCredit, region)}/mo subscriber credit
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {COACH_LADDER_ORDER.map((itemId) => {
            const itemMeta = regionalPrices.coachItems[itemId];
            const fullPrice = priceForUser({
              item: itemId,
              region,
              isSubscriber: false,
              creditUsedThisMonth: false,
            });
            const withCreditPrice = priceForUser({
              item: itemId,
              region,
              isSubscriber: true,
              creditUsedThisMonth: false,
            });
            const unavailableInRegion = !fullPrice.available && !fullPrice.comingSoon;

            return (
              <div
                key={itemId}
                data-testid={`coach-ladder-item-${itemId}`}
                style={{
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '14px',
                  padding: '12px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', marginBottom: '6px' }}>
                  <div style={{ fontSize: '14px', fontWeight: 900, color: '#111318' }}>
                    {itemMeta.label}
                  </div>
                  {fullPrice.comingSoon && (
                    <span
                      data-testid={`coach-ladder-coming-soon-${itemId}`}
                      style={{
                        fontSize: '10px',
                        fontWeight: 800,
                        color: '#b45309',
                        backgroundColor: '#fef3c7',
                        borderRadius: '999px',
                        padding: '2px 8px',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {COMING_SOON_IN_COUNTRY_MESSAGE}
                    </span>
                  )}
                  {unavailableInRegion && (
                    <span
                      data-testid={`coach-ladder-unavailable-${itemId}`}
                      style={{
                        fontSize: '10px',
                        fontWeight: 800,
                        color: '#64748b',
                        backgroundColor: '#e2e8f0',
                        borderRadius: '999px',
                        padding: '2px 8px',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      Not available yet
                    </span>
                  )}
                </div>

                {!unavailableInRegion && (
                  <div style={{ fontSize: '12px', color: '#334155', lineHeight: 1.5, marginBottom: '8px' }}>
                    <div>
                      Full price:{' '}
                      <strong>
                        {itemId === 'sparring' &&
                        regionalPrices.coachItems.sparring.maxCoachPrice !== null &&
                        regionalPrices.coachItems.sparring.bookingFee !== null
                          ? `Up to ${formatPrice(regionalPrices.coachItems.sparring.maxCoachPrice, region)} + ${formatPrice(regionalPrices.coachItems.sparring.bookingFee, region)} fee (${formatPrice(fullPrice.listPrice, region)})`
                          : formatPrice(fullPrice.listPrice, region)}
                      </strong>
                    </div>
                    <div style={{ color: '#2557ff', fontWeight: 700 }}>
                      Subscriber with credit:{' '}
                      <strong>{formatPrice(withCreditPrice.userPays, region)}</strong>
                      {isSubscriber && creditUsedThisMonth && ' (credit used this month)'}
                    </div>
                    <div style={{ color: '#15803d', fontWeight: 700 }}>
                      Coach gets {formatPrice(fullPrice.coachGets, region)}
                      {itemId === 'sparring' ? ' (90% of coach price)' : ''}
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  disabled
                  data-testid={`coach-ladder-btn-${itemId}`}
                  style={{
                    width: '100%',
                    minHeight: '36px',
                    borderRadius: '10px',
                    border: '1px solid #dce3ee',
                    backgroundColor: '#ffffff',
                    color: '#64748b',
                    fontSize: '12px',
                    fontWeight: 800,
                    cursor: 'not-allowed',
                  }}
                >
                  Booking opens soon
                </button>
              </div>
            );
          })}
        </div>

        <p
          data-testid="coach-ladder-trust-line"
          style={{ margin: '10px 0 0 0', fontSize: '11px', color: '#64748b', fontWeight: 700, lineHeight: 1.45 }}
        >
          {COACH_PAYMENT_TRUST_LINE}
        </p>
      </section>
      )}

      {/* Sub-Tabs */}
      <div
        role="tablist"
        aria-label="Club Sections"
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: '5px',
          backgroundColor: '#ffffff',
          border: '1px solid #eceff5',
          borderRadius: '14px',
          padding: '4px',
          marginBottom: '14px',
          boxShadow: '0 4px 14px rgba(15, 23, 42, 0.04)',
        }}
      >
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'videos'}
          data-testid="your-club-tab-videos"
          onClick={() => setSubTab('videos')}
          style={{
            minHeight: '36px',
            borderRadius: '10px',
            border: 'none',
            backgroundColor: subTab === 'videos' ? '#111318' : 'transparent',
            color: subTab === 'videos' ? '#ffffff' : '#64748b',
            fontSize: '12px',
            fontWeight: 800,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '5px',
          }}
        >
          <Video size={14} /> Videos
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'parts'}
          data-testid="your-club-tab-parts"
          onClick={() => setSubTab('parts')}
          style={{
            minHeight: '36px',
            borderRadius: '10px',
            border: 'none',
            backgroundColor: subTab === 'parts' ? '#111318' : 'transparent',
            color: subTab === 'parts' ? '#ffffff' : '#64748b',
            fontSize: '12px',
            fontWeight: 800,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '5px',
          }}
        >
          <Building2 size={14} /> Club Info
        </button>
      </div>

      {/* Videos Tab */}
      {subTab === 'videos' && (
        <div data-testid="club-training-videos-list">
          {currentClub.moveSet && clubMoves.length > 0 && (
            <section
              data-testid="club-moveset-section"
              style={{ marginBottom: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                <div>
                  <div style={{ fontSize: '11px', fontWeight: 800, color: '#2557ff', letterSpacing: '0.04em' }}>
                    COACH MOVE SET &bull; {getClubMoveSetDurationSec(clubMoves)}s REEL
                  </div>
                  <h2 style={{ margin: '2px 0 0 0', fontSize: '17px', fontWeight: 900, color: '#111318' }}>
                    {currentClub.moveSet.title}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveMoveIdx(0);
                    setPlayAllMoves((prev) => !prev);
                  }}
                  data-testid="club-play-full-moveset-btn"
                  style={{
                    minHeight: '34px',
                    padding: '5px 12px',
                    borderRadius: '999px',
                    border: 'none',
                    backgroundColor: playAllMoves ? '#16a34a' : '#2557ff',
                    color: '#ffffff',
                    fontSize: '11px',
                    fontWeight: 800,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                  }}
                >
                  <Play size={12} fill="#ffffff" />
                  {playAllMoves ? 'Playing All' : 'Play 30s Set'}
                </button>
              </div>

              {justLoggedBanner && (
                <div
                  data-testid="club-moveset-logged-banner"
                  style={{
                    backgroundColor: '#ecfdf5',
                    border: '1px solid #a7f3d0',
                    borderRadius: '12px',
                    padding: '9px 12px',
                    fontSize: '12px',
                    fontWeight: 800,
                    color: '#15803d',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  <CheckCircle2 size={15} />
                  <span>{justLoggedBanner}</span>
                </div>
              )}

              <CoachMovePlayer
                moves={clubMoves}
                activeIndex={activeMoveIdx}
                onChangeIndex={(idx) => setActiveMoveIdx(idx)}
                playAllMode={playAllMoves}
                onTogglePlayAll={setPlayAllMoves}
                coachLabel={currentClub.moveSet.coachName}
                completedIds={completedVideoIds}
                onComplete={(move) => handleCompleteMoveClip(currentClub, move)}
              />
            </section>
          )}

          {/* Category Filter + Coach Videos */}
          <div style={{ display: 'flex', gap: '6px', overflowX: 'auto', paddingBottom: '8px', marginBottom: '10px' }}>
            {VIDEO_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setVideoCategory(cat)}
                style={{
                  minHeight: '30px',
                  padding: '4px 11px',
                  borderRadius: '999px',
                  border: videoCategory === cat ? 'none' : '1px solid #e2e8f0',
                  backgroundColor: videoCategory === cat ? '#111318' : '#ffffff',
                  color: videoCategory === cat ? '#ffffff' : '#64748b',
                  fontSize: '11px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                {cat}
              </button>
            ))}
          </div>

          {visibleVideos.length === 0 ? (
            <div
              style={{
                backgroundColor: '#ffffff',
                border: '1px solid #eceff5',
                borderRadius: '16px',
                padding: '16px',
                fontSize: '12px',
                color: '#64748b',
              }}
            >
              No videos in this category yet.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {visibleVideos.map((vid) => {
                const done = completedVideoIds.includes(vid.id);
                return (
                  <button
                    key={vid.id}
                    type="button"
                    onClick={() => handleOpenVideo(vid)}
                    data-testid={`club-video-card-${vid.id}`}
                    style={{
                      width: '100%',
                      textAlign: 'left',
                      backgroundColor: '#ffffff',
                      border: done ? '1.5px solid #86efac' : '1px solid #eceff5',
                      borderRadius: '18px',
                      padding: '12px 14px',
                      boxShadow: '0 6px 16px rgba(15, 23, 42, 0.04)',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '10px',
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '3px' }}>
                        <span
                          style={{
                            fontSize: '10px',
                            fontWeight: 800,
                            color: '#2557ff',
                            backgroundColor: '#eef2ff',
                            padding: '2px 7px',
                            borderRadius: '999px',
                          }}
                        >
                          {vid.category}
                        </span>
                        <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>
                          {vid.level} &bull; {vid.durationMin} min
                        </span>
                      </div>
                      <div style={{ fontSize: '14px', fontWeight: 900, color: '#111318' }}>
                        {vid.title}
                      </div>
                    </div>
                    <Play size={16} color="#2557ff" style={{ flexShrink: 0 }} />
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Club Info / Parts / Schedule Tab */}
      {subTab === 'parts' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {currentClub.parts.length > 0 && (
            <section
              style={{
                backgroundColor: '#ffffff',
                border: '1px solid #eceff5',
                borderRadius: '20px',
                padding: '16px',
                boxShadow: '0 6px 18px rgba(15, 23, 42, 0.04)',
              }}
            >
              <div style={{ fontSize: '12px', fontWeight: 900, color: '#111318', marginBottom: '10px' }}>
                Training Zones
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                {currentClub.parts.map((part) => (
                  <div key={part.id} style={{ backgroundColor: '#f8fafc', border: '1px solid #eef2f6', borderRadius: '12px', padding: '10px' }}>
                    <div style={{ fontSize: '12px', fontWeight: 800, color: '#111318' }}>{part.name}</div>
                    <div style={{ fontSize: '11px', color: '#64748b', marginTop: '3px', lineHeight: 1.35 }}>{part.detail}</div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {currentClub.schedule.length > 0 && (
            <section
              style={{
                backgroundColor: '#ffffff',
                border: '1px solid #eceff5',
                borderRadius: '20px',
                padding: '16px',
                boxShadow: '0 6px 18px rgba(15, 23, 42, 0.04)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 900, color: '#111318', marginBottom: '10px' }}>
                <Calendar size={14} color="#2557ff" />
                Weekly Schedule
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {currentClub.schedule.map((slot) => (
                  <div
                    key={slot.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '10px',
                      backgroundColor: '#f8fafc',
                      borderRadius: '12px',
                      padding: '10px 12px',
                    }}
                  >
                    <div>
                      <div style={{ fontSize: '13px', fontWeight: 800, color: '#111318' }}>{slot.sessionName}</div>
                      <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                        {slot.days} &bull; {slot.coachName}
                      </div>
                    </div>
                    <span style={{ fontSize: '11px', fontWeight: 800, color: '#2557ff', whiteSpace: 'nowrap' }}>
                      {slot.time}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Student UPI Fee Card (Part 8) */}
          {membership && membership.clubId === currentClub.id && (
            <StudentFeeCard
              clubId={currentClub.id}
              clubName={currentClub.name}
              studentUid={authUserId ?? 'local-user'}
            />
          )}

          {/* Student Sparring & Video Review Requests (Part 9 & 10) */}
          {membership && membership.clubId === currentClub.id && (
            <StudentRequestsCard
              clubId={currentClub.id}
              studentUid={authUserId ?? 'local-user'}
              studentName="Student"
              batchOptions={(currentClub.batches ?? []).map((b) => `${b.days} ${b.from}${b.to ? `-${b.to}` : ''}`)}
            />
          )}

          {/* Marketplace: coach profile + bookable slots (renders nothing without a coach UID) */}
          {membership && membership.clubId === currentClub.id && (
            <StudentMarketplaceSection
              coachUid={currentClub.ownerUid ?? null}
              clubId={currentClub.id}
              clubName={currentClub.name}
              clubCity={currentClub.city}
              clubAddress={currentClub.address}
              mapsUrl={currentClub.mapsUrl ?? null}
              studentUid={authUserId}
              studentName={studentName}
              studentCountry={studentCountry}
              isProStudent={isSubscriber}
              isUnder18={isUnder18}
              clubMemberSinceIso={membership.joinedAt ?? null}
              pilotMode={pilotMode}
            />
          )}

          {membership && membership.clubId === currentClub.id && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {nextClubChangeDateLabel && (
                <div
                  data-testid="leave-club-cooldown-notice"
                  style={{ fontSize: '11px', color: '#64748b', fontWeight: 700 }}
                >
                  Home club changes are allowed once every 30 days. Next change allowed: {nextClubChangeDateLabel}.
                </div>
              )}
              {!confirmLeaveOpen ? (
                <button
                  type="button"
                  disabled={!homeClubSwitchStatus.allowed}
                  onClick={() => setConfirmLeaveOpen(true)}
                  data-testid="leave-club-btn"
                  style={{
                    minHeight: '42px',
                    borderRadius: '14px',
                    border: '1px solid #fecaca',
                    backgroundColor: homeClubSwitchStatus.allowed ? '#fff1f2' : '#f1f5f9',
                    color: homeClubSwitchStatus.allowed ? '#dc2626' : '#94a3b8',
                    fontSize: '12px',
                    fontWeight: 800,
                    cursor: homeClubSwitchStatus.allowed ? 'pointer' : 'not-allowed',
                  }}
                >
                  Leave {currentClub.name}
                </button>
              ) : (
                <div
                  data-testid="leave-club-confirm-box"
                  style={{
                    backgroundColor: '#fff1f2',
                    border: '1px solid #fecaca',
                    borderRadius: '14px',
                    padding: '12px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                  }}
                >
                  <div style={{ fontSize: '12px', fontWeight: 700, color: '#991b1b' }}>
                    You will stop sharing your progress with {currentClub.coaches[0]?.name ?? currentClub.name}.
                  </div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      type="button"
                      data-testid="leave-club-confirm-btn"
                      onClick={() => {
                        setConfirmLeaveOpen(false);
                        void handleLeaveClub();
                      }}
                      style={{
                        flex: 1,
                        minHeight: '38px',
                        borderRadius: '10px',
                        border: 'none',
                        backgroundColor: '#dc2626',
                        color: '#ffffff',
                        fontSize: '12px',
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      Confirm leave
                    </button>
                    <button
                      type="button"
                      data-testid="leave-club-cancel-btn"
                      onClick={() => setConfirmLeaveOpen(false)}
                      style={{
                        flex: 1,
                        minHeight: '38px',
                        borderRadius: '10px',
                        border: '1px solid #e2e8f0',
                        backgroundColor: '#ffffff',
                        color: '#334155',
                        fontSize: '12px',
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const filterSelectStyle: React.CSSProperties = {
  minHeight: '30px',
  padding: '4px 8px',
  borderRadius: '999px',
  border: '1px solid #cbd5e1',
  backgroundColor: '#f8fafc',
  color: '#334155',
  fontSize: '11px',
  fontWeight: 700,
};
