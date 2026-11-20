# Static mode and Firebase Hosting

Static mode runs the whole app with **no API server**: no Cloud Run, no BigQuery, no Gemini calls.
It is for free hosting (Firebase Hosting) and for demos that must work offline.

## What works without a server

| Feature | Static mode |
|:---|:---|
| Home, Live Coach, Progress, Coach View | Works |
| Camera pose tracking, live form score, calibration, spoken fixes | Works (on-device; the WASM and model ship in `dist/mediapipe/`) |
| Round score and level | Works. Computed in the browser by `src/lib/scoring.ts` (identical to the server, tested for parity) |
| Coaching tips after a round | Built-in drill library (same fallback the server uses when Gemini is down). The summary says so |
| Boxer roster (40 boxers) | Works. Bundled in `src/data/static-bundle.json` (synthetic data) |
| Ask Your Data: the 5 demo questions | Works (saved answers) |
| Ask Your Data: any other question | Shows "needs the Gemini API server" message |
| Saving rounds, live BigQuery analytics, Gemini review text | Off |

The app finds out by itself: `src/data/mode.ts` calls `/api/health`. If there is no JSON answer, it runs as static and shows a
**Static demo** badge. A static build (`VITE_STATIC_MODE=true`) never calls `/api` at all.

## Build

```powershell
npm run build:static
```

Output goes to `dist/`. To preview it locally (needs no API; note that `vite preview` proxies `/api` if a server happens to be running, but the static build never calls it):

```powershell
npm run preview:static
```

Open http://localhost:4173.

If the roster or saved answers ever change, regenerate the bundle (reads the compiled server, no network):

```powershell
npm run build:server
npm run generate-static-data
```

## Deploy to Firebase Hosting (you run these)

`firebase.json` is ready: it serves `dist/`, rewrites every path to `/index.html` (SPA), and sets cache headers.
There is deliberately no `.firebaserc`, so no project is selected for you.

```powershell
npm install -g firebase-tools
firebase login
firebase use --add
npm run build:static
firebase deploy --only hosting
```

Notes:

- Firebase Hosting is served over HTTPS, which the phone camera needs.
- `dist/mediapipe/` is about 38 MB (three WASM builds and the pose model). That is fine for Hosting.
- Free Hosting does not need billing. Do not enable Cloud Run or BigQuery for this.
