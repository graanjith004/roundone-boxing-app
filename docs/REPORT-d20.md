# RoundOne d20 Report: Honest AI Training, Kind Voice, Coach Trust Page

**Branch:** `feat/release-candidate` (built on top of d19 commit `39a8463`, no push/deploy/merge to `main`, no payment API calls)

> **Important accuracy note:** All pose, gate, punch, score, and cue accuracy numbers below were verified on **simulated landmark movement only**. Real phone-camera landmark recordings (collected via `?debug=1` using [`docs/LANDMARK-RECORDING-GUIDE.md`](./LANDMARK-RECORDING-GUIDE.md)) are still required to tune the coach-estimate thresholds in `src/live/reference.ts`.

---

## 1. Commits (One Per Part)

| Part | Commit | Summary |
|---|---|---|
| Part 1 | `cfb6bb2` | `LightGate`, `BodyGate`, `PostureGate`, Seated mode, `MotionGate`, `RoundController`, and Part 1 unit tests |
| Part 2 | `3d75ff3` | 2D `PunchMachine` (`guard -> out -> peak -> back`), `PUNCH_MACHINE_CONFIG`, elimination of Z-only false punches and invented hips |
| Part 3 | `b308d58` | Honest `Scorer` (`—` before 5 valid punches, no missing-joint inflation, `Not measured` breakdown, placeholder-name removal, `older scoring` history separation) |
| Part 4 | `1124b7c` | `evaluateRoundPass` (`Watch again` / `Try again` / camera-view notice), `CopyTheCoachCard` (5 slow reps), named `?debug=1` landmark recorder, and `docs/LANDMARK-RECORDING-GUIDE.md` |
| Part 5 | `e6416b4` | `CueDirector` (priority order, 6s/20s/max-2 rules, one focus per round), warm EN/TA lines (`TODO(ta-review)`), calmer TTS voices (`Aoede`/`Charon`), `Voice: On / Only important / Off` |
| Part 6 | `92ad9c5` | Compact `StudentProgressSummary` model, upgraded Coach Monitor (search, sort, `Needs help` / `Inactive 7 days`, detail drawer, private notes, feedback, `Has not shared progress` + `Ask to share`), Firestore privacy rules + emulator tests |
| Part 7 | `43b8953` | Coach `My page` tab (`What I'm doing now` with 60-day auto-hide, Showcase up to 10 posts, `Added by coach` / `Checked by RoundOne` trust labels, `New on RoundOne`, `My prices` via `calculateBookingPrice`, `My offers` 5–50% from coach share without Pro stacking, `How you earn`, `Preview as student`, `Your coach` in Train), Firestore price/offer/booking rules + emulator tests |
| Docs & polish | *(this commit)* | `coach_my_page` tab routing fix, `MY PAGE` header fix, 375px verification screenshots (`docs/screenshots/d20/`), and `docs/REPORT-d20.md` |

---

## 2. Verification & Test Counts

- **TypeScript (`npx tsc --noEmit`):** 0 errors
- **Unit & UI tests (`npm test`):** **90 test files passed / 480 tests passed**
- **Firebase Emulator security & rules tests (`npm run test:emulator` — Auth, Firestore, Storage):** **9 test files passed / 35 tests passed**
- **Static build (`npm run build:static`):** Passed (`dist/` built cleanly)

---

## 3. Landmark Simulation Results Table (Simulated Movement Only)

| 60-second simulated case | Punches counted | Score shown | Result | Test file |
|---|---|---|---|---|
| Sitting, chin on hand, depth jitter `0, 0.05, 0.10, 0.15` (`roundone-still-person-simulation.ts`) | `0` (all 4 configs) | `none` (`null` / `—`) | **PASS** | `src/live/__tests__/d20Part2Punches.test.ts` |
| Standing in guard, still | `0` | `none` (`null` / `—`) | **PASS** | `src/live/__tests__/d20Part2Punches.test.ts` |
| Touching face, fixing glasses, scratching | `0` | `none` (`null` / `—`) | **PASS** | `src/live/__tests__/d20Part2Punches.test.ts` |
| Walking in and out of view | `0` | `none` (`null` / `—`) | **PASS** | `src/live/__tests__/d20Part2Punches.test.ts` |
| Person dark with bright window behind | paused (`light` gate: `"The light is behind you. Turn to face it."`) | `none` (scoring paused) | **PASS** | `src/live/__tests__/d20Part1Gates.test.ts` |
| 10 clear jabs + 10 clear crosses (45°, orthodox & southpaw) | `10` jabs, `10` crosses (within `9–11`) | shown (`> 0`) | **PASS** | `src/live/__tests__/d20Part2Punches.test.ts` |
| Good guard throughout 60s | — | no `"Bring your gloves back to your cheeks."` cue | **PASS** | `src/live/__tests__/d20Part5CueDirector.test.ts` |
| Any round (sustained dropped hands 120s) | — | max `2` spoken cues, `>= 20s` repeat gap, `>= 6s` global gap, silent on-screen after cap | **PASS** | `src/live/__tests__/d20Part5CueDirector.test.ts` |
| Not passed opens **Watch again** | — | `"Not there yet..."` + **Watch again** callback triggered | **PASS** | `src/live/__tests__/d20Part4PassAndCopy.test.tsx` |
| Missing joints (hidden hips / legs) | — | Never raises score; hidden components show `"Not measured"` | **PASS** | `src/live/__tests__/d20Part3Scorer.test.ts` |
| Privacy rules (consent, under-18 guardian consent, revoke/leave, Coach A vs B, 14-day non-member, no video fields) | — | All enforced in `firestore.rules` | **PASS** | `tests/emulator/d20Part6MonitorPrivacy.emulator.test.ts` |
| Coach page, price/offer bounds, immutable booking price | — | All enforced in `firestore.rules` | **PASS** | `tests/emulator/d20Part7CoachPage.emulator.test.ts` |

