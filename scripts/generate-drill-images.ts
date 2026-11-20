/**
 * Generates or edits the 4 instructional jab-cross drill frames using the Gemini
 * native image model via @google/genai and GEMINI_API_KEY from .env.
 *
 *   npm run generate-images                     (skips files that already exist)
 *   npm run generate-images -- --force          (regenerates all 4 frames)
 *   npm run generate-images -- --edit=1,3,4     (edits existing frames to remove boxing gloves -> bare fists)
 *
 * Reads GEMINI_API_KEY from .env. The key is never printed, logged, or written anywhere.
 * Output: public/drills/jab-cross/frame-1.png ... frame-4.png (4:3 landscape, bare fists, no text).
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const MODELS = [
  process.env.GEMINI_IMAGE_MODEL,
  'gemini-nano-banana-2.1',
  'gemini-3.1-flash-lite-image',
  'gemini-3.1-flash-image',
  'gemini-3-pro-image',
  'gemini-2.5-flash-image',
].filter((m): m is string => Boolean(m));

const CHARACTER_STYLE =
  'Photorealistic sports coaching photograph, 4:3 landscape framing, full upper body and stance visible, ' +
  'one consistent athletic Indian amateur boxer in his 20s wearing a plain dark charcoal sleeveless training shirt, ' +
  'black boxing shorts, black boxing shoes, and BARE CLENCHED FISTS (NO boxing gloves, NO hand wraps, NO punching bag — ' +
  'beginner shadowboxing with natural skin-tone hands curled into proper boxing fists with thumbs tucked outside fingers), ' +
  'standing inside a clean minimal matte-dark gray studio with soft even overhead lighting and black gym floor. ' +
  'Strictly NO text, NO captions, NO arrows, NO watermarks, NO logos in the image.';

const FRAMES: { num: number; file: string; pose: string; editInstruction: string }[] = [
  {
    num: 1,
    file: 'frame-1.png',
    pose: 'Orthodox boxing guard stance, slight three-quarter angle facing camera: both bare clenched fists held high protecting cheekbones, chin tucked down, elbows tucked tight to ribs, balanced stance.',
    editInstruction:
      'Keep the EXACT same Indian male boxer, face, hair, dark charcoal sleeveless tank top, black shorts, black shoes, body pose, lighting, dark gray studio wall, and black gym floor. ONLY remove both red boxing gloves completely and replace them with his natural bare clenched boxing fists (skin tone matching his forearms, fingers curled tightly, thumbs tucked outside across fingers, straight wrists, hands high by cheekbones). NO gloves, NO hand wraps, NO punching bag, NO text.',
  },
  {
    num: 2,
    file: 'frame-2.png',
    pose: 'Throwing a crisp straight lead left jab forward: left arm fully extended straight out from shoulder with bare clenched fist turned over horizontally, chin tucked, rear right bare clenched fist glued tightly to right cheekbone.',
    editInstruction:
      'Keep the EXACT same Indian male boxer, pose, clothes, lighting, and dark gray studio background. ONLY remove both red boxing gloves and replace them with natural bare clenched fists (extended horizontal lead fist, rear fist tight at cheek). NO gloves, NO wraps, NO punching bag, NO text.',
  },
  {
    num: 3,
    file: 'frame-3.png',
    pose: 'Throwing a powerful rear right cross with clear hip and rear-foot pivot: rear right heel lifted and hips rotated forward, right arm extended straight down the middle with bare clenched fist, lead left bare clenched fist held high protecting left cheek.',
    editInstruction:
      'Keep the EXACT same Indian male boxer, face, hair, dark charcoal sleeveless tank top, black shorts, black shoes, straight rear cross pose with pivoted back foot, lighting, dark gray studio wall, and black gym floor. ONLY remove both red boxing gloves completely and replace them with his natural bare clenched boxing fists (extended rear fist with straight wrist and tucked thumb, lead fist guarding cheek). NO gloves, NO hand wraps, NO punching bag, NO text.',
  },
  {
    num: 4,
    file: 'frame-4.png',
    pose: 'Reset cleanly back into tight orthodox boxing guard stance after finishing the jab-cross: both bare clenched fists back high at the cheekbones, elbows tucked against ribs, chin down, balanced athletic posture.',
    editInstruction:
      'Keep the EXACT same Indian male boxer, face, hair, dark charcoal sleeveless tank top, black shorts, black shoes, reset-to-guard pose, lighting, dark gray studio wall, and black gym floor. ONLY remove both red boxing gloves completely and replace them with his natural bare clenched boxing fists held high guarding his cheekbones and chin (thumbs tucked outside curled fingers, straight wrists). NO gloves, NO hand wraps, NO punching bag, NO text.',
  },
];

const outDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public/drills/jab-cross');
const force = process.argv.includes('--force');
const editArg = process.argv.find((a) => a.startsWith('--edit='));
const editNums = editArg
  ? new Set(
      editArg
        .slice('--edit='.length)
        .split(',')
        .map((n) => Number(n.trim()))
        .filter((n) => Number.isInteger(n)),
    )
  : null;

const useVertex = process.argv.includes('--vertex') || Boolean(process.env.GOOGLE_CLOUD_PROJECT);
const gcpProject = process.env.GOOGLE_CLOUD_PROJECT || 'roundone-ai-1119';
const apiKey = process.env.GEMINI_API_KEY;
if (!useVertex && !apiKey) {
  console.error('Neither --vertex nor GEMINI_API_KEY is set. Nothing generated.');
  process.exit(1);
}

const ai = useVertex
  ? new GoogleGenAI({ vertexai: true, project: gcpProject, location: 'global' })
  : new GoogleGenAI({ apiKey });
const ACTIVE_MODELS = useVertex ? ['gemini-2.5-flash-image'] : MODELS;
fs.mkdirSync(outDir, { recursive: true });

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function generateWithFallback(contents: unknown): Promise<{ bytes: Buffer; mimeType: string }> {
  let lastErr: unknown;
  for (const model of ACTIVE_MODELS) {
    for (let attempt = 1; attempt <= 5; attempt++) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: contents as never,
          config: {
            responseModalities: ['IMAGE'],
            imageConfig: { aspectRatio: '4:3' },
          } as never,
        });
        const candidates = response.candidates ?? [];
        for (const cand of candidates) {
          for (const part of cand.content?.parts ?? []) {
            if (part.inlineData?.data) {
              return {
                bytes: Buffer.from(part.inlineData.data, 'base64'),
                mimeType: part.inlineData.mimeType ?? 'image/png',
              };
            }
          }
        }
        throw new Error(`model ${model} returned no inline image data`);
      } catch (err) {
        lastErr = err;
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
          const waitMs = attempt * 8000;
          console.warn(`model ${model} rate-limited (attempt ${attempt}/5), waiting ${waitMs / 1000}s...`);
          await sleep(waitMs);
          continue;
        }
        console.warn(`model ${model} failed: ${msg}`);
        break;
      }
    }
  }
  throw lastErr;
}

let failed = 0;
for (const frame of FRAMES) {
  if (editNums && !editNums.has(frame.num)) continue;
  const target = path.join(outDir, frame.file);
  if (!editNums && fs.existsSync(target) && !force) {
    console.log(`skip ${frame.file} (exists; use --force to regenerate)`);
    continue;
  }

  try {
    const contents =
      editNums && fs.existsSync(target)
        ? [
            {
              inlineData: {
                mimeType: 'image/png',
                data: fs.readFileSync(target).toString('base64'),
              },
            },
            { text: frame.editInstruction },
          ]
        : `${CHARACTER_STYLE}\n\nExact pose: ${frame.pose}`;

    const { bytes, mimeType } = await generateWithFallback(contents);
    fs.writeFileSync(target, bytes);
    console.log(`wrote ${frame.file} (${bytes.length} bytes, ${mimeType})`);
  } catch (err) {
    failed++;
    console.error(`FAILED ${frame.file}: ${err instanceof Error ? err.message : String(err)}`);
  }
}

process.exit(failed ? 1 : 0);
