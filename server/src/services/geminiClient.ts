/**
 * The only place that calls Gemini: one attempt, 8-second timeout, capped output, token log.
 */

import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { AI_CONFIG } from '../config/ai.js';

export type AiKind = keyof typeof AI_CONFIG.maxOutputTokens;

/** Error name only: messages can echo the prompt or the model output. */
export function errorName(err: unknown): string {
  return err instanceof Error ? err.name : 'UnknownError';
}

/** One JSON line per call. Token counts only: no uid, name, email, question or round data. */
function logAiUsage(entry: Record<string, string | number | null>): void {
  console.log(JSON.stringify({ evt: 'ai_usage', model: AI_CONFIG.model, ...entry }));
}

export async function callGemini(kind: AiKind, prompt: string, json: boolean): Promise<string> {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const abort = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let timedOut = false;

  // 8-second timeout guardrail
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      timedOut = true;
      reject(new Error('Gemini API timeout (>8s)'));
      abort.abort();
    }, AI_CONFIG.timeoutMs);
  });

  try {
    // No retryOptions: the SDK then makes a single attempt, so one reservation is one billed call.
    const response = await Promise.race([
      ai.models.generateContent({
        model: AI_CONFIG.model,
        contents: prompt,
        config: {
          maxOutputTokens: AI_CONFIG.maxOutputTokens[kind],
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          abortSignal: abort.signal,
          ...(json ? { responseMimeType: 'application/json' } : {}),
        },
      }),
      timeoutPromise,
    ]);
    const usage = response.usageMetadata;
    logAiUsage({
      kind,
      outcome: 'ok',
      finish: response.candidates?.[0]?.finishReason ?? null,
      input_tokens: usage?.promptTokenCount ?? null,
      output_tokens: usage?.candidatesTokenCount ?? null,
      thinking_tokens: usage?.thoughtsTokenCount ?? null,
      total_tokens: usage?.totalTokenCount ?? null,
    });
    return response.text ?? '';
  } catch (err) {
    // Tokens are unknown here, but Google may still bill a call that timed out.
    logAiUsage({ kind, outcome: timedOut ? 'timeout' : 'error', error: errorName(err), total_tokens: null });
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
