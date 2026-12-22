import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PARITY_PORT || 4296);
const CDP_PORT = Number(process.env.PARITY_CDP_PORT || 9343);

const BROWSER_CANDIDATES = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe'
];
const BROWSER = BROWSER_CANDIDATES.find((p) => fs.existsSync(p));
if (!BROWSER) {
  console.error('No headless Edge/Chrome binary found.');
  process.exit(1);
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function decodePng(buf) {
  const sig = buf.subarray(0, 8).toString('hex');
  if (sig !== '89504e470d0a1a0a') throw new Error('Invalid PNG signature');
  let offset = 8, width = 0, height = 0, bitDepth = 8, colorType = 6;
  const idats = [];
  while (offset < buf.length) {
    const len = buf.readUInt32BE(offset);
    const type = buf.subarray(offset + 4, offset + 8).toString('ascii');
    const data = buf.subarray(offset + 8, offset + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === 'IDAT') {
      idats.push(data);
    } else if (type === 'IEND') break;
    offset += 12 + len;
  }
  const bpp = colorType === 6 ? 4 : (colorType === 2 ? 3 : 4);
  if (bitDepth !== 8 || (colorType !== 6 && colorType !== 2)) {
    throw new Error(`Unsupported PNG bitDepth=${bitDepth} colorType=${colorType}`);
  }
  const raw = zlib.inflateSync(Buffer.concat(idats));
  const stride = width * bpp;
  const rgba = new Uint8Array(width * height * 4);
  let pos = 0;
  const paeth = (a, b, c) => {
    const p = a + b - c;
    const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
    return (pa <= pb && pa <= pc) ? a : (pb <= pc ? b : c);
  };
  const prev = new Uint8Array(stride);
  const cur = new Uint8Array(stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[pos++];
    for (let x = 0; x < stride; x++) {
      const val = raw[pos++];
      const a = x >= bpp ? cur[x - bpp] : 0;
      const b = prev[x];
      const c = x >= bpp ? prev[x - bpp] : 0;
      let recon = val;
      if (filter === 1) recon = (val + a) & 255;
      else if (filter === 2) recon = (val + b) & 255;
      else if (filter === 3) recon = (val + ((a + b) >> 1)) & 255;
      else if (filter === 4) recon = (val + paeth(a, b, c)) & 255;
      cur[x] = recon;
    }
    for (let x = 0; x < width; x++) {
      const si = x * bpp, di = (y * width + x) * 4;
      rgba[di] = cur[si];
      rgba[di + 1] = cur[si + 1];
      rgba[di + 2] = cur[si + 2];
      rgba[di + 3] = bpp === 4 ? cur[si + 3] : 255;
    }
    prev.set(cur);
  }
  return { width, height, rgba };
}

function diffMaskRegion(pngA, pngB, rects) {
  if (pngA.width !== pngB.width || pngA.height !== pngB.height) return 100;
  const W = pngA.width;
  const H = pngA.height;
  // Build mask of UI/text pixels (ignoring the animated sea background!)
  const mask = new Uint8Array(W * H);
  let maskedPixels = 0;
  for (const r of rects) {
    const x0 = Math.max(0, Math.floor(r.x));
    const y0 = Math.max(0, Math.floor(r.y));
    const x1 = Math.min(W - 16, Math.ceil(r.x + r.w));
    const y1 = Math.min(H, Math.ceil(r.y + r.h));
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const idx = y * W + x;
        if (!mask[idx]) {
          mask[idx] = 1;
          maskedPixels++;
        }
      }
    }
  }
  // If no foreground UI text rects are visible on this frame (e.g. dive sea-only beat), use header + upper frame band
  if (maskedPixels === 0) {
    for (let y = 0; y < Math.min(H, 68); y++) {
      for (let x = 0; x < W; x++) {
        mask[y * W + x] = 1;
        maskedPixels++;
      }
    }
  }
  let overTol = 0;
  for (let idx = 0; idx < W * H; idx++) {
    if (!mask[idx]) continue;
    const p = idx * 4;
    if (
      Math.abs(pngA.rgba[p] - pngB.rgba[p]) > 6 ||
      Math.abs(pngA.rgba[p + 1] - pngB.rgba[p + 1]) > 6 ||
      Math.abs(pngA.rgba[p + 2] - pngB.rgba[p + 2]) > 6
    ) {
      overTol++;
    }
  }
  return (overTol / Math.max(1, maskedPixels)) * 100;
}

class CDPClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.ready = new Promise((res, rej) => {
      this.ws.addEventListener('open', res, { once: true });
      this.ws.addEventListener('error', () => rej(new Error('WS error')), { once: true });
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { res, rej } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) rej(new Error(msg.error.message));
        else res(msg.result);
      }
    });
  }
  async send(method, params = {}) {
    await this.ready;
    const id = ++this.id;
    return new Promise((res, rej) => {
      const timer = setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          rej(new Error(`CDP timeout on ${method}`));
        }
      }, 25000);
      this.pending.set(id, {
        res: (v) => { clearTimeout(timer); res(v); },
        rej: (e) => { clearTimeout(timer); rej(e); }
      });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  close() { try { this.ws.close(); } catch {} }
}

const FRACTIONS = [
  { frac: 0.00, name: 'S1 Hero night' },
  { frac: 0.05, name: 'S1 Hero wake' },
  { frac: 0.10, name: 'S1 Hero glow' },
  { frac: 0.16, name: 'S2 Drift entry' },
  { frac: 0.24, name: 'S2 Drift mid' },
  { frac: 0.33, name: 'S3 Three cells' },
  { frac: 0.42, name: 'S4 Work showcase' },
  { frac: 0.50, name: 'S4->S5 transition' },
  { frac: 0.59, name: 'S5 Current thread' },
  { frac: 0.68, name: 'S6 Route step 1' },
  { frac: 0.77, name: 'S6 Route step 3' },
  { frac: 0.86, name: 'S7 Lightkeeper' },
  { frac: 0.94, name: 'S7->S8 predawn' },
  { frac: 1.00, name: 'S8 Letter form' }
];

async function getUiRects(cdp) {
  const res = await cdp.send('Runtime.evaluate', {
    expression: `(() => {
      const vw = window.innerWidth, vh = window.innerHeight;
      const sels = '#hr-header, .hr-scene, .s2-heading, .s2-line, .s3-heading, .s3-copy, .s3-closing, .s4-heading, .cw-shot-wrap, .cw-copy, .s5-head, .s5-beat, .s6-heading, .s6-step, .s7-copy-col, .s8-intro, .s8-form-col, .site-footer';
      const rects = [];
      for (const el of document.querySelectorAll(sels)) {
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) continue;
        const r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2 || r.bottom <= 0 || r.top >= vh || r.right <= 0 || r.left >= vw) continue;
        rects.push({ x: r.left, y: r.top, w: r.width, h: r.height });
      }
      return rects;
    })()`,
    returnByValue: true
  });
  return res.result.value || [];
}

