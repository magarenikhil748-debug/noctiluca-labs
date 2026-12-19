// Noctiluca Labs — /compare 5-Version Comparison & Live Tweak Studio
// Smooth GPU-friendly dual-frame simulation + 2D crest sparks across all 5 cards
// simultaneously (zero WebGL context-limit risk), syncing edits directly to /v2?variant=N.

import {
  DEFAULT_VARIANTS,
  DISPLAY_FONTS,
  BODY_FONTS,
  getFontCss,
  getPlacementLabel,
  getTransitionLabel,
  loadAllVariants,
  saveVariantState,
  resetVariantState,
  renderAccentHeadline
} from './hero-variants.js';
import { createTweakPanel } from './tweak-panel.js';

const DARK_SRC = './assets/ocean-dark.jpg';
const GLOW_SRC = './assets/ocean-glow.jpg';

const cardsWrap = document.getElementById('cards-wrap');
const cardsGrid = document.getElementById('cards-grid');
const matrixBody = document.getElementById('matrix-body');
const tideSlider = document.getElementById('tide-slider');
const tidePct = document.getElementById('tide-pct');
const playBtn = document.getElementById('play-toggle');
const playIcon = document.getElementById('play-icon');
const openTweakBtn = document.getElementById('open-tweak');
const tweakMount = document.getElementById('tweak-mount');
const viewBtns = Array.from(document.querySelectorAll('[data-view]')).filter((el) => el.tagName === 'BUTTON');
const frameBtns = Array.from(document.querySelectorAll('[data-frame]')).filter((el) => el.tagName === 'BUTTON');

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let variants = loadAllVariants();
let selectedId = 1;
let tideProgress = reducedMotion ? 1 : 0.68; // start showing glowing bloom across all 5 cards immediately!
let isPlaying = false;
let playDir = 1;

tideSlider.value = String(Math.round(tideProgress * 100));
tidePct.textContent = `${Math.round(tideProgress * 100)}%`;

function clamp(v, a = 0, b = 1) {
  return Math.max(a, Math.min(b, v));
}

function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

// Compute CSS transition masks differentiating all 5 transition modes cleanly in the 5-across studio
function applyCardTransition(refs, v, p) {
  const zoom = 1 + Number(v.opticalZoom) * smoothstep(0, 0.92, p);
  refs.darkImg.style.transform = `scale(${zoom.toFixed(4)})`;
  refs.glowImg.style.transform = `scale(${zoom.toFixed(4)})`;

  let mask = 'none';
  let opacity = p;
  let filter = 'none';

  switch (v.transition) {
    case 'foam-luminance': {
      // Simulate bright foam crest igniting across the full wave width simultaneously before water deepens
      opacity = smoothstep(0.02, 0.85, p);
      const contrastBoost = 1 + (1 - opacity) * 0.65 * (p > 0.02 ? 1 : 0);
      const brightBoost = 1 + (1 - opacity) * 0.25 * (p > 0.02 ? 1 : 0);
      filter = p > 0.01 && p < 0.95 ? `saturate(${(1.15 + (1 - opacity) * 0.35).toFixed(2)}) contrast(${contrastBoost.toFixed(2)}) brightness(${brightBoost.toFixed(2)})` : 'none';
      break;
    }
    case 'cliff-wipe': {
      // Sweeps organically from right cliff surf toward left horizon
      const lead = p * 128;
      mask = `linear-gradient(270deg, rgba(0,0,0,1) ${Math.max(0, lead - 22)}%, rgba(0,0,0,0) ${lead + 6}%)`;
      opacity = p < 0.02 ? 0 : 1;
      break;
    }
    case 'crest-surge': {
      // Bright horizontal wave band around y≈58% flares first, then fills dark troughs
      const spread = p * 82;
      mask = `linear-gradient(171deg, rgba(0,0,0,0) ${Math.max(0, 58 - spread - 12)}%, rgba(0,0,0,1) ${Math.max(0, 58 - spread + 8)}%, rgba(0,0,0,1) ${Math.min(100, 58 + spread - 8)}%, rgba(0,0,0,0) ${Math.min(100, 58 + spread + 12)}%)`;
      opacity = smoothstep(0.0, 0.14, p);
      break;
    }
    case 'radial-bloom': {
      // Expands radially from mid-ocean breaking wave outward
      const rx = p * 98;
      const ry = p * 68;
      mask = `radial-gradient(ellipse ${rx.toFixed(1)}% ${ry.toFixed(1)}% at 54% 58%, rgba(0,0,0,1) 52%, rgba(0,0,0,0) 100%)`;
      opacity = smoothstep(0.0, 0.12, p);
      break;
    }
    default: {
      // Slow optical aperture crossfade
      opacity = smoothstep(0.02, 0.90, p);
      break;
    }
  }

  refs.glowImg.style.opacity = opacity.toFixed(4);
  refs.glowImg.style.webkitMaskImage = mask;
  refs.glowImg.style.maskImage = mask;
  refs.glowImg.style.filter = filter;

  const openOp = 1 - smoothstep(0.20, 0.42, p);
  const payOp = smoothstep(0.46, 0.68, p);
  refs.openCopy.style.opacity = openOp.toFixed(4);
  refs.payCopy.style.opacity = payOp.toFixed(4);
}

