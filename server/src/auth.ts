import type { NextFunction, Request, Response } from 'express';
import { getAuth } from 'firebase-admin/auth';

export type Authenticator = (req: Request) => Promise<string | null>;

/** Reads "Authorization: Bearer <Firebase ID token>" and returns the user id. */
export const firebaseAuthenticator: Authenticator = async (req) => {
  const header = req.get('authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) return null;
  try {
    return (await getAuth().verifyIdToken(token)).uid;
  } catch {
    return null;
  }
};

/** Local testing only (DEV_NO_AUTH=1): every request is the same test user. */
export const devAuthenticator: Authenticator = async () => 'dev-user';

export function requireUser(authenticate: Authenticator) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const uid = await authenticate(req);
    if (!uid) {
      res.status(401).json({ error: 'unauthenticated', message: 'Sign in to use this feature.' });
      return;
    }
    res.locals.uid = uid;
    next();
  };
}
