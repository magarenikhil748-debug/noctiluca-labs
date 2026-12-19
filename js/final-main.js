// Noctiluca Labs — Exact /c3 Scene Driver with Three Gelasio Typography Style Finishes (/f1, /f2, /f3)
// Imports COASTAL_SCENES[2] + createCoastalOcean directly so the ocean, headland, wet sand,
// and pinpoint glow are 100% IDENTICAL to /c3 — NO added moon or extra layers.

import { COASTAL_SCENES, createCoastalOcean } from './coastal-ocean.js';
import { createParticleLayer } from './particles.js';
import { clamp, smoothstep } from './camera-math.js';

const STYLES = [
  { id: 1, slug: 'f1', label: 'Moonlit Slate', cssClass: 'mood-moonlit', rackFocus: false },
  { id: 2, slug: 'f2', label: 'Deep Abyss Cyan', cssClass: 'mood-abyss', rackFocus: true },
  { id: 3, slug: 'f3', label: 'Amber Horizon', cssClass: 'mood-amber', rackFocus: true }
];

// Always locked to exact /c3 (Seashore + Cliff & Light) scene!
const C3_SCENE = COASTAL_SCENES[2];

function resolveId() {
  const m = window.location.pathname.match(/^\/f([1-3])\/?$/);
  if (m) return Number(m[1]);
  const q = Number(new URLSearchParams(window.location.search).get('f'));
  return q >= 1 && q <= 3 ? q : 1;
}

let active = STYLES.find((s) => s.id === resolveId()) || STYLES[0];

const track = document.getElementById('fn-track');
const stage = document.getElementById('fn-stage');
const canvas = document.getElementById('fn-canvas');
const particleCanvas = document.getElementById('fn-particles');
const fbGlow = document.getElementById('fn-fb-glow');
const caption = document.getElementById('fn-caption');
const navLinks = Array.from(document.querySelectorAll('.fn-num'));
const scenes = [0, 1, 2, 3].map((i) => document.getElementById(`scene-${i}`));

const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
let isReduced = reducedQuery.matches;
let isMobile = window.innerWidth < 768;

const WINDOWS = [
  [0.00, 0.00, 0.16, 0.26],
  [0.24, 0.33, 0.51, 0.59],
  [0.55, 0.63, 0.73, 0.81],
  [0.79, 0.88, 1.00, 1.01]
];

function applyStyle(st) {
  active = st;
  stage.className = `fn-stage ${st.cssClass}`;
  caption.textContent = st.label;
  document.title = `Noctiluca Labs — ${st.label}`;
  navLinks.forEach((a) => a.classList.toggle('is-active', Number(a.dataset.fin) === st.id));
}

function getProgress() {
  if (isReduced) return 0.5;
  const r = track.getBoundingClientRect();
  return clamp(-r.top / Math.max(1, track.offsetHeight - window.innerHeight), 0, 1);
}

