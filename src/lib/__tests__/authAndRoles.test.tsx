import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { App } from '../../App';
import { AuthGateScreen } from '../../components/AuthGateScreen';
import { ConsentPromptModal } from '../../components/ConsentPromptModal';
import { ClubsScreen } from '../../screens/ClubsScreen';
import { CoachPortalScreen } from '../../screens/CoachPortalScreen';
import { CoachViewScreen } from '../../screens/CoachViewScreen';
import { AdminScreen } from '../../screens/AdminScreen';
import { HomeScreen } from '../../screens/HomeScreen';
import { ProfileScreen } from '../../screens/ProfileScreen';
import { ProgressScreen } from '../../screens/ProgressScreen';
import { RoundSummaryScreen } from '../../screens/RoundSummaryScreen';
import {
  BOXING_CLUBS,
  LIMITLESS_BOXING_CLUB_ID,
} from '../../data/clubs';
import {
  FirestoreAdminDoc,
  FirestoreClubDoc,
  FirestoreClubMemberDoc,
  FirestoreInviteDoc,
  FirestoreUserDoc,
  StoreAuthorizationError,
  addClubVideoAsCoach,
  canJoinAnotherClub,
  createCoachClubForUser,
  createMemoryStoreBackend,
  deleteClubVideoAsCoach,
  deleteUserAccountData,
  disableClub,
  enableClub,
  getConsentedStudentMonitorRows,
  getYouTubeEmbedUrl,
  inviteStudentByEmailAsCoach,
  joinClubAsUser,
  recordConsentedSessionSummary,
  removeStudentFromClubAsCoach,
  setCoachShareConsent,
  syncUserOnSignIn,
  updateClubVideoAsCoach,
  updateOwnedClub,
  validateCoachVideoUrl,
} from '../firestoreStore';
import {
  canCreateClub,
  canCreateClubInvite,
  canCreateClubMember,
  canDeleteClubInvite,
  canDeleteClubMember,
  canReadAdminDoc,
  canReadClub,
  canReadUserDoc,
  canReadUserSession,
  canUpdateClubInvite,
  canUpdateClubMember,
  canWriteAdminDoc,
  canWriteClub,
  canWriteClubVideoOrInvite,
  canWriteUserDoc,
  isRoundOneAdmin,
} from '../rulesLogic';

const FORBIDDEN_SAMPLE_TEXT = [
  'Rajith',
  'Karthik',
  'Arun',
  'Rohan',
  'Madras Boxing Club',
  'Marina Warriors',
  'Adyar Fight Lab',
  'Anna Nagar Punchers',
  'Velachery Ring Academy',
  'SAMPLE',
  'COACH RBAC',
  'Avg Score 82/100',
  'Top Performing Students',
];

const noop = () => undefined;

describe('Part 1: Zero sample data / invented names / public toggles anywhere', () => {
  it('contains only Limitless Boxing in BOXING_CLUBS and zero forbidden sample text across screens', () => {
    expect(BOXING_CLUBS.map((c) => c.id)).toEqual([LIMITLESS_BOXING_CLUB_ID]);

    const boxer: FirestoreUserDoc = {
      uid: 'u1',
      name: 'Meera Nair',
      email: 'meera@example.com',
      role: 'boxer',
      clubIds: [],
      primaryClubId: null,
      coachShareConsent: null,
      createdAt: '2026-12-10T00:00:00.000Z',
    };
    const coach: FirestoreUserDoc = {
      uid: 'c1',
      name: 'Sanmitra',
      email: 'sanmitra@example.com',
      role: 'coach',
      clubIds: [LIMITLESS_BOXING_CLUB_ID],
      primaryClubId: LIMITLESS_BOXING_CLUB_ID,
      coachShareConsent: null,
      createdAt: '2026-12-10T00:00:00.000Z',
    };

    const renderedViews = [
      renderToStaticMarkup(<AuthGateScreen onGoogleSignIn={async () => undefined} healthAccepted={false} onAcceptHealth={noop} />),
      renderToStaticMarkup(<HomeScreen userName="" onStartTraining={noop} onOpenClubs={noop} onOpenLiveBox={noop} />),
      renderToStaticMarkup(<ClubsScreen membership={null} onMembershipChange={noop} />),
      renderToStaticMarkup(<ProgressScreen />),
      renderToStaticMarkup(<CoachViewScreen />),
      renderToStaticMarkup(<RoundSummaryScreen review={null} onStartNextRound={noop} onViewProgress={noop} />),
      renderToStaticMarkup(<CoachPortalScreen role="coach" section="club" coachUser={coach} onChangeSection={noop} />),
      renderToStaticMarkup(<App initialUser={boxer} storeBackend={createMemoryStoreBackend()} />),
    ];

    for (const html of renderedViews) {
      for (const forbidden of FORBIDDEN_SAMPLE_TEXT) {
        expect(html).not.toContain(forbidden);
      }
    }
  });
});

describe('Part 2 & 3: Auth gate, first-name greeting, Limitless Boxing only, no public switches', () => {
  it('shows Google sign-in screen when signed out, first name when signed in, and hides switches', () => {
    const signedOutHtml = renderToStaticMarkup(<App initialUser={null} />);
    expect(signedOutHtml).toContain('RoundOne AI');
    expect(signedOutHtml).toContain('Continue with Google');
    expect(signedOutHtml).toContain('data-testid="health-disclaimer-card"');

    const boxer: FirestoreUserDoc = {
      uid: 'u-alex',
      name: 'Alex Kumar',
      email: 'alex@example.com',
      role: 'boxer',
      clubIds: [],
      primaryClubId: null,
      coachShareConsent: null,
      createdAt: '2026-12-10T00:00:00.000Z',
    };
    const signedInHtml = renderToStaticMarkup(
      <App initialUser={boxer} storeBackend={createMemoryStoreBackend()} />,
    );
    expect(signedInHtml).toContain('Hi Alex!');
    expect(signedInHtml).toContain('Limitless Boxing');
    expect(signedInHtml).not.toContain('data-testid="account-division-switcher"');
    expect(signedInHtml).not.toContain('data-testid="subscription-toggle"');
  });

  it('Profile renders editable name, preferences, consent, create club card, sign out, and delete account', () => {
    const boxer: FirestoreUserDoc = {
      uid: 'u-alex',
      name: 'Alex',
      email: 'alex@example.com',
      role: 'boxer',
      clubIds: [],
      primaryClubId: null,
      coachShareConsent: null,
      createdAt: '2026-12-10T00:00:00.000Z',
    };
    const profileHtml = renderToStaticMarkup(
      <ProfileScreen
        user={boxer}
        language="en"
        voiceCoach="female"
        gearMode="bare"
        stance="orthodox"
        onChangeName={noop}
        onChangeVoiceCoach={noop}
        onChangeGearMode={noop}
        onToggleLanguage={noop}
        onChangeStance={noop}
        onChangeConsent={noop}
        onCreateClub={async () => undefined}
        onSignOut={async () => undefined}
        onDeleteAccount={async () => undefined}
      />,
    );
    expect(profileHtml).toContain('data-testid="profile-name-input"');
    expect(profileHtml).toContain('Are you a coach? Create your club.');
    expect(profileHtml).toContain('data-testid="sign-out-btn"');
    expect(profileHtml).toContain('data-testid="delete-account-btn"');
  });
});

