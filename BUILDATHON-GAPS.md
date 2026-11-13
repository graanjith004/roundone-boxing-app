# RoundOne vs the Startup Buildathon deck: what exists and what to build

Checked against the code on 13 Nov 2026. City Buildathon: 20–21 Nov (Chennai).

## Already in the app
| Deck feature | Where | Status |
|---|---|---|
| Workouts, round timer with rests and bells | `src/app/player/[id].tsx`, `src/data/workouts.ts` | Done |
| Spoken cues during rounds | `src/lib/sound.ts` (`expo-speech`, English only) | Basic: reads fixed text, not AI |
| Technique demos and coaching cues/mistakes | `src/app/technique/[id].tsx`, `src/data/coaching.ts`, `src/data/demos.ts` | Done |
| Form Check: record or pick a clip, compare with demo, score 0–100 | `src/app/form-check/[id].tsx`, `formScores` in `src/store/AppStore.tsx` | Manual: user ticks a checklist; no AI |
| Plan, 30-day challenge, streaks, badges, reminders | `(tabs)/plan.tsx`, `challenges.ts`, `badges.ts`, `lib/notifications.ts` | Done (fixed plans) |
| Language picker | `src/app/language.tsx` | English only; Hindi listed as coming; no Tamil |

No backend, no login, no Firebase, no Gemini, no camera tracking (all data on the device by design).

## To build, in priority order for the 2-day demo
1. **Live pose tracking (core of the demo).** Add on-device pose detection (MediaPipe Pose / Google ML Kit pose detection) on a live camera feed. Needs `react-native-vision-camera` + a pose plugin, so it moves from Expo Go to a **development build** (EAS). Compute: hands below chin after a punch (guard drop), elbow angle (flare), stance width, hip rotation on crosses/hooks, arm extension. Emit mistake events with timestamps.
2. **Gemini Live voice coach.** Backend opens a Gemini Live session; the app sends mistake events (and a frame every second or two) and plays the spoken reply. Throttle to one cue every few seconds. Start in English, add Tamil and Hindi.
3. **Small backend on Google Cloud.** Cloud Run (Node.js) holding the Gemini API key, Firebase Auth for users, Firestore for sessions and scores. The app must never hold the API key.
4. **Round review.** Upload the round clip to Cloud Storage, Gemini returns JSON `{mistakes[3], drills[], scoreParts{guard, stance, technique, footwork, workRate}}`; delete the clip after.
5. **RoundOne Boxing Score.** Replace the single manual `formScores` with the five-part score and levels (Beginner → Developing → Intermediate → Sparring-ready); store history and show a weekly chart. Calibrate weights with 10–20 clips you and your coach rate.
6. **Adaptive plan.** Pick next week's workouts from the weakest score part (simple rules first, Gemini later).
7. **Languages.** Move strings to `en`/`ta`/`hi` and pass the language to `expo-speech` and Gemini.
8. **Coach/gym view (later, not needed for the demo).**

## Minimum demo for the City Buildathon
Phone on a stand → live skeleton overlay → guard-drop and elbow-flare detected → spoken correction → round ends → Boxing Score with 3 fixes. Items 1, 2, 3 and a simple version of 5.

## Prepare before 20 Nov
- Gemini API key from Google AI Studio; a Google Cloud project with billing for Cloud Run.
- EAS development build working on your Android phone (pose tracking won't run in Expo Go).
- A phone stand, good light, and 10–20 short shadow-boxing clips for testing.
