---
name: roundone-demo
description: "Exact 3-minute jury demo runbook for RoundOne AI (Google Startup Buildathon India 2026) with live camera showcase steps and instant no-camera fallbacks."
---

# RoundOne AI — 3-Minute Jury Demo Runbook

Quick overview: **Problem (0:00–0:25)** → **Key Showcase on Camera (0:25–1:40)** → **Summary & Drill Demo (1:40–2:15)** → **Gym Coach HQ & Business (2:15–3:00)**.

---

## Pre-Flight Checklist (2 Minutes Before Pitch)

1. Open the hosted HTTPS URL (or `npm run local` at `http://localhost:8080`) on your phone in portrait mode, volume turned UP.
2. Confirm the top badge shows `Static demo` (or `Local data`).
3. Confirm you have 2–3 metres of clear space with even lighting behind the phone.
4. Keep **Demo Mode** unchecked if camera works; know that tapping the **Demo Mode** toggle on Home or Live Coach switches to instant 60 s replay in 1 tap.

---

## Exact 3-Minute Script & Actions

### 0:00 – 0:25 | The Hook & Home Screen
- Show **Home**: *"Your AI boxing coach in your pocket."*
- Point to the 3-step strip (**Stand back · Calibrate · Box**) and privacy line (*"Video stays on phone"*).
- Pitch: 95% of boxers train alone and wire bad habits (dropped guard, flared elbows). Coaches in Chennai gyms manage 40+ boxers and cannot watch every round.

### 0:25 – 1:40 | The Key Showcase Moment (Live Coach)
1. Tap **Start a round**, pick **Orthodox** or **Southpaw**, tick camera consent, tap **START ROUND (3:00)**.
2. Let the **Jab-Cross DrillDemo** play 1–2 frames with its **Gemini TTS** voice, then tap **Skip demo** (saves jury time!).
3. Step into the **body outline** until it turns **green** → automatic **3-second calibration** captures your personal guard baseline.
4. Box for 20 seconds:
   - Throw clean jabs and crosses → skeleton stays **green**, live punch counter ticks up, **0–100 Form Score** climbs.
   - **Deliberately drop your rear hand** → wrists/forearm turn **RED**, red flash banner (`GUARD DROP — Hands up!`) fires at the exact moment the spoken voice cue corrects you.
   - Raise your guard back up → skeleton returns **green** and the live score climbs back up.
5. Tap **STOP & SCORE ROUND** to jump straight to Round Summary.

### 1:40 – 2:15 | Round Summary & Drill Demo
- Show the **big score**, **Guard / Jab / Cross bars** (honestly labelled *Training estimate*), **Punch Counts by Type** (Jabs, Crosses, Hooks, Uppercuts), and the **#1 Priority Fix & Prescribed Drill**.
- Tap the speaker icon on **DrillDemo** to play the Gemini-generated voice coaching line.
- Tap the **Talk** tab briefly to show the coach booking & Google Meet flow (noting clearly that it's a sample coach profile ready for real links).

### 2:15 – 3:00 | Gym Coach HQ & Business Model
- Tap **Gym HQ**:
  - Point to **Most Improved** and **Dropping Guard** cards (clearly marked *Sample data*).
  - Tap 1–2 **Ask Your Data** chips (e.g. *"Which gym needs the most stance work"* → shows saved BigQuery SQL + answer from a saved BigQuery run).
- Close with business model: Free tier for solo boxers → monthly Pro plan → per-seat Gym HQ dashboard → coach booking commission.

---

## Emergency Fallbacks (If Anything Goes Wrong Live)

| Failure | Instant 5-Second Recovery |
| :--- | :--- |
| **Camera permission denied or dark room** | Tap **"Switch to Synthetic Demo Mode"** on Live Coach → tap **START DEMO ROUND (1:00)**. Replays 60 s skeleton with live red-joint faults, spoken fixes, live 0–100 score, and auto Round Summary. |
| **Venue Wi-Fi drops** | Keep going! In Static mode (`dist/`), MediaPipe WASM + pose model + scoring + 40-boxer roster + 5 saved BigQuery answers + Gemini TTS WAV audio all run locally with zero external API calls. |
| **Phone audio muted / Bluetooth steals sound** | Point to the synchronized red **Fault Flash Banner** and top-left **Audio Cue Pill** — every spoken correction appears visually at the exact same instant. |
| **Person walks behind you / framing stuck** | Tap **Switch camera** or switch to **Demo Mode** in 1 tap. |
