// Noctiluca Labs — Hero + Dive + Scene 2 (The drift) + Scene 3 (First light) + Scene 4 (Cell-windows)
// Hero ocean shaders (hero-ocean.js) and approved cell module (noctiluca-cell.js) are untouched.
// ScrollTrigger uses scrub: true + tight frame damping for instant, zero-lag reversible motion.

if (typeof history !== 'undefined' && 'scrollRestoration' in history) {
  history.scrollRestoration = 'manual';
}

function isReloadOrHistoryRestore(persisted = false) {
  if (persisted) return true;
  try {
    const entries = performance.getEntriesByType?.('navigation');
    const navType = entries && entries[0] ? entries[0].type : '';
    if (navType === 'reload' || navType === 'back_forward') return true;
    if (performance.navigation && (performance.navigation.type === 1 || performance.navigation.type === 2)) return true;
  } catch {}
  return false;
}

const bootForceHero = isReloadOrHistoryRestore(false);
if (bootForceHero) {
  try {
    if (window.location.hash && window.history?.replaceState) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    }
  } catch {}
  try {
    document.documentElement.style.scrollBehavior = 'auto';
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    document.documentElement.style.scrollBehavior = '';
  } catch {}
}

import { HERO_VARIANTS, createHeroOcean } from './hero-ocean.js?v=7a1';
import { createParticleLayer } from './particles.js?v=7a1';
import { createNoctilucaCell } from './noctiluca-cell.js?v=7a1';
import { WORK_PROJECTS } from './work-config.js?v=7a1';
import { renderCellWindow } from './cell-window.js?v=7a1';
import { clamp, lerp, projectWorldPoint, smoothstep } from './camera-math.js?v=7a1';

function recordBootDiag(status, reason, detail = null) {
  const safeDetail = detail ? String(detail).replace(/\s+/g, ' ').trim().slice(0, 200) : null;
  const prev = window.__nlBoot && typeof window.__nlBoot === 'object' ? window.__nlBoot : {};
  window.__nlBoot = {
    version: prev.version || '7a1',
    status,
    reason,
    detail: safeDetail,
    moduleErrors: Array.isArray(prev.moduleErrors) ? prev.moduleErrors : []
  };
  if (typeof console !== 'undefined') {
    if (status === 'init-error' || status === 'shader-compile-error' || status === 'webgl-context-lost') {
      if (typeof console.error === 'function') console.error('[noctiluca-boot]', status, reason, safeDetail || '');
    } else if (status === 'webgl-unavailable') {
      if (typeof console.warn === 'function') console.warn('[noctiluca-boot]', status, reason, safeDetail || '');
    }
  }
}

// Shared scene motion remap: spreads active scene animation from ~8% to ~80%, leaving ~20% settled hold
function remapSceneMotion(p, start = 0.08, end = 0.80) {
  return clamp((p - start) / Math.max(1e-4, end - start), 0, 1);
}

function isLocalDebugHost() {
  const h = (window.location.hostname || '').toLowerCase();
  if (h === 'localhost' || h === '127.0.0.1' || h === '[::1]') return true;
  if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(h)) return true;
  if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(h)) return true;
  const m172 = h.match(/^172\.(\d{1,2})\.\d{1,3}\.\d{1,3}$/);
  if (m172 && Number(m172[1]) >= 16 && Number(m172[1]) <= 31) return true;
  return false;
}

const allowDebugParams = isLocalDebugHost();
const isProductionRoot = true;

function resolveId() {
  if (!allowDebugParams) return 2; // Locked winner: Starlit Ridge
  const m = window.location.pathname.match(/^\/h([1-4])\/?$/);
  if (m) return Number(m[1]);
  const q = Number(new URLSearchParams(window.location.search).get('h'));
  return q >= 1 && q <= 4 ? q : 2;
}

let active = HERO_VARIANTS.find((v) => v.id === resolveId()) || HERO_VARIANTS[0];

const header = document.getElementById('hr-header');
const navBar = document.getElementById('hr-nav');
const track = document.getElementById('hr-track');
const stage = document.getElementById('hr-stage');
const canvas = document.getElementById('hr-canvas');
const particleCanvas = document.getElementById('hr-particles');
const fbGlow = document.getElementById('hr-fb-glow');
const caption = document.getElementById('hr-caption');
const switchNav = document.querySelector('.hr-switch');
const navLinks = Array.from(document.querySelectorAll('.hr-num'));
const heroScenes = [0, 1, 2].map((i) => document.getElementById(`scene-${i}`));

const s2Track = document.getElementById('scene-drift');
const s2Depth = document.getElementById('s2-depth');
const s2Heading = document.getElementById('s2-heading');
const s2Lines = Array.from(document.querySelectorAll('.s2-line'));
const s2Dots = s2Lines.map((li) => li.querySelector('.s2-spark-dot'));

const s3Track = document.getElementById('scene-services');
const s3Heading = document.getElementById('s3-heading');
const s3Closing = document.getElementById('s3-closing');
const s3AskLink = s3Closing ? s3Closing.querySelector('.s3-ask') : null;
const s3Items = Array.from(document.querySelectorAll('.s3-item'));
const s3Btns = Array.from(document.querySelectorAll('[data-cell-btn]'));
const s3Canvases = Array.from(document.querySelectorAll('.s3-canvas'));
const s3Copies = s3Items.map((el) => el.querySelector('.s3-copy'));

const SVC_CONFIGS = [
  { id: 'cell-svc-0', size: 318, seed: 101, sulcusAngle: -0.62, breathSpeed: 0.94, breathPhase: 0.2, dxFreq: 0.34, dyFreq: 0.42 },
  { id: 'cell-svc-1', size: 348, seed: 217, sulcusAngle: -0.38, breathSpeed: 1.12, breathPhase: 2.1, dxFreq: 0.29, dyFreq: 0.37 },
  { id: 'cell-svc-2', size: 328, seed: 353, sulcusAngle: -0.84, breathSpeed: 0.80, breathPhase: 4.3, dxFreq: 0.38, dyFreq: 0.31 }
];

const svcCells = SVC_CONFIGS.map((cfg) => {
  const el = document.getElementById(cfg.id);
  return el ? createNoctilucaCell(el, cfg) : null;
});

// Scene 4 approved cell-window triad (desktop: Lumina | Tavero larger | Cozy; mobile: Tavero | Lumina | Cozy)
const s4Track = document.getElementById('work');
const s4DeepWater = document.getElementById('s4-deep-water');
const s4Heading = document.getElementById('s4-heading');
const s4Grid = document.getElementById('s4-grid');

const s4Share = (idx, a, b) => {
  const s0 = 0.08 + idx * 0.24;
  return [s0 + a * 0.24, s0 + b * 0.24];
};

const S4_DESKTOP_LAYOUT = [
  { id: 'lumina-studio', corner: 'top-left',     seed: 101, tailScale: 0.92, floatPhase: 0.4, diveWin: s4Share(1, 0.00, 0.33), openWin: s4Share(1, 0.28, 0.56), copyWin: s4Share(1, 0.38, 0.62) },
  { id: 'tavero',        corner: 'top-right',    seed: 217, tailScale: 1.05, floatPhase: 2.2, diveWin: s4Share(0, 0.00, 0.33), openWin: s4Share(0, 0.28, 0.56), copyWin: s4Share(0, 0.38, 0.62) },
  { id: 'cozy-moments',  corner: 'bottom-right', seed: 353, tailScale: 0.88, floatPhase: 4.1, diveWin: s4Share(2, 0.00, 0.35), openWin: s4Share(2, 0.30, 0.68), copyWin: s4Share(2, 0.46, 0.98) }
];

const S4_MOBILE_LAYOUT = [
  { id: 'tavero',        corner: 'top-right',    seed: 217, tailScale: 0.95 },
  { id: 'lumina-studio', corner: 'top-left',     seed: 101, tailScale: 0.85 },
  { id: 'cozy-moments',  corner: 'bottom-right', seed: 353, tailScale: 0.82 }
];

// Scene 5: The current — linear 1:1 thread locked to 4 equal 18% steps across 0.08..0.80
const s5Track = document.getElementById('current');
const s5Head = document.getElementById('s5-head');
const s5Flow = document.getElementById('s5-flow');
const s5Beats = Array.from(document.querySelectorAll('.s5-beat'));
const s5Anchors = [0, 1, 2, 3].map((i) => document.querySelector(`[data-beat-anchor="${i}"]`));
const s5StateEls = [0, 1, 2, 3].map((i) => document.querySelector(`[data-beat-state="${i}"]`));
const s5Replay = document.getElementById('s5-replay');
const s5LiveSr = document.getElementById('s5-live-sr');

const S5_BEAT_DONE_TEXT = ['Received', 'Acknowledged', 'Saved', 'Set'];
const S5_BEAT_ACTIVE_AT = [0.11, 0.29, 0.47, 0.65];
const S5_BEAT_DONE_AT   = [0.20, 0.38, 0.56, 0.80];
let s5AnnouncedComplete = false;

function applyScene5Beats(p, forceComplete = false) {
  for (let i = 0; i < 4; i++) {
    const beat = s5Beats[i];
    const st = s5StateEls[i];
    if (!beat || !st) continue;
    const isDone = forceComplete || p >= S5_BEAT_DONE_AT[i];
    const isAct = !isDone && p >= S5_BEAT_ACTIVE_AT[i];
    beat.classList.toggle('is-done', isDone);
    beat.classList.toggle('is-active', isAct);
    st.textContent = isDone ? S5_BEAT_DONE_TEXT[i] : 'Waiting';
  }
  const showReplay = forceComplete || p >= 0.78;
  if (s5Replay) {
    s5Replay.classList.toggle('is-visible', showReplay);
    s5Replay.tabIndex = showReplay ? 0 : -1;
    s5Replay.setAttribute('aria-hidden', showReplay ? 'false' : 'true');
  }

  if (!forceComplete && s5LiveSr) {
    if (p >= 0.80 && !s5AnnouncedComplete) {
      s5AnnouncedComplete = true;
      s5LiveSr.textContent = 'Illustration complete: customer message received, acknowledgement returned, enquiry saved, follow-up reminder set for tomorrow at 10.';
    } else if (p < 0.68 && s5AnnouncedComplete) {
      s5AnnouncedComplete = false;
      s5LiveSr.textContent = '';
    }
  }
}

if (s5Replay) {
  s5Replay.addEventListener('click', (e) => {
    if (!s5Track) return;
    e.preventDefault();
    const top = s5Track.getBoundingClientRect().top + window.scrollY;
    const targetY = isReduced
      ? top
      : top + Math.max(0, s5Track.offsetHeight - window.innerHeight) * 0.04;
    window.scrollTo({ top: targetY, behavior: isReduced ? 'auto' : 'smooth' });
  });
}

// Scene 6: The route — rightward camera follow gathering four Noctiluca cells on #hr-particles
const s5Stage = document.getElementById('s5-stage');
const s5Inner = s5Stage ? s5Stage.querySelector('.s5-inner') : null;
const s6Track = document.getElementById('route');
const s6Stage = document.getElementById('s6-stage');
const s6Inner = s6Stage ? s6Stage.querySelector('.s6-inner') : null;
const s6Head = document.getElementById('s6-head');
const s6Steps = Array.from(document.querySelectorAll('.s6-step'));
const s6Slots = [0, 1, 2, 3].map((i) => document.querySelector(`[data-s6-slot="${i}"]`));
const s6LiveSr = document.getElementById('s6-live-sr');
const S6_STEP_NAMES = ['Step 1 of 4: Understand — A problem summary', 'Step 2 of 4: Plan — A scope and quote', 'Step 3 of 4: Build — Working previews', 'Step 4 of 4: Hand over — Access and support'];

// Scene 7: The maker — Version 2 Lightkeeper builds from Scene 6's converged sun
const s7Track = document.getElementById('maker');
const s7CellSpace = document.getElementById('s7-cell-space');
const s7ArtImg = document.getElementById('s7-art-img');
const s7CopyCol = document.getElementById('s7-copy-col');
const s7Label = document.getElementById('s7-label');
const s7Words = Array.from(document.querySelectorAll('#s7-heading .s7-word'));
const s7Note = document.getElementById('s7-note');
const s7Signature = document.getElementById('s7-signature');
const s7Commits = Array.from(document.querySelectorAll('#s7-commitments .s7-commit'));
const s7DawnRise = document.getElementById('s7-dawn-rise');
const contactTrack = document.getElementById('contact');
const s8Intro = document.getElementById('s8-intro');
const s8FormCol = document.getElementById('s8-form-col');
const dawnNote = document.getElementById('contact-dawn-note');
let contactForm = null;
let onResetContact = null;
let hasSent = false;
let previewDawn = false;
let previewCamHero = false;
let useGsapScrub = false;
const horizonWarmState = { p: 0, target: 0 };
const dawnState = { p: 0, sunStyle: 0 };
const dawnAnim = { active: false, elapsed: 0, dur: 1.45, settled: false };
const reverseDiveAnim = { active: false, elapsed: 0, dur: 2.0, startY: 0, lastSetY: null };

const S8_CELL_CONFIGS = [
  { id: 's8-cell-0', size: 92, seed: 101, sulcusAngle: -0.62, breathSpeed: 0.94, breathPhase: 0.2 },
  { id: 's8-cell-1', size: 92, seed: 217, sulcusAngle: -0.38, breathSpeed: 1.12, breathPhase: 2.1 },
  { id: 's8-cell-2', size: 92, seed: 353, sulcusAngle: -0.84, breathSpeed: 0.80, breathPhase: 4.3 }
];

const s8Cells = S8_CELL_CONFIGS.map((cfg) => {
  const el = document.getElementById(cfg.id);
  return el ? createNoctilucaCell(el, cfg) : null;
});
let s8InterestRadios = [];

const s6State = { p: 0 };
const s7State = { p: 0 };
let s6LastAnnounced = -1;
let isStaticPoster = false;

function getS6FocusIndex(p) {
  if (p < 0.30) return 0;
  if (p < 0.48) return 1;
  if (p < 0.66) return 2;
  return 3;
}

