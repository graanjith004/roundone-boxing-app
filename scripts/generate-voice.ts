/**
 * Generates the spoken coaching lines for the jab-cross drill demo with Gemini text-to-speech.
 *
 *   npm run generate-voice            (skips files that already exist)
 *   npm run generate-voice -- --force (regenerate everything)
 *
 * Model: gemini-3.8-flash-tts (current Gemini TTS model per
 * https://ai.google.dev/gemini-api/docs/speech-generation, looked up 2026-11-20).
 * Unary requests return a complete 24 kHz mono 16-bit WAV, so the bytes are written as .wav directly.
 *
 * Reads GEMINI_API_KEY from .env. The key is never printed or written anywhere.
 * Output: public/drills/jab-cross/voice-1.wav ... voice-4.wav
 * If a file is missing, the app falls back to the browser voice.
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const MODEL = process.env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-tts';
const VOICE = process.env.GEMINI_TTS_VOICE || 'Kore';

const LINES: { file: string; text: string; style: string }[] = [
  { file: 'voice-1.wav', text: 'Start in your guard. Hands up by your chin, chin tucked, feet wider than your shoulders.', style: 'calm, firm boxing coach' },
  { file: 'voice-2.wav', text: 'Jab. Snap the lead hand straight out and bring it back fast. Keep your rear hand glued to your cheek.', style: 'energetic, firm boxing coach' },
  { file: 'voice-3.wav', text: 'Cross. Turn your back foot and hip, and throw the rear hand straight down the middle.', style: 'energetic, firm boxing coach' },
  { file: 'voice-4.wav', text: 'Back to your guard. Reset, breathe, and go again.', style: 'calm, encouraging boxing coach' },
];

const outDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public/drills/jab-cross');
const force = process.argv.includes('--force');

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
  console.error('GEMINI_API_KEY is not set in .env. Nothing generated; the app will use the browser voice.');
  process.exit(1);
}

const ai = new GoogleGenAI({ apiKey, apiVersion: 'v1beta' });
fs.mkdirSync(outDir, { recursive: true });

let failed = 0;
for (const line of LINES) {
  const target = path.join(outDir, line.file);
  if (fs.existsSync(target) && !force) {
    console.log(`skip ${line.file} (exists; use --force to regenerate)`);
    continue;
  }
  try {
    const interaction = await ai.interactions.create({
      model: MODEL,
      input: [
        {
          type: 'user_input',
          content: [{ type: 'text', text: line.text, annotations: [{ type: 'speech_metadata', style: line.style }] }],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: { speech_config: [{ voice: VOICE }] },
    } as never);
    const data = (interaction as { output_audio?: { data?: string } }).output_audio?.data;
    if (!data) throw new Error('response had no output_audio');
    const bytes = Buffer.from(data, 'base64');
    if (bytes.subarray(0, 4).toString('ascii') !== 'RIFF') throw new Error('audio is not a WAV file');
    fs.writeFileSync(target, bytes);
    console.log(`wrote ${line.file} (${bytes.length} bytes)`);
  } catch (err) {
    failed++;
    // Print only the message; never the key or request headers.
    console.error(`FAILED ${line.file}: ${err instanceof Error ? err.message : String(err)}`);
  }
}
process.exit(failed ? 1 : 0);
