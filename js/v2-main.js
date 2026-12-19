// Noctiluca Labs — /v2 Standalone Hero-Only Driver (Live Multi-Mode WebGL)
// Loads any of the 5 presets via ?variant=1..5, syncs tweaks with /compare via localStorage.

import {
  DEFAULT_VARIANTS,
  DISPLAY_FONTS,
  BODY_FONTS,
  getFontCss,
  getTransitionIndex,
  loadVariantState,
  saveVariantState,
  resetVariantState,
  renderAccentHeadline
} from './hero-variants.js';
import { createV2Shader } from './v2-shader.js';
import { createV2Particles } from './v2-particles.js';
import { createTweakPanel } from './tweak-panel.js';

const DARK_SRC = './assets/ocean-dark.jpg';
const GLOW_SRC = './assets/ocean-glow.jpg';

const params = new URLSearchParams(window.location.search);
let activeId = Math.max(1, Math.min(5, Number(params.get('variant')) || 1));
let variant = loadVariantState(activeId);

const root = document.documentElement;
const heroScroll = document.getElementById('hero-v2');
const stage = document.getElementById('v2-stage');
const canvas = document.getElementById('v2-canvas');
const particleCanvas = document.getElementById('v2-particles');
const fbGlow = document.getElementById('fb-glow');

const copyOpening = document.getElementById('v2-opening');
const copyPayoff = document.getElementById('v2-payoff');
const openingTitle = document.getElementById('opening-title');
const openingSub = document.getElementById('opening-sub');
const payoffTitle = document.getElementById('payoff-title');
const payoffSub = document.getElementById('payoff-sub');
const ctaPrimary = document.getElementById('cta-primary');
const ctaSecondary = document.getElementById('cta-secondary');
const tideFill = document.getElementById('v2-tide-fill');
const tidePct = document.getElementById('v2-tide-pct');
const variantTag = document.getElementById('v2-variant-tag');

const openTweakBtn = document.getElementById('open-tweak');
const tweakMount = document.getElementById('tweak-mount');

const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
let isReduced = reducedQuery.matches;
let isMobile = window.innerWidth < 768;

function clamp(v, a = 0, b = 1) {
  return Math.max(a, Math.min(b, v));
}

function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

function applyVariantToDom(v) {
  root.style.setProperty('--display-font', getFontCss(DISPLAY_FONTS, v.displayFont));
  root.style.setProperty('--body-font', getFontCss(BODY_FONTS, v.bodyFont));
  root.style.setProperty('--display-weight', String(v.displayWeight));
  root.style.setProperty('--display-scale', String(v.displayScale));
  root.style.setProperty('--display-tracking', `${v.letterSpacing}em`);
  root.style.setProperty('--display-lh', String(v.lineHeight));
  root.style.setProperty('--display-case', v.uppercase ? 'uppercase' : 'none');
  root.style.setProperty('--measure-ch', `${v.maxWidthCh}ch`);
  root.style.setProperty('--offset-x', `${v.offsetX}vw`);
  root.style.setProperty('--offset-y', `${v.offsetY}vh`);
  root.style.setProperty('--scrim-alpha', String(v.scrimStrength));

  stage.dataset.placement = v.placement;
  stage.dataset.align = v.align;

  renderAccentHeadline(openingTitle, v.openingHeadline, v.italicAccent);
  openingSub.textContent = v.openingSub;
  renderAccentHeadline(payoffTitle, v.payoffHeadline, v.italicAccent);
  payoffSub.textContent = v.payoffSub;
  ctaPrimary.textContent = v.ctaPrimary;
  ctaSecondary.textContent = v.ctaSecondary;
  variantTag.textContent = `${v.code} · ${v.name}`;
  document.title = `Noctiluca Labs — ${v.code} ${v.name}`;
}

function getScrollProgress() {
  if (isReduced) return 1;
  const rect = heroScroll.getBoundingClientRect();
  const maxTravel = Math.max(1, heroScroll.offsetHeight - window.innerHeight);
  return clamp(-rect.top / maxTravel, 0, 1);
}

function updateCopyFade(p) {
  if (isReduced) return;
  const openOpacity = 1 - smoothstep(0.20, 0.42, p);
  const payOpacity = smoothstep(0.46, 0.68, p);
  copyOpening.style.opacity = openOpacity.toFixed(4);
  copyPayoff.style.opacity = payOpacity.toFixed(4);
  copyPayoff.style.pointerEvents = payOpacity > 0.35 ? 'auto' : 'none';

  tideFill.style.transform = `scaleX(${p.toFixed(4)})`;
  tidePct.textContent = `${Math.round(p * 100)}%`;
}

// Mount collapsible live Tweak Drawer
const panel = createTweakPanel({
  mount: tweakMount,
  variants: DEFAULT_VARIANTS,
  onChange(patch) {
    variant = saveVariantState(activeId, patch);
    applyVariantToDom(variant);
  },
  onReset() {
    variant = resetVariantState(activeId);
    applyVariantToDom(variant);
    panel.syncVariant(variant);
  },
  onClose() {
    panel.setOpen(false);
    openTweakBtn.setAttribute('aria-expanded', 'false');
  },
  onSelectVariant(newId) {
    activeId = newId;
    variant = loadVariantState(newId);
    applyVariantToDom(variant);
    panel.syncVariant(variant);
    const nextUrl = new URL(window.location.href);
    nextUrl.searchParams.set('variant', String(newId));
    window.history.replaceState({}, '', nextUrl);
  }
});

