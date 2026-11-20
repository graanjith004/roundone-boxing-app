/**
 * Generates realistic human cool-down & rest recovery demonstration images (2 sequential frames per move)
 * featuring the EXACT same bare-handed boxing instructor from public/drills/jab-cross/frame-2.png.
 *
 *   node scripts/generate-cooldown-images.ts              (skips existing files)
 *   node scripts/generate-cooldown-images.ts --force      (regenerates all frames)
 *   node scripts/generate-cooldown-images.ts --only=shoulder-stretch-1.png,shoulder-stretch-2.png
 *
 * Reads GEMINI_API_KEY from .env. Never logs or prints the key.
 * Output: public/drills/cooldown/<move>-<1|2>.png & public/drills/rest/shake-out-<1|2>.png (4:3 landscape, bare hands, no text).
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
  'Calm, relaxed post-workout recovery expression. ' +
  'Strictly NO text, NO labels, NO arrows, NO watermarks, NO logos, NO cartoons, NO stick figures.';

interface FrameSpec {
  dir: 'cooldown' | 'rest';
  file: string;
  pose: string;
}

const FRAMES: FrameSpec[] = [
  {
    dir: 'cooldown',
    file: 'shoulder-stretch-1.png',
    pose: 'Demonstrating CROSS-BODY SHOULDER STRETCH (right arm): standing upright facing camera with feet shoulder-width apart, pulling his straight right arm horizontally across his chest while his bare left hand/forearm gently holds above his right elbow, calm posture, natural bare hands clearly visible.',
  },
  {
    dir: 'cooldown',
    file: 'shoulder-stretch-2.png',
    pose: 'Demonstrating CROSS-BODY SHOULDER STRETCH (left arm): exact same camera distance and standing stance facing camera, switched sides — pulling his straight left arm horizontally across his chest while his bare right hand/forearm gently holds above his left elbow, natural bare hands clearly visible.',
  },
  {
    dir: 'cooldown',
    file: 'triceps-chest-1.png',
    pose: 'Demonstrating OVERHEAD TRICEPS STRETCH: standing upright facing camera with feet shoulder-width apart, right arm bent high behind his head and neck with bare right hand reaching behind upper back, bare left hand resting gently on his raised right elbow to stretch the triceps, full body and raised arm completely inside frame.',
  },
  {
    dir: 'cooldown',
    file: 'triceps-chest-2.png',
    pose: 'Demonstrating CHEST OPENER STRETCH: standing at a slight three-quarter angle so both arms extending straight behind his lower back are clearly visible, bare hands clasped together behind his lower back, shoulders pulled back and chest lifted open gently.',
  },
  {
    dir: 'cooldown',
    file: 'hip-calf-1.png',
    pose: 'Demonstrating HIP FLEXOR & CALF STRETCH (side profile facing right): gentle standing lunge stretch with left leg stepped forward and knee softly bent, right leg extended straight back with right heel pressed down onto the black gym mat, upright torso, both bare hands resting calmly on his hips or front thigh.',
  },
  {
    dir: 'cooldown',
    file: 'hip-calf-2.png',
    pose: 'Demonstrating HIP FLEXOR & CALF STRETCH (side profile facing left): exact same gentle standing lunge stretch mirrored with right leg stepped forward and knee softly bent, left leg extended straight back with left heel pressed down onto the black gym mat, upright torso, both bare hands resting calmly on his hips or front thigh.',
  },
  {
    dir: 'cooldown',
    file: 'recovery-breathing-1.png',
    pose: 'Demonstrating DEEP RECOVERY BREATHING (inhale phase): standing tall and relaxed facing camera with feet shoulder-width apart, chest gently expanding as both open bare hands float smoothly upward in front of chest height with palms facing upward during a calm nasal inhale.',
  },
  {
    dir: 'cooldown',
    file: 'recovery-breathing-2.png',
    pose: 'Demonstrating DEEP RECOVERY BREATHING (exhale phase): exact same camera distance and relaxed standing stance facing camera, shoulders dropped and relaxed, both open bare hands gently lowering near waist height with palms facing downward during a slow calm exhale.',
  },
  {
    dir: 'rest',
    file: 'shake-out-1.png',
    pose: 'Demonstrating BETWEEN-ROUND RECOVERY (shake out arms): standing relaxed at a slight three-quarter front angle, shoulders dropped loose, both arms hanging naturally and slightly forward as he gently shakes out his loose open bare hands to release tension between boxing rounds.',
  },
  {
    dir: 'rest',
    file: 'shake-out-2.png',
    pose: 'Demonstrating BETWEEN-ROUND RECOVERY (deep breath): exact same camera distance and slight three-quarter front angle, standing tall catching his breath calmly between rounds with both bare hands resting comfortably on his hips, relaxed shoulders, calm focused expression.',
  },
];

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const refPath = path.resolve(__dirname, '../public/drills/jab-cross/frame-2.png');
const drillsRoot = path.resolve(__dirname, '../public/drills');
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
            { text: `${BASE_CONSISTENCY}\n\nExact recovery pose: ${promptText}` },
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
for (const spec of FRAMES) {
  if (onlySet && !onlySet.has(spec.file)) continue;
  const outDir = path.join(drillsRoot, spec.dir);
  fs.mkdirSync(outDir, { recursive: true });
  const target = path.join(outDir, spec.file);
  if (fs.existsSync(target) && !force && !onlySet) {
    console.log(`skip ${spec.dir}/${spec.file} (exists; use --force to regenerate)`);
    continue;
  }

  try {
    const { bytes, mimeType } = await generateWithFallback(spec.pose);
    fs.writeFileSync(target, bytes);
    console.log(`wrote ${spec.dir}/${spec.file} (${bytes.length} bytes, ${mimeType})`);
    await sleep(3000);
  } catch (err) {
    failed++;
    console.error(`FAILED ${spec.dir}/${spec.file}: ${err instanceof Error ? err.message : String(err)}`);
  }
}

process.exit(failed ? 1 : 0);
