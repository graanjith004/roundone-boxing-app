# RoundOne AI — Buildathon Submission Pack

**Event:** Startup Buildathon India 2026 (Chennai — Open Innovation)
**Submission Deadline:** 21 Nov 2026, 9:00 AM
**Live Prototype Link:** `pending deploy` *(update with your `https://<project>.web.app` URL after running `firebase deploy --only hosting` from `docs/USER-STEPS.md`)*

---

## 1. SPARK Framework Answers

### S — Significance (What problem, and is it worth solving?)
Boxing is 80% muscle memory, yet most amateur and fitness boxers train alone—shadowboxing at home or hitting a heavy bag without feedback. Bad habits (dropping the rear guard, flaring elbows, lifting the chin, punching without hip rotation) get locked in and cause injuries or knockouts when they enter sparring. Meanwhile, boxing gyms in India have 1 coach for 30–50 students and zero objective way to monitor form across every round.

### P — Potential (Will people pay? Who?)
Yes—three clear customer groups in a fast-growing Indian combat-fitness and amateur boxing market:
1. **Solo boxers & fitness boxers** who want an affordable daily form coach at home instead of ₹1,500–₹3,000/session personal trainers.
2. **Boxing gym owners & academies** who want retention tools and a fleet dashboard showing which boxers are improving and which need urgent guard/stance drills.
3. **Independent boxing coaches** who want high-intent students booking paid 1-on-1 video technique sessions.

### A — AI Relevance (Why is AI essential, not decoration?)
You cannot solve real-time boxing form feedback with static videos or manual forms:
- **On-device Computer Vision (MediaPipe PoseLandmarker)** extracts 33 body landmarks at 25+ FPS directly on the smartphone so faults (dropped guard, elbow flare, chin up, stance width, flat cross) are caught **during the round**, not after.
- **Gemini Multimodal Ecosystem** powers post-round personalized coaching fixes & drill prescriptions (strictly Zod-validated), natural-language **Ask Your Data** SQL analytics for gym owners, **Gemini TTS** spoken drill coaching, and **Nano Banana** instructional drill frames.
- **Deterministic Code + AI Guardrails:** Scores are computed strictly in deterministic code so the AI never hallucinates numbers, and every AI call has a deterministic fallback.

### R — Realistic (Fits real cost, data, hardware, and time limits)
- **Zero video bandwidth / storage cost:** Video stays 100% on the phone; only lightweight pose numbers are processed in-browser.
- **Runs on budget phones:** Auto-drops camera resolution (`720p → 480p → 240p`) if FPS dips below 15, falls back quietly from GPU to CPU delegate, and works completely offline in Static Mode on free Firebase Hosting.
- **Honest engineering:** Thresholds are explicitly labelled *Training estimates* (`docs/REFERENCE-STANDARDS.md`) with a built-in `?debug=1` landmark-only recorder to tune on real boxers; gym demo data is clearly marked *Sample data*.

### K — Key Showcase Moment (Under 30 seconds in front of the jury)
1. Live green skeleton locks onto the boxer after 3-second guard calibration.
2. Boxer drops their guard → wrists & forearm turn **RED**, the red flash banner (`GUARD DROP — Hands up!`) fires at the exact moment the spoken voice cue says *"Hands up!"*.
3. Boxer raises their guard → skeleton turns **green** again and the live **0–100 Form Score** climbs immediately.

---

## 2. Business Model *(Prices Marked as Assumptions)*

| Revenue Stream | Target Customer | Pricing *(Assumptions)* | Value Delivered |
| :--- | :--- | :--- | :--- |
| **Free Tier** | Solo beginners | **₹0 / month** (3 rounds/day, basic live guard cues) | Zero-friction acquisition via viral gym & home shadowboxing clips. |
| **RoundOne Pro** | Regular solo & amateur boxers | **₹299 / month** *(assumption; ~\$3.50/mo)* | Unlimited 3-minute rounds, all 4 punch types, multi-week trends, Gemini coaching reviews. |
| **Gym Coach HQ (B2B)** | Boxing gyms & academies | **₹99 / active boxer / month** *(assumption; e.g. ₹4,000/mo for a 40-boxer gym)* | Fleet dashboard, "Most Improved" & "Dropping Guard" alerts, Ask Your Data analytics. |
| **Coach Booking Commission** | Certified boxing coaches | **15% commission** *(assumption)* on ₹500–₹1,000 1-on-1 Google Meet video sessions | Monetizes high-intent boxers needing human technique reviews via Talk to a Coach. |

**Unit Economics Advantage:** Because pose tracking runs 100% on-device (zero GPU server cost per round), gross margins on B2C and B2B subscriptions exceed 85% even at Indian consumer pricing.

---

## 3. 3-Minute Demo Video Script (Timed)

| Time | Visual on Screen | Narration |
| :--- | :--- | :--- |
| **0:00 – 0:25** | Phone screen on **Home** (*"Your AI boxing coach in your pocket"* + 3-step strip: Stand back, Calibrate, Box). | "Boxing is 80% muscle memory, but 95% of boxers train alone and lock in bad habits—like dropping their guard or flaring elbows. Coaches managing 40 boxers at a gym can't watch everyone. Meet RoundOne AI: your AI boxing coach in your pocket—running 100% on-device so video never leaves your phone." |
| **0:25 – 0:50** | Tap **Start a round** → select **Orthodox / Southpaw** → Jab-Cross **DrillDemo** plays with **Gemini TTS** voice + Nano Banana frames → tap **Skip demo** → step into body outline until it turns **green** → **3-second calibration**. | "Tap Start, pick Orthodox or Southpaw, and watch a quick Jab-Cross demo voiced by Gemini TTS. Step into the framing guide until it turns green, and hold your guard for 3 seconds so RoundOne calibrates to your body." |
| **0:50 – 1:35** | **Key Showcase:** Throw jabs & crosses (green skeleton, live punch counter & 0–100 score rising) → **drop rear hand** (wrists turn RED, red flash `GUARD DROP — Hands up!` + spoken voice cue) → raise guard (skeleton turns green, score rises). | "Now watch the live coach. Clean jabs and crosses push the live form score up. The moment my guard drops, the exact joint turns red, the fault flashes on screen, and my coach speaks—at most once every 4 seconds so I stay in rhythm. Bring my hands back up, and the score climbs." |
| **1:35 – 2:10** | Auto **Round Summary**: Big score → Guard/Jab/Cross bars (*Training estimate*) → Punch counts (Jabs, Crosses, Hooks, Uppercuts) → #1 Priority Fix & Drill → **DrillDemo** → quick tap on **Talk** tab. | "At the bell, deterministic code scores the round—AI never invents numbers. You get Guard, Jab, and Cross bars, punch counts by type, your single top fix with a drill, and a Talk to a Coach screen to book a 1-on-1 Google Meet review." |
| **2:10 – 2:45** | Tap **Gym HQ**: **Most Improved** & **Dropping Guard** cards (*Sample data*) → tap **Ask Your Data** chip (*"Which gym needs the most stance work"*) → show SQL + saved BigQuery answer. | "For gym owners, Gym Coach HQ highlights who improved most and who keeps dropping their guard across 40 sample boxers in Chennai. Coaches ask questions in plain English—powered by Gemini Text-to-SQL over BigQuery, with instant saved answers even offline." |
| **2:45 – 3:00** | Back to **Home** / closing card with URL & Google tools summary. | "Built with MediaPipe, Gemini API, Gemini TTS, Nano Banana, BigQuery, Firebase Hosting, and Antigravity agent skills. RoundOne AI—train smarter every round." |
