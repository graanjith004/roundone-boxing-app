/**
 * Generates all spoken coaching lines for RoundOne AI with Gemini text-to-speech
 * in both a clearly female voice (Kore) and a clearly male voice (Fenrir).
 *
 *   npm run generate-voice                           (both voices, all languages; skips existing files)
 *   npm run generate-voice -- --force                (regenerate everything)
 *   npm run generate-voice -- --voice=female         (female only: female | male | all)
 *   npm run generate-voice -- --lang=en              (English only: en | ta | all)
 *
 * Model: gemini-3.8-flash-lite-tts (high-throughput Gemini TTS model per
 * https://ai.google.dev/gemini-api/docs/speech-generation, looked up 2026-11-20;
 * override via GEMINI_TTS_MODEL, e.g. gemini-3.8-flash-tts).
 * Unary requests return a complete 24 kHz mono 16-bit WAV, so the bytes are written as .wav directly.
 *
 * Reads GEMINI_API_KEY from .env. The key is never printed or written anywhere.
 * Output:
 *   public/voice/female/<file>.wav
 *   public/voice/male/<file>.wav
 * If a file is missing at runtime, src/lib/audioQueue.ts falls back to a matching browser voice.
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

type VoiceGender = 'female' | 'male';
type LangKey = 'en' | 'ta';

interface VoiceLine {
  file: string;
  text: string;
  style: string;
}

const MODEL = process.env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-lite-tts';

const VOICES: Record<VoiceGender, string> = {
  female: process.env.GEMINI_TTS_VOICE_FEMALE || 'Kore',
  male: process.env.GEMINI_TTS_VOICE_MALE || 'Fenrir',
};

const LINES_BY_LANG: Record<LangKey, VoiceLine[]> = {
  en: [
    // Sample preview
    { file: 'sample.wav', text: "Hands up, chin tucked. Let's box!", style: 'energetic, firm boxing coach' },
    // Jab-Cross drill demo
    { file: 'voice-1.wav', text: 'Start in your guard. Hands up by your chin, chin tucked, feet wider than your shoulders.', style: 'calm, firm boxing coach' },
    { file: 'voice-2.wav', text: 'Jab. Snap the lead hand straight out and bring it back fast. Keep your rear hand glued to your cheek.', style: 'energetic, firm boxing coach' },
    { file: 'voice-3.wav', text: 'Cross. Turn your back foot and hip, and throw the rear hand straight down the middle.', style: 'energetic, firm boxing coach' },
    { file: 'voice-4.wav', text: 'Back to your guard. Reset, breathe, and go again.', style: 'calm, encouraging boxing coach' },
    // Live round & framing cues
    { file: 'cue-box.wav', text: 'Box!', style: 'sharp, energetic boxing coach' },
    { file: 'cue-time.wav', text: 'Time!', style: 'firm, clear boxing coach' },
    { file: 'cue-calibrating.wav', text: 'Hold your guard. Calibrating.', style: 'calm, steady boxing coach' },
    { file: 'cue-step-back.wav', text: 'Step back.', style: 'calm, clear boxing coach' },
    { file: 'cue-come-closer.wav', text: 'Come closer.', style: 'calm, clear boxing coach' },
    { file: 'cue-step-inside.wav', text: 'Step inside the outline.', style: 'calm, clear boxing coach' },
    // Live form fixes
    { file: 'fix-hands.wav', text: 'Hands up!', style: 'sharp, firm boxing coach' },
    { file: 'fix-elbows.wav', text: 'Elbows in!', style: 'sharp, firm boxing coach' },
    { file: 'fix-chin.wav', text: 'Chin down!', style: 'sharp, firm boxing coach' },
    { file: 'fix-stance.wav', text: 'Fix your stance width!', style: 'firm boxing coach' },
    { file: 'fix-jab_reach.wav', text: 'Extend the jab fully!', style: 'energetic, firm boxing coach' },
    { file: 'fix-jab_guard.wav', text: 'Keep your rear hand up on the jab!', style: 'firm boxing coach' },
    { file: 'fix-jab_elbow.wav', text: 'Keep your elbow tucked on the jab!', style: 'firm boxing coach' },
    { file: 'fix-cross_reach.wav', text: 'Extend the cross fully!', style: 'energetic, firm boxing coach' },
    { file: 'fix-cross_hip.wav', text: 'Turn your hip on the cross!', style: 'energetic, firm boxing coach' },
    { file: 'fix-cross_guard.wav', text: 'Keep your lead hand up on the cross!', style: 'firm boxing coach' },
    { file: 'fix-guard_return.wav', text: 'Snap your hand back to guard!', style: 'sharp, firm boxing coach' },
    // Day 1 guided workout lines
    { file: 'warmup.wav', text: 'Warm-up, 3 minutes. Start with arm circles, then shoulder rolls, jumping jacks, and light shadow footwork.', style: 'calm, encouraging boxing coach' },
    { file: 'round-1.wav', text: 'Round 1, 2 minutes. Jab only. Snap your lead hand straight out and bring it right back to your chin.', style: 'energetic, firm boxing coach' },
    { file: 'rest.wav', text: 'Rest, 30 seconds. Drop your shoulders, shake out your arms, and breathe deep.', style: 'calm, reassuring boxing coach' },
    { file: 'round-2.wav', text: 'Round 2, 2 minutes. Cross only. Pivot your back foot, turn your hip, and drive your rear hand straight.', style: 'energetic, firm boxing coach' },
    { file: 'round-3.wav', text: 'Round 3, 2 minutes. Jab-cross combos. One-two, crisp and straight, then snap right back to your guard.', style: 'energetic, firm boxing coach' },
    { file: 'cooldown.wav', text: 'Cool-down, 3 minutes. Slow your breathing and hold each stretch gently.', style: 'calm, gentle boxing coach' },
    { file: 'ten-seconds.wav', text: '10 seconds left! Finish strong.', style: 'energetic, motivating boxing coach' },
    { file: 'great-work.wav', text: 'Great work! Day 1 complete.', style: 'warm, proud boxing coach' },
  ],
  ta: [
    // Sample preview
    { file: 'sample-ta.wav', text: 'கைகளை மேலே வை, தாடை கீழே. குத்துச்சண்டை தொடங்கலாம்!', style: 'energetic, firm Tamil boxing coach' },
    // Jab-Cross drill demo
    { file: 'voice-1-ta.wav', text: 'உங்கள் கார்ட் நிலையில் தொடங்குங்கள். கைகள் கன்னத்தின் அருகே, தாடை கீழே, கால்கள் தோள்பட்டையை விட அகலமாக இருக்கட்டும்.', style: 'calm, firm Tamil boxing coach' },
    { file: 'voice-2-ta.wav', text: 'ஜாப். முன் கையை நேராக வேகமாக அடித்து திரும்பக் கொண்டு வாருங்கள். பின் கை கன்னத்தில் ஒட்டியிருக்கட்டும்.', style: 'energetic, firm Tamil boxing coach' },
    { file: 'voice-3-ta.wav', text: 'கிராஸ். பின் காலையும் இடுப்பையும் சுழற்றி பின் கையை நடுவில் நேராக அடியுங்கள்.', style: 'energetic, firm Tamil boxing coach' },
    { file: 'voice-4-ta.wav', text: 'மீண்டும் கார்ட் நிலைக்கு வாருங்கள். மூச்சு விட்டு அடுத்த காம்போவுக்கு தயாராகுங்கள்.', style: 'calm, encouraging Tamil boxing coach' },
    // Live round & framing cues
    { file: 'cue-box-ta.wav', text: 'தொடங்கு!', style: 'sharp, energetic Tamil boxing coach' },
    { file: 'cue-time-ta.wav', text: 'நேரம் முடிந்தது!', style: 'firm, clear Tamil boxing coach' },
    { file: 'cue-calibrating-ta.wav', text: 'கார்ட் நிலையில் இருங்கள். அளவிடுகிறது.', style: 'calm, steady Tamil boxing coach' },
    { file: 'cue-step-back-ta.wav', text: 'பின்னால் செல்லவும்', style: 'calm, clear Tamil boxing coach' },
    { file: 'cue-come-closer-ta.wav', text: 'அருகில் வாருங்கள்', style: 'calm, clear Tamil boxing coach' },
    { file: 'cue-step-inside-ta.wav', text: 'கோட்டிற்குள் நில்லுங்கள்.', style: 'calm, clear Tamil boxing coach' },
    // Live form fixes
    { file: 'fix-hands-ta.wav', text: 'கைகளை மேலே வை!', style: 'sharp, firm Tamil boxing coach' },
    { file: 'fix-elbows-ta.wav', text: 'முழங்கை உள்ளே வை!', style: 'sharp, firm Tamil boxing coach' },
    { file: 'fix-chin-ta.wav', text: 'தாடையை கீழே வை!', style: 'sharp, firm Tamil boxing coach' },
    { file: 'fix-stance-ta.wav', text: 'கால் இடைவெளி சரிசெய்!', style: 'firm Tamil boxing coach' },
    { file: 'fix-jab_reach-ta.wav', text: 'ஜாப் முழுமையாக நீட்டு!', style: 'energetic, firm Tamil boxing coach' },
    { file: 'fix-jab_guard-ta.wav', text: 'ஜாப் அடிக்கும்போது பின் கையை மேலே வை!', style: 'firm Tamil boxing coach' },
    { file: 'fix-jab_elbow-ta.wav', text: 'ஜாப் அடிக்கும்போது முழங்கை உள்ளே வை!', style: 'firm Tamil boxing coach' },
    { file: 'fix-cross_reach-ta.wav', text: 'கிராஸ் முழுமையாக நீட்டு!', style: 'energetic, firm Tamil boxing coach' },
    { file: 'fix-cross_hip-ta.wav', text: 'கிராஸ் அடிக்கும்போது இடுப்பை சுழற்று!', style: 'energetic, firm Tamil boxing coach' },
    { file: 'fix-cross_guard-ta.wav', text: 'கிராஸ் அடிக்கும்போது முன் கையை மேலே வை!', style: 'firm Tamil boxing coach' },
    { file: 'fix-guard_return-ta.wav', text: 'அடித்ததும் கையை கார்டுக்கு கொண்டு வா!', style: 'sharp, firm Tamil boxing coach' },
  ],
};

const langArg = process.argv.find((a) => a.startsWith('--lang='))?.split('=')[1] ?? 'all';
const voiceArg = process.argv.find((a) => a.startsWith('--voice='))?.split('=')[1] ?? 'all';
const force = process.argv.includes('--force');

const selectedLangs: LangKey[] =
  langArg === 'en' || langArg === 'ta' ? [langArg] : ['en', 'ta'];
const selectedGenders: VoiceGender[] =
  voiceArg === 'female' || voiceArg === 'male' ? [voiceArg] : ['female', 'male'];

const voiceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public/voice');

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
  console.error('GEMINI_API_KEY is not set in .env. Nothing generated; the app will use the browser voice.');
  process.exit(1);
}

const ai = new GoogleGenAI({ apiKey, apiVersion: 'v1beta' });

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function synthesizeWithRetry(line: VoiceLine, voiceName: string, attempts = 4): Promise<Buffer> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= attempts; attempt++) {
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
        generation_config: { speech_config: [{ voice: voiceName }] },
      } as never);
      const data = (interaction as { output_audio?: { data?: string } }).output_audio?.data;
      if (!data) throw new Error('response had no output_audio');
      const bytes = Buffer.from(data, 'base64');
      if (bytes.subarray(0, 4).toString('ascii') !== 'RIFF') throw new Error('audio is not a WAV file');
      return bytes;
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isDailyQuota = /per day|daily/i.test(msg);
      const retryable = !isDailyQuota && /429|rate|503|500|timeout|ECONNRESET|ETIMEDOUT/i.test(msg);
      if (!retryable || attempt === attempts) break;
      const delayMs = 1500 * Math.pow(2, attempt - 1);
      await sleep(delayMs);
    }
  }
  throw lastErr;
}

const lines = selectedLangs.flatMap((lang) => LINES_BY_LANG[lang]);
const CONCURRENCY = 2;

let failed = 0;
let written = 0;
let skipped = 0;
let quotaExhausted = false;

// Ensure both output folders exist upfront.
for (const gender of selectedGenders) {
  fs.mkdirSync(path.join(voiceRoot, gender), { recursive: true });
}

// Interleave female and male per line so both voices stay symmetric if quota is reached.
const jobs: { gender: VoiceGender; voiceName: string; line: VoiceLine; target: string }[] = [];
for (const line of lines) {
  for (const gender of selectedGenders) {
    jobs.push({
      gender,
      voiceName: VOICES[gender],
      line,
      target: path.join(voiceRoot, gender, line.file),
    });
  }
}

console.log(`Model: ${MODEL} | Voices: ${selectedGenders.map((g) => `${g}=${VOICES[g]}`).join(', ')} | Jobs: ${jobs.length}`);

let cursor = 0;
async function worker() {
  while (cursor < jobs.length && !quotaExhausted) {
    const idx = cursor++;
    const job = jobs[idx];
    if (fs.existsSync(job.target) && !force) {
      skipped++;
      console.log(`skip ${job.gender}/${job.line.file} (exists; use --force to regenerate)`);
      continue;
    }
    try {
      const bytes = await synthesizeWithRetry(job.line, job.voiceName);
      fs.writeFileSync(job.target, bytes);
      written++;
      console.log(`wrote ${job.gender}/${job.line.file} (${bytes.length} bytes)`);
    } catch (err) {
      failed++;
      const msg = err instanceof Error ? err.message : String(err);
      // Print only the message; never the key or request headers.
      console.error(`FAILED ${job.gender}/${job.line.file}: ${msg}`);
      if (/per day|daily/i.test(msg)) {
        quotaExhausted = true;
      }
    }
  }
}

await Promise.all(Array.from({ length: Math.min(CONCURRENCY, jobs.length) }, () => worker()));

console.log(`\nDone. written=${written} skipped=${skipped} failed=${failed}${quotaExhausted ? ' (stopped: daily quota reached)' : ''}`);
process.exit(failed ? 1 : 0);