function getScene6ProgressExact() {
  if (!s6Track || isReduced || isStaticPoster) return 0;
  const r = s6Track.getBoundingClientRect();
  return clamp(-r.top / Math.max(1, s6Track.offsetHeight - window.innerHeight), 0, 1);
}

function getScene7ProgressExact() {
  if (!s7Track || isReduced || isStaticPoster) return 0;
  const r = s7Track.getBoundingClientRect();
  return clamp(-r.top / Math.max(1, s7Track.offsetHeight - window.innerHeight), 0, 1);
}

function resetScene67Inline() {
  lastAppliedS6P = -1;
  lastAppliedS7P = -1;
  if (s5Stage) {
    s5Stage.style.transform = '';
    s5Stage.style.opacity = '';
    s5Stage.classList.remove('is-handoff-fixed');
  }
  if (s5Inner) {
    s5Inner.style.transform = '';
    s5Inner.style.opacity = '';
  }
  if (s6Stage) { s6Stage.style.opacity = ''; s6Stage.style.transform = ''; }
  if (s6Inner) { s6Inner.style.opacity = ''; s6Inner.style.transform = ''; }
  if (s6Track) s6Track.style.pointerEvents = '';
  s6Steps.forEach((el) => el.classList.toggle('is-focal', isReduced));
  if (s7CopyCol) { s7CopyCol.style.opacity = ''; s7CopyCol.style.transform = ''; }
  const clearEl = (el) => {
    if (!el) return;
    el.style.opacity = '';
    el.style.transform = '';
    el.style.filter = '';
  };
  clearEl(s7Label);
  s7Words.forEach(clearEl);
  clearEl(s7Note);
  clearEl(s7Signature);
  s7Commits.forEach(clearEl);
  if (s7Track) {
    s7Track.style.opacity = '';
    s7Track.style.pointerEvents = '';
  }
  if (s7DawnRise) s7DawnRise.style.opacity = '';
}

function setS7Reveal(el, enterP, outFade) {
  if (!el) return;
  const op = enterP * outFade;
  el.style.opacity = op.toFixed(4);
  el.style.transform = `translate3d(0, ${((1 - enterP) * 12).toFixed(2)}px, 0)`;
  const blurPx = (1 - enterP) * 4.5;
  el.style.filter = blurPx > 0.15 ? `blur(${blurPx.toFixed(2)}px)` : '';
}

let lastAppliedS6P = -1;
let lastAppliedS7P = -1;

function applyScene67(p6, p7) {
  if (isReduced || isStaticPoster) return;
  lastAppliedS6P = p6;
  lastAppliedS7P = p7;

  if (p6 <= 0.005) {
    if (s5Stage) {
      s5Stage.style.transform = '';
      s5Stage.style.opacity = '';
      s5Stage.classList.remove('is-handoff-fixed');
    }
    if (s5Inner) {
      s5Inner.style.transform = '';
      s5Inner.style.opacity = '';
    }
    if (s6Stage) {
      s6Stage.style.opacity = '0';
      if (!isMobile) s6Stage.style.transform = 'translate3d(26vw, 0, 0)';
      else s6Stage.style.transform = '';
    }
    if (s6Inner) {
      s6Inner.style.opacity = '';
      s6Inner.style.transform = isMobile ? 'translate3d(-76vw, 0, 0)' : '';
    }
    if (s6Track) s6Track.style.pointerEvents = 'none';
    s6Steps.forEach((el) => el.classList.remove('is-focal'));
  } else {
    const panT = smoothstep(0.00, 0.13, p6);
    const s5Out = 1 - smoothstep(0.00, 0.11, p6);

    if (isMobile) {
      // Mobile horizontal exit RIGHT while Scene 6 enters from the LEFT, clipped strictly to stage
      const inHandoff = p6 < 0.16;
      const s5SlideOut = 1 - smoothstep(0.00, 0.075, p6);
      if (s5Stage) {
        s5Stage.classList.toggle('is-handoff-fixed', inHandoff);
        s5Stage.style.opacity = inHandoff ? '1' : '0';
        s5Stage.style.transform = '';
      }
      if (s5Inner) {
        s5Inner.style.transform = `translate3d(${(panT * 84).toFixed(2)}vw, 0, 0)`;
        s5Inner.style.opacity = s5SlideOut.toFixed(4);
      }
      const s6Exit = 1 - smoothstep(0.86, 0.98, p6);
      const s6Op = smoothstep(0.045, 0.135, p6) * s6Exit * (p7 > 0.02 ? 0 : 1);
      if (s6Stage) {
        s6Stage.style.opacity = s6Op > 0.005 ? '1' : '0';
        s6Stage.style.transform = '';
      }
      if (s6Inner) {
        s6Inner.style.opacity = s6Op.toFixed(4);
        s6Inner.style.transform = `translate3d(${(-(1 - panT) * 76).toFixed(2)}vw, 0, 0)`;
      }
      if (s6Track) s6Track.style.pointerEvents = s6Op > 0.35 ? 'auto' : 'none';
    } else {
      if (s5Stage) {
        s5Stage.style.transform = `translate3d(${(-panT * 38).toFixed(2)}vw, 0, 0)`;
        s5Stage.style.opacity = s5Out.toFixed(4);
      }
      const s6Exit = 1 - smoothstep(0.86, 0.98, p6);
      const s6Op = smoothstep(0.02, 0.13, p6) * s6Exit * (p7 > 0.02 ? 0 : 1);
      if (s6Stage) {
        s6Stage.style.opacity = s6Op.toFixed(4);
        s6Stage.style.transform = `translate3d(${((1 - panT) * 28).toFixed(2)}vw, 0, 0)`;
      }
      if (s6Track) s6Track.style.pointerEvents = s6Op > 0.35 ? 'auto' : 'none';
    }

    const fi = getS6FocusIndex(p6);
    s6Steps.forEach((el, i) => el.classList.toggle('is-focal', i === fi && p6 > 0.05 && p6 < 0.90));
    if (s6LiveSr && p6 > 0.06 && p6 < 0.88 && s6LastAnnounced !== fi) {
      s6LastAnnounced = fi;
      s6LiveSr.textContent = S6_STEP_NAMES[fi];
    }
  }

  // Scene 7: Lightkeeper & founder note finish condensing by p7=0.20, HOLD steady 0.20..0.78 (58%), fade out 0.78..0.89
  const dawnGate = (hasSent || previewDawn) && dawnState.p > 0.02 ? 0 : 1;
  const copyOut = (1 - smoothstep(0.78, 0.89, p7)) * dawnGate;
  setS7Reveal(s7Label, smoothstep(0.06, 0.13, p7), copyOut);
  s7Words.forEach((w, i) => {
    const t0 = 0.08 + i * 0.008;
    setS7Reveal(w, smoothstep(t0, t0 + 0.04, p7), copyOut);
  });
  setS7Reveal(s7Note, smoothstep(0.11, 0.18, p7), copyOut);
  setS7Reveal(s7Signature, smoothstep(0.13, 0.19, p7), copyOut);
  s7Commits.forEach((li, i) => {
    const t0 = 0.14 + i * 0.014;
    setS7Reveal(li, smoothstep(t0, t0 + 0.04, p7), copyOut);
  });
  if (s7CopyCol) {
    s7CopyCol.style.opacity = dawnGate > 0 ? '1' : '0';
    s7CopyCol.style.transform = 'none';
  }
  const s7Interactive = smoothstep(0.14, 0.22, p7) * copyOut > 0.25;
  if (s7Track) s7Track.style.pointerEvents = s7Interactive ? 'auto' : 'none';
}

