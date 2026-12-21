# Phase 1 pilot plan (now to Pongal, 14 Jan 2027)

Built by Claude on branch `claude/pilot-phase1-build-4a21ca` (stands in for `feat/pilot-phase1-build`),
starting from tag `benchmark-live-2026-12-20` (`3c0323f`, the live bundle `index-BLT57vir.js`).

Pilot rule everywhere: RoundOne never takes, holds or moves money. No payment gateway, no card, bank
account or PAN fields. Fees are paid by the student straight to the coach's own UPI ID; RoundOne only
records what the coach marks as paid.

## Status words used for clubs

| `clubs/{id}.status` | Meaning | Who sets it |
|---|---|---|
| `pending` | New club, waiting for RoundOne. Hidden from everyone but its coach and admins. | Coach, on create only |
| `active` + `pilotApproved: true` | Approved pilot club. Listed in Clubs search, open to one-tap join. | Admin only |
| `active` (no `pilotApproved`) | Club made before the pilot. Works as before (invite links only), not listed, not counted in the 5. | Existing data |
| `rejected` | Turned down by an admin. Hidden, nobody can join. | Admin only |
| `disabled` | Switched off by its coach or an admin (unchanged behaviour). | Coach or admin |

`pilotStats/clubs { approvedCount, lastClubId }` counts approvals made in the pilot. The rules only let an
admin approve a club in the same batch that adds 1 to this counter, and never past 5.

## Data shape

| Path | Fields | Part |
|---|---|---|
| `users/{uid}` | `roleChosenAt`, `role` (`boxer` = student, `coach`), `coachAlsoTrains`, `waiverAcceptedVersion`, `waiverAcceptedAt` | 10, 12 |
| `trials/{uid}` | unchanged; `trialStartIso` is the first sign-in used for the 14-day AI trial | 1 |
| `clubs/{id}` | `status`, `pilotApproved`, `approvedAt`, `approvedByUid`, `verified`, `rejectedReason` (admin only) | 3 |
| `clubs/{id}` | page: `coverUrl`, `coachPhotoUrl`, `bio` (≤500), `batches[{days,from,to}]`, `address`, `mapsUrl`, `whatsappEnabled`, `whatsappNumber`, `clubCode` | 4, 8 |
| `clubs/{id}/videos/{vid}` | adds `startSec`, `endSec` (numbers or null) | 5 |
| `clubs/{id}/members/{uid}` | adds `ageGroup`, `guardianConsent { agreed, name, phone, sparring, agreedAt }`, `joinedVia` | 6, 10 |
| `clubs/{id}/attendance/{YYYY-MM-DD}` | `{ date, present: { uid: true }, updatedAt }` coach only | 7 |
| `clubs/{id}/attendanceByStudent/{uid}_{YYYY-MM}` | `{ uid, clubId, month, days: { 'YYYY-MM-DD': true } }` the student's own copy, written in the same batch | 7 |
| `clubs/{id}/settings/fees` | `{ monthlyFeeInr, upiId, payeeName, dueDay }` | 8 |
| `clubs/{id}/settings/requests` | `{ sparringEnabled, reviewEnabled, cancellationRule, cancelWindowHours }` | 9 |
| `clubs/{id}/fees/{YYYY-MM}_{uid}` | `{ uid, clubId, month, amountInr, status: due/student_paid/paid, studentSaidPaidAt, paidAt, paidDate, method: upi/cash, upiRef, receiptSerial }` | 8 |
| `clubs/{id}/counters/receipts` | `{ count }` goes up by exactly 1 per receipt | 8 |
| `clubs/{id}/receipts/{serial}` | `{ serial, number, clubId, clubName, coachName, uid, studentName, month, amountInr, method, upiRef, paidDate, createdAt, note }` | 8 |
| `clubs/{id}/requests/{rid}` | `{ id, clubId, type: sparring/review, studentUid, studentName, date, batch, videoUrl, note, status, declineReason, waiverVersion, waiverAcceptedAt, createdAt, updatedAt, cancelledAt }` | 9 |
| `clubGifts/{clubId}` | `{ clubId, ownerUid, createdAt }` create once | 13 |
| `coachUploads/{uploadId}` | `{ clubId, ownerUid, status: queued/processing/ready/failed, message, timestamps, sourcePath, clipIds }` | 14A |
| Storage `coachUploads/{clubId}/{uploadId}/source.<ext>`, `clips/{clubId}/{clipId}.mp4` | long upload and the cut clips | 14A |

Receipt serial: `<CLUBCODE>-<YYYY>-<0001>`. `CLUBCODE` is the first letters of the club name (A–Z, 3–6
letters, saved once as `clubCode`). The number never resets and never skips: it comes from one
transaction that reads `counters/receipts`, adds 1, writes the receipt and marks the fee paid.

## Screens

