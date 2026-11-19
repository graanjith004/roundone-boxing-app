# RoundOne AI - Cloud & Infrastructure Setup

## 📌 Project Overview
- **Project ID**: `roundone-ai-1119`
- **Project Name**: RoundOne AI
- **Status**: Configured, billing linked, and APIs enabled.

---

## ☁️ Cloud Infrastructure & Services

### 1. Compute & Deployment
- **Cloud Run Region**: `asia-south1`
- **Instance Policy**: Max 2 instances (`--max-instances 2`)

### 2. Data & Analytics
- **BigQuery Dataset**: `roundone`
- **Dataset Location**: `US`

### 3. Secrets & Key Management
- **Secret Manager Secret Name**: `gemini-api-key`
- **Access Rule**: The Gemini API key is injected directly into Cloud Run via Secret Manager in production and `.env` in local development. Never exposed to clients, git, or logs.

### 4. Service Account & IAM Permissions
- **Service Account**: `roundone-run@roundone-ai-1119.iam.gserviceaccount.com`
- **Assigned Roles**:
  - `roles/bigquery.dataEditor`: Read/write access to BigQuery datasets and tables.
  - `roles/bigquery.jobUser`: Permission to run BigQuery queries and jobs.
  - `roles/secretmanager.secretAccessor`: Access to retrieve secret payloads from Secret Manager.

### 5. Enabled Google Cloud APIs
- `aiplatform.googleapis.com` (Vertex AI API)
- `artifactregistry.googleapis.com` (Artifact Registry API)
- `bigquery.googleapis.com` (BigQuery API)
- `cloudaicompanion.googleapis.com` (Cloud AI Companion API)
- `cloudbuild.googleapis.com` (Cloud Build API)
- `geminidataanalytics.googleapis.com` (Gemini Data Analytics API)
- `iam.googleapis.com` (Identity and Access Management API)
- `run.googleapis.com` (Cloud Run Admin API)
- `secretmanager.googleapis.com` (Secret Manager API)

---

## 🛡️ Guardrails
Architectural and coding rules are enforced via `.agents/skills/roundone-guardrails/skill.md`:
- Snake_case tables and columns with primary key `id`.
- Zero tolerance for `DROP TABLE` or `DELETE` without `WHERE`.
- Boxing scores calculated deterministically in code; schema validation for all Gemini outputs.
- Camera video processing remains on-device only.
- Strict TypeScript enforcement across all modules.
