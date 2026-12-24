# RoundOne Release Candidate Report (`feat/release-candidate`)

- **Branch**: `feat/release-candidate` (branched from `feat/marketplace-v3` at `bd37b3a`)
- **Worktree**: `C:/Users/raanj/.gemini/antigravity/worktrees/round-ai/release_candidate_marketplace`
- **Status**: Local commits only (not pushed, not deployed, not merged into `main` or `feat/marketplace-v3`)

---

## 1. Commits

| Part | Commit | Summary |
| :--- | :--- | :--- |
| Base | `bd37b3a` | `feat/marketplace-v3` baseline |
| Part 1 | `8883c2c` | Fix all 34 TypeScript errors across app (`App.tsx`, `ClubsScreen.tsx`, `CoachPortalScreen.tsx`) and tests |
| Part 2 | `eb50c9e` | Pass real loaded club name to `ProgressScreen` with regression test (`src/__tests__/progressClubName.test.tsx`) |
| Part 3 | `4ff113f` | Merge `feat/pro-trial-coach-profiles` (`a6baf17`): Pro ₹1 30-day trial, club search, fast join, unified pricing, v3 coach profiles, stricter Firestore rules & emulator tests |

---

## 2. Verification & Test Counts

Baseline from `feat/marketplace-v3` (`bd37b3a`): **34 `tsc` errors**, **391 unit tests**, **21 emulator tests**.

| Stage | `npx tsc --noEmit` | `npm test` (Vitest) | `npm run test:emulator` | `npm run build:static` |
| :--- | :---: | :---: | :---: | :---: |
| Baseline (`bd37b3a`) | 34 errors | 391 passed | 21 passed | Pass |
| After Part 1 (`8883c2c`) | **0 errors** | **391 passed** (72 files) | **21 passed** (4 files) | **Pass** |
| After Part 2 (`eb50c9e`) | **0 errors** | **392 passed** (73 files) | **21 passed** (4 files) | **Pass** |
| After Part 3 (`4ff113f`) | **0 errors** | **404 passed** (74 files) | **26 passed** (5 files) | **Pass** |

### Notes on Part 1 & Part 2 Fixes
- **Part 1 (`ClubsScreen.tsx`)**: Wired `isClubFull` and `PILOT_CLUB_FULL_MESSAGE` into `ClubsScreen` (pilot non-subscriber club-full notice and `handleJoinCurrentClub` guard) instead of deleting the imports.
- **Part 1 (`CoachPortalScreen.tsx`)**: Replaced invalid `'update_club'` `FirestoreActionContext` with the existing `'club_edit'` context (which already returns `'Could not save your club details. Please check your connection and try again.'`) and typed `createdList: FirestoreClubVideoDoc[]`.
- **Part 1 (Tests)**: Removed unused `React` imports across 13 test files, added missing required fields (`coachShareConsent: null` on `FirestoreUserDoc`, `memberId`/`status` on `ClubMembership`, valid `CameraStats` fields + `REFERENCE_SOURCE`), removed invalid `email` property from `FirestoreAdminDoc` literals, and wrapped `flushed.push(p)` in block bodies in `usageTimer.test.ts`. No `any`, no `@ts-ignore`/`@ts-expect-error`, no looser `tsconfig`, no deleted or skipped tests.
- **Part 2 (`App.tsx` + `src/__tests__/progressClubName.test.tsx`)**: Added a regression test that failed before the fix (`progress-club-attendance` did not render when `clubName` was `null`), then resolved `progressClubName` from `loadedClubDocs` / `accessibleClubs` in `App.tsx` so the test passes.

---

## 3. Resolution of the 10 Merge Conflicts

1. **`firestore.rules`**
   - **`users/{uid}` (`joinAuthOk`)**: Kept the stricter intersection of both branches — requires `isClubActive(...) && isClubPlanEntitled(...)` AND `(isPilotApprovedClub(...) || isSubscribed || hasAcceptedCodeInvite || hasOwnerInvite)`.
   - **`clubs/{clubId}/members/{memberUid}` (`create`)**: Kept `HEAD`'s stricter rule (already checks `isClubActive && isClubPlanEntitled && clubHasStudentCapacity` plus pilot approval / subscription / invite).
   - **`proBilling/{uid}` & `clubBilling/{clubId}`**: Tightened beyond `a6baf17` so `allow create: if isAdmin();` (no client can give themselves Pro, a trial, or a second ₹1 trial). Users may only cancel an existing `proBilling` doc (`proStatus == 'cancelled'`, keys restricted to `['proStatus', 'updatedAt']`) and cannot delete it.
   - **`coachProfiles`**: Removed `a6baf17`'s duplicate `match /coachProfiles/{uid}` block; kept marketplace v3's `match /coachProfiles/{coachUid}` and also blocked non-admins from setting `verified: true` alongside `badges`, `checkedCertificates`, `isFoundingCoach`, `strikeCount`, `hiddenFromSearch`, `pausedForReview`.
   - **`coachPayouts/{coachUid}` & `studentPayments/{paymentId}`**: Kept strict `allow create, update, delete: if isAdmin();` so no user can give themselves a coach payout or fabricate a payment record.
   - Added/updated emulator tests in `tests/emulator/proTrialCoachProfiles.emulator.test.ts` verifying that self-Pro, self-trial, second ₹1 trial, deleting `proBilling`, self-verifying `coachProfiles`, and self-writing `coachPayouts`/`studentPayments` are all denied.

