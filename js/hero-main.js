// Noctiluca Labs — Hero + Dive + Scene 2 (The drift) + Scene 3 (First light) + Scene 4 (Cell-windows)
// Hero ocean shaders (hero-ocean.js) and approved cell module (noctiluca-cell.js) are untouched.
// ScrollTrigger uses scrub: true + tight frame damping for instant, zero-lag reversible motion.

import { HERO_VARIANTS, createHeroOcean, findHeroStackCrest, DAWN_SUN_DIR } from './hero-ocean.js';
import { createParticleLayer } from './particles.js';
import { createNoctilucaCell } from './noctiluca-cell.js';
import { WORK_PROJECTS } from './work-config.js';
import { renderCellWindow } from './cell-window.js';
import { clamp, lerp, projectWorldPoint, smoothstep } from './camera-math.js';

const isProductionRoot = window.location.pathname === '/' || window.location.pathname === '/index.html';

function resolveId() {
  if (isProductionRoot) return 2; // Locked winner: /h2 Starlit Ridge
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

const S4_DESKTOP_LAYOUT = [
  { id: 'lumina-studio', corner: 'top-left',     seed: 101, tailScale: 0.92, floatPhase: 0.4, diveWin: [0.03, 0.42], openWin: [0.36, 0.62], copyWin: [0.54, 0.70] },
  { id: 'tavero',        corner: 'top-right',    seed: 217, tailScale: 1.05, floatPhase: 2.2, diveWin: [0.00, 0.36], openWin: [0.26, 0.52], copyWin: [0.44, 0.60] },
  { id: 'cozy-moments',  corner: 'bottom-right', seed: 353, tailScale: 0.88, floatPhase: 4.1, diveWin: [0.06, 0.48], openWin: [0.46, 0.72], copyWin: [0.64, 0.80] }
];

const S4_MOBILE_LAYOUT = [
  { id: 'tavero',        corner: 'top-right',    seed: 217, tailScale: 0.95 },
  { id: 'lumina-studio', corner: 'top-left',     seed: 101, tailScale: 0.85 },
  { id: 'cozy-moments',  corner: 'bottom-right', seed: 353, tailScale: 0.82 }
];

// Scene 5: The current — story-led, scroll-driven, 100% reversible (local illustration only)
const s5Track = document.getElementById('current');
const s5Head = document.getElementById('s5-head');
const s5Flow = document.getElementById('s5-flow');
const s5Beats = Array.from(document.querySelectorAll('.s5-beat'));
const s5Anchors = [0, 1, 2, 3].map((i) => document.querySelector(`[data-beat-anchor="${i}"]`));
const s5StateEls = [0, 1, 2, 3].map((i) => document.querySelector(`[data-beat-state="${i}"]`));
const s5Replay = document.getElementById('s5-replay');
const s5LiveSr = document.getElementById('s5-live-sr');

const S5_BEAT_DONE_TEXT = ['Received', 'Acknowledged', 'Saved', 'Set'];
const S5_BEAT_ACTIVE_AT = [0.16, 0.34, 0.50, 0.66];
const S5_BEAT_DONE_AT   = [0.24, 0.44, 0.62, 0.80];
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
    // Never show "Running demo" or leave any stage stuck "in progress" when idle
    st.textContent = isDone ? S5_BEAT_DONE_TEXT[i] : 'Waiting';
  }
  const showReplay = forceComplete || isMobile || p >= 0.86;
  if (s5Replay) s5Replay.classList.toggle('is-visible', showReplay);

  if (!forceComplete && s5LiveSr) {
    if (p >= 0.86 && !s5AnnouncedComplete) {
      s5AnnouncedComplete = true;
      s5LiveSr.textContent = 'Illustration complete: customer message received, acknowledgement returned, enquiry saved, follow-up reminder set for tomorrow at 10.';
    } else if (p < 0.15 && s5AnnouncedComplete) {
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
    const targetY = (isReduced || isMobile)
      ? top
      : top + Math.max(0, s5Track.offsetHeight - window.innerHeight) * 0.11;
    window.scrollTo({ top: targetY, behavior: isReduced ? 'auto' : 'smooth' });
  });
}

// Scene 6: The route — rightward camera follow gathering four Noctiluca cells on #hr-particles
const s5Stage = document.getElementById('s5-stage');
const s6Track = document.getElementById('route');
const s6Stage = document.getElementById('s6-stage');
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
const horizonWarmState = { p: 0, target: 0 };
const dawnState = { p: 0, sunStyle: 0 };
const DAWN_STACK_CREST = findHeroStackCrest();
const DAWN_STACK_TOP = [DAWN_STACK_CREST[0], DAWN_STACK_CREST[1] + 2.9, DAWN_STACK_CREST[2]];
const DAWN_STACK_FOOT = [DAWN_STACK_CREST[0], DAWN_STACK_CREST[1] - 0.42, DAWN_STACK_CREST[2]];
const dawnAnim = { active: false, elapsed: 0, dur: 2.35, settled: false, startX: 0, startY: 0, startR: 42, style: 0 };
const reverseDiveAnim = { active: false, elapsed: 0, dur: 2.0, startY: 0 };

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

function getS6FocusIndex(p) {
  if (isMobile && s6Steps.length === 4) {
    const mid = window.innerHeight * 0.44;
    let best = 0;
    let bestD = Infinity;
    s6Steps.forEach((el, i) => {
      const r = el.getBoundingClientRect();
      const d = Math.abs(r.top + r.height * 0.5 - mid);
      if (d < bestD) { bestD = d; best = i; }
    });
    return best;
  }
  if (p < 0.27) return 0;
  if (p < 0.44) return 1;
  if (p < 0.61) return 2;
  return 3;
}

function getScene6ProgressExact() {
  if (!s6Track || isReduced) return 0;
  const r = s6Track.getBoundingClientRect();
  if (isMobile) {
    const start = window.innerHeight * 0.80;
    const dist = Math.max(1, r.height + start - window.innerHeight * 0.20);
    return clamp((start - r.top) / dist, 0, 1);
  }
  return clamp(-r.top / Math.max(1, s6Track.offsetHeight - window.innerHeight), 0, 1);
}

function getScene7ProgressExact() {
  if (!s7Track || isReduced) return 0;
  const r = s7Track.getBoundingClientRect();
  if (isMobile) {
    const start = window.innerHeight * 0.85;
    const dist = Math.max(1, r.height + start - window.innerHeight);
    return clamp((start - r.top) / dist, 0, 1);
  }
  return clamp(-r.top / Math.max(1, s7Track.offsetHeight - window.innerHeight), 0, 1);
}

