/**
 * Generates the 4 instructional jab-cross drill frames using the Gemini Nano Banana
 * native image model via @google/genai and GEMINI_API_KEY from .env.
 *
 *   npm run generate-images            (skips files that already exist)
 *   npm run generate-images -- --force (regenerates all 4 frames)
 *
 * Official model looked up 2026-11-20 in Gemini API image generation docs:
 *   gemini-3.1-flash-image (Nano Banana 2) — override with GEMINI_IMAGE_MODEL in .env.
 *
 * Reads GEMINI_API_KEY from .env. The key is never printed, logged, or written anywhere.
 * Output: public/drills/jab-cross/frame-1.png ... frame-4.png (4:3 landscape, no text).
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const MODEL = process.env.GEMINI_IMAGE_MODEL || 'gemini-3.1-flash-image';

const CHARACTER_STYLE =
  'Photorealistic sports coaching photograph, 4:3 landscape framing, full upper body and stance visible, ' +
  'one consistent athletic Indian amateur boxer in his 20s wearing a plain dark charcoal sleeveless training shirt, ' +
  'black boxing shorts, and red 12oz boxing gloves, standing inside a clean minimal matte-dark boxing gym with ' +
  'soft even overhead lighting and a plain uncluttered neutral wall background. Strictly NO text, NO captions, ' +
  'NO arrows, NO watermarks, NO logos in the image.';

const FRAMES: { file: string; pose: string }[] = [
  {
    file: 'frame-1.png',
    pose: 'Orthodox boxing guard stance, slight three-quarter angle facing camera: both red gloves held high protecting cheekbones, chin tucked down to collarbone, elbows tucked tight to ribs, feet wider than shoulder width in balanced stance.',
  },
  {
    file: 'frame-2.png',
    pose: 'Throwing a crisp straight lead left jab forward toward the left-front camera angle: left arm fully extended straight out from shoulder with fist turned over, chin tucked behind left shoulder, rear right red glove glued tightly to right cheekbone, elbows tight.',
  },
  {
    file: 'frame-3.png',
    pose: 'Throwing a powerful rear right cross with clear hip and rear-foot pivot: rear right heel lifted and hips rotated forward, right arm extended straight down the middle, lead left red glove held high protecting left cheek, chin tucked.',
  },
  {
    file: 'frame-4.png',
    pose: 'Reset cleanly back into tight orthodox boxing guard stance after finishing the jab-cross: both red gloves back high at the cheekbones, elbows tucked against ribs, chin down, balanced athletic posture ready for the next combination.',
  },
];

const outDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public/drills/jab-cross');
const force = process.argv.includes('--force');

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
  console.error('GEMINI_API_KEY is not set in .env. Nothing generated; placeholders remain active.');
  process.exit(1);
}

const ai = new GoogleGenAI({ apiKey });
fs.mkdirSync(outDir, { recursive: true });

let failed = 0;
for (const frame of FRAMES) {
  const target = path.join(outDir, frame.file);
  if (fs.existsSync(target) && !force) {
    console.log(`skip ${frame.file} (exists; use --force to regenerate)`);
    continue;
  }

  try {
    const response = await ai.models.generateContent({
      model: MODEL,
      contents: `${CHARACTER_STYLE}\n\nExact pose: ${frame.pose}`,
      config: {
        responseModalities: ['IMAGE'],
        imageConfig: {
          aspectRatio: '4:3',
        },
      } as never,
    });

    let saved = false;
    const candidates = response.candidates ?? [];
    for (const cand of candidates) {
      const parts = cand.content?.parts ?? [];
      for (const part of parts) {
        const inline = part.inlineData;
        if (inline?.data) {
          const bytes = Buffer.from(inline.data, 'base64');
          fs.writeFileSync(target, bytes);
          console.log(`wrote ${frame.file} (${bytes.length} bytes, ${inline.mimeType ?? 'image/png'})`);
          saved = true;
          break;
        }
      }
      if (saved) break;
    }

    if (!saved) {
      throw new Error('response did not contain inline image data');
    }
  } catch (err) {
    failed++;
    // Print only the error message — never the API key or request headers.
    console.error(`FAILED ${frame.file}: ${err instanceof Error ? err.message : String(err)}`);
  }
}

process.exit(failed ? 1 : 0);
