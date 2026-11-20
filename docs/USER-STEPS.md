# RoundOne AI — 15-Minute User Checklist (Before 5:00 AM)

Everything that could be built, tested, and verified offline is complete and ready in `C:\google-hackathon\round-ai`. Complete these steps in order when you are back at your laptop + phone.

---

## 1. Commit All Changes (2 min)
*(The agent sandbox blocks writes to `.git/index.lock`, so all new/updated files are ready in your working tree and `data/local/*.json` is untouched.)*

```powershell
cd C:\google-hackathon\round-ai
git status
git add -A
git commit -m "C1-C3, T2-T9: real-phone camera tracking, unified punch/fault engine, Southpaw, showcase flow, Nano Banana drill images, UI polish, agent skills, submission pack, EN/TA support"
```

*(Optional: regenerate Tamil Gemini TTS WAV voice lines for DrillDemo with network:)*
```powershell
npm run generate-voice -- --lang=ta
```
*(Optional: if you ever want to regenerate the 4 drill images directly through your `.env` key: `npm run generate-images -- --force`.)*

---

## 2. Firebase Login & Deploy to HTTPS (3 min)
`firebase-tools` (`15.28.2`) is already installed, `firebase.json` is ready, and `npm run build:static` already passes with zero secret leaks (`docs/RELEASE-CHECK.md`).

```powershell
firebase login
firebase projects:list
```
If `roundone-ai-live` already exists:
```powershell
firebase use --add roundone-ai-live
```
*(Or create a free Spark-plan project named `roundone-ai-live` in https://console.firebase.google.com — do NOT enable billing.)*

Then build & deploy:
```powershell
npm run build:static
firebase deploy --only hosting
```
Open the printed `https://roundone-ai-live.web.app` URL and confirm:
- Top badge shows **Static demo**
- `public/mediapipe/pose_landmarker_lite.task` loads over HTTPS (camera works)
- Update the live link at the top of `docs/SUBMISSION.md`

---

## 3. Real-Person Camera Test on Your Phone (4 min)
1. Open your deployed HTTPS URL on your phone in portrait mode (390 × 844) with `?debug=1` appended (e.g. `https://roundone-ai-live.web.app/?debug=1`).
2. Prop your phone at chest height 2–3 metres away in even lighting.
3. Tap **Start a round** → test **Front/Back** camera switch and **Orthodox/Southpaw** toggle.
4. Watch **DrillDemo** (with real images + Gemini TTS voice), tap **Skip demo**, confirm the **body outline turns green**, hold still for **3 s calibration**, then throw jabs, crosses, hooks, uppercuts and deliberately drop your guard to verify red joint highlight + synchronized fault flash + spoken cue.
5. Tap **Record test** during 20–30 s of shadowboxing, then **Stop & Download JSON** to save a real landmark-only fixture (no video) for future threshold tuning.
6. Check there is no horizontal scroll or overlapping text on your phone.

---

## 4. Real Coach Links (Optional, 1 min)
If you have a real coach's Google Calendar appointment schedule and Google Meet link:
1. Edit `src/config/coach.config.json` — replace `bookingUrl` and `meetUrl`, and change `"isSample": false`.
2. Re-run `npm run build:static && firebase deploy --only hosting`.
*(If not, leave it as-is — the screen clearly labels it **SAMPLE COACH** with disabled placeholder buttons.)*

---

## 5. Pitch Deck PDF (< 10 MB) & Demo Video (≤ 3 min) (4 min)
1. Open the official Buildathon dashboard deck template and copy the slide content from `docs/PITCH-POINTS.md` (9 slides). Export as PDF under 10 MB.
2. *(Optional)* Record a ≤ 3-minute demo video using the timed script in `docs/SUBMISSION.md` and upload to YouTube (unlisted) or Google Drive (anyone with link can view).

---

## 6. Submit on Buildathon Dashboard Before 21 Nov 2026, 9:00 AM (Aim for 5:00 AM) (1 min)
- Paste your **Firebase Hosting live HTTPS URL**
- Paste SPARK answers from `docs/SUBMISSION.md` if requested
- Upload your **Pitch Deck PDF** (< 10 MB)
- Attach your **Demo Video link** (if recorded)
- Double-check the hosted link loads on mobile data before closing!