function resetScene67Inline() {
  if (s5Stage) s5Stage.style.transform = '';
  if (s6Stage) { s6Stage.style.opacity = ''; s6Stage.style.transform = ''; }
  if (s6Track) s6Track.style.pointerEvents = '';
  s6Steps.forEach((el) => el.classList.toggle('is-focal', isReduced || isMobile));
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

function applyScene67Desktop(p6, p7) {
  if (isReduced || isMobile) return;

  // Keep Scene 5 100% untouched until Scene 6 actually starts
  if (p6 <= 0.001) {
    if (s5Stage) s5Stage.style.transform = '';
    if (s6Stage) { s6Stage.style.opacity = '0'; s6Stage.style.transform = 'translate3d(26vw, 0, 0)'; }
    if (s6Track) s6Track.style.pointerEvents = 'none';
    s6Steps.forEach((el) => el.classList.remove('is-focal'));
  } else {
    // Follow the rightward ray: Scene 5 slips left while Scene 6 glides in from right!
    const panT = smoothstep(0.00, 0.13, p6);
    const s5Out = 1 - smoothstep(0.00, 0.11, p6);
    if (s5Stage) {
      s5Stage.style.transform = `translate3d(${(-panT * 38).toFixed(2)}vw, 0, 0)`;
      s5Stage.style.opacity = s5Out.toFixed(4);
    }
    const s6Exit = 1 - smoothstep(0.84, 0.96, p6);
    const s6Op = smoothstep(0.02, 0.13, p6) * s6Exit * (p7 > 0.02 ? 0 : 1);
    if (s6Stage) {
      s6Stage.style.opacity = s6Op.toFixed(4);
      s6Stage.style.transform = `translate3d(${((1 - panT) * 28).toFixed(2)}vw, 0, 0)`;
    }
    if (s6Track) s6Track.style.pointerEvents = s6Op > 0.35 ? 'auto' : 'none';

    const fi = getS6FocusIndex(p6);
    s6Steps.forEach((el, i) => el.classList.toggle('is-focal', i === fi && p6 > 0.06 && p6 < 0.88));
    if (s6LiveSr && p6 > 0.08 && p6 < 0.88 && s6LastAnnounced !== fi) {
      s6LastAnnounced = fi;
      s6LiveSr.textContent = S6_STEP_NAMES[fi];
    }
  }

  // Restore Scene 5 opacity cleanly when reversed before Scene 6
  if (p6 <= 0.001 && s5Stage) s5Stage.style.opacity = '';

  // Hold the Lightkeeper & founder note cleanly beside it, then recede on exit toward dawn.
  const copyOut = 1 - smoothstep(0.76, 0.87, p7);
  setS7Reveal(s7Label, smoothstep(0.36, 0.43, p7), copyOut);
  s7Words.forEach((w, i) => {
    const t0 = 0.38 + i * 0.014;
    setS7Reveal(w, smoothstep(t0, t0 + 0.055, p7), copyOut);
  });
  setS7Reveal(s7Note, smoothstep(0.46, 0.56, p7), copyOut);
  setS7Reveal(s7Signature, smoothstep(0.53, 0.60, p7), copyOut);
  s7Commits.forEach((li, i) => {
    const t0 = 0.57 + i * 0.022;
    setS7Reveal(li, smoothstep(t0, t0 + 0.055, p7), copyOut);
  });
  if (s7CopyCol) {
    s7CopyCol.style.opacity = '1';
    s7CopyCol.style.transform = 'none';
  }
  const s7Interactive = smoothstep(0.40, 0.54, p7) * copyOut > 0.25;
  if (s7Track) s7Track.style.pointerEvents = s7Interactive ? 'auto' : 'none';
}

function setupContactForm() {
  contactForm = document.getElementById('contact-form');
  if (!contactForm) return;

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
  const dawnHeading = document.getElementById('contact-dawn-heading');
  const backBeginBtn = document.getElementById('contact-back-begin');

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
    if (!val || val.includes('@') || /[a-zA-Z]/.test(val)) {
      contactInput.setAttribute('inputmode', 'email');
    } else if (/^[\d+\s().-]+$/.test(val)) {
      contactInput.setAttribute('inputmode', 'tel');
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
        document.getElementById(f.targetId)?.focus();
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
      } else {
        dawnHeading.textContent = 'Got it.';
      }
    }

    renderErrorSummary([]);
    if (errorSummary) errorSummary.hidden = true;
    horizonWarmState.target = 1;

    if (animate && !isReduced && typeof window.requestAnimationFrame === 'function') {
      const pickedRadio = interestRadios.find((r) => r.checked) || interestRadios[nextStyle] || interestRadios[0];
      const frameEl = pickedRadio?.parentElement?.querySelector('.s8-cell-frame, .s8-spark-frame');
      const rect = frameEl ? frameEl.getBoundingClientRect() : null;
      const startX = rect && rect.width > 0 ? rect.left + rect.width * 0.5 : window.innerWidth * 0.55;
      const startY = rect && rect.height > 0 ? rect.top + rect.height * 0.5 : window.innerHeight * 0.45;
      const startR = rect && rect.width > 0 ? rect.width * 0.42 : 36;

      dawnAnim.active = true;
      dawnAnim.elapsed = 0;
      dawnAnim.settled = false;
      dawnAnim.startX = startX;
      dawnAnim.startY = startY;
      dawnAnim.startR = startR;
      dawnAnim.style = nextStyle;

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
      contactForm.classList.remove('is-dawn-leaving');
      contactForm.hidden = true;
      if (dawnNote) {
        dawnNote.classList.remove('is-entering');
        dawnNote.hidden = false;
      }
      if (contactTrack) contactTrack.classList.add('is-dawn');
      dawnState.p = 1;
    }
    onScrollSync();
  }

  function resetContactAfterDive() {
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
    contactForm.classList.remove('is-dawn-leaving');
    contactForm.hidden = false;
    contactForm.reset();
    fieldBoxes.forEach((box) => box.classList.remove('has-value', 'is-focused'));
    [nameInput, businessInput, messageInput, contactInput].forEach((el) => {
      if (el) el.setAttribute('aria-invalid', 'false');
    });
    if (interestGroup) interestGroup.setAttribute('aria-invalid', 'false');
    [nameErr, interestErr, messageErr, contactErr, submitError].forEach((err) => {
      if (err) { err.hidden = true; err.textContent = ''; }
    });
    renderErrorSummary([]);
    syncMessageMetrics();
    syncChoiceUI(false);
    onScrollSync();
  }
  onResetContact = resetContactAfterDive;

  function triggerReverseDive() {
    if (reverseDiveAnim.active) return;
    if (isReduced || !ocean) {
      resetContactAfterDive();
      scrollToSection('hr-track');
      return;
    }
    reverseDiveAnim.active = true;
    reverseDiveAnim.elapsed = 0;
    reverseDiveAnim.startY = window.scrollY || document.documentElement.scrollTop || 0;
    document.documentElement.style.scrollBehavior = 'auto';
    if (dawnNote) dawnNote.classList.add('is-entering');
    if (particles && particles.flareSpark) particles.flareSpark(0);
    if (window.location.search.includes('dawn=1') && window.history?.replaceState) {
      window.history.replaceState(null, '', `${window.location.pathname}#hr-track`);
    }
  }

  const previewParams = new URLSearchParams(window.location.search);
  if (previewParams.get('dawn') === '1') {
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
      if (errorSummary) {
        const er = errorSummary.getBoundingClientRect();
        const inView = er.top >= 64 && er.bottom <= window.innerHeight;
        errorSummary.focus(inView ? { preventScroll: true } : undefined);
      }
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
    const formControls = Array.from(contactForm.elements);
    formControls.forEach((el) => { el.disabled = true; });

    try {
      const res = await fetch('/api/lead', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload)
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
          if (errorSummary) errorSummary.focus({ preventScroll: true });
          return;
        }
      }

      if (!res.ok || !body || body.ok !== true) {
        throw new Error('Request failed');
      }

      applyDawnState({ name: body.name ?? payload.name, interest: pickedInterest, animate: true });
    } catch {
      if (submitError) {
        submitError.textContent = 'That didn’t go through. Your words are still here. You can message on WhatsApp instead.';
        submitError.hidden = false;
      }
    } finally {
      isSubmitting = false;
      contactForm.removeAttribute('aria-busy');
      formControls.forEach((el) => { el.disabled = false; });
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
  caption.textContent = v.label;
  document.title = isProductionRoot
    ? 'Noctiluca Labs — Your business, running without you chasing it'
    : `Noctiluca Labs — ${v.label}`;
  if (isProductionRoot) {
    if (switchNav) switchNav.style.display = 'none';
    if (navBar) navBar.style.display = 'flex';
    caption.style.display = 'none';
  } else {
    if (switchNav) switchNav.style.display = 'flex';
    if (navBar) navBar.style.display = 'none';
    caption.style.display = 'block';
  }
  navLinks.forEach((a) => a.classList.toggle('is-active', Number(a.dataset.ver) === v.id));
  if (ocean) ocean.setVariant(v);
}

