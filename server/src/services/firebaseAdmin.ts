/**
 * Firebase Admin access for the AI guard.
 * Uses the server's own Google credentials, never a key in the repo.
 */

import { App, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { AiStore, createFirestoreAiStore } from './aiGuard.js';

const APP_NAME = 'roundone-ai-guard';
let aiStore: AiStore | null = null;

function adminApp(): App {
  return (
    getApps().find((a) => a.name === APP_NAME) ??
    initializeApp({ projectId: process.env.FIREBASE_PROJECT_ID || 'roundone-ai-live' }, APP_NAME)
  );
}

/** Returns the uid of a valid Firebase ID token, or null. */
export async function verifyUid(authHeader: string | undefined): Promise<string | null> {
  const token = /^Bearer (\S+)$/.exec(authHeader ?? '')?.[1];
  if (!token) return null;
  try {
    return (await getAuth(adminApp()).verifyIdToken(token)).uid;
  } catch {
    return null;
  }
}

export function getAiStore(): AiStore {
  aiStore ??= createFirestoreAiStore(getFirestore(adminApp()));
  return aiStore;
}