// Create lightweight spark points per card
function makeSparkPool(count = 26) {
  const arr = [];
  for (let i = 0; i < count; i++) {
    arr.push({
      ix: 0.06 + Math.random() * 0.82,
      phase: Math.random() * Math.PI * 2,
      speed: 0.8 + Math.random() * 1.4,
      lift: Math.random() * 0.055,
      size: 0.9 + Math.random() * 1.6
    });
  }
  return arr;
}

const cardMap = new Map();

function buildCard(v) {
  const article = document.createElement('article');
  article.className = 'cmp-card';
  article.dataset.id = String(v.id);

  // Header row
  const top = document.createElement('div');
  top.className = 'cmp-card__top';
  top.innerHTML = `
    <div class="cmp-card__title-wrap">
      <span class="cmp-card__code">${v.code}</span>
      <h2 class="cmp-card__name">${v.name}</h2>
    </div>
    <div class="cmp-card__actions">
      <button type="button" class="cmp-mini-btn" data-select="${v.id}">Tweak</button>
      <a class="cmp-mini-btn cmp-mini-btn--live" href="/v2?variant=${v.id}">Live WebGL</a>
    </div>
  `;

  // Hero preview frame
  const slot = document.createElement('div');
  slot.className = 'cmp-viewport-slot';

  const hero = document.createElement('div');
  hero.className = 'cmp-hero';
  hero.addEventListener('click', () => selectVariant(v.id, true));

  const darkImg = document.createElement('img');
  darkImg.className = 'cmp-img cmp-img--dark';
  darkImg.src = DARK_SRC;
  darkImg.alt = `${v.name} dark night ocean`;
  darkImg.loading = 'eager';

  const glowImg = document.createElement('img');
  glowImg.className = 'cmp-img cmp-img--glow';
  glowImg.src = GLOW_SRC;
  glowImg.alt = '';
  glowImg.loading = 'eager';

  const sparkCanvas = document.createElement('canvas');
  sparkCanvas.className = 'cmp-spark-canvas';

  const scrim = document.createElement('div');
  scrim.className = 'cmp-scrim';

  const mockNav = document.createElement('div');
  mockNav.className = 'cmp-mock-nav';
  mockNav.innerHTML = `<span>Noctiluca Labs</span><span>Contact</span>`;

  const openCopy = document.createElement('div');
  openCopy.className = 'cmp-copy cmp-copy--opening';
  const openTitle = document.createElement('h3');
  openTitle.className = 'cmp-display';
  const openSub = document.createElement('p');
  openSub.className = 'cmp-sub-line';
  openCopy.appendChild(openTitle);
  openCopy.appendChild(openSub);

  const payCopy = document.createElement('div');
  payCopy.className = 'cmp-copy cmp-copy--payoff';
  const payTitle = document.createElement('h3');
  payTitle.className = 'cmp-display cmp-display--payoff';
  const paySub = document.createElement('p');
  paySub.className = 'cmp-sub-line';
  const actions = document.createElement('div');
  actions.className = 'cmp-actions';
  const ctaP = document.createElement('span');
  ctaP.className = 'cmp-pill';
  const ctaS = document.createElement('span');
  ctaS.className = 'cmp-ulink';
  actions.appendChild(ctaP);
  actions.appendChild(ctaS);
  payCopy.appendChild(payTitle);
  payCopy.appendChild(paySub);
  payCopy.appendChild(actions);

  hero.appendChild(darkImg);
  hero.appendChild(glowImg);
  hero.appendChild(sparkCanvas);
  hero.appendChild(scrim);
  hero.appendChild(mockNav);
  hero.appendChild(openCopy);
  hero.appendChild(payCopy);
  slot.appendChild(hero);

  // Meta comparison footer
  const meta = document.createElement('div');
  meta.className = 'cmp-card__meta';
  const metaType = document.createElement('div');
  metaType.className = 'cmp-meta-item';
  const metaPlace = document.createElement('div');
  metaPlace.className = 'cmp-meta-item';
  const metaTrans = document.createElement('div');
  metaTrans.className = 'cmp-meta-item';
  const metaVocab = document.createElement('div');
  metaVocab.className = 'cmp-meta-item';
  meta.append(metaType, metaPlace, metaTrans, metaVocab);

  top.querySelector('[data-select]').addEventListener('click', (e) => {
    e.stopPropagation();
    selectVariant(v.id, true);
  });

  article.append(top, slot, meta);
  cardsGrid.appendChild(article);

  const refs = {
    article,
    hero,
    darkImg,
    glowImg,
    sparkCanvas,
    ctx: sparkCanvas.getContext('2d'),
    sparks: makeSparkPool(28),
    openCopy,
    openTitle,
    openSub,
    payCopy,
    payTitle,
    paySub,
    ctaP,
    ctaS,
    metaType,
    metaPlace,
    metaTrans,
    metaVocab
  };
  cardMap.set(v.id, refs);
  return refs;
}

