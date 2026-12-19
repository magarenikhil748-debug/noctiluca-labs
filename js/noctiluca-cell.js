// Noctiluca Labs — Procedural Noctiluca scintillans Cell (Canvas 2D)
// Inspired directly by darkfield microscopy of the real organism:
//   - Translucent sphere with variable-thickness / variable-opacity membrane & soft inner rim
//   - Dense off-centre core nestled inside the sulcus notch
//   - Fine asymmetric branching cytoplasmic strands + irregular scintillon sparks
//   - One longer (~¼ cell width), clearly visible, tapered slowly waving tail
//   - Art-directed compact mode (<=180px): fewer, thicker, brighter strands
// Zero WebGL contexts, zero heavy CSS/SVG blur filters, crisp at 120px and 420px.

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(a, b, x) {
  const t = clamp((x - a) / Math.max(1e-5, b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

function wrapPi(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function createRng(seed) {
  let s = seed >>> 0;
  return function next() {
    s += 0x6d2b79f5;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createNoctilucaCell(canvas, options = {}) {
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return null;

  const size = Math.max(64, Number(options.size || 420));
  const seed = options.seed ?? 17;
  const sulcusAngle = options.sulcusAngle ?? -0.56; // upper-right ~2 o'clock
  const breathSpeed = options.breathSpeed ?? 1.08;
  const breathPhase = options.breathPhase ?? (seed * 0.3);
  const compact = size <= 180;
  const rng = createRng(seed);

  // Padding guarantees the longer (~1/4 cell width) waving tail never clips
  const R = size * 0.365;
  const cx = size * 0.482;
  const cy = size * 0.525;
  const dpr = Math.min(window.devicePixelRatio || 1, compact ? 3 : 2.25);

  canvas.width = Math.round(size * dpr);
  canvas.height = Math.round(size * dpr);
  canvas.style.width = `${size}px`;
  canvas.style.height = `${size}px`;

  // Deterministic membrane irregularity harmonics (shape preserved)
  const hPhases = [rng() * Math.PI * 2, rng() * Math.PI * 2, rng() * Math.PI * 2, rng() * Math.PI * 2];

  function membraneRadius(theta) {
    const dt = wrapPi(theta - sulcusAngle);
    const n1 = dt / 0.27;
    const notch = -0.118 * Math.exp(-n1 * n1);
    const sh = (Math.abs(dt) - 0.36) / 0.23;
    const shoulder = 0.022 * Math.exp(-sh * sh);
    const irr =
      0.011 * Math.sin(theta * 2 + hPhases[0]) +
      0.007 * Math.cos(theta * 3 + hPhases[1]) +
      0.004 * Math.sin(theta * 5 + hPhases[2]) +
      0.003 * Math.cos(theta * 7 + hPhases[3]);
    return R * (1.0 + notch + shoulder + irr);
  }

  // Off-centre dense core positioned right inside the sulcus indentation (position preserved)
  const coreDist = 0.59 * R;
  const coreX = Math.cos(sulcusAngle) * coreDist;
  const coreY = Math.sin(sulcusAngle) * coreDist;

  // Lit side points toward sulcus / upper-right-to-left crescent, faint on opposite bottom-left/lower flank
  const brightAngle = sulcusAngle - 0.35;

  // Build static membrane geometry with continuous variable wall thickness
  const memCount = compact ? 116 : 196;
  const memPts = [];
  const memOuter = [];
  const memInner = [];
  const baseThick = compact ? 1.55 : 2.35;

  for (let i = 0; i < memCount; i++) {
    const theta = (Math.PI * 2 * i) / memCount;
    const r = membraneRadius(theta);
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);

    // Smooth directional brightness (brightest ~1.0 on lit side, faint ~0.18 on opposite side)
    const dirFactor = 0.5 + 0.5 * Math.cos(wrapPi(theta - brightAngle));
    const notchBias = Math.exp(-Math.pow(wrapPi(theta - sulcusAngle) / 0.44, 2)) * 0.35;
    const sideLum = clamp(Math.pow(dirFactor, 1.35) * 0.88 + notchBias + 0.12, 0.14, 1.0);

    // Variable half-thickness: thicker glassy lip on lit side, whisper-thin on shadow side
    const halfW = baseThick * (0.30 + 0.92 * sideLum);

    memPts.push({ theta, r, x: cos * r, y: sin * r, sideLum });
    memOuter.push({ x: cos * (r + halfW * 0.55), y: sin * (r + halfW * 0.55) });
    memInner.push({ x: cos * (r - halfW * 0.85), y: sin * (r - halfW * 0.85) });
  }

  function traceClosedSmooth(targetCtx, pts, ox, oy, scale = 1, reverse = false) {
    const n = pts.length;
    const get = (idx) => pts[(reverse ? n - 1 - (idx % n) : idx % n)];
    const pLast = get(n - 1);
    const pFirst = get(0);
    targetCtx.moveTo(ox + ((pLast.x + pFirst.x) * 0.5) * scale, oy + ((pLast.y + pFirst.y) * 0.5) * scale);
    for (let i = 0; i < n; i++) {
      const p0 = get(i);
      const p1 = get(i + 1);
      targetCtx.quadraticCurveTo(
        ox + p0.x * scale,
        oy + p0.y * scale,
        ox + ((p0.x + p1.x) * 0.5) * scale,
        oy + ((p0.y + p1.y) * 0.5) * scale
      );
    }
    targetCtx.closePath();
  }

  function traceMembrane(targetCtx, ox, oy, scale = 1) {
    targetCtx.beginPath();
    traceClosedSmooth(targetCtx, memPts, ox, oy, scale, false);
  }

  // Build organic asymmetric cytoplasmic strand tree radiating from off-centre core
  const strands = [];
  const scintillons = [];
  const membraneHits = [];

  function addBranch(startX, startY, startD, endX, endY, endD, baseW, depth, curveBias, alphaBase) {
    const segs = depth === 0 ? (compact ? 14 : 22) : depth === 1 ? (compact ? 10 : 14) : 8;
    const dx = endX - startX;
    const dy = endY - startY;
    const len = Math.max(1e-3, Math.hypot(dx, dy));
    const nx = -dy / len;
    const ny = dx / len;
    const freq = 1.1 + rng() * 1.4;
    const phase = rng() * Math.PI * 2;
    const pts = [];

    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const env = Math.sin(t * Math.PI);
      const bend = curveBias * env + Math.sin(t * Math.PI * freq + phase) * 0.04 * R * env * (depth === 0 ? 1 : 0.72);
      const wobble = depth > 0 ? Math.sin(t * Math.PI * 3.0 + phase * 1.7) * 0.011 * R * env : 0;
      const px = startX + dx * t + nx * (bend + wobble);
      const py = startY + dy * t + ny * (bend + wobble);
      pts.push({
        x: px,
        y: py,
        t,
        d: startD + (endD - startD) * t,
        w: baseW * (1 - t * (depth === 0 ? (compact ? 0.56 : 0.68) : 0.72))
      });
    }

    strands.push({ pts, depth, alphaBase });

    // Fewer, irregularly spaced scintillon sparks with wide size & timing variation
    let cursor = 1 + Math.floor(rng() * (compact ? 4 : 3));
    while (cursor < pts.length - 1) {
      const spawnChance = compact ? 0.34 : depth === 0 ? 0.42 : depth === 1 ? 0.28 : 0.16;
      if (rng() < spawnChance) {
        const p = pts[cursor];
        const jitter = (rng() - 0.5) * (compact ? 0.015 : 0.028) * R;
        const sizePow = Math.pow(rng(), 2.2); // mostly fine pinpoints, occasional larger spark
        const sparkR = compact
          ? 0.55 + sizePow * 0.95
          : 0.42 + sizePow * 1.55;
        scintillons.push({
          x: p.x + nx * jitter,
          y: p.y + ny * jitter,
          d: p.d,
          r: sparkR,
          base: 0.12 + rng() * 0.26,
          peakScale: 0.42 + rng() * 0.48,   // varied peak intensity so strands always stay visible
          delay: (rng() - 0.35) * 0.16,     // asynchronous timing relative to wave front
          durMul: 0.65 + rng() * 0.75,      // some fade quickly, others linger briefly
          phase: rng() * Math.PI * 2,
          speed: 0.75 + rng() * 1.8
        });
      }
      // Irregular spacing jump (long quiet runs + rare closer pair)
      cursor += rng() < 0.22 ? 2 : 3 + Math.floor(rng() * (compact ? 5 : 4));
    }

    return pts;
  }

  // Compact 120px cell is art-directed separately: fewer, slightly thicker & brighter strands
  const primaryCount = compact ? 8 : 19;
  for (let i = 0; i < primaryCount; i++) {
    const frac = i / primaryCount;
    let offset = (frac - 0.5) * Math.PI * 2 + (rng() - 0.5) * (compact ? 0.22 : 0.16);
    if (Math.abs(wrapPi(offset)) < 0.22) {
      offset += offset >= 0 ? 0.24 : -0.24;
    }
    const targetTheta = sulcusAngle + offset;
    const isNearLobe = Math.abs(wrapPi(offset)) < 0.98;
    const reachFrac = isNearLobe ? 0.89 + rng() * 0.06 : 0.945 + rng() * 0.032;
    const tr = membraneRadius(targetTheta) * reachFrac;
    const tx = Math.cos(targetTheta) * tr;
    const ty = Math.sin(targetTheta) * tr;

    const baseW = compact
      ? (isNearLobe ? 1.55 : 2.15) * (0.85 + rng() * 0.30)
      : (isNearLobe ? 1.75 : 2.45) * (0.70 + rng() * 0.52);
    const alphaBase = compact
      ? (isNearLobe ? 0.54 : 0.68) + rng() * 0.14
      : (isNearLobe ? 0.32 : 0.40) + rng() * 0.18;
    const curveBias = (rng() - 0.5) * R * (isNearLobe ? 0.15 : 0.24);
    const endD = isNearLobe ? 0.56 + rng() * 0.16 : 0.95 + rng() * 0.05;

    const startJitterAngle = rng() * Math.PI * 2;
    const startOff = rng() * R * 0.035;
    const pts = addBranch(
      coreX + Math.cos(startJitterAngle) * startOff,
      coreY + Math.sin(startJitterAngle) * startOff,
      0.04,
      tx,
      ty,
      endD,
      baseW,
      0,
      curveBias,
      alphaBase
    );

    membraneHits.push({ theta: targetTheta, x: tx, y: ty, d: endD });

    // Fewer forks on 120px for unmistakable clarity; rich organic branching on 420px
    const forkCount = compact
      ? !isNearLobe && rng() > 0.52 ? 1 : 0
      : isNearLobe
        ? rng() > 0.58 ? 1 : 0
        : rng() > 0.28 ? (rng() > 0.66 ? 2 : 1) : 0;

    for (let f = 0; f < forkCount; f++) {
      const idx = Math.floor(pts.length * (0.30 + rng() * 0.40));
      const root = pts[clamp(idx, 2, pts.length - 3)];
      const spread = (rng() > 0.5 ? 1 : -1) * (0.20 + rng() * 0.28);
      const bTheta = targetTheta + spread;
      const br = membraneRadius(bTheta) * (0.935 + rng() * 0.04);
      const bx = Math.cos(bTheta) * br;
      const by = Math.sin(bTheta) * br;
      const bPts = addBranch(
        root.x,
        root.y,
        root.d,
        bx,
        by,
        Math.min(1.0, root.d + 0.36 + rng() * 0.22),
        Math.max(compact ? 0.95 : 0.55, root.w * 0.74),
        1,
        (rng() - 0.5) * R * 0.11,
        alphaBase * (compact ? 0.86 : 0.78)
      );
      membraneHits.push({ theta: bTheta, x: bx, y: by, d: 0.96 });

      if (!compact && rng() > 0.46) {
        const tIdx = Math.floor(bPts.length * (0.45 + rng() * 0.32));
        const tRoot = bPts[clamp(tIdx, 2, bPts.length - 2)];
        const tTheta = bTheta + (rng() > 0.5 ? 1 : -1) * (0.11 + rng() * 0.19);
        const tR = membraneRadius(tTheta) * (0.945 + rng() * 0.032);
        addBranch(
          tRoot.x,
          tRoot.y,
          tRoot.d,
          Math.cos(tTheta) * tR,
          Math.sin(tTheta) * tR,
          1.0,
          Math.max(0.42, tRoot.w * 0.65),
          2,
          (rng() - 0.5) * R * 0.07,
          alphaBase * 0.58
        );
      }
    }
  }

  // Subtle internal cloudy cytoplasmic wisps & very soft translucent inner rim (cached offscreen!)
  const deepDir = sulcusAngle + Math.PI;
  const groovePts = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    const dist = t * 0.66 * R;
    const sway = Math.sin(t * Math.PI * 1.15) * 0.03 * R;
    groovePts.push({
      x: coreX + Math.cos(deepDir) * dist - Math.sin(deepDir) * sway,
      y: coreY + Math.sin(deepDir) * dist + Math.cos(deepDir) * sway,
      t
    });
  }

  const cloudCanvas = document.createElement('canvas');
  cloudCanvas.width = canvas.width;
  cloudCanvas.height = canvas.height;
  const cCtx = cloudCanvas.getContext('2d');
  cCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

  cCtx.save();
  traceMembrane(cCtx, cx, cy, 1.0);
  cCtx.clip();

  // Soft spherical inner rim (transparent dark center -> gentle volumetric blue-cyan curvature)
  const sphereInner = cCtx.createRadialGradient(
    cx - Math.cos(brightAngle) * R * 0.20,
    cy - Math.sin(brightAngle) * R * 0.20,
    R * 0.44,
    cx,
    cy,
    R * 1.04
  );
  sphereInner.addColorStop(0, 'rgba(6, 30, 62, 0.0)');
  sphereInner.addColorStop(0.60, 'rgba(14, 72, 128, 0.055)');
  sphereInner.addColorStop(0.84, 'rgba(42, 152, 212, 0.14)');
  sphereInner.addColorStop(0.95, 'rgba(98, 204, 244, 0.24)');
  sphereInner.addColorStop(1, 'rgba(156, 232, 255, 0.30)');
  cCtx.fillStyle = sphereInner;
  cCtx.fillRect(0, 0, size, size);

  // Subtle darkfield inner-rim brightening bias on lit side (reads as 3D translucent sphere!)
  const rimHighlight = cCtx.createRadialGradient(
    cx + Math.cos(brightAngle) * R * 0.72,
    cy + Math.sin(brightAngle) * R * 0.72,
    R * 0.04,
    cx + Math.cos(brightAngle) * R * 0.48,
    cy + Math.sin(brightAngle) * R * 0.48,
    R * 1.02
  );
  rimHighlight.addColorStop(0, 'rgba(150, 228, 255, 0.18)');
  rimHighlight.addColorStop(0.45, 'rgba(56, 168, 224, 0.075)');
  rimHighlight.addColorStop(1, 'rgba(4, 18, 42, 0)');
  cCtx.fillStyle = rimHighlight;
  cCtx.fillRect(0, 0, size, size);

  // Soft wide inner-stroke membrane halo strictly clipped inside the cell wall
  traceMembrane(cCtx, cx, cy, 1.0);
  const softLipGrad = cCtx.createLinearGradient(
    cx + Math.cos(brightAngle) * R,
    cy + Math.sin(brightAngle) * R,
    cx - Math.cos(brightAngle) * R,
    cy - Math.sin(brightAngle) * R
  );
  softLipGrad.addColorStop(0, 'rgba(176, 236, 255, 0.34)');
  softLipGrad.addColorStop(0.48, 'rgba(72, 182, 234, 0.14)');
  softLipGrad.addColorStop(1, 'rgba(38, 128, 186, 0.04)');
  cCtx.strokeStyle = softLipGrad;
  cCtx.lineWidth = compact ? 7.5 : 18.0;
  cCtx.stroke();

  // Organic mottled darkfield wisps near inner wall (sparser at 120px)
  const puffCount = compact ? 10 : 38;
  for (let i = 0; i < puffCount; i++) {
    const th = rng() * Math.PI * 2;
    const rad = membraneRadius(th) * (0.44 + Math.pow(rng(), 0.72) * 0.50);
    const px = cx + Math.cos(th) * rad;
    const py = cy + Math.sin(th) * rad;
    const pr = R * (0.08 + rng() * 0.18);
    const gp = cCtx.createRadialGradient(px, py, 0, px, py, pr);
    const a = (compact ? 0.022 : 0.028) + rng() * 0.028;
    gp.addColorStop(0, `rgba(74, 178, 224, ${a})`);
    gp.addColorStop(0.55, `rgba(22, 86, 142, ${a * 0.42})`);
    gp.addColorStop(1, 'rgba(4, 24, 54, 0)');
    cCtx.fillStyle = gp;
    cCtx.beginPath();
    cCtx.arc(px, py, pr, 0, Math.PI * 2);
    cCtx.fill();
  }

  // Sparse suspended vacuole micro-specks
  const dustCount = compact ? 12 : 76;
  for (let i = 0; i < dustCount; i++) {
    const th = rng() * Math.PI * 2;
    const rad = membraneRadius(th) * (0.30 + Math.pow(rng(), 0.65) * 0.66);
    const px = cx + Math.cos(th) * rad;
    const py = cy + Math.sin(th) * rad;
    const dr = compact ? 0.4 + rng() * 0.45 : 0.45 + rng() * 0.95;
    cCtx.fillStyle = `rgba(176, 232, 255, ${0.06 + rng() * 0.18})`;
    cCtx.beginPath();
    cCtx.arc(px, py, dr, 0, Math.PI * 2);
    cCtx.fill();
  }

  // Delicate broad translucent oral-groove streamer from core into deep interior
  for (let i = 0; i < groovePts.length - 1; i++) {
    const p0 = groovePts[i];
    const p1 = groovePts[i + 1];
    const fade = 1 - p0.t;
    cCtx.strokeStyle = `rgba(122, 214, 248, ${(compact ? 0.12 : 0.14) * fade * fade})`;
    cCtx.lineWidth = Math.max(0.8, (compact ? 3.8 : 13.0) * (0.35 + fade * 0.72));
    cCtx.lineCap = 'round';
    cCtx.beginPath();
    cCtx.moveTo(cx + p0.x, cy + p0.y);
    cCtx.lineTo(cx + p1.x, cy + p1.y);
    cCtx.stroke();
  }

  // Sulcus fold creases leading up from core to notch
  for (const side of [-1, 1]) {
    const nAng = sulcusAngle + side * 0.04;
    const notchR = membraneRadius(sulcusAngle);
    const nx0 = cx + coreX;
    const ny0 = cy + coreY;
    const nx1 = cx + Math.cos(nAng) * notchR * 0.99;
    const ny1 = cy + Math.sin(nAng) * notchR * 0.99;
    cCtx.strokeStyle = 'rgba(156, 228, 255, 0.24)';
    cCtx.lineWidth = compact ? 1.15 : 2.1;
    cCtx.lineCap = 'round';
    cCtx.beginPath();
    cCtx.moveTo(nx0, ny0);
    cCtx.quadraticCurveTo(
      (nx0 + nx1) * 0.5 - Math.sin(nAng) * side * R * 0.04,
      (ny0 + ny1) * 0.5 + Math.cos(nAng) * side * R * 0.04,
      nx1,
      ny1
    );
    cCtx.stroke();
  }

  cCtx.restore();

  // Organic dense off-centre nucleus micro-cluster offsets
  const corePuffs = [];
  const cpCount = compact ? 5 : 11;
  for (let i = 0; i < cpCount; i++) {
    const a = rng() * Math.PI * 2;
    const r = Math.pow(rng(), 0.75) * R * 0.068;
    corePuffs.push({
      dx: Math.cos(a) * r,
      dy: Math.sin(a) * r,
      rad: R * (0.025 + rng() * 0.044),
      alpha: 0.26 + rng() * 0.34
    });
  }

  // Active light pulses (core -> outward along strands -> tail shimmer -> fade)
  const pulses = [];

  function triggerPulse(strength = 1.0) {
    pulses.push({ age: 0, duration: 2.65, strength: clamp(strength, 0.4, 1.25) });
    if (pulses.length > 4) pulses.shift();
  }

  function pulseAt(d, u, strength = 1.0, durMul = 1.0) {
    const uu = u / durMul;
    if (uu <= 0 || uu >= 1) return 0;
    const front = smoothstep(0.03, 0.68, uu) * 1.16;
    const dist = d - front;
    const widthWave = dist < 0 ? 0.32 : 0.14;
    const x = dist / widthWave;
    const env = Math.sin(smoothstep(0, 0.12, uu) * Math.PI * 0.5) * (1 - smoothstep(0.56, 1.0, uu));
    return Math.exp(-x * x) * env * strength;
  }

  function combinedPulse(d, activeU, durMul = 1.0) {
    let sum = 0;
    if (activeU !== null) sum += pulseAt(d, activeU, 1.0, durMul);
    for (let k = 0; k < pulses.length; k++) {
      const p = pulses[k];
      sum += pulseAt(d, p.age / p.duration, p.strength, durMul);
    }
    return clamp(sum, 0, 1.15);
  }

  function drawCoreAndGlow(ox, oy, scale, coreFlare, time) {
    const x = ox + coreX * scale;
    const y = oy + coreY * scale;

    const haloR = R * (0.38 + 0.11 * coreFlare) * scale;
    const gHalo = ctx.createRadialGradient(x, y, 0, x, y, haloR);
    gHalo.addColorStop(0, `rgba(170, 232, 255, ${clamp(0.22 + coreFlare * 0.22, 0, 0.52)})`);
    gHalo.addColorStop(0.28, `rgba(48, 174, 238, ${clamp(0.13 + coreFlare * 0.16, 0, 0.36)})`);
    gHalo.addColorStop(0.62, `rgba(14, 84, 152, ${clamp(0.05 + coreFlare * 0.08, 0, 0.18)})`);
    gHalo.addColorStop(1, 'rgba(2, 12, 28, 0)');
    ctx.fillStyle = gHalo;
    ctx.beginPath();
    ctx.arc(x, y, haloR, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(sulcusAngle + 0.12);
    ctx.scale(1.18, 0.90);

    const nR = R * (0.118 + 0.007 * Math.sin(time * 1.1)) * (1 + coreFlare * 0.06) * scale;
    const gCore = ctx.createRadialGradient(0, 0, 0, 0, 0, nR);
    gCore.addColorStop(0, `rgba(232, 249, 255, ${clamp(0.76 + coreFlare * 0.18, 0, 0.95)})`);
    gCore.addColorStop(0.45, `rgba(154, 222, 250, ${clamp(0.48 + coreFlare * 0.20, 0, 0.78)})`);
    gCore.addColorStop(0.78, `rgba(62, 162, 222, ${clamp(0.18 + coreFlare * 0.16, 0, 0.44)})`);
    gCore.addColorStop(1, 'rgba(18, 92, 152, 0)');
    ctx.fillStyle = gCore;
    ctx.beginPath();
    ctx.arc(0, 0, nR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    for (let i = 0; i < corePuffs.length; i++) {
      const cp = corePuffs[i];
      const gx = x + cp.dx * scale;
      const gy = y + cp.dy * scale;
      const gr = cp.rad * scale * (1 + coreFlare * 0.08);
      const gp = ctx.createRadialGradient(gx, gy, 0, gx, gy, gr);
      gp.addColorStop(0, `rgba(214, 246, 255, ${clamp(cp.alpha * 0.8 + coreFlare * 0.18, 0, 0.72)})`);
      gp.addColorStop(1, 'rgba(110, 202, 245, 0)');
      ctx.fillStyle = gp;
      ctx.beginPath();
      ctx.arc(gx, gy, gr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawTail(ox, oy, scale, time, reduced, activeU) {
    // Rooted smoothly deep inside the sulcus fold (core neck -> notch -> ~1/4 cell width outside)
    // with a flared translucent collar so it grows seamlessly out of the cell (no blunt/detached end).
    const notchR = membraneRadius(sulcusAngle);
    const rootR = coreDist + (notchR - coreDist) * 0.42;
    const baseX = ox + Math.cos(sulcusAngle + 0.015) * rootR * scale;
    const baseY = oy + Math.sin(sulcusAngle + 0.015) * rootR * scale;
    const extOffset = (notchR - rootR) * scale;
    const tailLen = extOffset + R * 0.52 * scale; // visible external tail stays ~1/4 cell width
    const outAng = sulcusAngle - 0.09;
    const cosO = Math.cos(outAng);
    const sinO = Math.sin(outAng);
    const perpX = -sinO;
    const perpY = cosO;
    const notchT = clamp(extOffset / tailLen, 0.14, 0.38);

    const segs = compact ? 22 : 34;
    const pts = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const extT = clamp((t - notchT) / Math.max(1e-4, 1 - notchT), 0, 1);
      const sCurve = Math.sin(extT * Math.PI * 1.15 - 0.22) * 0.24 * (R * 0.52 * scale) * extT;
      const wave = reduced
        ? Math.sin(extT * 2.4) * 0.04 * (R * 0.52 * scale) * extT
        : Math.sin(time * (breathSpeed * 0.89) - extT * 3.4 + seed) * 0.13 * (R * 0.52 * scale) * Math.pow(extT, 1.35);
      const px = baseX + cosO * tailLen * t + perpX * (sCurve + wave);
      const py = baseY + sinO * tailLen * t + perpY * (sCurve + wave);
      pts.push({ x: px, y: py, t, extT });
    }

    function traceTaperedRibbon(maxHalfW, flareMul = 1.0) {
      const left = [];
      const right = [];
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const prev = pts[Math.max(0, i - 1)];
        const next = pts[Math.min(pts.length - 1, i + 1)];
        const tx = next.x - prev.x;
        const ty = next.y - prev.y;
        const tl = Math.max(1e-4, Math.hypot(tx, ty));
        const nx = -ty / tl;
        const ny = tx / tl;
        // Organic flared root smoothly narrows right through the sulcus notch into the tapering whip
        const rootFlare = 1 + Math.pow(1 - smoothstep(0, notchT + 0.16, p.t), 1.7) * flareMul;
        const taper = Math.pow(1 - p.extT, compact ? 0.78 : 0.88);
        const hw = Math.max(compact ? 0.28 : 0.18, maxHalfW * rootFlare * taper);
        left.push({ x: p.x + nx * hw, y: p.y + ny * hw });
        right.push({ x: p.x - nx * hw, y: p.y - ny * hw });
      }
      ctx.beginPath();
      ctx.moveTo(left[0].x, left[0].y);
      for (let i = 1; i < left.length; i++) ctx.lineTo(left[i].x, left[i].y);
      for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(right[i].x, right[i].y);
      ctx.closePath();
    }

    const tailPulse = combinedPulse(0.28, activeU);
    const tip = pts[pts.length - 1];
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';

    // Soft translucent sheath seamlessly emerging from the core-notch fold (slightly thicker at 120px)
    const gSheath = ctx.createLinearGradient(pts[0].x, pts[0].y, tip.x, tip.y);
    gSheath.addColorStop(0, 'rgba(98, 202, 248, 0.0)');
    gSheath.addColorStop(notchT * 0.58, `rgba(116, 212, 250, ${clamp(0.46 + tailPulse * 0.26, 0, 0.76)})`);
    gSheath.addColorStop(notchT + 0.06, `rgba(98, 200, 246, ${clamp(0.44 + tailPulse * 0.28, 0, 0.74)})`);
    gSheath.addColorStop(0.66, `rgba(74, 184, 238, ${clamp(0.28 + tailPulse * 0.24, 0, 0.56)})`);
    gSheath.addColorStop(1, 'rgba(62, 168, 224, 0.05)');
    traceTaperedRibbon((compact ? 3.2 : 4.2) * scale, compact ? 1.25 : 1.15);
    ctx.fillStyle = gSheath;
    ctx.fill();

    // Crisp tapered inner filament dissolving seamlessly into the glowing sulcus notch
    const gCore = ctx.createLinearGradient(pts[0].x, pts[0].y, tip.x, tip.y);
    gCore.addColorStop(0, 'rgba(220, 248, 255, 0.0)');
    gCore.addColorStop(notchT * 0.55, `rgba(226, 250, 255, ${clamp(0.86 + tailPulse * 0.12, 0, 0.98)})`);
    gCore.addColorStop(notchT + 0.08, `rgba(222, 248, 255, ${clamp(0.86 + tailPulse * 0.14, 0, 0.98)})`);
    gCore.addColorStop(0.72, `rgba(176, 232, 252, ${clamp(0.64 + tailPulse * 0.24, 0, 0.90)})`);
    gCore.addColorStop(1, 'rgba(130, 212, 248, 0.10)');
    traceTaperedRibbon((compact ? 1.62 : 1.60) * scale, compact ? 0.95 : 0.85);
    ctx.fillStyle = gCore;
    ctx.fill();

    ctx.restore();
  }

  function drawMembrane(ox, oy, scale, activeU) {
    // Variable-thickness & variable-opacity annulus fill (outer CW, inner CCW)
    // ZERO joint beads; brightest & thickest on lit side, whisper-faint & thin opposite!
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';

    const litX = ox + Math.cos(brightAngle) * R * 0.96 * scale;
    const litY = oy + Math.sin(brightAngle) * R * 0.96 * scale;
    const shdX = ox - Math.cos(brightAngle) * R * 0.96 * scale;
    const shdY = oy - Math.sin(brightAngle) * R * 0.96 * scale;

    // 1. Wide soft outer glass-lip ribbon (variable opacity across sphere)
    const outerGlow = ctx.createLinearGradient(litX, litY, shdX, shdY);
    outerGlow.addColorStop(0, 'rgba(116, 210, 248, 0.28)');
    outerGlow.addColorStop(0.45, 'rgba(58, 166, 222, 0.14)');
    outerGlow.addColorStop(1, 'rgba(28, 102, 162, 0.03)');
    traceMembrane(ctx, ox, oy, scale);
    ctx.strokeStyle = outerGlow;
    ctx.lineWidth = compact ? 3.8 : 7.2;
    ctx.stroke();

    // 2. Variable-thickness translucent wall filled as one seamless annulus
    const wallGrad = ctx.createLinearGradient(litX, litY, shdX, shdY);
    wallGrad.addColorStop(0, 'rgba(220, 246, 255, 0.92)');
    wallGrad.addColorStop(0.32, 'rgba(156, 224, 252, 0.72)');
    wallGrad.addColorStop(0.68, 'rgba(84, 178, 228, 0.34)');
    wallGrad.addColorStop(1, 'rgba(52, 128, 186, 0.14)');

    ctx.beginPath();
    traceClosedSmooth(ctx, memOuter, ox, oy, scale, false);
    traceClosedSmooth(ctx, memInner, ox, oy, scale, true);
    ctx.fillStyle = wallGrad;
    ctx.fill('evenodd');

    // 3. Momentary soft local inner-membrane kiss where an active pulse arrives
    if (activeU !== null || pulses.length > 0) {
      ctx.globalCompositeOperation = 'lighter';
      for (let h = 0; h < membraneHits.length; h++) {
        const hit = membraneHits[h];
        const hb = combinedPulse(hit.d, activeU);
        if (hb < 0.08) continue;
        const hx = ox + hit.x * scale;
        const hy = oy + hit.y * scale;
        const gh = ctx.createRadialGradient(hx, hy, 0, hx, hy, R * 0.13 * scale);
        gh.addColorStop(0, `rgba(170, 234, 255, ${hb * 0.22})`);
        gh.addColorStop(1, 'rgba(32, 152, 222, 0)');
        ctx.fillStyle = gh;
        ctx.beginPath();
        ctx.arc(hx, hy, R * 0.13 * scale, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  function render({ dt = 0, time = 0, reduced = false, freezePulse = null } = {}) {
    const activeU = typeof freezePulse === 'number' ? clamp(freezePulse, 0, 1) : null;

    if (!reduced) {
      for (let i = pulses.length - 1; i >= 0; i--) {
        pulses[i].age += dt;
        if (pulses[i].age >= pulses[i].duration) {
          pulses.splice(i, 1);
        }
      }
    } else {
      pulses.length = 0;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);

    const breath = reduced ? 1 : 1 + Math.sin(time * breathSpeed + breathPhase) * 0.013;
    const bobY = reduced ? 0 : Math.sin(time * (breathSpeed * 0.58) + breathPhase * 1.3) * (compact ? 1.0 : 2.2);
    const ox = cx;
    const oy = cy + bobY;

    let coreFlare = 0;
    if (activeU !== null) {
      coreFlare += Math.sin(smoothstep(0, 0.09, activeU) * Math.PI * 0.5) * (1 - smoothstep(0.24, 0.86, activeU));
    }
    for (let k = 0; k < pulses.length; k++) {
      const p = pulses[k];
      const u = p.age / p.duration;
      coreFlare += Math.sin(smoothstep(0, 0.09, u) * Math.PI * 0.5) * (1 - smoothstep(0.24, 0.86, u)) * p.strength;
    }
    coreFlare = clamp(coreFlare, 0, 1.15);

    // 1. Cached translucent inner rim & darkfield cytoplasm (center stays clear!)
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(breath, breath);
    ctx.translate(-cx, -cy);
    ctx.drawImage(cloudCanvas, 0, 0, size, size);
    ctx.restore();

    // 2. Resting cytoplasmic branching strands (thicker & brighter on 120px compact)
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let s = 0; s < strands.length; s++) {
      const st = strands[s];
      const pts = st.pts;
      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[i];
        const p1 = pts[i + 1];
        ctx.strokeStyle = compact
          ? `rgba(148, 222, 252, ${clamp(st.alphaBase * (1 - p0.t * 0.25), 0, 0.92)})`
          : `rgba(116, 204, 242, ${st.alphaBase * (1 - p0.t * 0.35)})`;
        ctx.lineWidth = Math.max(compact ? 0.82 : 0.55, p0.w);
        ctx.beginPath();
        ctx.moveTo(ox + p0.x * breath, oy + p0.y * breath);
        ctx.lineTo(ox + p1.x * breath, oy + p1.y * breath);
        ctx.stroke();
      }
    }

    // Additive light pass strictly for active pulse wave + scintillon sparks + membrane kisses
    ctx.globalCompositeOperation = 'lighter';

    if (activeU !== null || pulses.length > 0) {
      ctx.lineCap = 'butt';
      for (let s = 0; s < strands.length; s++) {
        const st = strands[s];
        const pts = st.pts;
        for (let i = 0; i < pts.length - 1; i++) {
          const p0 = pts[i];
          const p1 = pts[i + 1];
          const pf = combinedPulse((p0.d + p1.d) * 0.5, activeU);
          if (pf < 0.025) continue;

          const x0 = ox + p0.x * breath;
          const y0 = oy + p0.y * breath;
          const x1 = ox + p1.x * breath;
          const y1 = oy + p1.y * breath;

          ctx.strokeStyle = `rgba(38, 178, 242, ${clamp(pf * (compact ? 0.28 : 0.22), 0, 0.44)})`;
          ctx.lineWidth = Math.max(0.95, p0.w * 1.55);
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1);
          ctx.stroke();

          ctx.strokeStyle = `rgba(182, 236, 255, ${clamp(pf * (compact ? 0.62 : 0.52), 0, 0.72)})`;
          ctx.lineWidth = Math.max(0.5, p0.w * 0.62);
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1);
          ctx.stroke();
        }
      }
      ctx.lineCap = 'round';
    }

    // 3. Irregular scintillon sparks (varied size, spacing, and timing; restrained at peak!)
    for (let i = 0; i < scintillons.length; i++) {
      const sc = scintillons[i];
      const twinkle = reduced ? 1 : 0.68 + 0.32 * Math.sin(time * sc.speed + sc.phase);
      const pf = combinedPulse(clamp(sc.d + sc.delay, 0, 1), activeU, sc.durMul) * sc.peakScale;
      const a = clamp(sc.base * twinkle + pf * 0.68, 0, 0.88);
      if (a <= 0.04) continue;

      const sx = ox + sc.x * breath;
      const sy = oy + sc.y * breath;
      const r = sc.r * (1 + pf * 0.42);

      if (pf > 0.14) {
        const haloR = r * 2.55;
        const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, haloR);
        g.addColorStop(0, `rgba(202, 246, 255, ${a * 0.62})`);
        g.addColorStop(1, 'rgba(32, 162, 232, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(sx, sy, haloR, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = `rgba(224, 250, 255, ${a})`;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. Variable-thickness, variable-opacity membrane rim
    drawMembrane(ox, oy, breath, activeU);

    // 5. Dense off-centre core + scattering glow
    drawCoreAndGlow(ox, oy, breath, coreFlare, time);

    // 6. Longer (~¼ cell width), tapered, slowly waving tail
    drawTail(ox, oy, breath, time, reduced, activeU);

    ctx.globalCompositeOperation = 'source-over';
  }

  return { render, triggerPulse };
}
