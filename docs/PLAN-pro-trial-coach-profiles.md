# Plan: Pro ₹1 for 30 Days, Coach Profiles, Club Search, Fast Join & 70/30 Fee Split

Starting commit: `6d2de86` (`feat/usage-time`)
Branch: `feat/pro-trial-coach-profiles`

## 1. Data Model (Firestore Collections)

### `proBilling/{uid}`
- `uid: string`
- `proStatus: 'free' | 'trial' | 'active' | 'past_due' | 'cancelled'`
- `trialStartIso: string | null`
- `trialEndsAt: string | null` (ISO)
- `trialEndsAtMs: number | null`
- `activeUntil: string | null`
- `razorpaySubscriptionId?: string | null`
- `razorpayCustomerId?: string | null`
- `billingMode: 'preview' | 'razorpay'`
- `createdAt: string`, `updatedAt: string`
- **Rules**: Readable only by owner `uid` and admins. No client can write `proStatus: 'active'`, extend `trialEndsAt`, or start a second ₹1 trial. In preview mode, owner may create `proBilling/{uid}` **once** with `proStatus == 'trial'` and `trialEndsAtMs` ≈ `request.time + 30 days`, and may transition `trial`/`active` → `cancelled` on their own doc. Only admins (preview) or Cloud Functions (Admin SDK / razorpay) can set `active` or `activeUntil`.

### `clubBilling/{clubId}`
- `clubId: string`
- `ownerUid: string`
- `planStatus: 'trial' | 'active' | 'past_due' | 'cancelled'`
- `pricePerMonthInr: 500`
- `maxStudents: 25` (`CLUB_PLAN_MAX_STUDENTS`)
- `trialStartIso: string`
- `trialEndsAt: string`, `trialEndsAtMs: number`
- `activeUntil?: string | null`
- `pausedAtMs?: number | null` (used for 7-day student video read grace period)
- `razorpaySubscriptionId?: string | null`
- `billingMode: 'preview' | 'razorpay'`
- `createdAt: string`, `updatedAt: string`
- **Rules**: Readable only by club owner and admins. Never readable by students. No client can write `planStatus`, `trialEndsAt`, `activeUntil`, `verified`, or member counts (except initial trial creation when creating the club; admins/Cloud Functions manage updates).

### `coachProfiles/{uid}`
- `uid: string`
- `clubId?: string | null`
- `displayName: string`
- `photoUrl: string`
- `headline: string`
- `yearsCoaching: number`
- `yearsBoxing: number`
- `qualifications: Array<{ id: string; title: string; issuer: string; year: number; certificateUrl?: string | null; verified: boolean }>`
- `specialities: string[]` (`Beginners`, `Fitness boxing`, `Competition/Amateur`, `Kids`, `Women's self-defence`, `Strength & conditioning`)
- `achievements: Array<{ title: string; year: number }>`
- `experience: Array<{ role: string; place: string; fromYear: number; toYear?: number | null }>`
- `languages: string[]`
- `bio: string` (max 500 chars)
- `introVideoUrl?: string | null`
- `whatsappNumber?: string | null` (optional, shown only if coach opts in via `showWhatsappOnWelcome: boolean`)
- `showWhatsappOnWelcome?: boolean`
- `verified: boolean` (derived/set ONLY by admin)
- `updatedAt: string`
- **Rules**: Publicly readable by signed-in users (display fields only, allow-listed keys). Coach can create/update their own profile **only** with `verified == false` (and every qualification `verified == false` unless unchanged from existing admin-verified state). Only admins can set `verified = true`.

### `publicClubs/{clubId}` (Public Search Projection)
- Allow-listed keys ONLY (enforced in `firestore.rules`):
  `clubId`, `name`, `area`, `city`, `openHours`, `monthlyFeeInr`, `tagline`, `ownerUid`, `coachName`, `coachPhotoUrl`, `coachHeadline`, `yearsCoaching`, `topQualification`, `verified`, `specialities`, `firstAchievement`, `level`, `studentCount`, `maxStudents`, `isListed`, `isLimitless`, `updatedAt`.
- **No** emails, phone numbers, billing/plan fields, or student lists.
- **Rules**: Readable by signed-in users. Written by club owner (or admin), with strict `keys().hasOnly(...)` allow-list check. `verified` can only match admin-verified state or be set by admin.