openTweakBtn.addEventListener('click', () => {
  const willOpen = !panel.node.classList.contains('is-open');
  panel.setOpen(willOpen);
  openTweakBtn.setAttribute('aria-expanded', String(willOpen));
});

// Pointer wake & click splash
const pointer = { x: -1, y: -1, lastX: -1, lastY: -1, energy: 0, splashX: -1, splashY: -1, splashTime: -10 };
let startTime = performance.now();
let prevTime = startTime;
let shader = null;
let particles = null;
let smoothedP = getScrollProgress();
let rafId = 0;

stage.addEventListener('pointermove', (e) => {
  if (isReduced) return;
  const r = stage.getBoundingClientRect();
  const nx = clamp((e.clientX - r.left) / Math.max(r.width, 1), 0, 1);
  const ny = clamp((e.clientY - r.top) / Math.max(r.height, 1), 0, 1);
  const dist = pointer.lastX >= 0 ? Math.hypot(nx - pointer.lastX, ny - pointer.lastY) : 0;
  pointer.x = nx;
  pointer.y = ny;
  pointer.lastX = nx;
  pointer.lastY = ny;
  pointer.energy = Math.min(1, pointer.energy + Math.max(0.18, dist * 9));
  if (particles && dist > 0.004) particles.addWake(nx, ny, dist * 40);
}, { passive: true });

stage.addEventListener('pointerdown', (e) => {
  if (isReduced || e.target.closest('a, button, .tweak-drawer')) return;
  const r = stage.getBoundingClientRect();
  const nx = clamp((e.clientX - r.left) / Math.max(r.width, 1), 0, 1);
  const ny = clamp((e.clientY - r.top) / Math.max(r.height, 1), 0, 1);
  if (ny < 0.36) return;
  pointer.splashX = nx;
  pointer.splashY = ny;
  pointer.splashTime = (performance.now() - startTime) * 0.001;
  pointer.energy = 1;
  if (particles) particles.triggerSplash(nx, ny);
}, { passive: true });

function handleResize() {
  isMobile = window.innerWidth < 768;
  const r = stage.getBoundingClientRect();
  if (shader) shader.resize(r.width, r.height, isMobile);
  if (particles) particles.resize(r.width, r.height);
}

window.addEventListener('resize', handleResize, { passive: true });
window.addEventListener('scroll', () => updateCopyFade(getScrollProgress()), { passive: true });
reducedQuery.addEventListener('change', (e) => {
  isReduced = e.matches;
  smoothedP = getScrollProgress();
  updateCopyFade(smoothedP);
});

window.__noctilucaV2 = {
  setProgress(p) {
    const maxTravel = Math.max(0, heroScroll.offsetHeight - window.innerHeight);
    window.scrollTo({ top: heroScroll.offsetTop + maxTravel * clamp(p, 0, 1), behavior: 'instant' });
    smoothedP = clamp(p, 0, 1);
    updateCopyFade(smoothedP);
  }
};

function frame(now) {
  const dt = Math.min(0.05, (now - prevTime) * 0.001);
  prevTime = now;
  const elapsed = (now - startTime) * 0.001;

  const targetP = getScrollProgress();
  if (isReduced) {
    smoothedP = 1;
  } else {
    smoothedP += (targetP - smoothedP) * (1 - Math.exp(-dt * 10));
  }
  pointer.energy *= Math.exp(-dt * 3.0);

  const modeIndex = getTransitionIndex(variant.transition);

  if (shader) {
    shader.render({
      progress: smoothedP,
      time: elapsed,
      reduced: isReduced,
      modeIndex,
      rippleStrength: Number(variant.rippleStrength),
      opticalZoom: Number(variant.opticalZoom),
      pointerX: pointer.x,
      pointerY: pointer.y,
      pointerEnergy: pointer.energy,
      splashX: pointer.splashX,
      splashY: pointer.splashY,
      splashAge: elapsed - pointer.splashTime
    });
  } else if (fbGlow) {
    fbGlow.style.opacity = isReduced ? '1' : smoothstep(0.05, 0.80, smoothedP).toFixed(4);
  }

  if (particles && shader) {
    particles.updateAndDraw({
      dt,
      time: elapsed,
      progress: smoothedP,
      projState: shader.getState(smoothedP, Number(variant.opticalZoom)),
      modeIndex,
      densityMul: Number(variant.particleDensity),
      glowMul: Number(variant.particleGlow),
      reduced: isReduced
    });
  }

  rafId = requestAnimationFrame(frame);
}

async function init() {
  applyVariantToDom(variant);
  panel.syncVariant(variant);
  updateCopyFade(smoothedP);

  particles = createV2Particles(particleCanvas, { isMobile });
  try {
    shader = await createV2Shader(canvas, { darkSrc: DARK_SRC, glowSrc: GLOW_SRC });
    handleResize();
    const fb = stage.querySelector('.v2-fallback');
    if (fb) fb.style.opacity = '0';
  } catch (err) {
    console.warn('Noctiluca Labs V2: WebGL unavailable, using CSS crossfade fallback.', err);
    document.body.classList.add('no-webgl');
  }

  startTime = prevTime = performance.now();
  rafId = requestAnimationFrame(frame);
}

init();

window.addEventListener('pagehide', () => {
  if (rafId) cancelAnimationFrame(rafId);
});
