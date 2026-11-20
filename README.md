# RoundOne AI - Phone Boxing Coach & Gym Analytics

Built for the **Google DeepMind x Google Cloud Startup Buildathon India 2026**.

## 🚀 Live Cloud Run Service
- **Service URL**: [https://roundone-31525195783.asia-south1.run.app](https://roundone-31525195783.asia-south1.run.app)
- **Health Check**: [https://roundone-31525195783.asia-south1.run.app/api/health](https://roundone-31525195783.asia-south1.run.app/api/health)
- **GCP Project**: `roundone-ai-1119`
- **Region**: `asia-south1`

---

## ⚡ One-Line Redeploy Command
```powershell
& "C:\Users\raanj\AppData\Local\Google\Cloud SDK\google-cloud-sdk\bin\gcloud.cmd" run deploy roundone --source . --region asia-south1 --service-account roundone-run@roundone-ai-1119.iam.gserviceaccount.com --set-secrets GEMINI_API_KEY=gemini-api-key:latest --min-instances 0 --max-instances 2 --memory 512Mi --allow-unauthenticated --project roundone-ai-1119
```

---

## 🥊 Product Features
- **Phone Camera Live Tracking**: On-device pose estimation detects guard drops, flared elbows, stance width, lack of hip rotation, and chin elevation without sending video off the device.
- **RoundOne Boxing Score (/100)**: Computed across 5 deterministic dimensions (guard, stance, technique, footwork, work rate).
- **Gemini AI Coaching Review**: Tailored form fixes and drills generated via Gemini Flash.
- **BigQuery Fleet Analytics & Text-to-SQL ("Ask your data")**: Real-time natural language query interface for boxing coaches across gyms in Chennai.
