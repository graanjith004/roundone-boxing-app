/**
 * Generates realistic human warm-up demonstration images (2 sequential frames per move)
 * featuring the EXACT same bare-handed boxing instructor from public/drills/jab-cross/frame-2.png.
 *
 *   node scripts/generate-warmup-images.ts              (skips existing files)
 *   node scripts/generate-warmup-images.ts --force      (regenerates all 8 frames)
 *   node scripts/generate-warmup-images.ts --only=arm-circles-1.png,arm-circles-2.png
 *
 * Reads GEMINI_API_KEY from .env. Never logs or prints the key.
 * Output: public/drills/warmup/<move>-<1|2>.png (4:3 landscape, photorealistic, no text).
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

const BASE_CONSISTENCY =
  'Use the EXACT same Indian male boxing instructor in his 20s from the reference photo: ' +
  'identical face, short black hair, lean athletic build, plain dark charcoal sleeveless training tank top, ' +
  'plain black athletic shorts, black boxing shoes, and realistic natural BARE HANDS (NO boxing gloves, NO hand wraps). ' +
  'Place him inside the EXACT same clean minimal matte dark gray studio with black rubber gym mat floor, ' +
  'soft even overhead studio lighting, full body visible from head to shoes with generous framing headroom, 4:3 landscape sports coaching photograph. ' +
  'Strictly NO text, NO labels, NO arrows, NO watermarks, NO logos, NO cartoons, NO stick figures.';

interface WarmupFrameSpec {
  file: string;
  pose: string;
}

const WARMUP_FRAMES: WarmupFrameSpec[] = [
  {
    file: 'arm-circles-1.png',
    pose: 'Demonstrating ARM CIRCLES (wide sweep phase): standing facing the camera with feet shoulder-width apart, upright athletic posture, both arms stretched straight out horizontally to the left and right sides at shoulder height (wide T-shape), relaxed open bare hands, easy for a beginner to follow.',
  },
  {
    file: 'arm-circles-2.png',
    pose: 'Demonstrating ARM CIRCLES (upward arc phase): exact same camera distance and standing stance facing camera with feet shoulder-width apart, both straight arms swept high upward in a wide V-shape above head height as he rotates both shoulders through big smooth arm circles, relaxed open bare hands, full body visible including raised hands.',
  },
  {
    file: 'shoulder-rolls-1.png',
    pose: 'Demonstrating SHOULDER ROLLS (elevated shrug phase): standing at a slight three-quarter front angle with feet shoulder-width apart, arms hanging naturally relaxed at his sides with open bare hands, BOTH shoulders clearly lifted high upward toward his ears in a deliberate shoulder roll warm-up.',
  },
  {
    file: 'shoulder-rolls-2.png',
    pose: 'Demonstrating SHOULDER ROLLS (high shrug & roll-up phase): exact same camera distance and slight three-quarter stance, BOTH shoulders dramatically shrugged very high upward right up toward his ears, upper traps visibly lifted, elbows slightly bent forward as he rolls his shoulders up and back in a clear beginner warm-up demonstration, relaxed bare hands.',
  },
  {
    file: 'jumping-jacks-1.png',
    pose: 'Demonstrating JUMPING JACKS (closed start position): facing camera, standing tall and light on the balls of his feet with feet together and both arms straight down resting cleanly against the sides of his thighs, natural bare hands.',
  },
  {
    file: 'jumping-jacks-2.png',
    pose: 'Demonstrating JUMPING JACKS (open mid-jump position): exact same camera distance facing camera, feet jumped wide apart with athletic soft knees, both arms raised high overhead in an energetic jumping jack with open bare hands nearly meeting above his head, full body and hands completely inside the frame.',
  },
  {
    file: 'shadow-footwork-1.png',
    pose: 'Demonstrating SHADOW FOOTWORK (light orthodox bounce stance): slight three-quarter angle facing right-of-frame in a balanced orthodox boxing stance, knees softly bent, poised lightly on the balls of both feet with rear heel slightly raised, bare clenched fists held up near chin in a beginner-friendly guard.',
  },
  {
    file: 'shadow-footwork-2.png',
    pose: 'Demonstrating SHADOW FOOTWORK (forward/lateral step): exact same camera distance and studio, stepping his lead left foot lightly forward and slightly outward on the ball of the foot while his rear right foot glides forward to follow without crossing feet, knees athletic and bent, bare clenched fists up in guard protecting his chin.',
  },
];

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const refPath = path.resolve(__dirname, '../public/drills/jab-cross/frame-2.png');
const outDir = path.resolve(__dirname, '../public/drills/warmup');
const force = process.argv.includes('--force');
const onlyArg = process.argv.find((a) => a.startsWith('--only='));
const onlySet = onlyArg
  ? new Set(
      onlyArg
        .slice('--only='.length)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    )
  : null;

const useVertex = process.argv.includes('--vertex') || Boolean(process.env.GOOGLE_CLOUD_PROJECT);
const gcpProject = process.env.GOOGLE_CLOUD_PROJECT || 'roundone-ai-1119';
const apiKey = process.env.GEMINI_API_KEY;
if (!useVertex && !apiKey) {
  console.error('Neither --vertex nor GEMINI_API_KEY is set. Nothing generated.');
  process.exit(1);
}
if (!fs.existsSync(refPath)) {
  console.error(`Missing character reference image: ${refPath}`);
  process.exit(1);
}

const refBase64 = fs.readFileSync(refPath).toString('base64');
const ai = useVertex
  ? new GoogleGenAI({ vertexai: true, project: gcpProject, location: 'global' })
  : new GoogleGenAI({ apiKey });
const ACTIVE_MODELS = useVertex ? ['gemini-2.5-flash-image'] : MODELS;
fs.mkdirSync(outDir, { recursive: true });

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function generateWithFallback(promptText: string): Promise<{ bytes: Buffer; mimeType: string }> {
  let lastErr: unknown;
  for (const model of ACTIVE_MODELS) {
    for (let attempt = 1; attempt <= 5; attempt++) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: [
            {
              inlineData: {
                mimeType: 'image/png',
                data: refBase64,
              },
            },
            { text: `${BASE_CONSISTENCY}\n\nExact warm-up exercise pose: ${promptText}` },
          ] as never,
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
for (const spec of WARMUP_FRAMES) {
  if (onlySet && !onlySet.has(spec.file)) continue;
  const target = path.join(outDir, spec.file);
  if (fs.existsSync(target) && !force && !onlySet) {
    console.log(`skip ${spec.file} (exists; use --force to regenerate)`);
    continue;
  }

  try {
    const { bytes, mimeType } = await generateWithFallback(spec.pose);
    fs.writeFileSync(target, bytes);
    console.log(`wrote ${spec.file} (${bytes.length} bytes, ${mimeType})`);
    await sleep(3000);
  } catch (err) {
    failed++;
    console.error(`FAILED ${spec.file}: ${err instanceof Error ? err.message : String(err)}`);
  }
}

process.exit(failed ? 1 : 0);