---

## 4. Voice Audio Files Status (`GEMINI_API_KEY` Not Present)

`GEMINI_API_KEY` was **not** set in this worktree environment, so `scripts/generate-voice.ts` was updated (warmer lines + calmer voices `Aoede` female and `Charon` male + new gate/praise cues in EN and TA marked `TODO(ta-review)`), and audio generation was **not** run.

### Missing WAV files to generate with `npm run generate-voice -- --force` once `GEMINI_API_KEY` is configured:
- **`public/voice/female/` (EN missing):** `cue-light.wav`, `cue-posture.wav`, `cue-ready.wav`, `cue-nice-fix.wav`, `cue-good-punch.wav`, `fix-elbows.wav`, `fix-chin.wav`, `fix-stance.wav`, `fix-jab_reach.wav`, `fix-jab_guard.wav`, `fix-jab_elbow.wav`, `fix-cross_reach.wav`, `fix-cross_hip.wav`, `fix-cross_guard.wav`, `fix-guard_return.wav` (plus re-recording existing `cue-*.wav` / `fix-hands.wav` / `sample.wav` with `Aoede`).
- **`public/voice/male/` (EN missing):** `cue-light.wav`, `cue-posture.wav`, `cue-ready.wav`, `cue-nice-fix.wav`, `cue-good-punch.wav`, `fix-hands.wav`, `fix-elbows.wav`, `fix-chin.wav`, `fix-stance.wav`, `fix-jab_reach.wav`, `fix-jab_guard.wav`, `fix-jab_elbow.wav`, `fix-cross_reach.wav`, `fix-cross_hip.wav`, `fix-cross_guard.wav`, `fix-guard_return.wav` (plus re-recording existing files with `Charon`).
- **`public/voice/female/` & `public/voice/male/` (Tamil `-ta.wav`):** All 23 Tamil cue/fix files (`*-ta.wav`) are missing and need generation once native Tamil review (`TODO(ta-review)`) is complete.

---

## 5. 375px Mobile Click-Through & Screenshots (`docs/screenshots/d20/`)

Clicked through at **375×812** against live Firebase Auth & Firestore emulators:
1. `docs/screenshots/d20/01-student-train-your-coach.png` — Student `Train` screen with `"Your coach"` link, Guided Plan / Train with AI / Drills tabs, Day 1 of 30.
2. `docs/screenshots/d20/02-student-train-with-ai-seated-voice.png` — Student `Train with AI` setup showing `Standing / Seated (arms only)`, `VOICE: On / Only important / Off`, `STANCE: Orthodox / Southpaw`, `CAMERA ANGLE: 45° (Best) / Side / Front`.
3. `docs/screenshots/d20/03-coach-my-page.png` — Coach `My page` first tab with `"Preview as student"`, missing-items checklist, `"What I'm doing now"`, `"Showcase (0/10)"`, `"Added by coach"` trust labels.
4. `docs/screenshots/d20/04-coach-my-page-student-preview.png` — Coach `"Preview as student"` view showing `"New on RoundOne"`, `"1-on-1 Coaching: ₹1150"`, and `"Preview: no payment is taken"`.
5. `docs/screenshots/d20/05-coach-monitor-progress.png` — Coach `Monitor` tab showing search/sort, consenting student (`Priya`, `4/30 days`, `54/100`, `Needs help`, `Inactive 7 days`, expanded detail with private note & Send feedback) and non-consenting member (`Kiran`, `"Has not shared progress"`, `"Ask to share"`).

### What was NOT checked
- Real physical webcam / human movement testing (headless Chrome has no physical camera; accuracy is tested on simulated landmarks only until `?debug=1` recordings are collected).
- Generating WAV files via live Gemini TTS API (`GEMINI_API_KEY` not present in worktree).
- Native Tamil speaker review of new warm Tamil lines (marked `TODO(ta-review)` in `src/live/cueDirector.ts`, `src/lib/audioQueue.ts`, and `scripts/generate-voice.ts`).
- Live production Firebase deployment or payment APIs (explicitly prohibited by terms).

---

## 6. Deployment Checklist (When Approved by Raanjith)

1. Deploy updated **`firestore.rules`** (adds `hasValidStudentShareConsent` with under-18 `guardianConsent`, `clubs/{clubId}/studentSummaries/{studentUid}`, `clubs/{clubId}/coachNotes/{studentUid}`, `coachProfiles` price/offer/rating protections, and immutable booking price fields).
2. Run **`npm run generate-voice -- --force`** with `GEMINI_API_KEY` configured (after Tamil copy review) to populate all EN + TA WAV files in `public/voice/female/` and `public/voice/male/`.
3. Rebuild and deploy static web bundle (`npm run build:static`).
4. Collect real 60-second landmark recordings using `?debug=1` and [`docs/LANDMARK-RECORDING-GUIDE.md`](./LANDMARK-RECORDING-GUIDE.md) to tune the coach-estimate thresholds in `src/live/reference.ts`.
