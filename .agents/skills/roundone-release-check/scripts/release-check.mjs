#!/usr/bin/env node
/**
 * RoundOne AI Release Check Script
 * Runs tests, static build, scans dist/ for secret leaks / .env content,
 * measures dist/ sizes, and prints a Markdown pass/fail table.
 * NEVER prints GEMINI_API_KEY or any .env value.
 */
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const distDir = path.join(root, 'dist');

function runCmd(cmd) {
  try {
    const out = execSync(cmd, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    return { ok: true, out };
  } catch (err) {
    return { ok: false, out: String(err.stdout || '') + '\n' + String(err.stderr || err.message) };
  }
}

function walk(dir) {
  const files = [];
  if (!fs.existsSync(dir)) return files;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...walk(full));
    else files.push(full);
  }
  return files;
}

function loadEnvSecrets() {
  const envPath = path.join(root, '.env');
  if (!fs.existsSync(envPath)) return [];
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  const secrets = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '');
    if (key.includes('KEY') || key.includes('SECRET') || key.includes('TOKEN')) {
      if (val.length >= 8) secrets.push(val);
    }
  }
  return secrets;
}

const checks = [];

// 1. Run tests
const testRes = runCmd('npm test');
const testSummaryMatch = testRes.out.match(/Tests\s+(\d+\s+passed[^\r\n]*)/);
checks.push({
  name: 'Unit & Smoke Tests (`npm test`)',
  pass: testRes.ok,
  detail: testSummaryMatch ? testSummaryMatch[1].trim() : (testRes.ok ? 'Passed' : 'Failed'),
});

// 2. Run static build
const buildRes = runCmd('npm run build:static');
const builtMatch = buildRes.out.match(/built in [^\r\n]+/);
checks.push({
  name: 'Static Build (`npm run build:static`)',
  pass: buildRes.ok && fs.existsSync(path.join(distDir, 'index.html')),
  detail: builtMatch ? builtMatch[0].trim() : (buildRes.ok ? 'dist/ built' : 'Build failed'),
});

// 3. Scan dist/ for API key or .env leaks
const allDistFiles = walk(distDir);
const envSecrets = loadEnvSecrets();
const textExts = new Set(['.html', '.js', '.mjs', '.css', '.json', '.txt', '.map', '.svg']);
const leaks = [];

for (const file of allDistFiles) {
  const rel = path.relative(distDir, file);
  if (path.basename(file).startsWith('.env')) {
    leaks.push(`${rel} (env file present)`);
    continue;
  }
  if (!textExts.has(path.extname(file).toLowerCase())) continue;
  const content = fs.readFileSync(file, 'utf8');
  for (const secret of envSecrets) {
    if (content.includes(secret)) {
      leaks.push(`${rel} (matched secret value from .env)`);
    }
  }
  if (/GEMINI_API_KEY\s*=/.test(content) || /AIza[0-9A-Za-z_-]{30,}/.test(content)) {
    leaks.push(`${rel} (matched API key pattern)`);
  }
}

checks.push({
  name: 'Secret & `.env` Leak Scan (`dist/`)',
  pass: leaks.length === 0,
  detail: leaks.length === 0 ? `Clean across ${allDistFiles.length} dist files` : `Found: ${leaks.join(', ')}`,
});

// 4. Size check
let totalBytes = 0;
let mediapipeBytes = 0;
let appBundleBytes = 0;
for (const file of allDistFiles) {
  const sz = fs.statSync(file).size;
  totalBytes += sz;
  const rel = path.relative(distDir, file).replace(/\\/g, '/');
  if (rel.startsWith('mediapipe/')) mediapipeBytes += sz;
  else if (rel.startsWith('assets/')) appBundleBytes += sz;
}
const mb = (b) => `${(b / (1024 * 1024)).toFixed(2)} MB`;
const kb = (b) => `${(b / 1024).toFixed(1)} KB`;
const sizeOk = totalBytes > 0 && totalBytes < 60 * 1024 * 1024;
checks.push({
  name: 'Bundle & Asset Size (`dist/`)',
  pass: sizeOk,
  detail: `Total ${mb(totalBytes)} (app assets ${kb(appBundleBytes)}, on-device mediapipe ${mb(mediapipeBytes)})`,
});

// Print Markdown report
const timestamp = new Date().toISOString();
const allPassed = checks.every((c) => c.pass);

console.log(`# RoundOne AI — Release Check Report\n`);
console.log(`- **Run at:** ${timestamp}`);
console.log(`- **Overall:** ${allPassed ? 'PASS' : 'FAIL'}\n`);
console.log(`| Check | Status | Details |`);
console.log(`| :--- | :---: | :--- |`);
for (const c of checks) {
  console.log(`| ${c.name} | ${c.pass ? 'PASS' : 'FAIL'} | ${c.detail} |`);
}

process.exit(allPassed ? 0 : 1);
