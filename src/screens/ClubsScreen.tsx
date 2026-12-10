import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Compass,
  CreditCard,
  Crown,
  Gauge,
  MapPin,
  Pause,
  Play,
  Search,
  Sparkles,
  Star,
  Trophy,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  BoxingClub,
  ClubMoveClip,
  ClubSpecialty,
  ClubTrainingVideo,
  ClubVideoCategory,
  getClubMoveSetDurationSec,
  isSampleListing,
  resolveClubFrameUrl,
} from '../data/clubs';
import {
  ClubMembership,
  filterClubs,
  joinClub,
  leaveClub,
  loadCompletedClubVideos,
  markClubVideoCompleted,
} from '../lib/clubMembership';
import {
  findClubById,
  getAllClubAreas,
  getAllClubs,
  getCurrentUserAssignedDrill,
  getEffectiveClubMoves,
  loadManagedBoxers,
} from '../lib/clubStore';
import { saveWorkout } from '../lib/activity';
import { CoachMovePlayer } from '../components/CoachMovePlayer';
import {
  applyPreservesPitch,
  loadCoachSoundPreference,
  saveCoachSoundPreference,
  shouldAutoUnmuteOnFirstTap,
} from '../lib/coachSound';

type MemberSubTab = 'videos' | 'leaderboard' | 'parts';

interface ClubsScreenProps {
  membership: ClubMembership | null;
  onMembershipChange: (next: ClubMembership | null) => void;
  onActivityLogged?: () => void;
  initialPreviewClubId?: string | null;
}

const SPECIALTY_FILTERS: readonly (ClubSpecialty | 'all')[] = [
  'all',
  'Beginner-Friendly',
  'Sparring',
  'Conditioning',
  'Womens Batch',
];

const VIDEO_CATEGORIES: readonly (ClubVideoCategory | 'All')[] = [
  'All',
  'Technique',
  'Defense',
  'Footwork',
  'Conditioning',
];

