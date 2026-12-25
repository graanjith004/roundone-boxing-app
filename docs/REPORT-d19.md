# RoundOne d19 Report — Guided First Screen, Coach Videos in Train, 14-Day Access, Coach Replaces GIFs

Branch: `feat/release-candidate` (built on top of d18 commit `78372cf`).  
Not pushed, not deployed, not merged into `main`. No payment API calls added.

---

## 1. Commits

| Part | Commit | Summary |
|---|---|---|
| Part 1 | `e09133c` | Merge `feat/gemini-cost-guard` (`1a2c284`) into `feat/release-candidate`; kept stricter Firestore rules on both sides (`aiReviewCounters` + server-only `aiReviews`, `aiUsage`, `aiUsageDaily`) |
| Part 2 | `388dbf5` | Guided 3-step first screen (Health check → Role with no pre-selection → Sign in), pulsing ring & pointers with `prefers-reduced-motion` support, 18+ age gate once before landing, student→Train / coach→Coach Portal landing, and first-time walkthrough with Profile replay |
| Part 3 | `506abe5` | Unified camera feature naming in `src/lib/i18n.ts` (`Train with AI`, `AI Boxing Round`, `AI reviews`) across all screens/libs; legacy saved history renders as `AI Boxing Round` without mutating stored data |
| Part 4 | `9c7976a` | Unified `resolveStudentAccess` in `src/lib/studentAccess.ts`; 14-day Limitless Boxing coach video + Train with AI access without creating club memberships; Day 15 hides Train with AI tab/button with recovery card (no price/buy button in `PILOT_MODE`) |
| Part 5 | `1376073` | 30-day plan as main Train flow with 3 guided steps (Watch coach → Practise with guide → Train with AI locked until Step 2 done), video-to-GIF fallback, non-mirrored southpaw coach video (`Coach shown in orthodox`), real-score-only display, and coach videos moved out of student Clubs |
| Part 6 | `6634bbd` | Coach Portal Videos tab → `30-day plan` (`CoachPlanMediaManager`) with Replace GIF / Change video / Use GIF again, Club clip / YouTube / Upload sources, student preview, `clubs/{clubId}/planMedia/{day}` storage, and Firestore + Storage rules with Day-14 cutoff & emulator tests |
| Verification & Docs | *(this commit)* | Browser-found fixes (`handleChangeAgeGroup` offline fallback, 375px input overflow fix in `CoachPlanMediaManager`, localhost-only `?emulators=1` hook), 375px screenshots, and this report |

---

## 2. Verification & Test Counts

All four checks passed before every part commit:

- **`npx tsc --noEmit`**: `0` errors
- **`npm test` (unit & component tests)**: **448 passed** across **83 test files** (including new d19 test suites: `d19Part2GuidedOnboarding.test.tsx`, `d19Part3Naming.test.tsx`, `d19Part4StudentAccess.test.tsx`, `d19Part5TrainFlow.test.tsx`, `d19Part6CoachReplace.test.tsx`)
- **`npm run test:emulator` (Auth + Firestore + Storage emulators)**: **33 passed** across **7 test files** (including `tests/emulator/planMedia.emulator.test.ts` verifying both `firestore.rules` and `storage.rules` for owner/admin write on days 1–30, Coach A refused on Club B, Day 1–14 Limitless read allowed, and Day 15+ non-member read refused by rules)
- **`npm run build:static`**: Passed (`dist/` built cleanly; `.env.local` remained untracked and excluded by `.gitignore`)

---

## 3. Starting Coach Videos & Unused Clips

Starting Limitless Boxing coach videos wired in `src/lib/planMedia.ts` (`DEFAULT_LIMITLESS_PLAN_MEDIA`):

- **Day 1** (`Guard and stance, high guard`): `clubs/limitless-boxing/01-basic-stance.mp4` (`lb-move-1-stance`)
- **Day 2** (`Step in, step out`): `clubs/limitless-boxing/02-boxing-footwork.mp4` (`lb-move-2-footwork`)
- **Day 6** (`Jab–Cross (1–2)`): `clubs/limitless-boxing/03-jab-cross.mp4` (`lb-move-3-jab-cross`)
- **Day 16** (`Lead hook and pivot`): `clubs/limitless-boxing/04-lead-hook-pivot.mp4` (`lb-move-4-lead-hook`)
- **All other days (26 days)**: Built-in GIF (or written steps where a move has no GIF frames yet, e.g. Day 1 fallback) until a coach replaces that day with their own video.

### Two unused bundled Limitless clips
1. `lb-move-5-weight-shift` — `public/clubs/limitless-boxing/05-weight-shift-counter.mp4` (*Weight Shift & Power Counter*)
2. `lb-move-6-sidestep` — `public/clubs/limitless-boxing/06-sidestep-counter.mp4` (*Side-Step Escape & Counter Hook*)

Both remain available in the Limitless Boxing club clip selector in Coach Portal → Videos → 30-day plan if the coach chooses to assign them to a day.

### Public static clips note
The six bundled MP4/JPG clips under `public/clubs/limitless-boxing/` are static Hosting assets and can be opened directly by anyone who has their URL. They were left in `public/` as requested.

