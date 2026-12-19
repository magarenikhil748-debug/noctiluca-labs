// Noctiluca Labs — Real-Time 3D Ocean Hero Choreography Driver
// Native scroll (never hijacked), fully reversible, reduced-motion safe, WebGL fallback safe.

import { createOceanScene } from './ocean-scene.js';
import { createParticleLayer } from './particles.js';
import { clamp, smoothstep } from './camera-math.js';

const heroSection = document.getElementById('hero');
const heroStage = heroSection.querySelector('.hero-stage');
const oceanCanvas = document.getElementById('hero-canvas');
const particleCanvas = document.getElementById('hero-particles');
const fallbackGlow = heroSection.querySelector('.fallback-img--glow');

const copyOpening = document.getElementById('copy-opening');
const copyPayoff = document.getElementById('copy-payoff');
const siteHeader = document.querySelector('.site-header');
const depthRail = document.querySelector('.depth-rail');
const scrollCue = document.getElementById('scroll-cue');
const diveLabel = document.getElementById('dive-label');
const railFill = document.getElementById('rail-fill');
const railStops = Array.from(document.querySelectorAll('.depth-stop'));

const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
let isReduced = reducedQuery.matches;
let isMobile = window.innerWidth < 768;

function getScrollProgress() {
  if (isReduced) return 0.72;
  const rect = heroSection.getBoundingClientRect();
  const maxTravel = Math.max(1, heroSection.offsetHeight - window.innerHeight);
  return clamp(-rect.top / maxTravel, 0, 1);
}

function updateDomBeats(p) {
  if (isReduced) return;

  // Beat 0–1 (0% -> 22%): Opening headline holds crisp over pitch-black rolling ocean
  const openFade = 1 - smoothstep(0.20, 0.38, p);
  const openLift = smoothstep(0.18, 0.40, p) * -22;
  copyOpening.style.opacity = openFade.toFixed(4);
  copyOpening.style.transform = `translate3d(0, ${openLift.toFixed(2)}px, 0)`;

  // Scroll cue fades as soon as the luminous wave is summoned
  const cueFade = 1 - smoothstep(0.015, 0.095, p);
  scrollCue.style.opacity = cueFade.toFixed(4);
  scrollCue.style.transform = `translate3d(0, ${(smoothstep(0.015, 0.1, p) * 10).toFixed(2)}px, 0)`;

  // Beat 3 (52% -> 82%): Payoff headline fades in once the glowing bay fills the screen
  const payIn = smoothstep(0.48, 0.64, p);
  const payOut = 1 - smoothstep(0.79, 0.91, p);
  const payOpacity = payIn * payOut;
  const payY = (1 - payIn) * 20 - (1 - payOut) * 26;
  copyPayoff.style.opacity = payOpacity.toFixed(4);
  copyPayoff.style.transform = `translate3d(0, ${payY.toFixed(2)}px, 0)`;
  copyPayoff.style.pointerEvents = payOpacity > 0.35 ? 'auto' : 'none';

  // Beat 4 (82% -> 99%): subtle submerge whisper
  const diveIn = smoothstep(0.82, 0.91, p);
  const diveOut = 1 - smoothstep(0.97, 1.0, p);
  diveLabel.style.opacity = (diveIn * diveOut).toFixed(4);
  diveLabel.style.transform = `translate3d(-50%, ${((1 - diveIn) * 12).toFixed(2)}px, 0)`;

  // Right depth rail + scrolled header scrim
  if (railFill) railFill.style.transform = `scaleY(${p.toFixed(4)})`;
  const heroRect = heroSection.getBoundingClientRect();
  if (depthRail) {
    depthRail.classList.toggle('is-hidden', p > 0.96 || heroRect.bottom < window.innerHeight * 0.85);
  }
  if (siteHeader) {
    siteHeader.classList.toggle('is-scrolled', heroRect.bottom < window.innerHeight * 0.5);
  }

  let activeIdx = 0;
  if (p >= 0.80) activeIdx = 3;
  else if (p >= 0.56) activeIdx = 2;
  else if (p >= 0.18) activeIdx = 1;
  railStops.forEach((btn, i) => btn.classList.toggle('is-active', i === activeIdx));
}

railStops.forEach((btn) => {
  btn.addEventListener('click', () => {
    const target = Number(btn.dataset.target || 0);
    const maxTravel = Math.max(0, heroSection.offsetHeight - window.innerHeight);
    const top = heroSection.offsetTop + maxTravel * target;
    window.scrollTo({ top, behavior: isReduced ? 'auto' : 'smooth' });
  });
});

let oceanScene = null;
let particleLayer = null;
let startTime = performance.now();
let prevTime = startTime;
let smoothedProgress = getScrollProgress();
let targetProgress = smoothedProgress;
let rafId = 0;

// Subtle camera parallax + 3D ocean surface wake state
let rawParallaxX = 0;
let rawParallaxY = 0;
let parallaxX = 0;
let parallaxY = 0;
let lastPointerNx = -1;
let lastPointerNy = -1;
let lastWakeTime = 0;

