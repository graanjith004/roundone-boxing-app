# Startup Buildathon India 2026: organised notes

Collected 20 Nov 2026 from the workshop slides (phone photos), the organisers' instructions, and the project log.

## 1. Event at a glance

| Item | Detail |
|:---|:---|
| Event | Startup Buildathon India 2026, by Google DeepMind and Google Cloud, run with Hack2skill and nasscom |
| Our entry | RoundOne AI, a phone boxing coach (solo, Chennai, Open Innovation) |
| City Buildathon | 20 to 21 Nov 2026, SRM Easwari, Ramapuram, Chennai (in person) |
| Prototype submission | Dashboard opens 20 Nov 11:00 PM, closes **21 Nov 9:00 AM**, one per team |
| Day 2 | Ends with jury presentations |
| Next rounds | Regional showcases 23, 25 and 27 Nov; finale 2 Dec at Google Bengaluru |
| Prize | Top 10 teams: USD 5,000 cash + USD 5,000 Google credits, no equity. Investors attend the showcases |

## 2. What to submit

1. **Live prototype link**: must stay up until evaluation is finished.
2. **Pitch deck PDF**: under 10 MB, made from the dashboard template.
3. **Demo video (optional)**: 3 minutes or less, on YouTube or Google Drive.

## 3. Workshop (virtual prep, 19 Nov, 4:30 PM)

Speakers: Abirami Sukumaran (Staff Developer Advocate, Google Cloud) and Farish CV (Regional Lead, AI Startup Programs, Google).

Agenda:
1. **Data and AI for businesses + Google AI and Cloud overview**: moving from passive chat to agents that do work, across the Google Cloud stack.
2. **AI Studio and Antigravity, idea to product**: the vibe-coding workflow, the entry points, and the agentic IDE.
3. **Authoring agent skills**: packaging reusable workflows as `SKILL.md` + scripts, with progressive disclosure (short description first, details only when needed).
4. **Google Cloud Data Agent Kit extension on Antigravity**: built-in MCP servers and Google-written skills for 15+ Google Data Cloud services (BigQuery and others).
5. **Codelab and demo, idea to production with data and AI**: build a real business app and deploy it to Cloud Run with Antigravity and skills.

Links from the slides:
- Claim Cloud credits: `g.dev/credits/startup-buildathon-india-2026`
- Claim the Google Developer Profile badge (applicant): `goo.gle/SBI-Badge-Applicant`
- Skills codelab: https://codelabs.developers.google.com/getting-started-with-antigravity-skills
- Google AI Pro request form (shown on 20 Nov): `rebrand.ly/bthon`

## 4. How the jury scores

Three criteria from the organisers:
1. **Use of the tools available**: AI Studio, Antigravity IDE, Antigravity CLI/SDK, and Google tools (Gemini, Stitch, Data Agent Kit, BigQuery, Cloud Run). Did the idea become a working prototype?
2. **Innovation and business sense**: a real problem, real customers, a viable business. Not just impressive tech.
3. **UI/UX**: simple, clean, easy to use.

The mentors' **SPARK** check:
- **S, Significance**: what problem, and is it worth solving?
- **P, Potential**: will people pay? Who?
- **A, AI relevance**: AI must be essential, not decoration.
- **R, Realistic**: fits real cost, data, hardware and time limits.
- **K, Key showcase**: the one moment the demo must make clear. For RoundOne: live skeleton, then a detected fault, then a spoken correction, then the score.

## 5. Organiser rules we follow

- Build with Google tools: design (Gemini, Stitch, Nano Banana), build (Antigravity + agent skills + Data Agent Kit MCP), publish (Cloud Run or Firebase Hosting).
- The mentor allowed VS Code + Claude while Google credits were pending. The README must say honestly which parts Claude built.
- Skill files must be named `SKILL.md` (capital letters).

## 6. Where the project stands (20 Nov, evening)

- Project: `C:\google-hackathon\round-ai`. GCP project `roundone-ai-1119`. Firebase project planned: `roundone-ai-live`.
- Event billing account is closed (credit used up), so **Cloud Run and BigQuery are down**. The app runs in `local` mode (JSON data) and `static` mode (no server, for Firebase Hosting).
- Done: 5-screen PWA, on-device MediaPipe pose tracking from the real camera, 3 s calibration, live 0 to 100 form score with Guard/Jab/Cross bars, spoken fixes, Gemini round review with fallback, Ask Your Data (5 saved answers), Talk to a Coach screen (sample coach), DrillDemo with Gemini TTS voice, 76 tests passing.
- Not done yet: a test with a real person on camera; Firebase deploy (no `.firebaserc`); the 4 drill images; `docs/REFERENCE-STANDARDS.md`; real coach booking/Meet links; drill demo + voice at timer Start; fault detectors and form score use different thresholds; southpaw stance; honest README; deck and video script.
- Antigravity IDE does not open on this PC (Windows Smart App Control blocks the unsigned 2.8.0 IDE). Work happens in the Antigravity agent app.
