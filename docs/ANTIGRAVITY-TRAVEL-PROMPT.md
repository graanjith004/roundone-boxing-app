You are the lead engineer on RoundOne AI, my entry for the Google Startup Buildathon India 2026 (Chennai). I am travelling for the next several hours and cannot answer questions. Work autonomously through every phase below, in order. Do not stop to ask me anything: when something needs me (a login, a real person on camera, a real link), write it down in docs/USER-STEPS.md and move on to the next task.

The prototype submission closes 21 Nov 2026 at 9:00 AM. Everything must be committed and working well before then.

## Read first (before you change anything)

1. docs/HACKATHON-NOTES.md: event rules, submission requirements, judging criteria and the SPARK framework. Every decision you make must help one of the three judging criteria (use of Google tools, business sense, UI/UX).
2. docs/PROGRESS.md: what is already built and verified.
3. .agents/skills/roundone-guardrails/SKILL.md: rules you must never break (key only on the server, score computed in code and never by Gemini, every Gemini call validated with zod and given a deterministic fallback, video never leaves the device, strict TypeScript).
4. docs/MODES.md, docs/STATIC-HOSTING.md, docs/DRILL-DEMO.md.

## Ground rules

- Billing is closed: do NOT use Cloud Run, BigQuery or anything that needs a billing account. Hosting target is Firebase Hosting (free) with `npm run build:static`.
- Use Google tools only: Gemini API (`@google/genai`, key from .env), Gemini TTS, Gemini image generation (Nano Banana), MediaPipe, Firebase Hosting, Google Calendar and Meet links.
- Never print, log or commit the GEMINI_API_KEY or .env. Never edit .env.
- Do not modify tracked data in data/local/*.json. Tests must use the temp copy from test-setup.ts.
- After every phase: run `npm test` and `npm run build:static`. Both must pass before you commit. Commit with a message starting with the phase id (for example `T3: ...`). Then add a dated entry to docs/PROGRESS.md: what changed, what you verified, and what is NOT verified. Be honest; never claim something works if you did not see it work.
- If a phase fails after two honest attempts, write why in docs/PROGRESS.md, revert half-done changes, and continue with the next phase.
- Keep the UI mobile-first (the demo runs on a phone in portrait), dark athletic theme, large tap targets, all text readable at arm's length.

## Phase T0: Clean starting point

- Check `git status`. If the previous "local-first mode switch" work left uncommitted changes, finish it so tests pass, or restore it. data/local/*.json must match the last commit.
- Run `npm test` (expect 76 passing) and `npm run build:static`. Record the result.

## Phase T1: The key showcase moment (most important)

The jury must see this in under 30 seconds: live skeleton on the boxer, then a detected fault, then a spoken correction, then the score going up.

- On the Live Coach screen, when the user taps Start: show the jab-cross DrillDemo (4 frames) for one cycle with the voice line, then start the 3 s calibration, then the round. Add a "Skip demo" button.
- Make the spoken correction and the on-screen fault appear together: the fault name flashes on the skeleton (red joint) at the same moment the voice speaks.
- Unify thresholds: the fault detectors (src/live/detectors.ts, thresholds.ts) and the form score (src/live/formScore.ts, reference.ts) must read from one source, src/live/reference.ts, so they never disagree. Add tests proving that a dropped guard lowers the Guard score AND fires the guard fault.
- Add southpaw support: a Stance toggle (Orthodox / Southpaw) on Live Coach, saved in localStorage, which swaps which hand is jab and cross. Tests for both stances.
- Demo Mode must still work with no camera (the jury's network or camera may fail).

## Phase T2: Drill images with Nano Banana

- Write scripts/generate-drill-images.ts (`npm run generate-images`) that uses the Gemini image model via `@google/genai` and GEMINI_API_KEY to create public/drills/jab-cross/frame-1.png to frame-4.png (guard stance, jab, cross with hip turn, back to guard). One consistent boxer, plain gym background, landscape 4:3, no text in the image. Look up the current image model name in the official Gemini API docs first; do not guess it.
- Skip files that already exist unless `--force` is passed. Run it once. If it fails (quota, model name), write the reason in PROGRESS.md and leave the placeholders.

## Phase T3: Reference standards, honestly labelled

- Create docs/REFERENCE-STANDARDS.md: for each measured element (guard height, elbow tuck, chin position, stance width, jab extension, cross hip rotation) give the value used, the unit (shoulder widths), and where it comes from. Where a value is our own coach estimate, say "coach estimate, to be tuned on real footage". Do not invent citations.
- Make reference.ts point to this document. The on-screen "training estimate" label stays.

## Phase T4: UI/UX polish for the jury

- Home screen: one clear headline ("Your AI boxing coach in your pocket"), one big "Start a round" button, and a short three-step strip (Stand back, Calibrate, Box).
- Round Summary: score first and big, then the three bars, then one top fix with its drill, then the DrillDemo.
- Add a first-run camera help card: phone at chest height, 2 to 3 metres away, whole upper body visible, good light.
- Check every screen at 390 x 844. No horizontal scroll, no overlapping text, every button at least 44 px.
- Loading and error states for camera permission denied, model still downloading, and no person detected.

## Phase T5: Data and AI story (Ask Your Data, static mode)

- In static mode, Ask Your Data must show the 5 saved demo questions as tappable chips with their answers and a small "Answer from saved BigQuery run" label.
- Coach View: make the gym-owner value obvious (which boxers improved most this month, who keeps dropping their guard). Use the bundled synthetic data and label it "sample data".

## Phase T6: Agent skills (judging criterion 1: use of Google tools)

- Add a second skill, .agents/skills/roundone-release-check/SKILL.md, with a short description and a scripts/ folder. Its script runs tests, the static build, checks that dist/ has no API key or .env content, checks dist/ size, and prints a pass/fail table. Follow progressive disclosure: short description at the top, details below.
- Add a third skill, .agents/skills/roundone-demo/SKILL.md, describing exactly how to run the 3-minute jury demo (steps, fallbacks if the camera fails).
- Run the release-check skill and commit its output to docs/RELEASE-CHECK.md.

## Phase T7: Firebase Hosting deploy

- Try `firebase --version`. If the Firebase CLI is installed and already logged in, run `firebase use roundone-ai-live` (create .firebaserc only if that project exists), then `npm run build:static` and `firebase deploy --only hosting`. Open the hosted URL and confirm the app loads, the "Static demo" badge shows, and the pose model files load over HTTPS.
- If not logged in or the project does not exist, do NOT try to log in. Write the exact commands in docs/USER-STEPS.md for me to run when I return.

## Phase T8: Honest README and submission pack

- Rewrite README.md: problem, who pays (boxers, gyms, coaches), how it works, the Google tools used and where, how to run (local, static, deploy), privacy (video stays on the phone), and an honest "Who built what" section: Antigravity agent (Gemini), Claude in VS Code (allowed by the mentor while credits were pending), and me. Say clearly what is a training estimate and what is synthetic data.
- Create docs/SUBMISSION.md with: the live link (or "pending deploy"), a SPARK answer for each letter (Significance, Potential, AI relevance, Realistic, Key showcase), a simple business model (free app with limited rounds, paid monthly plan for boxers, gym dashboard per seat, coach booking commission; mark prices as assumptions), and a 3-minute demo video script with timings.
- Create docs/PITCH-POINTS.md: 8 to 10 slides' worth of bullet points matching the dashboard deck template (problem, solution, demo, AI, market, business model, traction or validation plan, team, ask).

## Phase T9: Stretch (only if T0 to T8 are done and committed)

1. Tamil and English UI strings with a language switch; spoken fixes in Tamil using Gemini TTS.
2. Gemini Live API voice coach (talk back to the coach between rounds), behind a feature flag, with the existing voice as the fallback.

## Final report

When you finish (or run out of time), update docs/PROGRESS.md with a short table of every phase T0 to T9: Done / Partly / Not done, what was verified, and what I must do myself. Keep docs/USER-STEPS.md as a numbered checklist I can follow in 15 minutes: real-person camera test on my phone, Firebase login and deploy, real coach booking and Meet links in src/config/coach.config.json, deck PDF, video upload, and submission before 9:00 AM.