function setupContactForm() {
  contactForm = document.getElementById('contact-form');
  if (!contactForm) return;
  contactForm.noValidate = true;

  const nameInput = document.getElementById('contact-name');
  const businessInput = document.getElementById('contact-business');
  const choicesWrap = document.getElementById('s8-choices');
  const interestGroup = document.getElementById('contact-interest-group');
  const interestRadios = Array.from(contactForm.querySelectorAll('input[name="interest"]'));
  s8InterestRadios = interestRadios;
  const messageInput = document.getElementById('contact-message');
  const contactInput = document.getElementById('contact-contact');
  const websiteInput = document.getElementById('contact-website');
  const submitBtn = document.getElementById('contact-submit');
  const submitLabel = submitBtn?.querySelector('.s8-submit-label');
  const errorSummary = document.getElementById('contact-error-summary');
  const submitError = document.getElementById('contact-submit-error');
  const liveStatus = document.getElementById('contact-live-status');
  const dawnHeading = document.getElementById('contact-dawn-heading');
  const backBeginBtn = document.getElementById('contact-back-begin');
  const sendAnotherBtn = document.getElementById('contact-send-another');

  const announceStatus = (msg) => {
    if (liveStatus) liveStatus.textContent = msg || '';
  };

  const nameErr = document.getElementById('contact-name-error');
  const businessErr = document.getElementById('contact-business-error');
  const interestErr = document.getElementById('contact-interest-error');
  const messageErr = document.getElementById('contact-message-error');
  const contactErr = document.getElementById('contact-contact-error');

  const measureCanvas = document.createElement('canvas');
  const measureCtx = measureCanvas.getContext('2d');
  const fieldBoxes = Array.from(contactForm.querySelectorAll('[data-s8-field]'));
  const touched = new Set();
  let isSubmitting = false;

  const isPhoneValid = (v) => /^\+?[\d\s()-]+$/.test(v) && v.replace(/\D/g, '').length >= 7 && v.replace(/\D/g, '').length <= 15;
  const isEmailValid = (v) => !v.includes('..') && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);

  function getSelectedInterest() {
    const picked = interestRadios.find((r) => r.checked);
    return picked ? picked.value : '';
  }

  function syncFieldState(el) {
    if (!el) return;
    const box = el.closest('[data-s8-field]');
    if (!box) return;
    box.classList.toggle('has-value', el.value.trim().length > 0);
    box.classList.toggle('is-focused', document.activeElement === el);
    updateCaretSpark(el, box);
  }

  function updateCaretSpark(el, box) {
    if (!box || !measureCtx) return;
    const wrap = box.querySelector('.s8-line-wrap');
    if (!wrap) return;
    const cs = window.getComputedStyle(el);
    measureCtx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const pos = typeof el.selectionStart === 'number' ? el.selectionStart : el.value.length;
    const currentLine = el.value.slice(0, pos).split('\n').pop() || '';
    const textW = measureCtx.measureText(currentLine).width;
    const maxW = Math.max(8, el.clientWidth - 8);
    wrap.style.setProperty('--spark-x', `${clamp(textW, 0, maxW).toFixed(1)}px`);
  }

  function syncMessageMetrics() {
    if (!messageInput) return;
    if (messageInput.value.length > 2000) {
      messageInput.value = messageInput.value.slice(0, 2000);
    }
    messageInput.style.height = 'auto';
    messageInput.style.height = `${Math.max(44, messageInput.scrollHeight)}px`;
  }

  function syncContactInputMode() {
    if (!contactInput) return;
    const val = contactInput.value.trim();
    if (!val) {
      contactInput.setAttribute('inputmode', 'text');
    } else if (val.includes('@')) {
      contactInput.setAttribute('inputmode', 'email');
    } else if (/^[\d+\s()-]+$/.test(val)) {
      contactInput.setAttribute('inputmode', 'tel');
    } else {
      contactInput.setAttribute('inputmode', 'text');
    }
  }

  function syncHorizonWarmth() {
    let filled = 0;
    if (nameInput && nameInput.value.trim()) filled++;
    if (businessInput && businessInput.value.trim()) filled++;
    if (getSelectedInterest()) filled++;
    if (messageInput && messageInput.value.trim()) filled++;
    if (contactInput && contactInput.value.trim() && (isEmailValid(contactInput.value.trim()) || isPhoneValid(contactInput.value.trim()))) filled++;
    horizonWarmState.target = clamp(filled / 5, 0, 1);
  }

  function syncChoiceUI(triggerCellPulse = false) {
    const selected = getSelectedInterest();
    if (choicesWrap) choicesWrap.setAttribute('data-has-selection', selected ? 'true' : 'false');
    interestRadios.forEach((radio, idx) => {
      const label = radio.parentElement;
      if (label) label.classList.toggle('is-selected', radio.checked);
      if (triggerCellPulse && radio.checked && s8Cells[idx]) {
        s8Cells[idx].triggerPulse(1.0);
      }
    });
  }

  function setFieldError(key, msg) {
    const map = {
      name: { input: nameInput, errEl: nameErr, targetId: 'contact-name', prompt: 'Who’s writing?' },
      business: { input: businessInput, errEl: businessErr, targetId: 'contact-business', prompt: 'What do you run?' },
      interest: { input: interestGroup, errEl: interestErr, targetId: 'interest-seen', prompt: 'Where should we start?' },
      message: { input: messageInput, errEl: messageErr, targetId: 'contact-message', prompt: 'What’s slowing you down?' },
      contact: { input: contactInput, errEl: contactErr, targetId: 'contact-contact', prompt: 'Where can we reach you?' }
    };
    const cfg = map[key];
    if (!cfg) return null;
    if (cfg.input) cfg.input.setAttribute('aria-invalid', msg ? 'true' : 'false');
    if (cfg.errEl) {
      cfg.errEl.textContent = msg || '';
      cfg.errEl.hidden = !msg;
    }
    return msg ? { targetId: cfg.targetId, prompt: cfg.prompt, message: msg } : null;
  }

  function validateFieldByKey(key) {
    if (key === 'name' && nameInput) {
      const v = nameInput.value.trim();
      let msg = '';
      if (!v) msg = 'Tell Nikhil who’s writing.';
      else if (v.length > 80) msg = 'Please keep your name under 80 characters.';
      return setFieldError('name', msg);
    }
    if (key === 'business' && businessInput) {
      const v = businessInput.value.trim();
      const msg = v.length > 120 ? 'Please keep what you run under 120 characters.' : '';
      return setFieldError('business', msg);
    }
    if (key === 'interest') {
      return setFieldError('interest', '');
    }
    if (key === 'message' && messageInput) {
      const v = messageInput.value.trim();
      let msg = '';
      if (!v) msg = 'Write a few words about what’s slowing you down.';
      else if (v.length < 5) msg = 'Please write at least 5 characters about what’s slowing you down.';
      else if (v.length > 2000) msg = 'Please keep your message under 2000 characters.';
      return setFieldError('message', msg);
    }
    if (key === 'contact' && contactInput) {
      const v = contactInput.value.trim();
      let msg = '';
      if (!v) msg = 'Enter a phone number or email address so Nikhil can reply.';
      else if (v.length > 160) msg = 'Please keep your phone or email under 160 characters.';
      else if (!isEmailValid(v) && !isPhoneValid(v)) msg = 'Enter a valid email address or a 7 to 15 digit phone number.';
      return setFieldError('contact', msg);
    }
    return null;
  }

  function focusErrorTarget(targetId) {
    cancelSectionJump();
    const targetEl = document.getElementById(targetId);
    if (!targetEl) return;
    const container = targetEl.closest('[data-s8-field]') || targetEl.closest('fieldset') || targetEl;
    const hdrH = header ? header.getBoundingClientRect().height : 58;
    const padTop = hdrH + 24;
    const rect = container.getBoundingClientRect();
    const outAbove = rect.top < padTop - 6;
    const outBelow = rect.bottom > window.innerHeight - 20;
    if (outAbove || outBelow) {
      const maxTop = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      const nextTop = clamp((window.scrollY || document.documentElement.scrollTop || 0) + rect.top - padTop, 0, maxTop);
      window.scrollTo({ top: nextTop, behavior: 'instant' });
    }
    targetEl.focus({ preventScroll: true });
    onScrollSync();
  }

  function renderErrorSummary(failures) {
    if (!errorSummary) return;
    if (!failures.length) {
      errorSummary.hidden = true;
      errorSummary.innerHTML = '';
      return;
    }
    errorSummary.innerHTML = '';
    const title = document.createElement('p');
    title.className = 's8-error-summary-title';
    title.textContent = 'Please check a few details:';
    const list = document.createElement('ul');
    failures.forEach((f) => {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = `#${f.targetId}`;
      a.textContent = f.prompt;
      a.addEventListener('click', (e) => {
        e.preventDefault();
        focusErrorTarget(f.targetId);
      });
      li.appendChild(a);
      list.appendChild(li);
    });
    errorSummary.appendChild(title);
    errorSummary.appendChild(list);
    errorSummary.hidden = false;
  }

  function syncLiveSummary() {
    if (!errorSummary || errorSummary.hidden) return;
    const remaining = ['name', 'business', 'message', 'contact']
      .map((k) => validateFieldByKey(k))
      .filter(Boolean);
    renderErrorSummary(remaining);
  }

  [
    { el: nameInput, key: 'name' },
    { el: businessInput, key: 'business' },
    { el: messageInput, key: 'message' },
    { el: contactInput, key: 'contact' }
  ].forEach(({ el, key }) => {
    if (!el) return;
    syncFieldState(el);
    el.addEventListener('focus', () => {
      syncFieldState(el);
    });
    el.addEventListener('blur', () => {
      const box = el.closest('[data-s8-field]');
      if (box) box.classList.remove('is-focused');
      touched.add(key);
      validateFieldByKey(key);
      syncLiveSummary();
      syncHorizonWarmth();
    });
    el.addEventListener('input', () => {
      if (el === messageInput) syncMessageMetrics();
      if (el === contactInput) syncContactInputMode();
      syncFieldState(el);
      if (touched.has(key)) {
        validateFieldByKey(key);
        syncLiveSummary();
      }
      if (submitError && !submitError.hidden) submitError.hidden = true;
      syncHorizonWarmth();
    });
    el.addEventListener('keyup', () => updateCaretSpark(el, el.closest('[data-s8-field]')));
    el.addEventListener('click', () => updateCaretSpark(el, el.closest('[data-s8-field]')));
  });

  interestRadios.forEach((radio, idx) => {
    const label = radio.parentElement;
    if (label && idx < 3) {
      label.addEventListener('pointerenter', () => {
        if (!isReduced && s8Cells[idx]) s8Cells[idx].triggerPulse(0.75);
      }, { passive: true });
    }
    radio.addEventListener('change', () => {
      touched.add('interest');
      syncChoiceUI(!isReduced);
      validateFieldByKey('interest');
      syncLiveSummary();
      if (submitError && !submitError.hidden) submitError.hidden = true;
      syncHorizonWarmth();
    });
  });

  syncMessageMetrics();
  syncChoiceUI(false);
  syncHorizonWarmth();

  window.addEventListener('resize', () => {
    syncMessageMetrics();
    fieldBoxes.forEach((box) => {
      const input = box.querySelector('.s8-line-input');
      if (input) updateCaretSpark(input, box);
    });
  }, { passive: true });

  function applyDawnState({ name = '', interest = '', animate = false } = {}) {
    const cleanName = String(name || '').trim();
    const styleMap = { seen: 0, organised: 1, automated: 2, unsure: 3 };
    const nextStyle = styleMap[interest] ?? 0;
    dawnState.sunStyle = nextStyle;

    if (dawnHeading) {
      dawnHeading.innerHTML = '';
      if (cleanName) {
        dawnHeading.append('Got it, ');
        const em = document.createElement('em');
        em.textContent = `${cleanName}.`;
        dawnHeading.append(em, ' I’ll reply within one working day.');
        announceStatus(`Got it, ${cleanName}. I’ll reply within one working day.`);
      } else {
        dawnHeading.textContent = 'Got it.';
        announceStatus('Got it.');
      }
    }

    renderErrorSummary([]);
    if (errorSummary) errorSummary.hidden = true;
    horizonWarmState.target = 1;

    if (animate && !isReduced && typeof window.requestAnimationFrame === 'function') {
      dawnAnim.active = true;
      dawnAnim.elapsed = 0;
      dawnAnim.settled = false;

      contactForm.inert = true;
      contactForm.classList.add('is-dawn-leaving');
      if (contactTrack) contactTrack.classList.add('is-dawn');
      if (dawnNote) {
        dawnNote.classList.add('is-entering');
        dawnNote.hidden = false;
      }
      dawnState.p = 0.02;
    } else {
      dawnAnim.active = false;
      dawnAnim.settled = true;
      contactForm.inert = true;
      contactForm.classList.remove('is-dawn-leaving');
      if (dawnNote) {
        dawnNote.classList.remove('is-entering');
        dawnNote.hidden = false;
      }
      if (contactTrack) contactTrack.classList.add('is-dawn');
      dawnState.p = 1;
    }
    onScrollSync();
  }

  function resetContactAfterDive(focusName = false) {
    hasSent = false;
    previewDawn = false;
    previewCamHero = false;
    dawnAnim.active = false;
    dawnAnim.settled = false;
    dawnState.p = 0;
    dawnState.sunStyle = 0;
    horizonWarmState.p = 0;
    horizonWarmState.target = 0;
    touched.clear();
    if (contactTrack) contactTrack.classList.remove('is-dawn');
    if (dawnNote) {
      dawnNote.hidden = true;
      dawnNote.classList.remove('is-entering');
    }
    contactForm.inert = false;
    contactForm.classList.remove('is-dawn-leaving');
    contactForm.hidden = false;
    contactForm.reset();
    fieldBoxes.forEach((box) => box.classList.remove('has-value', 'is-focused'));
    [nameInput, businessInput, messageInput, contactInput].forEach((el) => {
      if (el) el.setAttribute('aria-invalid', 'false');
    });
    if (interestGroup) interestGroup.setAttribute('aria-invalid', 'false');
    [nameErr, businessErr, interestErr, messageErr, contactErr, submitError].forEach((err) => {
      if (err) { err.hidden = true; err.textContent = ''; }
    });
    renderErrorSummary([]);
    syncMessageMetrics();
    syncChoiceUI(false);
    onScrollSync();
    if (focusName && nameInput) {
      window.requestAnimationFrame(() => nameInput.focus());
    }
  }
  onResetContact = resetContactAfterDive;

  function triggerReverseDive() {
    if (reverseDiveAnim.active) return;
    if (isReduced || !ocean) {
      scrollToSection('hr-track');
      return;
    }
    reverseDiveAnim.active = true;
    reverseDiveAnim.elapsed = 0;
    reverseDiveAnim.startY = window.scrollY || document.documentElement.scrollTop || 0;
    reverseDiveAnim.lastSetY = reverseDiveAnim.startY;
    document.documentElement.style.scrollBehavior = 'auto';
    if (particles && particles.flareSpark) particles.flareSpark(0);
    if (window.location.search.includes('dawn=1') && window.history?.replaceState) {
      window.history.replaceState(null, '', `${window.location.pathname}#hr-track`);
    }
  }

  const cancelDiveOnUserInput = () => {
    cancelSectionJump();
    if (!reverseDiveAnim.active) return;
    reverseDiveAnim.active = false;
    reverseDiveAnim.lastSetY = null;
    document.documentElement.style.scrollBehavior = '';
  };
  window.addEventListener('wheel', cancelDiveOnUserInput, { passive: true });
  window.addEventListener('touchstart', cancelDiveOnUserInput, { passive: true });
  window.addEventListener('keydown', (e) => {
    if (!reverseDiveAnim.active) return;
    if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(e.key)) {
      cancelDiveOnUserInput();
    }
  }, { passive: true });

  const previewParams = (allowDebugParams && !bootForceHero) ? new URLSearchParams(window.location.search) : null;
  if (previewParams && previewParams.get('dawn') === '1') {
    previewDawn = true;
    hasSent = true;
    previewCamHero = previewParams.get('cam') === 'hero';
    applyDawnState({
      name: previewParams.get('name') ?? 'Meera',
      interest: previewParams.get('interest') || 'organised',
      animate: previewParams.get('anim') === '1'
    });
  }

  if (backBeginBtn) {
    backBeginBtn.addEventListener('click', () => {
      triggerReverseDive();
    });
  }

  if (sendAnotherBtn) {
    sendAnotherBtn.addEventListener('click', () => {
      resetContactAfterDive(true);
    });
  }

  contactForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (isSubmitting) return;
    if (submitError) { submitError.hidden = true; submitError.textContent = ''; }

    ['name', 'business', 'message', 'contact'].forEach((k) => touched.add(k));
    setFieldError('interest', '');
    const failures = ['name', 'business', 'message', 'contact']
      .map((k) => validateFieldByKey(k))
      .filter(Boolean);

    if (failures.length) {
      renderErrorSummary(failures);
      announceStatus(`Please check ${failures.length} field${failures.length > 1 ? 's' : ''} before sending.`);
      if (errorSummary) {
        errorSummary.focus({ preventScroll: false });
      }
      return;
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      if (submitError) {
        submitError.textContent = 'You appear to be offline. Your words are still here — reconnect to send, or message on WhatsApp or email.';
        submitError.hidden = false;
      }
      announceStatus('You appear to be offline. Your words are still here.');
      return;
    }

    const pickedInterest = getSelectedInterest() || 'unsure';
    const payload = {
      name: nameInput.value.trim(),
      business: businessInput ? businessInput.value.trim() : '',
      interest: pickedInterest,
      message: messageInput.value.trim().slice(0, 2000),
      contact: contactInput.value.trim(),
      website: websiteInput ? websiteInput.value : ''
    };

    renderErrorSummary([]);
    isSubmitting = true;
    contactForm.setAttribute('aria-busy', 'true');
    if (submitLabel) submitLabel.textContent = 'Sending...';
    announceStatus('Sending your message.');
    const formControls = Array.from(contactForm.elements);
    formControls.forEach((el) => { el.disabled = true; });
    if (submitBtn) submitBtn.disabled = true;

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 12000);

    try {
      const res = await fetch('/api/lead', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal
      });
      const body = await res.json().catch(() => null);

      if (res.status === 400 && Array.isArray(body?.errors) && body.errors.length) {
        const serverFailures = [];
        body.errors.forEach((errItem) => {
          const applied = setFieldError(errItem?.field, errItem?.message || 'Please check this field.');
          if (applied) serverFailures.push(applied);
        });
        if (serverFailures.length) {
          renderErrorSummary(serverFailures);
          announceStatus(`Please check ${serverFailures.length} field${serverFailures.length > 1 ? 's' : ''} before sending.`);
          if (errorSummary) errorSummary.focus({ preventScroll: false });
          return;
        }
      }

      if (res.status === 429) {
        const rateErr = new Error('Too many requests');
        rateErr.code = 429;
        throw rateErr;
      }

      if (!res.ok || !body || body.ok !== true) {
        throw new Error('Request failed');
      }

      hasSent = true;
      applyDawnState({ name: body.name ?? payload.name, interest: pickedInterest, animate: true });
    } catch (err) {
      if (submitError) {
        if (err?.code === 429) {
          submitError.textContent = 'Too many messages from this connection. Please use WhatsApp or email.';
        } else if (err?.name === 'AbortError') {
          submitError.textContent = 'That took too long and timed out. Your words are still here — please try again, or message on WhatsApp or email.';
        } else if ((typeof navigator !== 'undefined' && navigator.onLine === false) || err?.name === 'TypeError') {
          submitError.textContent = 'You appear to be offline or the connection dropped. Your words are still here — please check your connection and try again, or message on WhatsApp or email.';
        } else {
          submitError.textContent = 'That didn’t go through. Your words are still here. You can message on WhatsApp instead.';
        }
        submitError.hidden = false;
      }
    } finally {
      window.clearTimeout(timeoutId);
      isSubmitting = false;
      contactForm.removeAttribute('aria-busy');
      formControls.forEach((el) => { el.disabled = false; });
      if (submitBtn) submitBtn.disabled = false;
      if (submitLabel) submitLabel.textContent = 'Send it to Nikhil';
    }
  });
}

const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
let isReduced = reducedQuery.matches;
let isMobile = window.innerWidth < 768;

let s4Entries = [];
let s4Cards = [];

