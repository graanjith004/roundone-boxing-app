# RoundOne AI — Local vs Cloud Mode Guide

## Quick Start

### Local Mode (default)
```bash
npm run local
```
This starts the server and app with **local data** from `data/local/*.json`.
No BigQuery calls are made. Gemini still works via `GEMINI_API_KEY`.

### Cloud Mode
```bash
npm run cloud
```
This starts with **BigQuery** as the data backend.
Requires active billing on the GCP project.

---

## How It Works

Set `RUN_MODE` in your `.env` file:

```env
RUN_MODE=local   # (default) Local JSON files, no BigQuery
RUN_MODE=cloud   # BigQuery + Cloud Run (requires billing)
```

The server picks the data store **once at startup**. Routes never check the mode themselves.

---

## What Works in Each Mode

| Feature | Local Mode | Cloud Mode |
|:---|:---:|:---:|
| Home screen & badge | ✅ "Local data" | ✅ "Cloud data" |
| Boxers roster (40 boxers) | ✅ from JSON | ✅ from BigQuery |
| Live Pose Tracking | ✅ | ✅ |
| Round Review (Gemini) | ✅ with GEMINI_API_KEY | ✅ |
| Deterministic fallback review | ✅ always | ✅ always |
| Save round data | ✅ appends to JSON | ✅ writes to BigQuery |
| Ask Your Data (demo Qs) | ✅ canned answers | ✅ live BigQuery SQL |
| Ask Your Data (custom Qs) | ⚠️ "needs cloud mode" | ✅ Gemini text-to-SQL |
| Coach View roster | ✅ | ✅ |

A third mode, **static** (no server at all), is described in docs/STATIC-HOSTING.md.

---

## Switching Back to Cloud

Before switching to cloud mode, verify billing is active:

```bash
gcloud billing projects describe roundone-ai-1119 --format="value(billingEnabled)"
```

This must print `True` before you use cloud mode.

Then set:
```env
RUN_MODE=cloud
```

And restart:
```bash
npm run cloud
```

---

## Health Check

`GET /api/health` returns:

```json
{
  "status": "ok",
  "mode": "local",
  "billing_ok": false,
  "service": "roundone-ai"
}
```

The frontend reads this and shows a small badge:
- **Local data** (purple) — data comes from local JSON files
- **Cloud data** (green) — data comes from BigQuery

---

## Regenerating Local Data

The local data is **synthetic** and will not match cloud/BigQuery numbers exactly.
All records are marked with `_synthetic: true`.

To regenerate:
```bash
npm run generate-local-data
```

This recreates `data/local/*.json` with:
- 3 gyms
- 40 boxers
- 15 drills
- ~3,000 sessions (8 weeks, same progression pattern)
- score_parts and round_events

Total size is kept under 5 MB.

---

## Important Notes

- **Gemini API**: Works in both modes. If `GEMINI_API_KEY` is missing, the deterministic fallback is used.
- **Never commit** `.env` or sensitive keys to version control.
- **Local data is synthetic** — expect slightly different numbers than cloud.
- **Ask Your Data** in local mode returns saved demo answers for the 5 key questions from docs/DEMO.md. Custom questions return a "needs cloud mode" message.