function getHeroProgress() {
  if (isReduced) return 0.5;
  const r = track.getBoundingClientRect();
  return clamp(-r.top / Math.max(1, track.offsetHeight - window.innerHeight), 0, 1);
}

function getScene2ProgressExact() {
  if (!s2Track || isReduced) return 0;
  const r = s2Track.getBoundingClientRect();
  const startTop = window.innerHeight * 0.14;
  const dist = Math.max(1, s2Track.offsetHeight - window.innerHeight + startTop);
  return clamp((startTop - r.top) / dist, 0, 1);
}

function getScene3ProgressExact() {
  if (!s3Track || isReduced || isMobile) return 0;
  const r = s3Track.getBoundingClientRect();
  return clamp(-r.top / Math.max(1, s3Track.offsetHeight - window.innerHeight), 0, 1);
}

function getScene4ProgressExact() {
  if (!s4Track || isReduced || isMobile) return 0;
  const r = s4Track.getBoundingClientRect();
  return clamp(-r.top / Math.max(1, s4Track.offsetHeight - window.innerHeight), 0, 1);
}

function getScene5ProgressExact() {
  if (!s5Track || isReduced) return 0;
  const r = s5Track.getBoundingClientRect();
  if (isMobile) {
    const startTop = window.innerHeight * 0.82;
    const endBot = window.innerHeight * 0.88;
    const dist = Math.max(1, r.height + startTop - endBot);
    return clamp((startTop - r.top) / dist, 0, 1);
  }
  return clamp(-r.top / Math.max(1, s5Track.offsetHeight - window.innerHeight), 0, 1);
}

