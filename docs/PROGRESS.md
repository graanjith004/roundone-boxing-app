# RoundOne AI - Engineering Progress & Decisions Log

## 🎯 Project Overview
- **Project**: RoundOne AI - Phone Boxing Coach & Gym Analytics
- **Target Deadline**: Working Cloud Run deployment before 08:00 AM (Credit expires 08:46 AM).
- **GCP Project**: `roundone-ai-1119`
- **Region**: `asia-south1`
- **BigQuery Dataset**: `roundone` (Location: `US`)
- **Service Account**: `roundone-run@roundone-ai-1119.iam.gserviceaccount.com`

---

- **Live Deployment URL**: `https://roundone-31525195783.asia-south1.run.app`
- **Health Endpoint**: `https://roundone-31525195783.asia-south1.run.app/api/health`

---

## 🚦 Phase Tracking

| Phase | Description | Status | Notes |
|:---|:---|:---|:---|
| **Phase 1** | App Shell on Mock Data | DONE | Full 5-screen PWA built (Home, Live Coach, Summary, Progress, Coach View) with dark athletic theme. Tests passed. |
| **Phase 2** | Express Server & First Cloud Run Deploy | DONE | Live at https://roundone-31525195783.asia-south1.run.app. /api/health returns ok. |
| **Phase 3** | BigQuery Data Schema & Synthetic Ingestion | In Progress | 6 tables created, 3,018 sessions & 10,247 events ingested. Connecting GET /api/boxers. |
| **Phase 4** | Live Pose Tracking & Detectors | Pending | MediaPipe Pose Landmarker, 5 fault detectors, synthetic landmarks |
| **Phase 5** | Gemini Round Review & Round Persistence | Pending | `@google/genai` Flash model, zod validation, BigQuery insert |
| **Phase 6** | Ask Your Data (Text-to-SQL Analytics) | Pending | BigQuery SQL generation, 100MB query cap, Coach View charts |
| **Phase 7** | Redeploy & Demo Mode Verification | Pending | Demo mode simulation, smoke tests, 90s pitch script |
| **Phase 8** | Gemini Live Audio Voice Cueing (Stretch) | Pending | Live voice WebSocket / Web Audio stream |

---

## 📝 Decisions & Logs

### Initial Setup (2026-11-19 22:42)
- Started Phase 1: Configuring root repository, Vite + React + Tailwind/CSS styling, mobile-first tab layout.
