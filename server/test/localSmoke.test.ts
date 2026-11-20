/**
 * Smoke tests for local mode - RoundOne AI
 * Tests the Express app routes directly without network.
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { Request, Response } from 'express';

// Force local mode before importing app
process.env.RUN_MODE = 'local';
process.env.NODE_ENV = 'test';
// Smoke tests must never reach the network: force the deterministic fallback.
process.env.GEMINI_API_KEY = '';

describe('Local Mode Smoke Tests', () => {
  let app: any;

  beforeAll(async () => {
    const mod = await import('../src/index.js');
    app = mod.app;
  });

  // Helper: inject a request directly into Express without network
  function injectRequest(
    method: string,
    path: string,
    body?: any,
  ): Promise<{ status: number; json: any }> {
    return new Promise((resolve) => {
      const mockReq: Partial<Request> = {
        method: method.toUpperCase(),
        url: path,
        path,
        headers: { 'content-type': 'application/json' },
        body: body || {},
        query: {},
        params: {},
        get: ((name: string) => {
          const headers: Record<string, string> = { 'content-type': 'application/json' };
          return headers[name.toLowerCase()];
        }) as any,
      };

      let statusCode = 200;
      let responseBody: any = {};

      const mockRes: Partial<Response> = {
        status(code: number) {
          statusCode = code;
          return mockRes as Response;
        },
        json(data: any) {
          responseBody = data;
          resolve({ status: statusCode, json: responseBody });
          return mockRes as Response;
        },
        send(data: any) {
          responseBody = data;
          resolve({ status: statusCode, json: typeof data === 'string' ? {} : data });
          return mockRes as Response;
        },
        setHeader() { return mockRes as Response; },
        set() { return mockRes as Response; },
        type() { return mockRes as Response; },
      };

      // Find the matching route handler in the Express app
      const router = app._router;
      if (router) {
        // Use Express's handle method
        (mockReq as any).app = app;
        (mockReq as any).res = mockRes;
        (mockReq as any).originalUrl = path;

        router.handle(mockReq as Request, mockRes as Response, (err: any) => {
          if (err) {
            resolve({ status: 500, json: { error: String(err) } });
          } else {
            resolve({ status: 404, json: { error: 'Not found' } });
          }
        });
      } else {
        resolve({ status: 500, json: { error: 'No router' } });
      }
    });
  }

  it('/api/health returns mode=local', async () => {
    const res = await injectRequest('GET', '/api/health');
    expect(res.status).toBe(200);
    expect(res.json.status).toBe('ok');
    expect(res.json.mode).toBe('local');
    expect(res.json).toHaveProperty('billing_ok');
    expect(res.json.billing_ok).toBe(false);
  });

  it('/api/boxers returns 40 boxers', async () => {
    const res = await injectRequest('GET', '/api/boxers');
    expect(res.status).toBe(200);
    expect(res.json.length).toBe(40);
  });

  it('/api/review returns a review with score and fixes', async () => {
    const res = await injectRequest('POST', '/api/review', {
      durationSec: 60,
      punchCount: 50,
      events: [
        { type: 'guard_drop', ts: 12, severity: 'high' },
        { type: 'elbow_flare', ts: 25, severity: 'medium' },
      ],
      boxerId: 'boxer-1',
    });
    expect(res.status).toBe(200);
    expect(res.json).toHaveProperty('total_score');
    expect(res.json).toHaveProperty('top_fixes');
    expect(res.json.top_fixes.length).toBeGreaterThan(0);
  });

  it('/api/ask returns local-mode message for non-canned question', async () => {
    const res = await injectRequest('POST', '/api/ask', {
      question: 'How many sessions were recorded yesterday?',
    });
    expect(res.status).toBe(200);
    expect(res.json.answer).toContain('cloud mode');
  });

  it('/api/ask returns canned answer for demo question', async () => {
    const res = await injectRequest('POST', '/api/ask', {
      question: 'average score by level',
    });
    expect(res.status).toBe(200);
    expect(res.json.answer).toContain('Sparring-ready');
    expect(res.json.rows.length).toBeGreaterThan(0);
  });
});
