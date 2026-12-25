// Reproducible Phase 7A historical-cache & ES module graph consistency regression test.
// Lives in scripts/ (excluded from Vercel deployment by .vercelignore).
// Usage: node scripts/test-cache-regression.mjs

import { spawn, execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2'
};

function fail(msg) {
  console.error('FAIL:', msg);
  process.exit(1);
}

// 1. Static check: complete transitive ES module graph rooted at index.html uses one consistent ?v=<release> token.
const indexHtml = readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const bootMatch = /<script\s+src=["']\.\/js\/boot-scroll\.js\?v=([^"']+)["']/i.exec(indexHtml);
const mainMatch = /<script\s+type=["']module["']\s+src=["']\.\/js\/hero-main\.js\?v=([^"']+)["']/i.exec(indexHtml);
if (!bootMatch) fail('index.html must load ./js/boot-scroll.js?v=<release>');
if (!mainMatch) fail('index.html must load ./js/hero-main.js?v=<release>');
if (bootMatch[1] !== mainMatch[1]) {
  fail(`Mismatched boot-scroll.js (?v=${bootMatch[1]}) vs hero-main.js (?v=${mainMatch[1]}) versions`);
}
const VERSION = mainMatch[1];

const seenFiles = new Set();
const seenUrlsByFile = new Map();
const queue = ['js/hero-main.js'];

while (queue.length > 0) {
  const rel = queue.shift();
  if (seenFiles.has(rel)) continue;
  seenFiles.add(rel);
  const abs = path.join(ROOT, rel);
  if (!existsSync(abs)) fail(`Missing module file: ${rel}`);
  const src = readFileSync(abs, 'utf8');
  for (const m of src.matchAll(/(?:import\s+(?:[\s\S]*?\s+from\s+)?|export\s+[\s\S]*?\s+from\s+)['"]([^'"]+)['"]/g)) {
    const spec = m[1];
    if (!spec.startsWith('./')) continue;
    const [rawPath, qs = ''] = spec.split('?');
    const targetRel = path.posix.normalize(path.posix.join(path.posix.dirname(rel), rawPath));
    const qv = new URLSearchParams(qs).get('v');
    if (qv !== VERSION) {
      fail(`${rel} imports "${spec}" without matching ?v=${VERSION}`);
    }
    if (!seenUrlsByFile.has(targetRel)) seenUrlsByFile.set(targetRel, new Set());
    seenUrlsByFile.get(targetRel).add(spec);
    if (!seenFiles.has(targetRel)) queue.push(targetRel);
  }
}

for (const [targetRel, specs] of seenUrlsByFile.entries()) {
  if (specs.size > 1) {
    fail(`${targetRel} imported via multiple distinct URLs: ${[...specs].join(', ')}`);
  }
}
console.log(`STATIC_GRAPH_OK version=${VERSION} modules=${seenFiles.size} uniqueTargets=${seenUrlsByFile.size}`);

// 2. Headless Chromium regression: prime with historical 1-year immutable Step 7C (3d285c2) /js/* and /css/*,
//    then navigate normally (HTTP cache ENABLED) to the current workspace build and assert full cinematic boot
//    plus single versioned URL per module (no duplicate unversioned camera-math.js fetch).
const CHROME = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser'
].find(existsSync);

if (!CHROME) {
  console.log('BROWSER_REGRESSION_SKIPPED: Chromium binary not found');
  process.exit(0);
}

const hasStep7c = (() => {
  try {
    execFileSync('git', ['-C', ROOT, 'cat-file', '-e', '3d285c2:js/hero-main.js'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();
if (!hasStep7c) {
  console.log('BROWSER_REGRESSION_SKIPPED: baseline commit 3d285c2 not present in local git history');
  process.exit(0);
}

const step7cHeroMain = execFileSync('git', ['-C', ROOT, 'show', '3d285c2:js/hero-main.js'], { maxBuffer: 5 * 1024 * 1024 });
const step7cHeroOcean = execFileSync('git', ['-C', ROOT, 'show', '3d285c2:js/hero-ocean.js'], { maxBuffer: 5 * 1024 * 1024 });
const step7cParticles = execFileSync('git', ['-C', ROOT, 'show', '3d285c2:js/particles.js'], { maxBuffer: 5 * 1024 * 1024 });
const step7cHeroCss = execFileSync('git', ['-C', ROOT, 'show', '3d285c2:css/hero.css'], { maxBuffer: 5 * 1024 * 1024 });

let mode = 'step7c';
const currentJsRequests = [];
const srv = http.createServer((req, res) => {
  const fullUrl = req.url || '/';
  const [urlPath] = fullUrl.split('?');
  if (mode === 'current' && (urlPath.startsWith('/js/') || urlPath.startsWith('/css/'))) {
    currentJsRequests.push(fullUrl);
  }
  if (urlPath === '/prime-step7c') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=0, must-revalidate' });
    res.end('<!doctype html><html><head><link rel="stylesheet" href="./css/hero.css"></head><body><script type="module" src="./js/hero-main.js"></script><script defer src="./js/vendor/gsap.min.js"></script><script defer src="./js/vendor/ScrollTrigger.min.js"></script></body></html>');
    return;
  }
  if (mode === 'step7c') {
    if (urlPath === '/js/hero-main.js') {
      res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'public, max-age=31536000, immutable' });
      res.end(step7cHeroMain); return;
    }
    if (urlPath === '/js/hero-ocean.js') {
      res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'public, max-age=31536000, immutable' });
      res.end(step7cHeroOcean); return;
    }
    if (urlPath === '/js/particles.js') {
      res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'public, max-age=31536000, immutable' });
      res.end(step7cParticles); return;
    }
    if (urlPath === '/css/hero.css') {
      res.writeHead(200, { 'Content-Type': 'text/css; charset=utf-8', 'Cache-Control': 'public, max-age=31536000, immutable' });
      res.end(step7cHeroCss); return;
    }
    if (urlPath.startsWith('/js/')) {
      const f = path.join(ROOT, urlPath.replace(/^\/+/, ''));
      if (existsSync(f)) {
        res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'public, max-age=31536000, immutable' });
        res.end(readFileSync(f)); return;
      }
    }
  }
  const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  const full = path.join(ROOT, rel);
  if (!existsSync(full)) { res.writeHead(404); res.end('Not found'); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(full)] || 'application/octet-stream', 'Cache-Control': 'public, max-age=0, must-revalidate' });
  res.end(readFileSync(full));
});