describe('Part 4: Roles — Create your club & Limitless Boxing owner emails', () => {
  it('turns a boxer into a coach with one owned club via Create your club', async () => {
    const backend = createMemoryStoreBackend();
    const boxer = await syncUserOnSignIn(
      { uid: 'u-1', email: 'boxer@example.com', displayName: 'Devika Menon' },
      backend,
      ['sanmitra@example.com'],
    );
    expect(boxer.role).toBe('boxer');
    expect(boxer.clubIds).toEqual([]);

    const { user: updatedCoach, club } = await createCoachClubForUser(
      boxer,
      {
        name: 'Marina Fight Studio',
        area: 'Adyar',
        openHours: '6:00 AM – 8:30 PM',
        monthlyFeeInr: 2000,
        tagline: 'Technical boxing & padwork',
      },
      backend,
    );

    expect(updatedCoach.role).toBe('coach');
    expect(updatedCoach.clubIds).toContain(club.id);
    expect(club.ownerUid).toBe('u-1');
    expect(club.ownerEmails).toContain('boxer@example.com');
  });

  it('grants coach role for Limitless Boxing on first sign-in for VITE_LIMITLESS_OWNER_EMAILS', async () => {
    const backend = createMemoryStoreBackend();
    const owner = await syncUserOnSignIn(
      { uid: 'u-sanmitra', email: 'Sanmitra@Example.com', displayName: 'Sanmitra' },
      backend,
      ['sanmitra@example.com', 'bhuvanesh@example.com'],
    );
    expect(owner.role).toBe('coach');
    expect(owner.clubIds).toContain(LIMITLESS_BOXING_CLUB_ID);
  });
});

