import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Building2,
  Crown,
  Eye,
  EyeOff,
  Play,
  Plus,
  CheckCircle2,
  RotateCcw,
  UserPlus,
  UserMinus,
  Zap,
  ShieldAlert,
  Video,
  BarChart3,
  MapPin,
  Sparkles,
} from 'lucide-react';
import {
  DEFAULT_COACH_NAME,
  UserRole,
  hasPermission,
} from '../lib/rbac';
import {
  EffectiveClubMove,
  ManagedBoxerRecord,
  addClubTrainingVideoAsCoach,
  addEndUserBoxerAsCoach,
  assignUserToClubAsCoach,
  createClubAsCoach,
  getAllClubs,
  getEffectiveClubMoves,
  loadManagedBoxers,
  reorderClubMoveAsCoach,
  resetClubMoveSetAsCoach,
  toggleClubMoveEnabledAsCoach,
  unassignStudentAsCoach,
  updateStudentDrillAsCoach,
} from '../lib/clubStore';
import {
  ClubSpecialty,
  ClubVideoCategory,
  LIMITLESS_BOXING_CLUB_ID,
  getClubMoveSetDurationSec,
  resolveClubFrameUrl,
} from '../data/clubs';
import { CoachMovePlayer } from '../components/CoachMovePlayer';
import { CoachViewScreen } from './CoachViewScreen';

export type CoachPortalSection = 'overview' | 'clubs' | 'students' | 'monitor';

interface CoachPortalScreenProps {
  role: UserRole;
  section: CoachPortalSection;
  coachName?: string;
  onChangeSection: (section: CoachPortalSection) => void;
  onStoreChanged?: () => void;
  onSwitchToBoxer?: () => void;
}

const SPECIALTY_CHOICES: readonly ClubSpecialty[] = [
  'Beginner-Friendly',
  'Sparring',
  'Conditioning',
  'Womens Batch',
  'Competition',
];