function initials(name: string): string {
  return name
    .split(/\s+/)
    .map((p) => p[0] ?? '')
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

export const ClubsScreen: React.FC<ClubsScreenProps> = ({
  membership,
  onMembershipChange,
  onActivityLogged,
  initialPreviewClubId = null,
}) => {
  const allClubs = useMemo(() => getAllClubs(), [membership]);
  const activeClub = useMemo(() => findClubById(membership?.clubId), [membership?.clubId, allClubs]);
  const areas = useMemo(() => getAllClubAreas(), [allClubs]);
  const assignedDrill = useMemo(() => getCurrentUserAssignedDrill(), [membership]);

  // Discovery state
  const [browsingMarketplace, setBrowsingMarketplace] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedArea, setSelectedArea] = useState<string>('all');
  const [selectedSpecialty, setSelectedSpecialty] = useState<ClubSpecialty | 'all'>('all');
  const [previewClubId, setPreviewClubId] = useState<string | null>(initialPreviewClubId);
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  const [convertedBanner, setConvertedBanner] = useState<string | null>(null);

  // Student ("Your Club") state
  const [memberTab, setMemberTab] = useState<MemberSubTab>('videos');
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
  const activeVideoRef = useRef<HTMLVideoElement | null>(null);
  const videoInteractedRef = useRef<boolean>(false);

  const previewClub = useMemo(() => findClubById(previewClubId), [previewClubId, allClubs]);
  const activeClubMoves = useMemo(
    () => getEffectiveClubMoves(activeClub, { includeHidden: false }),
    [activeClub, membership],
  );
  const previewClubMoves = useMemo(
    () => getEffectiveClubMoves(previewClub, { includeHidden: false }),
    [previewClub],
  );

  const filteredClubs = useMemo(
    () =>
      filterClubs(
        {
          query: searchQuery,
          area: selectedArea,
          specialty: selectedSpecialty,
        },
        allClubs,
      ),
    [searchQuery, selectedArea, selectedSpecialty, allClubs],
  );

  const clubLeaderboard = useMemo(() => {
    if (!activeClub) return [];
    return loadManagedBoxers()
      .filter((b) => b.clubId === activeClub.id)
      .sort((a, b) => b.latestScore - a.latestScore);
  }, [activeClub, membership]);

  useEffect(() => {
    if (!activeVideo || activeVideo.videoClip || !videoPlaying || activeVideo.frames.length <= 1) return;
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

  const handleOpenVideo = (video: ClubTrainingVideo) => {
    setActiveVideo(video);
    setFrameIdx(0);
    setVideoPlaying(true);
    setVideoSlowMo(false);
    setVideoMuted(true);
    videoInteractedRef.current = false;
    setJustLoggedBanner(null);
  };

  const handleCompleteMoveClip = (club: BoxingClub, move: ClubMoveClip) => {
    const updated = markClubVideoCompleted(move.id);
    setCompletedVideoIds(updated);
    saveWorkout({
      segmentsDone: move.keyPoints.length || 1,
      minutes: 1,
      title: `${club.name}: ${move.name}`,
      category: 'club_video',
      clubId: club.id,
    });
    onActivityLogged?.();
    setJustLoggedBanner(`Logged coach move "${move.name}" (${move.durationSec.toFixed(1)}s) to your streak!`);
  };

  const handleCompleteVideo = (club: BoxingClub, video: ClubTrainingVideo) => {
    const updated = markClubVideoCompleted(video.id);
    setCompletedVideoIds(updated);
    saveWorkout({
      segmentsDone: video.cues.length || 1,
      minutes: video.durationMin,
      title: `${club.name}: ${video.title}`,
      category: 'club_video',
      clubId: club.id,
    });
    onActivityLogged?.();
    setJustLoggedBanner(`Logged "${video.title}" (${video.durationMin} min) to your streak!`);
  };

  const handleJoinClub = (club: BoxingClub, planId?: string) => {
    const next = joinClub(club.id, planId ?? undefined, undefined, new Date(), club);
    onMembershipChange(next);
    setPreviewClubId(null);
    setSelectedPlanId(null);
    setBrowsingMarketplace(false);
    setMemberTab('videos');
    setConvertedBanner(`Welcome! Your account is now a Student at ${club.name}.`);
  };

  const handleLeaveClub = () => {
    leaveClub();
    onMembershipChange(null);
    setActiveVideo(null);
    setBrowsingMarketplace(false);
    setConvertedBanner(null);
  };

  // =========================================================================
  // 1. INTERACTIVE CLUB TRAINING VIDEO PLAYER
  // =========================================================================
  if (activeVideo && activeClub) {
    const isDone = completedVideoIds.includes(activeVideo.id);
    const currentFrame = activeVideo.frames[frameIdx] ?? activeVideo.frames[0];

    return (
      <div
        data-testid="club-video-player"
        style={{ padding: '12px 18px 104px 18px', maxWidth: '480px', margin: '0 auto' }}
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
          <ArrowLeft size={16} /> Back to {activeClub.name}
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
          <h1 style={{ margin: 0, fontSize: '21px', fontWeight: 900, color: '#111318' }}>{activeVideo.title}</h1>
        </div>

        {/* Visual Video / Frame Player */}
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
            <span
              style={{
                position: 'absolute',
                top: '10px',
                right: '10px',
                backgroundColor: 'rgba(17,19,24,0.85)',
                borderRadius: '999px',
                padding: '3px 10px',
                fontSize: '11px',
                fontWeight: 800,
                color: '#ffffff',
              }}
            >
              {activeVideo.videoClip
                ? activeVideo.durationSec
                  ? `${activeVideo.durationSec.toFixed(1)}s`
                  : 'Loop'
                : `Step ${frameIdx + 1} / ${activeVideo.frames.length}`}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 14px', gap: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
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
                  aria-pressed={!videoMuted}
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
              )}

              {activeVideo.videoClip && (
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
              )}
            </div>

            {!activeVideo.videoClip && (
              <div style={{ display: 'flex', gap: '5px' }}>
                {activeVideo.frames.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    aria-label={`Jump to step ${idx + 1}`}
                    onClick={() => {
                      setFrameIdx(idx);
                      setVideoPlaying(false);
                    }}
                    style={{
                      width: '28px',
                      height: '28px',
                      borderRadius: '50%',
                      border: idx === frameIdx ? 'none' : '1px solid #e2e8f0',
                      backgroundColor: idx === frameIdx ? '#2557ff' : '#f8fafc',
                      color: idx === frameIdx ? '#ffffff' : '#64748b',
                      fontSize: '11px',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    {idx + 1}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Coach Cues */}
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
          <div style={{ fontSize: '11px', fontWeight: 800, color: '#2557ff', marginBottom: '6px', letterSpacing: '0.04em' }}>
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
          onClick={() => handleCompleteVideo(activeClub, activeVideo)}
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
            boxShadow: '0 10px 24px rgba(37, 87, 255, 0.25)',
          }}
        >
          <CheckCircle2 size={18} />
          {isDone ? `Log Again (+${activeVideo.durationMin} min)` : `Complete & Log (${activeVideo.durationMin} min)`}
        </button>
      </div>
    );
  }

  // =========================================================================
  // 2. CLUB DETAIL PREVIEW (JOIN TO CONVERT USER -> STUDENT)
  // =========================================================================
  if (previewClub) {
    const activePlan =
      previewClub.membershipPlans.find((p) => p.id === selectedPlanId) ??
      previewClub.membershipPlans.find((p) => p.recommended) ??
      previewClub.membershipPlans[0];
    const isAlreadyMember = membership?.clubId === previewClub.id;

    return (
      <div
        data-testid="club-detail-screen"
        style={{ padding: '12px 18px 104px 18px', maxWidth: '480px', margin: '0 auto' }}
      >
        <button
          type="button"
          onClick={() => {
            setPreviewClubId(null);
            setSelectedPlanId(null);
          }}
          data-testid="club-detail-back-btn"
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

        {/* Hero Card */}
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
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <h1 style={{ margin: 0, fontSize: '22px', fontWeight: 900, color: '#111318' }}>{previewClub.name}</h1>
                {isSampleListing(previewClub) && (
                      <span
                        data-testid={`club-detail-demo-badge-${previewClub.id}`}
                        title="Demo listing, not a real club"
                        style={{
                          fontSize: '10px',
                          fontWeight: 800,
                          color: '#92400e',
                          backgroundColor: '#fef3c7',
                          borderRadius: '999px',
                          padding: '2px 8px',
                        }}
                      >
                        SAMPLE
                      </span>
                    )}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
                <MapPin size={13} color="#2557ff" style={{ flexShrink: 0 }} />
                <span>
                  {previewClub.area}, {previewClub.city} &bull; {previewClub.distanceKm} km away
                </span>
              </div>
              {previewClub.address && (
                <div
                  data-testid="club-detail-address"
                  style={{ fontSize: '12px', color: '#475569', marginTop: '4px', lineHeight: 1.4, fontWeight: 600 }}
                >
                  {previewClub.address}
                </div>
              )}
            </div>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                backgroundColor: '#dcfce7',
                color: '#15803d',
                borderRadius: '999px',
                padding: '4px 9px',
                fontSize: '12px',
                fontWeight: 800,
                flexShrink: 0,
              }}
            >
              <Star size={12} fill="#15803d" /> {previewClub.rating}
            </span>
          </div>

          <p style={{ margin: '10px 0 12px 0', fontSize: '13px', color: '#475569', lineHeight: 1.5 }}>
            {previewClub.about}
          </p>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {previewClub.specialties.map((spec) => (
              <span
                key={spec}
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  padding: '3px 10px',
                  borderRadius: '999px',
                  backgroundColor: '#eef2ff',
                  color: '#2557ff',
                }}
              >
                {spec}
              </span>
            ))}
          </div>
        </div>

        {/* Coach Move Set Preview (when club has cut coach clips) */}
        {previewClub.moveSet && previewClubMoves.length > 0 && (
          <section
            data-testid="club-detail-moveset-preview"
            style={{
              backgroundColor: '#ffffff',
              border: '1px solid #dbe4ff',
              borderRadius: '20px',
              padding: '16px',
              marginBottom: '14px',
              boxShadow: '0 6px 18px rgba(37, 87, 255, 0.06)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
              <span style={{ fontSize: '12px', fontWeight: 900, color: '#111318' }}>
                {previewClub.moveSet.title}
              </span>
              <span
                style={{
                  fontSize: '10px',
                  fontWeight: 800,
                  backgroundColor: '#eef2ff',
                  color: '#2557ff',
                  padding: '3px 8px',
                  borderRadius: '999px',
                  whiteSpace: 'nowrap',
                }}
              >
                {previewClubMoves.length} Moves &bull; {getClubMoveSetDurationSec(previewClubMoves)}s
              </span>
            </div>
            <p style={{ margin: '0 0 10px 0', fontSize: '12px', color: '#64748b', lineHeight: 1.4 }}>
              {previewClub.moveSet.subtitle}
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              {previewClubMoves.map((mv) => (
                <div
                  key={mv.id}
                  style={{
                    backgroundColor: '#f8fafc',
                    border: '1px solid #eef2f6',
                    borderRadius: '12px',
                    overflow: 'hidden',
                  }}
                >
                  <div style={{ position: 'relative', aspectRatio: '4 / 3', backgroundColor: '#111318' }}>
                    <img
                      src={resolveClubFrameUrl(mv.posterUrl)}
                      alt={mv.name}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                    <span
                      style={{
                        position: 'absolute',
                        bottom: '5px',
                        right: '5px',
                        backgroundColor: 'rgba(17,19,24,0.82)',
                        color: '#ffffff',
                        borderRadius: '999px',
                        padding: '1px 6px',
                        fontSize: '9px',
                        fontWeight: 800,
                      }}
                    >
                      {mv.durationSec.toFixed(1)}s
                    </span>
                  </div>
                  <div style={{ padding: '7px 8px' }}>
                    <div style={{ fontSize: '9px', fontWeight: 800, color: '#2557ff' }}>
                      {mv.order}. {mv.category.toUpperCase()}
                    </div>
                    <div style={{ fontSize: '11px', fontWeight: 800, color: '#111318', lineHeight: 1.25, marginTop: '1px' }}>
                      {mv.name}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Parts of the Club */}
        <section
          style={{
            backgroundColor: '#ffffff',
            border: '1px solid #eceff5',
            borderRadius: '20px',
            padding: '16px',
            marginBottom: '14px',
            boxShadow: '0 6px 18px rgba(15, 23, 42, 0.04)',
          }}
        >
          <div style={{ fontSize: '12px', fontWeight: 900, color: '#111318', marginBottom: '10px' }}>
            Parts of the Club
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            {previewClub.parts.map((part) => (
              <div key={part.id} style={{ backgroundColor: '#f8fafc', border: '1px solid #eef2f6', borderRadius: '12px', padding: '10px' }}>
                <div style={{ fontSize: '12px', fontWeight: 800, color: '#111318' }}>{part.name}</div>
                <div style={{ fontSize: '11px', color: '#64748b', marginTop: '3px', lineHeight: 1.35 }}>{part.detail}</div>
              </div>
            ))}
          </div>
        </section>

        {/* Membership Plans */}
        <section
          style={{
            backgroundColor: '#ffffff',
            border: '1px solid #eceff5',
            borderRadius: '20px',
            padding: '16px',
            marginBottom: '16px',
            boxShadow: '0 6px 18px rgba(15, 23, 42, 0.04)',
          }}
        >
          <div style={{ fontSize: '12px', fontWeight: 900, color: '#111318', marginBottom: '10px' }}>
            Choose Membership (Converts You to Student)
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {previewClub.membershipPlans.map((plan) => {
              const selected = activePlan?.id === plan.id;
              return (
                <button
                  key={plan.id}
                  type="button"
                  onClick={() => setSelectedPlanId(plan.id)}
                  data-testid={`select-plan-${plan.id}`}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    backgroundColor: selected ? '#eef2ff' : '#f8fafc',
                    border: selected ? '1.5px solid #2557ff' : '1px solid #e2e8f0',
                    borderRadius: '14px',
                    padding: '12px',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                    <span style={{ fontSize: '14px', fontWeight: 900, color: '#111318' }}>{plan.name}</span>
                    <span style={{ fontSize: '16px', fontWeight: 900, color: '#2557ff' }}>
                      ₹{plan.priceInr.toLocaleString('en-IN')}{' '}
                      <span style={{ fontSize: '11px', fontWeight: 600, color: '#64748b' }}>{plan.cadenceLabel}</span>
                    </span>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                    {plan.perks.map((perk) => (
                      <div key={perk} style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: '#475569' }}>
                        <Check size={12} color="#16a34a" />
                        <span>{perk}</span>
                      </div>
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <button
          type="button"
          onClick={() => handleJoinClub(previewClub, activePlan?.id)}
          data-testid="join-club-confirm-btn"
          className="touch-target"
          style={{
            width: '100%',
            minHeight: '52px',
            borderRadius: '16px',
            border: 'none',
            backgroundColor: '#2557ff',
            color: '#ffffff',
            fontSize: '15px',
            fontWeight: 800,
            cursor: 'pointer',
            boxShadow: '0 10px 24px rgba(37, 87, 255, 0.28)',
          }}
        >
          {isAlreadyMember
            ? `Update Plan at ${previewClub.name}`
            : `Join ${previewClub.name} · Become Student`}
        </button>
      </div>
    );
  }

  // =========================================================================
  // 3. STUDENT MODE: "YOUR CLUB"
  // =========================================================================
  if (activeClub && membership && !browsingMarketplace) {
    const visibleVideos = activeClub.trainingVideos.filter(
      (v) => videoCategory === 'All' || v.category === videoCategory,
    );

    return (
      <div
        data-testid="your-club-screen"
        style={{ padding: '12px 18px 104px 18px', maxWidth: '480px', margin: '0 auto' }}
      >
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', marginBottom: '12px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '11px', fontWeight: 800, color: '#2557ff', letterSpacing: '0.04em' }}>
                YOUR CLUB
              </span>
              <span
                style={{
                  fontSize: '10px',
                  fontWeight: 800,
                  padding: '2px 7px',
                  borderRadius: '999px',
                  backgroundColor: '#dcfce7',
                  color: '#15803d',
                }}
              >
                STUDENT
              </span>
            </div>
            <h1 style={{ margin: '2px 0 0 0', fontSize: '23px', fontWeight: 900, color: '#111318', letterSpacing: '-0.02em' }}>
              {activeClub.name}
            </h1>
            <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
              <MapPin size={12} color="#2557ff" style={{ flexShrink: 0 }} />
              <span>
                {activeClub.area}, {activeClub.city} &bull; {activeClub.openHours}
              </span>
            </div>
            {activeClub.address && (
              <div
                data-testid="your-club-address"
                style={{ fontSize: '11px', color: '#475569', marginTop: '3px', lineHeight: 1.35, fontWeight: 600 }}
              >
                {activeClub.address}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setBrowsingMarketplace(true)}
            data-testid="explore-other-clubs-btn"
            style={{
              minHeight: '34px',
              padding: '5px 11px',
              borderRadius: '999px',
              border: '1px solid #e2e8f0',
              backgroundColor: '#ffffff',
              color: '#111318',
              fontSize: '11px',
              fontWeight: 800,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              flexShrink: 0,
            }}
          >
            <Compass size={13} color="#2557ff" />
            Explore
          </button>
        </div>

        {convertedBanner && (
          <div
            data-testid="converted-student-banner"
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
            <CheckCircle2 size={15} />
            <span>{convertedBanner}</span>
          </div>
        )}

        {/* Active Membership Card */}
        <div
          data-testid="club-membership-card"
          style={{
            background: 'linear-gradient(135deg, #2557ff 0%, #1d4ed8 100%)',
            borderRadius: '20px',
            padding: '16px',
            marginBottom: '14px',
            color: '#ffffff',
            boxShadow: '0 12px 26px rgba(37, 87, 255, 0.25)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '10px',
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '3px' }}>
              <CreditCard size={14} color="#bfdbfe" />
              <span style={{ fontSize: '14px', fontWeight: 900 }}>{membership.planName}</span>
            </div>
            <div style={{ fontSize: '11px', color: '#dbeafe', fontWeight: 600 }}>
              Student ID: {membership.memberId}
            </div>
            {assignedDrill && (
              <div style={{ fontSize: '11px', color: '#ffffff', marginTop: '5px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <Sparkles size={11} /> Focus: {assignedDrill}
              </div>
            )}
          </div>
          <span
            style={{
              fontSize: '10px',
              fontWeight: 900,
              color: '#15803d',
              backgroundColor: '#ffffff',
              borderRadius: '999px',
              padding: '4px 10px',
              whiteSpace: 'nowrap',
            }}
          >
            ACTIVE
          </span>
        </div>

        {/* Sub-Tabs */}
        <div
          role="tablist"
          aria-label="Your Club Sections"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: '5px',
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
              { id: 'videos', label: 'Videos', icon: <Video size={14} /> },
              { id: 'leaderboard', label: 'Podium', icon: <Trophy size={14} /> },
              { id: 'parts', label: 'Club Parts', icon: <Building2 size={14} /> },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={memberTab === t.id}
              data-testid={`your-club-tab-${t.id}`}
              onClick={() => setMemberTab(t.id)}
              style={{
                minHeight: '36px',
                borderRadius: '10px',
                border: 'none',
                backgroundColor: memberTab === t.id ? '#111318' : 'transparent',
                color: memberTab === t.id ? '#ffffff' : '#64748b',
                fontSize: '12px',
                fontWeight: 800,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '5px',
              }}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>

        {/* Sub-tab 1: Club Training Videos & Coach Move Set */}
        {memberTab === 'videos' && (
          <div data-testid="club-training-videos-list">
            {activeClub.moveSet && activeClubMoves.length > 0 && (
              <section
                data-testid="club-moveset-section"
                style={{ marginBottom: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '8px',
                  }}
                >
                  <div>
                    <div style={{ fontSize: '11px', fontWeight: 800, color: '#2557ff', letterSpacing: '0.04em' }}>
                      COACH MOVE SET &bull; {getClubMoveSetDurationSec(activeClubMoves)}s REEL
                    </div>
                    <h2 style={{ margin: '2px 0 0 0', fontSize: '17px', fontWeight: 900, color: '#111318' }}>
                      {activeClub.moveSet.title}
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
                  moves={activeClubMoves}
                  activeIndex={activeMoveIdx}
                  onChangeIndex={(idx) => setActiveMoveIdx(idx)}
                  playAllMode={playAllMoves}
                  onTogglePlayAll={setPlayAllMoves}
                  coachLabel={activeClub.moveSet.coachName}
                  completedIds={completedVideoIds}
                  onComplete={(move) => handleCompleteMoveClip(activeClub, move)}
                />

                {/* Numbered Move List */}
                <div
                  data-testid="club-move-list"
                  style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}
                >
                  {activeClubMoves.map((mv, idx) => {
                    const selected = idx === activeMoveIdx;
                    const done = completedVideoIds.includes(mv.id);
                    return (
                      <button
                        key={mv.id}
                        type="button"
                        onClick={() => {
                          setActiveMoveIdx(idx);
                          setPlayAllMoves(false);
                        }}
                        data-testid={`club-move-item-${mv.id}`}
                        style={{
                          width: '100%',
                          textAlign: 'left',
                          backgroundColor: selected ? '#eef2ff' : '#ffffff',
                          border: selected ? '1.5px solid #2557ff' : done ? '1.5px solid #22c55e' : '1px solid #eceff5',
                          borderRadius: '16px',
                          padding: '10px',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px',
                          boxShadow: '0 4px 12px rgba(15, 23, 42, 0.04)',
                        }}
                      >
                        <div
                          style={{
                            width: '68px',
                            height: '52px',
                            borderRadius: '10px',
                            backgroundColor: '#111318',
                            overflow: 'hidden',
                            position: 'relative',
                            flexShrink: 0,
                          }}
                        >
                          <img
                            src={resolveClubFrameUrl(mv.posterUrl)}
                            alt={mv.name}
                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                          />
                          <span
                            style={{
                              position: 'absolute',
                              bottom: '3px',
                              right: '3px',
                              backgroundColor: 'rgba(17,19,24,0.85)',
                              color: '#ffffff',
                              fontSize: '9px',
                              fontWeight: 800,
                              padding: '1px 5px',
                              borderRadius: '999px',
                            }}
                          >
                            {mv.durationSec.toFixed(1)}s
                          </span>
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '2px' }}>
                            <span style={{ fontSize: '10px', fontWeight: 900, color: '#2557ff' }}>
                              #{idx + 1} &bull; {mv.category.toUpperCase()}
                            </span>
                            {done && <span style={{ fontSize: '10px', fontWeight: 800, color: '#16a34a' }}>✓</span>}
                          </div>
                          <div style={{ fontSize: '13px', fontWeight: 800, color: '#111318', lineHeight: 1.25 }}>
                            {mv.name}
                          </div>
                          <div
                            style={{
                              fontSize: '11px',
                              color: '#64748b',
                              marginTop: '2px',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {mv.coachCue}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            <div style={{ display: 'flex', gap: '6px', overflowX: 'auto', paddingBottom: '8px', marginBottom: '6px' }}>
              {VIDEO_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setVideoCategory(cat)}
                  style={{
                    minHeight: '30px',
                    padding: '4px 12px',
                    borderRadius: '999px',
                    border: 'none',
                    backgroundColor: videoCategory === cat ? '#2557ff' : '#ffffff',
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
                      border: done ? '1.5px solid #22c55e' : '1px solid #eceff5',
                      borderRadius: '18px',
                      padding: '12px',
                      cursor: 'pointer',
                      boxShadow: '0 6px 18px rgba(15, 23, 42, 0.04)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '12px',
                    }}
                  >
                    <div
                      style={{
                        width: '74px',
                        height: '58px',
                        borderRadius: '12px',
                        backgroundColor: '#111318',
                        overflow: 'hidden',
                        position: 'relative',
                        flexShrink: 0,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {vid.frames[0] && (
                        <img
                          src={resolveClubFrameUrl(vid.frames[0])}
                          alt={vid.title}
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                      )}
                      <span
                        style={{
                          position: 'absolute',
                          inset: 0,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: 'rgba(17,19,24,0.32)',
                        }}
                      >
                        <Play size={18} color="#ffffff" fill="#ffffff" />
                      </span>
                    </div>

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '3px' }}>
                        <span style={{ fontSize: '10px', fontWeight: 800, color: '#2557ff' }}>
                          {vid.category.toUpperCase()}
                        </span>
                        <span style={{ fontSize: '10px', color: '#8a94a6', fontWeight: 600 }}>&bull; {vid.durationMin} min</span>
                        {done && <span style={{ fontSize: '10px', fontWeight: 800, color: '#16a34a' }}>✓ Done</span>}
                      </div>
                      <div style={{ fontSize: '14px', fontWeight: 800, color: '#111318', lineHeight: 1.25 }}>
                        {vid.title}
                      </div>
                      <div style={{ fontSize: '11px', color: '#64748b', marginTop: '3px' }}>
                        {vid.coachName} &bull; {vid.level}
                      </div>
                    </div>

                    <ChevronRight size={16} color="#94a3b8" style={{ flexShrink: 0 }} />
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Sub-tab 2: Reference-Style Club Leaderboard Podium */}
        {memberTab === 'leaderboard' && (
          <div
            data-testid="club-leaderboard-section"
            style={{
              backgroundColor: '#ffffff',
              border: '1px solid #eceff5',
              borderRadius: '22px',
              padding: '18px 14px',
              boxShadow: '0 10px 26px rgba(15, 23, 42, 0.05)',
            }}
          >
            <div style={{ textAlign: 'center', marginBottom: '16px' }}>
              <span
                style={{
                  backgroundColor: '#2557ff',
                  color: '#ffffff',
                  fontSize: '11px',
                  fontWeight: 800,
                  padding: '5px 14px',
                  borderRadius: '999px',
                }}
              >
                This Week · {activeClub.name}
              </span>
            </div>

            {clubLeaderboard.length > 0 && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.15fr 1fr', alignItems: 'end', gap: '8px', textAlign: 'center', marginBottom: '18px' }}>
                {[clubLeaderboard[1], clubLeaderboard[0], clubLeaderboard[2]].map((st, slotIdx) => {
                  if (!st) return <div key={`empty-lb-${slotIdx}`} />;
                  const rank = slotIdx === 1 ? 1 : slotIdx === 0 ? 2 : 3;
                  const size = rank === 1 ? 68 : 54;
                  return (
                    <div key={st.id} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                      {rank === 1 ? (
                        <Crown size={18} color="#f59e0b" fill="#f59e0b" style={{ marginBottom: '4px' }} />
                      ) : (
                        <span style={{ fontSize: '11px', fontWeight: 800, color: '#64748b', marginBottom: '4px' }}>{rank}</span>
                      )}
                      <div
                        style={{
                          width: `${size}px`,
                          height: `${size}px`,
                          borderRadius: '50%',
                          backgroundColor: rank === 1 ? '#111318' : '#eef2ff',
                          border: `3px solid ${rank === 1 ? '#2557ff' : '#93c5fd'}`,
                          color: rank === 1 ? '#ffffff' : '#2557ff',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: rank === 1 ? '18px' : '14px',
                          fontWeight: 900,
                          marginBottom: '6px',
                        }}
                      >
                        {initials(st.name)}
                      </div>
                      <div style={{ fontSize: '12px', fontWeight: 800, color: '#111318' }}>{st.name.split(' ')[0]}</div>
                      <div style={{ fontSize: '12px', fontWeight: 900, color: '#2557ff' }}>{st.latestScore}</div>
                    </div>
                  );
                })}
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {clubLeaderboard.map((st, i) => (
                <div
                  key={st.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '10px 12px',
                    borderRadius: '14px',
                    backgroundColor: st.isCurrentDeviceUser ? '#eef2ff' : '#f8fafc',
                    border: st.isCurrentDeviceUser ? '1px solid #c7d2fe' : '1px solid #eef2f6',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <span style={{ fontSize: '12px', fontWeight: 900, color: '#64748b', width: '16px' }}>{i + 1}</span>
                    <div>
                      <div style={{ fontSize: '13px', fontWeight: 800, color: '#111318' }}>
                        {st.name} {st.isCurrentDeviceUser ? '(You)' : ''}
                      </div>
                      <div style={{ fontSize: '11px', color: '#64748b' }}>{st.weeklyMinutes} min this week</div>
                    </div>
                  </div>
                  <span style={{ fontSize: '14px', fontWeight: 900, color: '#2557ff' }}>{st.latestScore}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Sub-tab 3: Club Parts & Schedule */}
        {memberTab === 'parts' && (
          <div data-testid="club-parts-section" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <section style={{ backgroundColor: '#ffffff', border: '1px solid #eceff5', borderRadius: '18px', padding: '16px', boxShadow: '0 6px 18px rgba(15,23,42,0.04)' }}>
              <div style={{ fontSize: '12px', fontWeight: 900, color: '#111318', marginBottom: '10px' }}>
                Parts &amp; Zones of {activeClub.name}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                {activeClub.parts.map((part) => (
                  <div key={part.id} style={{ backgroundColor: '#f8fafc', border: '1px solid #eef2f6', borderRadius: '12px', padding: '10px' }}>
                    <div style={{ fontSize: '12px', fontWeight: 800, color: '#111318' }}>{part.name}</div>
                    <div style={{ fontSize: '11px', color: '#64748b', marginTop: '3px', lineHeight: 1.35 }}>{part.detail}</div>
                  </div>
                ))}
              </div>
            </section>

            <section style={{ backgroundColor: '#ffffff', border: '1px solid #eceff5', borderRadius: '18px', padding: '16px', boxShadow: '0 6px 18px rgba(15,23,42,0.04)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '10px' }}>
                <Calendar size={14} color="#2557ff" />
                <span style={{ fontSize: '12px', fontWeight: 900, color: '#111318' }}>Weekly Class Schedule</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {activeClub.schedule.map((slot) => (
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

            <button
              type="button"
              onClick={handleLeaveClub}
              data-testid="leave-club-btn"
              style={{
                minHeight: '42px',
                borderRadius: '14px',
                border: '1px solid #fecaca',
                backgroundColor: '#fff1f2',
                color: '#dc2626',
                fontSize: '12px',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              Leave {activeClub.name} (Revert to User)
            </button>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // 4. NON-MEMBER (USER) MODE: ZOMATO-STYLE NEARBY CLUB SEARCH
  // =========================================================================
  return (
    <div
      data-testid="clubs-discovery-screen"
      style={{ padding: '12px 18px 104px 18px', maxWidth: '480px', margin: '0 auto' }}
    >
      {/* Header + Location */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', marginBottom: '12px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '5px', color: '#2557ff', fontSize: '12px', fontWeight: 800 }}>
            <MapPin size={14} />
            <span>Chennai &bull; {selectedArea === 'all' ? 'Near You' : selectedArea}</span>
          </div>
          <h1 style={{ margin: '2px 0 0 0', fontSize: '23px', fontWeight: 900, color: '#111318', letterSpacing: '-0.02em' }}>
            FIND A CLUB
          </h1>
        </div>

        {activeClub && (
          <button
            type="button"
            onClick={() => setBrowsingMarketplace(false)}
            data-testid="back-to-your-club-btn"
            style={{
              minHeight: '34px',
              padding: '5px 12px',
              borderRadius: '999px',
              border: 'none',
              backgroundColor: '#2557ff',
              color: '#ffffff',
              fontSize: '11px',
              fontWeight: 800,
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            Your Club →
          </button>
        )}
      </div>

      {/* Search Bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          backgroundColor: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: '14px',
          padding: '0 14px',
          minHeight: '46px',
          marginBottom: '10px',
          boxShadow: '0 4px 14px rgba(15, 23, 42, 0.04)',
        }}
      >
        <Search size={16} color="#94a3b8" style={{ flexShrink: 0 }} />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search boxing clubs, areas, or coaches..."
          aria-label="Search boxing clubs"
          data-testid="club-search-input"
          style={{
            flex: 1,
            background: 'none',
            border: 'none',
            color: '#111318',
            fontSize: '13px',
            outline: 'none',
          }}
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            style={{ background: 'none', border: 'none', color: '#2557ff', fontSize: '11px', fontWeight: 800, cursor: 'pointer' }}
          >
            Clear
          </button>
        )}
      </div>

      {/* Location Area Chips */}
      <div
        data-testid="club-area-filters"
        style={{ display: 'flex', gap: '6px', overflowX: 'auto', paddingBottom: '6px', marginBottom: '6px' }}
      >
        <button
          type="button"
          onClick={() => setSelectedArea('all')}
          data-testid="area-chip-all"
          style={{
            minHeight: '30px',
            padding: '4px 12px',
            borderRadius: '999px',
            border: 'none',
            backgroundColor: selectedArea === 'all' ? '#111318' : '#ffffff',
            color: selectedArea === 'all' ? '#ffffff' : '#64748b',
            fontSize: '11px',
            fontWeight: 800,
            cursor: 'pointer',
            whiteSpace: 'nowrap',
          }}
        >
          All Areas
        </button>
        {areas.map((area) => (
          <button
            key={area}
            type="button"
            onClick={() => setSelectedArea(area)}
            data-testid={`area-chip-${area.toLowerCase().replace(/\s+/g, '-')}`}
            style={{
              minHeight: '30px',
              padding: '4px 12px',
              borderRadius: '999px',
              border: 'none',
              backgroundColor: selectedArea === area ? '#111318' : '#ffffff',
              color: selectedArea === area ? '#ffffff' : '#64748b',
              fontSize: '11px',
              fontWeight: 800,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            {area}
          </button>
        ))}
      </div>

      {/* Specialty Chips */}
      <div style={{ display: 'flex', gap: '6px', overflowX: 'auto', paddingBottom: '8px', marginBottom: '8px' }}>
        {SPECIALTY_FILTERS.map((spec) => (
          <button
            key={spec}
            type="button"
            onClick={() => setSelectedSpecialty(spec)}
            style={{
              minHeight: '28px',
              padding: '3px 10px',
              borderRadius: '999px',
              border: selectedSpecialty === spec ? '1px solid #2557ff' : '1px solid #e2e8f0',
              backgroundColor: selectedSpecialty === spec ? '#eef2ff' : '#ffffff',
              color: selectedSpecialty === spec ? '#2557ff' : '#64748b',
              fontSize: '11px',
              fontWeight: 700,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            {spec === 'all' ? 'All Styles' : spec}
          </button>
        ))}
      </div>

      <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', marginBottom: '10px' }}>
        {filteredClubs.length} {filteredClubs.length === 1 ? 'boxing club' : 'boxing clubs'} nearby &bull; Join any club to become a Student
      </div>
      <div
        data-testid="clubs-sample-note"
        style={{ fontSize: '11px', color: '#92400e', backgroundColor: '#fffbeb', border: '1px solid #fde68a', borderRadius: '10px', padding: '6px 10px', marginBottom: '10px' }}
      >
        Limitless Boxing is a real club. Clubs marked SAMPLE are demo listings to show how the marketplace will look.
      </div>

      {/* Club Cards List */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {filteredClubs.map((club) => {
          const isCurrent = membership?.clubId === club.id;
          return (
            <article
              key={club.id}
              data-testid={`club-card-${club.id}`}
              style={{
                backgroundColor: '#ffffff',
                border: isCurrent ? '1.5px solid #2557ff' : '1px solid #eceff5',
                borderRadius: '20px',
                padding: '16px',
                boxShadow: '0 8px 22px rgba(15, 23, 42, 0.05)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', marginBottom: '6px' }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                    <h2 style={{ margin: 0, fontSize: '17px', fontWeight: 900, color: '#111318' }}>{club.name}</h2>
                    {isSampleListing(club) && (
                      <span
                        data-testid={`club-demo-badge-${club.id}`}
                        title="Demo listing, not a real club"
                        style={{
                          fontSize: '10px',
                          fontWeight: 800,
                          color: '#92400e',
                          backgroundColor: '#fef3c7',
                          borderRadius: '999px',
                          padding: '2px 8px',
                        }}
                      >
                        SAMPLE
                      </span>
                    )}
                    {club.isPartnerClub && (
                      <span
                        data-testid={`club-partner-badge-${club.id}`}
                        style={{
                          fontSize: '10px',
                          fontWeight: 800,
                          color: '#2557ff',
                          backgroundColor: '#eef2ff',
                          borderRadius: '999px',
                          padding: '2px 8px',
                        }}
                      >
                        30s MOVE SET
                      </span>
                    )}
                    {isCurrent && (
                      <span
                        style={{
                          fontSize: '10px',
                          fontWeight: 800,
                          color: '#15803d',
                          backgroundColor: '#dcfce7',
                          borderRadius: '999px',
                          padding: '2px 8px',
                        }}
                      >
                        STUDENT
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
                    {club.area} &bull; {club.distanceKm} km away &bull; {club.memberCount} members
                  </div>
                </div>

                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '3px',
                    backgroundColor: '#dcfce7',
                    color: '#15803d',
                    borderRadius: '999px',
                    padding: '3px 8px',
                    fontSize: '11px',
                    fontWeight: 800,
                    flexShrink: 0,
                  }}
                >
                  <Star size={11} fill="#15803d" /> {club.rating}
                </span>
              </div>

              <p style={{ margin: '0 0 10px 0', fontSize: '12px', color: '#475569', lineHeight: 1.45 }}>
                {club.tagline}
              </p>

              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '11px', color: '#64748b', marginBottom: '12px', flexWrap: 'wrap', fontWeight: 600 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <Video size={12} color="#2557ff" /> {club.trainingVideos.length} training videos
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <Clock size={12} color="#64748b" /> {club.openHours}
                </span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', paddingTop: '10px', borderTop: '1px solid #f1f5f9' }}>
                <div>
                  <span style={{ fontSize: '17px', fontWeight: 900, color: '#111318' }}>
                    ₹{club.monthlyFeeInr.toLocaleString('en-IN')}
                  </span>
                  <span style={{ fontSize: '11px', color: '#8a94a6', fontWeight: 600 }}> / mo</span>
                </div>

                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={() => setPreviewClubId(club.id)}
                    data-testid={`view-club-${club.id}`}
                    style={{
                      minHeight: '36px',
                      padding: '6px 12px',
                      borderRadius: '10px',
                      border: '1px solid #e2e8f0',
                      backgroundColor: '#f8fafc',
                      color: '#111318',
                      fontSize: '12px',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    Details
                  </button>
                  {!isCurrent && (
                    <button
                      type="button"
                      onClick={() => handleJoinClub(club)}
                      data-testid={`quick-join-${club.id}`}
                      style={{
                        minHeight: '36px',
                        padding: '6px 14px',
                        borderRadius: '10px',
                        border: 'none',
                        backgroundColor: '#2557ff',
                        color: '#ffffff',
                        fontSize: '12px',
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      Join Club
                    </button>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