describe('Part 5 & 6: Coach video CRUD, invites, ownership enforcement, consent & Monitor', () => {
  it('validates YouTube/Drive URLs and allows coach to add/edit/delete videos while rejecting invalid URLs', async () => {
    expect(validateCoachVideoUrl('https://evil.com/video.mp4').valid).toBe(false);
    expect(validateCoachVideoUrl('http://youtube.com/watch?v=dQw4w9WgXcQ').valid).toBe(false);
    expect(validateCoachVideoUrl('not-a-url').valid).toBe(false);
    expect(validateCoachVideoUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ').valid).toBe(true);
    expect(validateCoachVideoUrl('https://drive.google.com/file/d/abc123/view').valid).toBe(true);
    expect(getYouTubeEmbedUrl('https://youtu.be/dQw4w9WgXcQ')).toBe(
      'https://www.youtube.com/embed/dQw4w9WgXcQ',
    );

    const backend = createMemoryStoreBackend();
    const coach = await syncUserOnSignIn(
      { uid: 'c-1', email: 'coach@example.com', displayName: 'Coach' },
      backend,
      [],
    );
    const { user: coachUser, club } = await createCoachClubForUser(
      coach,
      {
        name: 'North Gym',
        area: 'Kilpauk',
        openHours: '6 AM – 9 PM',
        monthlyFeeInr: 1500,
        tagline: 'Box clean',
      },
      backend,
    );

    await expect(
      addClubVideoAsCoach(
        coachUser,
        club.id,
        {
          title: 'Bad Link',
          url: 'https://randomsite.example/bad',
          level: 'Beginner',
          category: 'Technique',
          durationMin: 5,
        },
        backend,
      ),
    ).rejects.toThrow();

    const added = await addClubVideoAsCoach(
      coachUser,
      club.id,
      {
        title: 'Jab Timing',
        url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        level: 'Beginner',
        category: 'Technique',
        durationMin: 6,
      },
      backend,
    );
    expect((await backend.listClubVideos(club.id))).toHaveLength(1);

    const edited = await updateClubVideoAsCoach(
      coachUser,
      club.id,
      added.id,
      {
        title: 'Jab & Cross Timing',
        url: 'https://drive.google.com/file/d/xyz999/view',
        level: 'Intermediate',
        category: 'Defense',
        durationMin: 8,
      },
      backend,
    );
    expect(edited.title).toBe('Jab & Cross Timing');
    expect(edited.sourceType).toBe('drive');

    await deleteClubVideoAsCoach(coachUser, club.id, added.id, backend);
    expect((await backend.listClubVideos(club.id))).toHaveLength(0);

    // Ownership enforcement: another coach CANNOT edit or add videos to this club
    const otherCoach = await syncUserOnSignIn(
      { uid: 'c-other', email: 'other@example.com', displayName: 'Other' },
      backend,
      [],
    );
    const { user: otherCoachUser } = await createCoachClubForUser(
      otherCoach,
      {
        name: 'Other Gym',
        area: 'Guindy',
        openHours: '7 AM – 8 PM',
        monthlyFeeInr: 1400,
        tagline: 'Other',
      },
      backend,
    );

    await expect(
      updateOwnedClub(otherCoachUser, club.id, { name: 'Hijacked' }, backend),
    ).rejects.toThrow(StoreAuthorizationError);

    await expect(
      addClubVideoAsCoach(
        otherCoachUser,
        club.id,
        {
          title: 'Unauth',
          url: 'https://youtu.be/dQw4w9WgXcQ',
          level: 'Beginner',
          category: 'Technique',
          durationMin: 5,
        },
        backend,
      ),
    ).rejects.toThrow(StoreAuthorizationError);
  });

  it('invites student by email (auto-joins on sign-in), removes membership only, and Monitor shows only consenting students', async () => {
    const backend = createMemoryStoreBackend();
    const owner = await syncUserOnSignIn(
      { uid: 'c-own', email: 'owner@example.com', displayName: 'Owner' },
      backend,
      ['owner@example.com'],
    );

    // Invite two students by email
    await inviteStudentByEmailAsCoach(owner, LIMITLESS_BOXING_CLUB_ID, 'yes@example.com', backend);
    await inviteStudentByEmailAsCoach(owner, LIMITLESS_BOXING_CLUB_ID, 'no@example.com', backend);

    // Both sign in -> auto-joined to Limitless Boxing
    let yesStudent = await syncUserOnSignIn(
      { uid: 's-yes', email: 'yes@example.com', displayName: 'Yes Student' },
      backend,
      ['owner@example.com'],
    );
    let noStudent = await syncUserOnSignIn(
      { uid: 's-no', email: 'no@example.com', displayName: 'No Student' },
      backend,
      ['owner@example.com'],
    );
    expect(yesStudent.clubIds).toContain(LIMITLESS_BOXING_CLUB_ID);
    expect(noStudent.clubIds).toContain(LIMITLESS_BOXING_CLUB_ID);

    // One consents, one declines
    yesStudent = await setCoachShareConsent(yesStudent, true, backend);
    noStudent = await setCoachShareConsent(noStudent, false, backend);

    // Both finish a session; ONLY consenting student writes summary to Firestore
    const writtenYes = await recordConsentedSessionSummary(
      yesStudent,
      {
        date: '2026-12-12',
        finishedAt: '2026-12-12T10:00:00.000Z',
        programId: 'boxing-foundations',
        programName: 'Boxing Foundations',
        sessionNumber: 1,
        minutes: 13,
        cameraScoreSummary: { avgScore: 88, punches: 42 },
        skipReasons: [
          {
            reason: 'pain_or_discomfort',
            segmentId: 'round-2',
            timestamp: '2026-12-12T09:55:00.000Z',
          },
        ],
      },
      backend,
    );
    const writtenNo = await recordConsentedSessionSummary(
      noStudent,
      {
        date: '2026-12-12',
        finishedAt: '2026-12-12T10:05:00.000Z',
        programId: 'boxing-foundations',
        programName: 'Boxing Foundations',
        sessionNumber: 1,
        minutes: 13,
        cameraScoreSummary: { avgScore: 70, punches: 20 },
        skipReasons: [],
      },
      backend,
    );
    expect(writtenYes).not.toBeNull();
    expect(writtenNo).toBeNull();

    // Monitor shows ONLY consenting student, and highlights Pain or discomfort
    const monitorRows = await getConsentedStudentMonitorRows(
      owner,
      LIMITLESS_BOXING_CLUB_ID,
      backend,
    );
    expect(monitorRows).toHaveLength(1);
    expect(monitorRows[0].uid).toBe('s-yes');
    expect(monitorRows[0].latestJabCrossScore).toBe(88);

    const monitorHtml = renderToStaticMarkup(
      <CoachPortalScreen
        role="coach"
        section="monitor"
        coachUser={owner}
        initialClubs={[(await backend.getClub(LIMITLESS_BOXING_CLUB_ID))!]}
        initialMembers={monitorRows}
        onChangeSection={noop}
      />,
    );
    expect(monitorHtml).toContain('Yes Student');
    expect(monitorHtml).not.toContain('No Student');
    expect(monitorHtml).toContain('data-testid="monitor-pain-highlight"');
    expect(monitorHtml).toContain('Pain or discomfort');

    // Remove student removes club membership ONLY, NOT their user account
    await removeStudentFromClubAsCoach(
      owner,
      LIMITLESS_BOXING_CLUB_ID,
      { uid: 's-yes', email: 'yes@example.com' },
      backend,
    );
    expect(await backend.getClubMember(LIMITLESS_BOXING_CLUB_ID, 's-yes')).toBeNull();
    expect(await backend.getUser('s-yes')).not.toBeNull();

    // Consent prompt renders required question
    const consentHtml = renderToStaticMarkup(
      <ConsentPromptModal open clubName="Limitless Boxing" onAnswer={noop} />,
    );
    expect(consentHtml).toContain(
      'Share your training summary (sessions, scores, skip reasons) with your club coach?',
    );
  });
});

describe('Delete my account & Firestore security rules predicates', () => {
  it('deletes user Firestore doc, sessions, and club memberships on Delete my account', async () => {
    const backend = createMemoryStoreBackend();
    let user = await syncUserOnSignIn(
      { uid: 'u-del', email: 'del@example.com', displayName: 'Del User' },
      backend,
      [],
    );
    user = await setCoachShareConsent(user, true, backend);
    user = { ...user, clubIds: [LIMITLESS_BOXING_CLUB_ID], primaryClubId: LIMITLESS_BOXING_CLUB_ID };
    await backend.setUser(user);
    await backend.setClubMember(LIMITLESS_BOXING_CLUB_ID, {
      uid: user.uid,
      clubId: LIMITLESS_BOXING_CLUB_ID,
      name: 'Del User',
      email: 'del@example.com',
      coachShareConsent: true,
      sessionsCompleted: 1,
      lastSessionDate: '2026-12-12',
      programProgressSummary: '1/6',
      latestJabCrossScore: 80,
      skipReasons: [],
      joinedAt: '2026-12-12T00:00:00.000Z',
    });
    await recordConsentedSessionSummary(
      user,
      {
        date: '2026-12-12',
        finishedAt: '2026-12-12T10:00:00.000Z',
        programId: 'boxing-foundations',
        programName: 'Boxing Foundations',
        sessionNumber: 1,
        minutes: 13,
        cameraScoreSummary: null,
        skipReasons: [],
      },
      backend,
    );

    expect(await backend.getUser('u-del')).not.toBeNull();
    expect(await backend.listUserSessions('u-del')).toHaveLength(1);

    await deleteUserAccountData(user, backend);

    expect(await backend.getUser('u-del')).toBeNull();
    expect(await backend.listUserSessions('u-del')).toHaveLength(0);
    expect(await backend.getClubMember(LIMITLESS_BOXING_CLUB_ID, 'u-del')).toBeNull();
  });

  it('enforces Firestore security rule predicates for users, sessions, Limitless Boxing, and private clubs', () => {
    const limitlessClub: FirestoreClubDoc = {
      id: LIMITLESS_BOXING_CLUB_ID,
      name: 'Limitless Boxing',
      area: 'Anna Nagar West',
      city: 'Chennai',
      openHours: '7 AM - 9:30 PM',
      monthlyFeeInr: 1750,
      tagline: 'Boxing',
      about: 'Boxing',
      ownerUid: 'coach-1',
      ownerEmails: ['sanmitra@example.com'],
      coaches: [],
      createdAt: '2026-12-01T00:00:00.000Z',
    };
    const privateClub: FirestoreClubDoc = {
      ...limitlessClub,
      id: 'club-private-1',
      name: 'Private Gym',
      ownerUid: 'coach-2',
      ownerEmails: ['othercoach@example.com'],
    };

    const studentUser: FirestoreUserDoc = {
      uid: 'stud-1',
      name: 'Student',
      email: 'stud@example.com',
      role: 'boxer',
      clubIds: [LIMITLESS_BOXING_CLUB_ID],
      primaryClubId: LIMITLESS_BOXING_CLUB_ID,
      coachShareConsent: false,
      createdAt: '2026-12-12T00:00:00.000Z',
    };
    const session = {
      id: 'sess-1',
      uid: 'stud-1',
      clubId: LIMITLESS_BOXING_CLUB_ID,
      date: '2026-12-12',
      finishedAt: '2026-12-12T10:00:00.000Z',
      programId: 'boxing-foundations',
      programName: 'Boxing Foundations',
      sessionNumber: 1,
      minutes: 13,
      cameraScoreSummary: null,
      skipReasons: [],
    };

    // User can read/write only their own users/{uid}
    expect(canReadUserDoc({ uid: 'stud-1' }, 'stud-1')).toBe(true);
    expect(canReadUserDoc({ uid: 'coach-1' }, 'stud-1')).toBe(false);
    expect(canWriteUserDoc({ uid: 'stud-1' }, 'stud-1')).toBe(true);
    expect(canWriteUserDoc({ uid: 'coach-1' }, 'stud-1')).toBe(false);

    // Coach cannot read non-consenting student's session, CAN read when consented
    expect(
      canReadUserSession({ uid: 'coach-1', email: 'sanmitra@example.com' }, studentUser, session, limitlessClub),
    ).toBe(false);
    expect(
      canReadUserSession(
        { uid: 'coach-1', email: 'sanmitra@example.com' },
        { ...studentUser, coachShareConsent: true },
        session,
        limitlessClub,
      ),
    ).toBe(true);

    // Unrelated coach cannot read even if consented
    expect(
      canReadUserSession(
        { uid: 'coach-2', email: 'othercoach@example.com' },
        { ...studentUser, coachShareConsent: true },
        session,
        limitlessClub,
      ),
    ).toBe(false);

    // Anyone signed in can read Limitless Boxing; private club only by members/owner
    expect(canReadClub({ uid: 'random-user' }, limitlessClub, [], [])).toBe(true);
    expect(canReadClub(null, limitlessClub, [], [])).toBe(false);
    expect(canReadClub({ uid: 'random-user' }, privateClub, [], [])).toBe(false);
    const member: FirestoreClubMemberDoc = {
      uid: 'random-user',
      clubId: privateClub.id,
      name: 'Member',
      email: 'm@example.com',
      coachShareConsent: false,
      sessionsCompleted: 0,
      lastSessionDate: null,
      programProgressSummary: '0/6',
      latestJabCrossScore: null,
      skipReasons: [],
      joinedAt: '2026-12-12T00:00:00.000Z',
    };
    expect(canReadClub({ uid: 'random-user' }, privateClub, [member], [])).toBe(true);

    // Only owner coach can write club, videos, and invites
    expect(canWriteClub({ uid: 'random-user' }, limitlessClub)).toBe(false);
    expect(canWriteClub({ uid: 'coach-1', email: 'sanmitra@example.com' }, limitlessClub)).toBe(true);
    expect(canWriteClubVideoOrInvite({ uid: 'coach-1' }, privateClub)).toBe(false);
    expect(canWriteClubVideoOrInvite({ uid: 'coach-2' }, privateClub)).toBe(true);
  });

  it('restricts limitless-boxing creation to hardcoded rule owner emails and blocks self-adding via members or invites', () => {
    const hardcodedLimitlessOwners = ['sanmitra@example.com', 'bhuvanesh@example.com'];

    // Creating 'limitless-boxing': ONLY allowed for emails in the rules allowlist, NEVER from request data
    expect(
      canCreateClub(
        null,
        LIMITLESS_BOXING_CLUB_ID,
        { ownerUid: 'attacker', ownerEmails: ['attacker@example.com'] },
        hardcodedLimitlessOwners,
      ),
    ).toBe(false);

    // Even when the user sets ownerUid == their uid AND puts their email in ownerEmails, creation is denied
    expect(
      canCreateClub(
        { uid: 'attacker', email: 'attacker@example.com' },
        LIMITLESS_BOXING_CLUB_ID,
        { ownerUid: 'attacker', ownerEmails: ['attacker@example.com'] },
        hardcodedLimitlessOwners,
      ),
    ).toBe(false);

    // When the rules allowlist is empty, nobody can create 'limitless-boxing'
    expect(
      canCreateClub(
        { uid: 'coach-1', email: 'sanmitra@example.com' },
        LIMITLESS_BOXING_CLUB_ID,
        { ownerUid: 'coach-1', ownerEmails: ['sanmitra@example.com'] },
        [],
      ),
    ).toBe(false);

    // Allowed for an email written directly in the rules allowlist (case-insensitive), regardless of request data
    expect(
      canCreateClub(
        { uid: 'coach-1', email: 'Sanmitra@Example.com' },
        LIMITLESS_BOXING_CLUB_ID,
        { ownerUid: 'someone-else', ownerEmails: [] },
        hardcodedLimitlessOwners,
      ),
    ).toBe(true);

    // Creating any other club: allowed ONLY when ownerUid == request.auth.uid and clubId != 'limitless-boxing'
    expect(
      canCreateClub(
        { uid: 'u-coach', email: 'newcoach@example.com' },
        'club-marina-1234',
        { ownerUid: 'u-coach', ownerEmails: ['newcoach@example.com'] },
        hardcodedLimitlessOwners,
      ),
    ).toBe(true);
    expect(
      canCreateClub(
        { uid: 'u-coach', email: 'sanmitra@example.com' },
        'club-marina-1234',
        { ownerUid: 'other-uid', ownerEmails: ['sanmitra@example.com'] },
        hardcodedLimitlessOwners,
      ),
    ).toBe(false);
    expect(
      canCreateClub(
        null,
        'club-marina-1234',
        { ownerUid: 'u-coach', ownerEmails: [] },
        hardcodedLimitlessOwners,
      ),
    ).toBe(false);

    const privateClub: FirestoreClubDoc = {
      id: 'club-private-1',
      name: 'Private Gym',
      area: 'Adyar',
      city: 'Chennai',
      openHours: '6 AM - 9 PM',
      monthlyFeeInr: 1800,
      tagline: 'Boxing',
      about: 'Boxing',
      ownerUid: 'coach-2',
      ownerEmails: ['owner@private.com'],
      coaches: [],
      createdAt: '2026-12-01T00:00:00.000Z',
    };

    const ownerAuth = { uid: 'coach-2', email: 'owner@private.com' };
    const attackerAuth = { uid: 'u-atk', email: 'attacker@example.com' };
    const invitedAuth = { uid: 'u-inv', email: 'student@example.com' };

    const ownerCreatedInvite: FirestoreInviteDoc = {
      id: 'student@example.com',
      clubId: privateClub.id,
      email: 'student@example.com',
      invitedByUid: 'coach-2',
      status: 'pending',
      createdAt: '2026-12-12T00:00:00.000Z',
    };

    // Invites: non-owner CANNOT create or delete invites (even for their own email)
    expect(canCreateClubInvite(ownerAuth, privateClub)).toBe(true);
    expect(canCreateClubInvite(attackerAuth, privateClub)).toBe(false);
    expect(canCreateClubInvite(invitedAuth, privateClub)).toBe(false);
    expect(canDeleteClubInvite(ownerAuth, privateClub)).toBe(true);
    expect(canDeleteClubInvite(attackerAuth, privateClub)).toBe(false);
    expect(canDeleteClubInvite(invitedAuth, privateClub)).toBe(false);

    // Invites: non-owner CANNOT update a non-existent invite or hijack another user's invite
    expect(
      canUpdateClubInvite(attackerAuth, privateClub, 'attacker@example.com', null, {
        ...ownerCreatedInvite,
        id: 'attacker@example.com',
        email: 'attacker@example.com',
        status: 'accepted',
      }),
    ).toBe(false);
    expect(
      canUpdateClubInvite(attackerAuth, privateClub, 'student@example.com', ownerCreatedInvite, {
        ...ownerCreatedInvite,
        status: 'accepted',
      }),
    ).toBe(false);

    // Invited student CAN accept their own owner-created pending invite if only status changes
    expect(
      canUpdateClubInvite(invitedAuth, privateClub, 'student@example.com', ownerCreatedInvite, {
        ...ownerCreatedInvite,
        status: 'accepted',
      }),
    ).toBe(true);

    // Invited student CANNOT alter immutable fields on the invite while accepting
    expect(
      canUpdateClubInvite(invitedAuth, privateClub, 'student@example.com', ownerCreatedInvite, {
        ...ownerCreatedInvite,
        invitedByUid: 'u-inv',
        status: 'accepted',
      }),
    ).toBe(false);

    // Members: uninvited user CANNOT add themselves to members collection
    const attackerMemberPayload = {
      uid: attackerAuth.uid,
      clubId: privateClub.id,
      email: attackerAuth.email,
    };
    expect(
      canCreateClubMember(attackerAuth, privateClub, attackerAuth.uid, attackerMemberPayload, [
        ownerCreatedInvite,
      ]),
    ).toBe(false);
    expect(
      canUpdateClubMember(
        attackerAuth,
        privateClub,
        attackerAuth.uid,
        attackerMemberPayload,
        attackerMemberPayload,
        [ownerCreatedInvite],
      ),
    ).toBe(false);

    // Invite for a DIFFERENT club does NOT allow joining privateClub
    const otherClubInvite: FirestoreInviteDoc = {
      ...ownerCreatedInvite,
      clubId: 'other-club',
      id: attackerAuth.email,
      email: attackerAuth.email,
    };
    expect(
      canCreateClubMember(attackerAuth, privateClub, attackerAuth.uid, attackerMemberPayload, [
        otherClubInvite,
      ]),
    ).toBe(false);

    // Invited user holding an owner-created invite CAN create and update their own member doc
    const invitedMemberPayload = {
      uid: invitedAuth.uid,
      clubId: privateClub.id,
      email: invitedAuth.email,
    };
    expect(
      canCreateClubMember(invitedAuth, privateClub, invitedAuth.uid, invitedMemberPayload, [
        ownerCreatedInvite,
      ]),
    ).toBe(true);
    expect(
      canUpdateClubMember(
        invitedAuth,
        privateClub,
        invitedAuth.uid,
        invitedMemberPayload,
        invitedMemberPayload,
        [ownerCreatedInvite],
      ),
    ).toBe(true);

    // Invited user CANNOT spoof another uid, clubId, or email when creating their member doc
    expect(
      canCreateClubMember(
        invitedAuth,
        privateClub,
        'different-uid',
        { ...invitedMemberPayload, uid: 'different-uid' },
        [ownerCreatedInvite],
      ),
    ).toBe(false);
    expect(
      canCreateClubMember(
        invitedAuth,
        privateClub,
        invitedAuth.uid,
        { ...invitedMemberPayload, email: 'spoof@example.com' },
        [ownerCreatedInvite],
      ),
    ).toBe(false);

    // Owner can always manage members; member can still delete their own membership on account deletion
    expect(
      canCreateClubMember(ownerAuth, privateClub, attackerAuth.uid, attackerMemberPayload, []),
    ).toBe(true);
    expect(canDeleteClubMember(invitedAuth, privateClub, invitedAuth.uid)).toBe(true);
    expect(canDeleteClubMember(attackerAuth, privateClub, invitedAuth.uid)).toBe(false);
    expect(canDeleteClubMember(ownerAuth, privateClub, invitedAuth.uid)).toBe(true);

    // Verify firestore.rules itself enforces these exact invariants
    const rulesText = readFileSync(resolve(process.cwd(), 'firestore.rules'), 'utf8');
    expect(rulesText).toContain('function limitlessOwnerEmails()');
    expect(rulesText).toContain("clubId == 'limitless-boxing' && isLimitlessOwner()");
    expect(rulesText).toContain(
      "clubId != 'limitless-boxing' && request.resource.data.ownerUid == request.auth.uid",
    );
    expect(rulesText).not.toContain('isClubOwnerData(request.resource.data)');
    expect(rulesText).toContain('allow create: if isClubActive(clubId) && isClubOwner(clubId)');
    expect(rulesText).toContain('allow delete: if isClubActive(clubId) && isClubOwner(clubId);');
    expect(rulesText).toContain('hasOwnerInvite(clubId)');
    expect(rulesText).toContain('match /admins/{adminUid}');
    expect(rulesText).toContain('allow create, update, delete: if false;');
  });
});

describe('4b: Remove members, RoundOne admins, and disable/re-enable clubs', () => {
  it('owner removes a member: clears primaryClubId, hides training summary, keeps invite used, shows notice once, bypasses 30-day switch limit', async () => {
    const backend = createMemoryStoreBackend(true);
    const owner = await syncUserOnSignIn(
      { uid: 'owner-1', email: 'owner@example.com', displayName: 'Owner' },
      backend,
      ['owner@example.com'],
    );
    const otherCoach = await syncUserOnSignIn(
      { uid: 'owner-2', email: 'othercoach@example.com', displayName: 'Other Coach' },
      backend,
      ['owner@example.com'],
    );
    const { club: secondClub } = await createCoachClubForUser(
      otherCoach,
      {
        name: 'Bay Boxing Club',
        area: 'Adyar',
        openHours: '6 AM - 9 PM',
        monthlyFeeInr: 1500,
        tagline: 'Clean boxing',
      },
      backend,
    );

    await inviteStudentByEmailAsCoach(owner, LIMITLESS_BOXING_CLUB_ID, 'boxer@example.com', backend);
    let student = await syncUserOnSignIn(
      { uid: 'stud-1', email: 'boxer@example.com', displayName: 'Meera' },
      backend,
      ['owner@example.com'],
    );
    student = { ...student, isSubscribed: true };
    await backend.setUser(student);
    student = await setCoachShareConsent(student, true, backend);
    await recordConsentedSessionSummary(
      student,
      {
        date: '2026-12-12',
        finishedAt: '2026-12-12T10:00:00.000Z',
        programId: 'boxing-foundations',
        programName: 'Boxing Foundations',
        sessionNumber: 1,
        minutes: 10,
        cameraScoreSummary: { avgScore: 85, punches: 30 },
        skipReasons: [],
      },
      backend,
    );

    // Before removal: voluntary switch within 30 days is blocked
    expect(canJoinAnotherClub(student, secondClub.id).allowed).toBe(false);
    await expect(joinClubAsUser(student, secondClub.id, backend)).rejects.toThrow(StoreAuthorizationError);

    // Coach removes member
    await removeStudentFromClubAsCoach(
      owner,
      LIMITLESS_BOXING_CLUB_ID,
      { uid: student.uid, email: student.email },
      backend,
    );

    // Member doc deleted, primaryClubId cleared, coach no longer sees summary
    expect(await backend.getClubMember(LIMITLESS_BOXING_CLUB_ID, student.uid)).toBeNull();
    const updatedUserDoc = await backend.getUser(student.uid);
    expect(updatedUserDoc?.primaryClubId).toBeNull();
    expect(await getConsentedStudentMonitorRows(owner, LIMITLESS_BOXING_CLUB_ID, backend)).toHaveLength(0);

    // Old invite stays 'accepted' (used) — signing in does NOT auto-rejoin Limitless Boxing
    const invites = await backend.listInvites(LIMITLESS_BOXING_CLUB_ID);
    expect(invites.find((i) => i.email === 'boxer@example.com')?.status).toBe('accepted');

    const firstOpen = await syncUserOnSignIn(
      { uid: student.uid, email: student.email, displayName: 'Meera' },
      backend,
      ['owner@example.com'],
    );
    expect(firstOpen.clubIds).not.toContain(LIMITLESS_BOXING_CLUB_ID);
    expect(firstOpen.primaryClubId).toBeNull();
    expect(firstOpen.pendingClubNotice?.message).toBe(
      'You are no longer a member of Limitless Boxing.',
    );

    // Second app open: notice appears once only
    const secondOpen = await syncUserOnSignIn(
      { uid: student.uid, email: student.email, displayName: 'Meera' },
      backend,
      ['owner@example.com'],
    );
    expect(secondOpen.pendingClubNotice).toBeNull();

    // Removed user can join another club straight away (30-day switch limit bypassed)
    const joinedSecond = await joinClubAsUser(secondOpen, secondClub.id, backend);
    expect(joinedSecond.primaryClubId).toBe(secondClub.id);

    // To rejoin Limitless Boxing, coach must send a new pending invite
    const newInvite = await inviteStudentByEmailAsCoach(
      owner,
      LIMITLESS_BOXING_CLUB_ID,
      'boxer@example.com',
      backend,
    );
    expect(newInvite.status).toBe('pending');
  });

  it('admin removes a member; normal member or another club owner is denied', async () => {
    const adminDoc: FirestoreAdminDoc = { uid: 'admin-1', active: true };
    const backend = createMemoryStoreBackend(true, [adminDoc]);

    const owner = await syncUserOnSignIn(
      { uid: 'owner-1', email: 'owner@example.com', displayName: 'Owner' },
      backend,
      ['owner@example.com'],
    );
    const otherCoach = await syncUserOnSignIn(
      { uid: 'owner-2', email: 'other@example.com', displayName: 'Other' },
      backend,
      ['owner@example.com'],
    );
    const adminUser = await syncUserOnSignIn(
      { uid: 'admin-1', email: 'admin@example.com', displayName: 'Admin' },
      backend,
      ['owner@example.com'],
    );

    await inviteStudentByEmailAsCoach(owner, LIMITLESS_BOXING_CLUB_ID, 'm1@example.com', backend);
    await inviteStudentByEmailAsCoach(owner, LIMITLESS_BOXING_CLUB_ID, 'm2@example.com', backend);
    const member1 = await syncUserOnSignIn(
      { uid: 'm-1', email: 'm1@example.com', displayName: 'Member One' },
      backend,
      ['owner@example.com'],
    );
    const member2 = await syncUserOnSignIn(
      { uid: 'm-2', email: 'm2@example.com', displayName: 'Member Two' },
      backend,
      ['owner@example.com'],
    );

    // Normal member trying to remove someone -> denied
    await expect(
      removeStudentFromClubAsCoach(
        member2,
        LIMITLESS_BOXING_CLUB_ID,
        { uid: member1.uid, email: member1.email },
        backend,
      ),
    ).rejects.toThrow(StoreAuthorizationError);

    // Another club's owner trying to remove someone -> denied
    await expect(
      removeStudentFromClubAsCoach(
        otherCoach,
        LIMITLESS_BOXING_CLUB_ID,
        { uid: member1.uid, email: member1.email },
        backend,
      ),
    ).rejects.toThrow(StoreAuthorizationError);

    // Admin CAN remove any member
    await removeStudentFromClubAsCoach(
      adminUser,
      LIMITLESS_BOXING_CLUB_ID,
      { uid: member1.uid, email: member1.email },
      backend,
    );
    expect(await backend.getClubMember(LIMITLESS_BOXING_CLUB_ID, member1.uid)).toBeNull();
    expect((await backend.getUser(member1.uid))?.primaryClubId).toBeNull();
  });

  it('owner disables and re-enables own club; revokes pending invites, hides from lists, blocks video/club edits, preserves history', async () => {
    const backend = createMemoryStoreBackend(true);
    const owner = await syncUserOnSignIn(
      { uid: 'owner-1', email: 'owner@example.com', displayName: 'Owner' },
      backend,
      ['owner@example.com'],
    );
    const vid = await addClubVideoAsCoach(
      owner,
      LIMITLESS_BOXING_CLUB_ID,
      {
        title: 'Pivot Drill',
        url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        level: 'Beginner',
        category: 'Footwork',
        durationMin: 4,
      },
      backend,
    );
    await inviteStudentByEmailAsCoach(owner, LIMITLESS_BOXING_CLUB_ID, 'pending@example.com', backend);

    const disabled = await disableClub(
      owner,
      LIMITLESS_BOXING_CLUB_ID,
      { reason: 'Renovation', asRole: 'owner' },
      backend,
    );
    expect(disabled.status).toBe('disabled');
    expect(disabled.disabledBy).toBe('owner');
    expect(disabled.disabledByUid).toBe(owner.uid);
    expect(disabled.disabledReason).toBe('Renovation');

    // Pending invite became 'revoked'
    const invites = await backend.listInvites(LIMITLESS_BOXING_CLUB_ID);
    expect(invites.find((i) => i.email === 'pending@example.com')?.status).toBe('revoked');

    // Hidden from normal user's club list
    const randomUser = await syncUserOnSignIn(
      { uid: 'u-rand', email: 'rand@example.com', displayName: 'Rand' },
      backend,
      ['owner@example.com'],
    );
    expect(await backend.listClubsForUser(randomUser)).toHaveLength(0);

    // Owner cannot edit club, schedule, or videos while disabled
    await expect(
      updateOwnedClub(owner, LIMITLESS_BOXING_CLUB_ID, { tagline: 'New' }, backend),
    ).rejects.toThrow(StoreAuthorizationError);
    await expect(
      addClubVideoAsCoach(
        owner,
        LIMITLESS_BOXING_CLUB_ID,
        {
          title: 'Blocked',
          url: 'https://youtu.be/dQw4w9WgXcQ',
          level: 'Beginner',
          category: 'Technique',
          durationMin: 3,
        },
        backend,
      ),
    ).rejects.toThrow(StoreAuthorizationError);

    // Videos & club are never deleted
    expect(await backend.listClubVideos(LIMITLESS_BOXING_CLUB_ID)).toHaveLength(1);
    expect((await backend.listClubVideos(LIMITLESS_BOXING_CLUB_ID))[0].id).toBe(vid.id);

    // Joining a disabled club is denied
    await expect(joinClubAsUser(randomUser, LIMITLESS_BOXING_CLUB_ID, backend)).rejects.toThrow(
      StoreAuthorizationError,
    );

    // Owner re-enables own club
    const reenabled = await enableClub(owner, LIMITLESS_BOXING_CLUB_ID, backend);
    expect(reenabled.status).toBe('active');
    expect(await backend.listClubsForUser(randomUser)).toHaveLength(1);
    expect(await backend.listClubVideos(LIMITLESS_BOXING_CLUB_ID)).toHaveLength(1);
  });

  it('owner cannot re-enable an admin-disabled club, and members of a disabled club see notice once and join another club straight away', async () => {
    const adminDoc: FirestoreAdminDoc = { uid: 'admin-1', active: true };
    const backend = createMemoryStoreBackend(true, [adminDoc]);

    const owner = await syncUserOnSignIn(
      { uid: 'owner-1', email: 'owner@example.com', displayName: 'Owner' },
      backend,
      ['owner@example.com'],
    );
    const adminUser = await syncUserOnSignIn(
      { uid: 'admin-1', email: 'admin@example.com', displayName: 'Admin' },
      backend,
      ['owner@example.com'],
    );
    const otherCoach = await syncUserOnSignIn(
      { uid: 'owner-2', email: 'other@example.com', displayName: 'Other' },
      backend,
      ['owner@example.com'],
    );
    const { club: activeClub } = await createCoachClubForUser(
      otherCoach,
      {
        name: 'Marina Gym',
        area: 'Santhome',
        openHours: '6 AM - 9 PM',
        monthlyFeeInr: 1600,
        tagline: 'Sparring',
      },
      backend,
    );

    await inviteStudentByEmailAsCoach(owner, LIMITLESS_BOXING_CLUB_ID, 'stud@example.com', backend);
    let member = await syncUserOnSignIn(
      { uid: 's-1', email: 'stud@example.com', displayName: 'Stud' },
      backend,
      ['owner@example.com'],
    );
    member = { ...member, isSubscribed: true };
    await backend.setUser(member);
    member = await setCoachShareConsent(member, true, backend);
    await recordConsentedSessionSummary(
      member,
      {
        date: '2026-12-12',
        finishedAt: '2026-12-12T11:00:00.000Z',
        programId: 'boxing-foundations',
        programName: 'Boxing Foundations',
        sessionNumber: 1,
        minutes: 15,
        cameraScoreSummary: { avgScore: 90, punches: 50 },
        skipReasons: [],
      },
      backend,
    );

    // Admin disables Limitless Boxing
    const adminDisabled = await disableClub(
      adminUser,
      LIMITLESS_BOXING_CLUB_ID,
      { reason: 'Policy check', asRole: 'admin' },
      backend,
    );
    expect(adminDisabled.status).toBe('disabled');
    expect(adminDisabled.disabledBy).toBe('admin');

    // Owner trying to re-enable admin-disabled club -> denied with exact message
    await expect(enableClub(owner, LIMITLESS_BOXING_CLUB_ID, backend)).rejects.toThrow(
      'Disabled by RoundOne. Contact support.',
    );

    // Member history & videos preserved, primaryClubId cleared, notice shown once
    expect(await backend.listUserSessions(member.uid)).toHaveLength(1);
    const onFirstOpen = await syncUserOnSignIn(
      { uid: member.uid, email: member.email, displayName: 'Stud' },
      backend,
      ['owner@example.com'],
    );
    expect(onFirstOpen.primaryClubId).toBeNull();
    expect(onFirstOpen.pendingClubNotice?.message).toBe('This club is no longer active');

    const onSecondOpen = await syncUserOnSignIn(
      { uid: member.uid, email: member.email, displayName: 'Stud' },
      backend,
      ['owner@example.com'],
    );
    expect(onSecondOpen.pendingClubNotice).toBeNull();

    // Member of disabled club can join another active club straight away (no 30-day wait)
    const joinedOther = await joinClubAsUser(onSecondOpen, activeClub.id, backend);
    expect(joinedOther.primaryClubId).toBe(activeClub.id);

    // Owner sees "Disabled by RoundOne. Contact support." in Club tab, while Admin screen shows Enable/Disable
    const ownerPortalHtml = renderToStaticMarkup(
      <CoachPortalScreen
        role="coach"
        section="club"
        coachUser={owner}
        initialClubs={[adminDisabled]}
        onChangeSection={noop}
      />,
    );
    expect(ownerPortalHtml).toContain('Disabled by RoundOne. Contact support.');
    expect(ownerPortalHtml).not.toContain('owner-enable-club-btn');

    const adminScreenHtml = renderToStaticMarkup(
      <AdminScreen
        user={adminUser}
        isAdmin
        backend={backend}
        initialClubs={[adminDisabled, activeClub]}
      />,
    );
    expect(adminScreenHtml).toContain('Clubs Administration');
    expect(adminScreenHtml).toContain('Enable');
    expect(adminScreenHtml).toContain('Disable');

    const nonAdminHtml = renderToStaticMarkup(
      <AdminScreen user={member} isAdmin={false} backend={backend} />,
    );
    expect(nonAdminHtml).toContain('Admin Access Required');
    expect(nonAdminHtml).not.toContain('Clubs Administration');
  });

  it('enforces rulesLogic predicates for admins/, member removal, and disabled clubs', () => {
    const admins: FirestoreAdminDoc[] = [{ uid: 'admin-1', active: true }];
    const adminAuth = { uid: 'admin-1', email: 'a@example.com' };
    const ownerAuth = { uid: 'owner-1', email: 'owner@example.com' };
    const otherOwnerAuth = { uid: 'owner-2', email: 'other@example.com' };
    const memberAuth = { uid: 'mem-1', email: 'mem@example.com' };

    const activeClub: FirestoreClubDoc = {
      id: 'club-a',
      name: 'Club A',
      area: 'Adyar',
      city: 'Chennai',
      openHours: '6 AM - 9 PM',
      monthlyFeeInr: 1500,
      tagline: 'Box',
      about: 'Box',
      ownerUid: 'owner-1',
      ownerEmails: ['owner@example.com'],
      coaches: [],
      status: 'active',
      createdAt: '2026-12-01T00:00:00.000Z',
    };
    const ownerDisabledClub: FirestoreClubDoc = {
      ...activeClub,
      status: 'disabled',
      disabledBy: 'owner',
      disabledByUid: 'owner-1',
    };
    const adminDisabledClub: FirestoreClubDoc = {
      ...activeClub,
      status: 'disabled',
      disabledBy: 'admin',
      disabledByUid: 'admin-1',
    };

    // Non-admin (and admin) writing to admins/ is always denied
    expect(isRoundOneAdmin(adminAuth, admins)).toBe(true);
    expect(isRoundOneAdmin(memberAuth, admins)).toBe(false);
    expect(canReadAdminDoc(memberAuth, 'admin-1')).toBe(false);
    expect(canReadAdminDoc(adminAuth, 'admin-1')).toBe(true);
    expect(canWriteAdminDoc(memberAuth, 'mem-1')).toBe(false);
    expect(canWriteAdminDoc(ownerAuth, 'owner-1')).toBe(false);
    expect(canWriteAdminDoc(adminAuth, 'admin-1')).toBe(false);

    // Deleting member: owner & admin allowed; random member or another club's owner denied
    expect(canDeleteClubMember(ownerAuth, activeClub, 'mem-1', admins)).toBe(true);
    expect(canDeleteClubMember(adminAuth, activeClub, 'mem-1', admins)).toBe(true);
    expect(canDeleteClubMember({ uid: 'mem-2', email: 'm2@example.com' }, activeClub, 'mem-1', admins)).toBe(false);
    expect(canDeleteClubMember(otherOwnerAuth, activeClub, 'mem-1', admins)).toBe(false);

    // Owner disabling and re-enabling own club
    expect(
      canWriteClub(ownerAuth, activeClub, { status: 'disabled', disabledBy: 'owner', disabledByUid: 'owner-1' }, admins),
    ).toBe(true);
    expect(
      canWriteClub(ownerAuth, ownerDisabledClub, { status: 'active' }, admins),
    ).toBe(true);

    // Owner trying to re-enable admin-disabled club -> denied; admin -> allowed
    expect(canWriteClub(ownerAuth, adminDisabledClub, { status: 'active' }, admins)).toBe(false);
    expect(canWriteClub(adminAuth, adminDisabledClub, { status: 'active' }, admins)).toBe(true);

    // Owner cannot edit videos on disabled club
    expect(canWriteClubVideoOrInvite(ownerAuth, ownerDisabledClub)).toBe(false);

    // Joining a disabled club -> denied even with pending invite
    const pendingInvite: FirestoreInviteDoc = {
      id: 'mem@example.com',
      clubId: activeClub.id,
      email: 'mem@example.com',
      invitedByUid: 'owner-1',
      status: 'pending',
      createdAt: '2026-12-12T00:00:00.000Z',
    };
    expect(
      canCreateClubMember(
        memberAuth,
        ownerDisabledClub,
        'mem-1',
        { uid: 'mem-1', clubId: activeClub.id, email: 'mem@example.com' },
        [pendingInvite],
      ),
    ).toBe(false);

    // Used ('accepted') invite cannot be reused to rejoin
    expect(
      canCreateClubMember(
        memberAuth,
        activeClub,
        'mem-1',
        { uid: 'mem-1', clubId: activeClub.id, email: 'mem@example.com' },
        [{ ...pendingInvite, status: 'accepted' }],
      ),
    ).toBe(false);

    // Removed member's session can no longer be read by coach
    const targetUser: FirestoreUserDoc = {
      uid: 'mem-1',
      name: 'Mem',
      email: 'mem@example.com',
      role: 'boxer',
      clubIds: [],
      primaryClubId: null,
      coachShareConsent: true,
      createdAt: '2026-12-01T00:00:00.000Z',
    };
    expect(
      canReadUserSession(
        ownerAuth,
        targetUser,
        {
          id: 'sess-1',
          uid: 'mem-1',
          clubId: activeClub.id,
          date: '2026-12-12',
          finishedAt: '2026-12-12T10:00:00.000Z',
          programId: 'p1',
          programName: 'P1',
          sessionNumber: 1,
          minutes: 10,
          cameraScoreSummary: null,
          skipReasons: [],
        },
        activeClub,
        [],
      ),
    ).toBe(false);
  });
});