function buildWorkGrid() {
  if (!s4Grid) return;
  const order = isMobile ? S4_MOBILE_LAYOUT : S4_DESKTOP_LAYOUT;
  s4Grid.innerHTML = '';
  s4Entries = [];
  s4Cards = [];

  order.forEach((cfg, slot) => {
    const proj = WORK_PROJECTS.find((p) => p.id === cfg.id);
    if (!proj) return;

    const card = document.createElement('a');
    card.className = 'cw-card';
    card.dataset.slot = String(slot);
    card.dataset.project = proj.id;
    card.href = proj.url;
    card.target = '_blank';
    card.rel = 'noopener noreferrer';

    const media = document.createElement('div');
    media.className = 'cw-media';

    const wrap = document.createElement('div');
    wrap.className = 'cw-shot-wrap';
    wrap.style.setProperty('--shot-ar', `${proj.width} / ${proj.height}`);

    const img = document.createElement('img');
    img.className = 'cw-shot';
    img.src = proj.image;
    img.alt = proj.alt;
    img.width = proj.width;
    img.height = proj.height;
    img.loading = 'lazy';
    img.decoding = 'async';
    wrap.appendChild(img);

    const frameCanvas = document.createElement('canvas');
    frameCanvas.className = 'cw-frame-canvas';
    frameCanvas.setAttribute('aria-hidden', 'true');

    media.append(wrap, frameCanvas);

    const copy = document.createElement('div');
    copy.className = 'cw-copy';

    const name = document.createElement('h3');
    name.className = 'cw-name';
    name.textContent = proj.title;

    const label = document.createElement('p');
    label.className = 'cw-label';
    label.textContent = proj.label;

    const body = document.createElement('p');
    body.className = 'cw-body';
    body.textContent = proj.description;

    copy.append(name, label, body);
    card.append(media, copy);
    s4Grid.appendChild(card);

    s4Cards.push(card);
    s4Entries.push({ card, media, wrap, frameCanvas, copy, cfg, slot });
  });

  paintWorkFrames();
}

function paintWorkFrames() {
  const radius = isMobile ? 18 : 22;
  const pad = isMobile ? 32 : 46;
  s4Entries.forEach(({ wrap, frameCanvas, cfg }) => {
    const r = wrap.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return;
    renderCellWindow(frameCanvas, {
      width: r.width,
      height: r.height,
      radius,
      pad,
      corner: cfg.corner,
      seed: cfg.seed,
      tailScale: cfg.tailScale,
      compact: isMobile
    });
  });
}

// Non-overlapping hero copy windows
const WINDOWS = [
  [0.00, 0.00, 0.16, 0.24],
  [0.27, 0.34, 0.48, 0.54],
  [0.57, 0.64, 0.72, 0.79]
];

function applyVariant(v) {
  active = v;
  if (caption) caption.textContent = v.label;
  document.title = isProductionRoot
    ? 'Noctiluca Labs | Websites, systems and automation for small businesses'
    : `Noctiluca Labs — ${v.label}`;
  if (isProductionRoot) {
    if (switchNav) switchNav.style.display = 'none';
    if (navBar) navBar.style.display = 'flex';
    if (caption) caption.style.display = 'none';
  } else {
    if (switchNav) switchNav.style.display = 'flex';
    if (navBar) navBar.style.display = 'none';
    if (caption) caption.style.display = 'block';
  }
  navLinks.forEach((a) => a.classList.toggle('is-active', Number(a.dataset.ver) === v.id));
  if (ocean) ocean.setVariant(v);
}

function getHeroProgress() {
  if (isReduced) return 0.5;
  if (isStaticPoster) return (window.scrollY || 0) > 36 ? 0.68 : 0;
  const r = track.getBoundingClientRect();
  return clamp(-r.top / Math.max(1, track.offsetHeight - window.innerHeight), 0, 1);
}

function getScene2ProgressExact() {
  if (!s2Track || isReduced || isStaticPoster) return 0;
  const r = s2Track.getBoundingClientRect();
  const startTop = window.innerHeight * 0.14;
  const dist = Math.max(1, s2Track.offsetHeight - window.innerHeight + startTop);
  return clamp((startTop - r.top) / dist, 0, 1);
}

function getScene3ProgressExact() {
  if (!s3Track || isReduced || isStaticPoster || isMobile) return 0;
  const r = s3Track.getBoundingClientRect();
  return clamp(-r.top / Math.max(1, s3Track.offsetHeight - window.innerHeight), 0, 1);
}

function getScene4ProgressExact() {
  if (!s4Track || isReduced || isStaticPoster) return 0;
  const r = s4Track.getBoundingClientRect();
  return clamp(-r.top / Math.max(1, s4Track.offsetHeight - window.innerHeight), 0, 1);
}

function getScene5ProgressExact() {
  if (!s5Track || isReduced || isStaticPoster) return 0;
  const r = s5Track.getBoundingClientRect();
  return clamp(-r.top / Math.max(1, s5Track.offsetHeight - window.innerHeight), 0, 1);
}

