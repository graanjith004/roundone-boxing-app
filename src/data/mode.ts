/**
 * Which backend is the app talking to?
 *   local  - Express server with JSON files (npm run local)
 *   cloud  - Express server with BigQuery
 *   static - no server at all (Firebase Hosting / any static host): bundled data, browser-side scoring
 */
export type AppMode = 'local' | 'cloud' | 'static';

/** Set at build time by `npm run build:static`. Skips every API call. */
export const STATIC_BUILD = import.meta.env.VITE_STATIC_MODE === 'true';

let cached: Promise<AppMode> | null = null;

export function detectMode(): Promise<AppMode> {
  if (STATIC_BUILD) return Promise.resolve('static');
  if (!cached) {
    cached = fetch('/api/health')
      .then(async (res) => {
        // A static host rewrites unknown paths to index.html: HTML is not a health answer.
        const type = res.headers.get('content-type') ?? '';
        if (!res.ok || !type.includes('json')) return 'static' as const;
        const data = await res.json();
        return data.mode === 'cloud' ? ('cloud' as const) : data.mode === 'local' ? ('local' as const) : ('static' as const);
      })
      .catch(() => 'static' as const);
  }
  return cached;
}

/** Test helper. */
export function resetModeCache(): void {
  cached = null;
}

export const GEMINI_STATIC_NOTICE =
  'Gemini features are off in static mode: no API server is running. Scores are computed in your browser and coaching tips come from the built-in drill library.';

export const ASK_STATIC_NOTICE =
  'Custom questions need the Gemini API server, which is not running in static mode. Try one of the five saved sample questions.';
