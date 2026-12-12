# Firebase Setup Steps for RoundOne AI

Follow these 5 steps in the Firebase Console and your local project before building and deploying.

## 1. Enable Google Sign-In (Firebase Authentication)
1. Open the [Firebase Console](https://console.firebase.google.com/) and select project **`roundone-ai-live`**.
2. In the left menu, go to **Build → Authentication** and click **Get started**.
3. Open the **Sign-in method** tab, click **Google**, turn **Enable** on, pick a support email, and click **Save**.
4. Open the **Settings** tab → **Authorized domains**, and make sure both **`roundone-ai-live.web.app`** and **`localhost`** are listed (add any missing one).

## 2. Create the Firestore Database
1. In the left menu, go to **Build → Firestore Database** and click **Create database**.
2. Choose **Start in production mode** (we will deploy `firestore.rules` in step 4).
3. Select a location near India, such as **`asia-south1`** (Mumbai), and click **Enable**.

## 3. Copy Firebase Config and Owner Emails into `.env`
1. Click the gear icon next to **Project Overview** → **Project settings**.
2. Scroll to **Your apps**. If no Web app exists yet, click the **`</>` (Web)** icon, register the app (e.g. `roundone-web`), and continue.
3. Copy the `firebaseConfig` values into your local `.env` file (create `.env` from `.env.example` if needed; never commit `.env`):
   ```env
   VITE_FIREBASE_API_KEY=...
   VITE_FIREBASE_AUTH_DOMAIN=...
   VITE_FIREBASE_PROJECT_ID=roundone-ai-live
   VITE_FIREBASE_APP_ID=...
   VITE_LIMITLESS_OWNER_EMAILS=sanmitra@example.com,bhuvanesh@example.com
   ```
4. Replace the emails in `VITE_LIMITLESS_OWNER_EMAILS` with Sanmitra's and Bhuvanesh's real Google sign-in email addresses (comma-separated).

## 4. Build and Deploy Rules and Hosting
Run the static build and deploy Firestore security rules + Hosting:
```powershell
npm run build:static
firebase deploy --only firestore:rules,hosting
```

## 5. Seed the Limitless Boxing Club
1. Open the deployed site (or local app) and sign in with one of the Google accounts listed in `VITE_LIMITLESS_OWNER_EMAILS`.
2. That account automatically receives the `coach` role for Limitless Boxing.
3. Open the **Club** tab in the Coach bottom navigation and click **"Seed Limitless Boxing to Firestore"** once to write the `limitless-boxing` club document (timings, fee, 6 coach clips, and coaches) into Firestore.