function updateHeroScenes(p) {
  if (isReduced || isStaticPoster) {
    heroScenes.forEach((node) => {
      if (!node) return;
      node.style.opacity = '';
      node.style.transform = '';
    });
    return;
  }
  WINDOWS.forEach(([in0, in1, out0, out1], i) => {
    const node = heroScenes[i];
    if (!node) return;
    const fadeIn = in0 === in1 ? 1 : smoothstep(in0, in1, p);
    const fadeOut = 1 - smoothstep(out0, out1, p);
    const op = fadeIn * fadeOut;
    const yShift = (1 - fadeIn) * 14 - (1 - fadeOut) * 14;
    const scale = 0.988 + 0.012 * fadeIn + (1 - fadeOut) * 0.010;
    node.style.opacity = op.toFixed(4);
    node.style.transform = `translate3d(0, ${yShift.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
  });
}

// Scene states
const s2State = { p: 0 };
const sparkEnergies = [0, 0, 0, 0];

const s3State = { p: 0 };
const s3CellP = [0, 0, 0];
const s3Awakened = [false, false, false];

const s4State = { p: 0 };
const s4DiveCells = [
  { x: 0, y: 0, t: 0 },
  { x: 0, y: 0, t: 0 },
  { x: 0, y: 0, t: 0 }
];
const s5State = { p: 0 };
let triggers = [];

function clearTriggers() {
  triggers.forEach((tr) => {
    if (tr && tr.animation && typeof tr.animation.kill === 'function') tr.animation.kill();
    if (tr && typeof tr.kill === 'function') tr.kill();
  });
  triggers = [];
}

function applyScene2State(p) {
  if (!s2Track) return;
  if (isReduced || isStaticPoster) {
    if (s2Depth) s2Depth.style.opacity = '';
    if (s2Heading) { s2Heading.style.opacity = ''; s2Heading.style.transform = ''; }
    s2Lines.forEach((li) => {
      li.style.opacity = '';
      li.style.transform = '';
      li.classList.add('is-interactive');
    });
    return;
  }

  const exitFade = 1 - smoothstep(0.86, 0.97, p);
  const s2HeadIn = smoothstep(0.05, 0.13, p);
  const headOp = s2HeadIn * exitFade;

  if (s2Heading) {
    const hy = (1 - s2HeadIn) * 18 - (1 - exitFade) * 14;
    s2Heading.style.opacity = headOp.toFixed(4);
    s2Heading.style.transform = `translate3d(0, ${hy.toFixed(2)}px, 0)`;
  }

  // Spread quotes & spark resolution across p ∈ [0.08, 0.80] via remapSceneMotion, then hold 0.80..0.86
  const u = remapSceneMotion(p, 0.08, 0.80);
  const uStarts = [0.00, 0.22, 0.44, 0.66];
  const uFull = [0.18, 0.40, 0.62, 0.84];

  for (let i = 0; i < s2Lines.length; i++) {
    const li = s2Lines[i];
    const arrive = smoothstep(uStarts[i], uFull[i], u);
    const nextStart = i < 3 ? uStarts[i + 1] : 1.00;
    const isCurrent = smoothstep(uStarts[i], uFull[i], u) * (1 - smoothstep(nextStart, nextStart + 0.08, u));
    const settled = smoothstep(uFull[i], 1.00, u);
    const textOp = arrive * (0.82 + 0.18 * Math.max(isCurrent, settled)) * exitFade;
    const ly = (1 - arrive) * 14 - (1 - exitFade) * 12;

    li.style.opacity = textOp.toFixed(4);
    li.style.transform = `translate3d(0, ${ly.toFixed(2)}px, 0)`;
    li.classList.toggle('is-interactive', p > 0.08 && p < 0.88 && textOp > 0.18);

    const present = smoothstep(0.01, 0.08, p) * 0.22;
    const activeGlow = arrive * (0.64 + 0.24 * isCurrent);
    const ideaGather = smoothstep(0.84, 1.00, u) * 0.30;
    sparkEnergies[i] = clamp(Math.max(present, activeGlow) + ideaGather, 0, 1);
  }
}

function applyCellVisual(i, t) {
  const btn = s3Btns[i];
  const copy = s3Copies[i];
  const item = s3Items[i];
  if (!btn || !copy || !item) return;

  const cellOp = smoothstep(0.00, 0.62, t);
  const scale = 0.74 + 0.26 * smoothstep(0.00, 0.85, t);
  const copyIn = smoothstep(0.26, 0.95, t);

  btn.style.opacity = cellOp.toFixed(4);
  btn.style.transform = `translate3d(0, 0, 0) scale(${scale.toFixed(4)})`;
  btn.tabIndex = (isMobile || cellOp > 0.35) ? 0 : -1;
  copy.style.opacity = copyIn.toFixed(4);
  copy.style.transform = `translate3d(0, ${((1 - copyIn) * 14).toFixed(2)}px, 0)`;
  item.classList.toggle('is-interactive', cellOp > 0.35);

  if (!isReduced && svcCells[i]) {
    if (!s3Awakened[i] && t >= 0.46) {
      s3Awakened[i] = true;
      svcCells[i].triggerPulse(0.88);
    } else if (s3Awakened[i] && t < 0.18) {
      s3Awakened[i] = false;
    }
  }
}

function applyScene3Desktop(p) {
  if (!s3Track || isReduced || isStaticPoster || isMobile) return;

  const headIn = smoothstep(0.00, 0.07, p);
  if (s3Heading) {
    s3Heading.style.opacity = headIn.toFixed(4);
    s3Heading.style.transform = `translate3d(0, ${((1 - headIn) * 18).toFixed(2)}px, 0)`;
  }

  // Entrance completes at p = 0.19; cells hold steady through p = 0.96 -> seamless dive into Scene 4
  const win = [
    [0.02, 0.11],
    [0.06, 0.15],
    [0.10, 0.19]
  ];
  for (let i = 0; i < 3; i++) {
    const t = smoothstep(win[i][0], win[i][1], p);
    s3CellP[i] = t;
    applyCellVisual(i, t);
  }

  const closeIn = smoothstep(0.12, 0.20, p);
  if (s3Closing) {
    s3Closing.style.opacity = closeIn.toFixed(4);
    s3Closing.style.transform = `translate3d(0, ${((1 - closeIn) * 12).toFixed(2)}px, 0)`;
    const closeActive = closeIn > 0.3;
    s3Closing.classList.toggle('is-interactive', closeActive);
    if (s3AskLink) s3AskLink.tabIndex = closeActive ? 0 : -1;
  }
}

function resetScene3Inline() {
  if (s3Heading) { s3Heading.style.opacity = ''; s3Heading.style.transform = ''; }
  if (s3Closing) { s3Closing.style.opacity = ''; s3Closing.style.transform = ''; s3Closing.classList.toggle('is-interactive', isReduced || isStaticPoster); }
  if (s3AskLink) s3AskLink.tabIndex = 0;
  s3Btns.forEach((btn) => { btn.style.opacity = ''; btn.style.transform = ''; btn.tabIndex = 0; });
  s3Copies.forEach((copy) => { if (copy) { copy.style.opacity = ''; copy.style.transform = ''; } });
  s3Items.forEach((item) => {
    item.style.opacity = '';
    item.style.transform = '';
    item.classList.toggle('is-interactive', isReduced);
  });
}

function resetScene4Inline() {
  if (s4DeepWater) s4DeepWater.style.opacity = '';
  if (s4Heading) { s4Heading.style.opacity = ''; s4Heading.style.transform = ''; }
  s4Entries.forEach(({ card, media, wrap, frameCanvas, copy }) => {
    card.style.opacity = '';
    card.style.transform = '';
    card.tabIndex = 0;
    card.classList.toggle('is-interactive', isReduced || isStaticPoster || isMobile);
    media.style.opacity = '';
    media.style.transform = '';
    wrap.style.clipPath = '';
    frameCanvas.style.opacity = '';
    copy.style.opacity = '';
    copy.style.transform = '';
  });
}

function resetScene5Inline() {
  if (s5Head) { s5Head.style.opacity = ''; s5Head.style.transform = ''; }
  if (s5Flow) { s5Flow.style.opacity = ''; }
  if (s5Track) { s5Track.style.pointerEvents = ''; }
  applyScene5Beats(isReduced ? 1 : 0, isReduced);
}

// Unified Scene 5: fades Scene 4 out at p5 > 0.001, reveals heading/scaffold 0.02..0.10, runs linear thread 0.08..0.80
function applyScene5(p) {
  if (!s5Track || isReduced || isStaticPoster) return;

  if (p <= 0.001) {
    if (!isMobile) {
      applyScene4Desktop(s4State.p);
    } else {
      applyScene4Mobile(s4State.p);
    }
    if (s5Head) { s5Head.style.opacity = '0'; s5Head.style.transform = 'translate3d(0, 14px, 0)'; }
    if (s5Flow) { s5Flow.style.opacity = '0'; }
    s5Track.style.pointerEvents = 'none';
    applyScene5Beats(0, false);
    return;
  }

  // Softly fade Scene 4 (and any lagging Scene 3 label on fast jumps) out as outgoing light leaves Cozy Moments
  const s4Out = 1 - smoothstep(0.00, 0.09, p);
  if (!isMobile) {
    if (s3Heading) s3Heading.style.opacity = (smoothstep(0.00, 0.07, s3State.p) * (1 - smoothstep(0.00, 0.08, s4State.p)) * s4Out).toFixed(4);
    if (s3Closing) {
      s3Closing.style.opacity = (smoothstep(0.12, 0.20, s3State.p) * (1 - smoothstep(0.00, 0.08, s4State.p)) * s4Out).toFixed(4);
      if (s4Out <= 0.01) {
        s3Closing.classList.remove('is-interactive');
        if (s3AskLink) s3AskLink.tabIndex = -1;
      }
    }
    s3Copies.forEach((copy, i) => {
      if (copy) copy.style.opacity = (smoothstep(0.26, 0.95, s3CellP[i]) * (1 - smoothstep(0.00, 0.08, s4State.p)) * s4Out).toFixed(4);
    });
    if (s4Out <= 0.01) {
      s3Items.forEach((it) => it.classList.remove('is-interactive'));
      s3Btns.forEach((b) => { b.tabIndex = -1; });
    }
    if (s4Heading) s4Heading.style.opacity = (smoothstep(0.05, 0.12, s4State.p) * s4Out).toFixed(4);
    s4Entries.forEach(({ card, media, copy, cfg }) => {
      const copyT = smoothstep(cfg.copyWin[0], cfg.copyWin[1], s4State.p);
      media.style.opacity = (smoothstep(cfg.openWin[0], cfg.openWin[0] + 0.04, s4State.p) * s4Out).toFixed(4);
      copy.style.opacity = (copyT * s4Out).toFixed(4);
      const active4 = p < 0.04;
      card.classList.toggle('is-interactive', active4);
      card.tabIndex = active4 ? 0 : -1;
    });
  } else {
    if (s4Heading) s4Heading.style.opacity = s4Out.toFixed(4);
    s4Entries.forEach(({ card }, slot) => {
      if (slot === 2) card.style.opacity = s4Out.toFixed(4);
      const active4 = slot === 2 && p < 0.04;
      card.classList.toggle('is-interactive', active4);
      card.tabIndex = active4 ? 0 : -1;
    });
  }

  const headIn = smoothstep(0.05, 0.12, p);
  const flowIn = smoothstep(0.06, 0.13, p);

  if (s5Head) {
    s5Head.style.opacity = headIn.toFixed(4);
    s5Head.style.transform = `translate3d(0, ${((1 - headIn) * 14).toFixed(2)}px, 0)`;
  }
  if (s5Flow) {
    s5Flow.style.opacity = flowIn.toFixed(4);
  }
  s5Track.style.pointerEvents = flowIn > 0.35 ? 'auto' : 'none';
  applyScene5Beats(p, false);
}

// Mobile sticky Scene 4 sequence: 3 equal shares (0.08..0.80), each >= 15% readable hold, last holds until exit
function applyScene4Mobile(p) {
  if (!s4Track || isReduced || isStaticPoster || !isMobile) return;
  const headIn = smoothstep(0.05, 0.12, p) * (1 - smoothstep(0.88, 0.98, p));
  if (s4Heading) {
    s4Heading.style.opacity = headIn.toFixed(4);
    s4Heading.style.transform = `translate3d(0, ${((1 - smoothstep(0.05, 0.12, p)) * 12).toFixed(2)}px, 0)`;
  }
  // Equal 24% shares across [0.08, 0.80] with >= 15% copy hold per project and soft cell settle inside each window
  s4Entries.forEach(({ card, media, wrap, frameCanvas, copy }, idx) => {
    const isLast = idx === 2;
    const baseY = 0.08 + idx * 0.24;
    const inStart = baseY;
    const inEnd = isLast ? 0.635 : baseY + 0.060;
    const outStart = isLast ? 0.880 : baseY + 0.215;
    const outEnd = isLast ? 0.980 : baseY + 0.270;
    const inT = smoothstep(inStart, inEnd, p);
    const outT = 1 - smoothstep(outStart, outEnd, p);
    const vis = inT * outT;
    card.style.opacity = vis.toFixed(4);
    const active4m = vis > 0.45;
    card.classList.toggle('is-interactive', active4m);
    card.tabIndex = active4m ? 0 : -1;
    const cornerEnd = isLast ? 0.790 : baseY + 0.145;
    const cornerSettle = clamp((p - inStart) / Math.max(1e-4, cornerEnd - inStart), 0, 1);
    const unfold = clamp(inT, 0, 1);
    const iy = ((1 - unfold) * 14).toFixed(2);
    const ix = ((1 - unfold) * 10).toFixed(2);
    const rad = Math.round(18 + (1 - cornerSettle) * 60);
    media.style.opacity = '1';
    wrap.style.clipPath = `inset(${iy}% ${ix}% ${iy}% ${ix}% round ${rad}px)`;
    frameCanvas.style.opacity = smoothstep(0.0, 0.85, cornerSettle).toFixed(4);
    copy.style.opacity = smoothstep(0.15, 0.85, unfold).toFixed(4);
    copy.style.transform = `translate3d(0, ${((1 - unfold) * 8).toFixed(2)}px, 0)`;
  });
}

// Desktop Scene 4 sequence: 3 equal shares (0.08..0.80), each >= 15% readable before next opens, last finishes ~0.795
function applyScene4Desktop(p) {
  if (!s4Track || isReduced || isStaticPoster || isMobile) return;

  if (s4DeepWater) {
    const contactEnterNow = getContactEnterProgress();
    const s7Now = Math.max(s7State.p, getScene7ProgressExact());
    const surfNow = Math.max(
      previewCamHero ? 0 : clamp(smoothstep(0.74, 1.00, s7Now) * 0.46 + contactEnterNow, 0, 1),
      getDawnAmountNow(contactEnterNow)
    );
    const keepDeep = (1 - smoothstep(0.68, 0.96, s7Now)) * (1 - smoothstep(0.02, 0.65, surfNow));
    s4DeepWater.style.opacity = (smoothstep(0.00, 0.14, p) * keepDeep).toFixed(4);
  }

  // Restore Scene 3 cleanly when reversed back to p = 0
  if (p <= 0.001) {
    applyScene3Desktop(s3State.p);
    s4DiveCells.forEach((d) => { d.t = 0; });
    if (s4Heading) { s4Heading.style.opacity = '0'; s4Heading.style.transform = 'translate3d(0, 16px, 0)'; }
    s4Entries.forEach(({ card, media, wrap, frameCanvas, copy }) => {
      card.classList.remove('is-interactive');
      card.tabIndex = -1;
      media.style.opacity = '0';
      wrap.style.clipPath = 'inset(38% 38% 38% 38% round 999px)';
      frameCanvas.style.opacity = '0';
      copy.style.opacity = '0';
      copy.style.transform = 'translate3d(0, 12px, 0)';
    });
    return;
  }

  // 1. Fade Scene 3 labels, heading & closing line quietly away
  const labelsOut = 1 - smoothstep(0.00, 0.08, p);
  if (s3Heading) s3Heading.style.opacity = (smoothstep(0.00, 0.07, s3State.p) * labelsOut).toFixed(4);
  if (s3Closing) {
    s3Closing.style.opacity = (smoothstep(0.12, 0.20, s3State.p) * labelsOut).toFixed(4);
    const clActive = p < 0.03;
    s3Closing.classList.toggle('is-interactive', clActive);
    if (s3AskLink) s3AskLink.tabIndex = clActive ? 0 : -1;
  }
  s3Copies.forEach((copy, i) => {
    if (copy) copy.style.opacity = (smoothstep(0.26, 0.95, s3CellP[i]) * labelsOut).toFixed(4);
  });
  s3Items.forEach((it) => it.classList.toggle('is-interactive', p < 0.03));
  if (p >= 0.03) s3Btns.forEach((b) => { b.tabIndex = -1; });

  // 2. Heading appears subtly as cells begin their first dive
  const headIn = smoothstep(0.05, 0.12, p);
  if (s4Heading) {
    s4Heading.style.opacity = headIn.toFixed(4);
    s4Heading.style.transform = `translate3d(0, ${((1 - headIn) * 16).toFixed(2)}px, 0)`;
  }

  // 3. Each Scene 3 cell visibly dives deeper into the seabed
  const vh = window.innerHeight;
  s4Entries.forEach(({ card, media, wrap, frameCanvas, copy, cfg, slot }) => {
    const rawDive = clamp((p - cfg.diveWin[0]) / Math.max(1e-4, cfg.diveWin[1] - cfg.diveWin[0]), 0, 1);
    const diveT = rawDive * rawDive * (3 - 2 * rawDive);
    const openT = smoothstep(cfg.openWin[0], cfg.openWin[1], p);
    const copyT = smoothstep(cfg.copyWin[0], cfg.copyWin[1], p);

    const btn = s3Btns[slot];
    const item = s3Items[slot];
    const wr = wrap.getBoundingClientRect();
    const tgtCX = wr.left + wr.width * 0.5;
    const tgtCY = wr.top + wr.height * 0.5;

    if (btn && item) {
      const ir = item.getBoundingClientRect();
      const baseCX = ir.left + ir.width * 0.5;
      const baseCY = ir.top + Math.min(ir.height * 0.44, 165);
      const s4Scroll = Math.max(0, -(s4Track.getBoundingClientRect().top));
      const startScreenY = baseCY + s4Scroll;
      const diveArc = Math.sin(diveT * Math.PI) * Math.min(115, vh * 0.14);
      const desiredScreenY = startScreenY + (tgtCY - startScreenY) * diveT + diveArc;
      const dx = (tgtCX - baseCX) * diveT;
      const dy = desiredScreenY - baseCY;
      const scale = 1 - diveT * 0.20 + openT * 0.12;
      const fadeOut = 1 - smoothstep(cfg.openWin[0] + 0.02, cfg.openWin[1] - 0.01, p);

      btn.style.transform = `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
      btn.style.opacity = (smoothstep(0.00, 0.62, s3CellP[slot]) * fadeOut).toFixed(4);

      s4DiveCells[slot].x = baseCX + dx;
      s4DiveCells[slot].y = baseCY + dy;
      s4DiveCells[slot].t = diveT * (1 - openT * 0.85);
    }

    const ix = ((1 - openT) * 34).toFixed(2);
    const iy = ((1 - openT) * 30).toFixed(2);
    const rad = Math.round(22 + (1 - openT) * 260);

    media.style.opacity = smoothstep(cfg.openWin[0], cfg.openWin[0] + 0.05, p).toFixed(4);
    wrap.style.clipPath = `inset(${iy}% ${ix}% ${iy}% ${ix}% round ${rad}px)`;
    frameCanvas.style.opacity = smoothstep(cfg.openWin[0] + 0.03, cfg.openWin[1], p).toFixed(4);

    copy.style.opacity = copyT.toFixed(4);
    copy.style.transform = `translate3d(0, ${((1 - copyT) * 12).toFixed(2)}px, 0)`;
    const active4d = openT > 0.55;
    card.classList.toggle('is-interactive', active4d);
    card.tabIndex = active4d ? 0 : -1;
  });
}

function renderStaticCells() {
  svcCells.forEach((cell) => {
    if (cell) cell.render({ dt: 0, time: 0, reduced: true });
  });
  s8Cells.forEach((cell, i) => {
    if (cell) cell.render({ dt: 0, time: 0, reduced: true, freezePulse: s8InterestRadios[i]?.checked ? 0.18 : null });
  });
}

function syncParticleAnchors() {
  if (!particles || isReduced) return;
  const vw = Math.max(1, window.innerWidth);
  const vh = Math.max(1, window.innerHeight);

  if (s2Track && s2State.p > 0.005 && s3State.p < 0.15) {
    s2Dots.forEach((dot, i) => {
      if (!dot) return;
      const r = dot.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        particles.setSparkAnchor(i, (r.left + r.width * 0.5) / vw, (r.top + r.height * 0.5) / vh);
      }
    });
  }

  const rects = [];
  if (s2State.p > 0.02 && s3State.p < 0.04) {
    if (s2Heading) {
      const hr = s2Heading.getBoundingClientRect();
      rects.push({ x: hr.left, y: hr.top, w: hr.width, h: hr.height });
    }
    s2Lines.forEach((li) => {
      const txt = li.querySelector('.s2-text');
      if (!txt) return;
      const tr = txt.getBoundingClientRect();
      rects.push({ x: tr.left, y: tr.top, w: tr.width, h: tr.height });
    });
  }
  if (s3Track && s4State.p < 0.14 && (s3State.p > 0.02 || isMobile)) {
    const s3r = s3Track.getBoundingClientRect();
    if (s3r.top < vh && s3r.bottom > 0) {
      if (s3Heading) {
        const hr = s3Heading.getBoundingClientRect();
        rects.push({ x: hr.left, y: hr.top, w: hr.width, h: hr.height });
      }
      s3Copies.forEach((c) => {
        if (!c) return;
        const cr = c.getBoundingClientRect();
        if (cr.bottom > 0 && cr.top < vh) rects.push({ x: cr.left, y: cr.top, w: cr.width, h: cr.height });
      });
    }
  }
  if (s4Track && (s4State.p > 0.06 || isMobile)) {
    const s4r = s4Track.getBoundingClientRect();
    if (s4r.top < vh && s4r.bottom > 0) {
      if (s4Heading) {
        const hr = s4Heading.getBoundingClientRect();
        rects.push({ x: hr.left, y: hr.top, w: hr.width, h: hr.height });
      }
      s4Entries.forEach(({ wrap, copy }) => {
        const r = wrap.getBoundingClientRect();
        if (r.bottom > 0 && r.top < vh) rects.push({ x: r.left, y: r.top, w: r.width, h: r.height });
        const cr = copy.getBoundingClientRect();
        if (cr.bottom > 0 && cr.top < vh) rects.push({ x: cr.left, y: cr.top, w: cr.width, h: cr.height });
      });
    }
  }
  if (s5Track && (s5State.p > 0.08 || isMobile)) {
    const s5r = s5Track.getBoundingClientRect();
    if (s5r.top < vh && s5r.bottom > 0) {
      if (s5Head) {
        const hr = s5Head.getBoundingClientRect();
        if (hr.bottom > 0 && hr.top < vh) rects.push({ x: hr.left, y: hr.top, w: hr.width, h: hr.height });
      }
      s5Beats.forEach((bt) => {
        const cp = bt.querySelector('.s5-copy');
        if (!cp) return;
        const r = cp.getBoundingClientRect();
        if (r.bottom > 0 && r.top < vh) rects.push({ x: r.left, y: r.top, w: r.width, h: r.height });
      });
    }
  }
  if (s6Track) {
    const s6r = s6Track.getBoundingClientRect();
    if (s6r.top < vh && s6r.bottom > 0) {
      if (s6Head) {
        const hr = s6Head.getBoundingClientRect();
        if (hr.bottom > 0 && hr.top < vh) rects.push({ x: hr.left, y: hr.top, w: hr.width, h: hr.height });
      }
      s6Steps.forEach((st) => {
        const cp = st.querySelector('.s6-copy');
        if (!cp) return;
        const r = cp.getBoundingClientRect();
        if (r.bottom > 0 && r.top < vh) rects.push({ x: r.left, y: r.top, w: r.width, h: r.height });
      });
    }
  }
  if (s7Track && s7CopyCol) {
    const cr = s7CopyCol.getBoundingClientRect();
    if (cr.bottom > 0 && cr.top < vh) rects.push({ x: cr.left, y: cr.top, w: cr.width, h: cr.height });
  }
  if (contactTrack && contactTrack.getBoundingClientRect().top < vh) {
    if (s8Intro) {
      const ir = s8Intro.getBoundingClientRect();
      if (ir.bottom > 0 && ir.top < vh) rects.push({ x: ir.left, y: ir.top, w: ir.width, h: ir.height });
    }
    if (s8FormCol) {
      const fr = s8FormCol.getBoundingClientRect();
      if (fr.bottom > 0 && fr.top < vh) rects.push({ x: fr.left, y: fr.top, w: fr.width, h: fr.height });
    }
  }
  particles.setCalmRects(rects);
}

