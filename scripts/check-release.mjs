import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const failures = [];
const warnings = [];

const HTML_RELS = ['index.html', 'privacy.html', 'thanks.html', '404.html'];
const ACTIVE_SOURCE_RELS = [
  'index.html',
  'privacy.html',
  'thanks.html',
  '404.html',
  'css/hero.css',
  'css/pages.css',
  'js/boot-scroll.js',
  'js/camera-math.js',
  'js/cell-window.js',
  'js/hero-main.js',
  'js/hero-ocean.js',
  'js/lightkeeper-points.js',
  'js/noctiluca-cell.js',
  'js/particles.js',
  'js/thanks.js',
  'js/work-config.js'
];

for (const rel of ACTIVE_SOURCE_RELS) {
  if (!fs.existsSync(path.join(ROOT, rel))) {
    failures.push(`Missing active source file: ${rel}`);
  }
}

const ACTIVE_TEXTS = new Map(
  ACTIVE_SOURCE_RELS.filter((rel) => fs.existsSync(path.join(ROOT, rel))).map((rel) => [
    rel,
    fs.readFileSync(path.join(ROOT, rel), 'utf8')
  ])
);

const isExternal = (u) => /^(?:https?:|mailto:|tel:|data:|blob:|#)/i.test(u);
function resolveLocalRef(ref, baseRel) {
  const clean = ref.split(/[?#]/)[0].trim();
  if (!clean || isExternal(clean)) return null;
  if (clean.startsWith('/')) {
    if (clean === '/' || clean === '/privacy' || clean === '/privacy/' || clean === '/thanks' || clean === '/thanks/' || clean === '/api/lead') {
      return null;
    }
    return clean.slice(1);
  }
  const baseDir = path.posix.dirname(baseRel.replace(/\\/g, '/'));
  return path.posix.normalize(path.posix.join(baseDir === '.' ? '' : baseDir, clean));
}

// 1. Referenced local assets, scripts, and stylesheets in active HTML files
for (const relHtml of HTML_RELS) {
  const html = ACTIVE_TEXTS.get(relHtml) || '';
  const attrRe = /(?:src|href)=["']([^"']+)["']/gi;
  let m;
  while ((m = attrRe.exec(html)) !== null) {
    const resolved = resolveLocalRef(m[1], relHtml);
    if (!resolved) continue;
    if (!fs.existsSync(path.join(ROOT, resolved))) {
      failures.push(`${relHtml} references missing local file: ${m[1]}`);
    }
  }
}

// 2. CSS url(...) references (relative & root-relative, ignoring external/data)
for (const relCss of ['css/hero.css', 'css/pages.css']) {
  const css = ACTIVE_TEXTS.get(relCss) || '';
  const urlRe = /url\(\s*['"]?([^'")]+)['"]?\s*\)/gi;
  let m;
  while ((m = urlRe.exec(css)) !== null) {
    const resolved = resolveLocalRef(m[1], relCss);
    if (!resolved) continue;
    if (!fs.existsSync(path.join(ROOT, resolved))) {
      failures.push(`${relCss} references missing url(): ${m[1]}`);
    }
  }
}

// 3. Dynamic JS asset references (./assets/... or /assets/...)
for (const [rel, text] of ACTIVE_TEXTS.entries()) {
  if (!rel.endsWith('.js')) continue;
  const assetRe = /['"](\.?\/assets\/[^'"]+)['"]/g;
  let m;
  while ((m = assetRe.exec(text)) !== null) {
    const resolved = resolveLocalRef(m[1], 'index.html');
    if (resolved && !fs.existsSync(path.join(ROOT, resolved))) {
      failures.push(`${rel} references missing dynamic asset: ${m[1]}`);
    }
  }
}

// 4. Image size budgets
const BUDGETS = [
  { rel: 'assets/poster-night-v1.webp', max: 120 * 1024 },
  { rel: 'assets/poster-glow-v1.webp', max: 120 * 1024 },
  { rel: 'assets/og-image-v2-1.png', max: 300 * 1024 },
  { rel: 'assets/lightkeeper-v2.jpg', max: 150 * 1024 },
  { rel: 'assets/work/tavero.webp', max: 150 * 1024 },
  { rel: 'assets/work/lumina.webp', max: 150 * 1024 },
  { rel: 'assets/work/cozy.webp', max: 150 * 1024 }
];
for (const { rel, max } of BUDGETS) {
  const p = path.join(ROOT, rel);
  if (!fs.existsSync(p)) {
    failures.push(`Missing required image asset: ${rel}`);
  } else {
    const sz = fs.statSync(p).size;
    if (sz > max) failures.push(`${rel} exceeds budget (${sz} > ${max} bytes)`);
  }
}

// Fail on any unexpected oversized image anywhere under assets/
function walkAssets(dir) {
  if (!fs.existsSync(dir)) return;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walkAssets(full);
    else if (/\.(png|jpe?g|webp|gif)$/i.test(ent.name)) {
      const rel = path.relative(ROOT, full).replace(/\\/g, '/');
      if (!BUDGETS.some((b) => b.rel === rel) && rel !== 'assets/apple-touch-icon.png') {
        const sz = fs.statSync(full).size;
        if (sz > 300 * 1024) failures.push(`Unexpected oversized image asset: ${rel} (${sz} bytes)`);
      }
    }
  }
}
walkAssets(path.join(ROOT, 'assets'));

// 5. No obsolete hero photos, obsolete OG image, or "chasing it" metadata/title (preserving approved visible hero <h2> copy)
for (const [rel, text] of ACTIVE_TEXTS.entries()) {
  if (/ocean-(?:dark|glow)\.jpg/i.test(text)) {
    failures.push(`Active file still references obsolete hero photo: ${rel}`);
  }
  if (/assets\/og-image\.png/i.test(text)) {
    failures.push(`Active file still references obsolete OG image: ${rel}`);
  }
  if (rel.endsWith('.html')) {
    const headMatch = /<head[\s\S]*?<\/head>/i.exec(text);
    if (headMatch && /chasing it/i.test(headMatch[0])) {
      failures.push(`${rel} <head> metadata still contains obsolete "chasing it" text`);
    }
  } else if (/chasing it/i.test(text)) {
    failures.push(`Active file still contains obsolete "chasing it" metadata/copy: ${rel}`);
  }
}

// 6. Verify og:image, twitter:image, and JSON-LD parse cleanly
const indexHtml = ACTIVE_TEXTS.get('index.html') || '';
for (const prop of ['og:image', 'twitter:image']) {
  const re = new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]+content=["']([^"']+)["']`, 'i');
  const m = re.exec(indexHtml);
  if (!m) {
    failures.push(`index.html missing ${prop} meta tag`);
    continue;
  }
  const uPath = m[1].replace(/^https?:\/\/[^/]+\//i, '').split('?')[0];
  if (!fs.existsSync(path.join(ROOT, uPath))) {
    failures.push(`${prop} file does not exist locally: ${uPath}`);
  }
}
const ldMatch = /<script\s+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/i.exec(indexHtml);
if (!ldMatch) {
  failures.push('index.html missing application/ld+json block');
} else {
  try {
    JSON.parse(ldMatch[1]);
  } catch (err) {
    failures.push(`Invalid JSON-LD in index.html: ${err.message}`);
  }
}

// 7. Robots/noindex hygiene checks
if (!/name=["']robots["'][^>]*noindex/i.test(ACTIVE_TEXTS.get('thanks.html') || '')) {
  failures.push('thanks.html missing noindex robots meta');
}
if (/rel=["']canonical["']/i.test(ACTIVE_TEXTS.get('thanks.html') || '')) {
  failures.push('thanks.html must not carry a canonical tag');
}
if (!/name=["']robots["'][^>]*noindex/i.test(ACTIVE_TEXTS.get('404.html') || '')) {
  failures.push('404.html missing noindex robots meta');
}

// 8. Debug query params (?dawn, ?anim, ?cam, ?perf) must stay gated behind allowDebugParams / isLocalDebugHost
for (const [rel, text] of ACTIVE_TEXTS.entries()) {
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
const hm = ACTIVE_TEXTS.get('js/hero-main.js') || '';
if (!hm.includes('const allowDebugParams = isLocalDebugHost();')) {
  failures.push('js/hero-main.js missing isLocalDebugHost() guard for allowDebugParams');
}
for (const sg of hm.matchAll(/URLSearchParams\(window\.location\.search\)\.get\(['"]([^'"]+)['"]\)/g)) {
  const sliceBefore = hm.slice(Math.max(0, sg.index - 220), sg.index + sg[0].length);
  if (!sliceBefore.includes('allowDebugParams')) {
    failures.push(`URLSearchParams query param "${sg[1]}" missing allowDebugParams guard`);
  }
}

// 9. Git tracked files: FAIL on .env secrets AND FAIL on desktop.ini / Thumbs.db
try {
  const tracked = execSync('git ls-files', { cwd: ROOT, encoding: 'utf8' })
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  for (const t of tracked) {
    const base = path.basename(t).toLowerCase();
    if ((base === '.env' || base.startsWith('.env.')) && base !== '.env.example') {
      failures.push(`Tracked env file found in git index: ${t}`);
    }
    if (base === 'desktop.ini' || base === 'thumbs.db') {
      failures.push(`Tracked OS metadata file found in git index: ${t}`);
    }
    if (t.startsWith('AUDIT/') || t.startsWith('db/') || t.startsWith('scripts/')) {
      // Ensure private paths remain excluded from deployment via .vercelignore (checked below)
    }
  }
} catch (err) {
  failures.push(`Failed running git ls-files: ${err.message}`);
}

// 10. .vercelignore exclusions + vercel.json validity & no wildcard immutable or catch-all rewrite
const viPath = path.join(ROOT, '.vercelignore');
if (!fs.existsSync(viPath)) {
  failures.push('Missing .vercelignore');
} else {
  const viLines = fs.readFileSync(viPath, 'utf8').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (const req of ['db/', 'scripts/', 'AUDIT/', '.env', '.env.*', 'server.mjs', 'README.md', 'desktop.ini', 'Thumbs.db']) {
    if (!viLines.includes(req)) failures.push(`.vercelignore missing required entry: ${req}`);
  }
}

const vjPath = path.join(ROOT, 'vercel.json');
if (!fs.existsSync(vjPath)) {
  failures.push('Missing vercel.json');
} else {
  const vj = JSON.parse(fs.readFileSync(vjPath, 'utf8'));
  if (vj.framework !== null) failures.push('vercel.json framework must remain null');
  for (const rw of vj.rewrites || []) {
    if (rw.source === '/(.*)' || rw.source === '/:path*' || rw.source === '/*') {
      failures.push(`Catch-all rewrite forbidden in vercel.json: ${rw.source}`);
    }
    const destDisk = path.join(ROOT, rw.destination.replace(/^\//, ''));
    if (!fs.existsSync(destDisk)) failures.push(`vercel.json rewrite target missing: ${rw.destination}`);
  }
  for (const rule of vj.headers || []) {
    const isWildcard = rule.source.includes('(');
    const hasImm = (rule.headers || []).some((h) => h.key === 'Cache-Control' && /immutable/i.test(h.value));
    if (isWildcard && hasImm) failures.push(`Wildcard immutable Cache-Control rule forbidden: ${rule.source}`);
    if (!isWildcard && rule.source !== '/') {
      const disk = path.join(ROOT, rule.source.slice(1));
      if (!fs.existsSync(disk)) failures.push(`vercel.json exact header path missing on disk: ${rule.source}`);
    }
  }
}

if (warnings.length) {
  console.warn('RELEASE CHECK WARNINGS:');
  for (const w of warnings) console.warn('  -', w);
}
if (failures.length) {
  console.error('RELEASE CHECK FAILED:');
  for (const f of failures) console.error('  -', f);
  process.exit(1);
}

console.log(`Release check passed: ${ACTIVE_SOURCE_RELS.length} active source files, ${BUDGETS.length} budgeted images verified, ${warnings.length} warning(s), 0 failures.`);