function updateScenes(p) {
  if (isReduced) return;
  WINDOWS.forEach(([in0, in1, out0, out1], i) => {
    const fadeIn = in0 === in1 ? 1 : smoothstep(in0, in1, p);
    const fadeOut = out1 > 1 ? 1 : 1 - smoothstep(out0, out1, p);
    const op = fadeIn * fadeOut;
    const yShift = (1 - fadeIn) * 14 - (1 - fadeOut) * 14;
    const scale = 0.988 + 0.012 * fadeIn + (1 - fadeOut) * 0.010;
    const blurPx = active.rackFocus ? (1 - fadeIn) * 4.5 + (1 - fadeOut) * 3.0 : 0;

    const node = scenes[i];
    node.style.opacity = op.toFixed(4);
    node.style.transform = `translate3d(0, ${yShift.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
    node.style.filter = blurPx > 0.05 ? `blur(${blurPx.toFixed(2)}px)` : 'none';
    node.style.pointerEvents = i === 3 && op > 0.35 ? 'auto' : 'none';
  });
}

let ocean = null;
let particles = null;
let startTime = performance.now();
let prevTime = startTime;
let smoothedP = getProgress();
let parallaxX = 0, parallaxY = 0, rawPX = 0, rawPY = 0;
let lastWake = 0;
let rafId = 0;

navLinks.forEach((link) => {
  link.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    const next = STYLES.find((s) => s.id === Number(link.dataset.fin));
    if (!next) return;
    applyStyle(next);
    updateScenes(smoothedP);
    window.history.pushState({ f: next.id }, '', `/${next.slug}`);
  });
});

window.addEventListener('popstate', () => {
  const next = STYLES.find((s) => s.id === resolveId());
  if (next) {
    applyStyle(next);
    updateScenes(smoothedP);
  }
});

stage.addEventListener('pointermove', (e) => {
  if (isReduced) return;
  const r = stage.getBoundingClientRect();
  const nx = clamp((e.clientX - r.left) / Math.max(r.width, 1), 0, 1);
  const ny = clamp((e.clientY - r.top) / Math.max(r.height, 1), 0, 1);
  rawPX = nx - 0.5; rawPY = ny - 0.5;
  if (ocean && ny > 0.36) {
    const now = performance.now();
    if (now - lastWake > 44) {
      const hit = ocean.addPointerWake(nx, ny, 0.72);
      if (particles && hit) particles.addWakeWorld(hit, 1);
      lastWake = now;
    }
  }
}, { passive: true });

stage.addEventListener('pointerleave', () => { rawPX = 0; rawPY = 0; }, { passive: true });

function handleResize() {
  isMobile = window.innerWidth < 768;
  const r = stage.getBoundingClientRect();
  if (ocean) ocean.resize(r.width, r.height, isMobile);
  if (particles) particles.resize(r.width, r.height);
}

window.addEventListener('resize', handleResize, { passive: true });
window.addEventListener('scroll', () => updateScenes(getProgress()), { passive: true });
reducedQuery.addEventListener('change', (e) => {
  isReduced = e.matches;
  smoothedP = getProgress();
  updateScenes(smoothedP);
});

function frame(now) {
  const dt = Math.min(0.05, (now - prevTime) * 0.001);
  prevTime = now;
  const elapsed = (now - startTime) * 0.001;
  const targetP = getProgress();
  smoothedP = isReduced ? 0.5 : smoothedP + (targetP - smoothedP) * (1 - Math.exp(-dt * 8.5));
  parallaxX += (rawPX - parallaxX) * (1 - Math.exp(-dt * 4));
  parallaxY += (rawPY - parallaxY) * (1 - Math.exp(-dt * 4));

  if (ocean && !isReduced) {
    const st = ocean.render({ dt, time: elapsed, progress: smoothedP, parallaxX, parallaxY, mobileFlag: isMobile });
    if (particles) {
      particles.updateAndDraw({ dt, time: elapsed, progress: smoothedP, vp: st.vp, surgeFront: st.surgeFront, reduced: isReduced });
    }
  } else if (fbGlow) {
    fbGlow.style.opacity = isReduced ? '1' : smoothstep(0.08, 0.72, smoothedP).toFixed(4);
  }
  rafId = requestAnimationFrame(frame);
}

function init() {
  applyStyle(active);
  updateScenes(smoothedP);
  particles = createParticleLayer(particleCanvas, { isMobile });
  if (!isReduced) {
    try {
      ocean = createCoastalOcean(canvas, { isMobile, initialScene: C3_SCENE });
      handleResize();
      const fb = stage.querySelector('.fn-fallback');
      if (fb) fb.style.opacity = '0';
    } catch (err) {
      console.warn('Noctiluca Labs: WebGL unavailable.', err);
      document.body.classList.add('no-webgl');
    }
  } else {
    document.body.classList.add('no-webgl');
  }
  startTime = prevTime = performance.now();
  rafId = requestAnimationFrame(frame);
}

init();
window.addEventListener('pagehide', () => { if (rafId) cancelAnimationFrame(rafId); });