### `clubs/{clubId}/members/{uid}` (Extended Fast Join Answers)
- Existing fields preserved (`uid`, `clubId`, `name`, `email`, `coachShareConsent`, `sessionsCompleted`, `lastSessionDate`, `programProgressSummary`, `latestJabCrossScore`, `skipReasons`, `joinedAt`, `inviteCode`, `joinedViaInvite`).
- New per-club fast-join fields (never stored on public user doc):
  - `phone`: Indian `+91` 10-digit format
  - `experienceLevel`: `'Never boxed' | 'Under 1 year' | '1–3 years' | '3+ years'`
  - `mainGoal`: `'Fitness' | 'Learn to box' | 'Competition' | 'Self-defence'`
  - `ageGroup`: `'Under 14' | '14–17' | '18–30' | '31–45' | '45+'`
  - `hasMedicalCondition`: `boolean`, `medicalNote?: string | null`
  - `guardianConsent?: boolean | null` (required for `Under 14` / `14–17`)
  - `emergencyContactName?: string | null`, `emergencyContactPhone?: string | null`
  - `preferredBatchTime?: string | null`
- **Rules**: Readable only by self (`memberUid`), owner of `clubId`, or admin. Coach A cannot get/list/collectionGroup Coach B's members. Joining no longer requires Pro (`isSubscribed`); requires club `status == 'active'`, club `planStatus in ['trial', 'active']`, and `studentCount < 25`.

### `clubs/{clubId}/waitlist/{uid}`
- `uid`, `clubId`, `name`, `email`, `phone`, `joinedAt`.
- **Rules**: Readable by self, club owner, or admin. Creatable by signed-in user when club is active and at student cap (`studentCount >= 25`).

### `studentPayments/{id}` & `coachPayouts/{coachUid}`
- `studentPayments/{id}`: `id`, `clubId`, `coachUid`, `studentUid`, `studentFirstName`, `amountPaise`, `coachSharePaise`, `platformSharePaise`, `status` (`'preview' | 'paid' | 'refunded' | 'failed'`), `razorpayPaymentId?`, `razorpaySubscriptionId?`, `razorpayTransferId?`, `billingMode`, `createdAt`.
- `coachPayouts/{coachUid}`: `coachUid`, `linkedAccountId`, `kycStatus` (`'not_started' | 'pending' | 'verified' | 'action_needed'`), `updatedAt`. (Never stores PAN or bank numbers.)
- **Rules**:
  - `studentPayments`: readable by the student (`studentUid`), the owner coach (`coachUid` / `isClubOwner(clubId)`), and admins. Writable ONLY by admins or Cloud Functions (never app clients).
  - `coachPayouts`: readable only by `coachUid` and admins. Writable ONLY by admins or Cloud Functions (never app clients).

## 2. Screens & Flows

- **PlansScreen (Part A)**:
  - India (`IN`): Headline card `"₹1 for 30 days of Pro"`, subline `"Then ₹249/month. Cancel any time before <date 30 days later> and you will not be charged ₹249."`, CTA `"Start Pro for ₹1"`, yearly option `"₹1,999/year"` (no ₹1 trial), existing Pro features list.
  - Active trial: `"Pro trial: <n> days left. ₹249/month from <date>."` + `"Cancel"` button + 3-day-before-expiry banner (`"Your ₹1 Pro trial ends on <date>. ₹249 will be charged then."`).
  - `LOW` / `HIGH`: unchanged free 14-day trial.
  - Preview mode banner: `"Billing preview – no payment taken"`.
- **Coach Club Onboarding (Part A2)**:
  - `"Are you a coach? Start your club – free for 30 days"` button on **Clubs** tab and **Profile**.
  - 3-step wizard (`ClubOnboardingWizard`): Step 1 Club basics → Step 2 Coach profile (name, photo, experience, 1 qualification required) → Step 3 Plan confirmation (`"Free for 30 days. ₹500/month from <date>. Up to 25 students."`, `"Start my club"`).
- **Practo-style Coach Profile (Part B)**:
  - Public `CoachProfileScreen`: top card (photo, name, headline, qualifications line, speciality chips, years coaching, green `"Certificate verified"` badge only when admin-verified, club name), sticky fee/timings/area + `"Join club"` CTA, sections for About, Qualifications & certificates, Coach achievements, Experience, Videos (intro first), Languages, hidden Reviews placeholder.
  - Coach Portal tabs: `Club · Videos · Students · Monitor · Profile · Earnings` (with profile completeness meter & waitlist view on Students tab showing `"X / 25 students"`).