heroStage.addEventListener('pointermove', (e) => {
  if (isReduced) return;
  const rect = heroStage.getBoundingClientRect();
  if (e.clientY < rect.top || e.clientY > rect.bottom) return;

  const nx = clamp((e.clientX - rect.left) / Math.max(rect.width, 1), 0, 1);
  const ny = clamp((e.clientY - rect.top) / Math.max(rect.height, 1), 0, 1);

  rawParallaxX = (nx - 0.5) * 1.0;
  rawParallaxY = (ny - 0.5) * 1.0;

  if (oceanScene && ny > 0.34) {
    const now = performance.now();
    const moved = lastPointerNx >= 0 ? Math.hypot(nx - lastPointerNx, ny - lastPointerNy) : 0.02;
    if (now - lastWakeTime > 38 && moved > 0.004) {
      const hit = oceanScene.addPointerWake(nx, ny, Math.min(1, 0.45 + moved * 14));
      if (particleLayer && hit) {
        particleLayer.addWakeWorld(hit, Math.min(2, moved * 40));
      }
      lastWakeTime = now;
    }
  }

  lastPointerNx = nx;
  lastPointerNy = ny;
}, { passive: true });

heroStage.addEventListener('pointerdown', (e) => {
  if (isReduced || e.target.closest('a, button')) return;
  const rect = heroStage.getBoundingClientRect();
  const nx = clamp((e.clientX - rect.left) / Math.max(rect.width, 1), 0, 1);
  const ny = clamp((e.clientY - rect.top) / Math.max(rect.height, 1), 0, 1);
  if (ny < 0.32 || !oceanScene) return;
  const elapsed = (performance.now() - startTime) * 0.001;
  const hit = oceanScene.triggerSplash(nx, ny, elapsed);
  if (particleLayer && hit) particleLayer.triggerSplashWorld(hit);
}, { passive: true });

heroStage.addEventListener('pointerleave', () => {
  rawParallaxX = 0;
  rawParallaxY = 0;
  lastPointerNx = -1;
  lastPointerNy = -1;
}, { passive: true });

function handleResize() {
  isMobile = window.innerWidth < 768;
  const rect = heroStage.getBoundingClientRect();
  if (oceanScene) oceanScene.resize(rect.width, rect.height, isMobile);
  if (particleLayer) particleLayer.resize(rect.width, rect.height);
}

window.addEventListener('resize', handleResize, { passive: true });
window.addEventListener('scroll', () => {
  targetProgress = getScrollProgress();
  updateDomBeats(targetProgress);
}, { passive: true });

reducedQuery.addEventListener('change', (e) => {
  isReduced = e.matches;
  smoothedProgress = targetProgress = getScrollProgress();
  updateDomBeats(smoothedProgress);
});

window.__noctilucaHero = {
  setProgress(p) {
    const maxTravel = Math.max(0, heroSection.offsetHeight - window.innerHeight);
    window.scrollTo({ top: heroSection.offsetTop + maxTravel * clamp(p, 0, 1), behavior: 'instant' });
    targetProgress = smoothedProgress = clamp(p, 0, 1);
    updateDomBeats(smoothedProgress);
  },
  getProgress() {
    return smoothedProgress;
  }
};

function frame(now) {
  const dt = Math.min(0.05, (now - prevTime) * 0.001);
  prevTime = now;
  const elapsed = (now - startTime) * 0.001;

  targetProgress = getScrollProgress();
  if (isReduced) {
    smoothedProgress = 0.72;
  } else {
    const lerpRate = 1 - Math.exp(-dt * 10);
    smoothedProgress += (targetProgress - smoothedProgress) * lerpRate;
  }

  const pLerp = 1 - Math.exp(-dt * 4.5);
  parallaxX += (rawParallaxX - parallaxX) * pLerp;
  parallaxY += (rawParallaxY - parallaxY) * pLerp;

  if (oceanScene && !isReduced) {
    const sceneState = oceanScene.render({
      dt,
      time: elapsed,
      progress: smoothedProgress,
      parallaxX,
      parallaxY,
      mobileFlag: isMobile
    });

    if (particleLayer) {
      particleLayer.updateAndDraw({
        dt,
        time: elapsed,
        progress: smoothedProgress,
        vp: sceneState.vp,
        surgeFront: sceneState.surgeFront,
        reduced: isReduced
      });
    }
  } else if (fallbackGlow) {
    fallbackGlow.style.opacity = isReduced ? '1' : smoothstep(0.08, 0.70, smoothedProgress).toFixed(4);
  }

  rafId = requestAnimationFrame(frame);
}

function init() {
  updateDomBeats(smoothedProgress);
  particleLayer = createParticleLayer(particleCanvas, { isMobile });

  if (!isReduced) {
    try {
      oceanScene = createOceanScene(oceanCanvas, { isMobile });
      handleResize();
      const fb = heroSection.querySelector('.hero-fallback');
      if (fb) fb.style.opacity = '0';
    } catch (err) {
      console.warn('Noctiluca Labs: WebGL 3D ocean unavailable, using static fallback.', err);
      document.body.classList.add('no-webgl');
    }
  } else {
    // Keep calm static glow frame for prefers-reduced-motion
    document.body.classList.add('no-webgl');
  }

  startTime = prevTime = performance.now();
  rafId = requestAnimationFrame(frame);
}

init();

window.addEventListener('pagehide', () => {
  if (rafId) cancelAnimationFrame(rafId);
});