function initials(name: string): string {
  return name
    .split(/\s+/)
    .map((p) => p[0] ?? '')
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

export const CoachPortalScreen: React.FC<CoachPortalScreenProps> = ({
  role,
  section,
  coachName = DEFAULT_COACH_NAME,
  onChangeSection,
  onStoreChanged,
  onSwitchToBoxer,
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
            Your current role is <strong>{role.toUpperCase()}</strong>. Creating clubs, assigning students, and monitoring student progress are protected by Coach RBAC permissions.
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

  const [clubs, setClubs] = useState(() => getAllClubs());
  const [boxers, setBoxers] = useState<ManagedBoxerRecord[]>(() => loadManagedBoxers());
  const [toast, setToast] = useState<string | null>(null);

  // Create Club form state
  const [clubName, setClubName] = useState('');
  const [clubArea, setClubArea] = useState('');
  const [clubFee, setClubFee] = useState('1900');
  const [clubTagline, setClubTagline] = useState('');
  const [clubSpecialties, setClubSpecialties] = useState<ClubSpecialty[]>(['Beginner-Friendly', 'Conditioning']);

  // Add club video state
  const [videoClubId, setVideoClubId] = useState<string | null>(null);
  const [videoTitle, setVideoTitle] = useState('');
  const [videoMinutes, setVideoMinutes] = useState('8');
  const [videoCategory, setVideoCategory] = useState<ClubVideoCategory>('Technique');

  // Assign student state
  const [assignClubMap, setAssignClubMap] = useState<Record<string, string>>({});
  const [newUserName, setNewUserName] = useState('');
  const [newUserArea, setNewUserArea] = useState('');

  // Monitor state
  const [monitorClubFilter, setMonitorClubFilter] = useState<string>('all');
  const [editingDrillBoxerId, setEditingDrillBoxerId] = useState<string | null>(null);
  const [drillDraft, setDrillDraft] = useState('');
  const [showBigQueryHQ, setShowBigQueryHQ] = useState(false);

  // Limitless Boxing Move Set studio state
  const [partnerMoveIdx, setPartnerMoveIdx] = useState<number>(0);
  const [partnerPlayAll, setPartnerPlayAll] = useState<boolean>(false);
  const [moveSetVersion, setMoveSetVersion] = useState<number>(0);

  const reloadStore = () => {
    setClubs(getAllClubs());
    setBoxers(loadManagedBoxers());
    setMoveSetVersion((v) => v + 1);
    onStoreChanged?.();
  };

  useEffect(() => {
    reloadStore();
  }, [section]);

  const partnerClub = useMemo(
    () => clubs.find((c) => c.id === LIMITLESS_BOXING_CLUB_ID) ?? null,
    [clubs],
  );

  const partnerClubMoves: EffectiveClubMove[] = useMemo(
    () => getEffectiveClubMoves(partnerClub, { includeHidden: true }),
    [partnerClub, moveSetVersion],
  );

  const publishedPartnerMoves = useMemo(
    () => partnerClubMoves.filter((m) => m.enabled),
    [partnerClubMoves],
  );

  const handleTogglePartnerMove = (moveId: string) => {
    if (!partnerClub) return;
    toggleClubMoveEnabledAsCoach(role, partnerClub.id, moveId);
    reloadStore();
    setToast('Updated Limitless Boxing move visibility for club students.');
  };

  const handleReorderPartnerMove = (moveId: string, dir: 'up' | 'down') => {
    if (!partnerClub) return;
    reorderClubMoveAsCoach(role, partnerClub.id, moveId, dir);
    reloadStore();
  };

  const handleResetPartnerMoveSet = () => {
    if (!partnerClub) return;
    resetClubMoveSetAsCoach(role, partnerClub.id);
    setPartnerMoveIdx(0);
    setPartnerPlayAll(false);
    reloadStore();
    setToast('Reset Limitless Boxing move set to default 6 moves (30s).');
  };

  const students = useMemo(() => boxers.filter((b) => b.role === 'student'), [boxers]);
  const unassignedUsers = useMemo(() => boxers.filter((b) => b.role === 'user'), [boxers]);

  const avgStudentScore = useMemo(() => {
    if (students.length === 0) return 0;
    return Math.round(students.reduce((acc, s) => acc + s.latestScore, 0) / students.length);
  }, [students]);

  const topPodiumStudents = useMemo(
    () => [...students].sort((a, b) => b.latestScore - a.latestScore).slice(0, 3),
    [students],
  );

  const monitoredStudents = useMemo(
    () =>
      students
        .filter((s) => monitorClubFilter === 'all' || s.clubId === monitorClubFilter)
        .sort((a, b) => b.latestScore - a.latestScore),
    [students, monitorClubFilter],
  );

  const clubNameById = (id: string | null) =>
    clubs.find((c) => c.id === id)?.name ?? 'Unassigned';

  const handleCreateClub = (e: React.FormEvent) => {
    e.preventDefault();
    if (!clubName.trim() || !clubArea.trim()) {
      setToast('Please enter both Club Name and Area.');
      return;
    }
    const created = createClubAsCoach(role, {
      name: clubName,
      area: clubArea,
      monthlyFeeInr: Number(clubFee) || 1800,
      tagline: clubTagline || 'Structured boxing coaching, sparring & club video library',
      specialties: clubSpecialties,
      coachName,
    });
    setClubName('');
    setClubArea('');
    setClubTagline('');
    setClubFee('1900');
    reloadStore();
    setToast(`Created "${created.name}" in ${created.area}! Users can now discover and join it.`);
  };

  const handlePublishVideo = (clubId: string) => {
    if (!videoTitle.trim()) return;
    addClubTrainingVideoAsCoach(role, clubId, {
      title: videoTitle,
      coachName,
      durationMin: Number(videoMinutes) || 8,
      level: 'All Levels',
      category: videoCategory,
      summary: `Coach-published ${videoCategory.toLowerCase()} session by ${coachName}.`,
    });
    setVideoTitle('');
    setVideoClubId(null);
    reloadStore();
    setToast(`Published training video to ${clubNameById(clubId)}!`);
  };

  const handleAssignUser = (boxer: ManagedBoxerRecord) => {
    const targetClubId = assignClubMap[boxer.id] ?? clubs[0]?.id;
    if (!targetClubId) return;
    assignUserToClubAsCoach(role, boxer.id, targetClubId);
    reloadStore();
    setToast(`${boxer.name} converted to Student at ${clubNameById(targetClubId)}!`);
  };

  const handleUnassignStudent = (boxer: ManagedBoxerRecord) => {
    unassignStudentAsCoach(role, boxer.id);
    reloadStore();
    setToast(`${boxer.name} removed from club (now an End User).`);
  };

  const handleSaveDrill = (boxerId: string) => {
    if (!drillDraft.trim()) return;
    updateStudentDrillAsCoach(role, boxerId, drillDraft);
    setEditingDrillBoxerId(null);
    setDrillDraft('');
    reloadStore();
    setToast('Updated student assigned focus drill.');
  };

  const handleAddNewUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUserName.trim()) return;
    addEndUserBoxerAsCoach(role, newUserName, newUserArea || 'Chennai', null);
    setNewUserName('');
    setNewUserArea('');
    reloadStore();
    setToast('Added new end-user boxer. Assign them to any club below.');
  };

  const toggleSpecialty = (spec: ClubSpecialty) => {
    setClubSpecialties((prev) =>
      prev.includes(spec) ? prev.filter((s) => s !== spec) : [...prev, spec],
    );
  };

  return (
    <div
      data-testid="coach-portal-screen"
      style={{ padding: '12px 18px 104px 18px', maxWidth: '480px', margin: '0 auto' }}
    >
      {/* Coach Portal Header */}
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px', marginBottom: '14px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ fontSize: '12px', fontWeight: 700, color: '#64748b' }}>{coachName}</span>
            <span
              data-testid="coach-rbac-badge"
              style={{
                fontSize: '10px',
                fontWeight: 800,
                padding: '2px 8px',
                borderRadius: '999px',
                backgroundColor: '#111318',
                color: '#ffffff',
                letterSpacing: '0.03em',
              }}
            >
              COACH RBAC
            </span>
          </div>
          <h1 style={{ margin: '2px 0 0 0', fontSize: '23px', fontWeight: 900, color: '#111318', letterSpacing: '-0.02em' }}>
            {section === 'overview'
              ? 'COACH PORTAL'
              : section === 'clubs'
                ? 'MANAGE CLUBS'
                : section === 'students'
                  ? 'ASSIGN STUDENTS'
                  : 'MONITOR STUDENTS'}
          </h1>
        </div>
        <div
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
          {students.length} Students
        </div>
      </header>

      {/* Section Pill Switcher */}
      <div
        role="tablist"
        aria-label="Coach Portal Sections"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, 1fr)',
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
            { id: 'overview', label: 'Overview' },
            { id: 'clubs', label: 'Clubs' },
            { id: 'students', label: 'Assign' },
            { id: 'monitor', label: 'Monitor' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={section === tab.id}
            data-testid={`coach-subtab-${tab.id}`}
            onClick={() => onChangeSection(tab.id)}
            style={{
              minHeight: '34px',
              borderRadius: '10px',
              border: 'none',
              backgroundColor: section === tab.id ? '#2557ff' : 'transparent',
              color: section === tab.id ? '#ffffff' : '#64748b',
              fontSize: '11px',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Feedback Toast */}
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

      {/* ================================================================= */}
      {/* 1. OVERVIEW (KPIs + Reference-Style Top-3 Podium)                 */}
      {/* ================================================================= */}
      {section === 'overview' && (
        <div data-testid="coach-overview-section">
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '14px' }}>
            <div style={{ backgroundColor: '#ffffff', border: '1px solid #eceff5', borderRadius: '18px', padding: '14px', boxShadow: '0 6px 18px rgba(15,23,42,0.04)' }}>
              <div style={{ fontSize: '11px', fontWeight: 700, color: '#8a94a6' }}>Active Clubs</div>
              <div data-testid="coach-stat-clubs" style={{ fontSize: '26px', fontWeight: 900, color: '#111318', marginTop: '2px' }}>
                {clubs.length}
              </div>
              <div style={{ fontSize: '11px', fontWeight: 700, color: '#2557ff', marginTop: '2px' }}>Live on Marketplace</div>
            </div>
            <div style={{ backgroundColor: '#ffffff', border: '1px solid #eceff5', borderRadius: '18px', padding: '14px', boxShadow: '0 6px 18px rgba(15,23,42,0.04)' }}>
              <div style={{ fontSize: '11px', fontWeight: 700, color: '#8a94a6' }}>Enrolled Students</div>
              <div data-testid="coach-stat-students" style={{ fontSize: '26px', fontWeight: 900, color: '#111318', marginTop: '2px' }}>
                {students.length}
              </div>
              <div style={{ fontSize: '11px', fontWeight: 700, color: '#16a34a', marginTop: '2px' }}>
                Avg Score {avgStudentScore}/100
              </div>
            </div>
          </div>

          {/* Reference-Style Top-3 Podium Card */}
          <section
            data-testid="coach-top-podium"
            style={{
              backgroundColor: '#ffffff',
              border: '1px solid #eceff5',
              borderRadius: '22px',
              padding: '18px 14px',
              marginBottom: '14px',
              boxShadow: '0 10px 26px rgba(15, 23, 42, 0.05)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <span style={{ fontSize: '14px', fontWeight: 900, color: '#111318' }}>Top Performing Students</span>
              <span
                style={{
                  backgroundColor: '#2557ff',
                  color: '#ffffff',
                  fontSize: '10px',
                  fontWeight: 800,
                  padding: '4px 10px',
                  borderRadius: '999px',
                }}
              >
                This Week
              </span>
            </div>

            {topPodiumStudents.length > 0 ? (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.15fr 1fr', alignItems: 'end', gap: '8px', textAlign: 'center' }}>
                {[topPodiumStudents[1], topPodiumStudents[0], topPodiumStudents[2]].map((st, slotIdx) => {
                  if (!st) return <div key={`empty-${slotIdx}`} />;
                  const rank = slotIdx === 1 ? 1 : slotIdx === 0 ? 2 : 3;
                  const size = rank === 1 ? 66 : 52;
                  return (
                    <div key={st.id} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                      {rank === 1 ? (
                        <Crown size={18} color="#f59e0b" fill="#f59e0b" style={{ marginBottom: '4px' }} />
                      ) : (
                        <span style={{ fontSize: '11px', fontWeight: 800, color: '#64748b', marginBottom: '4px' }}>
                          {rank}
                        </span>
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
                          boxShadow: rank === 1 ? '0 8px 20px rgba(37, 87, 255, 0.25)' : 'none',
                        }}
                      >
                        {initials(st.name)}
                      </div>
                      <div style={{ fontSize: '12px', fontWeight: 800, color: '#111318', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%' }}>
                        {st.name.split(' ')[0]}
                      </div>
                      <div style={{ fontSize: '12px', fontWeight: 900, color: '#2557ff' }}>{st.latestScore} pts</div>
                      <div style={{ fontSize: '10px', color: '#8a94a6' }}>{st.weeklyMinutes}m</div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p style={{ margin: 0, fontSize: '12px', color: '#64748b', textAlign: 'center' }}>
                Assign students to a club to track the leaderboard.
              </p>
            )}
          </section>

          {/* Limitless Boxing Coach Move Set Spotlight */}
          {partnerClub && partnerClubMoves.length > 0 && (
            <section
              data-testid="coach-overview-limitless-boxing"
              style={{
                backgroundColor: '#ffffff',
                border: '1px solid #dbe4ff',
                borderRadius: '20px',
                padding: '15px',
                marginBottom: '14px',
                boxShadow: '0 8px 22px rgba(37, 87, 255, 0.06)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', marginBottom: '10px' }}>
                <div>
                  <span
                    style={{
                      display: 'inline-block',
                      fontSize: '10px',
                      fontWeight: 900,
                      color: '#2557ff',
                      backgroundColor: '#eef2ff',
                      borderRadius: '999px',
                      padding: '2px 8px',
                      marginBottom: '4px',
                    }}
                  >
                    LIMITLESS BOXING &bull; {publishedPartnerMoves.length} MOVES ({getClubMoveSetDurationSec(publishedPartnerMoves)}s)
                  </span>
                  <div style={{ fontSize: '15px', fontWeight: 900, color: '#111318' }}>
                    {partnerClub.name}
                  </div>
                  <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                    {partnerClub.area}, {partnerClub.city} &bull; Ready for club students
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onChangeSection('clubs')}
                  data-testid="coach-open-moveset-studio-btn"
                  style={{
                    minHeight: '32px',
                    padding: '4px 10px',
                    borderRadius: '999px',
                    border: 'none',
                    backgroundColor: '#111318',
                    color: '#ffffff',
                    fontSize: '11px',
                    fontWeight: 800,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  Open Studio →
                </button>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px' }}>
                {partnerClubMoves.slice(0, 6).map((mv) => (
                  <button
                    key={mv.id}
                    type="button"
                    onClick={() => {
                      setPartnerMoveIdx(mv.order - 1);
                      onChangeSection('clubs');
                    }}
                    style={{
                      padding: 0,
                      border: '1px solid #eceff5',
                      borderRadius: '10px',
                      overflow: 'hidden',
                      backgroundColor: '#f8fafc',
                      cursor: 'pointer',
                      textAlign: 'left',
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
                          bottom: '3px',
                          right: '3px',
                          backgroundColor: 'rgba(17,19,24,0.82)',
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
                    <div style={{ padding: '4px 6px', fontSize: '10px', fontWeight: 800, color: '#111318', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {mv.order}. {mv.category}
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Quick Actions */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            <button
              type="button"
              onClick={() => onChangeSection('clubs')}
              data-testid="coach-quick-create-club"
              style={{
                minHeight: '48px',
                borderRadius: '16px',
                border: 'none',
                backgroundColor: '#2557ff',
                color: '#ffffff',
                fontSize: '13px',
                fontWeight: 800,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                boxShadow: '0 8px 20px rgba(37, 87, 255, 0.24)',
              }}
            >
              <Plus size={16} /> Create Club
            </button>
            <button
              type="button"
              onClick={() => onChangeSection('students')}
              data-testid="coach-quick-assign-student"
              style={{
                minHeight: '48px',
                borderRadius: '16px',
                border: '1px solid #e2e8f0',
                backgroundColor: '#111318',
                color: '#ffffff',
                fontSize: '13px',
                fontWeight: 800,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
              }}
            >
              <UserPlus size={15} /> Assign ({unassignedUsers.length})
            </button>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* 2. CREATE & MANAGE CLUBS                                          */}
      {/* ================================================================= */}
      {section === 'clubs' && (
        <div data-testid="coach-clubs-section" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {/* Limitless Boxing — Coach Account Move Set Studio */}
          {partnerClub && partnerClub.moveSet && partnerClubMoves.length > 0 && (
            <section
              data-testid="coach-limitless-boxing-studio"
              style={{
                backgroundColor: '#ffffff',
                border: '1.5px solid #c7d2fe',
                borderRadius: '22px',
                padding: '16px',
                boxShadow: '0 10px 26px rgba(37, 87, 255, 0.08)',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', marginBottom: '4px' }}>
                    <span
                      style={{
                        fontSize: '10px',
                        fontWeight: 900,
                        backgroundColor: '#2557ff',
                        color: '#ffffff',
                        padding: '2px 8px',
                        borderRadius: '999px',
                      }}
                    >
                      LIMITLESS BOXING STUDIO
                    </span>
                    <span style={{ fontSize: '10px', fontWeight: 800, color: '#15803d', backgroundColor: '#dcfce7', padding: '2px 8px', borderRadius: '999px' }}>
                      {publishedPartnerMoves.length}/{partnerClubMoves.length} LIVE &bull; {getClubMoveSetDurationSec(publishedPartnerMoves)}s
                    </span>
                  </div>
                  <h2 style={{ margin: 0, fontSize: '17px', fontWeight: 900, color: '#111318' }}>
                    {partnerClub.name}
                  </h2>
                  <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                    {partnerClub.moveSet.coachName} &bull; {partnerClub.area}, {partnerClub.city}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '5px', flexShrink: 0 }}>
                  <button
                    type="button"
                    onClick={() => {
                      setPartnerMoveIdx(0);
                      setPartnerPlayAll((prev) => !prev);
                    }}
                    data-testid="coach-play-all-30s-btn"
                    style={{
                      minHeight: '32px',
                      padding: '4px 10px',
                      borderRadius: '999px',
                      border: 'none',
                      backgroundColor: partnerPlayAll ? '#16a34a' : '#111318',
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
                    onClick={handleResetPartnerMoveSet}
                    title="Reset move order and visibility to default 30s set"
                    aria-label="Reset move set"
                    style={{
                      width: '32px',
                      height: '32px',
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
                    <RotateCcw size={13} />
                  </button>
                </div>
              </div>

              {/* Live Looping Video Move Preview */}
              <CoachMovePlayer
                moves={partnerClubMoves}
                activeIndex={partnerMoveIdx}
                onChangeIndex={setPartnerMoveIdx}
                playAllMode={partnerPlayAll}
                onTogglePlayAll={setPartnerPlayAll}
                coachLabel={partnerClub.moveSet.coachName}
                compact
              />

              {/* Curated Coach Move List (Reorder & Publish/Hide) */}
              <div data-testid="coach-moveset-list" style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
                <div style={{ fontSize: '11px', fontWeight: 900, color: '#64748b', letterSpacing: '0.03em' }}>
                  COACH MOVE LIST (VISIBLE INSIDE LIMITLESS BOXING)
                </div>
                {partnerClubMoves.map((mv, idx) => {
                  const selected = idx === partnerMoveIdx;
                  return (
                    <div
                      key={mv.id}
                      data-testid={`coach-move-row-${mv.id}`}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                        padding: '8px',
                        borderRadius: '14px',
                        backgroundColor: selected ? '#eef2ff' : mv.enabled ? '#f8fafc' : '#f1f5f9',
                        border: selected ? '1.5px solid #2557ff' : '1px solid #e2e8f0',
                        opacity: mv.enabled ? 1 : 0.68,
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setPartnerMoveIdx(idx);
                          setPartnerPlayAll(false);
                        }}
                        style={{
                          flex: 1,
                          minWidth: 0,
                          background: 'none',
                          border: 'none',
                          padding: 0,
                          textAlign: 'left',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '9px',
                        }}
                      >
                        <img
                          src={resolveClubFrameUrl(mv.posterUrl)}
                          alt={mv.name}
                          style={{
                            width: '54px',
                            height: '42px',
                            borderRadius: '8px',
                            objectFit: 'cover',
                            flexShrink: 0,
                            backgroundColor: '#111318',
                          }}
                        />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: '10px', fontWeight: 800, color: '#2557ff' }}>
                            #{idx + 1} &bull; {mv.category.toUpperCase()} &bull; {mv.durationSec.toFixed(1)}s
                          </div>
                          <div
                            style={{
                              fontSize: '12px',
                              fontWeight: 800,
                              color: '#111318',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {mv.name}
                          </div>
                          <div style={{ fontSize: '10px', color: '#64748b' }}>
                            {mv.level}
                          </div>
                        </div>
                      </button>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
                        <button
                          type="button"
                          onClick={() => handleReorderPartnerMove(mv.id, 'up')}
                          disabled={idx === 0}
                          aria-label={`Move ${mv.name} up`}
                          style={{
                            width: '26px',
                            height: '26px',
                            borderRadius: '8px',
                            border: '1px solid #dce3ee',
                            backgroundColor: '#ffffff',
                            color: idx === 0 ? '#cbd5e1' : '#111318',
                            cursor: idx === 0 ? 'default' : 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <ArrowUp size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReorderPartnerMove(mv.id, 'down')}
                          disabled={idx === partnerClubMoves.length - 1}
                          aria-label={`Move ${mv.name} down`}
                          style={{
                            width: '26px',
                            height: '26px',
                            borderRadius: '8px',
                            border: '1px solid #dce3ee',
                            backgroundColor: '#ffffff',
                            color: idx === partnerClubMoves.length - 1 ? '#cbd5e1' : '#111318',
                            cursor: idx === partnerClubMoves.length - 1 ? 'default' : 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <ArrowDown size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleTogglePartnerMove(mv.id)}
                          data-testid={`toggle-move-visibility-${mv.id}`}
                          aria-label={mv.enabled ? `Hide ${mv.name}` : `Publish ${mv.name}`}
                          style={{
                            minHeight: '26px',
                            padding: '2px 8px',
                            borderRadius: '8px',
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
                  );
                })}
              </div>
            </section>
          )}

          <form
            onSubmit={handleCreateClub}
            data-testid="create-club-form"
            style={{
              backgroundColor: '#ffffff',
              border: '1px solid #eceff5',
              borderRadius: '20px',
              padding: '16px',
              boxShadow: '0 8px 22px rgba(15, 23, 42, 0.05)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '12px' }}>
              <Building2 size={16} color="#2557ff" />
              <span style={{ fontSize: '14px', fontWeight: 900, color: '#111318' }}>Create a New Boxing Club</span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}>
              <input
                type="text"
                value={clubName}
                onChange={(e) => setClubName(e.target.value)}
                placeholder="Club name (e.g. T. Nagar Fight Club)"
                aria-label="Club name"
                data-testid="input-club-name"
                style={{
                  minHeight: '42px',
                  borderRadius: '12px',
                  border: '1px solid #dce3ee',
                  backgroundColor: '#f8fafc',
                  padding: '0 12px',
                  fontSize: '13px',
                  color: '#111318',
                  outline: 'none',
                }}
              />

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 120px', gap: '8px' }}>
                <input
                  type="text"
                  value={clubArea}
                  onChange={(e) => setClubArea(e.target.value)}
                  placeholder="Area (e.g. T. Nagar)"
                  aria-label="Club area"
                  data-testid="input-club-area"
                  style={{
                    minHeight: '42px',
                    borderRadius: '12px',
                    border: '1px solid #dce3ee',
                    backgroundColor: '#f8fafc',
                    padding: '0 12px',
                    fontSize: '13px',
                    color: '#111318',
                    outline: 'none',
                  }}
                />
                <input
                  type="number"
                  value={clubFee}
                  onChange={(e) => setClubFee(e.target.value)}
                  placeholder="₹/month"
                  aria-label="Monthly fee"
                  data-testid="input-club-fee"
                  style={{
                    minHeight: '42px',
                    borderRadius: '12px',
                    border: '1px solid #dce3ee',
                    backgroundColor: '#f8fafc',
                    padding: '0 12px',
                    fontSize: '13px',
                    color: '#111318',
                    outline: 'none',
                  }}
                />
              </div>

              <input
                type="text"
                value={clubTagline}
                onChange={(e) => setClubTagline(e.target.value)}
                placeholder="Short tagline (e.g. Morning fundamentals & sparring)"
                aria-label="Club tagline"
                data-testid="input-club-tagline"
                style={{
                  minHeight: '42px',
                  borderRadius: '12px',
                  border: '1px solid #dce3ee',
                  backgroundColor: '#f8fafc',
                  padding: '0 12px',
                  fontSize: '13px',
                  color: '#111318',
                  outline: 'none',
                }}
              />

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {SPECIALTY_CHOICES.map((spec) => {
                  const selected = clubSpecialties.includes(spec);
                  return (
                    <button
                      key={spec}
                      type="button"
                      onClick={() => toggleSpecialty(spec)}
                      style={{
                        minHeight: '28px',
                        padding: '3px 10px',
                        borderRadius: '999px',
                        border: selected ? '1px solid #2557ff' : '1px solid #dce3ee',
                        backgroundColor: selected ? '#eef2ff' : '#ffffff',
                        color: selected ? '#2557ff' : '#64748b',
                        fontSize: '11px',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {spec}
                    </button>
                  );
                })}
              </div>

              <button
                type="submit"
                data-testid="submit-create-club-btn"
                style={{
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
                <Plus size={16} /> Publish Club to App
              </button>
            </div>
          </form>

          {/* Existing Clubs + Add Training Video */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {clubs.map((club) => {
              const clubStudents = students.filter((s) => s.clubId === club.id);
              const addingVideoHere = videoClubId === club.id;
              return (
                <div
                  key={club.id}
                  data-testid={`coach-club-item-${club.id}`}
                  style={{
                    backgroundColor: '#ffffff',
                    border: '1px solid #eceff5',
                    borderRadius: '18px',
                    padding: '14px',
                    boxShadow: '0 6px 16px rgba(15, 23, 42, 0.04)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                    <div>
                      <div style={{ fontSize: '15px', fontWeight: 900, color: '#111318' }}>{club.name}</div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                        <MapPin size={11} color="#2557ff" />
                        {club.area} &bull; ₹{club.monthlyFeeInr.toLocaleString('en-IN')}/mo
                      </div>
                    </div>
                    <span
                      style={{
                        backgroundColor: '#eef2ff',
                        color: '#2557ff',
                        borderRadius: '999px',
                        padding: '3px 9px',
                        fontSize: '11px',
                        fontWeight: 800,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {clubStudents.length} students
                    </span>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '10px', paddingTop: '10px', borderTop: '1px solid #f1f5f9' }}>
                    <span style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <Video size={13} color="#2557ff" /> {club.trainingVideos.length} club videos
                    </span>
                    <button
                      type="button"
                      onClick={() => setVideoClubId(addingVideoHere ? null : club.id)}
                      data-testid={`toggle-add-video-${club.id}`}
                      style={{
                        minHeight: '30px',
                        padding: '4px 10px',
                        borderRadius: '999px',
                        border: '1px solid #dce3ee',
                        backgroundColor: addingVideoHere ? '#111318' : '#f8fafc',
                        color: addingVideoHere ? '#ffffff' : '#111318',
                        fontSize: '11px',
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      {addingVideoHere ? 'Cancel' : '+ Add Video'}
                    </button>
                  </div>

                  {addingVideoHere && (
                    <div
                      style={{
                        marginTop: '10px',
                        padding: '10px',
                        backgroundColor: '#f8fafc',
                        borderRadius: '12px',
                        border: '1px solid #e2e8f0',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '8px',
                      }}
                    >
                      <input
                        type="text"
                        value={videoTitle}
                        onChange={(e) => setVideoTitle(e.target.value)}
                        placeholder="Training video title (e.g. Slip & Counter 1-2)"
                        data-testid="input-club-video-title"
                        style={{
                          minHeight: '36px',
                          borderRadius: '9px',
                          border: '1px solid #dce3ee',
                          backgroundColor: '#ffffff',
                          padding: '0 10px',
                          fontSize: '12px',
                          color: '#111318',
                        }}
                      />
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 90px', gap: '6px' }}>
                        <select
                          value={videoCategory}
                          onChange={(e) => setVideoCategory(e.target.value as ClubVideoCategory)}
                          style={{
                            minHeight: '36px',
                            borderRadius: '9px',
                            border: '1px solid #dce3ee',
                            backgroundColor: '#ffffff',
                            padding: '0 8px',
                            fontSize: '12px',
                            color: '#111318',
                          }}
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
                          placeholder="Min"
                          style={{
                            minHeight: '36px',
                            borderRadius: '9px',
                            border: '1px solid #dce3ee',
                            backgroundColor: '#ffffff',
                            padding: '0 8px',
                            fontSize: '12px',
                            color: '#111318',
                          }}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => handlePublishVideo(club.id)}
                        data-testid="submit-club-video-btn"
                        style={{
                          minHeight: '36px',
                          borderRadius: '9px',
                          border: 'none',
                          backgroundColor: '#2557ff',
                          color: '#ffffff',
                          fontSize: '12px',
                          fontWeight: 800,
                          cursor: 'pointer',
                        }}
                      >
                        Publish Video to Club
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* 3. ASSIGN STUDENTS (USER -> STUDENT CONVERSION)                   */}
      {/* ================================================================= */}
      {section === 'students' && (
        <div data-testid="coach-students-section" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {/* Add New Boxer */}
          <form
            onSubmit={handleAddNewUser}
            style={{
              backgroundColor: '#ffffff',
              border: '1px solid #eceff5',
              borderRadius: '18px',
              padding: '14px',
              boxShadow: '0 6px 16px rgba(15, 23, 42, 0.04)',
              display: 'flex',
              gap: '8px',
            }}
          >
            <input
              type="text"
              value={newUserName}
              onChange={(e) => setNewUserName(e.target.value)}
              placeholder="Add boxer name..."
              aria-label="New boxer name"
              style={{
                flex: 1,
                minHeight: '38px',
                borderRadius: '10px',
                border: '1px solid #dce3ee',
                backgroundColor: '#f8fafc',
                padding: '0 10px',
                fontSize: '12px',
                color: '#111318',
              }}
            />
            <input
              type="text"
              value={newUserArea}
              onChange={(e) => setNewUserArea(e.target.value)}
              placeholder="Area"
              aria-label="New boxer area"
              style={{
                width: '92px',
                minHeight: '38px',
                borderRadius: '10px',
                border: '1px solid #dce3ee',
                backgroundColor: '#f8fafc',
                padding: '0 8px',
                fontSize: '12px',
                color: '#111318',
              }}
            />
            <button
              type="submit"
              style={{
                minHeight: '38px',
                padding: '0 12px',
                borderRadius: '10px',
                border: 'none',
                backgroundColor: '#111318',
                color: '#ffffff',
                fontSize: '12px',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              Add
            </button>
          </form>

          {/* Unassigned Users (Ready to Assign -> Student) */}
          <section
            style={{
              backgroundColor: '#ffffff',
              border: '1px solid #eceff5',
              borderRadius: '20px',
              padding: '16px',
              boxShadow: '0 8px 22px rgba(15, 23, 42, 0.04)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <span style={{ fontSize: '13px', fontWeight: 900, color: '#111318' }}>
                End Users (Not in a Club)
              </span>
              <span style={{ fontSize: '11px', fontWeight: 800, color: '#64748b' }}>
                {unassignedUsers.length} users
              </span>
            </div>

            {unassignedUsers.length === 0 ? (
              <p style={{ margin: 0, fontSize: '12px', color: '#64748b' }}>
                All users are currently assigned to clubs as students.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {unassignedUsers.map((user) => (
                  <div
                    key={user.id}
                    data-testid={`unassigned-user-${user.id}`}
                    style={{
                      backgroundColor: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      borderRadius: '14px',
                      padding: '10px 12px',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <div>
                        <span style={{ fontSize: '13px', fontWeight: 800, color: '#111318' }}>
                          {user.name} {user.isCurrentDeviceUser ? '(You)' : ''}
                        </span>
                        <div style={{ fontSize: '11px', color: '#64748b' }}>
                          {user.area} &bull; Role: <strong>USER</strong>
                        </div>
                      </div>
                      <span style={{ fontSize: '11px', fontWeight: 800, color: '#2557ff' }}>
                        {user.weeklyMinutes}m / wk
                      </span>
                    </div>

                    <div style={{ display: 'flex', gap: '6px' }}>
                      <select
                        value={assignClubMap[user.id] ?? clubs[0]?.id ?? ''}
                        onChange={(e) =>
                          setAssignClubMap((prev) => ({ ...prev, [user.id]: e.target.value }))
                        }
                        aria-label={`Select club for ${user.name}`}
                        style={{
                          flex: 1,
                          minHeight: '34px',
                          borderRadius: '9px',
                          border: '1px solid #dce3ee',
                          backgroundColor: '#ffffff',
                          padding: '0 8px',
                          fontSize: '12px',
                          color: '#111318',
                        }}
                      >
                        {clubs.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => handleAssignUser(user)}
                        data-testid={`assign-user-btn-${user.id}`}
                        style={{
                          minHeight: '34px',
                          padding: '0 12px',
                          borderRadius: '9px',
                          border: 'none',
                          backgroundColor: '#2557ff',
                          color: '#ffffff',
                          fontSize: '11px',
                          fontWeight: 800,
                          cursor: 'pointer',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        Assign Student
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Enrolled Students */}
          <section
            style={{
              backgroundColor: '#ffffff',
              border: '1px solid #eceff5',
              borderRadius: '20px',
              padding: '16px',
              boxShadow: '0 8px 22px rgba(15, 23, 42, 0.04)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <span style={{ fontSize: '13px', fontWeight: 900, color: '#111318' }}>
                Club Students ({students.length})
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {students.map((st) => (
                <div
                  key={st.id}
                  data-testid={`enrolled-student-${st.id}`}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '10px',
                    backgroundColor: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    borderRadius: '14px',
                    padding: '10px 12px',
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ fontSize: '13px', fontWeight: 800, color: '#111318' }}>
                        {st.name} {st.isCurrentDeviceUser ? '(You)' : ''}
                      </span>
                      <span
                        style={{
                          fontSize: '9px',
                          fontWeight: 800,
                          padding: '1px 6px',
                          borderRadius: '999px',
                          backgroundColor: '#dcfce7',
                          color: '#15803d',
                        }}
                      >
                        STUDENT
                      </span>
                    </div>
                    <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                      {clubNameById(st.clubId)}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleUnassignStudent(st)}
                    data-testid={`unassign-student-btn-${st.id}`}
                    style={{
                      minHeight: '32px',
                      padding: '4px 9px',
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
                      flexShrink: 0,
                    }}
                  >
                    <UserMinus size={12} /> Remove
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* ================================================================= */}
      {/* 4. MONITOR STUDENTS (+ Optional BigQuery Analytics)               */}
      {/* ================================================================= */}
      {section === 'monitor' && (
        <div data-testid="coach-monitor-section" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {/* Club Filter Chips */}
          <div style={{ display: 'flex', gap: '6px', overflowX: 'auto', paddingBottom: '4px' }}>
            <button
              type="button"
              onClick={() => setMonitorClubFilter('all')}
              style={{
                minHeight: '30px',
                padding: '4px 12px',
                borderRadius: '999px',
                border: 'none',
                backgroundColor: monitorClubFilter === 'all' ? '#111318' : '#ffffff',
                color: monitorClubFilter === 'all' ? '#ffffff' : '#64748b',
                fontSize: '11px',
                fontWeight: 800,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              All Clubs ({students.length})
            </button>
            {clubs.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setMonitorClubFilter(c.id)}
                style={{
                  minHeight: '30px',
                  padding: '4px 12px',
                  borderRadius: '999px',
                  border: 'none',
                  backgroundColor: monitorClubFilter === c.id ? '#111318' : '#ffffff',
                  color: monitorClubFilter === c.id ? '#ffffff' : '#64748b',
                  fontSize: '11px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                {c.name}
              </button>
            ))}
          </div>

          {/* Student Monitor Cards */}
          {monitoredStudents.map((st) => {
            const needsAttention = st.latestScore < 72 || st.weeklyMinutes < 20;
            const isEditing = editingDrillBoxerId === st.id;
            return (
              <div
                key={st.id}
                data-testid={`monitor-student-${st.id}`}
                style={{
                  backgroundColor: '#ffffff',
                  border: '1px solid #eceff5',
                  borderRadius: '18px',
                  padding: '14px',
                  boxShadow: '0 6px 18px rgba(15, 23, 42, 0.04)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px', marginBottom: '10px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                    <div
                      style={{
                        width: '40px',
                        height: '40px',
                        borderRadius: '50%',
                        backgroundColor: '#eef2ff',
                        border: '2px solid #2557ff',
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
                      <div style={{ fontSize: '14px', fontWeight: 900, color: '#111318' }}>
                        {st.name} {st.isCurrentDeviceUser ? '(You)' : ''}
                      </div>
                      <div style={{ fontSize: '11px', color: '#64748b' }}>
                        {clubNameById(st.clubId)} &bull; {st.level}
                      </div>
                    </div>
                  </div>

                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <div style={{ fontSize: '18px', fontWeight: 900, color: '#2557ff', lineHeight: 1 }}>
                      {st.latestScore}
                    </div>
                    <span
                      style={{
                        display: 'inline-block',
                        marginTop: '3px',
                        fontSize: '9px',
                        fontWeight: 800,
                        padding: '2px 7px',
                        borderRadius: '999px',
                        backgroundColor: needsAttention ? '#fef3c7' : '#dcfce7',
                        color: needsAttention ? '#b45309' : '#15803d',
                      }}
                    >
                      {needsAttention ? 'NEEDS FOCUS' : 'ON TRACK'}
                    </span>
                  </div>
                </div>

                {/* Live Telemetry Row */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px', marginBottom: '10px' }}>
                  <div style={{ backgroundColor: '#f8fafc', borderRadius: '10px', padding: '7px 8px' }}>
                    <div style={{ fontSize: '10px', color: '#8a94a6', fontWeight: 700 }}>Streak</div>
                    <div style={{ fontSize: '13px', fontWeight: 900, color: '#111318', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                      <Zap size={12} color="#2557ff" fill="#2557ff" /> {st.streakDays}d
                    </div>
                  </div>
                  <div style={{ backgroundColor: '#f8fafc', borderRadius: '10px', padding: '7px 8px' }}>
                    <div style={{ fontSize: '10px', color: '#8a94a6', fontWeight: 700 }}>This Week</div>
                    <div style={{ fontSize: '13px', fontWeight: 900, color: '#111318' }}>{st.weeklyMinutes} min</div>
                  </div>
                  <div style={{ backgroundColor: '#f8fafc', borderRadius: '10px', padding: '7px 8px' }}>
                    <div style={{ fontSize: '10px', color: '#8a94a6', fontWeight: 700 }}>Latest</div>
                    <div style={{ fontSize: '11px', fontWeight: 800, color: '#111318', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {st.lastTrainedTitle}
                    </div>
                  </div>
                </div>

                {/* Assigned Drill Row */}
                {isEditing ? (
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <input
                      type="text"
                      value={drillDraft}
                      onChange={(e) => setDrillDraft(e.target.value)}
                      placeholder="Assign focus drill..."
                      style={{
                        flex: 1,
                        minHeight: '34px',
                        borderRadius: '9px',
                        border: '1px solid #2557ff',
                        padding: '0 9px',
                        fontSize: '12px',
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => handleSaveDrill(st.id)}
                      style={{
                        minHeight: '34px',
                        padding: '0 12px',
                        borderRadius: '9px',
                        border: 'none',
                        backgroundColor: '#2557ff',
                        color: '#ffffff',
                        fontSize: '11px',
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      Save
                    </button>
                  </div>
                ) : (
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '8px',
                      backgroundColor: '#eef2ff',
                      borderRadius: '10px',
                      padding: '7px 10px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
                      <Sparkles size={13} color="#2557ff" style={{ flexShrink: 0 }} />
                      <span style={{ fontSize: '11px', fontWeight: 700, color: '#1e3a8a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        Focus: {st.assignedDrill || 'None assigned'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingDrillBoxerId(st.id);
                        setDrillDraft(st.assignedDrill);
                      }}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: '#2557ff',
                        fontSize: '11px',
                        fontWeight: 800,
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      Edit
                    </button>
                  </div>
                )}
              </div>
            );
          })}

          {/* Toggle for Gemini / BigQuery Ask Your Data Coach Analytics */}
          <button
            type="button"
            onClick={() => setShowBigQueryHQ((v) => !v)}
            data-testid="toggle-bigquery-analytics-btn"
            style={{
              minHeight: '44px',
              borderRadius: '14px',
              border: '1px solid #dce3ee',
              backgroundColor: '#ffffff',
              color: '#111318',
              fontSize: '12px',
              fontWeight: 800,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
            }}
          >
            <BarChart3 size={15} color="#2557ff" />
            {showBigQueryHQ ? 'Hide BigQuery Ask-Your-Data Analytics' : 'Open BigQuery Ask-Your-Data Analytics'}
          </button>

          {showBigQueryHQ && (
            <div style={{ borderRadius: '18px', overflow: 'hidden', backgroundColor: '#0a0a0c' }}>
              <CoachViewScreen />
            </div>
          )}
        </div>
      )}
    </div>
  );
};