---

## 4. Browser Verification at 375×812 (Screenshots in `docs/screenshots/d19/`)

Clicked through in headless Chrome at **375×812** against the running Vite dev server (`http://127.0.0.1:5173/?emulators=1`) and Firebase Auth/Firestore/Storage emulators:

| File | What was verified |
|---|---|
| `docs/screenshots/d19/01-step1-health.png` | Step 1 Health check active (`Tap here first`), Step 2 role cards dimmed with nothing selected, Step 3 buttons disabled |
| `docs/screenshots/d19/02-step2-role.png` | After `I Understand`: Step 1 green tick, Step 2 active (`Now choose one`), Google/Email still disabled |
| `docs/screenshots/d19/03-step3-signin.png` | After `Log in as a student`: Step 2 green tick + `Change` link, Step 3 active (`Now sign in`), Google/Email enabled |
| `docs/screenshots/d19/04-first-time-guide.png` | After Auth Emulator sign-in + `I am 18 or older`: student lands on Train with `Limitless Boxing coach access: 14 days left` and First-Time Guide (`Train tab`, `Day 1`, `Start`) |
| `docs/screenshots/d19/05-video-day-1.png` | Day 1 opened: Limitless coach video (`01-basic-stance.mp4`) rendered in Step 1 (`Watch first`) |
| `docs/screenshots/d19/06-gif-day-3.png` | Day 3 (`Jab`): built-in GIF rendered in Step 1 |
| `docs/screenshots/d19/07-ai-step-locked.png` | Step 3 (`Train with AI`) locked and dimmed before Step 2 is finished |
| `docs/screenshots/d19/08-ai-step-unlocked.png` | After finishing Step 2 practice: Step 3 unlocked and glowing (`Start Train with AI`), with no fake/sample score shown |
| `docs/screenshots/d19/10-day-15-expired.png` | Expired student (past trial, not subscribed): `Train with AI` tab hidden, recovery card shown with no price/buy button |
| `docs/screenshots/d19/11-coach-replace-gif.png` | Coach Portal → Videos → 30-day plan → Day 3 `Replace GIF with my video` → YouTube link + Start/End + Student Preview |

### Issues found and fixed during browser click-through
1. **Age gate error resilience**: `handleChangeAgeGroup` in `src/App.tsx` had no `try/catch`; if Firestore write failed or timed out, the user stayed stuck on the 18+ screen. Fixed to fall back gracefully and apply `ageGroup` locally while warning in console.
2. **375px input overflow**: The Start/End number inputs in `CoachPlanMediaManager.tsx` overflowed slightly past the right card edge at 375px width. Fixed with `minmax(0, 1fr)` and `width: 100%; minWidth: 0; boxSizing: border-box`.

---

## 5. What Does Not Work / Not Checked by Clicking

- **Live webcam camera AI round & real score screenshot (`09-day-score.png`)**: **Not checked by clicking in browser** because headless Chrome has no physical webcam feed for MediaPipe pose tracking. The real-score display and no-fake-score guarantee are covered by unit tests (`d19Part5TrainFlow.test.tsx`), and no invented/sample score was captured.
- **Long-video upload & clip cutting (Upload tab in Coach Portal)**: **Not deployed** in this environment (requires Firebase Blaze + Cloud Functions). The UI clearly informs the coach that the upload function is not deployed yet while keeping Club clip and YouTube link sources working.
- **New Tamil translations**: All new Tamil labels added for Part 2 & Part 3 in `src/lib/i18n.ts` are marked with `// TODO(ta-review)` for native Tamil review.
- **Profile replay-guide click in browser**: Verified in unit tests (`d19Part2GuidedOnboarding.test.tsx`); not separately screenshotted in the 375px browser script.

---

## 6. Deployment Checklist (When Approved by Raanjith)

Must be deployed together when releasing `feat/release-candidate`:

1. **Firestore Rules** (`firestore.rules`):
   - `firebase deploy --only firestore:rules`
   - Includes merged `feat/gemini-cost-guard` rules (`aiReviews`, `aiUsage`, `aiUsageDaily`) and Part 6 `clubs/{clubId}/planMedia/{dayId}` rules with server-checked 14-day Limitless Boxing trial cutoff.
2. **Storage Rules** (`storage.rules`):
   - `firebase deploy --only storage`
   - Includes `planMedia/{clubId}/{dayId}/{fileName}` and updated `clips/{clubId}/{clipFile}` read rules with server-checked 14-day Limitless Boxing trial cutoff.
3. **Cloud Functions** (`functions/`):
   - Optional/separate Blaze deployment if enabling the long-video upload & clip-cutting function (`coachUploads` trigger). Not required for Club clip or YouTube link replacements.
4. **Firestore Indexes** (`firestore.indexes.json`):
   - No new composite indexes required for `clubs/{clubId}/planMedia/{day}`.
5. **Hosting / Server**:
   - Deploy updated client bundle (`dist/`) and Express server (`server/` with Gemini cost guard `gemini-3.5-flash-lite`, 18+ gate, and caps).
