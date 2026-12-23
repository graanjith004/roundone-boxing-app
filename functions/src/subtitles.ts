/**
 * Part 8.3: Cloud Function to generate English WebVTT subtitles (and optional Tamil translation)
 * for a coach's video using Gemini on the server.
 *
 * Security: GEMINI_API_KEY is read ONLY from server environment variables (never client).
 * Deterministic WebVTT fallback is used when GEMINI_API_KEY is unset (e.g. emulator tests).
 */
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { getFirestore } from 'firebase-admin/firestore';

export interface GenerateSubtitlesRequest {
  clubId: string;
  videoId: string;
  title?: string;
  includeTamil?: boolean;
}

export interface GenerateSubtitlesResponse {
  enVtt: string;
  taVtt: string | null;
  source: 'gemini' | 'fallback';
}

export function isWebVttValid(raw: string): boolean {
  return typeof raw === 'string' && raw.trimStart().startsWith('WEBVTT');
}

export function buildDeterministicVtt(title: string, lang: 'en' | 'ta'): string {
  const cleanTitle = (title || 'Boxing Drill').trim();
  if (lang === 'ta') {
    return `WEBVTT\n\n00:00:00.000 --> 00:00:05.000\n${cleanTitle}: உங்கள் கார்டை உயரமாக வைத்து பயிற்சியாளரைப் பின்தொடரவும்.\n`;
  }
  return `WEBVTT\n\n00:00:00.000 --> 00:00:05.000\n${cleanTitle}: Keep your guard high and follow the coach step by step.\n`;
}

export async function generateSubtitlesWithGeminiOrFallback(params: {
  title: string;
  includeTamil: boolean;
  apiKey?: string;
  fetchImpl?: typeof fetch;
}): Promise<GenerateSubtitlesResponse> {
  const apiKey = (params.apiKey ?? process.env.GEMINI_API_KEY ?? '').trim();
  if (!apiKey) {
    return {
      enVtt: buildDeterministicVtt(params.title, 'en'),
      taVtt: params.includeTamil ? buildDeterministicVtt(params.title, 'ta') : null,
      source: 'fallback',
    };
  }

  try {
    const fetchFn = params.fetchImpl ?? fetch;
    const prompt = [
      `Create a concise English WebVTT subtitle file (starting with WEBVTT) for a boxing coaching drill titled "${params.title}".`,
      params.includeTamil
        ? 'Return strict JSON with keys "enVtt" and "taVtt" (Tamil translation in WebVTT).'
        : 'Return strict JSON with key "enVtt" and "taVtt": null.',
    ].join(' ');

    const res = await fetchFn(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json' },
        }),
      },
    );
    if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
    const parsed = JSON.parse(rawText) as { enVtt?: string; taVtt?: string | null };
    if (!parsed.enVtt || !isWebVttValid(parsed.enVtt)) {
      throw new Error('Invalid WebVTT returned by Gemini');
    }
    const taVtt =
      params.includeTamil && parsed.taVtt && isWebVttValid(parsed.taVtt)
        ? parsed.taVtt
        : params.includeTamil
          ? buildDeterministicVtt(params.title, 'ta')
          : null;
    return { enVtt: parsed.enVtt, taVtt, source: 'gemini' };
  } catch {
    return {
      enVtt: buildDeterministicVtt(params.title, 'en'),
      taVtt: params.includeTamil ? buildDeterministicVtt(params.title, 'ta') : null,
      source: 'fallback',
    };
  }
}

export const generateVideoSubtitles = onCall<GenerateSubtitlesRequest>(
  {
    region: 'asia-south1',
    memory: '512MiB',
    timeoutSeconds: 120,
  },
  async (request): Promise<GenerateSubtitlesResponse> => {
    const uid = request.auth?.uid;
    if (!uid) {
      throw new HttpsError('unauthenticated', 'Sign in required.');
    }
    const clubId = String(request.data?.clubId ?? '').trim();
    const videoId = String(request.data?.videoId ?? '').trim();
    const includeTamil = Boolean(request.data?.includeTamil);
    if (!clubId || !videoId) {
      throw new HttpsError('invalid-argument', 'clubId and videoId are required.');
    }

    const db = getFirestore();
    const clubSnap = await db.collection('clubs').doc(clubId).get();
    if (!clubSnap.exists || clubSnap.data()?.ownerUid !== uid) {
      throw new HttpsError('permission-denied', 'Only the club owner can generate subtitles.');
    }

    const videoRef = db.collection('clubs').doc(clubId).collection('videos').doc(videoId);
    const videoSnap = await videoRef.get();
    const title = String(request.data?.title ?? videoSnap.data()?.title ?? 'Coach Drill');

    const result = await generateSubtitlesWithGeminiOrFallback({
      title,
      includeTamil,
    });

    await videoRef.set(
      {
        enVtt: result.enVtt,
        taVtt: result.taVtt,
        subtitlesUpdatedAt: new Date().toISOString(),
      },
      { merge: true },
    );

    return result;
  },
);