async function scrollAndCapture(cdp, targetY) {
  const goalY = Math.round(targetY);
  await cdp.send('Runtime.evaluate', {
    expression: `window.__nlSettledY = -1; window.scrollTo({ top: ${goalY}, behavior: 'instant' });`
  });
  await wait(950);
  for (let i = 0; i < 12; i++) {
    const ok = (await cdp.send('Runtime.evaluate', {
      expression: `(() => {
        if (window.__nlSettledY !== Math.round(window.scrollY || 0)) return false;
        const st = window.ScrollTrigger;
        if (!st) return true;
        if (typeof st.isScrolling === 'function' && st.isScrolling()) return false;
        return st.getAll().every((t) => !(t.getTween && t.getTween()?.isActive?.()));
      })()`,
      returnByValue: true
    })).result.value;
    if (ok) break;
    await wait(250);
  }
  await wait(460);
  const rects = await getUiRects(cdp);
  // Ignore animated WebGL sea, drifting particles, ambient float, and animated cell canvases strictly during UI snapshot
  await cdp.send('Runtime.evaluate', {
    expression: `(() => {
      for (const id of ['hr-canvas', 'hr-particles']) {
        const el = document.getElementById(id);
        if (el) el.style.visibility = 'hidden';
      }
      document.querySelectorAll('.s8-cell-canvas, .s3-canvas').forEach((el) => { el.style.visibility = 'hidden'; });
      document.body.classList.add('is-parity-freeze');
    })()`
  });
  const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
  await cdp.send('Runtime.evaluate', {
    expression: `(() => {
      document.body.classList.remove('is-parity-freeze');
      for (const id of ['hr-canvas', 'hr-particles']) {
        const el = document.getElementById(id);
        if (el) el.style.visibility = '';
      }
      document.querySelectorAll('.s8-cell-canvas, .s3-canvas').forEach((el) => { el.style.visibility = ''; });
    })()`
  });
  return { png: decodePng(Buffer.from(shot.data, 'base64')), rects };
}

async function slowSweep(cdp, curY, toY) {
  const dist = Math.abs(toY - curY);
  const steps = Math.max(3, Math.min(8, Math.ceil(dist / 650)));
  for (let s = 1; s < steps; s++) {
    const y = curY + (toY - curY) * (s / steps);
    await cdp.send('Runtime.evaluate', { expression: `window.scrollTo({ top: ${Math.round(y)}, behavior: 'instant' });` });
    await wait(28);
  }
  return scrollAndCapture(cdp, toY);
}

