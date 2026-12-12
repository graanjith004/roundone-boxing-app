import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { App } from '../../App';
import { AuthGateScreen } from '../../components/AuthGateScreen';
import { ConsentPromptModal } from '../../components/ConsentPromptModal';
import { ClubsScreen } from '../../screens/ClubsScreen';
import { CoachPortalScreen } from '../../screens/CoachPortalScreen';
import { CoachViewScreen } from '../../screens/CoachViewScreen';
import { HomeScreen } from '../../screens/HomeScreen';
import { ProfileScreen } from '../../screens/ProfileScreen';
import { ProgressScreen } from '../../screens/ProgressScreen';
import { RoundSummaryScreen } from '../../screens/RoundSummaryScreen';
import {
  BOXING_CLUBS,
  LIMITLESS_BOXING_CLUB_ID,
} from '../../data/clubs';
import {
  FirestoreClubDoc,
  FirestoreClubMemberDoc,
  FirestoreUserDoc,
  StoreAuthorizationError,
  addClubVideoAsCoach,
  createCoachClubForUser,
  createMemoryStoreBackend,
  deleteClubVideoAsCoach,
  deleteUserAccountData,
  getConsentedStudentMonitorRows,
  getYouTubeEmbedUrl,
  inviteStudentByEmailAsCoach,
  recordConsentedSessionSummary,
  removeStudentFromClubAsCoach,
  setCoachShareConsent,
  syncUserOnSignIn,
  updateClubVideoAsCoach,
  updateOwnedClub,
  validateCoachVideoUrl,
} from '../firestoreStore';
import {
  canReadClub,
  canReadUserDoc,
  canReadUserSession,
  canWriteClub,
  canWriteClubVideoOrInvite,
  canWriteUserDoc,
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
});
