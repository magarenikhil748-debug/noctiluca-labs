import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const failures = [];

function walkFiles(dir, ignoreDirs = new Set(['node_modules', '.git', '.vercel'])) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ignoreDirs.has(ent.name)) continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...walkFiles(full, ignoreDirs));
    else if (ent.isFile()) out.push(full);
  }
  return out;
}

const toRel = (p) => path.relative(ROOT, p).replace(/\\/g, '/');

// Collect all source files that may reference assets/
const HTML_FILES = ['index.html', 'privacy.html', 'thanks.html', '404.html']
  .map((f) => path.join(ROOT, f))
  .filter((f) => fs.existsSync(f));
const CSS_FILES = walkFiles(path.join(ROOT, 'css'));
const JS_FILES = walkFiles(path.join(ROOT, 'js'));
const SOURCE_FILES = [...HTML_FILES, ...CSS_FILES, ...JS_FILES];
const SOURCE_TEXTS = new Map(SOURCE_FILES.map((f) => [toRel(f), fs.readFileSync(f, 'utf8')]));
const ALL_SOURCE_BLOB = Array.from(SOURCE_TEXTS.values()).join('\n');

// 1. Every file in assets/ must be referenced from index/privacy/thanks/404/css/js
const ASSET_FILES = walkFiles(path.join(ROOT, 'assets'));
for (const abs of ASSET_FILES) {
  const rel = toRel(abs); // assets/...
  const base = path.basename(abs);
  const shortRel = rel.replace(/^assets\//, '');
  if (!ALL_SOURCE_BLOB.includes(rel) && !ALL_SOURCE_BLOB.includes(shortRel) && !ALL_SOURCE_BLOB.includes(base)) {
    failures.push(`Unreferenced file in assets/: ${rel}`);
  }
}

// 2. HTML files must not reference missing local files, and no legacy filenames
for (const abs of HTML_FILES) {
  const relHtml = toRel(abs);
  const html = SOURCE_TEXTS.get(relHtml);
  const attrRe = /(?:src|href)=["']([^"'#?]+)(?:\?[^"']*)?["']/gi;
  let m;
  while ((m = attrRe.exec(html)) !== null) {
    const target = m[1].trim();
    if (!target || target.startsWith('http://') || target.startsWith('https://') || target.startsWith('mailto:') || target.startsWith('tel:')) continue;
    const clean = target.replace(/^\.?\//, '');
    if (!clean) continue;
    const resolved = path.join(ROOT, clean);
    if (!fs.existsSync(resolved)) {
      failures.push(`${relHtml} references missing local file: ${target}`);
    }
  }
}

// 3. og:image and twitter:image files must exist locally
const indexHtml = SOURCE_TEXTS.get('index.html') || '';
for (const prop of ['og:image', 'twitter:image']) {
  const re = new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]+content=["']([^"']+)["']`, 'i');
  const m = re.exec(indexHtml);
  if (!m) {
    failures.push(`index.html missing ${prop} meta tag`);
    continue;
  }
  const urlVal = m[1];
  const uPath = urlVal.replace(/^https?:\/\/[^/]+\//i, '').split('?')[0];
  const localPath = path.join(ROOT, uPath);
  if (!fs.existsSync(localPath)) {
    failures.push(`${prop} file does not exist locally: ${uPath}`);
  }
}

// 4. Git tracked check: no desktop.ini, Thumbs.db, .env (except .env.example)
try {
  const tracked = execSync('git ls-files', { cwd: ROOT, encoding: 'utf8' })
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  for (const t of tracked) {
    const base = path.basename(t).toLowerCase();
    if (base === 'desktop.ini' || base === 'thumbs.db') {
      failures.push(`Tracked OS metadata file found in git index: ${t}`);
    }
    if ((base === '.env' || base.startsWith('.env.')) && base !== '.env.example') {
      failures.push(`Tracked env file found in git index: ${t}`);
    }
  }
} catch (err) {
  failures.push(`Failed running git ls-files: ${err.message}`);
}

// 5. Title/description must not contain "chasing it"
for (const abs of HTML_FILES) {
  const relHtml = toRel(abs);
  const html = SOURCE_TEXTS.get(relHtml);
  const headMatches = [
    ...html.matchAll(/<title[^>]*>([\s\S]*?)<\/title>/gi),
    ...html.matchAll(/<meta[^>]+(?:name|property)=["'](?:description|og:title|og:description|twitter:title|twitter:description)["'][^>]*>/gi)
  ];
  for (const hm of headMatches) {
    if (/chasing it/i.test(hm[0])) {
      failures.push(`${relHtml} title/description still contains "chasing it": ${hm[0].trim()}`);
    }
  }
}

// 6. Debug query params (?dawn, ?anim, ?cam, ?perf) must only appear inside allowDebugParams / isLocalDebugHost gate
for (const [rel, text] of SOURCE_TEXTS.entries()) {
  if (rel.startsWith('js/vendor/')) continue;
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    if (/(\?|\bget\(['"])(dawn|anim|cam|perf)\b/i.test(ln) || /[?&](dawn|anim|cam|perf)=/i.test(ln)) {
      const ctx = lines.slice(Math.max(0, i - 10), Math.min(lines.length, i + 4)).join('\n');
      const guarded = rel === 'js/hero-main.js' && (/allowDebugParams/.test(ctx) || /window\.location\.search\.includes\(['"]dawn=1['"]\)/.test(ln));
      if (!guarded) {
        failures.push(`Debug param outside isLocalDebugHost gate at ${rel}:${i + 1}: ${ln.trim()}`);
      }
    }
  }
}
if (SOURCE_TEXTS.has('js/hero-main.js')) {
  const hm = SOURCE_TEXTS.get('js/hero-main.js');
  if (!hm.includes('const allowDebugParams = isLocalDebugHost();')) {
    failures.push('js/hero-main.js missing isLocalDebugHost() guard for allowDebugParams');
  }
  const searchGets = [...hm.matchAll(/URLSearchParams\(window\.location\.search\)\.get\(['"]([^'"]+)['"]\)/g)];
  for (const sg of searchGets) {
    const sliceBefore = hm.slice(Math.max(0, sg.index - 220), sg.index + sg[0].length);
    if (!sliceBefore.includes('allowDebugParams')) {
      failures.push(`URLSearchParams query param "${sg[1]}" missing allowDebugParams guard`);
    }
  }
}

// 7. No .jpg/.jpeg/.png over 300 KB; poster WebPs under 120 KB
const MAX_IMG_BYTES = 300 * 1024;
for (const abs of walkFiles(ROOT)) {
  const ext = path.extname(abs).toLowerCase();
  if (ext === '.jpg' || ext === '.jpeg' || ext === '.png') {
    const size = fs.statSync(abs).size;
    if (size > MAX_IMG_BYTES) {
      failures.push(`Image exceeds 300 KB (${size} bytes): ${toRel(abs)}`);
    }
  }
}
for (const poster of ['assets/poster-night.webp', 'assets/poster-glow.webp']) {
  const p = path.join(ROOT, poster);
  if (!fs.existsSync(p)) failures.push(`Missing hero poster: ${poster}`);
  else if (fs.statSync(p).size > 120 * 1024) failures.push(`${poster} exceeds 120 KB (${fs.statSync(p).size} bytes)`);
}

if (failures.length) {
  console.error('RELEASE CHECK FAILED:');
  for (const f of failures) console.error('  -', f);
  process.exit(1);
}

console.log(`Release check passed: ${ASSET_FILES.length} assets verified, ${SOURCE_FILES.length} source files scanned, 0 failures.`);
