# Firebase Setup Steps for RoundOne AI

Follow these 7 plain-English steps in the Firebase Console and your local project before testing and deploying.

## 1. Check Authorized Domains (Firebase Authentication)
1. Open the [Firebase Console](https://console.firebase.google.com/) and select project **`roundone-ai-live`**.
2. In the left menu, go to **Build → Authentication** (click **Get started** if you have not opened it before).
3. Open the **Settings** tab → **Authorized domains**.
4. Make sure all three of these domains are listed (add any missing one):
   - **`roundone-ai-live.web.app`**
   - **`roundone-ai-live.firebaseapp.com`**
   - **`localhost`**

## 2. Enable Google Sign-In & Mobile Redirect URI
1. Still under **Build → Authentication**, open the **Sign-in method** tab.
2. Click **Google**, turn **Enable** on, choose a project support email, and click **Save**.
3. For Google sign-in redirect to work on mobile Safari and Chrome (same-origin `authDomain` on `roundone-ai-live.web.app`), add the hosting auth handler to your Google OAuth 2.0 Web Client:
   1. Open [Google Cloud Console → APIs & Services → Credentials](https://console.cloud.google.com/apis/credentials) and select project **`roundone-ai-live`**.
   2. Under **OAuth 2.0 Client IDs**, click the **Web client (auto created by Google Service)**.
   3. Under **Authorized redirect URIs**, click **+ Add URI** and add:
      ```text
      https://roundone-ai-live.web.app/__/auth/handler
      ```
   4. Click **Save** (keep the existing `https://roundone-ai-live.firebaseapp.com/__/auth/handler` entry as well so localhost continues working).
4. Make sure your local `.env` (copied from `.env.example`, never committed) has your Firebase Web app values from **Project settings → Your apps**:
   ```env
   VITE_FIREBASE_API_KEY=...
   VITE_FIREBASE_AUTH_DOMAIN=roundone-ai-live.firebaseapp.com
   VITE_FIREBASE_PROJECT_ID=roundone-ai-live
   VITE_FIREBASE_APP_ID=...
   ```
   *(The app automatically uses `roundone-ai-live.web.app` as `authDomain` in production on Firebase Hosting while keeping `VITE_FIREBASE_AUTH_DOMAIN` on `localhost`.)*

## 3. Create the Firestore Database and Deploy Rules, Indexes, and Hosting
1. In the left menu, go to **Build → Firestore Database** and click **Create database**.
2. Choose **Start in production mode** and pick location **`asia-south1`** (Mumbai), then click **Enable**.
3. From your project folder, build the static app and deploy the Firestore rules, collection-group indexes, and Hosting:
   ```powershell
   npm run build:static
   firebase deploy --only firestore:rules,firestore:indexes,hosting
   ```

## 4. Make Yourself an Admin
Admin accounts are created in the Firebase Console only (never in code or `.env`):
1. Open the app once and sign in with your Google account so your user record exists in Authentication.
2. In the Firebase Console, go to **Build → Authentication → Users**, find your Google account, and copy your **User UID**.
3. Go to **Build → Firestore Database → Data** and click **+ Start collection** (or open **`admins`** if it exists):
   - **Collection ID**: `admins`
   - **Document ID**: paste your **User UID**
   - **Field**: `active` | **Type**: `boolean` | **Value**: `true`
4. Click **Save**. Refresh the app — the **Admin** button now appears in the top bar.

## 5. Seed Limitless Boxing and Add the Two Coaches as Owners
1. Sign in with your admin Google account and tap **Admin** in the top bar.
2. In the **Limitless owners** section, click **Seed Limitless Boxing** once to write `clubs/limitless-boxing` to Firestore.
3. In the same **Limitless owners** section, add each of the two Limitless coaches' Google email addresses and click **Add**.
4. When those two coaches sign in with Google, they are automatically recognized as Limitless Boxing owners and get the Coach tabs (`Club`, `Videos`, `Students`, `Monitor`).

## 6. Test a New Coach End-to-End
1. Open a private/incognito window and sign in with a second Google account (a non-admin account).
2. Tap your name in the top bar to open **Profile**.
3. In **Are you a coach? Create your club.**, click **Create**, fill in a club name and area, and submit.
4. You should land directly in the Coach section on your new club (with a 30-day club trial at ₹500/month in preview mode).
5. Open the **Videos** tab and add a YouTube or Google Drive link.
6. Open the **Students** tab and invite a student by email (`mailto:`) or mobile number (WhatsApp `wa.me` link). Opening that link while signed in as a student joins the club with full access included.

## 7. Avoid Old Cached Builds
Before testing a fresh deploy on your phone or laptop:
- Open the site in a **private / incognito tab**, or
- Clear site data (**Browser Settings → Site settings / Clear browsing data** for `roundone-ai-live.web.app`) and reload so you are not running an old cached build.

## 8. Privacy Notice & Google Play Data Safety
- **In-app privacy statement**:
  > We record when you open and leave the app and how many minutes you train, to improve RoundOne. Adults only. You can turn it off and delete it in Profile.
- **Google Play Data safety form answer**:
  - **App activity → App interactions**: collected, not shared, optional.
