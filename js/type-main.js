// Noctiluca Labs — Five Pure Typography Voices on S1 (Quiet Horizon)
// Routes: /t1, /t2, /t3, /t4, /t5 (or /type?t=1..5)
// Locked: exact S1 3D camera, ocean, cliff, placement, scroll flow, and planned copy.

import { STORIES } from './story-camera.js';
import { createStoryOceanScene } from './story-ocean.js';
import { createParticleLayer } from './particles.js';
import { clamp, smoothstep } from './camera-math.js';

const TYPE_VOICES = [
  { id: 1, slug: 't1', label: 'Gelasio', className: 'type-gelasio' },
  { id: 2, slug: 't2', label: 'Spectral', className: 'type-spectral' },
  { id: 3, slug: 't3', label: 'Besley', className: 'type-besley' },
  { id: 4, slug: 't4', label: 'Readex Pro', className: 'type-readex' },
  { id: 5, slug: 't5', label: 'Petrona', className: 'type-petrona' }
];

// Always locked to Version 1 (Quiet Horizon) camera & flow!
const S1_CAMERA = STORIES[0];

function resolveTypeId() {
  const match = window.location.pathname.match(/^\/t([1-5])\/?$/);
  if (match) return Number(match[1]);
  const q = Number(new URLSearchParams(window.location.search).get('t'));
  if (q >= 1 && q <= 5) return q;
  return 1;
}

let activeVoice = TYPE_VOICES.find((v) => v.id === resolveTypeId()) || TYPE_VOICES[0];

const track = document.getElementById('tp-track');
const stage = document.getElementById('tp-stage');
const canvas = document.getElementById('tp-canvas');
const particleCanvas = document.getElementById('tp-particles');
const fbGlow = document.getElementById('tp-fb-glow');
const caption = document.getElementById('tp-caption');
const brand = document.getElementById('tp-brand');
const navLinks = Array.from(document.querySelectorAll('.tp-num'));
const scenes = [0, 1, 2, 3].map((i) => document.getElementById(`scene-${i}`));

const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
let isReduced = reducedQuery.matches;
let isMobile = window.innerWidth < 768;

// Exact S1 scene fade windows
const WINDOWS = [
  [0.00, 0.00, 0.16, 0.27],
  [0.24, 0.34, 0.46, 0.56],
  [0.52, 0.62, 0.72, 0.81],
  [0.78, 0.88, 1.00, 1.01]
];

function applyVoice(v) {
  activeVoice = v;
  stage.className = `tp-stage ${v.className}`;
  brand.className = `tp-brand ${v.className}`;
  caption.className = `tp-caption ${v.className}`;
  caption.textContent = v.label;
  document.title = `Noctiluca Labs — Typography ${v.id} (${v.label})`;
  navLinks.forEach((a) => a.classList.toggle('is-active', Number(a.dataset.type) === v.id));
}

function getProgress() {
  if (isReduced) return 0.5;
  const rect = track.getBoundingClientRect();
  const maxTravel = Math.max(1, track.offsetHeight - window.innerHeight);
  return clamp(-rect.top / maxTravel, 0, 1);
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

// Instant font swap WITHOUT even resetting scroll position so you can compare
// all 5 typefaces on the EXACT same ocean wave frame & headline!
navLinks.forEach((link) => {
  link.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    const id = Number(link.dataset.type);
    const next = TYPE_VOICES.find((v) => v.id === id);
    if (!next) return;
    applyVoice(next);
    window.history.pushState({ type: id }, '', `/${next.slug}`);
  });
});

window.addEventListener('popstate', () => {
  const next = TYPE_VOICES.find((v) => v.id === resolveTypeId());
  if (next) applyVoice(next);
});

let oceanScene = null;
let particleLayer = null;
let startTime = performance.now();
let prevTime = startTime;
let smoothedP = getProgress();
let parallaxX = 0;
let parallaxY = 0;
let rawPX = 0;
let rawPY = 0;
let lastWakeTime = 0;
let rafId = 0;

stage.addEventListener('pointermove', (e) => {
  if (isReduced) return;
  const r = stage.getBoundingClientRect();
  const nx = clamp((e.clientX - r.left) / Math.max(r.width, 1), 0, 1);
  const ny = clamp((e.clientY - r.top) / Math.max(r.height, 1), 0, 1);
  rawPX = nx - 0.5;
  rawPY = ny - 0.5;
  if (oceanScene && ny > 0.36) {
    const now = performance.now();
    if (now - lastWakeTime > 42) {
      const hit = oceanScene.addPointerWake(nx, ny, 0.72);
      if (particleLayer && hit) particleLayer.addWakeWorld(hit, 1);
      lastWakeTime = now;
    }
  }
}, { passive: true });

stage.addEventListener('pointerdown', (e) => {
  if (isReduced || e.target.closest('a')) return;
  const r = stage.getBoundingClientRect();
  const nx = clamp((e.clientX - r.left) / Math.max(r.width, 1), 0, 1);
  const ny = clamp((e.clientY - r.top) / Math.max(r.height, 1), 0, 1);
  if (ny < 0.34 || !oceanScene) return;
  const hit = oceanScene.triggerSplash(nx, ny, (performance.now() - startTime) * 0.001);
  if (particleLayer && hit) particleLayer.triggerSplashWorld(hit);
}, { passive: true });

stage.addEventListener('pointerleave', () => {
  rawPX = 0;
  rawPY = 0;
}, { passive: true });

function handleResize() {
  isMobile = window.innerWidth < 768;
  const r = stage.getBoundingClientRect();
  if (oceanScene) oceanScene.resize(r.width, r.height, isMobile);
  if (particleLayer) particleLayer.resize(r.width, r.height);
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
  const pl = 1 - Math.exp(-dt * 4);
  parallaxX += (rawPX - parallaxX) * pl;
  parallaxY += (rawPY - parallaxY) * pl;

  if (oceanScene && !isReduced) {
    const st = oceanScene.render({
      dt,
      time: elapsed,
      progress: smoothedP,
      parallaxX,
      parallaxY,
      mobileFlag: isMobile
    });
    if (particleLayer) {
      particleLayer.updateAndDraw({
        dt,
        time: elapsed,
        progress: smoothedP,
        vp: st.vp,
        surgeFront: st.surgeFront,
        reduced: isReduced
      });
    }
  } else if (fbGlow) {
    fbGlow.style.opacity = isReduced ? '1' : smoothstep(0.08, 0.72, smoothedP).toFixed(4);
  }

  rafId = requestAnimationFrame(frame);
}

function init() {
  applyVoice(activeVoice);
  updateScenes(smoothedP);
  particleLayer = createParticleLayer(particleCanvas, { isMobile });

  if (!isReduced) {
    try {
      oceanScene = createStoryOceanScene(canvas, { isMobile, initialStory: S1_CAMERA });
      handleResize();
      const fb = stage.querySelector('.tp-fallback');
      if (fb) fb.style.opacity = '0';
    } catch (err) {
      console.warn('Noctiluca Labs type lab: WebGL unavailable, falling back.', err);
      document.body.classList.add('no-webgl');
    }
  } else {
    document.body.classList.add('no-webgl');
  }

  startTime = prevTime = performance.now();
  rafId = requestAnimationFrame(frame);
}

init();

window.addEventListener('pagehide', () => {
  if (rafId) cancelAnimationFrame(rafId);
});
