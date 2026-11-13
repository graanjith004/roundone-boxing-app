import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { createApp, MAX_CLIP_BYTES, type Deps } from '../src/app.js';
import { InvalidReviewError, levelFor, parseReview } from '../src/schema.js';

// dist/test/app.test.js -> repo/ai/round-review-sample.json
const SAMPLE = readFileSync(fileURLToPath(new URL('../../../ai/round-review-sample.json', import.meta.url)), 'utf8');

test('level bands are computed in code', () => {
  assert.equal(levelFor(0), 'Beginner');
  assert.equal(levelFor(40), 'Beginner');
  assert.equal(levelFor(41), 'Developing');
  assert.equal(levelFor(60), 'Developing');
  assert.equal(levelFor(61), 'Intermediate');
  assert.equal(levelFor(80), 'Intermediate');
  assert.equal(levelFor(81), 'Sparring-ready');
  assert.equal(levelFor(100), 'Sparring-ready');
});

test('the real Gemini sample parses, and total and level come from the parts', () => {
  const review = parseReview(SAMPLE);
  assert.equal(review.score.total, 81);
  assert.equal(review.level, 'Sparring-ready');
  assert.equal(review.topMistakes.length, 3);
});

test('a level or total sent by the model is ignored', () => {
  const data = JSON.parse(SAMPLE);
  data.level = 'Beginner';
  data.score.total = 5;
  data.score.guard = 99; // clamped to 20
  const review = parseReview(JSON.stringify(data));
  assert.equal(review.score.guard, 20);
  assert.equal(review.score.total, 86);
  assert.equal(review.level, 'Sparring-ready');
});

test('bad model output is rejected', () => {
  assert.throws(() => parseReview('not json'), InvalidReviewError);
  const two = JSON.parse(SAMPLE);
  two.topMistakes.pop();
  assert.throws(() => parseReview(JSON.stringify(two)), InvalidReviewError);
  const noScore = JSON.parse(SAMPLE);
  delete noScore.score.footwork;
  assert.throws(() => parseReview(JSON.stringify(noScore)), InvalidReviewError);
});

async function withServer(deps: Partial<Deps>, run: (url: string) => Promise<void>) {
  const app = createApp({
    authenticate: async () => 'user-1',
    allow: async () => true,
    review: async () => parseReview(SAMPLE),
    ...deps,
  });
  const server = app.listen(0);
  try {
    await run(`http://127.0.0.1:${(server.address() as AddressInfo).port}`);
  } finally {
    server.close();
  }
}

function clip(bytes = 1024, type = 'video/mp4') {
  const form = new FormData();
  form.append('video', new Blob([new Uint8Array(bytes)], { type }), 'clip.mp4');
  return form;
}

test('GET /health needs no sign-in', async () => {
  await withServer({ authenticate: async () => null }, async (url) => {
    const res = await fetch(`${url}/health`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { ok: true });
  });
});

test('POST /review returns the review for a signed-in user', async () => {
  let seenLanguage = '';
  await withServer(
    {
      review: async (_clip, language) => {
        seenLanguage = language;
        return parseReview(SAMPLE);
      },
    },
    async (url) => {
      const form = clip();
      form.append('language', 'ta');
      const res = await fetch(`${url}/review`, { method: 'POST', body: form });
      assert.equal(res.status, 200);
      const body = (await res.json()) as { level: string; score: { total: number } };
      assert.equal(body.level, 'Sparring-ready');
      assert.equal(body.score.total, 81);
      assert.equal(seenLanguage, 'ta');
    },
  );
});

test('POST /review refuses requests without a valid token', async () => {
  await withServer({ authenticate: async () => null }, async (url) => {
    const res = await fetch(`${url}/review`, { method: 'POST', body: clip() });
    assert.equal(res.status, 401);
  });
});

test('POST /review enforces the daily limit', async () => {
  await withServer({ allow: async () => false }, async (url) => {
    const res = await fetch(`${url}/review`, { method: 'POST', body: clip() });
    assert.equal(res.status, 429);
  });
});

test('POST /review rejects non-video and oversized uploads', async () => {
  await withServer({}, async (url) => {
    const notVideo = await fetch(`${url}/review`, { method: 'POST', body: clip(10, 'image/png') });
    assert.equal(notVideo.status, 400);
    const tooBig = await fetch(`${url}/review`, { method: 'POST', body: clip(MAX_CLIP_BYTES + 1) });
    assert.equal(tooBig.status, 413);
  });
});

test('internal errors are not leaked to the client', async () => {
  await withServer(
    {
      review: async () => {
        throw new Error('secret-key-abc in stack');
      },
    },
    async (url) => {
      const res = await fetch(`${url}/review`, { method: 'POST', body: clip() });
      assert.equal(res.status, 502);
      assert.ok(!JSON.stringify(await res.json()).includes('secret-key-abc'));
    },
  );
});