await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${srv.address().port}`;
const port = 9600 + Math.floor(Math.random() * 300);
const prof = path.join(os.tmpdir(), `nl-cache-reg-${Date.now()}`);
mkdirSync(prof, { recursive: true });

const proc = spawn(CHROME, [
  '--headless=new', '--disable-gpu-sandbox', '--use-gl=angle', '--use-angle=swiftshader',
  '--enable-webgl', '--enable-unsafe-swiftshader', `--remote-debugging-port=${port}`,
  `--user-data-dir=${prof}`, '--window-size=1440,900', '--no-first-run', '--no-default-browser-check', 'about:blank'
], { stdio: 'ignore' });

try {
  let wsUrl = '';
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/json/list`);
      const list = await r.json();
      const page = list.find((t) => t.type === 'page');
      if (page?.webSocketDebuggerUrl) { wsUrl = page.webSocketDebuggerUrl; break; }
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  if (!wsUrl) fail('Could not attach to Chromium CDP endpoint');

  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0;
  const pending = new Map();
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const { res, rej } = pending.get(m.id);
      pending.delete(m.id);
      if (m.error) rej(new Error(m.error.message)); else res(m.result);
    }
  };
  const send = (method, params = {}) => new Promise((res, rej) => {
    const mid = ++id; pending.set(mid, { res, rej }); ws.send(JSON.stringify({ id: mid, method, params }));
  });

  await send('Page.enable');
  await send('Network.enable');
  await send('Network.setCacheDisabled', { cacheDisabled: false });

  // Prime with immutable Step 7C JS/CSS
  await send('Page.navigate', { url: `${base}/prime-step7c` });
  await new Promise((r) => setTimeout(r, 2200));

  // Switch server to current build and navigate normally (cache ENABLED)
  mode = 'current';
  await send('Page.navigate', { url: `${base}/` });
  await new Promise((r) => setTimeout(r, 3800));

  const diag = (await send('Runtime.evaluate', {
    expression: `({
      jsEnabled: document.documentElement.classList.contains('js'),
      bootSuccess: window.__nlBootOk === true,
      bootDiag: window.__nlBoot || null,
      posterMode: document.body.classList.contains('is-poster-mode'),
      noWebGL: document.body.classList.contains('no-webgl'),
      hasParticles: document.body.classList.contains('has-particles'),
      hrStagePos: getComputedStyle(document.querySelector('.hr-stage')).position,
      s5Bg: getComputedStyle(document.getElementById('s5-replay')).backgroundColor,
      s5Appearance: getComputedStyle(document.getElementById('s5-replay')).appearance,
      title: document.title
    })`,
    returnByValue: true
  })).result.value;

  ws.close();

  if (!diag.jsEnabled || !diag.bootSuccess || diag.bootDiag?.status !== 'ok' || diag.posterMode || diag.noWebGL || !diag.hasParticles) {
    fail(`Historical-cache upgrade failed: ${JSON.stringify(diag)}`);
  }
  if (diag.hrStagePos !== 'fixed') fail(`Expected fixed .hr-stage, got ${diag.hrStagePos}`);
  if (diag.s5Bg !== 'rgba(0, 0, 0, 0)' || diag.s5Appearance !== 'none') {
    fail(`Scene 5 replay style regression: bg=${diag.s5Bg} appearance=${diag.s5Appearance}`);
  }
  if (currentJsRequests.includes('/js/camera-math.js')) {
    fail(`Unversioned /js/camera-math.js requested! Requests: ${currentJsRequests.join(', ')}`);
  }
  const camReqs = currentJsRequests.filter((u) => u.startsWith('/js/camera-math.js'));
  if (camReqs.length !== 1 || camReqs[0] !== `/js/camera-math.js?v=${VERSION}`) {
    fail(`Expected single /js/camera-math.js?v=${VERSION} request, got: ${JSON.stringify(camReqs)} (all: ${JSON.stringify(currentJsRequests)})`);
  }

  console.log('BROWSER_REGRESSION_OK', JSON.stringify({ diag, currentJsRequests }));
} finally {
  proc.kill();
  srv.close();
  try { rmSync(prof, { recursive: true, force: true }); } catch {}
}