function applyVariantToCard(v) {
  const refs = cardMap.get(v.id);
  if (!refs) return;

  const s = refs.hero.style;
  s.setProperty('--display-font', getFontCss(DISPLAY_FONTS, v.displayFont));
  s.setProperty('--body-font', getFontCss(BODY_FONTS, v.bodyFont));
  s.setProperty('--display-weight', String(v.displayWeight));
  s.setProperty('--display-scale', String(v.displayScale));
  s.setProperty('--display-tracking', `${v.letterSpacing}em`);
  s.setProperty('--display-lh', String(v.lineHeight));
  s.setProperty('--display-case', v.uppercase ? 'uppercase' : 'none');
  s.setProperty('--measure-ch', `${v.maxWidthCh}ch`);
  s.setProperty('--offset-x', `${v.offsetX}vw`);
  s.setProperty('--offset-y', `${v.offsetY}vh`);
  s.setProperty('--scrim-alpha', String(v.scrimStrength));

  refs.hero.dataset.placement = v.placement;
  refs.hero.dataset.align = v.align;

  renderAccentHeadline(refs.openTitle, v.openingHeadline, v.italicAccent);
  refs.openSub.textContent = v.openingSub;
  renderAccentHeadline(refs.payTitle, v.payoffHeadline, v.italicAccent);
  refs.paySub.textContent = v.payoffSub;
  refs.ctaP.textContent = v.ctaPrimary;
  refs.ctaS.textContent = v.ctaSecondary;

  refs.metaType.innerHTML = `<span class="cmp-meta-k">Type</span><span class="cmp-meta-v">${v.displayFont} + ${v.bodyFont}</span>`;
  refs.metaPlace.innerHTML = `<span class="cmp-meta-k">Placement</span><span class="cmp-meta-v">${getPlacementLabel(v.placement)}</span>`;
  refs.metaTrans.innerHTML = `<span class="cmp-meta-k">Transition</span><span class="cmp-meta-v">${getTransitionLabel(v.transition)}</span>`;
  refs.metaVocab.innerHTML = `<span class="cmp-meta-k">Vocabulary</span><span class="cmp-meta-v">${v.vocabAngle}</span>`;

  applyCardTransition(refs, v, tideProgress);
}

function renderMatrix() {
  matrixBody.innerHTML = '';
  variants.forEach((v) => {
    const tr = document.createElement('tr');
    if (v.id === selectedId) tr.classList.add('is-selected');
    tr.innerHTML = `
      <td><span class="cmp-table-code">${v.code}</span><strong>${v.name}</strong><span class="cmp-table-muted">${v.vocabAngle}</span></td>
      <td>${v.displayFont}<span class="cmp-table-muted">${v.bodyFont} · ${v.displayWeight}${v.uppercase ? ' · uppercase' : ''}${v.italicAccent ? ' · italic accent' : ''}</span></td>
      <td>${getPlacementLabel(v.placement)}<span class="cmp-table-muted">align ${v.align} · ${v.maxWidthCh}ch</span></td>
      <td>${getTransitionLabel(v.transition)}</td>
      <td>${v.openingHeadline}</td>
      <td>${v.payoffHeadline}<span class="cmp-table-muted">CTA: ${v.ctaPrimary}</span></td>
    `;
    tr.addEventListener('click', () => selectVariant(v.id, true));
    matrixBody.appendChild(tr);
  });
}

const panel = createTweakPanel({
  mount: tweakMount,
  variants: DEFAULT_VARIANTS,
  onChange(patch) {
    const updated = saveVariantState(selectedId, patch);
    variants = variants.map((v) => (v.id === selectedId ? updated : v));
    applyVariantToCard(updated);
    renderMatrix();
  },
  onReset() {
    const reset = resetVariantState(selectedId);
    variants = variants.map((v) => (v.id === selectedId ? reset : v));
    applyVariantToCard(reset);
    panel.syncVariant(reset);
    renderMatrix();
  },
  onClose() {
    panel.setOpen(false);
    document.body.classList.remove('tweak-open');
    openTweakBtn.setAttribute('aria-expanded', 'false');
  },
  onSelectVariant(newId) {
    selectVariant(newId, false);
  }
});

