import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import leadHandler from './api/lead.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function loadLocalEnv() {
  const envPath = path.join(__dirname, '.env');
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (key && process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

loadLocalEnv();

const port = Number(process.env.PORT || 4280);
const allowLan = process.argv.includes('--lan') || process.env.HOST === '0.0.0.0';
const host = allowLan ? '0.0.0.0' : '127.0.0.1';

const ROUTES = {
  '/': '/hero.html',
  '/old': '/index.html',
  '/v2': '/v2.html',
  '/v2/': '/v2.html',
  '/compare': '/compare.html',
  '/compare/': '/compare.html',
  '/stories': '/stories.html',
  '/stories/': '/stories.html',
  '/s1': '/stories.html',
  '/s2': '/stories.html',
  '/s3': '/stories.html',
  '/s4': '/stories.html',
  '/s5': '/stories.html',
  '/type': '/type.html',
  '/t1': '/type.html',
  '/t2': '/type.html',
  '/t3': '/type.html',
  '/t4': '/type.html',
  '/t5': '/type.html',
  '/coastal': '/coastal.html',
  '/c1': '/coastal.html',
  '/c2': '/coastal.html',
  '/c3': '/coastal.html',
  '/final': '/final.html',
  '/f1': '/final.html',
  '/f2': '/final.html',
  '/f3': '/final.html',
  '/hero': '/hero.html',
  '/h1': '/hero.html',
  '/h2': '/hero.html',
  '/h3': '/hero.html',
  '/h4': '/hero.html',
  '/cell': '/cell.html',
  '/cell/': '/cell.html',
  '/work-still': '/work-still.html',
  '/work-still/': '/work-still.html',
  '/maker-still': '/maker-still.html',
  '/maker-still/': '/maker-still.html'
};

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon'
};

function getLanAddresses() {
  const results = [];
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        results.push(net.address);
      }
    }
  }
  return results;
}

const PUBLIC_ROOT_FILES = new Set([
  'hero.html',
  'index.html',
  'privacy.html',
  'thanks.html',
  '404.html',
  'v2.html',
  'compare.html',
  'stories.html',
  'type.html',
  'coastal.html',
  'final.html',
  'cell.html',
  'work-still.html',
  'maker-still.html'
]);

const PUBLIC_SUBDIR_EXTS = {
  css: new Set(['.css']),
  js: new Set(['.js']),
  assets: new Set(['.png', '.jpg', '.jpeg', '.webp', '.svg', '.woff2', '.ico'])
};

const BLOCKED_ENCODED_RE = /%2e|%2f|%5c|%25|%00/i;

function resolvePublicFile(reqUrl) {
  const rawPath = (reqUrl || '/').split('?')[0];
  if (!rawPath.startsWith('/') || rawPath.includes('..') || BLOCKED_ENCODED_RE.test(rawPath) || rawPath.includes('\\') || rawPath.includes('\0')) {
    return null;
  }

  let decoded;
  try {
    decoded = decodeURIComponent(rawPath);
  } catch {
    return null;
  }

  if (!decoded.startsWith('/') || decoded.includes('\\') || decoded.includes('\0')) {
    return null;
  }

  const mapped = ROUTES[decoded] || decoded;
  const rel = mapped.slice(1);
  if (!rel) return null;

  const segments = rel.split('/');
  for (const seg of segments) {
    if (!seg || seg === '.' || seg === '..' || seg.startsWith('.')) {
      return null;
    }
  }

  if (segments.length === 1) {
    if (!PUBLIC_ROOT_FILES.has(segments[0])) {
      return null;
    }
    return path.resolve(__dirname, segments[0]);
  }

  const topDir = segments[0];
  const allowedExts = PUBLIC_SUBDIR_EXTS[topDir];
  if (!allowedExts) {
    return null;
  }

  const ext = path.extname(segments[segments.length - 1]).toLowerCase();
  if (!allowedExts.has(ext)) {
    return null;
  }

  const candidate = path.resolve(__dirname, ...segments);
  const rootPrefix = __dirname.endsWith(path.sep) ? __dirname : __dirname + path.sep;
  if (!candidate.startsWith(rootPrefix)) {
    return null;
  }
  return candidate;
}

function send404(res) {
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Not found');
}

const server = http.createServer((req, res) => {
  const reqPath = (req.url || '/').split('?')[0];
  if (reqPath === '/api/lead') {
    Promise.resolve(leadHandler(req, res)).catch(() => {
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, message: "That didn't go through." }));
      }
    });
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    send404(res);
    return;
  }

  const filePath = resolvePublicFile(req.url);
  if (!filePath) {
    send404(res);
    return;
  }

  fs.realpath(__dirname, (rootErr, realRoot) => {
    if (rootErr) {
      send404(res);
      return;
    }
    fs.realpath(filePath, (fileErr, realFile) => {
      const prefix = realRoot.endsWith(path.sep) ? realRoot : realRoot + path.sep;
      if (fileErr || !realFile.startsWith(prefix)) {
        send404(res);
        return;
      }

      fs.stat(realFile, (err, stat) => {
        if (err || !stat.isFile()) {
          send404(res);
          return;
        }

        const ext = path.extname(realFile).toLowerCase();
        const contentType = MIME[ext] || 'application/octet-stream';
        res.writeHead(200, {
          'Content-Type': contentType,
          'Cache-Control': ext === '.jpg' || ext === '.png' ? 'public, max-age=3600' : 'no-store, must-revalidate'
        });
        if (req.method === 'HEAD') {
          res.end();
          return;
        }
        fs.createReadStream(realFile).pipe(res);
      });
    });
  });
});

server.listen(port, host, () => {
  console.log(`\n  Noctiluca Labs — Server`);
  console.log(`  Original 3D:  http://127.0.0.1:${port}/`);
  console.log(`  Story 1:      http://127.0.0.1:${port}/s1`);
  console.log(`  Story 2:      http://127.0.0.1:${port}/s2`);
  console.log(`  Story 3:      http://127.0.0.1:${port}/s3`);
  console.log(`  Story 4:      http://127.0.0.1:${port}/s4`);
  console.log(`  Story 5:      http://127.0.0.1:${port}/s5`);
  console.log(`  Type 1-5:     http://127.0.0.1:${port}/t1 .. /t5`);
  console.log(`  Coastal 1-3:  http://127.0.0.1:${port}/c1 .. /c3`);
  console.log(`  Final 1-3:    http://127.0.0.1:${port}/f1 .. /f3`);
  console.log(`  Hero 1-4:     http://127.0.0.1:${port}/h1 .. /h4`);
  console.log(`  Cell study:   http://127.0.0.1:${port}/cell`);
  console.log(`  Work still:   http://127.0.0.1:${port}/work-still`);
  if (allowLan) {
    for (const ip of getLanAddresses()) {
      console.log(`  Phone:        http://${ip}:${port}/s1`);
    }
  }
  console.log('');
});
