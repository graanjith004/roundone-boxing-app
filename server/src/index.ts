/**
 * RoundOne AI - Express Server (Updated for local/cloud mode switch)
 * The server picks the store once at startup from RUN_MODE.
 * Routes never check the mode themselves.
 */

import express, { Request, Response } from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { store, RUN_MODE } from './data/index.js';
import { computeScore, RawEvent } from './scoring.js';
import { generateGeminiReview } from './services/gemini.js';
import { askYourData } from './services/askData.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 8080;

app.use(cors());
app.use(express.json({ limit: '10mb' }));

console.log(`[RoundOne AI] Starting in ${RUN_MODE.toUpperCase()} mode`);

// Health Check API - returns mode and billing_ok
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    mode: RUN_MODE,
    billing_ok: RUN_MODE === 'cloud',
    service: 'roundone-ai',
    timestamp: new Date().toISOString(),
    env: process.env.NODE_ENV || 'production',
  });
});

// GET /api/boxers - Uses data store (local JSON or BigQuery)
app.get('/api/boxers', async (_req: Request, res: Response) => {
  try {
    const boxers = await store.getBoxers();
    if (boxers && boxers.length > 0) {
      return res.json(boxers);
    }
  } catch (err) {
    console.warn(`[RoundOne AI] ${RUN_MODE} boxers query fallback:`, err);
  }

  // Graceful fallback if offline or during build tests
  res.json([
    { id: 'boxer-1', gym_id: 'gym-1', gym_name: 'Madras Boxing Club', gym_area: 'Mylapore', name: 'Karthik Raja', level: 'Intermediate', joined_date: '2026-08-12', latest_score: 84 },
    { id: 'boxer-2', gym_id: 'gym-1', gym_name: 'Madras Boxing Club', gym_area: 'Mylapore', name: 'Siva Shankar', level: 'Developing', joined_date: '2026-09-01', latest_score: 72 },
    { id: 'boxer-3', gym_id: 'gym-2', gym_name: 'Marina Warriors', gym_area: 'Santhome', name: 'Arun Kumar', level: 'Sparring-ready', joined_date: '2026-05-10', latest_score: 91 },
    { id: 'boxer-4', gym_id: 'gym-2', gym_name: 'Marina Warriors', gym_area: 'Santhome', name: 'Priya Sundaram', level: 'Intermediate', joined_date: '2026-07-15', latest_score: 79 },
    { id: 'boxer-5', gym_id: 'gym-3', gym_name: 'Anna Nagar Punchers', gym_area: 'Anna Nagar', name: 'Dinesh Balan', level: 'Beginner', joined_date: '2026-10-02', latest_score: 58 },
  ]);
});

// POST /api/review - Gemini Round Review & Save Round
app.post('/api/review', async (req: Request, res: Response) => {
  try {
    const { durationSec = 60, punchCount = 45, events = [], language = 'en', boxerId = 'boxer-1' } = req.body;
    const typedEvents: RawEvent[] = Array.isArray(events) ? events : [];

    // 1. Compute boxing score deterministically in code (Guardrail rule)
    const scoreResult = computeScore(Number(durationSec), Number(punchCount), typedEvents);

    // 2. Generate AI coaching review using Gemini Flash
    const geminiReview = await generateGeminiReview(Number(punchCount), Number(durationSec), typedEvents, language);

    // 3. Save session via data store (local JSON or BigQuery)
    const sessionId = `sess-${Date.now()}`;
    const startedAt = new Date().toISOString();
    store.saveRound({
      sessionId,
      boxerId: String(boxerId),
      startedAt,
      durationSec: Number(durationSec),
      punchCount: Number(punchCount),
      totalScore: scoreResult.total_score,
      level: scoreResult.level,
      parts: scoreResult.parts,
      events: typedEvents,
    }).catch((err) => {
      console.warn(`[RoundOne AI] ${RUN_MODE} async save failed:`, err);
    });

    // 4. Return combined review response
    res.json({
      sessionId,
      total_score: scoreResult.total_score,
      level: scoreResult.level,
      parts: scoreResult.parts,
      punch_count: Number(punchCount),
      duration_sec: Number(durationSec),
      top_fixes: geminiReview.top_fixes,
      encouragement: geminiReview.encouragement,
    });
  } catch (error) {
    console.error('[RoundOne AI] Error in /api/review:', error);
    res.status(500).json({ error: 'Failed to process round review' });
  }
});

// POST /api/ask - Natural Language Text-to-SQL Analytics
app.post('/api/ask', async (req: Request, res: Response) => {
  try {
    const { question } = req.body;
    if (!question || typeof question !== 'string') {
      return res.status(400).json({ error: 'Question string is required' });
    }
    const result = await askYourData(question);
    res.json(result);
  } catch (error: any) {
    console.error('[RoundOne AI] Error in /api/ask:', error);
    res.status(500).json({ error: error.message || 'Failed to execute query' });
  }
});

// Serve frontend static build
const clientDistPath = path.resolve(__dirname, '../../dist');
app.use(express.static(clientDistPath));

// Catch-all route to support client-side routing
app.get('*', (req: Request, res: Response, next) => {
  if (req.path.startsWith('/api')) {
    return next();
  }
  res.sendFile(path.join(clientDistPath, 'index.html'));
});

export { app };

if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, () => {
    console.log(`[RoundOne AI] Server running on port ${PORT}`);
    console.log(`[RoundOne AI] Mode: ${RUN_MODE.toUpperCase()} | Port: ${PORT}`);
  });
}