function selectVariant(id, openDrawer = false) {
  selectedId = id;
  cardMap.forEach((refs, vid) => {
    refs.article.classList.toggle('is-selected', vid === id);
  });
  const active = variants.find((v) => v.id === id) || variants[0];
  panel.syncVariant(active);
  renderMatrix();
  if (openDrawer) {
    panel.setOpen(true);
    document.body.classList.add('tweak-open');
    openTweakBtn.setAttribute('aria-expanded', 'true');
  }
}

openTweakBtn.addEventListener('click', () => {
  const open = !panel.node.classList.contains('is-open');
  panel.setOpen(open);
  document.body.classList.toggle('tweak-open', open);
  openTweakBtn.setAttribute('aria-expanded', String(open));
});

// View switcher (5 Across / Grid / Focus)
viewBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    cardsWrap.dataset.view = btn.dataset.view;
    viewBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
  });
});

// Frame switcher (Desktop / Phone)
frameBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    cardsWrap.dataset.frame = btn.dataset.frame;
    frameBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
  });
});

function syncTide(p) {
  tideProgress = clamp(p, 0, 1);
  tideSlider.value = String(Math.round(tideProgress * 100));
  tidePct.textContent = `${Math.round(tideProgress * 100)}%`;
  variants.forEach((v) => applyCardTransition(cardMap.get(v.id), v, tideProgress));
}

tideSlider.addEventListener('input', () => {
  isPlaying = false;
  updatePlayIcon();
  syncTide(Number(tideSlider.value) / 100);
});

function updatePlayIcon() {
  playIcon.innerHTML = isPlaying
    ? '<rect x="2.6" y="2" width="2.4" height="8" rx="0.6"/><rect x="7" y="2" width="2.4" height="8" rx="0.6"/>'
    : '<path d="M3 1.8L10 6 3 10.2V1.8z"/>';
  playBtn.setAttribute('aria-label', isPlaying ? 'Pause tide preview' : 'Play tide preview');
}

playBtn.addEventListener('click', () => {
  if (reducedMotion) return;
  isPlaying = !isPlaying;
  updatePlayIcon();
});

// Build all 5 cards immediately
variants.forEach((v) => {
  buildCard(v);
  applyVariantToCard(v);
});
selectVariant(1, false);

// Lightweight synchronized spark animation loop across all 5 cards
let lastTime = performance.now();
function tick(now) {
  const dt = Math.min(0.05, (now - lastTime) * 0.001);
  lastTime = now;
  const elapsed = now * 0.001;

  if (isPlaying) {
    let next = tideProgress + dt * 0.24 * playDir;
    if (next >= 1) { next = 1; playDir = -1; }
    else if (next <= 0) { next = 0; playDir = 1; }
    syncTide(next);
  }

  if (!reducedMotion) {
    variants.forEach((v) => {
      const refs = cardMap.get(v.id);
      if (!refs || !refs.ctx) return;
      const cw = refs.hero.clientWidth;
      const ch = refs.hero.clientHeight;
      if (cw === 0 || ch === 0) return;
      if (refs.sparkCanvas.width !== cw || refs.sparkCanvas.height !== ch) {
        refs.sparkCanvas.width = cw;
        refs.sparkCanvas.height = ch;
      }
      const ctx = refs.ctx;
      ctx.clearRect(0, 0, cw, ch);

      const density = Number(v.particleDensity);
      const glow = Number(v.particleGlow);
      if (density <= 0.02 || glow <= 0.02) return;

      const count = Math.min(refs.sparks.length, Math.round(refs.sparks.length * Math.min(density, 1)));
      const pFactor = tideProgress < 0.05 ? 0.14 : smoothstep(0.05, 0.72, tideProgress);
      ctx.globalCompositeOperation = 'lighter';

      for (let i = 0; i < count; i++) {
        const s = refs.sparks[i];
        if (tideProgress < 0.06 && s.ix < 0.78) continue;
        const cycle = (elapsed * 0.35 * s.speed + s.phase) % 1;
        const env = Math.sin(cycle * Math.PI);
        const waveY = 0.66 - 0.15 * s.ix;
        const x = s.ix * cw;
        const y = (waveY - cycle * s.lift) * ch;
        const a = clamp(env * pFactor * glow * 0.75, 0, 1);
        if (a < 0.03) continue;

        const r = s.size * 2.8;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, `rgba(215, 250, 255, ${a})`);
        g.addColorStop(0.35, `rgba(70, 216, 255, ${a * 0.45})`);
        g.addColorStop(1, 'rgba(8, 108, 175, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    });
  }

  requestAnimationFrame(tick);
}

requestAnimationFrame(tick);