2. **`functions/package.json`**
   - Kept `HEAD` (`roundone-functions`, ESM `"type": "module"`, `ffmpeg-static`, `firebase-admin ^13.0.0`, `firebase-functions ^6.1.0`). Dropped `a6baf17`'s `"razorpay": "^2.9.4"` dependency to stay strictly in preview mode.

3. **`functions/src/index.ts`**
   - Kept `HEAD` (server-side long video cutting + `generateVideoSubtitles` export). Dropped `a6baf17`'s live `https://api.razorpay.com/v1` Cloud Functions so there are no live Razorpay keys or payment API calls.

4. **`src/App.tsx`**
   - Kept `HEAD`'s pilot health disclaimer (`hasAcceptedHealthDisclaimerToday` / `markHealthDisclaimerAcceptedToday`), `clubJoinHistoryIso`, and `showMarketplacePreview={true}` on `PlansScreen`.
   - Brought over `publicClubs`, `coachProfilesByUid` (keyed by v3 `coachUid`), `hasUsedProTrial`, `handleStartProTrial`, `handleCancelPro`, `handleFastJoinClub` (without duplicate `recordPreviewStudentClubFeePayment`), `handleJoinWaitlist`, and `handleStartCoachClub`.
   - Removed duplicate `coach_profile` / `coach_earnings` tab mappings.

5. **`src/components/AuthGateScreen.tsx`**
   - Kept `HEAD`'s `[RoundOne Auth]` logging and `data-testid="auth-error-code"` (which suppresses error codes for cancelled popups `auth/popup-closed-by-user` and `auth/cancelled-popup-request`).

6. **`src/lib/firebase.ts`**
   - Kept `HEAD`'s `auth/invalid-email` and `auth/invalid-action-code` / `auth/expired-action-code` handlers (for Email link sign-in in Marketplace v3).

7. **`src/lib/firestoreStore.ts`**
   - Merged `FirestoreClubMemberDoc` fields from both branches so pilot (`ageGroup`, `GuardianConsentRecord`, `joinedVia`) and Fast Join (`phone`, `experienceLevel`, `mainGoal`, `hasMedicalCondition`, `medicalNote`, `emergencyContactName`, `emergencyContactPhone`, `preferredBatchTime`) coexist cleanly.
   - Merged `createMemoryStoreBackend` state (`pilotApprovedCount` + `proBillings`, `clubBillings`, `coachProfiles`, `publicClubs`, `waitlists`).
   - Adapted `coachProfiles` backend methods and `saveCoachProfileAsCoach` to v3's `CoachProfileDoc` (`coachUid`, admin-only `badges` and `checkedCertificates`).
   - Removed duplicate `StudentPaymentDoc` / `CoachPayoutDoc` / `verifyCoachQualificationAsAdmin` / `recordPreviewStudentClubFeePayment` store methods.

8. **`src/screens/AdminScreen.tsx`**
   - Kept `HEAD`'s pilot club approval/verify controls and v3's `AdminCoachVerificationPanel`.
   - Brought over `a6baf17`'s **Pro ₹1 Trial & Billing Preview** summary (trials started, Pro active/converted, admin `Mark Active` / `Cancel Pro` buttons).
   - Dropped `a6baf17`'s duplicate "Verify coaches" section and duplicate `studentPayments` / `coachPayouts` KYC tables.

9. **`src/screens/ClubsScreen.tsx`**
   - Kept all `HEAD` pilot & Marketplace v3 props/panels (`StudentMarketplaceSection`, `ClubLimitsNotice`, `ClubPageDetails`, `StudentFeeCard`, `StudentRequestsCard`, `pilotMode`, `isClubFull`).
   - Brought over `a6baf17`'s club search bar/filters (`PublicClubDoc`), Fast Join modal (`FastJoinModal`), 3-step `ClubOnboardingWizard`, and full-club waitlist CTA.
   - Replaced `a6baf17`'s duplicate `CoachProfileScreen` with v3's `CoachPublicProfileCard` inside a back/join wrapper.

10. **`src/screens/PlansScreen.tsx`**
    - Kept `HEAD`'s `pilotMode` view ("Free during the pilot" + `MarketplacePlansPanel` preview).
    - Brought over `a6baf17`'s non-pilot Pro ₹1 for 30 days flow (`hasUsedProTrial`, `onStartProTrial`, `onCancelPro`, `handleStartProTrial`, `handleCancelPro`).

