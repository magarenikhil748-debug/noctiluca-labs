// Noctiluca Labs — Coastal Trio Driver (/c1, /c2, /c3)
// Exact locked Gelasio typography + planned copy + 4-scene scroll glide.
// Switches instantaneously between Distant Cliff, Luminous Seashore, and Seashore + Cliff & Light
// WITHOUT resetting scroll position!

import { COASTAL_SCENES, createCoastalOcean } from './coastal-ocean.js';
import { createParticleLayer } from './particles.js';
import { clamp, smoothstep } from './camera-math.js';

function resolveId() {
  const m = window.location.pathname.match(/^\/c([1-3])\/?$/);
  if (m) return Number(m[1]);
  const q = Number(new URLSearchParams(window.location.search).get('c'));
  return q >= 1 && q <= 3 ? q : 1;
}

let active = COASTAL_SCENES.find((s) => s.id === resolveId()) || COASTAL_SCENES[0];

const track = document.getElementById('cs-track');
const stage = document.getElementById('cs-stage');
const canvas = document.getElementById('cs-canvas');
const particleCanvas = document.getElementById('cs-particles');
const fbGlow = document.getElementById('cs-fb-glow');
const caption = document.getElementById('cs-caption');
const navLinks = Array.from(document.querySelectorAll('.cs-num'));
const scenes = [0, 1, 2, 3].map((i) => document.getElementById(`scene-${i}`));

const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
let isReduced = reducedQuery.matches;
let isMobile = window.innerWidth < 768;

const WINDOWS = [
  [0.00, 0.00, 0.16, 0.27],
  [0.24, 0.34, 0.46, 0.56],
  [0.52, 0.62, 0.72, 0.81],
  [0.78, 0.88, 1.00, 1.01]
];

function applyScene(s) {
  active = s;
  caption.textContent = s.label;
  document.title = `Noctiluca Labs — ${s.label}`;
  navLinks.forEach((a) => a.classList.toggle('is-active', Number(a.dataset.scene) === s.id));
  if (ocean) ocean.setScene(s, isMobile);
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
    const node = scenes[i];
    node.style.opacity = op.toFixed(4);
    node.style.transform = `translate3d(0, ${yShift.toFixed(2)}px, 0)`;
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
    const next = COASTAL_SCENES.find((s) => s.id === Number(link.dataset.scene));
    if (!next) return;
    applyScene(next);
    window.history.pushState({ scene: next.id }, '', `/${next.slug}`);
  });
});

window.addEventListener('popstate', () => {
  const next = COASTAL_SCENES.find((s) => s.id === resolveId());
  if (next) applyScene(next);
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
  applyScene(active);
  updateScenes(smoothedP);
  particles = createParticleLayer(particleCanvas, { isMobile });
  if (!isReduced) {
    try {
      ocean = createCoastalOcean(canvas, { isMobile, initialScene: active });
      handleResize();
      const fb = stage.querySelector('.cs-fallback');
      if (fb) fb.style.opacity = '0';
    } catch (err) {
      console.warn('Noctiluca Labs coastal: WebGL unavailable.', err);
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
