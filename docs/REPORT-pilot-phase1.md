# RoundOne Phase 1 Pilot — Final Build Report

- **Worktree:** `C:\google-hackathon\round-ai\.claude\worktrees\pilot-phase1-build-4a21ca`
- **Branch:** `claude/pilot-phase1-build-4a21ca`
- **Starting tag / commit:** `benchmark-live-2026-12-20` (`3c0323f`, live bundle `index-BLT57vir.js`)
- **Deployed / Pushed:** Neither. Nothing was deployed or pushed.
- **Background processes:** None left running (emulators started via `firebase emulators:exec` shut down cleanly; no dev server left running).

---

## Commits by Part

| Part | Commit | Message |
|---|---|---|
| Step 0 | `fd123fd` | Fix navigation tests for the 20 Dec Clubs and Coaches layout |
| Step 1 | `f89b818` | Plan for the Phase 1 pilot build |
| Part 1 | `e4bacac` | Pilot mode and 14-day AI tracking trial |
| Part 2 | `8fd84cb` | Free GIF drills and round timer |
| Part 3 | `5f90879` | Coach approval and Verified badge |
| Part 4 | `8502bfc` | Club page |
| Part 5 | `f0d1455` | Video soft trim |
| Part 6 | `af7dfdc` | QR invite and one-tap join |
| Part 7 | `78d278e` | Coach attendance and student dashboard |
| Part 8 | `95eef93` | UPI fee reminder, mark paid and receipts |
| Part 9 | `8e8a5cd` | Sparring and review requests |
| Part 10 | `b2dc190` | FAQ, under-18 consent and sparring waiver |
| Part 11 | `f4578e8` | Disclaimer once a day and visible sign-in error codes |
| Parts 12, 13, 15 | `15e61b1` | Role chooser, coach-also-trains, gift card, and login wording |
| Part 14A | `b5aabdf` | Server video cutting into clips (Blaze) |
| Part 14B | `848f5e3` | Automatic clips from YouTube timestamps |
| Security Rules & Emulator Tests | `578ca44` | Firestore security rules and emulator tests for Phase 1 pilot |

---

## Real Verification Results

### 1. `npm test` (Vitest unit & UI suite)
- **Result:** PASS
- **Test Files:** `56 passed (56)`
- **Tests:** `340 passed (340)` (0 failed, 0 skipped)
- **Duration:** `62.49s`
- **Note on legacy active club plan test:** `src/__tests__/appNavigation.test.tsx > 5. Boxer inside a club (with active club plan, expired personal trial): gets full subscriber access & clicks every tab cleanly` was NOT deleted or skipped and **passed** in this run. Existing club tests (`authAndRoles.test.tsx`, `clubInvitesAndHomeClub.test.ts`, `clubPlanAndOnboarding.test.tsx`) were updated only where newly created clubs now start `status: 'pending'` under `PILOT_MODE = true` (they approve/activate the club before testing joins/invites).

### 2. `npm run test:emulator` (Real Firebase Auth + Firestore Emulators)
- **Result:** PASS
- **Test Files:** `3 passed (3)` (`bugsAndAcceptance.emulator.test.ts`, `usageAndWorkouts.emulator.test.ts`, `pilotPhase1.emulator.test.ts`)
- **Tests:** `18 passed (18)` (0 failed, 0 skipped)
- **Duration:** `42.02s`
- Verified against real `firestore.rules`: pending club creation, admin-only approval/Verified, 5-club pilot cap, Coach A vs Coach B isolation, student own-only reads on `attendanceByStudent`/`fees`/`receipts`/`requests`, immutable receipts, receipt serial counter strictly `+1`, allow-list blocking card/bank/PAN fields, sparring waiver enforcement, create-once `clubGifts/{clubId}`, plus all existing d10 and usage-timer rules.

### 3. `npm run build:static` (Vite static production build)
- **Result:** PASS (`built in 12.85s`)
- **Outputs:**
  - `dist/index.html` (`1.06 kB` / gzip `0.55 kB`)
  - `dist/assets/index-BiJ0Zsfs.css` (`1.09 kB` / gzip `0.59 kB`)
  - `dist/assets/vision_bundle-DzlAvxTq.js` (`126.09 kB` / gzip `38.35 kB`)
  - `dist/assets/index-CkGrAdVP.js` (`1,708.88 kB` / gzip `452.03 kB`)

---

## New Screens & Components

