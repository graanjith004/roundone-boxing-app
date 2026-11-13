import { initializeApp } from 'firebase-admin/app';

import { createApp } from './app.js';
import { devAuthenticator, firebaseAuthenticator } from './auth.js';
import { createReviewer } from './gemini.js';
import { firestoreLimiter, memoryLimiter } from './limit.js';

const env = process.env;
const apiKey = env.GEMINI_API_KEY;
if (!apiKey) {
  console.error('GEMINI_API_KEY is not set. See server/README.md.');
  process.exit(1);
}

const model = env.GEMINI_MODEL || 'gemini-3.8-flash';
const dailyLimit = Number(env.DAILY_REVIEW_LIMIT) || 20;
const devNoAuth = env.DEV_NO_AUTH === '1';

// K_SERVICE is set by Cloud Run. The auth bypass must never run there.
if (devNoAuth && env.K_SERVICE) {
  console.error('DEV_NO_AUTH=1 is for local testing only and is refused on Cloud Run.');
  process.exit(1);
}

if (!devNoAuth) {
  // On Cloud Run the service account supplies credentials; the project id selects Auth and Firestore.
  initializeApp({ projectId: env.FIREBASE_PROJECT_ID || env.GOOGLE_CLOUD_PROJECT });
}

const app = createApp({
  authenticate: devNoAuth ? devAuthenticator : firebaseAuthenticator,
  allow: devNoAuth ? memoryLimiter(dailyLimit) : firestoreLimiter(dailyLimit),
  review: createReviewer(apiKey, model),
});

const port = Number(env.PORT) || 8080;
app.listen(port, () => {
  console.log(`RoundOne server on port ${port} (model ${model}${devNoAuth ? ', DEV_NO_AUTH' : ''})`);
});