- **Clubs Search Landing (Part C)**:
  - Top: `"Your club"` (if joined), then `"Join a new club"` heading, search input (club/coach/area), filter chips (area, speciality, level, fee range, verified only), coach CTA button, eligible club cards (Limitless pinned first, `"x spots left"` when ≤ 5).
- **Fast Join Form (Part D + G)**:
  - One-screen prefilled join flow (`FastJoinModal` / view), no Pro required.
  - Indian `+91` 10-digit phone, experience level, main goal, age group (feeds `usageTimer` 18+ check), health note, training summary consent + guardian consent for `<18`, optional emergency contact & preferred batch time.
  - Paid club (`monthlyFeeInr > 0`): `"₹<fee>/month to <club name>"` + `"Pay & join"` (preview records preview payment; razorpay uses Route 70/30). Free club (`0`): `"Join <club name>"`.
  - Full club (25/25): `"This club is full (25/25). Join the waitlist?"`.
  - Welcome screen with timings & optional coach WhatsApp button.
- **Coach Earnings & Admin (Part G)**:
  - Coach `Earnings` tab: `"You get 70% · RoundOne 30%"`, monthly totals, payout KYC setup (`"Set up payouts"`, `"Online payments: not set up"` until verified), payments list (student first name, date, amount, status).
  - Admin screen: `"Verify coaches"` list (approve/revoke certificate verification), mark user Pro `"active"` in preview mode, revenue/Pro KPIs (total collected, platform 30% earned, Pro trials started/converted, coaches with payout/KYC issues).
- **Small Fixes (Part H)**:
  - Health disclaimer asked once per local day per user (`localStorage` key `roundone_health_ack_v1_<uid>`), copy updated to `"Asked once a day for your safety."`.
  - Google sign-in errors log `console.error` with Firebase error code and display `"Code: <code>"` in small grey text under friendly message (never for cancelled popup).
  - Test verifying `"Continue with Google"` stays disabled until `"I Understand"` is tapped.

## 3. Cloud Functions & Play Billing Note

- `functions/` contains TypeScript/JS handlers for Razorpay Pro subscriptions (`start_at = now + 30 days`, upfront ₹1), Club plan subscriptions, Razorpay Route linked accounts + 70/30 student fee transfers + proportional refunds, and webhooks (`subscription.activated`, `subscription.charged`, `subscription.halted`, `subscription.cancelled`), plus `functions/README.md`.
- **Android / Google Play Billing Note**:
  - **Student Pro** unlocks digital app features; inside the Android app, Google Play requires **Google Play Billing** (or User Choice Billing in India). Do not render Razorpay Checkout inside the Android WebView/app wrapper—keep Razorpay on the web flow only.
  - **Club monthly fees** pay for an in-person gym membership (the coach's physical service), not digital content; keep on the web flow for now and verify Play Payments policy compliance before Android launch.

## 4. Security Rules & Test Plan

- **Unit tests**: pricing (IN ₹1/30d/₹249/₹1,999; LOW/HIGH 14d free), new Indian user starts Free, existing free trial preserved, 30-day date math (month ends), one ₹1 trial per user, billing preview adapter (Pro + club), club constants (free 30d, ₹500, 25), `splitStudentFee` (paise integer math, odd paise to coach, refund reversal), profile completeness, search filters/listing rules, fast join validation, join without Pro, daily health disclaimer, sign-in error code display & disabled Google button.
- **Emulator rules tests (`npm run test:emulator`)**: P1–P7 (coach cross-club isolation get/list/collectionGroup, user/usageDays/proBilling isolation, proBilling anti-tamper & single-trial, coach cannot set verified/planStatus, student cannot read clubBilling, student cap refusal, expired/cancelled club join refusal, publicClubs key allow-list, payouts/studentPayments isolation & no client writes) + all existing d10 and usage-timer emulator tests.
- **UI tests**: PlansScreen (IN & LOW/HIGH), coach onboarding 3-step flow & buttons on Clubs/Profile, CoachProfileScreen verified badge & achievements, Clubs search & Limitless pinning, Fast Join without Pro, full club waitlist.
- **Final checks**: `npm test`, `npm run test:emulator`, `npm run build:static`.
