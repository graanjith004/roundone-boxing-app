---
name: roundone-guardrails
description: "Rules for all code, SQL, Gemini calls and deploys in RoundOne AI. Use whenever editing code, writing SQL, calling Gemini or deploying."
---

# RoundOne AI Guardrails & Architecture Rules

This skill enforces core architectural, security, and data integrity guardrails across all development, deployment, and AI workflows in RoundOne AI.

## 1. Database & SQL Rules
- **Naming Conventions**: Use `snake_case` for all table names and column names.
- **Primary Keys**: Every database table MUST have a primary key column named `id`.
- **Destructive Operation Prohibition**:
  - NEVER execute `DROP TABLE`.
  - NEVER execute `DELETE` statements without a strict `WHERE` clause.

## 2. API Key & Secret Management
- **Key Location**: The Gemini API key lives ONLY on the server:
  - Locally: Stored in `.env` (strictly excluded from git).
  - Production (Cloud Run): Injected via Google Cloud Secret Manager (`gemini-api-key`).
- **Zero Exposure**: Under NO circumstances should the key appear in client-side code, logs, terminal outputs, or Git commits.

## 3. Gemini Model Integration & Scoring
- **Boxing Score Determinism**: The Boxing Score is computed strictly in deterministic application code. Gemini NEVER invents or hallucinates scoring numbers.
- **Response Validation**: Every Gemini model response MUST be validated against a strict schema (e.g., Zod or JSON schema).
- **Fallback Mechanism**: Every AI call MUST have a deterministic, graceful fallback in case of errors, rate limits, or validation failures.

## 4. Code Standards & TypeScript
- **Strict Mode**: TypeScript strict mode (`"strict": true`) is mandatory across both client and server applications. No `any` escapes without justification.

## 5. Privacy & Edge Computing
- **Video Privacy**: Camera video feeds NEVER leave the phone/client device. Video analysis and pose/action processing occur strictly on-device; only derived telemetry, metrics, or aggregate stats may be transmitted.

## 6. Infrastructure & Deployment
- **Cloud Run Sizing**: Cloud Run instances must have a maximum scale limit of 2 (`--max-instances 2`) to prevent unexpected runaway costs.
