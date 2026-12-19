// Settled Scene 4 still layout preview (/work-still)
// Renders Lumina (left), Tavero (middle, slightly larger), Cozy Moments (right) on desktop;
// stacked compactly Tavero -> Lumina -> Cozy or reading order? Wait: order keeps Tavero prominent!

import { WORK_PROJECTS } from './work-config.js';
import { renderCellWindow } from './cell-window.js';

const grid = document.getElementById('ws-grid');

// Map each project to its distinct Noctiluca cell-window identity:
// Desktop triad: Lumina (left, top-left core), Tavero (middle, larger, top-right core), Cozy (right, bottom-right core)
const DESKTOP_LAYOUT = [
  { id: 'lumina-studio', corner: 'top-left',     seed: 101, tailScale: 0.92 },
  { id: 'tavero',        corner: 'top-right',    seed: 217, tailScale: 1.05 },
  { id: 'cozy-moments',  corner: 'bottom-right', seed: 353, tailScale: 0.88 }
];

const MOBILE_LAYOUT = [
  { id: 'tavero',        corner: 'top-right',    seed: 217, tailScale: 0.95 },
  { id: 'lumina-studio', corner: 'top-left',     seed: 101, tailScale: 0.85 },
  { id: 'cozy-moments',  corner: 'bottom-right', seed: 353, tailScale: 0.82 }
];

let renderedEntries = [];

function buildGrid() {
  if (!grid) return;
  const isMobile = window.innerWidth < 768;
  const order = isMobile ? MOBILE_LAYOUT : DESKTOP_LAYOUT;
  grid.innerHTML = '';
  renderedEntries = [];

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
    grid.appendChild(card);

    renderedEntries.push({ wrap, frameCanvas, cfg, isMobile });
  });

  paintFrames();
}

function paintFrames() {
  const isMobile = window.innerWidth < 768;
  const radius = isMobile ? 18 : 22;
  const pad = isMobile ? 32 : 46;

  renderedEntries.forEach(({ wrap, frameCanvas, cfg }) => {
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

let lastMobile = window.innerWidth < 768;
let resizeTimer = 0;

window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    const nowMobile = window.innerWidth < 768;
    if (nowMobile !== lastMobile) {
      lastMobile = nowMobile;
      buildGrid();
    } else {
      paintFrames();
    }
  }, 80);
});

if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(() => requestAnimationFrame(paintFrames));
}

buildGrid();
requestAnimationFrame(paintFrames);
