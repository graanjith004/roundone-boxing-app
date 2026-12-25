import type { NextFunction, Request, Response } from 'express';

/** Fixed one-minute window per client address, per server instance. The map is emptied every minute. */
export function perMinuteLimit(max: number) {
  let windowStart = 0;
  const hits = new Map<string, number>();
  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    if (now - windowStart >= 60_000) {
      windowStart = now;
      hits.clear();
    }
    const key = (req.socket && req.ip) || 'unknown';
    const count = (hits.get(key) ?? 0) + 1;
    hits.set(key, count);
    if (count > max) {
      res.status(429).json({ error: 'Too many requests. Try again in a minute.' });
      return;
    }
    next();
  };
}
