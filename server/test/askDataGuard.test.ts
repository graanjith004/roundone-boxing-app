import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  process.env.RUN_MODE = 'cloud';
  process.env.GEMINI_API_KEY = 'test-key';
  return { generateContent: vi.fn(), reserveAiCall: vi.fn(), runAskSql: vi.fn() };
});

vi.mock('@google/genai', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@google/genai')>()),
  GoogleGenAI: class {
    models = { generateContent: mocks.generateContent };
  },
}));
vi.mock('../src/services/aiGuard.js', () => ({ reserveAiCall: mocks.reserveAiCall }));
vi.mock('../src/data/index.js', () => ({ RUN_MODE: 'cloud', store: { runAskSql: mocks.runAskSql } }));

import { AI_CONFIG } from '../src/config/ai';
import { askYourData } from '../src/services/askData';

describe('Ask Your Data cost guard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    mocks.runAskSql.mockResolvedValue([]);
    mocks.generateContent.mockResolvedValue({ text: 'SELECT 1 LIMIT 1' });
  });

  it('never calls Gemini when the guard says no, and runs the default query', async () => {
    mocks.reserveAiCall.mockResolvedValue({ status: 'denied', reason: 'not_adult' });
    const res = await askYourData('something new', 'Bearer x');
    expect(mocks.reserveAiCall).toHaveBeenCalledWith('Bearer x', null);
    expect(mocks.generateContent).not.toHaveBeenCalled();
    expect(res.sql).toContain('GROUP BY level');
  });

  it('uses the configured model and output cap when allowed', async () => {
    mocks.reserveAiCall.mockResolvedValue({ status: 'allowed', uid: 'u' });
    const res = await askYourData('something new', 'Bearer x');
    expect(res.sql).toBe('SELECT 1 LIMIT 1');
    const call = mocks.generateContent.mock.calls[0][0];
    expect(call.model).toBe(AI_CONFIG.model);
    expect(call.config.maxOutputTokens).toBe(AI_CONFIG.maxOutputTokens.ask);
  });
});