- Plans (pilot): "Free during the pilot", what is free for everyone, AI trial days left, "Join a club to keep AI tracking". No prices, no buy buttons.
- Train → Drills: GIF drill cards (name, 3 steps, Start timer) and the round timer, for every signed-in user.
- Admin → Pilot clubs: pending/approved/rejected lists, Approve, Reject, Verified switch, "x / 5 pilot clubs approved".
- Coach → Club: club page editor (cover, coach photo, bio, batches, location, WhatsApp), verification status, QR invite card, gift card, fee settings, request settings.
- Coach → Videos: start/end (mm:ss) trim with Preview; "How to upload a long video"; YouTube timestamps importer; long-video upload (14A).
- Coach → Students: list with age group, joined, last training, attendance this month, AI progress shared or not; attendance Today view with date picker.
- Coach → Fees: month view with Due / Student says paid / Paid, Send reminder (WhatsApp, English + Tamil), Mark paid → receipt.
- Coach → Requests: Confirm, Decline (reason), Done, No-show.
- Club page (student): cover, coach, bio, timings, location, WhatsApp, videos, fee card with Pay with UPI + QR + "I have paid", receipts, request sparring/review, Leave club.
- Join landing: `/join?club=<id>` opens the club page with one big "Join <club>" button (+ the under-18 step).
- Profile → Help & FAQ (English + Tamil). Profile → role switch, "I also train" switch for coaches.
- Role chooser after sign-in: "I am a student" / "I am a coach".
- Progress: "8 sessions this month at <club>".
- Receipt page: print-friendly, "Save as PDF" from the browser.

## Security rules (firestore.rules)

- A coach reads and writes only the subcollections of clubs they own (`isClubOwner`): members, attendance, fees, receipts, counters, requests, settings. Another coach gets nothing (get, list or collection group).
- A student reads only their own `attendanceByStudent`, `fees`, `receipts` and `requests` (doc field `uid`/`studentUid` must equal theirs; list queries must filter on it), plus their club's page and `settings/*`.
- Only admins change `status`, `verified`, `pilotApproved`, `approvedAt`; approving needs the counter to go up by 1 and stay ≤ 5.
- A new coach club must be created `pending`. Joining a `pending`, `rejected`, `disabled` or full (25) club is refused.
- Open (one-tap) join needs: the club approved and active, room under 25, `studentCount` raised by exactly 1 in the same batch, and guardian consent on the member doc when the user is not marked adult.
- Receipts: create only by the club owner with the counter going up by exactly 1 in the same transaction and the receipt number equal to the new count; update and delete only by an admin.
- Fee and settings docs use `keys().hasOnly([...])`, so no card, bank account or PAN field can be stored.
- Requests: the student creates their own (`status == 'requested'`, waiver fields for sparring) and can only cancel; the coach can only confirm, decline, done or no-show.
- A `coach` role on the user doc grants nothing by itself; everything is keyed on club ownership.

## Tests

Unit (Vitest): trial math and "later end date wins"; pilot caps; soft-trim for YouTube and MP4; UPI link
builder and UPI ID check; receipt serial; request status flow and late-cancel; under-18 join gate;
disclaimer once a day; YouTube timestamp parser; 14A cut plan and status transitions.

Emulator (real rules): every rule above, Coach A vs Coach B on get/list/collection-group, the 5-club and
25-student caps, receipt counter only +1, gift create once, Storage upload/read rules.

UI: Plans shows "Free during the pilot" and no prices; Drills and timer work after the trial; QR renders;
one-tap join and leave; attendance tap; Mark paid gives 0001 then 0002; sparring needs the waiver tick.

## Existing tests that had to change

- `appNavigation.test.tsx`: two tests still expected the price card and the club plan Subscribe button
  that pilot mode already hides (8a9a42a). They now check the beta Plans screen and use Save club details.
- Emulator tests that make a new club and then have a student join it now approve the club first
  (an admin step), because a new club now starts `pending` and the spec forbids joining a pending club.

## TODOs for Raanjith

- Gift (Part 13): the gift itself is not decided. The card says "Gift details coming soon".
- Sparring waiver (Part 10): a lawyer should review the waiver text before Phase 2.
- Clubs made before the pilot with status `active` keep working by invite link but are not counted in the
  5 and are not listed in search. Review them in Admin and approve or disable them.

## Part 14A: Deploy command and expected monthly cost (5 pilot clubs)

Do NOT deploy until reviewed. When ready:
```bash
cd functions && npm install && npm run build && cd ..
firebase deploy --only functions,storage --project roundone-ai-live
```

Expected monthly cost for 5 pilot clubs (Blaze plan, region `asia-south1`):
- **Cloud Functions (2nd gen, 2 GiB, Node 20):** ~10–20 long videos/month across 5 clubs, ~60–120s processing each → well within the 400,000 GB-seconds/month free tier (~₹0–₹50/mo).
- **Cloud Storage:** Source file is deleted immediately after clips are created. ~150–300 short 720p clips across 5 clubs (~3–5 GB total storage, ~10–20 GB/mo egress for 125 students) → ~₹150–₹400/month (within or slightly above the 5 GB storage / 1 GB/day egress free tier).
- **Total expected Blaze cost for 5 clubs:** ~₹0–₹450/month.

## Problems found while building

(filled in per part below)
