// Noctiluca Labs — Single Shared 2D Particle Layer (Scenes 1–8 foundation)
// Reused across the hero ocean surface, underwater dive, cursor/tap wake trail,
// calm pelagic plankton, and Scene 2's four scattered drift sparks.
// Zero extra WebGL contexts.

import {
  clamp,
  cliffCoastX,
  projectWorldPoint,
  sampleWaveHeight,
  smoothstep,
  surgeCoordinate
} from './camera-math.js';
import { LK_LANDMARKS, LK_POINTS } from './lightkeeper-points.js';

export function createParticleLayer(canvas, { isMobile }) {
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return null;

  // Lazy-loaded Version 2 Lightkeeper artwork & black-matte alpha keying (ZERO extra DOM <canvas>)
  let lkImg = null;
  let lkReady = false;
  let lkLoading = false;
  const lkKeyedCanvas = document.createElement('canvas');
  const lkKeyedCtx = lkKeyedCanvas.getContext('2d');
  const lkMaskCanvas = document.createElement('canvas');
  const lkMaskCtx = lkMaskCanvas.getContext('2d');
  const lkPts = (isMobile ? LK_POINTS.slice(0, 880) : LK_POINTS).map(([nx, ny, lum, warm], idx) => {
    const h = Math.sin(idx * 12.9898 + nx * 78.233) * 43758.5453;
    const r0 = h - Math.floor(h);
    const h2 = Math.sin(idx * 93.989 + ny * 37.719) * 24634.6345;
    const r1 = h2 - Math.floor(h2);
    return {
      nx,
      ny,
      lum,
      warm,
      phase: r0 * Math.PI * 2,
      freq: 0.65 + r1 * 0.35, // ~6.3–9.6s idle loop
      jitter: (r0 - 0.5) * 0.10,
      exitX: (r1 - 0.5) * 0.28,
      exitY: 0.14 + r0 * 0.28,
      windEdge: nx < 0.44 && ny > 0.24 && ny < 0.84
    };
  });
  const lkAmbient = Array.from({ length: isMobile ? 28 : 56 }, (_, i) => {
    const a = Math.sin((i + 1) * 41.31) * 43758.5453;
    const b = Math.sin((i + 1) * 19.73) * 28411.2131;
    const c = Math.sin((i + 1) * 73.17) * 19531.7113;
    const rA = a - Math.floor(a);
    const rB = b - Math.floor(b);
    const rC = c - Math.floor(c);
    return {
      x: rA,
      y: rB,
      size: 0.9 + rC * 2.1,
      speed: 0.012 + rA * 0.020,
      phase: rB * Math.PI * 2,
      warm: rC > 0.72,
      alpha: 0.22 + rC * 0.44
    };
  });
  function createLkSprite(innerRGB, midRGB, size) {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const g = c.getContext('2d');
    const half = size * 0.5;
    const gr = g.createRadialGradient(half, half, 0, half, half, half);
    gr.addColorStop(0.0, `rgba(${innerRGB}, 1)`);
    gr.addColorStop(0.22, `rgba(${midRGB}, 0.68)`);
    gr.addColorStop(0.52, `rgba(${midRGB}, 0.16)`);
    gr.addColorStop(1.0, `rgba(${midRGB}, 0)`);
    g.fillStyle = gr;
    g.fillRect(0, 0, size, size);
    return c;
  }
  const lkSpriteCyan = createLkSprite('224, 248, 255', '64, 208, 255', 24);
  const lkSpritePin = createLkSprite('255, 255, 255', '178, 234, 255', 20);
  const lkSpriteWarm = createLkSprite('255, 242, 214', '255, 184, 119', 24);

  function ensureLkImage() {
    if (lkLoading || lkReady) return;
    lkLoading = true;
    lkImg = new Image();
    lkImg.decoding = 'async';
    lkImg.onload = () => {
      const w = lkImg.naturalWidth;
      const h = lkImg.naturalHeight;
      lkKeyedCanvas.width = w;
      lkKeyedCanvas.height = h;
      lkMaskCanvas.width = w;
      lkMaskCanvas.height = h;
      if (lkKeyedCtx) {
        lkKeyedCtx.drawImage(lkImg, 0, 0);
        const imgData = lkKeyedCtx.getImageData(0, 0, w, h);
        const d = imgData.data;
        const floor = 26; // Measured #020812 outer dark floor <= 24 -> keyed to pure transparent!
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i];
          const g = d[i + 1];
          const b = d[i + 2];
          const mx = r > g ? (r > b ? r : b) : (g > b ? g : b);
          if (mx <= floor) {
            d[i] = 0;
            d[i + 1] = 0;
            d[i + 2] = 0;
            d[i + 3] = 0;
          } else {
            const aNorm = Math.min(1, Math.pow((mx - floor) / (255 - floor), 0.78));
            const invA = aNorm > 0.025 ? 1 / aNorm : 0;
            d[i] = Math.min(255, Math.round(Math.max(0, r - floor * 0.55) * invA));
            d[i + 1] = Math.min(255, Math.round(Math.max(0, g - floor * 0.80) * invA));
            d[i + 2] = Math.min(255, Math.round(Math.max(0, b - floor * 0.88) * invA));
            d[i + 3] = Math.round(aNorm * 255);
          }
        }
        lkKeyedCtx.putImageData(imgData, 0, 0);

        // Smooth elliptical radial feather so outer scatter never forms a straight clip boundary
        lkKeyedCtx.save();
        lkKeyedCtx.globalCompositeOperation = 'destination-in';
        lkKeyedCtx.translate(w * 0.5, h * 0.5);
        lkKeyedCtx.scale(1.0, h / Math.max(1, w));
        const edgeGrad = lkKeyedCtx.createRadialGradient(0, 0, w * 0.30, 0, 0, w * 0.495);
        edgeGrad.addColorStop(0.0, 'rgba(0,0,0,1)');
        edgeGrad.addColorStop(0.68, 'rgba(0,0,0,0.88)');
        edgeGrad.addColorStop(1.0, 'rgba(0,0,0,0)');
        lkKeyedCtx.fillStyle = edgeGrad;
        lkKeyedCtx.beginPath();
        lkKeyedCtx.arc(0, 0, w * 0.5, 0, Math.PI * 2);
        lkKeyedCtx.fill();
        lkKeyedCtx.restore();
      }
      lkReady = true;
    };
    lkImg.src = './assets/lightkeeper-v2.jpg';
  }

  let width = 1;
  let height = 1;
  let dpr = 1;

  const maxSpray = isMobile ? 75 : 155;
  const maxWake = isMobile ? 50 : 115;
  const maxDive = isMobile ? 42 : 88;
  const maxTrail = isMobile ? 36 : 80;
  const maxFlecks = isMobile ? 28 : 60;

  const spray = [];
  const wake = [];
  const divePlankton = [];
  const trail = [];
  const flecks = [];
  const sparkState = [
    { x: 0.12, y: 0.36, baseX: 0.12, baseY: 0.36, energy: 0, hover: 0, phase: 0.4, lastBurst: 0 },
    { x: 0.54, y: 0.48, baseX: 0.54, baseY: 0.48, energy: 0, hover: 0, phase: 1.9, lastBurst: 0 },
    { x: 0.19, y: 0.64, baseX: 0.19, baseY: 0.64, energy: 0, hover: 0, phase: 3.3, lastBurst: 0 },
    { x: 0.51, y: 0.77, baseX: 0.51, baseY: 0.77, energy: 0, hover: 0, phase: 4.8, lastBurst: 0 }
  ];

  let calmRects = [];

  for (let i = 0; i < maxDive; i++) {
    divePlankton.push({
      x: Math.random(),
      y: Math.random(),
      size: 0.65 + Math.random() * 1.9,
      speed: 0.025 + Math.random() * 0.095,
      drift: 0.008 + Math.random() * 0.016,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.18 + Math.random() * 0.58
    });
  }

  const fractHash = (idx, a, b) => {
    const s = Math.sin(idx * a + b) * 43758.5453123;
    return s - Math.floor(s);
  };

  // Pre-Dawn surface Noctiluca life: sparse drifting cyan motes & slow tiny sparkles denser near horizon
  const seaMotes = Array.from({ length: isMobile ? 42 : 76 }, (_, i) => {
    const h1 = fractHash(i + 1, 31.7, 91.3);
    const h2 = fractHash(i + 1, 73.1, 19.9);
    const h3 = fractHash(i + 1, 47.9, 53.3);
    return {
      x: h1,
      yBias: Math.pow(h2, 1.95),
      size: 0.75 + h3 * 1.15,
      driftSpeed: 0.0038 + h3 * 0.0068,
      phase: h1 * Math.PI * 2,
      alpha: 0.15 + h3 * 0.24,
      sway: 0.005 + h2 * 0.011
    };
  });

  const seaSparkles = Array.from({ length: isMobile ? 16 : 30 }, (_, i) => {
    const h1 = fractHash(i + 101, 17.3, 83.1);
    const h2 = fractHash(i + 101, 61.9, 29.7);
    const h3 = fractHash(i + 101, 89.3, 41.1);
    return {
      x: h1,
      yBias: Math.pow(h2, 2.35) * 0.72,
      size: 0.85 + h3 * 0.72,
      phase: h1 * Math.PI * 2,
      freq: 0.48 + h2 * 0.52,
      alpha: 0.24 + h3 * 0.34
    };
  });

  function resize(rectW, rectH) {
    width = Math.max(1, Math.round(rectW));
    height = Math.max(1, Math.round(rectH));
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function setCalmRects(rects) {
    calmRects = Array.isArray(rects) ? rects : [];
  }

  function calmAttenuation(sx, sy) {
    if (!calmRects.length) return 1;
    let m = 1;
    for (let i = 0; i < calmRects.length; i++) {
      const r = calmRects[i];
      if (!r || r.w <= 0 || r.h <= 0) continue;
      const pad = 28;
      if (sx >= r.x - pad && sx <= r.x + r.w + pad && sy >= r.y - pad && sy <= r.y + r.h + pad) {
        const dx = Math.max(r.x - sx, 0, sx - (r.x + r.w));
        const dy = Math.max(r.y - sy, 0, sy - (r.y + r.h));
        const edge = clamp(Math.hypot(dx, dy) / pad, 0, 1);
        m = Math.min(m, 0.24 + 0.76 * edge);
      }
    }
    return m;
  }

  function spawnCrestSpray(time, progress, surgeFront) {
    let wx;
    let wz;
    let isSurge = false;

    if (progress > 0.03 && Math.random() < 0.52) {
      const along = (Math.random() - 0.5) * 1.0;
      wz = -98 + Math.random() * 114;
      const curve = Math.sin(wz * 0.045) * 6.5 + Math.sin(wz * 0.11 - 0.8) * 2.8;
      wx = (surgeFront - curve - 0.73 * wz) / 0.68 + along * 5.0;
      const shore = cliffCoastX(wz);
      if (wx > shore - 1.5 || wx < -85) return;
      isSurge = true;
    } else {
      wz = -105 + Math.random() * 125;
      const shore = cliffCoastX(wz);
      wx = shore - (1.5 + Math.pow(Math.random(), 1.35) * 44.0);
    }

    const w = sampleWaveHeight(wx, wz, time, progress);
    const shoreDist = Math.max(0, cliffCoastX(wz) - wx);
    if (!isSurge && w.crest < 0.12 && shoreDist > 6.5) return;

    const sCoord = surgeCoordinate(wx, wz);
    const luminous = isSurge || (progress > 0.04 && sCoord < surgeFront + 6.0);

    spray.push({
      x: w.x,
      y: w.y + 0.15 + Math.random() * 0.35,
      z: w.z,
      vx: (Math.random() - 0.35) * (isSurge ? 4.2 : 2.4) + 1.1,
      vy: (isSurge ? 2.4 : 1.1) + Math.random() * (isSurge ? 3.2 : 1.8),
      vz: (Math.random() - 0.28) * (isSurge ? 3.8 : 2.0) + 1.0,
      life: 0,
      maxLife: 0.75 + Math.random() * 1.15,
      size: isSurge ? 1.4 + Math.random() * 2.4 : 0.9 + Math.random() * 1.8,
      luminous,
      alpha: luminous ? 0.55 + Math.random() * 0.4 : 0.18 + Math.random() * 0.22
    });
  }

  function addWakeWorld(hitPos, countScale = 1) {
    if (!hitPos) return;
    const count = Math.min(isMobile ? 2 : 4, Math.max(1, Math.round(countScale * 2)));
    for (let i = 0; i < count; i++) {
      if (wake.length >= maxWake) wake.shift();
      wake.push({
        x: hitPos[0] + (Math.random() - 0.5) * 1.4,
        y: 0.4 + Math.random() * 0.4,
        z: hitPos[2] + (Math.random() - 0.5) * 1.4,
        vx: (Math.random() - 0.5) * 2.2,
        vy: 0.7 + Math.random() * 1.6,
        vz: (Math.random() - 0.5) * 2.2,
        life: 0,
        maxLife: 0.7 + Math.random() * 0.95,
        size: 1.2 + Math.random() * 2.0,
        alpha: 0.65 + Math.random() * 0.35
      });
    }
  }

  // Screen-space water wake trail for underwater scenes (mouse drag / touch tap)
  function addWakeScreen(sx, sy, strength = 0.85, count = 2) {
    const n = Math.min(isMobile ? 3 : 5, count);
    for (let i = 0; i < n; i++) {
      if (trail.length >= maxTrail) trail.shift();
      const ang = Math.random() * Math.PI * 2;
      const spd = 6 + Math.random() * 22;
      trail.push({
        x: sx + (Math.random() - 0.5) * 10,
        y: sy + (Math.random() - 0.5) * 10,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 6,
        life: 0,
        maxLife: 0.75 + Math.random() * 0.95,
        size: 0.9 + Math.random() * 1.7,
        alpha: (0.34 + Math.random() * 0.42) * clamp(strength, 0.2, 1.2)
      });
    }
  }

  // Delicate shedding flecks when a Scene 2 spark arrives or is tapped/hovered
  function emitSparkFlecks(sx, sy, count = 6) {
    const n = Math.min(isMobile ? 5 : 8, count);
    for (let i = 0; i < n; i++) {
      if (flecks.length >= maxFlecks) flecks.shift();
      const ang = Math.random() * Math.PI * 2;
      const spd = 12 + Math.random() * 34;
      flecks.push({
        x: sx,
        y: sy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 4,
        life: 0,
        maxLife: 0.65 + Math.random() * 1.05,
        size: 0.65 + Math.random() * 1.35,
        alpha: 0.42 + Math.random() * 0.45
      });
    }
  }

  function setSparkAnchor(index, normX, normY) {
    const s = sparkState[index];
    if (!s) return;
    s.baseX = clamp(normX, 0.04, 0.96);
    s.baseY = clamp(normY, 0.06, 0.94);
  }

  function flareSpark(index, amount = 1) {
    const s = sparkState[index];
    if (!s) return;
    s.hover = Math.max(s.hover, clamp(amount, 0, 1));
    emitSparkFlecks(s.x * width, s.y * height, isMobile ? 5 : 8);
  }

  function drawDroplet(x, y, radius, alpha, luminous) {
    if (alpha <= 0.008) return;
    const halo = radius * (luminous ? 4.4 : 2.6);
    const g = ctx.createRadialGradient(x, y, 0, x, y, halo);
    if (luminous) {
      g.addColorStop(0, `rgba(218, 251, 255, ${alpha})`);
      g.addColorStop(0.28, `rgba(52, 214, 255, ${alpha * 0.56})`);
      g.addColorStop(1, 'rgba(6, 98, 165, 0)');
    } else {
      g.addColorStop(0, `rgba(180, 198, 215, ${alpha * 0.72})`);
      g.addColorStop(1, 'rgba(110, 130, 155, 0)');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, halo, 0, Math.PI * 2);
    ctx.fill();

    if (luminous && radius > 0.85) {
      ctx.fillStyle = `rgba(238, 253, 255, ${Math.min(1, alpha * 1.12)})`;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(0.55, radius * 0.46), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawDriftSpark(sx, sy, energy, hoverAmt, time, phase, sizeMul = 1.0) {
    if (energy <= 0.01) return;
    const pulse = 0.88 + 0.12 * Math.sin(time * 2.1 + phase);
    const glow = clamp((energy + hoverAmt * 0.65) * pulse, 0, 1.55);

    // Wide whisper halo scaled up for travelling sparks
    const outerR = (16 + glow * 26) * sizeMul;
    const gOuter = ctx.createRadialGradient(sx, sy, 0, sx, sy, outerR);
    gOuter.addColorStop(0, `rgba(204, 248, 255, ${clamp(glow * (sizeMul > 1.2 ? 0.52 : 0.36), 0, 0.78)})`);
    gOuter.addColorStop(0.28, `rgba(46, 198, 255, ${clamp(glow * (sizeMul > 1.2 ? 0.34 : 0.22), 0, 0.52)})`);
    gOuter.addColorStop(1, 'rgba(4, 62, 120, 0)');
    ctx.fillStyle = gOuter;
    ctx.beginPath();
    ctx.arc(sx, sy, outerR, 0, Math.PI * 2);
    ctx.fill();

    // Crisp Noctiluca pinpoint core
    const coreR = (1.6 + glow * 2.6) * (0.55 + 0.45 * sizeMul);
    const gCore = ctx.createRadialGradient(sx, sy, 0, sx, sy, coreR * 2.2);
    gCore.addColorStop(0, `rgba(255, 255, 255, ${clamp(0.50 + glow * 0.55, 0, 1)})`);
    gCore.addColorStop(0.45, `rgba(128, 234, 255, ${clamp(glow * (sizeMul > 1.2 ? 0.88 : 0.72), 0, 0.98)})`);
    gCore.addColorStop(1, 'rgba(20, 120, 200, 0)');
    ctx.fillStyle = gCore;
    ctx.beginPath();
    ctx.arc(sx, sy, coreR * 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Deterministic luminous water trail behind travelling sparks (smooth both forward & reverse!)
  function drawArcTrail(posAt, tHead, span, samples, widthBase, alphaScale) {
    for (let k = 1; k <= samples; k++) {
      const f = k / samples;
      const t0 = tHead - ((k - 1) / samples) * span;
      const t1 = tHead - f * span;
      if (t0 <= 0.001) break;
      const p0 = posAt(clamp(t0, 0, 1));
      const p1 = posAt(clamp(t1, 0, 1));
      const falloff = Math.pow(1 - f, 1.55) * alphaScale;
      if (falloff <= 0.01) continue;

      // Soft wide cyan wake ribbon
      ctx.strokeStyle = `rgba(42, 196, 255, ${clamp(falloff * 0.42, 0, 0.56)})`;
      ctx.lineWidth = Math.max(0.8, widthBase * (1 - f * 0.78));
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();

      // Bright pale core streak
      ctx.strokeStyle = `rgba(218, 250, 255, ${clamp(falloff * 0.78, 0, 0.92)})`;
      ctx.lineWidth = Math.max(0.45, widthBase * 0.34 * (1 - f * 0.8));
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
    }
  }

  function updateAndDraw({
    dt,
    time,
    progress,
    vp,
    surgeFront,
    reduced,
    underwater = 0,
    s2Active = 0,
    s2Converge = 0,
    sparkEnergies = null,
    s3Gather = null,
    s4Dive = null,
    s5Current = null,
    s6Journey = null,
    s7Maker = null,
    cameraRise = 0,
    surfaceCutRatio = 0,
    surfaceLife = 0,
    dawnCellRise = null,
    dawnLightkeeper = null,
    reversePlunge = 0
  }) {
    ctx.clearRect(0, 0, width, height);
    if (reduced) return;

    const plungeBoost = clamp(reversePlunge, 0, 1);
    const diveFactor = clamp((progress - 0.72) / 0.26, 0, 1);
    const submergeAmt = clamp(Math.max(diveFactor, underwater, plungeBoost * 0.9), 0, 1);
    const surfaceVis = 1 - clamp(underwater * 1.4, 0, 1);

    // Emit surface crest spray only while still near/above the ocean surface
    if (vp && surfaceVis > 0.05) {
      const targetSpray = Math.floor(maxSpray * (0.28 + 0.72 * clamp(progress / 0.65, 0, 1)) * (1 - diveFactor * 0.55) * surfaceVis);
      let budget = isMobile ? 4 : 7;
      while (spray.length < targetSpray && budget > 0) {
        spawnCrestSpray(time, progress, surgeFront);
        budget--;
      }
    }

    ctx.globalCompositeOperation = 'lighter';

    // Delicate overhead surface-light refraction wash right after diving under (dissolves with depth)
    if (underwater > 0.02 && underwater < 0.96) {
      const surfFade = Math.sin(clamp((underwater - 0.02) / 0.94, 0, 1) * Math.PI);
      const bandH = height * (0.34 - s2Converge * 0.08);
      const driftX = Math.sin(time * 0.28) * width * 0.08;
      const gSurf = ctx.createRadialGradient(width * 0.48 + driftX, -bandH * 0.25, 10, width * 0.48 + driftX, bandH * 0.15, bandH * 1.65);
      gSurf.addColorStop(0, `rgba(62, 168, 224, ${0.10 * surfFade * (1 - s2Converge * 0.85)})`);
      gSurf.addColorStop(0.55, `rgba(18, 72, 128, ${0.045 * surfFade * (1 - s2Converge * 0.85)})`);
      gSurf.addColorStop(1, 'rgba(2, 8, 18, 0)');
      ctx.fillStyle = gSurf;
      ctx.fillRect(0, 0, width, bandH * 1.4);
    }

    // 1. Live 3D crest spray droplets (hero surface)
    for (let i = spray.length - 1; i >= 0; i--) {
      const p = spray[i];
      p.life += dt;
      if (p.life >= p.maxLife || surfaceVis <= 0.01) {
        spray.splice(i, 1);
        continue;
      }
      p.vy -= 5.8 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;

      if (!vp) continue;
      const proj = projectWorldPoint(vp, p.x, p.y, p.z, width, height);
      if (!proj || proj.x < -30 || proj.x > width + 30 || proj.y < -30 || proj.y > height + 30) continue;

      const distScale = clamp(32 / Math.max(proj.depth, 6), 0.35, 1.85);
      const env = Math.sin((p.life / p.maxLife) * Math.PI);
      const nightGuard = p.luminous ? clamp((progress - 0.01) / 0.08, 0, 1) : 1;
      const a = p.alpha * env * (1 - diveFactor * 0.75) * nightGuard * surfaceVis;
      drawDroplet(proj.x, proj.y, p.size * distScale * 0.82, a, p.luminous);
    }

    // 2. Interactive 3D wake droplets kicked up by pointer/tap on hero ocean
    for (let i = wake.length - 1; i >= 0; i--) {
      const p = wake[i];
      p.life += dt;
      if (p.life >= p.maxLife || surfaceVis <= 0.01) {
        wake.splice(i, 1);
        continue;
      }
      p.vy -= 4.2 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;

      if (!vp) continue;
      const proj = projectWorldPoint(vp, p.x, p.y, p.z, width, height);
      if (!proj || proj.x < -30 || proj.x > width + 30 || proj.y < -30 || proj.y > height + 30) continue;

      const distScale = clamp(30 / Math.max(proj.depth, 6), 0.45, 2.2);
      const t = p.life / p.maxLife;
      drawDroplet(proj.x, proj.y, p.size * distScale, p.alpha * (1 - t) * surfaceVis, true);
    }

    // 3. Suspended marine plankton (dive + Scene 2 calm pelagic field + upward rush during Scene 3->4 dive)
    if (submergeAmt > 0.01) {
      const s4DiveBoost = s4Dive && s4Dive.active > 0.01 ? s4Dive.active * 1.15 : 0;
      const driftMul = (diveFactor > 0.05 && underwater < 0.5 ? (0.85 + diveFactor * 1.45) : 0.42) + s4DiveBoost;
      const surfPlankScale = surfaceCutRatio > 0.01 ? 0.32 * (1 - surfaceLife * 0.85) : 1;
      const baseAlpha = (underwater > 0.05 ? 0.54 : submergeAmt * 0.92) * surfPlankScale;
      const cutY = surfaceCutRatio > 0.01 ? height * surfaceCutRatio : -20;
      if (surfPlankScale > 0.02) {
        for (let i = 0; i < divePlankton.length; i++) {
          const d = divePlankton[i];
          const yMul = cameraRise > 0.01 ? (0.34 - cameraRise * 2.15) : (surfaceCutRatio > 0.01 ? 0.14 : driftMul);
          d.y -= d.speed * dt * yMul;
          if (d.y < -0.04) {
            d.y = 1.04;
            d.x = Math.random();
          } else if (d.y > 1.04) {
            d.y = -0.04;
            d.x = Math.random();
          }
          const sx = (d.x + Math.sin(time * 0.55 + d.phase) * d.drift) * width;
          const sy = d.y * height;
          if (sy < cutY) continue;
          const calm = underwater > 0.05 ? calmAttenuation(sx, sy) : 1;
          const tw = 0.65 + 0.35 * Math.sin(time * 2.1 + d.phase);
          const a = d.alpha * baseAlpha * tw * calm;
          drawDroplet(sx, sy, d.size * (0.8 + submergeAmt * 0.32), a, true);
        }
      }

      // 3B. Pre-Dawn sea surface Noctiluca life: sparse cyan motes + slow tiny sparkles denser near horizon
      if (surfaceLife > 0.01 && surfaceCutRatio > 0.01) {
        const horizY = height * (surfaceCutRatio + 0.016);
        const seaSpan = Math.max(120, height * 0.96 - horizY);
        const sizeScale = isMobile ? 0.82 : 0.92;

        for (let i = 0; i < seaMotes.length; i++) {
          const m = seaMotes[i];
          const mx = ((m.x + time * m.driftSpeed + Math.sin(time * 0.25 + m.phase) * m.sway) % 1 + 1) % 1;
          const sx = mx * width;
          const sy = horizY + m.yBias * seaSpan + Math.cos(time * 0.35 + m.phase) * 2.5;
          if (sy < horizY) continue;
          const calm = calmAttenuation(sx, sy);
          const tw = 0.62 + 0.38 * Math.sin(time * 0.95 + m.phase);
          const horizWeight = 1.12 - m.yBias * 0.45;
          const a = m.alpha * surfaceLife * tw * calm * horizWeight * 0.82;
          if (a > 0.015) drawDroplet(sx, sy, m.size * sizeScale, a, true);
        }

        for (let i = 0; i < seaSparkles.length; i++) {
          const sp = seaSparkles[i];
          const wavePulse = Math.pow(0.5 + 0.5 * Math.sin(time * sp.freq + sp.phase), 3.6);
          if (wavePulse < 0.08) continue;
          const sx = (((sp.x + Math.sin(time * 0.14 + sp.phase) * 0.008) % 1 + 1) % 1) * width;
          const sy = horizY + sp.yBias * seaSpan;
          if (sy < horizY) continue;
          const calm = calmAttenuation(sx, sy);
          const a = sp.alpha * wavePulse * surfaceLife * calm * 0.85;
          if (a > 0.02) {
            drawDroplet(sx, sy, sp.size * sizeScale, a, true);
            if (a > 0.18) {
              const r = sp.size * sizeScale * 2.4;
              ctx.globalAlpha = a * 0.45;
              ctx.drawImage(lkSpriteCyan, sx - r, sy - r, r * 2, r * 2);
              ctx.globalAlpha = 1;
            }
          }
        }
      }
    }

    // 3C. Scene 8 Dawn: Lightkeeper silhouette standing vigil on the tallest sea stack & rising chosen cell
    if (dawnLightkeeper && dawnLightkeeper.vis > 0.015) {
      const { baseX, baseY, topY, sunX = width * 0.55, vis } = dawnLightkeeper;
      if (baseX > -40 && baseX < width + 40 && baseY > 12 && baseY < height + 20) {
        const figH = clamp(baseY - topY, 20, 44);
        const rimSide = sunX < baseX ? -1 : 1;
        const swayBreeze = Math.sin(time * 1.15) * figH * 0.022;
        const footY = baseY + figH * 0.06;

        ctx.save();
        ctx.globalCompositeOperation = 'source-over';

        // Cloaked humanoid figure rooted firmly into crest basalt
        const fillA = clamp(0.95 * vis, 0, 1);
        ctx.fillStyle = `rgba(18, 21, 31, ${fillA})`;
        ctx.beginPath();
        ctx.moveTo(baseX - figH * 0.17, footY);
        ctx.quadraticCurveTo(baseX - figH * 0.14, baseY - figH * 0.42, baseX - figH * 0.13, baseY - figH * 0.72);
        ctx.quadraticCurveTo(baseX, baseY - figH * 0.79, baseX + figH * 0.13, baseY - figH * 0.72);
        ctx.quadraticCurveTo(baseX + figH * 0.16 + swayBreeze, baseY - figH * 0.36, baseX + figH * 0.21 + swayBreeze * 1.3, footY);
        ctx.closePath();
        ctx.fill();

        // Upright head silhouette
        const headR = figH * 0.092;
        ctx.beginPath();
        ctx.arc(baseX, baseY - figH * 0.87, headR, 0, Math.PI * 2);
        ctx.fill();

        // Arm holding the tall slender three-tined staff beside the cloak
        const sxStaff = baseX + (-rimSide) * figH * 0.22;
        const staffBotY = footY - figH * 0.02;
        const staffTopY = baseY - figH * 1.24;
        ctx.strokeStyle = `rgba(22, 24, 34, ${fillA})`;
        ctx.lineWidth = clamp(figH * 0.055, 1.3, 2.2);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(baseX + (-rimSide) * figH * 0.09, baseY - figH * 0.65);
        ctx.lineTo(sxStaff, baseY - figH * 0.60);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(sxStaff, staffBotY);
        ctx.lineTo(sxStaff, staffTopY);
        ctx.stroke();

        // Three-tined head at top of staff
        const forkBaseY = staffTopY + figH * 0.16;
        const tineSpread = figH * 0.095;
        ctx.lineWidth = clamp(figH * 0.042, 1.0, 1.7);
        ctx.beginPath();
        ctx.moveTo(sxStaff - tineSpread, forkBaseY - figH * 0.11);
        ctx.quadraticCurveTo(sxStaff - tineSpread * 0.85, forkBaseY, sxStaff, forkBaseY);
        ctx.quadraticCurveTo(sxStaff + tineSpread * 0.85, forkBaseY, sxStaff + tineSpread, forkBaseY - figH * 0.11);
        ctx.stroke();

        // Sun-facing warm #FFB877 dawn rim along cloak, head, and staff
        const rimAlpha = clamp(0.68 * vis, 0, 1);
        ctx.strokeStyle = `rgba(255, 198, 138, ${rimAlpha})`;
        ctx.lineWidth = clamp(figH * 0.036, 0.9, 1.45);
        ctx.beginPath();
        ctx.moveTo(baseX + rimSide * figH * 0.15, footY - figH * 0.08);
        ctx.quadraticCurveTo(baseX + rimSide * figH * 0.12, baseY - figH * 0.45, baseX + rimSide * figH * 0.11, baseY - figH * 0.72);
        ctx.moveTo(baseX + rimSide * headR * 0.4, baseY - figH * 0.94);
        ctx.arc(baseX, baseY - figH * 0.87, headR, rimSide < 0 ? Math.PI * 0.65 : -Math.PI * 0.35, rimSide < 0 ? Math.PI * 1.35 : Math.PI * 0.35);
        ctx.stroke();

        // Gentle dawn ember glimmer at center trident tip & chest core
        ctx.globalCompositeOperation = 'lighter';
        const breathL = 0.72 + 0.28 * Math.sin(time * 1.05);
        const emberR = Math.max(4.5, figH * 0.19);
        ctx.globalAlpha = clamp(0.45 * vis * breathL, 0, 0.85);
        ctx.drawImage(lkSpritePin, sxStaff - emberR, staffTopY - emberR, emberR * 2, emberR * 2);
        ctx.drawImage(lkSpritePin, baseX - emberR * 0.7, baseY - figH * 0.58 - emberR * 0.7, emberR * 1.4, emberR * 1.4);
        ctx.restore();
      }
    }

    if (dawnCellRise && dawnCellRise.vis > 0.01) {
      const { t, startX, startY, endX, endY, radius = 32, style = 0, vis } = dawnCellRise;
      const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      const arcLift = Math.sin(e * Math.PI) * Math.min(height * 0.09, 68);
      const arcCurve = Math.sin(e * Math.PI) * Math.min(width * 0.06, 56) * (startX > endX ? 0.55 : -0.55);
      const cx = startX + (endX - startX) * e + arcCurve;
      const cy = startY + (endY - startY) * e - arcLift;
      const rNow = radius * (1 - e) + 22 * e;
      const warm = smoothstep(0.20, 0.86, e);
      const colR = Math.round(132 + (255 - 132) * warm);
      const colG = Math.round(230 + (192 - 230) * warm);
      const colB = Math.round(255 + (128 - 255) * warm);

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      // Curved luminous trailing sparks along ascent arc
      for (let i = 1; i <= 14; i++) {
        const te = Math.max(0, e - i * 0.018);
        const tl = Math.sin(te * Math.PI) * Math.min(height * 0.09, 68);
        const tc = Math.sin(te * Math.PI) * Math.min(width * 0.06, 56) * (startX > endX ? 0.55 : -0.55);
        const tx = startX + (endX - startX) * te + tc + Math.sin(i * 2.1 + time * 3.0) * (3 + i * 0.45);
        const ty = startY + (endY - startY) * te - tl + Math.cos(i * 1.7 + time * 2.6) * (2 + i * 0.35);
        const ta = (1 - i / 15) * 0.62 * vis * smoothstep(0.02, 0.14, e);
        const tr = Math.max(1.2, (1 - i / 16) * 4.2);
        const gs = ctx.createRadialGradient(tx, ty, 0, tx, ty, tr * 2.4);
        gs.addColorStop(0, `rgba(255, 248, 232, ${ta})`);
        gs.addColorStop(0.45, `rgba(${colR}, ${colG}, ${colB}, ${ta * 0.72})`);
        gs.addColorStop(1, `rgba(${colR}, ${colG}, ${colB}, 0)`);
        ctx.fillStyle = gs;
        ctx.beginPath();
        ctx.arc(tx, ty, tr * 2.4, 0, Math.PI * 2);
        ctx.fill();
      }

      // Outer radiant halo transforming cyan cell -> morning sun glow
      const gOrb = ctx.createRadialGradient(cx, cy, 0, cx, cy, rNow * 2.5);
      gOrb.addColorStop(0, `rgba(255, 248, 235, ${0.88 * vis})`);
      gOrb.addColorStop(0.28, `rgba(${colR}, ${colG}, ${colB}, ${0.56 * vis})`);
      gOrb.addColorStop(1, `rgba(${colR}, ${colG}, ${colB}, 0)`);
      ctx.fillStyle = gOrb;
      ctx.beginPath();
      ctx.arc(cx, cy, rNow * 2.5, 0, Math.PI * 2);
      ctx.fill();

      // Translucent membrane ring (or radiant morning spark if style === 3)
      if (style < 2.5) {
        ctx.strokeStyle = `rgba(255, 248, 236, ${0.78 * vis})`;
        ctx.lineWidth = 1.65;
        ctx.beginPath();
        ctx.arc(cx, cy, rNow * 0.78, 0, Math.PI * 2);
        ctx.stroke();

        const cAng = style === 0 ? -0.58 : (style === 1 ? -2.2 : 0.75);
        const kx = cx + Math.cos(cAng) * rNow * 0.34;
        const ky = cy + Math.sin(cAng) * rNow * 0.34;
        const gk = ctx.createRadialGradient(kx, ky, 0, kx, ky, rNow * 0.42);
        gk.addColorStop(0, `rgba(255, 255, 250, ${0.95 * vis})`);
        gk.addColorStop(1, `rgba(${colR}, ${colG}, ${colB}, 0)`);
        ctx.fillStyle = gk;
        ctx.beginPath();
        ctx.arc(kx, ky, rNow * 0.42, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 4. Scene 2: Four lone, scattered Noctiluca drift sparks (brighten -> pull inward on exit)
    if (s2Active > 0.005) {
      const gatherX = isMobile ? 0.50 : 0.50;
      const gatherY = isMobile ? 0.52 : 0.54;
      const convEase = s2Converge * s2Converge * (3 - 2 * s2Converge);

      for (let i = 0; i < sparkState.length; i++) {
        const s = sparkState[i];
        const targetEnergy = sparkEnergies ? clamp(sparkEnergies[i] || 0, 0, 1) : 0;
        s.hover *= Math.exp(-dt * 2.6);

        // Gently orbit/drift in dark water when lone; pull inward along subtle arcs on exit
        const driftX = Math.sin(time * 0.48 + s.phase) * 0.008 * (1 - convEase);
        const driftY = Math.cos(time * 0.39 + s.phase * 1.3) * 0.011 * (1 - convEase);
        const swirlAng = (i * Math.PI * 0.5 + 0.4) + convEase * 0.85;
        const swirlR = (1 - convEase) * 0.025 * Math.sin(convEase * Math.PI);

        const lx = s.baseX + driftX;
        const ly = s.baseY + driftY;
        const convPosAt = (ce) => {
          const e = ce * ce * (3 - 2 * ce);
          const sa = (i * Math.PI * 0.5 + 0.4) + e * 0.85;
          const sr = (1 - e) * 0.025 * Math.sin(e * Math.PI);
          return {
            x: (lx + (gatherX + Math.cos(sa) * sr - lx) * e) * width,
            y: (ly + (gatherY + Math.sin(sa) * sr - ly) * e) * height
          };
        };

        const prevX = s.x;
        const prevY = s.y;
        const curPos = convPosAt(s2Converge);
        s.x = curPos.x / width;
        s.y = curPos.y / height;

        // Emit soft arrival flecks once when spark brightens past threshold
        if (s.energy < 0.55 && targetEnergy >= 0.55 && time - s.lastBurst > 1.0) {
          emitSparkFlecks(s.x * width, s.y * height, isMobile ? 4 : 6);
          s.lastBurst = time;
        }
        s.energy += (targetEnergy - s.energy) * (1 - Math.exp(-dt * 18.0));

        // Longer deterministic comet trail strictly while pulling inward on exit (reversible!)
        if (s2Converge > 0.03 && s2Active > 0.05) {
          const trailAmt = Math.sin(clamp(s2Converge / 0.98, 0, 1) * Math.PI * 0.88) * s2Active;
          drawArcTrail(convPosAt, s2Converge, 0.36, 12, isMobile ? 6.5 : 8.5, trailAmt);
          if (Math.hypot(s.x - prevX, s.y - prevY) > 0.0004 && Math.random() < 0.65) {
            addWakeScreen(s.x * width, s.y * height, 0.65, 2);
          }
        }

        const travelBoost = smoothstep(0.02, 0.25, s2Converge);
        const intensity = clamp((s.energy + travelBoost * 0.45) * s2Active, 0, 1.35);
        const sizeMul = 1.0 + travelBoost * 0.98; // ~2× larger while converging!
        drawDriftSpark(s.x * width, s.y * height, intensity, s.hover * s2Active, time, s.phase, sizeMul);
      }
    }

    // 4b. Scene 3 handoff: converging spark cluster divides into three bright curved streams
    //     (~2× larger sparks with long reversible water trails, overlapping cell formation!)
    if (s3Gather && s3Gather.active > 0.01 && Array.isArray(s3Gather.targets)) {
      const originX = width * 0.50;
      const originY = height * (isMobile ? 0.52 : 0.54);
      const p3 = s3Gather.progress || 0;

      // Bright departing central ember as sparks split into the three cells
      const emberFade = (1 - clamp(p3 / 0.54, 0, 1)) * s3Gather.active;
      if (emberFade > 0.02) {
        drawDriftSpark(originX, originY, emberFade * 1.15, 0.2, time, 0.8, 1.95);
      }

      const windows = [
        [0.01, 0.24],
        [0.19, 0.42],
        [0.37, 0.60]
      ];
      for (let i = 0; i < Math.min(3, s3Gather.targets.length); i++) {
        const tgt = s3Gather.targets[i];
        const [a, b] = windows[i];
        if (!tgt || p3 < a || p3 > b + 0.14) continue;
        const t = clamp((p3 - a) / Math.max(1e-4, b - a), 0, 1);
        const arcAmp = i === 1 ? -34 : (i === 0 ? -58 : 58);
        const posAt = (u) => {
          const eu = u * u * (3 - 2 * u);
          return {
            x: originX + (tgt.x - originX) * eu,
            y: originY + (tgt.y - originY) * eu + Math.sin(eu * Math.PI) * arcAmp
          };
        };

        const cur = posAt(t);
        const fade = Math.sin(clamp(t / 1.0, 0, 1) * Math.PI) * s3Gather.active;
        const trailFade = (1 - smoothstep(b, b + 0.14, p3)) * s3Gather.active;

        if (trailFade > 0.02) {
          drawArcTrail(posAt, t, 0.58, 16, isMobile ? 8.5 : 10.5, trailFade * 1.05);
        }

        if (fade > 0.02) {
          drawDriftSpark(cur.x, cur.y, fade * 1.25, 0.35 * fade, time, i * 2.1, 2.05);
          if (t > 0.03 && t < 0.96 && Math.random() < 0.6) {
            addWakeScreen(cur.x, cur.y, 0.62 * fade, 2);
          }
        }
      }
    }

    // 4c. Scene 3 -> 4 dive: short upward bioluminescent swim trails behind each sinking cell (reversible!)
    if (s4Dive && s4Dive.active > 0.01 && Array.isArray(s4Dive.cells)) {
      const amt = clamp(s4Dive.active, 0, 1);
      for (let i = 0; i < s4Dive.cells.length; i++) {
        const c = s4Dive.cells[i];
        if (!c || c.t <= 0.01 || c.t >= 0.99) continue;
        const trailLen = (isMobile ? 48 : 88) * Math.sin(clamp(c.t, 0, 1) * Math.PI);
        if (trailLen < 4) continue;
        const posAt = (u) => {
          const y = c.y - trailLen * (1 - u);
          const sway = Math.sin((1 - u) * Math.PI * 1.8 + time * 1.6 + i * 2.1) * (8 * (1 - u));
          return { x: c.x + sway, y };
        };
        const fade = Math.sin(clamp(c.t, 0, 1) * Math.PI) * amt;
        drawArcTrail(posAt, 1.0, 1.0, 14, isMobile ? 5.0 : 7.5, fade * 0.72);
      }
    }

    // 4d. Scene 4 -> 5 story-led bioluminescent current (100% deterministic from progress for exact reverse scroll)
    //     0.00-0.22: single point leaves Cozy Moments, catches current, arrives at Customer message (Beat 0)
    //     0.22-0.34: Beat 0 arrival ripple
    //     0.32-0.50: gentle returning pulse travels back to Acknowledgement (Beat 1)
    //     0.48-0.66: quiet branch peels to Saved record (Beat 2) and settles into a 7-speck cluster
    //     0.64-0.84: strand curls into a circular time-marked orbit at 10 o'clock for Reminder (Beat 3)
    //     0.82-1.00: all strands gather into one calm outgoing current ready for Scene 6
    if (s5Current && s5Current.active > 0.005 && Array.isArray(s5Current.anchors) && s5Current.anchors.length === 4) {
      const amt = clamp(s5Current.active, 0, 1);
      const p5 = clamp(s5Current.progress || 0, 0, 1);
      const vertical = Boolean(s5Current.vertical);
      const a = s5Current.anchors;
      const origin = s5Current.origin || { x: width * 0.82, y: height * 0.25 };

      const cubicAt = (p0, p1, p2, p3, u) => {
        const m = 1 - u;
        return {
          x: m * m * m * p0.x + 3 * m * m * u * p1.x + 3 * m * u * u * p2.x + u * u * u * p3.x,
          y: m * m * m * p0.y + 3 * m * m * u * p1.y + 3 * m * u * u * p2.y + u * u * u * p3.y
        };
      };

      const drawSoftFilament = (fn, uEnd, alpha, lw, samples = 24) => {
        if (uEnd <= 0.01 || alpha <= 0.005) return;
        ctx.save();
        ctx.lineCap = 'round';
        ctx.beginPath();
        const steps = Math.max(4, Math.round(samples * uEnd));
        for (let i = 0; i <= steps; i++) {
          const pt = fn((i / steps) * uEnd);
          if (i === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        ctx.strokeStyle = `rgba(48, 188, 244, ${clamp(alpha * 0.42, 0, 0.55)})`;
        ctx.lineWidth = lw;
        ctx.stroke();

        ctx.strokeStyle = `rgba(210, 246, 255, ${clamp(alpha * 0.70, 0, 0.85)})`;
        ctx.lineWidth = Math.max(0.65, lw * 0.34);
        ctx.stroke();
        ctx.restore();
      };

      const drawRipple = (x, y, radius, alpha) => {
        if (alpha <= 0.01) return;
        const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
        g.addColorStop(0, `rgba(196, 246, 255, ${alpha * 0.65})`);
        g.addColorStop(0.45, `rgba(56, 198, 248, ${alpha * 0.24})`);
        g.addColorStop(1, 'rgba(6, 62, 120, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();
      };

      // Quiet junction point in open water canal (clear of ALL text copy on both desktop & mobile!)
      const junc = vertical
        ? { x: Math.max(12, a[0].x - 16), y: (a[0].y + a[1].y) * 0.50 }
        : { x: a[0].x + (a[2].x - a[0].x) * 0.76, y: a[0].y + (a[1].y - a[0].y) * 0.70 };

      // Curve 0: Handoff from Cozy Moments core/tail -> Customer message (Beat 0)
      const handoffFn = (u) => vertical
        ? cubicAt(
            origin,
            { x: Math.max(12, a[0].x - 18), y: origin.y + (a[0].y - origin.y) * 0.28 },
            { x: Math.max(10, a[0].x - 20), y: origin.y + (a[0].y - origin.y) * 0.74 },
            a[0],
            u
          )
        : cubicAt(
            origin,
            { x: origin.x - 18, y: origin.y - 42 },
            { x: a[0].x + (origin.x - a[0].x) * 0.36, y: Math.max(24, a[0].y - 64) },
            a[0],
            u
          );

      // Curve 0b: Short inward drift from Beat 0 -> water junction J (drapes BELOW message, zero text crossing!)
      const toJuncFn = (u) => vertical
        ? cubicAt(
            a[0],
            { x: Math.max(10, a[0].x - 18), y: a[0].y + 34 },
            { x: Math.max(10, junc.x - 6), y: junc.y - 26 },
            junc,
            u
          )
        : cubicAt(
            a[0],
            { x: a[0].x + 2, y: a[0].y + 112 },
            { x: junc.x - 120, y: junc.y + 14 },
            junc,
            u
          );

      // Curve 1: Returning acknowledgement wave sweeping BACK from junction J -> Beat 1 (stays clear of text)
      const ackFn = (u) => vertical
        ? cubicAt(
            junc,
            { x: Math.max(10, junc.x - 12), y: junc.y + (a[1].y - junc.y) * 0.45 },
            { x: Math.max(10, a[1].x - 18), y: a[1].y - 30 },
            a[1],
            u
          )
        : cubicAt(
            junc,
            { x: junc.x - 95, y: junc.y + 12 },
            { x: a[1].x + 68, y: a[1].y - 26 },
            a[1],
            u
          );

      // Curve 2: Slender branch peeling from junction J -> Saved record speck cluster (Beat 2)
      const saveFn = (u) => vertical
        ? cubicAt(
            a[1],
            { x: Math.max(10, a[1].x - 20), y: (a[1].y + a[2].y) * 0.46 },
            { x: Math.max(10, a[2].x - 18), y: a[2].y - 38 },
            a[2],
            u
          )
        : cubicAt(
            junc,
            { x: junc.x + (a[2].x - junc.x) * 0.40, y: junc.y - 28 },
            { x: a[2].x - 52, y: a[2].y + 18 },
            a[2],
            u
          );

      // Curve 3: Organic strand curling from Saved record (Beat 2) -> Reminder orbit (Beat 3)
      const remFn = (u) => vertical
        ? cubicAt(
            a[2],
            { x: Math.max(10, a[2].x - 20), y: (a[2].y + a[3].y) * 0.48 },
            { x: Math.max(10, a[3].x - 18), y: a[3].y - 36 },
            a[3],
            u
          )
        : cubicAt(
            a[2],
            { x: a[2].x + 32, y: a[2].y + 52 },
            { x: a[3].x - 62, y: a[3].y - 42 },
            a[3],
            u
          );

      // --- Part 0: Continuous handoff spark from Cozy Moments -> Beat 0 ---
      const hT = smoothstep(0.00, 0.22, p5);
      const hTailFade = (1 - smoothstep(0.24, 0.42, p5)) * amt;
      if (hT > 0.01 && hTailFade > 0.01) {
        drawArcTrail(handoffFn, hT, 0.62, 18, isMobile ? 5.8 : 8.2, hTailFade * 0.92);
        const pt = handoffFn(hT);
        drawDriftSpark(pt.x, pt.y, hTailFade * 1.15, 0.28, time, 0.6, 1.48);
      }

      // Soft lingering water trace connecting Beat 0 entry once arrived
      if (p5 > 0.14) {
        const entryKeep = smoothstep(0.14, 0.24, p5) * (1 - smoothstep(0.50, 0.85, p5) * 0.35) * amt;
        drawSoftFilament(handoffFn, smoothstep(0.00, 0.22, p5), entryKeep * 0.26, vertical ? 2.4 : 3.2, 20);
      }

      // Beat 0 arrival ripple + soft core ember
      const b0Arrive = smoothstep(0.18, 0.26, p5);
      if (b0Arrive > 0.01) {
        const b0Pulse = Math.sin(clamp((p5 - 0.18) / 0.16, 0, 1) * Math.PI);
        drawRipple(a[0].x, a[0].y, 24 + b0Pulse * 20, b0Pulse * 0.62 * amt);
        drawDriftSpark(a[0].x, a[0].y, (0.38 + b0Pulse * 0.52) * b0Arrive * amt, 0, time, 1.0, 0.92);
      }

      // Signal drifts subtly from Beat 0 out to the water junction J
      const jT = smoothstep(0.26, 0.35, p5);
      if (jT > 0.01) {
        drawSoftFilament(toJuncFn, jT, amt * 0.48, vertical ? 2.8 : 3.6, 16);
      }

      // --- Part 1: Second gentle pulse travels BACK as Acknowledgement (Beat 1) ---
      const a1T = smoothstep(0.32, 0.48, p5);
      if (a1T > 0.01) {
        drawSoftFilament(ackFn, a1T, amt * 0.54, vertical ? 2.8 : 3.8, 22);
        const a1Pulse = (1 - smoothstep(0.48, 0.60, p5)) * amt;
        if (a1Pulse > 0.02) {
          drawArcTrail(ackFn, a1T, 0.46, 14, vertical ? 5.2 : 6.8, a1Pulse * 0.85);
          const ap = ackFn(a1T);
          drawDriftSpark(ap.x, ap.y, a1Pulse * 0.98, 0.18, time, 2.1, 1.18);
        }
        const b1Arrive = smoothstep(0.42, 0.50, p5);
        const b1Ripple = Math.sin(clamp((p5 - 0.42) / 0.16, 0, 1) * Math.PI);
        if (b1Ripple > 0.01) drawRipple(a[1].x, a[1].y, 22 + b1Ripple * 18, b1Ripple * 0.52 * amt);
        drawDriftSpark(a[1].x, a[1].y, (0.34 + b1Ripple * 0.42) * b1Arrive * amt, 0, time, 2.3, 0.85);
      }

      // --- Part 2: Slender branch settles into a quiet drifting 7-speck cluster (Saved record, Beat 2) ---
      const sT = smoothstep(0.48, 0.64, p5);
      if (sT > 0.01) {
        drawSoftFilament(saveFn, sT, amt * 0.50, vertical ? 2.6 : 3.5, 22);
        const sTravel = (1 - smoothstep(0.62, 0.72, p5)) * amt;
        if (sTravel > 0.02) {
          drawArcTrail(saveFn, sT, 0.42, 12, vertical ? 4.8 : 6.2, sTravel * 0.80);
          const sp = saveFn(sT);
          drawDriftSpark(sp.x, sp.y, sTravel * 0.92, 0.12, time, 3.4, 1.10);
        }
        const clusterIn = smoothstep(0.57, 0.68, p5) * amt;
        if (clusterIn > 0.01) {
          // 7 calm, held specks suggesting a neatly saved enquiry in dark water
          const specks = [
            [0, 0, 2.0, 0.0],
            [-8.5, -5.5, 1.35, 0.9],
            [7.5, -6.0, 1.2, 1.8],
            [-6.5, 7.0, 1.15, 2.7],
            [9.0, 4.5, 1.35, 3.6],
            [1.0, -10.5, 1.05, 4.5],
            [-1.5, 10.0, 1.1, 5.4]
          ];
          const gather = 0.45 + 0.55 * clusterIn;
          for (let k = 0; k < specks.length; k++) {
            const [ox, oy, rad, ph] = specks[k];
            const driftX = Math.sin(time * 0.72 + ph) * 1.4;
            const driftY = Math.cos(time * 0.64 + ph * 1.2) * 1.3;
            const sx = a[2].x + ox * gather + driftX;
            const sy = a[2].y + oy * gather + driftY;
            const tw = 0.78 + 0.22 * Math.sin(time * 1.6 + ph);
            drawDroplet(sx, sy, rad * (vertical ? 0.92 : 1.08), (k === 0 ? 0.88 : 0.66) * clusterIn * tw, true);
          }
        }
      }

      // --- Part 3: Strand curls into a time-marked circular orbit resting at 10 o'clock (Reminder, Beat 3) ---
      const rT = smoothstep(0.64, 0.78, p5);
      if (rT > 0.01) {
        drawSoftFilament(remFn, rT, amt * 0.50, vertical ? 2.6 : 3.5, 22);
        const rTravel = (1 - smoothstep(0.76, 0.84, p5)) * amt;
        if (rTravel > 0.02) {
          drawArcTrail(remFn, rT, 0.40, 12, vertical ? 4.8 : 6.2, rTravel * 0.78);
          const rp = remFn(rT);
          drawDriftSpark(rp.x, rp.y, rTravel * 0.92, 0.12, time, 4.7, 1.08);
        }

        const orbitDraw = smoothstep(0.72, 0.86, p5);
        if (orbitDraw > 0.01) {
          const cx = a[3].x;
          const cy = a[3].y;
          const orbR = vertical ? 15.5 : 19.0;
          const startAng = -Math.PI * 0.5;
          const tenAng = -Math.PI * 5 / 6; // 10 o'clock position
          const sweep = orbitDraw * Math.PI * 2;

          ctx.save();
          ctx.beginPath();
          ctx.arc(cx, cy, orbR, startAng, startAng + sweep);
          ctx.strokeStyle = `rgba(148, 218, 248, ${0.48 * orbitDraw * amt})`;
          ctx.lineWidth = 1.25;
          ctx.stroke();

          // 12 delicate time ticks around the orbit (10 o'clock emphasized slightly)
          if (orbitDraw > 0.35) {
            const tickIn = smoothstep(0.35, 0.80, orbitDraw) * amt;
            for (let m = 0; m < 12; m++) {
              const ang = startAng + (m / 12) * Math.PI * 2;
              const isTen = m === 10;
              const r0 = orbR - (isTen ? 4.2 : 2.1);
              const r1 = orbR + (isTen ? 2.4 : 1.0);
              ctx.beginPath();
              ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
              ctx.lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
              ctx.strokeStyle = isTen
                ? `rgba(218, 248, 255, ${0.86 * tickIn})`
                : `rgba(148, 210, 240, ${0.34 * tickIn})`;
              ctx.lineWidth = isTen ? 1.4 : 0.8;
              ctx.stroke();
            }
          }
          ctx.restore();

          // Orbiting marker gliding smoothly and settling at 10 o'clock
          const dotAng = startAng + (tenAng - startAng + Math.PI * 2) * orbitDraw;
          const dx = cx + Math.cos(dotAng) * orbR;
          const dy = cy + Math.sin(dotAng) * orbR;
          drawDriftSpark(dx, dy, (0.62 + 0.35 * orbitDraw) * amt, 0.14, time, 5.1, 0.82);
        }
      }

      // --- Part 4: All strands gather into ONE calm current exiting toward Scene 6 ---
      const exitT = smoothstep(0.82, 0.99, p5);
      if (exitT > 0.01) {
        const meet = vertical
          ? { x: Math.max(24, a[3].x - 6), y: Math.min(height - 34, a[3].y + 78) }
          : { x: width * 0.84, y: Math.min(height - 52, a[3].y + 74) };
        const end = vertical
          ? { x: Math.max(18, a[3].x - 2), y: Math.min(height + 16, a[3].y + 150) }
          : { x: width + 40, y: Math.min(height - 22, a[3].y + 84) };

        const f1 = (u) => vertical
          ? cubicAt(a[1], { x: Math.max(10, a[1].x - 20), y: a[1].y + 92 }, { x: meet.x - 16, y: meet.y - 26 }, meet, u)
          : cubicAt(a[1], { x: a[1].x + 12, y: a[1].y + 132 }, { x: meet.x - 160, y: meet.y + 48 }, meet, u);
        const f2 = (u) => vertical
          ? cubicAt(a[2], { x: Math.max(10, a[2].x - 18), y: a[2].y + 62 }, { x: meet.x - 10, y: meet.y - 18 }, meet, u)
          : cubicAt(a[2], { x: a[2].x - 24, y: a[2].y + 112 }, { x: meet.x - 95, y: meet.y - 32 }, meet, u);
        const f3 = (u) => vertical
          ? cubicAt(a[3], { x: Math.max(10, a[3].x - 14), y: a[3].y + 38 }, { x: meet.x - 6, y: meet.y - 12 }, meet, u)
          : cubicAt(a[3], { x: a[3].x + 8, y: a[3].y + 66 }, { x: meet.x - 54, y: meet.y + 12 }, meet, u);
        const tailOut = (u) => cubicAt(
          meet,
          { x: meet.x + (end.x - meet.x) * 0.42, y: meet.y + (vertical ? 34 : 6) },
          { x: meet.x + (end.x - meet.x) * 0.72, y: end.y + (vertical ? -24 : -8) },
          end,
          u
        );

        const gT = smoothstep(0.82, 0.92, p5);
        const oT = smoothstep(0.89, 1.00, p5);
        drawSoftFilament(f1, gT, amt * 0.34, vertical ? 2.1 : 2.8, 18);
        drawSoftFilament(f2, gT, amt * 0.36, vertical ? 2.1 : 2.8, 18);
        drawSoftFilament(f3, gT, amt * 0.40, vertical ? 2.2 : 3.0, 14);
        if (oT > 0.01) {
          drawSoftFilament(tailOut, oT, amt * 0.62, vertical ? 3.2 : 4.2, 18);
          const lead = tailOut(oT);
          drawDriftSpark(lead.x, lead.y, (0.65 + 0.3 * oT) * amt, 0.16, time, 6.0, 1.15);
        }
      }

      // Subtle living flecks drifting slowly along revealed primary path during reading pauses
      if (p5 > 0.35) {
        const streamAlpha = smoothstep(0.35, 0.55, p5) * amt * 0.46;
        const nDots = vertical ? 3 : 5;
        for (let d = 0; d < nDots; d++) {
          const fu = ((d / nDots) + time * 0.11) % 1.0;
          let pt;
          if (fu < 0.33) pt = toJuncFn(fu / 0.33);
          else if (fu < 0.66) pt = ackFn((fu - 0.33) / 0.33);
          else pt = saveFn((fu - 0.66) / 0.34);
          if (fu > smoothstep(0.26, 0.64, p5)) continue;
          drawDroplet(pt.x, pt.y, isMobile ? 1.0 : 1.3, Math.sin(fu * Math.PI) * streamAlpha, true);
        }
      }
    }

    // 4e. Procedural darkfield Noctiluca cell renderer (ZERO extra <canvas> elements!)
    //     Reused for all four Scene 6 journey cells and Scene 7's larger 4-core composite lens cell.
    function drawOrganism(cx, cy, R, alpha, time, seed, sulcusAngle, behavior, warmMix = 0, lensOpen = 0) {
      if (alpha <= 0.015 || R <= 6) return;
      const breath = 1 + Math.sin(time * (behavior === 4 ? 0.55 : 1.05) + seed) * (behavior === 4 ? 0.010 : 0.018);
      const effR = R * breath;
      const pHash = (n) => {
        const s = Math.sin(seed * 12.9898 + n * 78.233) * 43758.5453;
        return s - Math.floor(s);
      };
      const wrap = (a) => {
        let v = a;
        while (v > Math.PI) v -= Math.PI * 2;
        while (v < -Math.PI) v += Math.PI * 2;
        return v;
      };
      const memR = (theta) => {
        const dt = wrap(theta - sulcusAngle);
        const n1 = dt / 0.28;
        const notch = -0.115 * Math.exp(-n1 * n1);
        const sh = (Math.abs(dt) - 0.36) / 0.23;
        const shoulder = 0.022 * Math.exp(-sh * sh);
        const irr =
          0.010 * Math.sin(theta * 2 + seed * 1.3) +
          0.006 * Math.cos(theta * 3 - seed * 0.9) +
          0.004 * Math.sin(theta * 5 + seed * 2.1);
        return effR * (1 + notch + shoulder + irr);
      };

      const coreDist = effR * 0.56;
      const coreX = cx + Math.cos(sulcusAngle) * coreDist;
      const coreY = cy + Math.sin(sulcusAngle) * coreDist;
      const brightAng = sulcusAngle - 0.32;

      ctx.save();
      ctx.globalCompositeOperation = 'source-over';

      // Build membrane contour path once
      const segs = effR > 70 ? 84 : 56;
      const pts = [];
      for (let i = 0; i < segs; i++) {
        const th = (Math.PI * 2 * i) / segs;
        const r = memR(th);
        pts.push({ th, x: cx + Math.cos(th) * r, y: cy + Math.sin(th) * r });
      }
      ctx.beginPath();
      pts.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.closePath();

      // Soft translucent interior + gentle spherical rim curvature
      const gIn = ctx.createRadialGradient(
        cx - Math.cos(brightAng) * effR * 0.18,
        cy - Math.sin(brightAng) * effR * 0.18,
        effR * (0.28 + lensOpen * 0.16),
        cx,
        cy,
        effR * 1.04
      );
      gIn.addColorStop(0, `rgba(2, 10, 22, ${0.18 * alpha})`);
      gIn.addColorStop(0.72, `rgba(18, 86, 138, ${0.16 * alpha})`);
      gIn.addColorStop(1, `rgba(116, 214, 248, ${0.26 * alpha})`);
      ctx.fillStyle = gIn;
      ctx.fill();

      // Delicate cytoplasmic branching strands radiating from the off-centre core
      ctx.save();
      ctx.clip();
      ctx.globalCompositeOperation = 'lighter';
      const strandCount = effR > 70 ? 13 : 9;
      for (let i = 0; i < strandCount; i++) {
        const off = ((i / strandCount) - 0.5) * Math.PI * 2 + (pHash(i) - 0.5) * 0.16;
        if (Math.abs(wrap(off)) < 0.20) continue;
        const th = sulcusAngle + off;
        const tr = memR(th) * 0.96;
        const tx = cx + Math.cos(th) * tr;
        const ty = cy + Math.sin(th) * tr;
        const mx = (coreX + tx) * 0.5 + (pHash(i + 30) - 0.5) * effR * 0.24;
        const my = (coreY + ty) * 0.5 + (pHash(i + 60) - 0.5) * effR * 0.24;
        ctx.beginPath();
        ctx.moveTo(coreX, coreY);
        ctx.quadraticCurveTo(mx, my, tx, ty);
        ctx.strokeStyle = warmMix > 0.05
          ? `rgba(${Math.round(112 + warmMix * 130)}, ${Math.round(212 - warmMix * 26)}, ${Math.round(248 - warmMix * 110)}, ${(behavior === 4 ? 0.28 : 0.34) * alpha})`
          : `rgba(112, 212, 248, ${(behavior === 4 ? 0.28 : 0.34) * alpha})`;
        ctx.lineWidth = Math.max(0.65, effR * 0.013);
        ctx.stroke();
      }

      // Behavior-specific calm internal light cues (abstract & truthful!)
      if (behavior === 0) {
        // Understand: scattered sparks drifting gently INWARD toward the core
        for (let k = 0; k < 5; k++) {
          const u = ((time * 0.24 + k * 0.21) % 1.0);
          const ang = sulcusAngle + Math.PI * (0.45 + k * 0.28);
          const d = effR * (0.86 - u * 0.72);
          const sx = cx + Math.cos(ang) * d;
          const sy = cy + Math.sin(ang) * d;
          drawDroplet(sx, sy, Math.max(1.2, effR * 0.025), Math.sin(u * Math.PI) * 0.85 * alpha, true);
        }
      } else if (behavior === 1) {
        // Plan: 4 internal luminous points settled into a calm intentional arc
        const ptsP = [];
        for (let k = 0; k < 4; k++) {
          const ang = sulcusAngle + Math.PI * (0.68 + k * 0.24);
          const d = effR * 0.56;
          ptsP.push({ x: cx + Math.cos(ang) * d, y: cy + Math.sin(ang) * d });
        }
        ctx.beginPath();
        ptsP.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.strokeStyle = `rgba(164, 234, 255, ${0.42 * alpha})`;
        ctx.lineWidth = Math.max(0.8, effR * 0.016);
        ctx.stroke();
        ptsP.forEach((p) => drawDroplet(p.x, p.y, Math.max(1.5, effR * 0.032), 0.88 * alpha, true));
      } else if (behavior === 2) {
        // Build: connected lights pulsing OUTWARD along strands as working previews
        for (let k = 0; k < 4; k++) {
          const u = ((time * 0.30 + k * 0.26) % 1.0);
          const ang = sulcusAngle + Math.PI * (0.58 + k * 0.30);
          const tx = cx + Math.cos(ang) * memR(ang) * 0.84;
          const ty = cy + Math.sin(ang) * memR(ang) * 0.84;
          const px = coreX + (tx - coreX) * u;
          const py = coreY + (ty - coreY) * u;
          ctx.beginPath();
          ctx.moveTo(coreX, coreY);
          ctx.lineTo(px, py);
          ctx.strokeStyle = `rgba(176, 238, 255, ${0.38 * alpha * (1 - u * 0.4)})`;
          ctx.lineWidth = 1.1;
          ctx.stroke();
          drawDroplet(px, py, Math.max(1.5, effR * 0.030), Math.sin(u * Math.PI) * 0.92 * alpha, true);
        }
      } else if (behavior === 3) {
        // Hand over: calm steady glowing ring inside the membrane
        ctx.beginPath();
        ctx.arc(cx, cy, effR * 0.56, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(182, 240, 255, ${0.48 * alpha})`;
        ctx.lineWidth = Math.max(1.1, effR * 0.02);
        ctx.stroke();
      } else if (behavior === 4) {
        // Scene 7 Composite Cell: 4 distinct cores held together inside one unified lens!
        const inner = [
          { x: cx - effR * 0.30, y: cy - effR * 0.22 },
          { x: cx - effR * 0.34, y: cy + effR * 0.24 },
          { x: cx + effR * 0.04, y: cy + effR * 0.36 },
          { x: coreX, y: coreY }
        ];
        // Subtle lens iris expanding softly as the founder's assurance opens
        if (lensOpen > 0.01) {
          ctx.beginPath();
          ctx.arc(cx, cy, effR * (0.42 + lensOpen * 0.28), 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(178, 236, 255, ${0.22 * lensOpen * alpha})`;
          ctx.lineWidth = 1.1;
          ctx.stroke();
        }
        ctx.beginPath();
        for (let k = 0; k < inner.length; k++) {
          const pA = inner[k];
          const pB = inner[(k + 1) % inner.length];
          const mx = (pA.x + pB.x) * 0.5 + (cx - (pA.x + pB.x) * 0.5) * 0.24;
          const my = (pA.y + pB.y) * 0.5 + (cy - (pA.y + pB.y) * 0.5) * 0.24;
          ctx.moveTo(pA.x, pA.y);
          ctx.quadraticCurveTo(mx, my, pB.x, pB.y);
        }
        ctx.strokeStyle = `rgba(164, 228, 252, ${0.22 * alpha})`;
        ctx.lineWidth = 0.9;
        ctx.stroke();
        for (let k = 0; k < 3; k++) {
          const ph = time * 1.1 + k * 1.8;
          const dx = Math.sin(ph) * 2.2;
          const dy = Math.cos(ph * 0.9) * 2.2;
          drawDriftSpark(inner[k].x + dx, inner[k].y + dy, 0.72 * alpha, 0, time, k * 1.4, 0.68);
        }
      }
      ctx.restore();

      // Glass-smooth variable-thickness / variable-opacity membrane rim (lineCap: butt eliminates beaded dot seams!)
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'butt';
      ctx.lineJoin = 'round';
      for (let i = 0; i < segs; i++) {
        const p0 = pts[i];
        const p1 = pts[(i + 1) % segs];
        const p2 = pts[(i + 2) % segs];
        const side = Math.pow(0.5 + 0.5 * Math.cos(wrap(p0.th - brightAng)), 1.3);
        const lum = clamp(0.16 + side * 0.84, 0.16, 1.0);
        const rC = Math.round(138 + warmMix * 114);
        const gC = Math.round(220 - warmMix * 36);
        const bC = Math.round(252 - warmMix * 126);
        ctx.strokeStyle = `rgba(${rC}, ${gC}, ${bC}, ${lum * (0.58 + lensOpen * 0.14) * alpha})`;
        ctx.lineWidth = (0.75 + lum * (effR > 70 ? 2.15 : 1.48));
        ctx.beginPath();
        ctx.moveTo((p0.x + p1.x) * 0.5, (p0.y + p1.y) * 0.5);
        ctx.quadraticCurveTo(p1.x, p1.y, (p1.x + p2.x) * 0.5, (p1.y + p2.y) * 0.5);
        ctx.stroke();
      }
      ctx.lineCap = 'round';

      // Off-centre core (blends warmly toward #FFB877 when releasing dawn spark)
      const coreR = Math.max(10, effR * (behavior === 4 ? 0.36 : 0.32));
      const gCore = ctx.createRadialGradient(coreX, coreY, 0, coreX, coreY, coreR);
      if (warmMix > 0.02) {
        gCore.addColorStop(0, `rgba(255, ${Math.round(250 - warmMix * 34)}, ${Math.round(250 - warmMix * 96)}, ${0.98 * alpha})`);
        gCore.addColorStop(0.32, `rgba(${Math.round(108 + warmMix * 147)}, ${Math.round(224 - warmMix * 40)}, ${Math.round(255 - warmMix * 136)}, ${0.62 * alpha})`);
        gCore.addColorStop(1, 'rgba(20, 88, 148, 0)');
      } else {
        gCore.addColorStop(0, `rgba(250, 254, 255, ${0.96 * alpha})`);
        gCore.addColorStop(0.32, `rgba(98, 220, 255, ${0.56 * alpha})`);
        gCore.addColorStop(1, 'rgba(16, 98, 168, 0)');
      }
      ctx.fillStyle = gCore;
      ctx.beginPath();
      ctx.arc(coreX, coreY, coreR, 0, Math.PI * 2);
      ctx.fill();

      // Longer tapered slowly waving tail rooted right in the sulcus notch
      const rootR = memR(sulcusAngle) * 0.99;
      const rx = cx + Math.cos(sulcusAngle) * rootR;
      const ry = cy + Math.sin(sulcusAngle) * rootR;
      const tailLen = effR * 0.54;
      const perpX = -Math.sin(sulcusAngle);
      const perpY = Math.cos(sulcusAngle);
      for (let tI = 0; tI < 10; tI++) {
        const u0 = tI / 10;
        const u1 = (tI + 1) / 10;
        const wave = (u) => Math.sin(u * Math.PI * 1.45 - time * 1.15 + seed) * effR * 0.11 * u;
        const x0 = rx + Math.cos(sulcusAngle) * (u0 * tailLen) + perpX * wave(u0);
        const y0 = ry + Math.sin(sulcusAngle) * (u0 * tailLen) + perpY * wave(u0);
        const x1 = rx + Math.cos(sulcusAngle) * (u1 * tailLen) + perpX * wave(u1);
        const y1 = ry + Math.sin(sulcusAngle) * (u1 * tailLen) + perpY * wave(u1);
        ctx.strokeStyle = `rgba(176, 232, 255, ${(1 - u0 * 0.85) * 0.72 * alpha})`;
        ctx.lineWidth = Math.max(0.55, (1 - u0 * 0.82) * (effR > 70 ? 2.6 : 1.7));
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
      }
      ctx.restore();
      ctx.restore();
    }

    const cubicAt = (p0, p1, p2, p3, u) => {
      const m = 1 - u;
      return {
        x: m * m * m * p0.x + 3 * m * m * u * p1.x + 3 * m * u * u * p2.x + u * u * u * p3.x,
        y: m * m * m * p0.y + 3 * m * m * u * p1.y + 3 * m * u * u * p2.y + u * u * u * p3.y
      };
    };

    const drawThread = (fn, uEnd, alpha, lw, samples = 24) => {
      if (uEnd <= 0.01 || alpha <= 0.005) return;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.beginPath();
      const steps = Math.max(4, Math.round(samples * uEnd));
      for (let i = 0; i <= steps; i++) {
        const pt = fn((i / steps) * uEnd);
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.strokeStyle = `rgba(48, 188, 244, ${clamp(alpha * 0.36, 0, 0.50)})`;
      ctx.lineWidth = lw;
      ctx.stroke();
      ctx.strokeStyle = `rgba(214, 248, 255, ${clamp(alpha * 0.68, 0, 0.85)})`;
      ctx.lineWidth = Math.max(0.65, lw * 0.34);
      ctx.stroke();
      ctx.restore();
    };

    // Scene 6: rightward camera follow gathering four Noctiluca cells + return arc + 4->1 convergence!
    const s6Seeds = [11.2, 27.4, 43.8, 61.5];
    const s6Angles = [-0.58, -0.42, -0.78, -0.50];
    let convergedAlready = false;

    if (s6Journey && s6Journey.active > 0.005) {
      const amt = clamp(s6Journey.active, 0, 1);
      const p6 = clamp(s6Journey.progress || 0, 0, 1);
      const vertical = Boolean(s6Journey.vertical);
      const compTgt = s6Journey.compTarget || { x: width * (vertical ? 0.5 : 0.255), y: height * (vertical ? 0.32 : 0.51) };

      let cellCenters = [];
      let cellRadii = [];
      let cellAlphas = [];

      if (!vertical) {
        // Virtual rightward camera tracking smoothly with calm reading dwell plateaus!
        const panT = smoothstep(0.00, 0.13, p6);
        let camIdx = 0;
        if (p6 < 0.24) camIdx = 0;
        else if (p6 < 0.29) camIdx = smoothstep(0.24, 0.29, p6);
        else if (p6 < 0.41) camIdx = 1;
        else if (p6 < 0.46) camIdx = 1 + smoothstep(0.41, 0.46, p6);
        else if (p6 < 0.58) camIdx = 2;
        else if (p6 < 0.63) camIdx = 2 + smoothstep(0.58, 0.63, p6);
        else camIdx = 3;

        const spacing = Math.max(300, width * 0.34);
        const focusX = width * 0.60;
        const focusY = height * 0.455;
        const enterShift = (1 - panT) * (width * 0.40);
        const yOffs = [-22, 24, -18, 16];
        const baseR = Math.min(84, Math.max(62, width * 0.064));

        for (let i = 0; i < 4; i++) {
          const cx = focusX + (i - camIdx) * spacing + enterShift;
          const cy = focusY + yOffs[i];
          const dist = Math.abs(i - camIdx);
          const focal = clamp(1 - dist * 0.45, 0.48, 1.0);
          cellCenters.push({ x: cx, y: cy });
          cellRadii.push(baseR * (0.68 + 0.34 * focal));
          cellAlphas.push(amt * (dist < 0.6 ? 1.0 : 0.48));
        }
      } else if (Array.isArray(s6Journey.mobileSlots) && s6Journey.mobileSlots.length === 4) {
        const focusIdx = s6Journey.focusIdx ?? 0;
        for (let i = 0; i < 4; i++) {
          const sl = s6Journey.mobileSlots[i];
          const isCur = i === focusIdx;
          cellCenters.push({ x: sl.x, y: sl.y });
          cellRadii.push(isCur ? 42 : 34);
          cellAlphas.push(amt * (isCur ? 0.98 : 0.56));
        }
      }

      if (cellCenters.length === 4) {
        const convT = smoothstep(0.86, 1.00, p6);
        const returnArcT = smoothstep(0.75, 0.89, p6);

        // Winding continuous thread connecting Scene 5 right edge -> Cell 0 -> 1 -> 2 -> 3
        const leadIn = vertical
          ? { x: cellCenters[0].x, y: cellCenters[0].y - 54 }
          : { x: Math.min(cellCenters[0].x - 160, -24), y: cellCenters[0].y - 18 };
        const tFade = (1 - convT * 0.92) * amt;

        if (tFade > 0.02) {
          drawThread(
            (u) => cubicAt(leadIn, { x: leadIn.x + (cellCenters[0].x - leadIn.x) * 0.45, y: leadIn.y + (vertical ? 18 : 22) }, { x: cellCenters[0].x - (vertical ? 12 : 70), y: cellCenters[0].y - (vertical ? 20 : 12) }, cellCenters[0], u),
            smoothstep(0.00, 0.14, p6),
            tFade * 0.62,
            vertical ? 2.2 : 3.0,
            18
          );

          for (let i = 0; i < 3; i++) {
            const pA = cellCenters[i];
            const pB = cellCenters[i + 1];
            const reveal = smoothstep(0.18 + i * 0.17, 0.30 + i * 0.17, p6);
            if (reveal <= 0.01) continue;
            const waveAmp = (i % 2 === 0 ? -1 : 1) * (vertical ? 14 : 38);
            const segFn = (u) => vertical
              ? cubicAt(pA, { x: pA.x + waveAmp, y: pA.y + (pB.y - pA.y) * 0.38 }, { x: pB.x - waveAmp * 0.6, y: pB.y - (pB.y - pA.y) * 0.36 }, pB, u)
              : cubicAt(pA, { x: pA.x + (pB.x - pA.x) * 0.38, y: pA.y + waveAmp }, { x: pA.x + (pB.x - pA.x) * 0.64, y: pB.y - waveAmp }, pB, u);
            drawThread(segFn, vertical ? 1.0 : reveal, tFade * 0.56, vertical ? 2.2 : 3.0, 20);
          }
        }

        // Slow return arc sweeping backward 3 -> 2 -> 1 -> 0 before converging
        if (returnArcT > 0.01 && convT < 0.96) {
          const arcFade = Math.sin(clamp(returnArcT, 0, 1) * Math.PI) * (1 - convT * 0.85) * amt;
          const arcFn = (u) => cubicAt(
            cellCenters[3],
            { x: cellCenters[2].x, y: cellCenters[2].y - (vertical ? 28 : 96) },
            { x: cellCenters[1].x, y: cellCenters[1].y - (vertical ? 28 : 96) },
            cellCenters[0],
            u
          );
          drawArcTrail(arcFn, returnArcT, 0.48, 16, vertical ? 4.8 : 7.0, arcFade * 0.86);
          const orb = arcFn(returnArcT);
          drawDriftSpark(orb.x, orb.y, arcFade * 1.15, 0.25, time, 2.2, 1.35);
        }

        // Draw the 4 Noctiluca cells (shells gently soften during 4->1 convergence!)
        for (let i = 0; i < 4; i++) {
          const c = cellCenters[i];
          const shellAlpha = cellAlphas[i] * (1 - convT);
          if (shellAlpha > 0.02 && c.x > -180 && c.x < width + 180 && c.y > -180 && c.y < height + 180) {
            drawOrganism(c.x, c.y, cellRadii[i], shellAlpha, time, s6Seeds[i], s6Angles[i], i, 0, 0);
          }
        }

        // 4 -> 1 convergence streams carrying each cell's core orb smoothly into Scene 7's composite cell!
        if (convT > 0.01) {
          convergedAlready = true;
          for (let i = 0; i < 4; i++) {
            const p0 = cellCenters[i];
            const arcBias = (i - 1.5) * (vertical ? 28 : 42);
            const pathFn = (u) => cubicAt(
              p0,
              { x: (p0.x + compTgt.x) * 0.5, y: p0.y + arcBias },
              { x: compTgt.x + (p0.x - compTgt.x) * 0.26, y: compTgt.y - arcBias * 0.6 },
              compTgt,
              u
            );
            const e = convT * convT * (3 - 2 * convT);
            drawArcTrail(pathFn, e, 0.45, 14, vertical ? 4.2 : 6.0, amt * (1 - e * 0.45) * 0.82);
            const pt = pathFn(e);
            drawDriftSpark(pt.x, pt.y, amt * (0.95 + 0.3 * e), 0.15, time, i * 1.6, 1.15);
          }
          if (convT > 0.55) {
            const birth = smoothstep(0.55, 1.00, convT);
            drawOrganism(compTgt.x, compTgt.y, (vertical ? 58 : 74) * (0.62 + 0.38 * birth), birth * amt, time, 88.4, -0.62, 4, 0, 0);
          }
        }
      }
    }

    // Scene 7: Scene 6's converged orb glides into the overhead sun, pours 1,650 (880 mobile)
    // pixel-matched particles downward to BUILD the Version 2 Lightkeeper feet-first, ignites
    // chest core + tines sequentially, holds gently with living Noctiluca sea sparkles, then
    // disperses back into sinking particles toward Scene 8's horizon line.
    if (s7Maker && s7Maker.active > 0.005) {
      ensureLkImage();
      const amt = clamp(s7Maker.active, 0, 1);
      const p7 = clamp(s7Maker.progress || 0, 0, 1);
      const vertical = Boolean(s7Maker.vertical);
      const fig = s7Maker.figureBox;

      if (fig && fig.w > 40 && fig.h > 40) {
        const orbPt = { x: fig.x + fig.w * LK_LANDMARKS.orb.x, y: fig.y + fig.h * LK_LANDMARKS.orb.y };
        const corePt = { x: fig.x + fig.w * LK_LANDMARKS.core.x, y: fig.y + fig.h * LK_LANDMARKS.core.y };
        const staffBotPt = { x: fig.x + fig.w * LK_LANDMARKS.staffBot.x, y: fig.y + fig.h * LK_LANDMARKS.staffBot.y };
        const collarPt = { x: fig.x + fig.w * LK_LANDMARKS.collar.x, y: fig.y + fig.h * LK_LANDMARKS.collar.y };
        const startOrb = s7Maker.origin || { x: width * (vertical ? 0.5 : 0.255), y: height * (vertical ? 0.26 : 0.51) };

        const sunLiftT = vertical ? 1 : smoothstep(0.02, 0.14, p7);
        const disperseT = vertical ? 0 : smoothstep(0.78, 0.99, p7);
        const horizonTargetY = height * 0.54;
        const curSunX = startOrb.x + (orbPt.x - startOrb.x) * sunLiftT;
        const curSunY = startOrb.y + (orbPt.y - startOrb.y) * sunLiftT + disperseT * (horizonTargetY - orbPt.y);

        // Feet-first gathering progress & image crystallization mask
        const gatherP = vertical ? smoothstep(0.04, 0.52, p7) : smoothstep(0.06, 0.42, p7);
        const artIn = vertical ? smoothstep(0.16, 0.58, p7) : smoothstep(0.20, 0.48, p7);
        const artOut = vertical ? 1 : (1 - smoothstep(0.78, 0.92, p7));
        const artAlpha = artIn * artOut * amt;

        // Background living Noctiluca sea sparkles (subtle cyan + warm #FFB877 dust motes)
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const seaFade = (vertical ? amt : smoothstep(0.02, 0.18, p7)) * (1 - disperseT * 0.42);
        for (let i = 0; i < lkAmbient.length; i++) {
          const m = lkAmbient[i];
          const mx = ((m.x + Math.sin(time * 0.22 + m.phase) * 0.025 + 1) % 1) * width;
          const my = ((m.y - time * m.speed * 0.32 + 1) % 1) * height;
          const calm = calmAttenuation(mx, my);
          const pulse = 0.72 + 0.28 * Math.sin(time * 1.15 + m.phase);
          const ma = m.alpha * seaFade * calm * pulse * 0.72;
          if (ma <= 0.015) continue;
          const r = m.size * (vertical ? 1.8 : 2.3);
          ctx.globalAlpha = ma;
          ctx.drawImage(m.warm ? lkSpriteWarm : lkSpriteCyan, mx - r, my - r, r * 2, r * 2);
        }
        ctx.globalAlpha = 1;

        // Soft 360-degree elliptical downpour of light (ZERO rectangular fillRect box edges!)
        const pourAlpha = (1 - smoothstep(0.36, 0.62, gatherP)) * amt * (1 - disperseT);
        if (!vertical && pourAlpha > 0.01) {
          const showerH = Math.max(80, fig.y + fig.h * 0.94 - curSunY);
          const showerR = showerH * 0.62;
          ctx.save();
          ctx.translate(curSunX, curSunY + showerH * 0.44);
          ctx.scale(0.38, 1.0);
          const gPour = ctx.createRadialGradient(0, -showerH * 0.28, 8, 0, 0, showerR);
          gPour.addColorStop(0.0, `rgba(232, 248, 255, ${0.22 * pourAlpha})`);
          gPour.addColorStop(0.32, `rgba(74, 206, 252, ${0.10 * pourAlpha})`);
          gPour.addColorStop(0.68, `rgba(22, 110, 178, ${0.03 * pourAlpha})`);
          gPour.addColorStop(1.0, 'rgba(12, 68, 128, 0)');
          ctx.fillStyle = gPour;
          ctx.beginPath();
          ctx.arc(0, 0, showerR, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();

        // True alpha-keyed Version 2 Lightkeeper revealed upward strictly behind the particle wave
        if (lkReady && artAlpha > 0.01 && lkMaskCtx) {
          const mw = lkMaskCanvas.width;
          const mh = lkMaskCanvas.height;
          lkMaskCtx.globalCompositeOperation = 'source-over';
          lkMaskCtx.clearRect(0, 0, mw, mh);
          lkMaskCtx.drawImage(lkKeyedCanvas, 0, 0);

          // Vertical feet-first reveal gradient + soft permanent outer feather
          lkMaskCtx.globalCompositeOperation = 'destination-in';
          const vGrad = lkMaskCtx.createLinearGradient(0, 0, 0, mh);
          const revealCut = clamp(1.08 - artIn * 1.18, -0.18, 1.04);
          const featherEnd = clamp(revealCut + 0.22, 0.0, 1.0);
          if (artIn >= 0.995) {
            vGrad.addColorStop(0.0, 'rgba(0,0,0,0)');
            vGrad.addColorStop(0.045, 'rgba(0,0,0,1)');
            vGrad.addColorStop(0.955, 'rgba(0,0,0,1)');
            vGrad.addColorStop(1.0, 'rgba(0,0,0,0)');
          } else {
            vGrad.addColorStop(0.0, 'rgba(0,0,0,0)');
            if (revealCut > 0.02) vGrad.addColorStop(Math.min(0.98, revealCut), 'rgba(0,0,0,0)');
            if (featherEnd > revealCut + 0.005) vGrad.addColorStop(Math.min(0.99, featherEnd), 'rgba(0,0,0,1)');
            vGrad.addColorStop(1.0, 'rgba(0,0,0,1)');
          }
          lkMaskCtx.fillStyle = vGrad;
          lkMaskCtx.fillRect(0, 0, mw, mh);

          ctx.save();
          ctx.globalCompositeOperation = 'source-over';
          ctx.globalAlpha = artAlpha * 0.98;
          ctx.drawImage(lkMaskCanvas, fig.x, fig.y, fig.w, fig.h);
          ctx.restore();
        }

        // Exact pixel-matched particle cloud (builds the figure feet-first, shimmers on edge, disperses downward!)
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const showForm = vertical ? (1 - smoothstep(0.58, 0.98, artIn) * 0.72) : (1 - smoothstep(0.32, 0.56, p7) * 0.76);
        const dispMix = smoothstep(0.75, 0.92, p7);
        const particlePresence = Math.max(showForm, vertical ? 0.24 : dispMix) * amt;

        if (particlePresence > 0.015) {
          const shimmerY = ((time / 8.2) % 1.0) * 1.15 - 0.08;
          for (let i = 0; i < lkPts.length; i++) {
            const p = lkPts[i];
            const gStart = (1 - clamp((p.ny - 0.08) / 0.86, 0, 1)) * 0.52 + p.jitter * 0.5;
            const gT = vertical ? smoothstep(gStart * 0.7, gStart * 0.7 + 0.36, gatherP) : smoothstep(gStart, gStart + 0.34, gatherP);
            if (gT <= 0.01) continue;

            // During calm hold, keep shimmering windward edge sparks & bright highlights alive
            const holdKeep = p.windEdge || p.lum > 0.72 || p.warm === 1 ? 1.0 : 0.22;
            const eG = gT * gT * (3 - 2 * gT);
            const tx = fig.x + p.nx * fig.w;
            const ty = fig.y + p.ny * fig.h;
            let px = curSunX + (tx - curSunX) * eG;
            let py = curSunY + (ty - curSunY) * eG;

            // Calm 6–9.5s idle shimmer drift (peeling gently on windward left edge)
            const driftAmt = p.windEdge ? (vertical ? 4.5 : 8.5) : (vertical ? 1.4 : 2.6);
            px += Math.sin(time * p.freq + p.phase) * driftAmt * (0.4 + 0.6 * eG);
            py += Math.cos(time * p.freq * 0.86 + p.phase * 1.3) * (driftAmt * 0.55) * (0.4 + 0.6 * eG);

            // Exit dispersion: light breaks free & sinks smoothly with the sun toward Scene 8's horizon
            if (disperseT > 0.001) {
              const de = disperseT * disperseT;
              px += p.exitX * fig.w * de * 1.5;
              py += (p.exitY * fig.h * 1.35 + (height - fig.y) * 0.42) * de;
            }

            const waveBoost = 1 + 0.28 * smoothstep(0.14, 0.0, Math.abs(p.ny - shimmerY));
            const alphaScale = Math.max(showForm, dispMix, holdKeep * artOut * 0.55);
            const pAlpha = clamp(p.lum * 0.62 * eG * alphaScale * (1 - smoothstep(0.55, 1.0, disperseT)) * waveBoost * amt, 0, 0.92);
            if (pAlpha <= 0.015) continue;

            const rad = (vertical ? 1.6 : 2.2) + p.lum * (vertical ? 2.2 : 3.2);
            const sp = p.warm === 1 ? lkSpriteWarm : (p.lum > 0.72 ? lkSpritePin : lkSpriteCyan);
            ctx.globalAlpha = pAlpha;
            ctx.drawImage(sp, px - rad, py - rad, rad * 2, rad * 2);
          }
          ctx.globalAlpha = 1;
        }

        // Chest core ignition pulse (Noctiluca cell nucleus inside the sternum)
        const coreIgnition = (vertical ? smoothstep(0.32, 0.78, p7) : smoothstep(0.28, 0.44, p7)) * (1 - disperseT * 0.92) * amt;
        if (coreIgnition > 0.01) {
          const coreBreath = 0.86 + 0.14 * Math.sin(time * 0.88);
          const cR = (vertical ? 26 : 44) * coreBreath * (0.6 + 0.4 * coreIgnition);
          const gC = ctx.createRadialGradient(corePt.x, corePt.y, 0, corePt.x, corePt.y, cR);
          gC.addColorStop(0.0, `rgba(255, 255, 252, ${0.85 * coreIgnition})`);
          gC.addColorStop(0.25, `rgba(176, 238, 255, ${0.44 * coreIgnition})`);
          gC.addColorStop(1.0, 'rgba(18, 98, 168, 0)');
          ctx.fillStyle = gC;
          ctx.beginPath();
          ctx.arc(corePt.x, corePt.y, cR, 0, Math.PI * 2);
          ctx.fill();
        }

        // Staff shaft traveling pulse + tine-by-tine ignition (center -> left -> right)
        if (!vertical && disperseT < 0.7) {
          const shaftPulse = smoothstep(0.32, 0.44, p7);
          const shaftFade = (1 - smoothstep(0.46, 0.58, p7)) * amt;
          if (shaftPulse > 0.01 && shaftFade > 0.01) {
            const px = staffBotPt.x + (collarPt.x - staffBotPt.x) * shaftPulse;
            const py = staffBotPt.y + (collarPt.y - staffBotPt.y) * shaftPulse;
            drawDriftSpark(px, py, shaftFade * 0.92, 0.25, time, 1.8, 0.82);
          }

          LK_LANDMARKS.tines.forEach((tn, idx) => {
            const t0 = 0.36 + idx * 0.055;
            const tineGlow = smoothstep(t0, t0 + 0.06, p7) * (1 - smoothstep(t0 + 0.14, t0 + 0.32, p7) * 0.58) * (1 - disperseT) * amt;
            if (tineGlow <= 0.02) return;
            const tx = fig.x + fig.w * tn.x;
            const ty = fig.y + fig.h * tn.y;
            const breath = 0.88 + 0.12 * Math.sin(time * 1.4 + idx * 1.2);
            const r = (14 + tineGlow * 12) * breath;
            ctx.globalAlpha = tineGlow * 0.9;
            ctx.drawImage(lkSpritePin, tx - r, ty - r, r * 2, r * 2);
          });
          ctx.globalAlpha = 1;
        }

        // Live converging sun orb (takes over seamlessly from Scene 6's converged cell & sinks toward horizon on exit)
        const sunArrive = vertical ? 1 : (1 - smoothstep(0.18, 0.48, p7) * 0.72);
        const sunExit = vertical ? 0 : (smoothstep(0.74, 0.88, p7) * 0.88 * (1 - smoothstep(0.92, 1.00, p7) * 0.55));
        const orbVis = clamp(Math.max(sunArrive, sunExit), 0, 1) * amt;
        if (orbVis > 0.015) {
          const sunR = (vertical ? 18 : 28) * (0.94 + 0.06 * Math.sin(time * 0.78));
          const warmMix = vertical ? 0 : smoothstep(0.78, 0.98, p7);
          const gSun = ctx.createRadialGradient(curSunX, curSunY, 0, curSunX, curSunY, sunR * 2.6);
          gSun.addColorStop(0.0, `rgba(255, ${Math.round(253 - warmMix * 38)}, ${Math.round(246 - warmMix * 104)}, ${0.94 * orbVis})`);
          gSun.addColorStop(0.18, `rgba(${Math.round(224 + warmMix * 31)}, ${Math.round(246 - warmMix * 62)}, ${Math.round(255 - warmMix * 136)}, ${0.58 * orbVis})`);
          gSun.addColorStop(0.45, `rgba(82, 198, 246, ${0.18 * (1 - warmMix * 0.65) * orbVis})`);
          gSun.addColorStop(1.0, 'rgba(6, 48, 96, 0)');
          ctx.fillStyle = gSun;
          ctx.beginPath();
          ctx.arc(curSunX, curSunY, sunR * 2.6, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();
      }
    }

    // 5. Screen-space interactive wake trail (follows cursor/finger, drifts & fades like water)
    for (let i = trail.length - 1; i >= 0; i--) {
      const p = trail[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        trail.splice(i, 1);
        continue;
      }
      p.vx *= Math.exp(-dt * 2.2);
      p.vy *= Math.exp(-dt * 2.2);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const t = p.life / p.maxLife;
      const env = Math.sin(t * Math.PI);
      const calm = underwater > 0.05 ? calmAttenuation(p.x, p.y) : 1;
      drawDroplet(p.x, p.y, p.size * (1 - t * 0.25), p.alpha * env * (0.45 + 0.55 * calm), true);
    }

    // 6. Spark arrival/hover micro-flecks
    for (let i = flecks.length - 1; i >= 0; i--) {
      const p = flecks[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        flecks.splice(i, 1);
        continue;
      }
      p.vx *= Math.exp(-dt * 1.9);
      p.vy *= Math.exp(-dt * 1.9);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const t = p.life / p.maxLife;
      const calm = calmAttenuation(p.x, p.y);
      drawDroplet(p.x, p.y, p.size * (1 - t * 0.35), p.alpha * (1 - t) * (0.45 + 0.55 * calm), true);
    }

    ctx.globalCompositeOperation = 'source-over';
  }

  return {
    resize,
    setCalmRects,
    setSparkAnchor,
    flareSpark,
    addWakeWorld,
    addWakeScreen,
    updateAndDraw
  };
}
