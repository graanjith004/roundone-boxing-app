# Plan: Firebase Login, Clean Data, Limitless Boxing, Roles, Coach Portal & Consent

## 1. Files to Add / Change / Clean

### Added
- `.env.example` — Template for `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`, `VITE_LIMITLESS_OWNER_EMAILS`.
- `firestore.rules` — Security rules for `users/{uid}`, `users/{uid}/sessions/{sessionId}`, `clubs/{clubId}`, `clubs/{clubId}/videos/{videoId}`, `clubs/{clubId}/invites/{inviteId}`, and `clubs/{clubId}/members/{memberUid}`.
- `src/lib/firebase.ts` — Firebase App, Auth (Google sign-in, sign-out, deleteUser), and Firestore initialization from `VITE_FIREBASE_*` env vars, plus `VITE_LIMITLESS_OWNER_EMAILS` helper.
- `src/lib/firestoreStore.ts` — Pure domain models + Firestore / mock-friendly persistence for users, clubs (including Limitless Boxing seed), coach videos (YouTube / Google Drive URL validation, edit, delete), email invites, member consent, and consented session summaries.
- `src/lib/rulesLogic.ts` — Pure mirror of `firestore.rules` predicates for unit-testing rule logic without needing network/emulator when Java/emulator is unavailable.
- `src/components/AuthGateScreen.tsx` — Signed-out first screen ("RoundOne AI", one-liner, "Continue with Google", health disclaimer).
- `src/components/ConsentPromptModal.tsx` — One-time consent dialog on joining a club ("Share your training summary (sessions, scores, skip reasons) with your club coach? Yes / Not now").
- `src/screens/ProfileScreen.tsx` — User profile (editable name, voice, gear, language, stance, coach sharing consent, "Are you a coach? Create your club." card, Sign out, and Delete my account with confirmation).
- `src/lib/__tests__/authAndRoles.test.tsx` — Tests for clean data, Google auth gate, first-name greeting, Limitless Boxing only view, Create your club flow, coach video/student CRUD, consent filtering in Monitor, Delete account, and Firestore rule predicates.

### Changed
- `package.json` — Add `firebase` dependency.
- `firebase.json` — Reference `"firestore": { "rules": "firestore.rules" }`.
- `src/data/clubs.ts` — Remove all 5 SAMPLE clubs (`gym-1`..`gym-5`) and sample badges; keep only `limitless-boxing` using `coach.config.json` coaches (Sanmitra & Bhuvanesh).
- `src/data/mockData.ts` & `src/data/index.ts` — Remove `mockBoxers`, `mockTrends`, `mockLastRound` (82/100 sample data); return empty arrays/null when no real data exists.
- `src/lib/userProfile.ts` — Remove `DEFAULT_USER_NAME = 'Rajith'`; support empty default + `getFirstName` / `formatGreeting` (`"Hi {firstName}!"` or `"Hi there!"`).
- `src/lib/rbac.ts` — Remove `DEFAULT_COACH_NAME = 'Coach Sanmitra'` fallback where unneeded; align tabs to `coach_club`, `coach_videos`, `coach_students`, `coach_monitor`.
- `src/lib/featureAccess.ts` — Update `AppTab` for coach tabs (`coach_club`, `coach_videos`, `coach_students`, `coach_monitor`) and `profile`.
- `src/lib/clubStore.ts` & `src/lib/clubMembership.ts` — Remove `SEED_BOXERS` (Rohan, Karthik, Arun, etc.) and sample-club test helpers; keep clean local cache synced with Limitless Boxing / invited clubs.
- `src/components/Navigation.tsx` — Replace coach bottom nav with `Club · Videos · Students · Monitor`.
- `src/screens/HomeScreen.tsx` — Greeting from auth/profile first name or `"Hi there!"`, single Limitless Boxing / Your Club card.
- `src/screens/ClubsScreen.tsx` — For normal boxers, open straight on Limitless Boxing (no marketplace list, search, or filters) or invited/joined clubs; embed/open coach-added YouTube & Drive videos; trigger one-time coach consent prompt on join.
- `src/screens/CoachPortalScreen.tsx` — Refactor to the 4 Coach tabs (`Club`, `Videos`, `Students`, `Monitor`), remove sample KPIs/podium/`COACH RBAC` badge/BigQuery sample HQ, enforce owner-only edits, YouTube/Drive video CRUD, email invites, student removal, and consented-only Monitor with highlighted `"Pain or discomfort"` skip reasons.
- `src/screens/ProgressScreen.tsx` — Remove sample 8-week trend and hardcoded key focus area; show `"Your progress appears after your first rounds."` empty state.
- `src/screens/CoachViewScreen.tsx` — Remove sample data badges and invented boxers/gyms.
- `src/screens/RoundSummaryScreen.tsx` & `src/App.tsx` — Remove top-bar `User / Coach` switcher and `Subscription ON/OFF` Pro pill; add Auth gate when signed out, Profile button in top bar, and Firestore sync on workout completion when consented.
- Existing tests (`src/__tests__/uiSmoke.test.tsx`, `src/lib/__tests__/rbac.test.ts`, `src/lib/__tests__/clubMembership.test.ts`, `src/lib/__tests__/userProfile.test.ts`, `server/test/smoke.test.ts`, `server/test/boxers.test.ts`) — Update to reflect removal of sample data and `"Rajith"`.

## 2. Firestore Data Shape
- `users/{uid}`: `{ uid, name, email, role: 'boxer' | 'coach', clubIds: string[], primaryClubId: string | null, coachShareConsent: boolean | null, createdAt, updatedAt }`
- `users/{uid}/sessions/{id}`: `{ id, date, finishedAt, clubId, programId, programName, sessionNumber, minutes, cameraScoreSummary: { avgScore, punches } | null, skipReasons: [{ reason, segmentId, timestamp }] }`
- `clubs/{clubId}`: `{ id, name, area, city, address, openHours, monthlyFeeInr, tagline, about, ownerUid, ownerEmails: string[], coaches, isPartnerClub, createdAt }`
- `clubs/{clubId}/videos/{videoId}`: `{ id, clubId, title, url, sourceType: 'youtube' | 'drive', level, category, durationMin, createdAt, updatedAt }`
- `clubs/{clubId}/invites/{inviteId}`: `{ id, clubId, email, invitedByUid, status: 'pending' | 'accepted', createdAt }`
- `clubs/{clubId}/members/{memberUid}`: `{ uid, name, email, clubId, coachShareConsent, sessionsCompleted, lastSessionDate, programProgressSummary, latestJabCrossScore, skipReasons, joinedAt }`

## 3. Security Rules (`firestore.rules`)
- User can read/write only their own `users/{uid}` and `users/{uid}/sessions/{id}`.
- Coach can read `users/{uid}/sessions/{id}` only if `users/{uid}.coachShareConsent == true` and the coach owns `session.clubId`.
- Only the owner coach (`ownerUid == request.auth.uid` or `request.auth.token.email in ownerEmails`) can write `clubs/{clubId}`, `clubs/{clubId}/videos/{videoId}`, and `clubs/{clubId}/invites/{inviteId}`.
- Any signed-in user can read `clubs/limitless-boxing` (and its videos); other clubs are readable only by their owner or members (`clubs/{clubId}/members/{uid}` or invited email).

## 4. Tests & Verification
- Unit & SSR tests with mocked Firebase/storage (no network required).
- `npm test` and `npm run build:static`.
- Write `docs/USER-STEPS.md` with exact Firebase Console + `.env` + deploy/seed steps.
