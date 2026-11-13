import express, { type ErrorRequestHandler } from 'express';
import multer from 'multer';

import { requireUser, type Authenticator } from './auth.js';
import { ClipError, type Reviewer } from './gemini.js';
import type { Limiter } from './limit.js';
import { InvalidReviewError, LANGUAGES, type Language } from './schema.js';

export const MAX_CLIP_BYTES = 20 * 1024 * 1024;

// MIME types Gemini accepts for video. Phones send .mov as video/quicktime.
const VIDEO_TYPES: Record<string, string> = {
  'video/mp4': 'video/mp4',
  'video/webm': 'video/webm',
  'video/quicktime': 'video/mov',
  'video/mov': 'video/mov',
  'video/3gpp': 'video/3gpp',
  'video/mpeg': 'video/mpeg',
};

export interface Deps {
  authenticate: Authenticator;
  allow: Limiter;
  review: Reviewer;
}

export function createApp({ authenticate, allow, review }: Deps) {
  const app = express();
  // Clips are held in memory only for the length of the request and never written to disk.
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_CLIP_BYTES, files: 1 } });

  app.get('/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/review', requireUser(authenticate), upload.single('video'), async (req, res) => {
    const file = req.file;
    const mimeType = file ? VIDEO_TYPES[file.mimetype] : undefined;
    if (!file || !mimeType) {
      res.status(400).json({ error: 'bad_video', message: 'Send one video file (mp4, mov or webm) in the "video" field.' });
      return;
    }
    const requested = String(req.body?.language ?? req.query.language ?? 'en');
    const language: Language = requested in LANGUAGES ? (requested as Language) : 'en';

    if (!(await allow(res.locals.uid as string))) {
      res.status(429).json({ error: 'daily_limit', message: 'You have used all of today’s reviews. Try again tomorrow.' });
      return;
    }

    try {
      res.json(await review({ data: file.buffer, mimeType }, language));
    } catch (error) {
      if (error instanceof ClipError) {
        res.status(400).json({ error: 'bad_video', message: error.message });
      } else if (error instanceof InvalidReviewError) {
        res.status(502).json({ error: 'bad_model_output', message: 'The review could not be read. Please try again.' });
      } else {
        // Log the cause for the operator, but never send internal details to the app.
        console.error('review failed:', error instanceof Error ? error.message : error);
        res.status(502).json({ error: 'review_failed', message: 'The review service is not available right now.' });
      }
    }
  });

  const onError: ErrorRequestHandler = (error, _req, res, _next) => {
    if (error instanceof multer.MulterError) {
      const tooBig = error.code === 'LIMIT_FILE_SIZE';
      res.status(tooBig ? 413 : 400).json({
        error: tooBig ? 'too_large' : 'bad_video',
        message: tooBig ? 'Clips can be up to 20 MB.' : 'Send one video file in the "video" field.',
      });
      return;
    }
    console.error('request failed:', error instanceof Error ? error.message : error);
    res.status(500).json({ error: 'server_error', message: 'Something went wrong.' });
  };
  app.use(onError);

  return app;
}
