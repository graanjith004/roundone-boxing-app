# Prompt: turn RoundOne into "RoundOne AI" for the Startup Buildathon demo

Paste everything below the line into Claude Code, started in `C:\Users\raanj\boxing-app`.

---

You are working on **RoundOne**, my Expo boxing workout app in this folder. I entered it in **Startup Buildathon India 2026** (Google + Hack2skill) as **RoundOne AI**, a phone boxing coach that watches me train, corrects me live and tracks my progress. If shortlisted (emails by 18 Nov), I build and present a working demo at the City Buildathon in Chennai on **20–21 Nov 2026**. Judges score: problem, product, market, technical architecture, and **how deeply Google AI and Google Cloud power the product**.

Your job: build everything that can be prepared before the event, so the demo works end to end, in small reviewed steps.

## Read first
1. `AGENTS.md` — follow it exactly (Expo SDK 58: check versioned docs before using any Expo/EAS API, `npx expo install` only, never hand-edit `android/`/`ios/`, run lint + typecheck before calling a task done).
2. `BUILDATHON-GAPS.md` — what exists and what is missing.
3. `ai/round-review-sample.json` — a real Gemini response to my first clip; use it as the contract and as mock data.
4. `src/app/form-check/[id].tsx`, `src/app/player/[id].tsx`, `src/lib/sound.ts`, `src/store/AppStore.tsx`, `src/strings.ts` — the code you will extend.

## Hard rules
- **AI in the product must be Google:** Gemini API, Gemini Live, Gemma, and Google MediaPipe / ML Kit for pose. No other AI provider inside the app or backend.
- **Deploy on Google Cloud:** Cloud Run for the API, Firebase Auth, Firestore, Cloud Storage.
- **Never put the Gemini API key in the app** or in git. It lives only in the backend (Secret Manager or an env var on Cloud Run; a `.env` that is git-ignored locally). Add `.env*` to `.gitignore` if missing.
- Keep the current app working for users without an account (offline workouts, timer, existing Form Check). AI features are additive.
- All user-facing text goes in `src/strings.ts`. Structure strings so English, Tamil and Hindi can be added.
- Video privacy: ask consent before recording, delete uploaded clips after analysis, no medical advice anywhere.
- Work on a new git branch `feat/roundone-ai`. Commit after each step with a clear message. Do not push unless I say so.
- Stop and ask me before: creating cloud resources that cost money, running `eas build`, or anything that needs my login.

## Build in this order (stop after each step and show me how to test it)

### Step 1 — Backend skeleton (`server/`)
- Node.js + TypeScript service, ready for Cloud Run (Dockerfile, `npm start`, port from `PORT`).
- `POST /review` — accepts a short video (multipart, max 30 s / 20 MB), sends it to the Gemini API with the system prompt below and structured JSON output, returns the JSON. Validate the response shape; retry once on invalid JSON.
- `GET /health`.
- Verify Firebase ID tokens on every request except `/health` (allow a `DEV_NO_AUTH=1` flag for local testing only).
- Per-user daily limit (e.g. 20 reviews) kept in Firestore.
- README in `server/` with: local run, required env vars (`GEMINI_API_KEY`, Firebase project id), and the exact `gcloud run deploy` command — do not run it.
- Check the current Gemini API docs and SDK (`@google/genai`) for the right model id and video upload method; don't guess.

**Round review system prompt** (put in `server/prompts/round-review.md`):
```
You are RoundOne, an experienced boxing coach. You watch a short video of one person shadow boxing and give practical, encouraging feedback.
Judge only what is visible: guard (hands back to chin after each punch), elbows (tucked, not flared), stance (feet shoulder-width, staggered, on the balls of the feet), hip and back-foot rotation on crosses and hooks, full punch extension and fast return, chin tucked, and footwork.
Return exactly 3 topMistakes. Keep each "fix" under 8 words, like a coach calling it from the corner. If the person or their full body is not visible, say so in "praise" and set all scores to 0. Never give medical advice.
```
JSON shape: `score {guard, stance, technique, footwork, workRate (each 0–20), total 0–100}`, `topMistakes [{mistake, timeInVideo, why, fix, drill}]`, `praise`, `nextWeekFocus`. **Do not let Gemini decide the level** — compute it in code: 0–40 Beginner, 41–60 Developing, 61–80 Intermediate, 81–100 Sparring-ready. Optional `language` param ("en" | "ta" | "hi") that makes fix/drill/praise come back in that language.

### Step 2 — Round Review screen in the app
- New route `src/app/review/[id].tsx`, reachable from the existing Form Check screen ("Get AI review").
- Record or pick a clip (reuse the existing `expo-image-picker` code), show a consent line, upload to the backend, show: total score with level, the 5 score bars, 3 mistakes (time, why, fix, drill), praise, next-week focus. Speak the 3 fixes with the existing `speak()`.
- Until the backend is deployed, a `USE_MOCK_REVIEW` flag in `src/config.ts` returns `ai/round-review-sample.json` so the screen can be built and tested now.
- Save each review to the store (history per technique) and keep the old `formScores` working.

### Step 3 — RoundOne Boxing Score + progress
- Five-part score stored per session with date. Profile/Activity shows: current level, latest total, a simple 8-week trend line, and the weakest part.
- The Plan tab suggests next week's focus workouts from the weakest part (rule-based mapping to existing workouts in `src/data/workouts.ts`).

### Step 4 — Live tracking (needs a development build)
- Check the Expo SDK 58 docs and pick the most reliable way to run pose detection on the live camera in this project (e.g. `react-native-vision-camera` frame processors with MediaPipe Pose or Google ML Kit pose detection). Explain the choice and the native-module / dev-build requirement before installing anything.
- New route `src/app/live/[id].tsx`: full-screen camera, skeleton overlay, round timer reused from the player.
- Detect from landmarks, with thresholds in one config file I can tune: guard drop (wrist below chin/shoulder line for > 0.4 s after a punch), elbow flare (elbow angle and distance from torso), stance width (ankle distance vs shoulder width), rear-foot/hip rotation on crosses, chin up (nose vs shoulders).
- When a mistake repeats, speak one short cue (max one cue every 4 seconds) using `speak()`; count mistakes per round and feed them into the Boxing Score at round end.
- Give me the exact `eas build --profile development` steps for my Android phone, but don't run them.

### Step 5 — Gemini Live voice coach (after Step 4 works)
- Backend endpoint that issues a short-lived token or proxies a Gemini Live session (check current docs for the supported pattern; never expose the API key).
- During a live round, send detected mistake events (and optionally one frame every 1–2 s) to the Live session; play its spoken reply. Fall back to the on-device `speak()` cues if Live is unavailable.

### Step 6 — Demo polish
- A "Demo mode" switch in settings that uses mock data if the network fails on stage.
- Tamil and Hindi strings for the new screens (I'll review the translations).
- Update `README.md` with an architecture section: Expo app → Firebase Auth → Cloud Run → Gemini API / Gemini Live → Firestore / Cloud Storage, MediaPipe on-device.

## When you finish each step
Run `npx expo lint` and `npx tsc --noEmit` (and the server's build/tests), fix errors, commit, then tell me in plain words: what changed, how to test it on my phone, and what is still not done or not verified.
