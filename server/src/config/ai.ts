/**
 * Every Gemini cost setting lives here.
 * Model id checked against https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite (2026-12-23, stable).
 */
function envInt(name: string, fallback: number): number {
  const raw = (process.env[name] ?? '').trim();
  return /^\d+$/.test(raw) ? Number(raw) : fallback;
}

export const AI_CONFIG = {
  model: 'gemini-3.5-flash-lite',
  timeoutMs: 8000,
  /** Hard output cap per call. Thinking tokens count towards it. */
  maxOutputTokens: { review: 1536, ask: 512 },
  /** Input caps, so a crafted request cannot inflate the prompt. */
  maxPromptEvents: 100,
  maxQuestionChars: 500,
  /** Per-person caps (UTC calendar, same as the "AI reviews left" counter in the app). */
  perUserPerMinute: 3,
  perUserPerDay: 10,
  perUserPerMonth: 30,
  /** One cap for the whole app. AI_DAILY_APP_CAP=0 switches Gemini off. */
  perAppPerDay: envInt('AI_DAILY_APP_CAP', 200),
} as const;
