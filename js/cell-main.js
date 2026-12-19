// Standalone /cell test harness — shows both 420px and 120px specimens idle and lit.
// Hover or tap any specimen to send a live travelling light pulse from the core outward.
// Pauses on visibilitychange; completely still under prefers-reduced-motion.

import { createNoctilucaCell } from './noctiluca-cell.js';

const specimens = [
  {
    cell: createNoctilucaCell(document.getElementById('cell-lg-idle'), { size: 420, seed: 29, sulcusAngle: -0.56 }),
    btn: document.getElementById('cell-lg-idle-btn'),
    freezePulse: null
  },
  {
    cell: createNoctilucaCell(document.getElementById('cell-lg-lit'), { size: 420, seed: 29, sulcusAngle: -0.56 }),
    btn: document.getElementById('cell-lg-lit-btn'),
    freezePulse: 0.36
  },
  {
    cell: createNoctilucaCell(document.getElementById('cell-sm-idle'), { size: 120, seed: 29, sulcusAngle: -0.56 }),
    btn: document.getElementById('cell-sm-idle-btn'),
    freezePulse: null
  },
  {
    cell: createNoctilucaCell(document.getElementById('cell-sm-lit'), { size: 120, seed: 29, sulcusAngle: -0.56 }),
    btn: document.getElementById('cell-sm-lit-btn'),
    freezePulse: 0.36
  }
];

const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
let isReduced = reducedQuery.matches;

specimens.forEach(({ btn, cell }) => {
  if (!btn || !cell) return;
  const trigger = () => {
    if (isReduced) return;
    cell.triggerPulse(1.0);
  };
  btn.addEventListener('pointerenter', trigger, { passive: true });
  btn.addEventListener('click', trigger);
});

let rafId = 0;
let startTime = performance.now();
let prevTime = startTime;

function renderStatic() {
  specimens.forEach(({ cell, freezePulse }) => {
    if (cell) cell.render({ dt: 0, time: 0, reduced: true, freezePulse });
  });
}

function frame(now) {
  if (document.hidden || isReduced) {
    rafId = 0;
    return;
  }
  const dt = Math.min(0.05, (now - prevTime) * 0.001);
  prevTime = now;
  const elapsed = (now - startTime) * 0.001;

  specimens.forEach(({ cell, freezePulse }) => {
    if (cell) cell.render({ dt, time: elapsed, reduced: false, freezePulse });
  });

  rafId = requestAnimationFrame(frame);
}

function startLoop() {
  if (rafId || document.hidden || isReduced) return;
  prevTime = performance.now();
  rafId = requestAnimationFrame(frame);
}

function stopLoop() {
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopLoop();
  else startLoop();
});

reducedQuery.addEventListener('change', (e) => {
  isReduced = e.matches;
  if (isReduced) {
    stopLoop();
    renderStatic();
  } else {
    startLoop();
  }
});

window.addEventListener('pagehide', stopLoop);

if (isReduced) {
  renderStatic();
} else {
  startLoop();
}