function updateHeroScenes(p) {
  if (isReduced) {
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
  triggers.forEach((tr) => { if (tr && typeof tr.kill === 'function') tr.kill(); });
  triggers = [];
}

function applyScene2State(p) {
  if (!s2Track) return;
  if (isReduced) {
    if (s2Depth) s2Depth.style.opacity = '';
    if (s2Heading) { s2Heading.style.opacity = ''; s2Heading.style.transform = ''; }
    s2Lines.forEach((li) => {
      li.style.opacity = '';
      li.style.transform = '';
      li.classList.add('is-interactive');
    });
    return;
  }

  const exitFade = 1 - smoothstep(0.81, 0.89, p);
  const s2HeadIn = smoothstep(0.00, 0.08, p);
  const headOp = s2HeadIn * exitFade;

  if (s2Heading) {
    const hy = (1 - s2HeadIn) * 18 - (1 - exitFade) * 14;
    s2Heading.style.opacity = headOp.toFixed(4);
    s2Heading.style.transform = `translate3d(0, ${hy.toFixed(2)}px, 0)`;
  }

  const lineStarts = [0.09, 0.25, 0.41, 0.57];
  const lineFull = [0.19, 0.35, 0.51, 0.67];

  for (let i = 0; i < s2Lines.length; i++) {
    const li = s2Lines[i];
    const arrive = smoothstep(lineStarts[i], lineFull[i], p);
    const nextStart = i < 3 ? lineStarts[i + 1] : 0.85;
    const isCurrent = smoothstep(lineStarts[i], lineFull[i], p) * (1 - smoothstep(nextStart, nextStart + 0.12, p));
    const settled = smoothstep(lineFull[i], 0.78, p);
    const textOp = arrive * (0.64 + 0.36 * Math.max(isCurrent, 0.35 * settled)) * exitFade;
    const ly = (1 - arrive) * 14 - (1 - exitFade) * 12;

    li.style.opacity = textOp.toFixed(4);
    li.style.transform = `translate3d(0, ${ly.toFixed(2)}px, 0)`;
    li.classList.toggle('is-interactive', p > 0.08 && p < 0.84 && textOp > 0.18);

    const present = smoothstep(0.00, 0.09, p) * 0.20;
    const activeGlow = arrive * (0.58 + 0.42 * isCurrent);
    const gatherBoost = smoothstep(0.84, 0.95, p) * 0.45;
    sparkEnergies[i] = clamp(Math.max(present, activeGlow) + gatherBoost, 0, 1);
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
  if (!s3Track || isReduced || isMobile) return;

  const headIn = smoothstep(0.00, 0.12, p);
  if (s3Heading) {
    s3Heading.style.opacity = headIn.toFixed(4);
    s3Heading.style.transform = `translate3d(0, ${((1 - headIn) * 18).toFixed(2)}px, 0)`;
  }

  const win = [
    [0.06, 0.28],
    [0.24, 0.46],
    [0.42, 0.64]
  ];
  for (let i = 0; i < 3; i++) {
    const t = smoothstep(win[i][0], win[i][1], p);
    s3CellP[i] = t;
    applyCellVisual(i, t);
  }

  const closeIn = smoothstep(0.62, 0.78, p);
  if (s3Closing) {
    s3Closing.style.opacity = closeIn.toFixed(4);
    s3Closing.style.transform = `translate3d(0, ${((1 - closeIn) * 12).toFixed(2)}px, 0)`;
    s3Closing.classList.toggle('is-interactive', closeIn > 0.3);
  }
}

function resetScene3Inline() {
  if (s3Heading) { s3Heading.style.opacity = ''; s3Heading.style.transform = ''; }
  if (s3Closing) { s3Closing.style.opacity = ''; s3Closing.style.transform = ''; s3Closing.classList.toggle('is-interactive', isReduced); }
  s3Btns.forEach((btn) => { btn.style.opacity = ''; btn.style.transform = ''; });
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
    card.classList.toggle('is-interactive', isReduced || isMobile);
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

// Desktop Scene 5: ONLY fades Scene 4 out when p5 > 0.001 (Scene 4 stays 100% untouched at p5 === 0)
// All 4 story fragments stay visible as readable HTML throughout the scene!
function applyScene5Desktop(p) {
  if (!s5Track || isReduced || isMobile) return;

  if (p <= 0.001) {
    if (s4Heading) s4Heading.style.opacity = smoothstep(0.18, 0.34, s4State.p).toFixed(4);
    s4Entries.forEach(({ card, media, copy, cfg }) => {
      const openT = smoothstep(cfg.openWin[0], cfg.openWin[1], s4State.p);
      const copyT = smoothstep(cfg.copyWin[0], cfg.copyWin[1], s4State.p);
      media.style.opacity = smoothstep(cfg.openWin[0], cfg.openWin[0] + 0.09, s4State.p).toFixed(4);
      copy.style.opacity = copyT.toFixed(4);
      card.classList.toggle('is-interactive', openT > 0.55);
    });
    if (s5Head) { s5Head.style.opacity = '0'; s5Head.style.transform = 'translate3d(0, 14px, 0)'; }
    if (s5Flow) { s5Flow.style.opacity = '0'; }
    s5Track.style.pointerEvents = 'none';
    applyScene5Beats(0, false);
    return;
  }

  // Softly fade Scene 4 out as outgoing light leaves Cozy Moments
  const s4Out = 1 - smoothstep(0.00, 0.16, p);
  if (s4Heading) s4Heading.style.opacity = (smoothstep(0.18, 0.34, s4State.p) * s4Out).toFixed(4);
  s4Entries.forEach(({ card, media, copy, cfg }) => {
    const copyT = smoothstep(cfg.copyWin[0], cfg.copyWin[1], s4State.p);
    media.style.opacity = (smoothstep(cfg.openWin[0], cfg.openWin[0] + 0.09, s4State.p) * s4Out).toFixed(4);
    copy.style.opacity = (copyT * s4Out).toFixed(4);
    card.classList.toggle('is-interactive', p < 0.05);
  });

  const headIn = smoothstep(0.10, 0.24, p);
  const flowIn = smoothstep(0.14, 0.26, p);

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

// Desktop Scene 4 sequence (100% scroll-driven & reversible):
//  1. Service labels fade out; all 3 Scene 3 cells sink deeper leaving short upward trails while water darkens
//  2. "What we've built" appears subtly
//  3. Each settled cell opens its membrane into a soft rounded project window (corner core & tail remain!)
//  4. All three sit gently floating together on one screen (Tavero middle & larger)
function applyScene4Desktop(p) {
  if (!s4Track || isReduced || isMobile) return;

  if (s4DeepWater) {
    s4DeepWater.style.opacity = smoothstep(0.00, 0.34, p).toFixed(4);
  }

  // Restore Scene 3 cleanly when reversed back to p = 0
  if (p <= 0.001) {
    applyScene3Desktop(s3State.p);
    s4DiveCells.forEach((d) => { d.t = 0; });
    if (s4Heading) { s4Heading.style.opacity = '0'; s4Heading.style.transform = 'translate3d(0, 16px, 0)'; }
    s4Entries.forEach(({ card, media, wrap, frameCanvas, copy }) => {
      card.classList.remove('is-interactive');
      media.style.opacity = '0';
      wrap.style.clipPath = 'inset(38% 38% 38% 38% round 999px)';
      frameCanvas.style.opacity = '0';
      copy.style.opacity = '0';
      copy.style.transform = 'translate3d(0, 12px, 0)';
    });
    return;
  }

  // 1. Fade Scene 3 labels, heading & closing line quietly away
  const labelsOut = 1 - smoothstep(0.00, 0.14, p);
  if (s3Heading) s3Heading.style.opacity = (smoothstep(0.00, 0.12, s3State.p) * labelsOut).toFixed(4);
  if (s3Closing) {
    s3Closing.style.opacity = (smoothstep(0.62, 0.78, s3State.p) * labelsOut).toFixed(4);
    s3Closing.classList.toggle('is-interactive', p < 0.04);
  }
  s3Copies.forEach((copy, i) => {
    if (copy) copy.style.opacity = (smoothstep(0.26, 0.95, s3CellP[i]) * labelsOut).toFixed(4);
  });
  s3Items.forEach((it) => it.classList.toggle('is-interactive', p < 0.04));

  // 2. Heading appears subtly as cells approach the seabed
  const headIn = smoothstep(0.18, 0.34, p);
  if (s4Heading) {
    s4Heading.style.opacity = headIn.toFixed(4);
    s4Heading.style.transform = `translate3d(0, ${((1 - headIn) * 16).toFixed(2)}px, 0)`;
  }

  // 3. Each Scene 3 cell visibly dives deeper into the seabed (compensated against .s3-stage unstick)
  //    then rises softly to settle & unfurl its membrane into the rounded project window.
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
      // Remember the cell's calm viewport Y at Scene 3 rest (approximated by subtracting scroll past s4 top)
      const s4Scroll = Math.max(0, -(s4Track.getBoundingClientRect().top));
      const startScreenY = baseCY + s4Scroll;
      const diveArc = Math.sin(diveT * Math.PI) * Math.min(115, vh * 0.14);
      const desiredScreenY = startScreenY + (tgtCY - startScreenY) * diveT + diveArc;
      const dx = (tgtCX - baseCX) * diveT;
      const dy = desiredScreenY - baseCY;
      const scale = 1 - diveT * 0.20 + openT * 0.12;
      const fadeOut = 1 - smoothstep(cfg.openWin[0] + 0.04, cfg.openWin[1] - 0.02, p);

      btn.style.transform = `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
      btn.style.opacity = (smoothstep(0.00, 0.62, s3CellP[slot]) * fadeOut).toFixed(4);

      s4DiveCells[slot].x = baseCX + dx;
      s4DiveCells[slot].y = baseCY + dy;
      s4DiveCells[slot].t = diveT * (1 - openT * 0.85);
    }

    // Membrane window opens from a soft rounded sphere center out to exact 22px window
    const ix = ((1 - openT) * 34).toFixed(2);
    const iy = ((1 - openT) * 30).toFixed(2);
    const rad = Math.round(22 + (1 - openT) * 260);

    media.style.opacity = smoothstep(cfg.openWin[0], cfg.openWin[0] + 0.09, p).toFixed(4);
    wrap.style.clipPath = `inset(${iy}% ${ix}% ${iy}% ${ix}% round ${rad}px)`;
    frameCanvas.style.opacity = smoothstep(cfg.openWin[0] + 0.06, cfg.openWin[1], p).toFixed(4);

    copy.style.opacity = copyT.toFixed(4);
    copy.style.transform = `translate3d(0, ${((1 - copyT) * 12).toFixed(2)}px, 0)`;
    card.classList.toggle('is-interactive', openT > 0.55);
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

function setupScrollTriggers() {
  clearTriggers();

  if (isReduced) {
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
    onScrollSync();
    return;
  }

  window.gsap.registerPlugin(window.ScrollTrigger);

  // scrub: true locks progress 1:1 to native scroll -> ZERO rubber-band lag or stuck reverse!
  if (s2Track) {
    const t2 = window.ScrollTrigger.create({
      trigger: s2Track,
      start: 'top 14%',
      end: 'bottom bottom',
      scrub: true,
      invalidateOnRefresh: true,
      onUpdate: (self) => {
        s2State.p = clamp(self.progress, 0, 1);
        applyScene2State(s2State.p);
      },
      onRefresh: (self) => {
        s2State.p = clamp(self.progress, 0, 1);
        applyScene2State(s2State.p);
      }
    });
    triggers.push(t2);
  }

  if (s3Track && !isMobile) {
    const t3 = window.ScrollTrigger.create({
      trigger: s3Track,
      start: 'top top',
      end: 'bottom bottom',
      scrub: true,
      invalidateOnRefresh: true,
      onUpdate: (self) => {
        s3State.p = clamp(self.progress, 0, 1);
        if (s4State.p <= 0.001) applyScene3Desktop(s3State.p);
      },
      onRefresh: (self) => {
        s3State.p = clamp(self.progress, 0, 1);
        if (s4State.p <= 0.001) applyScene3Desktop(s3State.p);
      }
    });
    triggers.push(t3);
  } else if (s3Track && isMobile) {
    if (s3Heading) {
      triggers.push(window.ScrollTrigger.create({
        trigger: s3Heading,
        start: 'top 90%',
        end: 'top 42%',
        scrub: true,
        invalidateOnRefresh: true,
        onUpdate: (self) => {
          const h = clamp(self.progress, 0, 1);
          s3Heading.style.opacity = h.toFixed(4);
          s3Heading.style.transform = `translate3d(0, ${((1 - h) * 16).toFixed(2)}px, 0)`;
        }
      }));
    }

    s3Items.forEach((item, i) => {
      triggers.push(window.ScrollTrigger.create({
        trigger: item,
        start: 'top 86%',
        end: 'top 28%',
        scrub: true,
        invalidateOnRefresh: true,
        onUpdate: (self) => {
          const p = clamp(self.progress, 0, 1);
          s3CellP[i] = p;
          applyCellVisual(i, p);
        }
      }));
    });

    if (s3Closing) {
      triggers.push(window.ScrollTrigger.create({
        trigger: s3Closing,
        start: 'top 94%',
        end: 'top 64%',
        scrub: true,
        invalidateOnRefresh: true,
        onUpdate: (self) => {
          const c = clamp(self.progress, 0, 1);
          s3Closing.style.opacity = c.toFixed(4);
          s3Closing.style.transform = `translate3d(0, ${((1 - c) * 12).toFixed(2)}px, 0)`;
          s3Closing.classList.toggle('is-interactive', c > 0.3);
        }
      }));
    }
  }

  // Scene 4: desktop dive-and-open sequence; mobile compact reversible card reveal
  if (s4Track && !isMobile) {
    triggers.push(window.ScrollTrigger.create({
      trigger: s4Track,
      start: 'top top',
      end: 'bottom bottom',
      scrub: true,
      invalidateOnRefresh: true,
      onUpdate: (self) => {
        s4State.p = clamp(self.progress, 0, 1);
        if (s5State.p <= 0.001) applyScene4Desktop(s4State.p);
      },
      onRefresh: (self) => {
        s4State.p = clamp(self.progress, 0, 1);
        if (s5State.p <= 0.001) applyScene4Desktop(s4State.p);
      }
    }));
  } else if (s4Track && isMobile) {
    if (s4Heading) {
      triggers.push(window.ScrollTrigger.create({
        trigger: s4Heading,
        start: 'top 92%',
        end: 'top 52%',
        scrub: true,
        invalidateOnRefresh: true,
        onUpdate: (self) => {
          const v = clamp(self.progress, 0, 1);
          s4Heading.style.opacity = v.toFixed(4);
          s4Heading.style.transform = `translate3d(0, ${((1 - v) * 12).toFixed(2)}px, 0)`;
        }
      }));
    }

    s4Entries.forEach(({ media, wrap, frameCanvas, copy }) => {
      triggers.push(window.ScrollTrigger.create({
        trigger: media,
        start: 'top 92%',
        end: 'top 46%',
        scrub: true,
        invalidateOnRefresh: true,
        onUpdate: (self) => {
          const v = clamp(self.progress, 0, 1);
          media.style.opacity = smoothstep(0.0, 0.55, v).toFixed(4);
          const iy = ((1 - v) * 18).toFixed(2);
          const ix = ((1 - v) * 12).toFixed(2);
          const rad = Math.round(18 + (1 - v) * 70);
          wrap.style.clipPath = `inset(${iy}% ${ix}% ${iy}% ${ix}% round ${rad}px)`;
          frameCanvas.style.opacity = smoothstep(0.15, 0.85, v).toFixed(4);
          copy.style.opacity = smoothstep(0.25, 0.95, v).toFixed(4);
          copy.style.transform = `translate3d(0, ${((1 - v) * 10).toFixed(2)}px, 0)`;
        }
      }));
    });
  }

  // Scene 5: ONE GSAP ScrollTrigger timeline for handoff + all 4 story beats (reversible!)
  if (s5Track && !isMobile) {
    triggers.push(window.ScrollTrigger.create({
      trigger: s5Track,
      start: 'top top',
      end: 'bottom bottom',
      scrub: true,
      invalidateOnRefresh: true,
      onUpdate: (self) => {
        s5State.p = clamp(self.progress, 0, 1);
        applyScene5Desktop(s5State.p);
      },
      onRefresh: (self) => {
        s5State.p = clamp(self.progress, 0, 1);
        applyScene5Desktop(s5State.p);
      }
    }));
  } else if (s5Track && isMobile) {
    triggers.push(window.ScrollTrigger.create({
      trigger: s5Track,
      start: 'top 82%',
      end: 'bottom 88%',
      scrub: true,
      invalidateOnRefresh: true,
      onUpdate: (self) => {
        s5State.p = clamp(self.progress, 0, 1);
        applyScene5Beats(s5State.p, false);
      },
      onRefresh: (self) => {
        s5State.p = clamp(self.progress, 0, 1);
        applyScene5Beats(s5State.p, false);
      }
    }));
  }

  // Scene 6: rightward pan gathering 4 Noctiluca cells (desktop sticky; mobile vertical flow)
  if (s6Track && !isMobile) {
    triggers.push(window.ScrollTrigger.create({
      trigger: s6Track,
      start: 'top top',
      end: 'bottom bottom',
      scrub: true,
      invalidateOnRefresh: true,
      onUpdate: (self) => {
        s6State.p = clamp(self.progress, 0, 1);
        applyScene67Desktop(s6State.p, s7State.p);
      },
      onRefresh: (self) => {
        s6State.p = clamp(self.progress, 0, 1);
        applyScene67Desktop(s6State.p, s7State.p);
      }
    }));
  } else if (s6Track && isMobile) {
    triggers.push(window.ScrollTrigger.create({
      trigger: s6Track,
      start: 'top 80%',
      end: 'bottom 20%',
      scrub: true,
      invalidateOnRefresh: true,
      onUpdate: (self) => { s6State.p = clamp(self.progress, 0, 1); },
      onRefresh: (self) => { s6State.p = clamp(self.progress, 0, 1); }
    }));
  }

  // Scene 7: the converged current opens into a sustained founder note.
  if (s7Track && !isMobile) {
    triggers.push(window.ScrollTrigger.create({
      trigger: s7Track,
      start: 'top top',
      end: 'bottom bottom',
      scrub: true,
      invalidateOnRefresh: true,
      onUpdate: (self) => {
        s7State.p = clamp(self.progress, 0, 1);
        applyScene67Desktop(s6State.p, s7State.p);
      },
      onRefresh: (self) => {
        s7State.p = clamp(self.progress, 0, 1);
        applyScene67Desktop(s6State.p, s7State.p);
      }
    }));
  } else if (s7Track && isMobile) {
    triggers.push(window.ScrollTrigger.create({
      trigger: s7Track,
      start: 'top 85%',
      end: 'bottom bottom',
      scrub: true,
      invalidateOnRefresh: true,
      onUpdate: (self) => {
        s7State.p = clamp(self.progress, 0, 1);
      },
      onRefresh: (self) => {
        s7State.p = clamp(self.progress, 0, 1);
      }
    }));
  }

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
    if (id === 'work' && !isMobile) {
      targetY += Math.max(0, s4Track.offsetHeight - window.innerHeight) * 0.84;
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
if (initialAnchor === 'work' || initialAnchor === 'contact' || initialAnchor === 'hr-track') {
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
let lastBodySettled = null;
let lastSurfActive = null;
let s8MobileFrame = 0;
let s8MobileDtAcc = 0;

// Always mirror exact native scroll progress directly -> guarantees Scene 2 never gets stuck on fast reverse!
function onScrollSync() {
  const hp = getHeroProgress();
  updateHeroScenes(hp);

  if (!isReduced) {
    const exact2 = getScene2ProgressExact();
    if (Math.abs(exact2 - s2State.p) > 0.0005 || exact2 === 0 || exact2 === 1) {
      s2State.p = exact2;
      applyScene2State(exact2);
    }
    if (!isMobile) {
      const exact3 = getScene3ProgressExact();
      const exact4 = getScene4ProgressExact();
      const exact5 = getScene5ProgressExact();
      s3State.p = exact3;
      s4State.p = exact4;
      s5State.p = exact5;
      if (exact4 <= 0.001) applyScene3Desktop(exact3);
      if (exact5 <= 0.001) applyScene4Desktop(exact4);
      applyScene5Desktop(exact5);
    } else {
      const exact5 = getScene5ProgressExact();
      s5State.p = exact5;
      applyScene5Beats(exact5, false);
    }
    const exact6 = getScene6ProgressExact();
    const exact7 = getScene7ProgressExact();
    s6State.p = exact6;
    s7State.p = exact7;
    if (!isMobile) applyScene67Desktop(exact6, exact7);
  }

  if (header) {
    const deep = hp > 0.78 || s2State.p > 0.02 || s3State.p > 0.01 || s4State.p > 0.01 || s5State.p > 0.01 || s6State.p > 0.01;
    const contactTop = contactTrack ? contactTrack.getBoundingClientRect().top : window.innerHeight * 2;
    const mobileContact = Boolean(contactTrack && contactTop < window.innerHeight * 0.82);
    const contactMode = isMobile ? mobileContact : (s7State.p >= 0.80 || mobileContact);
    const wantDeep = deep && !contactMode;
    const wantContact = contactMode || dawnState.p > 0.01;
    const wantDawn = dawnState.p > 0.01;
    const wantScrolled = contactMode && contactTop < -12 && dawnState.p <= 0.01;
    if (wantDeep !== lastHdrDeep) { header.classList.toggle('is-submerged', wantDeep); lastHdrDeep = wantDeep; }
    if (wantContact !== lastHdrContact) { header.classList.toggle('is-contact', wantContact); lastHdrContact = wantContact; }
    if (wantDawn !== lastHdrDawn) { header.classList.toggle('is-dawn', wantDawn); lastHdrDawn = wantDawn; }
    if (wantScrolled !== lastHdrScrolled) { header.classList.toggle('is-contact-scrolled', wantScrolled); lastHdrScrolled = wantScrolled; }
    if (s7Track && isMobile) {
      const mOut = contactTop < window.innerHeight * 0.60
        ? clamp((contactTop - window.innerHeight * 0.14) / Math.max(1, window.innerHeight * 0.46), 0, 1)
        : 1;
      const nextOp = mOut < 0.999 ? mOut.toFixed(4) : '';
      if (s7Track.style.opacity !== nextOp) s7Track.style.opacity = nextOp;
    }
    const settled8 = Boolean(
      contactTrack && (contactTop <= window.innerHeight * 0.25 || (!isMobile && s7State.p >= 0.96) || dawnState.p > 0.01)
    );
    const wantSettled = !isReduced && settled8;
    if (wantSettled !== lastBodySettled) {
      document.body.classList.toggle('is-scene8-settled', wantSettled);
      lastBodySettled = wantSettled;
    }
  }
}

window.addEventListener('resize', handleResize, { passive: true });
window.addEventListener('scroll', onScrollSync, { passive: true });

function stopLoop() {
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }
}

function startLoop() {
  if (rafId || document.hidden || isReduced) return;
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
    stopLoop();
    clearTriggers();
    document.body.classList.remove('has-particles');
    document.body.classList.remove('is-scene8-settled');
    if (stage) stage.classList.remove('is-surface-active');
    updateHeroScenes(0.5);
    applyScene2State(0);
    resetScene3Inline();
    resetScene4Inline();
    resetScene5Inline();
    resetScene67Inline();
    paintWorkFrames();
    renderStaticCells();
    if (fbGlow) fbGlow.style.opacity = '1';
    onScrollSync();
  } else {
    document.body.classList.remove('no-webgl');
    document.body.classList.toggle('has-particles', Boolean(particles));
    updateHeroScenes(smoothedP);
    setupScrollTriggers();
    onScrollSync();
    startLoop();
  }
});

function frame(now) {
  if (document.hidden || isReduced) {
    rafId = 0;
    return;
  }

  const rawFrameSec = Math.max(0, (now - prevTime) * 0.001);
  const dt = Math.min(0.05, rawFrameSec);
  const wallDt = Math.min(0.25, rawFrameSec);
  prevTime = now;
  const elapsed = (now - startTime) * 0.001;

  if (dawnAnim.active) {
    dawnAnim.elapsed += dawnAnim.elapsed === 0 ? 0.016 : wallDt;
    const rawT = clamp(dawnAnim.elapsed / dawnAnim.dur, 0, 1);
    dawnState.p = Math.max(0.02, smoothstep(0.14, 0.90, rawT));
    if (rawT >= 0.16 && contactForm && !contactForm.hidden) {
      contactForm.hidden = true;
      contactForm.classList.remove('is-dawn-leaving');
    }
    if (rawT >= 0.48 && dawnNote && dawnNote.classList.contains('is-entering')) {
      dawnNote.classList.remove('is-entering');
    }
    if (rawT >= 1) {
      dawnAnim.active = false;
      dawnAnim.settled = true;
      dawnState.p = 1;
    }
  }

  let reversePlunge = 0;
  if (reverseDiveAnim.active) {
    reverseDiveAnim.elapsed += reverseDiveAnim.elapsed === 0 ? 0.016 : wallDt;
    const rt = clamp(reverseDiveAnim.elapsed / reverseDiveAnim.dur, 0, 1);
    const re = rt < 0.5 ? 4 * rt * rt * rt : 1 - Math.pow(-2 * rt + 2, 3) / 2;
    const nextY = reverseDiveAnim.startY * (1 - re);
    window.scrollTo(0, nextY);
    onScrollSync();
    dawnState.p = Math.max(0, 1 - smoothstep(0.0, 0.56, rt));
    reversePlunge = Math.sin(clamp(rt * 1.08, 0, 1) * Math.PI);
    if (rt >= 1) {
      reverseDiveAnim.active = false;
      document.documentElement.style.scrollBehavior = '';
      if (onResetContact) onResetContact();
      else dawnState.p = 0;
    }
  }

  const targetP = getHeroProgress();
  smoothedP += (targetP - smoothedP) * (1 - Math.exp(-dt * 12.0));
  // Tight 24/s follow -> instant, zero-lag reverse feel without losing silky subpixel interpolation
  smoothedS2 += (s2State.p - smoothedS2) * (1 - Math.exp(-dt * 24.0));
  smoothedS3 += (s3State.p - smoothedS3) * (1 - Math.exp(-dt * 24.0));
  smoothedS4 += (s4State.p - smoothedS4) * (1 - Math.exp(-dt * 22.0));
  smoothedS5 += (s5State.p - smoothedS5) * (1 - Math.exp(-dt * 24.0));
  smoothedS6 += (s6State.p - smoothedS6) * (1 - Math.exp(-dt * 22.0));
  smoothedS7 += (s7State.p - smoothedS7) * (1 - Math.exp(-dt * 18.0));
  // Scrolling out of Scene 7 rises smoothly through lightening water to the quiet pre-dawn surface;
  // full sunrise (dawnProgress) waits strictly for confirmed form submission.
  const contactTop = contactTrack ? contactTrack.getBoundingClientRect().top : window.innerHeight * 2;
  const s7EndRise = isMobile ? 0 : smoothstep(0.82, 1.00, smoothedS7) * 0.38;
  const contactEnter = contactTrack
    ? (isMobile
        ? clamp((window.innerHeight * 0.96 - contactTop) / Math.max(1, window.innerHeight * 0.70), 0, 1)
        : clamp((window.innerHeight - contactTop) / Math.max(1, window.innerHeight * 0.68), 0, 1))
    : 0;
  const preDawnProgress = isMobile
    ? contactEnter
    : clamp(s7EndRise + (1 - s7EndRise) * contactEnter, 0, 1);
  horizonWarmState.p += (horizonWarmState.target - horizonWarmState.p) * (1 - Math.exp(-dt * 4.5));
  const dawnProgress = dawnState.p;
  const surfProgress = Math.max(preDawnProgress, dawnProgress);

  parallaxX += (rawPX - parallaxX) * (1 - Math.exp(-dt * 4));
  parallaxY += (rawPY - parallaxY) * (1 - Math.exp(-dt * 4));

  let st = null;
  const heroVisible = ((targetP < 0.99 || smoothedP < 0.999) && (s2State.p < 0.14 || smoothedS2 < 0.14)) || surfProgress > 0.005;
  const wantSurfActive = surfProgress > 0.002;
  const wantFrameSettled = preDawnProgress >= 0.76 || dawnProgress > 0.01;
  const keepDeepWater = 1 - smoothstep(0.02, 0.72, surfProgress);
  const nextS2Op = (smoothstep(0.00, 0.12, s2State.p) * keepDeepWater).toFixed(4);
  const nextS4Op = (smoothstep(0.00, 0.34, s4State.p) * keepDeepWater).toFixed(4);
  const nextS7RiseOp = ocean ? '0' : (surfProgress * 0.94).toFixed(4);
  if (ocean && heroVisible) {
    st = ocean.render({
      dt,
      time: elapsed,
      progress: smoothedP,
      parallaxX,
      parallaxY,
      mobileFlag: isMobile,
      dawn: dawnProgress,
      preDawn: preDawnProgress,
      horizonWarm: horizonWarmState.p,
      sunStyle: dawnState.sunStyle
    });
  } else if (fbGlow && !ocean) {
    fbGlow.style.opacity = smoothstep(0.08, 0.72, smoothedP).toFixed(4);
  }

  if (particles) {
    syncParticleAnchors();
    const underwater = clamp(Math.max(smoothstep(0.76, 0.98, smoothedP), smoothstep(0.0, 0.14, smoothedS2)), 0, 1);
    const r3Top = s3Track ? s3Track.getBoundingClientRect().top : window.innerHeight;
    const mobileS2Fade = isMobile ? clamp(r3Top / Math.max(1, window.innerHeight * 0.45), 0, 1) : 1;
    // Instant spark restore when reversing past Scene 3 into Scene 2!
    const s2Active = smoothstep(0.00, 0.06, smoothedS2) * (isMobile ? mobileS2Fade : (1 - smoothstep(0.00, 0.03, smoothedS3)));
    const s2Converge = smoothstep(0.84, 0.96, smoothedS2);
    const s3Gather = !isMobile && smoothedS3 > 0.005 && smoothedS3 < 0.74 && smoothedS4 < 0.03
      ? { active: 1, progress: smoothedS3, targets: getS3Targets() }
      : null;

    const s4DiveActive = !isMobile && smoothedS4 > 0.01 && smoothedS4 < 0.68
      ? Math.sin(clamp(smoothedS4 / 0.68, 0, 1) * Math.PI)
      : 0;
    const s4Dive = s4DiveActive > 0.01 ? { active: s4DiveActive, cells: s4DiveCells } : null;

    let s5Current = null;
    if (s5Track && s5Anchors.every(Boolean) && (smoothedS5 > 0.002 || (isMobile && s5Track.getBoundingClientRect().top < window.innerHeight * 1.15))) {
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
        const active = isMobile
          ? clamp((vh * 1.05 - s5r.top) / Math.max(1, vh * 0.28), 0, 1) * clamp(s5r.bottom / Math.max(1, vh * 0.35), 0, 1)
          : smoothstep(0.001, 0.05, smoothedS5) * (1 - smoothstep(0.01, 0.14, smoothedS6));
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
    if (s6Track && (isMobile ? smoothedS7 < 0.44 : (smoothedS6 > 0.002 && smoothedS7 < 0.09))) {
      const s6r = s6Track.getBoundingClientRect();
      const vh = window.innerHeight;
      if (s6r.top < vh * 1.15 && s6r.bottom > -vh * 0.15) {
        const mobileSlots = isMobile
          ? s6Slots.map((el) => {
              if (!el) return { x: 72, y: vh * 0.5 };
              const r = el.getBoundingClientRect();
              return { x: r.left + r.width * 0.5, y: r.top + r.height * 0.5 };
            })
          : null;
        const active = isMobile
          ? clamp((vh * 1.05 - s6r.top) / Math.max(1, vh * 0.28), 0, 1) * clamp(s6r.bottom / Math.max(1, vh * 0.25), 0, 1) * (1 - smoothstep(0.18, 0.42, smoothedS7))
          : smoothstep(0.002, 0.06, smoothedS6) * (1 - smoothstep(0.00, 0.06, smoothedS7));
        s6Journey = {
          active,
          progress: smoothedS6,
          vertical: isMobile,
          mobileSlots,
          focusIdx: getS6FocusIndex(smoothedS6),
          compTarget: compCenter
        };
      }
    }

    const s7ContactMask = contactTrack
      ? clamp((contactTop - window.innerHeight * 0.56) / Math.max(1, window.innerHeight * 0.44), 0, 1)
      : 1;
    let s7Maker = null;
    if (s7Track && s7ContactMask > 0.005 && (isMobile || smoothedS7 > 0.002)) {
      const s7r = s7Track.getBoundingClientRect();
      const vh = window.innerHeight;
      if (s7r.top < vh * 1.15 && s7r.bottom > -vh * 0.15) {
        const active = (isMobile
          ? clamp((vh * 1.02 - s7r.top) / Math.max(1, vh * 0.25), 0, 1)
          : smoothstep(0.001, 0.04, smoothedS7)) * s7ContactMask;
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
      ? (projH ? clamp(projH.y, 0.12, 0.52) : lerp(isMobile ? 0.175 : 0.175, 0.45, dawnProgress))
      : 0;
    const surfaceLife = smoothstep(0.45, 0.92, preDawnProgress) * (1 - smoothstep(0.05, 0.75, dawnProgress));

    let dawnCellRise = null;
    let dawnLightkeeper = null;
    if (st && st.vp && (dawnAnim.active || dawnProgress > 0.08)) {
      const sunPt = projectWorldPoint(
        st.vp,
        st.cam.eye[0] + DAWN_SUN_DIR[0] * 900,
        st.cam.eye[1] + DAWN_SUN_DIR[1] * 900,
        st.cam.eye[2] + DAWN_SUN_DIR[2] * 900,
        window.innerWidth,
        window.innerHeight
      );
      if (dawnAnim.active && sunPt) {
        const rawT = clamp(dawnAnim.elapsed / dawnAnim.dur, 0, 1);
        dawnCellRise = {
          t: clamp(dawnAnim.elapsed / (dawnAnim.dur * 0.90), 0, 1),
          startX: dawnAnim.startX,
          startY: dawnAnim.startY,
          endX: sunPt.x,
          endY: sunPt.y,
          radius: dawnAnim.startR,
          style: dawnState.sunStyle,
          vis: 1 - smoothstep(0.84, 1.0, rawT)
        };
      }
      if (dawnProgress > 0.25 && !reverseDiveAnim.active) {
        const basePt = projectWorldPoint(st.vp, DAWN_STACK_FOOT[0], DAWN_STACK_FOOT[1], DAWN_STACK_FOOT[2], window.innerWidth, window.innerHeight);
        const topPt = projectWorldPoint(st.vp, DAWN_STACK_TOP[0], DAWN_STACK_TOP[1], DAWN_STACK_TOP[2], window.innerWidth, window.innerHeight);
        if (basePt && topPt) {
          dawnLightkeeper = {
            baseX: basePt.x,
            baseY: basePt.y,
            topY: topPt.y,
            sunX: sunPt ? sunPt.x : window.innerWidth * 0.56,
            vis: smoothstep(0.28, 0.78, dawnProgress)
          };
        }
      }
    }

    particles.updateAndDraw({
      dt,
      time: elapsed,
      progress: smoothedP,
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
      dawnCellRise,
      dawnLightkeeper,
      reversePlunge
    });
  }

  let nextPartOp = null;
  if (particleCanvas && contactTrack) {
    const contactIn = contactTop < window.innerHeight && contactTrack.getBoundingClientRect().bottom > 0
      ? clamp((window.innerHeight - contactTop) / Math.max(1, window.innerHeight * 0.72), 0, 1)
      : 0;
    const hideDim = (dawnAnim.active || dawnProgress > 0.05 || reverseDiveAnim.active) ? 1 : 0;
    nextPartOp = (!hideDim && contactIn > 0.001) ? (1 - 0.14 * contactIn).toFixed(3) : '';
  }

  // Batched DOM writes AFTER all getBoundingClientRect() reads to prevent forced synchronous layout
  if (stage && wantSurfActive !== lastSurfActive) { stage.classList.toggle('is-surface-active', wantSurfActive); lastSurfActive = wantSurfActive; }
  if (wantFrameSettled !== lastBodySettled) { document.body.classList.toggle('is-scene8-settled', wantFrameSettled); lastBodySettled = wantFrameSettled; }
  if (s2Depth && s2Depth.style.opacity !== nextS2Op) s2Depth.style.opacity = nextS2Op;
  if (s4DeepWater && s4DeepWater.style.opacity !== nextS4Op) s4DeepWater.style.opacity = nextS4Op;
  if (s7DawnRise && s7DawnRise.style.opacity !== nextS7RiseOp) s7DawnRise.style.opacity = nextS7RiseOp;
  if (nextPartOp !== null && particleCanvas.style.opacity !== nextPartOp) particleCanvas.style.opacity = nextPartOp;

  // Render Scene 3 living cells through Scene 3 AND while diving into Scene 4
  if (s3Track) {
    const r3 = s3Track.getBoundingClientRect();
    const vh = window.innerHeight;
    const nearS3 = isMobile
      ? (r3.top < vh * 1.25 && r3.bottom > -vh * 0.25)
      : ((smoothedS3 > 0.005 || s2State.p > 0.90) && smoothedS4 < 0.62);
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

  // Render Scene 8 Q3 living Noctiluca choice cells only while form is visible (30Hz cadence on mobile)
  if (contactTrack && surfProgress > 0.25 && (!contactForm || !contactForm.hidden)) {
    s8MobileFrame += 1;
    s8MobileDtAcc += dt;
    if (!isMobile || s8MobileFrame % 2 === 1) {
      const cellDt = isMobile ? s8MobileDtAcc : dt;
      s8MobileDtAcc = 0;
      for (let i = 0; i < s8Cells.length; i++) {
        if (s8Cells[i]) {
          const isPicked = Boolean(s8InterestRadios[i]?.checked);
          s8Cells[i].render({
            dt: cellDt,
            time: elapsed,
            reduced: false,
            freezePulse: isPicked ? 0.24 + 0.04 * Math.sin(elapsed * 2.1) : null
          });
        }
      }
    }
  }

  // Gentle independent floating for the three settled Scene 4 cell-windows on desktop
  if (!isMobile && smoothedS4 > 0.55 && smoothedS5 < 0.22) {
    const floatAmt = smoothstep(0.55, 0.80, smoothedS4);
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
    particles = createParticleLayer(particleCanvas, { isMobile });
    if (particles) document.body.classList.add('has-particles');
    try {
      ocean = createHeroOcean(canvas, { isMobile, initialVariant: active });
      const fb = stage.querySelector('.hr-fallback');
      if (fb) fb.style.opacity = '0';
    } catch (err) {
      console.warn('Noctiluca Labs hero: WebGL unavailable.', err);
      document.body.classList.add('no-webgl');
    }
    handleResize();
    setupScrollTriggers();
    onScrollSync();
    startTime = prevTime = performance.now();
    startLoop();
  } else {
    applyScene2State(0);
    resetScene3Inline();
    resetScene4Inline();
    resetScene5Inline();
    resetScene67Inline();
    renderStaticCells();
    if (fbGlow) fbGlow.style.opacity = '1';
    onScrollSync();
  }
}

init();
window.addEventListener('pagehide', stopLoop);
