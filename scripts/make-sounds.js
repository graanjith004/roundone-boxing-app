// Generates the bell and warning-beep WAV files used by the workout player.
// Run with: node scripts/make-sounds.js
const fs = require('fs');
const path = require('path');
const RATE = 22050;

function wav(samples) {
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((s, i) => data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s)) * 32767), i * 2));
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8);
  h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(RATE, 24); h.writeUInt32LE(RATE * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}

function bell() {
  const len = Math.floor(RATE * 1.8);
  const out = new Array(len).fill(0);
  const partials = [[620, 1, 2.2], [1242, 0.6, 3], [1868, 0.4, 4], [2510, 0.25, 5.5], [3320, 0.15, 7]];
  for (const start of [0, 0.32]) {
    for (let i = Math.floor(start * RATE); i < len; i++) {
      const t = i / RATE - start;
      let v = 0;
      for (const [f, a, d] of partials) v += a * Math.sin(2 * Math.PI * f * t) * Math.exp(-d * t);
      out[i] += 0.3 * v * Math.min(1, t * 400);
    }
  }
  return out;
}

function beep() {
  const len = Math.floor(RATE * 0.5);
  const out = new Array(len).fill(0);
  for (const start of [0, 0.22]) {
    for (let i = 0; i < RATE * 0.14; i++) {
      const t = i / RATE;
      const env = Math.min(1, t * 200) * Math.min(1, (0.14 - t) * 200);
      out[Math.floor(start * RATE) + i] = 0.5 * env * Math.sin(2 * Math.PI * 1320 * t);
    }
  }
  return out;
}

const dir = path.join(__dirname, '..', 'assets', 'sounds');
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'bell.wav'), wav(bell()));
fs.writeFileSync(path.join(dir, 'beep.wav'), wav(beep()));
console.log('sounds written');
