---
name: roundone-release-check
description: "Run RoundOne AI pre-release verification: tests, static build, secret-leak scan on dist/, and bundle size audit. Use before committing or deploying."
---

# RoundOne AI Release Check

Quick command:

```bash
node .agents/skills/roundone-release-check/scripts/release-check.mjs
```

---

## What It Verifies

1. **Unit & Smoke Tests (`npm test`)**: All Vitest suites pass with zero failures.
2. **Static Production Build (`npm run build:static`)**: Vite builds `dist/` cleanly in static mode (`VITE_STATIC_MODE=true`).
3. **Zero Secret Leakage in `dist/`**:
   - Scans every text/JS/HTML/CSS/JSON file in `dist/` to verify no `GEMINI_API_KEY` literal value (if `.env` exists locally, read in memory and never printed), no `GEMINI_API_KEY=` assignment, and no Google API key patterns (`AIza...` / `AQ.Ab...`) leaked into client assets.
   - Verifies `.env` was never copied into `dist/`.
4. **Bundle Size Audit**: Reports total `dist/` size, app JS/CSS size, and `dist/mediapipe/` on-device pose asset size.
5. **Output**: Prints a Markdown pass/fail table suitable for saving to `docs/RELEASE-CHECK.md` and exits `0` only if every check passes.

## When to Run

- Before every Firebase Hosting deploy (`firebase deploy --only hosting`).
- After changing scoring, pose tracking, static bundle data, or `.env`/Vite config.
