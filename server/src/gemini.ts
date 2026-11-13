import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { FileState, GoogleGenAI, createPartFromUri, createUserContent } from '@google/genai';

import { InvalidReviewError, LANGUAGES, REVIEW_JSON_SCHEMA, parseReview, type Language, type RoundReview } from './schema.js';

// dist/src/gemini.js -> ../../prompts/round-review.md
const SYSTEM_PROMPT = readFileSync(fileURLToPath(new URL('../../prompts/round-review.md', import.meta.url)), 'utf8');

const MAX_CLIP_SECONDS = 30;
const PROCESSING_TIMEOUT_MS = 60_000;

export class ClipError extends Error {}

export type Reviewer = (clip: { data: Buffer; mimeType: string }, language: Language) => Promise<RoundReview>;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Builds the function that sends one clip to Gemini and returns a checked review. */
export function createReviewer(apiKey: string, model: string): Reviewer {
  const ai = new GoogleGenAI({ apiKey });

  return async (clip, language) => {
    // Clips go through the Files API: a 20 MB video plus prompt is over the inline request limit.
    let file = await ai.files.upload({
      file: new Blob([new Uint8Array(clip.data)], { type: clip.mimeType }),
      config: { mimeType: clip.mimeType },
    });
    const name = file.name;
    if (!name) throw new Error('Gemini did not return a file name.');

    try {
      const deadline = Date.now() + PROCESSING_TIMEOUT_MS;
      while (file.state === FileState.PROCESSING) {
        if (Date.now() > deadline) throw new Error('Gemini took too long to process the clip.');
        await sleep(2000);
        file = await ai.files.get({ name });
      }
      if (file.state !== FileState.ACTIVE || !file.uri) throw new ClipError('This video could not be read. Try another clip.');

      const seconds = Number.parseFloat((file as { videoMetadata?: { videoDuration?: string } }).videoMetadata?.videoDuration ?? '');
      if (Number.isFinite(seconds) && seconds > MAX_CLIP_SECONDS + 1) {
        throw new ClipError(`Clips can be up to ${MAX_CLIP_SECONDS} seconds long.`);
      }

      const request =
        language === 'en'
          ? 'Review this round.'
          : `Review this round. Write "fix", "drill", "praise", "why", "mistake" and "nextWeekFocus" in ${LANGUAGES[language]}.`;

      const ask = async () => {
        const response = await ai.models.generateContent({
          model,
          contents: createUserContent([createPartFromUri(file.uri!, file.mimeType ?? clip.mimeType), request]),
          config: {
            systemInstruction: SYSTEM_PROMPT,
            responseMimeType: 'application/json',
            responseJsonSchema: REVIEW_JSON_SCHEMA,
            temperature: 0.4,
          },
        });
        return parseReview(response.text ?? '');
      };

      try {
        return await ask();
      } catch (error) {
        // One retry, only when the model's JSON was the problem.
        if (!(error instanceof InvalidReviewError)) throw error;
        return await ask();
      }
    } finally {
      // Privacy: the clip is removed from Gemini's file store as soon as the review is done.
      await ai.files.delete({ name }).catch(() => {});
    }
  };
}