function getS3Targets() {
  return s3Btns.map((btn) => {
    const r = btn.getBoundingClientRect();
    return { x: r.left + r.width * 0.5, y: r.top + r.height * 0.5 };
  });
}

function syncComposedScenes() {
  if (isReduced || isStaticPoster) return;
  applyScene2State(s2State.p);
  if (!isMobile) {
    applyScene3Desktop(s3State.p);
    applyScene4Desktop(s4State.p);
  } else {
    applyScene4Mobile(s4State.p);
  }
  applyScene5(s5State.p);
  applyScene67(s6State.p, s7State.p);
}

function setupScrollTriggers() {
  clearTriggers();

  if (isReduced || isStaticPoster) {
    s2State.p = 0;
    s3State.p = 0;
    s4State.p = 0;
    s5State.p = 0;
    s6State.p = 0;
    s7State.p = 0;
    applyScene2State(0);
    resetScene3Inline();
    resetScene4Inline();
    resetScene5Inline();
    resetScene67Inline();
    return;
  }

  if (typeof window.gsap === 'undefined' || typeof window.ScrollTrigger === 'undefined') {
    useGsapScrub = false;
    onScrollSync();
    return;
  }

  window.gsap.registerPlugin(window.ScrollTrigger);
  useGsapScrub = true;

  const makeScrubbedStateTrigger = (triggerEl, start, end, stateObj, onStep) => {
    if (!triggerEl) return;
    const runStep = () => {
      stateObj.p = clamp(stateObj.p, 0, 1);
      onStep();
    };
    stateObj.p = 0;
    const tl = window.gsap.timeline({
      paused: true,
      onUpdate: runStep,
      onComplete: runStep,
      onReverseComplete: runStep
    });
    tl.to(stateObj, { p: 1, ease: 'none', duration: 1 });
    triggers.push(window.ScrollTrigger.create({
      trigger: triggerEl,
      start,
      end,
      scrub: 1.1,
      animation: tl,
      invalidateOnRefresh: true,
      onUpdate: runStep,
      onScrubComplete: runStep,
      onLeaveBack: () => {
        if (stateObj.p < 0.01) { stateObj.p = 0; runStep(); }
      },
      onRefresh: runStep
    }));
  };

  makeScrubbedStateTrigger(s2Track, 'top 14%', 'bottom bottom', s2State, () => syncComposedScenes());

  if (s3Track && !isMobile) {
    makeScrubbedStateTrigger(s3Track, 'top top', 'bottom bottom', s3State, () => syncComposedScenes());
  } else if (s3Track && isMobile) {
    if (s3Heading) {
      const hObj = { p: 0 };
      makeScrubbedStateTrigger(s3Heading, 'top 92%', 'top 72%', hObj, () => {
        s3Heading.style.opacity = hObj.p.toFixed(4);
        s3Heading.style.transform = `translate3d(0, ${((1 - hObj.p) * 16).toFixed(2)}px, 0)`;
      });
    }

    s3Items.forEach((item, i) => {
      const cObj = { p: 0 };
      makeScrubbedStateTrigger(item, 'top 90%', 'top 52%', cObj, () => {
        s3CellP[i] = cObj.p;
        applyCellVisual(i, cObj.p);
      });
    });

    if (s3Closing) {
      const clObj = { p: 0 };
      makeScrubbedStateTrigger(s3Closing, 'top 94%', 'top 72%', clObj, () => {
        s3Closing.style.opacity = clObj.p.toFixed(4);
        s3Closing.style.transform = `translate3d(0, ${((1 - clObj.p) * 12).toFixed(2)}px, 0)`;
        s3Closing.classList.toggle('is-interactive', clObj.p > 0.3);
      });
    }
  }

  // Scene 4: scrubbed 1.1s desktop dive-and-open or mobile sticky triad
  if (s4Track) {
    makeScrubbedStateTrigger(s4Track, 'top top', 'bottom bottom', s4State, () => syncComposedScenes());
  }

  // Scene 5: scrubbed 1.1s unified sticky timeline
  makeScrubbedStateTrigger(s5Track, 'top top', 'bottom bottom', s5State, () => syncComposedScenes());

  // Scene 6: scrubbed 1.1s rightward pan gathering 4 Noctiluca cells (desktop & mobile)
  makeScrubbedStateTrigger(s6Track, 'top top', 'bottom bottom', s6State, () => syncComposedScenes());

  // Scene 7: scrubbed 1.1s Lightkeeper reveal & sustained plateau
  makeScrubbedStateTrigger(s7Track, 'top top', 'bottom bottom', s7State, () => syncComposedScenes());

  window.ScrollTrigger.refresh();
}

let ocean = null;
let particles = null;
let startTime = performance.now();
let prevTime = startTime;
let smoothedP = getHeroProgress();
let smoothedS2 = s2State.p;
let smoothedS3 = s3State.p;
let smoothedS4 = s4State.p;
let smoothedS5 = s5State.p;
let smoothedS6 = s6State.p;
let smoothedS7 = s7State.p;
let parallaxX = 0, parallaxY = 0, rawPX = 0, rawPY = 0;
let lastWake = 0;
let rafId = 0;

navLinks.forEach((link) => {
  link.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    const next = HERO_VARIANTS.find((v) => v.id === Number(link.dataset.ver));
    if (!next) return;
    applyVariant(next);
    window.history.pushState({ h: next.id }, '', `/${next.slug}`);
  });
});

window.addEventListener('popstate', () => {
  const anchorId = window.location.hash.slice(1);
  if (anchorId === 'work' || anchorId === 'contact' || anchorId === 'hr-track') {
    scrollToSection(anchorId, false);
    return;
  }
  const next = HERO_VARIANTS.find((v) => v.id === resolveId());
  if (next) applyVariant(next);
});

window.addEventListener('pointermove', (e) => {
  if (isReduced) return;
  const vw = Math.max(1, window.innerWidth);
  const vh = Math.max(1, window.innerHeight);
  const nx = clamp(e.clientX / vw, 0, 1);
  const ny = clamp(e.clientY / vh, 0, 1);
  rawPX = nx - 0.5;
  rawPY = ny - 0.5;

  const now = performance.now();
  if (now - lastWake <= 44) return;

  const heroP = getHeroProgress();
  if (heroP < 0.92 && s2State.p < 0.04) {
    if (ocean && ny > 0.36) {
      const hit = ocean.addPointerWake(nx, ny, 0.72);
      if (particles && hit) particles.addWakeWorld(hit, 1);
      lastWake = now;
    }
  } else if (particles) {
    particles.addWakeScreen(e.clientX, e.clientY, 0.78, 2);
    lastWake = now;
  }
}, { passive: true });

window.addEventListener('pointerdown', (e) => {
  if (isReduced || !particles) return;
  if (s2State.p > 0.02 || getHeroProgress() >= 0.90) {
    particles.addWakeScreen(e.clientX, e.clientY, 1.0, 4);
  }
}, { passive: true });

document.addEventListener('pointerleave', () => { rawPX = 0; rawPY = 0; }, { passive: true });

s2Lines.forEach((li, i) => {
  const wakeLine = () => {
    if (isReduced || !particles) return;
    li.classList.add('is-hovered');
    particles.flareSpark(i, 1.0);
  };
  const restLine = () => li.classList.remove('is-hovered');
  li.addEventListener('pointerenter', wakeLine, { passive: true });
  li.addEventListener('pointerleave', restLine, { passive: true });
  li.addEventListener('pointerdown', wakeLine, { passive: true });
});

let sectionJumpVersion = 0;
let sectionJumpRestoreBehavior = null;
function cancelSectionJump() {
  if (sectionJumpRestoreBehavior === null) return;
  sectionJumpVersion++;
  document.documentElement.style.scrollBehavior = sectionJumpRestoreBehavior;
  sectionJumpRestoreBehavior = null;
}
function scrollToSection(id, addHistory = true) {
  const section = document.getElementById(id);
  if (!section) return;
  if (addHistory) window.history.pushState({ section: id }, '', `#${id}`);
  const jumpVersion = ++sectionJumpVersion;
  const rootScroller = document.documentElement;
  if (sectionJumpRestoreBehavior === null) {
    sectionJumpRestoreBehavior = rootScroller.style.scrollBehavior;
  }
  rootScroller.style.scrollBehavior = 'auto';

  const align = () => {
    let targetY = section.getBoundingClientRect().top + window.scrollY;
    if (id === 'work') {
      targetY += Math.max(0, s4Track.offsetHeight - window.innerHeight) * (isMobile ? 0.18 : 0.35);
    }
    window.scrollTo(0, targetY);
  };
  const settle = (attempt = 0) => {
    if (jumpVersion !== sectionJumpVersion) return;
    align();
    if (attempt < 6) {
      window.setTimeout(() => settle(attempt + 1), 90);
      return;
    }
    rootScroller.style.scrollBehavior = sectionJumpRestoreBehavior ?? '';
    sectionJumpRestoreBehavior = null;
  };

  // Pinned scenes may revise their spacer height after a distant anchor jump.
  settle();
}

document.querySelectorAll('a[href="#work"], a[href="#contact"], a[href="#hr-track"]').forEach((link) => {
  link.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    scrollToSection(link.hash.slice(1));
  });
});

const initialAnchor = window.location.hash.slice(1);
if (!bootForceHero && (initialAnchor === 'work' || initialAnchor === 'contact' || initialAnchor === 'hr-track')) {
  scrollToSection(initialAnchor, false);
}

s3Btns.forEach((btn, i) => {
  const pulse = () => {
    if (isReduced || !svcCells[i]) return;
    svcCells[i].triggerPulse(1.0);
  };
  btn.addEventListener('pointerenter', pulse, { passive: true });
  btn.addEventListener('click', pulse);
});

let resizeTimer = 0;
function handleResize() {
  const nextMobile = window.innerWidth < 768;
  const modeChanged = nextMobile !== isMobile;
  isMobile = nextMobile;

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  if (ocean) ocean.resize(vw, vh, isMobile);
  if (particles) particles.resize(vw, vh);

  if (modeChanged) {
    buildWorkGrid();
    resetScene5Inline();
    resetScene67Inline();
    setupScrollTriggers();
  } else {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(paintWorkFrames, 80);
  }
  syncParticleAnchors();
}

let lastHdrDeep = null;
let lastHdrContact = null;
let lastHdrDawn = null;
let lastHdrScrolled = null;
let lastBodyInView8 = null;
let s8MobileFrame = 0;
const s8MobileDtAcc = [0, 0, 0];
const isPerfMode = allowDebugParams && new URLSearchParams(window.location.search).get('perf') === '1';
const perfLog = isPerfMode ? [] : null;
const perfBoundaryLog = isPerfMode ? [] : null;

function getContactEnterProgress() {
  if (!contactTrack) return 0;
  const top = contactTrack.getBoundingClientRect().top;
  return clamp((window.innerHeight - top) / Math.max(1, window.innerHeight * 0.72), 0, 1);
}

function getDawnAmountNow(contactEnterVal) {
  if (previewCamHero) return 1;
  if (!(hasSent || previewDawn)) return 0;
  if (isReduced || isStaticPoster) return 1;
  const formVis = smoothstep(0.32, 0.96, contactEnterVal);
  const riseEnv = dawnAnim.active
    ? smoothstep(0.14, 0.90, clamp(dawnAnim.elapsed / dawnAnim.dur, 0, 1))
    : 1;
  return formVis * riseEnv;
}

