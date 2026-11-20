# RoundOne AI — Pitch Deck Slide Bullets (9 Slides)

Structured to drop straight into the Startup Buildathon India 2026 dashboard deck template (export PDF < 10 MB).

---

### Slide 1: Title & Hook
- **RoundOne AI** — *Your AI Boxing Coach in Your Pocket*
- Real-time on-device pose coaching for solo boxers + analytics HQ for boxing gyms
- Built for **Google Startup Buildathon India 2026 (Chennai · Open Innovation)**
- Tagline: *Zero wearables. Video never leaves your phone.*

---

### Slide 2: The Problem
- **95% of shadowboxing & bag work happens unsupervised** — bad habits (dropped guard, flared elbows, chin up, flat cross) become permanent muscle memory.
- **1-on-1 personal boxing coaches cost ₹1,500–₹3,000/session**, out of reach for students and amateurs.
- **Local gym coaches manage 30–50 boxers per batch** and lack objective round-by-round form tracking across their roster.

---

### Slide 3: The Solution — RoundOne AI
- **3-step smartphone flow:** Stand back (2–3 m) → Calibrate guard (3 s) → Box (3-minute round).
- **Real-time biomechanical coaching:** 33-joint on-device skeleton turns offending joints **red** and speaks concise fixes (max 1 every 4 s).
- **Actionable Round Summary:** Deterministic 0–100 score, Guard/Jab/Cross breakdown, punch counts (Jab, Cross, Hook, Uppercut; Orthodox & Southpaw), #1 fix + visual/voiced DrillDemo.
- **Gym Coach HQ + Talk to a Coach:** Fleet alerts for gym owners + Google Calendar/Meet booking for human coaches.

---

### Slide 4: Live Demo — The Key Showcase Moment
- **Under-30-second proof:**
  1. Body outline turns **green** → 3-second personal guard calibration.
  2. Live **green skeleton** tracks clean jabs & crosses as punch counter and 0–100 score climb.
  3. **Fault moment:** Guard drops → wrists turn **red**, `GUARD DROP — Hands up!` flashes simultaneously with spoken audio cue.
  4. **Correction:** Hands come up → skeleton turns **green** and score recovers live.
- **Zero-risk reliability:** Works offline on Firebase Hosting; 1-tap Synthetic Demo Mode fallback if venue lighting/camera fails.

---

### Slide 5: AI & Google Stack Architecture
- **Edge AI (Privacy + Zero Server Cost):** MediaPipe PoseLandmarker (`pose_landmarker_lite.task` + WASM) runs 100% on-device with landmark smoothing, visibility filtering, and auto FPS resolution scaling.
- **Gemini Multimodal Suite (`@google/genai`):**
  - **Gemini Flash:** Zod-validated post-round coaching review + natural-language BigQuery SQL.
  - **Gemini TTS (`gemini-3.8-flash-tts`):** Studio-clear spoken coaching cues for DrillDemo.
  - **Nano Banana (`gemini-3.1-flash-image`):** Consistent 4-frame Jab-Cross coaching visuals.
- **Guardrails & Agent Skills:** Scores computed strictly in deterministic code (zero hallucinated numbers); packaged Antigravity skills (`roundone-guardrails`, `roundone-release-check`, `roundone-demo`).
- **Cloud & Hosting:** Firebase Hosting (free HTTPS static PWA) + BigQuery/Cloud Run data warehouse when cloud mode is enabled.

---

### Slide 6: Market Opportunity
- **India fitness & combat-sports boom:** Rapid growth of boxing/MMA fitness studios across Tier-1 & Tier-2 cities (Chennai, Bengaluru, Mumbai, Delhi NCR) plus 600M+ smartphone users.
- **Bottom-up wedge:** Start with Chennai amateur boxing clubs & fitness gyms (3 initial target archetypes modeled), expand to pan-India solo boxers and martial arts academies.
- **Global portability:** On-device smartphone coaching works anywhere in the world with zero hardware shipping logistics.

---

### Slide 7: Business Model *(All Prices Marked as Assumptions)*
- **Free Tier (₹0/mo):** 3 rounds/day + basic guard cues (acquisition engine).
- **RoundOne Pro B2C (₹299/mo assumption):** Unlimited 3-min rounds, full 4-punch tracking, trends, Gemini coaching plans.
- **Gym Coach HQ B2B (₹99/boxer/mo assumption):** Gym-wide dashboard (*Most Improved*, *Dropping Guard*, Ask Your Data).
- **Coach Marketplace (15% commission assumption):** Paid 1-on-1 Google Meet video reviews booked inside the app.
- **High margin (>85%):** On-device pose inference eliminates per-minute video GPU cloud costs.

---

### Slide 8: Validation & 30-Day Execution Plan
- **What is verified today:** Working mobile-first PWA, 102 automated unit/smoke/parity tests passing, zero secret leaks in `dist/`, live synthetic demo + BigQuery SQL benchmarked across 3,000 synthetic rounds.
- **Honest gaps to validate next (Weeks 1–4):**
  - Record real boxer landmark sessions (`?debug=1` JSON recorder) with 10–15 Chennai boxers to calibrate `src/live/reference.ts` from *coach estimates* to validated standards.
  - Pilot Gym Coach HQ with 2–3 Chennai boxing clubs and onboard 3 real coaches on Talk to a Coach.
  - Ship Tamil + English voice coaching (Gemini TTS) for grassroots Tamil Nadu boxers.

---

### Slide 9: Team, Transparency & Ask
- **Founder:** Raanjith — solo builder from Chennai (product, boxing domain, architecture, testing).
- **Honest AI Build Attribution:** Built with Google Antigravity (Gemini), plus Claude in VS Code (permitted by Buildathon mentors while cloud credits were pending). All estimates and synthetic data are clearly labelled in-app.
- **The Ask:**
  - Feedback from boxing coaches & gym owners for real-footage calibration.
  - Buildathon credits & mentorship to re-enable BigQuery/Cloud Run multi-gym telemetry and launch our Chennai 3-gym pilot.
