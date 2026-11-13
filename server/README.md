# RoundOne server

A small Node.js service for Google Cloud Run. It holds the Gemini API key so the app never does, and turns a short training clip into a round review.

| Route | Auth | What it does |
|---|---|---|
| `GET /health` | none | Returns `{"ok":true}`. |
| `POST /review` | Firebase ID token (`Authorization: Bearer <token>`) | Multipart form with one `video` file (mp4, mov or webm, up to 20 MB and 30 s) and an optional `language` field (`en`, `ta`, `hi`). Returns the review JSON. |

The review has the same shape as `../ai/round-review-sample.json`. The five score parts come from Gemini; `score.total` and `level` are always calculated in code (`src/schema.ts`): 0–40 Beginner, 41–60 Developing, 61–80 Intermediate, 81–100 Sparring-ready.

Errors come back as `{"error": "<code>", "message": "<text for the user>"}` with status 400 (bad video), 401 (not signed in), 413 (over 20 MB), 429 (daily limit) or 502 (Gemini failed).

## Privacy

- The clip is held in memory for the length of the request and never written to disk.
- It is uploaded to the Gemini Files API for analysis and deleted from there as soon as the review returns, including when the review fails.
- Nothing about the clip is stored. Firestore holds only a per-user daily counter (`usage/{uid}_{date}`).

## Environment variables

| Name | Required | Meaning |
|---|---|---|
| `GEMINI_API_KEY` | yes | Key from Google AI Studio. Never commit it or put it in the app. |
| `FIREBASE_PROJECT_ID` | yes, unless `DEV_NO_AUTH=1` | Firebase project used to verify sign-in tokens and for Firestore. On Cloud Run `GOOGLE_CLOUD_PROJECT` is used if this is unset. |
| `GEMINI_MODEL` | no | Defaults to `gemini-3.8-flash`. |
| `DAILY_REVIEW_LIMIT` | no | Reviews per user per day (UTC). Defaults to 20. |
| `DEV_NO_AUTH` | no | `1` skips sign-in and keeps the daily limit in memory. Local testing only; the server refuses to start with it on Cloud Run. |
| `PORT` | no | Defaults to 8080. Cloud Run sets it. |

## Run locally

```bash
cd server
npm install
cp .env.example .env
```

Put your key in `.env` (it is git-ignored), keep `DEV_NO_AUTH=1`, then:

```bash
npm run dev
```

Check it:

```bash
curl http://localhost:8080/health
```

```bash
curl -F "video=@/path/to/clip.mp4" -F "language=en" http://localhost:8080/review
```

Run the tests (they do not call Gemini):

```bash
npm test
```

## Deploy to Cloud Run

Do these once, in your own Google Cloud project. Cloud Run, Secret Manager and Firestore can cost money once you pass the free tier.

1. Store the key in Secret Manager:

```bash
printf "YOUR_KEY" | gcloud secrets create gemini-api-key --data-file=-
```

2. Let the Cloud Run service account read it (replace `PROJECT_NUMBER`):

```bash
gcloud secrets add-iam-policy-binding gemini-api-key --member="serviceAccount:PROJECT_NUMBER-compute@developer.gserviceaccount.com" --role="roles/secretmanager.secretAccessor"
```

3. Deploy from this folder (replace `PROJECT_ID`; `asia-south1` is Mumbai):

```bash
gcloud run deploy roundone-api --source . --project PROJECT_ID --region asia-south1 --allow-unauthenticated --memory 512Mi --timeout 120 --max-instances 3 --set-secrets GEMINI_API_KEY=gemini-api-key:latest --set-env-vars FIREBASE_PROJECT_ID=PROJECT_ID
```

`--allow-unauthenticated` only opens the URL to the internet; `/review` still requires a valid Firebase sign-in token. The same service account also needs the Firestore role `roles/datastore.user`, and the project needs Firebase Authentication and Firestore (Native mode) switched on.

## Not done yet

- The 30-second limit is enforced only when Gemini reports the clip's length; the app must also cap recording length.
- No Docker build has been run on this machine, and the service has not been deployed.