function onScrollSyncHeaderAndTrack(hp, contactTop, contactEnter, dawnNow) {
  if (contactTrack) {
    const sentShowing = Boolean((hasSent || previewDawn) && !previewCamHero);
    contactTrack.classList.toggle('is-dawn', sentShowing);
    if (dawnNote) dawnNote.hidden = !sentShowing;
  }

  if (header) {
    const deep = hp > 0.78 || s2State.p > 0.02 || s3State.p > 0.01 || s4State.p > 0.01 || s5State.p > 0.01 || s6State.p > 0.01;
    const contactMode = contactTrack ? contactTop < window.innerHeight * 0.80 : false;
    const wantDeep = deep && !contactMode && dawnNow <= 0.02 && !previewCamHero;
    const wantDawn = dawnNow > 0.15;
    const wantContact = (contactMode && !wantDawn) || (dawnNow > 0.02 && !wantDawn);
    const hdrH = header.getBoundingClientRect().height || 58;
    const s8IntroEl = document.getElementById('s8-intro');
    const s8FormEl = document.getElementById('s8-form-col');
    const contentTop = contactMode && !wantDawn
      ? Math.min(
          s8IntroEl ? s8IntroEl.getBoundingClientRect().top : contactTop,
          s8FormEl ? s8FormEl.getBoundingClientRect().top : contactTop
        )
      : contactTop;
    const wantScrolled = contactMode && !wantDawn && (contactTop < -Math.min(4, hdrH * 0.05) || contentTop < hdrH + 4);
    if (wantDeep !== lastHdrDeep) { header.classList.toggle('is-submerged', wantDeep); lastHdrDeep = wantDeep; }
    if (wantContact !== lastHdrContact) { header.classList.toggle('is-contact', wantContact); lastHdrContact = wantContact; }
    if (wantDawn !== lastHdrDawn) { header.classList.toggle('is-dawn', wantDawn); lastHdrDawn = wantDawn; }
    if (wantScrolled !== lastHdrScrolled) { header.classList.toggle('is-contact-scrolled', wantScrolled); lastHdrScrolled = wantScrolled; }
  }

  const wantInView8 = Boolean(!isReduced && !isStaticPoster && (previewCamHero || (contactTrack && contactTop <= window.innerHeight * 0.12 && !dawnAnim.active)));
  if (wantInView8 !== lastBodyInView8) {
    document.body.classList.toggle('is-scene8-inview', wantInView8);
    lastBodyInView8 = wantInView8;
  }
}

function syncStaticPosterView() {
  if (!isStaticPoster) return;
  if (fbGlow) {
    fbGlow.style.opacity = (isReduced || (window.scrollY || 0) > 30) ? '1' : '0';
  }
}

function enterStaticPosterMode(reason = 'reduced') {
  isStaticPoster = true;
  stopLoop();
  ocean = null;
  particles = null;
  clearTriggers();
  lastHdrDeep = null;
  lastHdrContact = null;
  lastHdrDawn = null;
  lastHdrScrolled = null;
  lastBodyInView8 = null;

  document.body.classList.add('is-poster-mode');
  document.body.classList.toggle('is-reduced', isReduced);
  if (reason !== 'reduced') document.body.classList.add('no-webgl');
  document.body.classList.remove('has-particles', 'is-scene8-inview');

  const fb = stage ? stage.querySelector('.hr-fallback') : null;
  if (fb) fb.style.opacity = '1';

  updateHeroScenes(0.5);
  applyScene2State(0);
  resetScene3Inline();
  resetScene4Inline();
  resetScene5Inline();
  resetScene67Inline();
  paintWorkFrames();
  renderStaticCells();
  syncStaticPosterView();
  onScrollSync();
}

function resetToHeroState() {
  if (window.location.hash && window.history?.replaceState) {
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
  }
  document.documentElement.style.scrollBehavior = 'auto';
  window.scrollTo({ top: 0, left: 0, behavior: 'instant' });

  onResetContact?.(false);
  smoothedP = 0;
  s2State.p = 0; smoothedS2 = 0;
  s3State.p = 0; smoothedS3 = 0;
  s4State.p = 0; smoothedS4 = 0;
  s5State.p = 0; smoothedS5 = 0;
  s6State.p = 0; smoothedS6 = 0;
  s7State.p = 0; smoothedS7 = 0;
  s3CellP.fill(0);
  s3Awakened.fill(false);
  s5AnnouncedComplete = false;
  s6LastAnnounced = -1;
  lastAppliedS6P = -1;
  lastAppliedS7P = -1;
  lastHdrDeep = null;
  lastHdrContact = null;
  lastHdrDawn = null;
  lastHdrScrolled = null;
  lastBodyInView8 = null;
  particles?.resetTransient?.();

  if (window.ScrollTrigger) {
    if (typeof window.ScrollTrigger.clearScrollMemory === 'function') {
      window.ScrollTrigger.clearScrollMemory('manual');
    }
    window.ScrollTrigger.refresh();
  }
  window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  if (isReduced || isStaticPoster) {
    syncStaticPosterView();
  } else {
    updateHeroScenes(0);
    syncComposedScenes();
  }
  onScrollSync();
  window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  document.documentElement.style.scrollBehavior = '';
  window.requestAnimationFrame(() => {
    if (window.scrollY !== 0) {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      if (!isReduced && !isStaticPoster) {
        updateHeroScenes(0);
        syncComposedScenes();
      }
      onScrollSync();
    }
  });
}

function onScrollSync() {
  if (reverseDiveAnim.active && reverseDiveAnim.lastSetY !== null) {
    const curY = window.scrollY || document.documentElement.scrollTop || 0;
    if (Math.abs(curY - reverseDiveAnim.lastSetY) > 16) {
      reverseDiveAnim.active = false;
      reverseDiveAnim.lastSetY = null;
      document.documentElement.style.scrollBehavior = '';
    }
  }

  if (isStaticPoster) {
    syncStaticPosterView();
  }

  const hp = previewCamHero ? 0 : getHeroProgress();
  updateHeroScenes(hp);

  if (!isReduced && !isStaticPoster && !useGsapScrub) {
    s2State.p = getScene2ProgressExact();
    s3State.p = getScene3ProgressExact();
    s4State.p = getScene4ProgressExact();
    s5State.p = getScene5ProgressExact();
    s6State.p = getScene6ProgressExact();
    s7State.p = getScene7ProgressExact();
    syncComposedScenes();
  }

  const contactTop = contactTrack ? contactTrack.getBoundingClientRect().top : window.innerHeight * 2;
  const contactEnter = getContactEnterProgress();
  const dawnNow = getDawnAmountNow(contactEnter);
  dawnState.p = dawnNow;
  onScrollSyncHeaderAndTrack(hp, contactTop, contactEnter, dawnNow);
}

window.addEventListener('resize', handleResize, { passive: true });
window.addEventListener('scroll', onScrollSync, { passive: true });
window.addEventListener('pageshow', (ev) => {
  if (isReloadOrHistoryRestore(Boolean(ev.persisted))) {
    resetToHeroState();
  }
});
window.addEventListener('load', () => {
  if (bootForceHero || isReloadOrHistoryRestore(false)) {
    resetToHeroState();
  }
}, { once: true });

function stopLoop() {
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }
}

function startLoop() {
  if (rafId || document.hidden || isReduced || isStaticPoster) return;
  prevTime = performance.now();
  rafId = requestAnimationFrame(frame);
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopLoop();
  else startLoop();
});

reducedQuery.addEventListener('change', (e) => {
  isReduced = e.matches;
  smoothedP = getHeroProgress();
  document.body.classList.toggle('is-reduced', isReduced);
  if (isReduced) {
    enterStaticPosterMode('reduced');
  } else {
    window.location.reload();
  }
});

