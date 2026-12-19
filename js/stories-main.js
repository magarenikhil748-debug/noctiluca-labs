// Noctiluca Labs — Minimal 5-Version 3D Storytelling Hero Driver
// Routes: /s1, /s2, /s3, /s4, /s5 (or /stories?s=1..5)
// Zero tweak UI. Pure rolling 3D ocean, distinct camera angles, calm sequential flow.

import { STORIES } from './story-camera.js';
import { createStoryOceanScene } from './story-ocean.js';
import { createParticleLayer } from './particles.js';
import { clamp, smoothstep } from './camera-math.js';

function resolveStoryId() {
  const path = window.location.pathname;
  const match = path.match(/^\/s([1-5])\/?$/);
  if (match) return Number(match[1]);
  const q = Number(new URLSearchParams(window.location.search).get('s'));
  if (q >= 1 && q <= 5) return q;
  return 1;
}

let activeId = resolveStoryId();
let story = STORIES.find((s) => s.id === activeId) || STORIES[0];

const track = document.getElementById('st-track');
const stage = document.getElementById('st-stage');
const canvas = document.getElementById('st-canvas');
const particleCanvas = document.getElementById('st-particles');
const fbGlow = document.getElementById('st-fb-glow');
const navLinks = Array.from(document.querySelectorAll('.st-num'));

const sceneEls = [0, 1, 2, 3].map((i) => ({
  root: document.getElementById(`scene-${i}`),
  text: document.getElementById(`scene-${i}-text`),
  sub: document.getElementById(`scene-${i}-sub`),
  link: i === 3 ? document.getElementById('scene-3-link') : null
}));

const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
let isReduced = reducedQuery.matches;
let isMobile = window.innerWidth < 768;

// 4 overlapping serene scroll windows across 0..1
const WINDOWS = [
  [0.00, 0.00, 0.16, 0.27], // Scene 0: visible immediately on load
  [0.24, 0.34, 0.46, 0.56], // Scene 1: luminous wave enters
  [0.52, 0.62, 0.72, 0.81], // Scene 2: full glowing ocean
  [0.78, 0.88, 1.00, 1.01]  // Scene 3: glide below surface -> gentle closing line
];

function applyStory(s) {
  story = s;
  activeId = s.id;
  document.title = `Noctiluca Labs — ${s.name}`;

  stage.className = `st-stage ${s.fontClass} ${s.layoutClass}`;
  s.scenes.forEach((sc, i) => {
    sceneEls[i].text.textContent = sc.text;
    sceneEls[i].sub.textContent = sc.sub || '';
    if (sceneEls[i].link) {
      sceneEls[i].link.textContent = sc.linkText || 'Talk to us';
      sceneEls[i].link.href = '#top';
    }
  });

  navLinks.forEach((a) => {
    a.classList.toggle('is-active', Number(a.dataset.story) === s.id);
  });
}

function getProgress() {
  if (isReduced) return 0.68;
  const rect = track.getBoundingClientRect();
  const maxTravel = Math.max(1, track.offsetHeight - window.innerHeight);
  return clamp(-rect.top / maxTravel, 0, 1);
}

function updateScenes(p) {
  if (isReduced) return;
  const isCentered = story.layoutClass === 'layout-cinema-subtitle' || story.layoutClass === 'layout-centered-calm';

  WINDOWS.forEach(([in0, in1, out0, out1], i) => {
    const fadeIn = in0 === in1 ? 1 : smoothstep(in0, in1, p);
    const fadeOut = out1 > 1 ? 1 : 1 - smoothstep(out0, out1, p);
    const op = fadeIn * fadeOut;
    const yShift = (1 - fadeIn) * 14 - (1 - fadeOut) * 14;
    const node = sceneEls[i].root;
    node.style.opacity = op.toFixed(4);
    node.style.transform = isCentered
      ? `translate3d(-50%, ${yShift.toFixed(2)}px, 0)`
      : `translate3d(0, ${yShift.toFixed(2)}px, 0)`;
    node.style.pointerEvents = i === 3 && op > 0.35 ? 'auto' : 'none';
  });
}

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

// Instant seamless story switch on the exact same live WebGL context!
navLinks.forEach((link) => {
  link.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    const id = Number(link.dataset.story);
    const next = STORIES.find((s) => s.id === id);
    if (!next) return;
    applyStory(next);
    if (oceanScene) oceanScene.setStory(next, isMobile);
    window.history.pushState({ story: id }, '', `/${next.slug}`);
    window.scrollTo({ top: 0, behavior: 'instant' });
    smoothedP = 0;
    updateScenes(0);
  });
});

window.addEventListener('popstate', () => {
  const id = resolveStoryId();
  const next = STORIES.find((s) => s.id === id);
  if (!next) return;
  applyStory(next);
  if (oceanScene) oceanScene.setStory(next, isMobile);
  updateScenes(getProgress());
});

stage.addEventListener('pointermove', (e) => {
  if (isReduced) return;
  const r = stage.getBoundingClientRect();
  const nx = clamp((e.clientX - r.left) / Math.max(r.width, 1), 0, 1);
  const ny = clamp((e.clientY - r.top) / Math.max(r.height, 1), 0, 1);
  rawPX = (nx - 0.5);
  rawPY = (ny - 0.5);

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

window.__noctilucaStory = {
  setProgress(p) {
    const maxTravel = Math.max(0, track.offsetHeight - window.innerHeight);
    window.scrollTo({ top: track.offsetTop + maxTravel * clamp(p, 0, 1), behavior: 'instant' });
    smoothedP = clamp(p, 0, 1);
    updateScenes(smoothedP);
  }
};

function frame(now) {
  const dt = Math.min(0.05, (now - prevTime) * 0.001);
  prevTime = now;
  const elapsed = (now - startTime) * 0.001;

  const targetP = getProgress();
  smoothedP = isReduced ? 0.68 : smoothedP + (targetP - smoothedP) * (1 - Math.exp(-dt * 8.5));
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
  applyStory(story);
  updateScenes(smoothedP);
  particleLayer = createParticleLayer(particleCanvas, { isMobile });

  if (!isReduced) {
    try {
      oceanScene = createStoryOceanScene(canvas, { isMobile, initialStory: story });
      handleResize();
      const fb = stage.querySelector('.st-fallback');
      if (fb) fb.style.opacity = '0';
    } catch (err) {
      console.warn('Noctiluca Labs story: WebGL unavailable, falling back.', err);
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