async function runViewport(cdp, label, { width, height, mobile }) {
  await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
  await cdp.send('Page.navigate', { url: `http://127.0.0.1:${PORT}/` });
  await wait(300);
  await cdp.send('Page.reload', { ignoreCache: true });
  for (let i = 0; i < 40; i++) {
    const rdy = (await cdp.send('Runtime.evaluate', { expression: 'Boolean(window.__nlBootReady)', returnByValue: true })).result.value;
    if (rdy) break;
    await wait(120);
  }
  await wait(400);

  // Measure full scroll height
  const maxScroll = (await cdp.send('Runtime.evaluate', {
    expression: `Math.max(1, document.documentElement.scrollHeight - window.innerHeight)`,
    returnByValue: true
  })).result.value;

  const forward = [];
  let curY = 0;
  for (const item of FRACTIONS) {
    const y = Math.round(maxScroll * item.frac);
    const cap = item.frac === 0 ? await scrollAndCapture(cdp, y) : await slowSweep(cdp, curY, y);
    curY = y;
    forward.push({ ...item, y, ...cap });
  }

  const reverse = new Array(FRACTIONS.length);
  for (let i = FRACTIONS.length - 1; i >= 0; i--) {
    const y = Math.round(maxScroll * FRACTIONS[i].frac);
    reverse[i] = await slowSweep(cdp, curY, y);
    curY = y;
  }

  // Fast flick down (jumps in ~3 huge steps) and stop at sample points
  await scrollAndCapture(cdp, maxScroll);
  const flickDown = new Array(FRACTIONS.length);
  await scrollAndCapture(cdp, 0);
  for (let i = 0; i < FRACTIONS.length; i++) {
    const y = Math.round(maxScroll * FRACTIONS[i].frac);
    flickDown[i] = await scrollAndCapture(cdp, y);
  }

  // Fast flick up from bottom back to top
  await scrollAndCapture(cdp, maxScroll);
  const flickUp = new Array(FRACTIONS.length);
  for (let i = FRACTIONS.length - 1; i >= 0; i--) {
    const y = Math.round(maxScroll * FRACTIONS[i].frac);
    flickUp[i] = await scrollAndCapture(cdp, y);
  }

  console.log(`\n=== ${label} (${width}x${height}, maxScroll=${maxScroll}px) ===`);
  console.log('Pos | Scene               | Y(px)  | Fwd-Rev% | Fwd-FlkDn% | Fwd-FlkUp% | Result');
  console.log('----+---------------------+--------+----------+------------+------------+-------');

  let allOk = true;
  for (let i = 0; i < FRACTIONS.length; i++) {
    const f = forward[i];
    const rects = [...f.rects, ...reverse[i].rects];
    const dRev = diffMaskRegion(f.png, reverse[i].png, rects);
    const dDn = diffMaskRegion(f.png, flickDown[i].png, rects);
    const dUp = diffMaskRegion(f.png, flickUp[i].png, rects);
    const pass = dRev < 0.5 && dDn < 0.5 && dUp < 0.5;
    if (!pass) allOk = false;
    const row = [
      String(i + 1).padStart(2, '0') + ' ',
      f.name.padEnd(19),
      String(f.y).padStart(6),
      dRev.toFixed(2).padStart(7) + '%',
      dDn.toFixed(2).padStart(9) + '%',
      dUp.toFixed(2).padStart(9) + '%',
      pass ? 'PASS' : 'FAIL'
    ].join(' | ');
    console.log(row);
  }
  return allOk;
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nl-parity-'));
const server = spawn('node', ['server.mjs'], {
  cwd: ROOT,
  env: { ...process.env, PORT: String(PORT) },
  stdio: ['ignore', 'ignore', 'ignore']
});

let edge;
try {
  for (let i = 0; i < 25; i++) {
    try { const r = await fetch(`http://127.0.0.1:${PORT}/`); if (r.ok) break; } catch {}
    await wait(150);
  }

  edge = spawn(BROWSER, [
    '--headless=new',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-background-networking',
    '--disable-features=msEdgeSidebarV2',
    '--enable-webgl',
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
    '--no-sandbox',
    '--disable-gpu-sandbox',
    '--remote-allow-origins=*',
    `--remote-debugging-port=${CDP_PORT}`,
    `--user-data-dir=${tmpDir}`,
    'about:blank'
  ], { stdio: ['ignore', 'ignore', 'ignore'] });

  let wsPageUrl = null;
  let deskTargetId = null;
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json();
      const page = list.find((t) => t.type === 'page' && t.url === 'about:blank' && t.webSocketDebuggerUrl)
        || list.find((t) => t.type === 'page' && !t.url.startsWith('edge://') && t.webSocketDebuggerUrl);
      if (page) { wsPageUrl = page.webSocketDebuggerUrl; deskTargetId = page.id; break; }
    } catch {}
    await wait(200);
  }
  if (!wsPageUrl) throw new Error('Could not connect to browser CDP');

  const cdp = new CDPClient(wsPageUrl);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  const deskOk = await runViewport(cdp, 'Desktop', { width: 1440, height: 900, mobile: false });
  cdp.close();

  const mobTarget = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/new?about:blank`, { method: 'PUT' })).json().catch(async () => {
    const list = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json();
    return list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
  });
  if (deskTargetId && mobTarget?.id !== deskTargetId) {
    await fetch(`http://127.0.0.1:${CDP_PORT}/json/close/${deskTargetId}`).catch(() => {});
  }
  const cdpMob = new CDPClient(mobTarget.webSocketDebuggerUrl);
  await cdpMob.send('Page.enable');
  await cdpMob.send('Runtime.enable');
  await cdpMob.send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__nlSkipLowFpsPoster = true;' });
  const mobOk = await runViewport(cdpMob, 'Mobile', { width: 390, height: 844, mobile: true });
  cdpMob.close();

  if (!deskOk || !mobOk) {
    console.error('\nPARITY CHECK FAILED: at least one position exceeded 0.50% UI difference.');
    process.exitCode = 1;
  } else {
    console.log('\nPARITY CHECK PASSED: all desktop and mobile positions < 0.50%.');
  }
} catch (err) {
  console.error('PARITY ERROR:', err);
  process.exitCode = 1;
} finally {
  try { edge?.kill(); } catch {}
  try { server.kill(); } catch {}
  await wait(250);
  try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  process.exit(process.exitCode || 0);
}