function frame(now) {
  if (document.hidden || isReduced || isStaticPoster) {
    rafId = 0;
    return;
  }

  const rawFrameSec = Math.max(0, (now - prevTime) * 0.001);
  const frameMs = now - prevTime;
  const dt = Math.min(0.05, rawFrameSec);
  const wallDt = Math.min(0.25, rawFrameSec);
  prevTime = now;
  const elapsed = (now - startTime) * 0.001;

  if (dawnAnim.active) {
    dawnAnim.elapsed += dawnAnim.elapsed === 0 ? 0.016 : wallDt;
    const rawT = clamp(dawnAnim.elapsed / dawnAnim.dur, 0, 1);
    if (rawT >= 0.16 && contactForm && contactForm.classList.contains('is-dawn-leaving')) {
      contactForm.classList.remove('is-dawn-leaving');
    }
    if (rawT >= 0.48 && dawnNote && dawnNote.classList.contains('is-entering')) {
      dawnNote.classList.remove('is-entering');
    }
    if (rawT >= 1) {
      dawnAnim.active = false;
      dawnAnim.settled = true;
    }
  }

  let reversePlunge = 0;
  if (reverseDiveAnim.active) {
    reverseDiveAnim.elapsed += reverseDiveAnim.elapsed === 0 ? 0.016 : wallDt;
    const rt = clamp(reverseDiveAnim.elapsed / reverseDiveAnim.dur, 0, 1);
    const re = rt < 0.5 ? 4 * rt * rt * rt : 1 - Math.pow(-2 * rt + 2, 3) / 2;
    const nextY = reverseDiveAnim.startY * (1 - re);
    reverseDiveAnim.lastSetY = nextY;
    window.scrollTo(0, nextY);
    onScrollSync();
    reversePlunge = Math.sin(clamp(rt * 1.08, 0, 1) * Math.PI);
    if (rt >= 1) {
      reverseDiveAnim.active = false;
      reverseDiveAnim.lastSetY = null;
      document.documentElement.style.scrollBehavior = '';
    }
  }

  const targetP = previewCamHero ? 0 : getHeroProgress();
  smoothedP += (targetP - smoothedP) * (1 - Math.exp(-dt * 12.0));
  smoothedS2 += (s2State.p - smoothedS2) * (1 - Math.exp(-dt * 36.0));
  smoothedS3 += (s3State.p - smoothedS3) * (1 - Math.exp(-dt * 36.0));
  smoothedS4 += (s4State.p - smoothedS4) * (1 - Math.exp(-dt * 36.0));
  smoothedS5 += (s5State.p - smoothedS5) * (1 - Math.exp(-dt * 36.0));
  smoothedS6 += (s6State.p - smoothedS6) * (1 - Math.exp(-dt * 36.0));
  smoothedS7 += (s7State.p - smoothedS7) * (1 - Math.exp(-dt * 32.0));
  if (useGsapScrub && (Math.abs(s6State.p - lastAppliedS6P) > 1e-4 || Math.abs(s7State.p - lastAppliedS7P) > 1e-4 || (s6State.p <= 0.005 && s5Stage && s5Stage.classList.contains('is-handoff-fixed')))) {
    applyScene67(s6State.p, s7State.p);
  }

  // Scrolling out of Scene 7 begins the continuous pre-dawn transition (~75% of Scene 7 exit),
  // never reaching full dawn from scroll alone. Post-send dawn is strictly scroll-driven via dawnAmount.
  const contactTop = contactTrack ? contactTrack.getBoundingClientRect().top : window.innerHeight * 2;
  const s7EndRise = smoothstep(0.74, 1.00, smoothedS7) * 0.46;
  const contactEnter = getContactEnterProgress();
  const preDawnProgress = previewCamHero
    ? 0
    : clamp(s7EndRise + (1 - s7EndRise) * contactEnter, 0, 1);
  horizonWarmState.p += (horizonWarmState.target - horizonWarmState.p) * (1 - Math.exp(-dt * 4.5));
  const dawnProgress = getDawnAmountNow(contactEnter);
  dawnState.p = dawnProgress;
  onScrollSyncHeaderAndTrack(targetP, contactTop, contactEnter, dawnProgress);
  const surfProgress = Math.max(preDawnProgress, dawnProgress);

  parallaxX += (rawPX - parallaxX) * (1 - Math.exp(-dt * 4));
  parallaxY += (rawPY - parallaxY) * (1 - Math.exp(-dt * 4));

  let st = null;
  const heroVisible = previewCamHero || ((targetP < 0.99 || smoothedP < 0.999) && (s2State.p < 0.14 || smoothedS2 < 0.14)) || smoothedS7 > 0.38 || surfProgress > 0.002;
  const keepDeepWater = (1 - smoothstep(0.68, 0.96, smoothedS7)) * (1 - smoothstep(0.02, 0.65, surfProgress));
  const nextS2Op = (smoothstep(0.00, 0.12, s2State.p) * keepDeepWater).toFixed(4);
  const nextS4Op = (smoothstep(0.00, 0.25, s4State.p) * keepDeepWater).toFixed(4);
  const nextS7RiseOp = ocean ? '0' : (surfProgress * 0.94).toFixed(4);
  if (ocean && heroVisible) {
    st = ocean.render({
      dt,
      time: elapsed,
      progress: previewCamHero ? 0 : smoothedP,
      parallaxX: previewCamHero ? 0 : parallaxX,
      parallaxY: previewCamHero ? 0 : parallaxY,
      mobileFlag: isMobile,
      dawn: dawnProgress,
      preDawn: preDawnProgress,
      horizonWarm: horizonWarmState.p,
      sunStyle: 0
    });
  } else if (fbGlow && !ocean) {
    fbGlow.style.opacity = smoothstep(0.08, 0.72, smoothedP).toFixed(4);
  }

  if (particles) {
    syncParticleAnchors();
    const blockOverlaysForDawn = dawnProgress > 0.02 || previewCamHero;
    const underwater = blockOverlaysForDawn ? 0 : clamp(Math.max(smoothstep(0.76, 0.98, smoothedP), smoothstep(0.0, 0.14, smoothedS2)), 0, 1);
    const r3Top = s3Track ? s3Track.getBoundingClientRect().top : window.innerHeight;
    const mobileS2Fade = isMobile ? clamp(r3Top / Math.max(1, window.innerHeight * 0.45), 0, 1) : 1;
    const s2Active = blockOverlaysForDawn ? 0 : (smoothstep(0.00, 0.06, smoothedS2) * (isMobile ? mobileS2Fade : (1 - smoothstep(0.00, 0.03, smoothedS3))));
    const s2Converge = smoothstep(0.76, 0.96, smoothedS2);
    const s3Gather = (!blockOverlaysForDawn && !isMobile && smoothedS3 > 0.005 && smoothedS3 < 0.74 && smoothedS4 < 0.03)
      ? { active: 1, progress: smoothedS3, targets: getS3Targets() }
      : null;

    const s4DiveActive = (!blockOverlaysForDawn && !isMobile && smoothedS4 > 0.06 && smoothedS4 < 0.78)
      ? Math.sin(clamp((smoothedS4 - 0.06) / 0.72, 0, 1) * Math.PI)
      : 0;
    const s4Dive = s4DiveActive > 0.01 ? { active: s4DiveActive, cells: s4DiveCells } : null;

    let s5Current = null;
    if (!blockOverlaysForDawn && s5Track && s5Anchors.every(Boolean) && smoothedS5 > 0.002 && smoothedS6 < 0.14) {
      const s5r = s5Track.getBoundingClientRect();
      const vh = window.innerHeight;
      if (s5r.top < vh * 1.15 && s5r.bottom > -vh * 0.15) {
        const anchors = s5Anchors.map((n) => {
          const r = n.getBoundingClientRect();
          return { x: r.left + r.width * 0.5, y: r.top + r.height * 0.5 };
        });
        const cozyEl = s4Cards[s4Cards.length - 1]?.querySelector('.cw-shot-wrap');
        const cr = cozyEl ? cozyEl.getBoundingClientRect() : null;
        const origin = cr
          ? {
              x: cr.left + cr.width * (isMobile ? 0.5 : 0.90),
              y: isMobile ? cr.top + cr.height * 0.98 : Math.max(36, cr.top + cr.height * 0.88)
            }
          : { x: window.innerWidth * (isMobile ? 0.12 : 0.82), y: window.innerHeight * 0.25 };
        const active = smoothstep(0.001, 0.05, smoothedS5) * (1 - smoothstep(0.01, 0.12, smoothedS6));
        s5Current = {
          active,
          progress: smoothedS5,
          origin,
          anchors,
          vertical: isMobile
        };
      }
    }

    const figRect = s7ArtImg ? s7ArtImg.getBoundingClientRect() : null;
    const figureBox = figRect && figRect.width > 12 && figRect.height > 12
      ? { x: figRect.left, y: figRect.top, w: figRect.width, h: figRect.height }
      : null;
    const compCenter = isMobile
      ? (figureBox
          ? { x: figureBox.x + figureBox.w * 0.500, y: figureBox.y + figureBox.h * 0.069 }
          : { x: window.innerWidth * 0.5, y: window.innerHeight * 0.25 })
      : { x: window.innerWidth * 0.255, y: window.innerHeight * 0.51 };

    let s6Journey = null;
    if (!blockOverlaysForDawn && s6Track && smoothedS6 > 0.002 && smoothedS7 < 0.09) {
      const s6r = s6Track.getBoundingClientRect();
      const vh = window.innerHeight;
      if (s6r.top < vh * 1.15 && s6r.bottom > -vh * 0.15) {
        const active = smoothstep(0.002, 0.06, smoothedS6) * (1 - smoothstep(0.00, 0.06, smoothedS7));
        s6Journey = {
          active,
          progress: smoothedS6,
          vertical: isMobile,
          mobileSlots: null,
          focusIdx: getS6FocusIndex(smoothedS6),
          compTarget: compCenter
        };
      }
    }

    const s7ContactMask = contactTrack
      ? clamp((contactTop - window.innerHeight * 0.42) / Math.max(1, window.innerHeight * 0.58), 0, 1)
      : 1;
    let s7Maker = null;
    if (!blockOverlaysForDawn && s7Track && s7ContactMask > 0.005 && smoothedS7 > 0.002) {
      const s7r = s7Track.getBoundingClientRect();
      const vh = window.innerHeight;
      if (s7r.top < vh * 1.15 && s7r.bottom > -vh * 0.15) {
        const active = smoothstep(0.001, 0.04, smoothedS7) * s7ContactMask;
        s7Maker = {
          active,
          progress: smoothedS7,
          vertical: isMobile,
          origin: compCenter,
          figureBox
        };
      }
    }

    const preDawnRiseBell = preDawnProgress > 0.02 && preDawnProgress < 0.96
      ? Math.sin(preDawnProgress * Math.PI)
      : 0;
    const projH = st && st.vp && preDawnProgress > 0.35
      ? projectWorldPoint(st.vp, st.cam.target[0], 0, -1400, 1, 1)
      : null;
    const surfaceHorizonRatio = preDawnProgress > 0.35
      ? (projH ? clamp(projH.y, 0.12, 0.52) : lerp(0.175, 0.45, dawnProgress))
      : 0;
    const surfaceLife = blockOverlaysForDawn ? 0 : (smoothstep(0.45, 0.92, preDawnProgress) * (1 - smoothstep(0.05, 0.55, dawnProgress)));

    particles.updateAndDraw({
      dt,
      time: elapsed,
      progress: (blockOverlaysForDawn && !reverseDiveAnim.active) ? 0 : smoothedP,
      vp: st ? st.vp : null,
      surgeFront: st ? st.surgeFront : 0,
      reduced: false,
      underwater,
      s2Active,
      s2Converge,
      sparkEnergies,
      s3Gather,
      s4Dive,
      s5Current,
      s6Journey,
      s7Maker,
      cameraRise: preDawnRiseBell,
      surfaceCutRatio: surfaceHorizonRatio,
      surfaceLife,
      dawnCellRise: null,
      dawnLightkeeper: null,
      reversePlunge
    });
  }

  let nextPartOp = null;
  if (particleCanvas && contactTrack) {
    const contactIn = contactTop < window.innerHeight && contactTrack.getBoundingClientRect().bottom > 0
      ? clamp((window.innerHeight - contactTop) / Math.max(1, window.innerHeight * 0.72), 0, 1)
      : 0;
    const dawnHidePart = (dawnProgress > 0.04 && !reverseDiveAnim.active) || previewCamHero;
    if (dawnHidePart) {
      nextPartOp = previewCamHero ? '0' : (1 - smoothstep(0.04, 0.35, dawnProgress)).toFixed(3);
    } else {
      const hideDim = (dawnAnim.active || reverseDiveAnim.active) ? 1 : 0;
      nextPartOp = (!hideDim && contactIn > 0.001) ? (1 - 0.14 * contactIn).toFixed(3) : '';
    }
  }

  // Batched DOM writes cleanly without position-toggle reflows
  if (s2Depth && s2Depth.style.opacity !== nextS2Op) s2Depth.style.opacity = nextS2Op;
  if (s4DeepWater && s4DeepWater.style.opacity !== nextS4Op) s4DeepWater.style.opacity = nextS4Op;
  if (s7DawnRise && s7DawnRise.style.opacity !== nextS7RiseOp) s7DawnRise.style.opacity = nextS7RiseOp;
  if (nextPartOp !== null && particleCanvas.style.opacity !== nextPartOp) particleCanvas.style.opacity = nextPartOp;

  if (previewCamHero && stage && stage.nextElementSibling) {
    stage.nextElementSibling.style.opacity = '0';
  }

  if (isPerfMode && frameMs > 0 && frameMs < 1000) {
    perfLog.push(frameMs);
    const inBoundary = smoothedS7 >= 0.65 && preDawnProgress <= 0.995;
    if (inBoundary) perfBoundaryLog.push(frameMs);
    if (perfLog.length % 20 === 0 || (inBoundary && (perfBoundaryLog.length % 2 === 0 || frameMs > 40))) {
      const sample = perfBoundaryLog.length >= 6 ? perfBoundaryLog : perfLog;
      const sorted = sample.slice().sort((a, b) => a - b);
      const maxMs = sorted[sorted.length - 1] || 0;
      const p95Ms = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] || 0;
      const over50 = sample.filter((v) => v > 50).length;
      const over100 = sample.filter((v) => v > 100).length;
      document.body.dataset.perfMaxMs = maxMs.toFixed(2);
      document.body.dataset.perfP95Ms = p95Ms.toFixed(2);
      document.body.dataset.perfOver50 = String(over50);
      document.body.dataset.perfOver100 = String(over100);
      document.body.dataset.perfSamples = String(sample.length);
      document.body.dataset.dawnAmt = dawnProgress.toFixed(3);
      document.body.dataset.preDawn = preDawnProgress.toFixed(3);
    }
  }

  // Render Scene 3 living cells through Scene 3 AND while diving into Scene 4
  if (s3Track) {
    const r3 = s3Track.getBoundingClientRect();
    const vh = window.innerHeight;
    const nearS3 = isMobile
      ? (r3.top < vh * 1.25 && r3.bottom > -vh * 0.25)
      : ((smoothedS3 > 0.005 || s2State.p > 0.90) && smoothedS4 < 0.20);
    if (nearS3) {
      for (let i = 0; i < svcCells.length; i++) {
        if (svcCells[i] && (isMobile || s3CellP[i] > 0.01)) {
          svcCells[i].render({ dt, time: elapsed, reduced: false });
          const cEl = s3Canvases[i];
          const cfg = SVC_CONFIGS[i];
          if (cEl && cfg) {
            const dx = Math.sin(elapsed * cfg.dxFreq + cfg.breathPhase) * 4.5;
            const dy = Math.cos(elapsed * cfg.dyFreq + cfg.breathPhase * 1.4) * 5.5;
            cEl.style.transform = `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0)`;
          }
        }
      }
    }
  }

  // Render Scene 8 Q3 living Noctiluca choice cells when approaching view (staggered 1 cell/frame on mobile)
  if (contactTrack && contactTop < window.innerHeight * 0.95 && surfProgress > 0.25 && !(hasSent || previewDawn)) {
    if (!isMobile) {
      for (let i = 0; i < s8Cells.length; i++) {
        if (s8Cells[i]) {
          const isPicked = Boolean(s8InterestRadios[i]?.checked);
          s8Cells[i].render({
            dt,
            time: elapsed,
            reduced: false,
            freezePulse: isPicked ? 0.24 + 0.04 * Math.sin(elapsed * 2.1) : null
          });
        }
      }
    } else {
      for (let i = 0; i < s8MobileDtAcc.length; i++) s8MobileDtAcc[i] += dt;
      const i = s8MobileFrame % s8Cells.length;
      s8MobileFrame += 1;
      if (s8Cells[i]) {
        const isPicked = Boolean(s8InterestRadios[i]?.checked);
        const cellDt = s8MobileDtAcc[i];
        s8MobileDtAcc[i] = 0;
        s8Cells[i].render({
          dt: cellDt,
          time: elapsed,
          reduced: false,
          freezePulse: isPicked ? 0.24 + 0.04 * Math.sin(elapsed * 2.1) : null
        });
      }
    }
  }

  // Gentle independent floating for the three settled Scene 4 cell-windows on desktop
  if (!isMobile && smoothedS4 > 0.20 && smoothedS5 < 0.14) {
    const floatAmt = smoothstep(0.20, 0.30, smoothedS4);
    s4Entries.forEach(({ media, cfg }) => {
      const fy = Math.sin(elapsed * 0.52 + cfg.floatPhase) * 4.0 * floatAmt;
      const fx = Math.cos(elapsed * 0.36 + cfg.floatPhase * 1.3) * 2.2 * floatAmt;
      media.style.transform = `translate3d(${fx.toFixed(2)}px, ${fy.toFixed(2)}px, 0)`;
    });
  } else if (!isMobile) {
    s4Entries.forEach(({ media }) => { media.style.transform = ''; });
  }

  rafId = requestAnimationFrame(frame);
}

function init() {
  try {
    setupContactForm();
    applyVariant(active);
    document.body.classList.toggle('is-reduced', isReduced);
    s8Cells.forEach((cell) => {
      if (cell) cell.render({ dt: 0, time: 0, reduced: isReduced });
    });
    buildWorkGrid();
    updateHeroScenes(smoothedP);

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => requestAnimationFrame(() => {
        paintWorkFrames();
      }));
    }

    if (!isReduced) {
      if (bootForceHero) {
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      }
      let oceanErr = null;
      try {
        ocean = createHeroOcean(canvas, { isMobile, initialVariant: active });
      } catch (err) {
        ocean = null;
        oceanErr = err;
      }

      if (!ocean) {
        const msg = String(oceanErr?.message || '');
        if (/shader error|link error/i.test(msg)) {
          recordBootDiag('shader-compile-error', 'shader-compilation-failure', msg);
          enterStaticPosterMode('shader-compile-error');
        } else {
          recordBootDiag('webgl-unavailable', 'webgl-unavailable', msg || 'WebGL context unavailable');
          enterStaticPosterMode('webgl-unavailable');
        }
      } else {
        particles = createParticleLayer(particleCanvas, { isMobile });
        if (particles) document.body.classList.add('has-particles');
        const fb = stage ? stage.querySelector('.hr-fallback') : null;
        if (fb) fb.style.opacity = '0';
        if (canvas) {
          canvas.addEventListener('webglcontextlost', (ev) => {
            ev.preventDefault();
            recordBootDiag('webgl-context-lost', 'webgl-context-lost', 'WebGL context lost');
            enterStaticPosterMode('webglcontextlost');
          });
        }
        handleResize();
        setupScrollTriggers();
        if (bootForceHero) resetToHeroState();
        else onScrollSync();
        startTime = prevTime = performance.now();
        startLoop();
        if (ocean && typeof ocean.warmIdleSlice === 'function') {
          const scheduleWarm = () => {
            if (isStaticPoster) return;
            if (typeof window.requestIdleCallback === 'function') {
              window.requestIdleCallback((deadline) => {
                if (isStaticPoster || !ocean) return;
                const budget = Math.min(3.2, Math.max(1.2, deadline.timeRemaining() - 0.5));
                if (!ocean.warmIdleSlice(budget)) scheduleWarm();
              }, { timeout: 600 });
            } else {
              window.setTimeout(() => {
                if (isStaticPoster || !ocean) return;
                if (!ocean.warmIdleSlice(3.0)) scheduleWarm();
              }, 48);
            }
          };
          scheduleWarm();
        }
        recordBootDiag('ok', 'cinematic-initialized', null);
      }
    } else {
      recordBootDiag('reduced-motion', 'prefers-reduced-motion', null);
      enterStaticPosterMode('reduced');
    }
    window.__nlBootOk = true;
  } catch (err) {
    recordBootDiag('init-error', 'initialization-failure', err?.message || String(err));
    document.documentElement.classList.remove('js');
    if (contactForm) contactForm.noValidate = false;
    try { enterStaticPosterMode('init-error'); } catch {}
  }
}

init();
window.addEventListener('pagehide', stopLoop);