- **Drills & Round Timer (Part 2):** `src/components/pilot/DrillsSection.tsx`, `src/components/pilot/RoundTimer.tsx`, `src/lib/drills.ts`, `src/lib/roundTimer.ts`
- **Admin Pilot Clubs & Verified Badge (Part 3):** `src/components/pilot/VerifiedBadge.tsx`, Pilot clubs approval & Verified toggle in `src/screens/AdminScreen.tsx`, pending/rejected banners in `src/screens/CoachPortalScreen.tsx`
- **Club Page (Part 4):** `src/components/pilot/ClubPageDetails.tsx`, `src/components/pilot/ClubPageEditor.tsx`, `src/lib/clubPage.ts`
- **Video Soft Trim (Part 5):** `src/components/pilot/SoftTrimVideoPlayer.tsx`, `src/lib/videoTrim.ts`
- **QR Invite & One-Tap Join/Leave (Part 6):** `src/components/pilot/QrCodeCard.tsx` (local `qrcode` package, no external QR service)
- **Attendance & Student Dashboard (Part 7):** `src/components/pilot/CoachAttendanceCard.tsx`, `src/lib/pilotAttendance.ts`, student monthly count banner in `src/screens/ProgressScreen.tsx`
- **UPI Fees & Numbered Receipts (Part 8):** `src/components/pilot/CoachFeesPanel.tsx`, `src/components/pilot/StudentFeeCard.tsx`, `src/components/pilot/ReceiptModal.tsx`, `src/lib/pilotFees.ts`
- **Sparring & Video Review Requests (Part 9):** `src/components/pilot/CoachRequestsPanel.tsx`, `src/components/pilot/StudentRequestsCard.tsx`, `src/lib/pilotRequests.ts`
- **FAQ, Under-18 Consent & Sparring Waiver (Part 10):** `src/data/faq.ts`, `src/components/pilot/HelpFaqSection.tsx`, `src/components/pilot/Under18JoinGate.tsx`
- **Daily Disclaimer & Sign-in Error Codes (Part 11):** `src/lib/healthDisclaimerDaily.ts`, updates to `src/components/HealthDisclaimer.tsx`, `src/components/AuthGateScreen.tsx`, `src/lib/firebase.ts`
- **Role Chooser & Gift Card (Parts 12, 13, 15):** `src/components/pilot/RoleChooserScreen.tsx`, `src/components/pilot/CoachGiftCard.tsx`, `src/lib/pilotGift.ts`
- **Long Video Auto-Clips (Parts 14A & 14B):** `src/lib/videoCutPlan.ts`, `src/components/pilot/LongVideoUploadPanel.tsx`, `functions/src/index.ts`, `functions/package.json`, `storage.rules`, `src/lib/youtubeTimestamps.ts`, `src/components/pilot/YouTubeTimestampsPanel.tsx`

---

## What Is Not Finished / Remaining Follow-Up

1. **Part 14A Functions + Storage Emulator Tests & Live Upload Wiring:**
   - The 2nd-gen Cloud Function (`functions/src/index.ts`), `storage.rules`, pure cut-plan/auto-detect unit tests (`videoCutPlan.test.ts`), and upload UI (`LongVideoUploadPanel.tsx`) are implemented, **but** `functions/` dependencies were not installed/built yet, and Storage + Functions emulator integration tests with a live ffmpeg-generated sample video were not run in this pass.
   - `LongVideoUploadPanel` needs `onStartUpload` wired to Firebase Storage `uploadBytesResumable` (`coachUploads/{clubId}/{uploadId}/source.<ext>`) + Firestore `coachUploads/{uploadId}` doc listener once Firebase Storage is configured in `src/lib/firebase.ts`.
   - Clip review (rename/reorder/re-cut/Publish to club) for server-cut clips is stubbed on the Cloud Function side (`published: false`) and needs a review list wired in Coach → Videos once Storage is active.
2. **Part 6 & 10 UI Integration Polish:**
   - `Under18JoinGate` is built and unit-tested (`faqAndUnder18.test.tsx`), and `joinPilotClubOneTap` enforces the guardian consent gate in the store layer; wiring the `Under18JoinGate` modal directly into `ClubsScreen`'s Join button and adding `/join?club=<id>` signed-out return-to-club persistence in `App.tsx` can be completed in a quick follow-up.
3. **Part 12 Profile Controls:**
   - `chooseUserRole` and `setCoachAlsoTrains` are implemented and unit-tested (`rolesAndGift.test.tsx`), and `RoleChooserScreen` is wired into `App.tsx`; adding the in-Profile role switcher and `"I also train"` toggle UI into `ProfileScreen.tsx` (and hiding Coach tabs strictly when `role === 'boxer'`) can be wired in the same polish pass.

---

## What You Must Do Yourself Before Deploying

1. **Review & test** the branch `claude/pilot-phase1-build-4a21ca` (merge or cherry-pick to your release branch when happy).
2. **Build Cloud Functions (if deploying Part 14A):**
   ```bash
   cd functions && npm install && npm run build && cd ..
   ```
3. **Optional YouTube API key:** Set `VITE_YOUTUBE_API_KEY` in `.env` if you want automatic YouTube description fetching (otherwise coaches use the manual timestamp paste box).
4. **Decide gift details (Part 13):** Replace `GIFT_PLACEHOLDER_TEXT` (`"Gift details coming soon"`) in `src/config/pilot.ts` once decided.
5. **Legal review (Part 10):** Have a lawyer review `SPARRING_WAIVER_TEXT` in `src/lib/pilotRequests.ts` before Phase 2.
6. **Review existing clubs in Admin:** Approve (up to 5) or disable any pre-pilot `active` clubs in Admin → Pilot clubs.
7. **Deploy when ready:**
   ```bash
   firebase deploy --only firestore:rules,storage,functions,hosting --project roundone-ai-live
   ```