---

## 4. Pricing, Payments & Money Records Decisions

- **Single Source of Truth for Prices**:
  - `src/config/pricing.ts` is the single source for `PRO_TRIAL_PRICE_INR` (`1`), regional `trialDays` (`IN: 30`, `HIGH: 14`, `LOW: 14`), `subscriptionMonthly` (`IN: 249`, `HIGH: 9.99`, `LOW: 3.99`), `subscriptionYearly` (`IN: 1999`, `HIGH: 59.99`, `LOW: 29.99`), `CLUB_PLAN_PRICE_MONTHLY_INR` (`500`), `COACH_REVENUE_SHARE` (`0.70`), and `PLATFORM_REVENUE_SHARE` (`0.30`).
  - `src/config/marketplace.ts` now imports these directly from `./pricing` (including setting `REGIONAL_PRO_PRICING.IN.introFirst30DaysPrice = PRO_TRIAL_PRICE_INR` and `trialDays = 30`). Added assertions in `src/lib/__tests__/marketplacePart6.test.tsx` guaranteeing the two configs never disagree.
- **Payments Preview Mode & Android Guard**:
  - `src/lib/billing.ts` keeps `getBillingMode()` locked to `'preview'` and refuses any live payment API calls if `mode === 'razorpay'` is forced. `isAndroidAppWebView()` continues to explicitly block Razorpay Checkout in Android WebView/TWA.
- **`coachPayouts` & `studentPayments` vs v3 Money Records**:
  - **Kept v3's money records**: `clubs/{clubId}/fees` + `clubs/{clubId}/receipts` (`src/lib/pilotFees.ts`) for direct-UPI club fees and `bookings/{bookingId}` (`src/lib/marketplaceBookings.ts`) for 70/30 marketplace booking math & payout holds.
  - **Dropped from app UI/store**: `CoachEarningsPanel.tsx`, `CoachPayoutDoc`, `StudentPaymentDoc`, and `recordPreviewStudentClubFeePayment` (which duplicated v3's fee/booking records and targeted Razorpay Route transfers).
  - **Kept in `firestore.rules`**: Locked-down `match /coachPayouts/{coachUid}` and `match /studentPayments/{paymentId}` (`allow create, update, delete: if isAdmin();`) as defense-in-depth so no client can write a payout or fake payment doc.

---

## 5. What Was Dropped

- `src/components/CoachProfileEditorPanel.tsx` — duplicate of v3's `src/components/marketplace/CoachProfileEditor.tsx`
- `src/screens/CoachProfileScreen.tsx` — duplicate of v3's `src/components/marketplace/CoachPublicProfileCard.tsx`
- `src/components/CoachEarningsPanel.tsx` — duplicate earnings/payout panel for Razorpay Route (`coachPayouts` / `studentPayments`)
- `functions/README.md` and `a6baf17`'s Razorpay Cloud Functions in `functions/src/index.ts` & `razorpay` dependency in `functions/package.json` — live payment API integration not permitted in preview mode
- Duplicate `CoachProfileDoc` interface in `src/lib/coachProfiles.ts` (now re-exports v3's `CoachProfileDoc` from `src/lib/coachProfile.ts`, with missing optional fields `headline`, `yearsBoxing`, `specialities`, `languages`, `introVideoUrl`, `whatsappNumber`, `showWhatsappOnWelcome` added to v3's type)
- Duplicate `match /coachProfiles/{uid}` rule in `firestore.rules`
- Duplicate "Verify coaches" qualification UI in `AdminScreen.tsx` and `profile`/`earnings` sub-tabs in `CoachPortalScreen.tsx`

*(No existing unit or emulator tests were dropped; the `CoachProfileScreen` UI test in `proTrialAndCoachProfiles.test.tsx` was updated to test v3's `CoachPublicProfileCard` instead of the removed duplicate screen.)*

---

## 6. Still Open

1. **`approvalOrderIndex` (Founding Coach)**: Left open — not invented. Needs an authoritative server/admin assignment strategy when Founding Coach ordering (first 50 approved coaches) is enabled.
2. **Translations (Tamil / EN)**: New Pro ₹1 trial, club search, fast join, and onboarding wizard strings brought over from `feat/pro-trial-coach-profiles` are currently English-only; Tamil translations remain an open item.
3. **Pro ₹1 trial backend activation (when exiting preview mode)**: Currently `firestore.rules` denies client `create` on `proBilling/{uid}` (preventing self-granted Pro/trials). When live billing or server-mediated preview is turned on, an authenticated backend endpoint / Admin SDK function (with Google Play Billing on Android and Razorpay/web billing on web) must create `proBilling/{uid}` after payment verification.
4. **Live payment integration**: Intentionally left in preview mode (`PILOT_MODE = true`, `getBillingMode() === 'preview'`, no live Razorpay keys or API calls).
