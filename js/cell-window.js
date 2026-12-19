// Noctiluca Labs — Canvas 2D Cell-Window Membrane Frame
// Draws the settled Noctiluca cell opened into a soft rounded rectangular window:
//   - Variable-thickness, variable-opacity continuous membrane (brightest near core, faint opposite)
//   - Dense glowing off-centre core perched right on the chosen corner sulcus notch
//   - Short delicate branching corner filaments strictly OUTSIDE the screenshot interior
//   - Flared, tapered tail growing smoothly out of the notch into the dark water
// Zero WebGL contexts, zero heavy blur filters, zero particles or strokes over the screenshot.

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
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

// Sample a rounded rectangle perimeter clockwise starting at top edge,
// with a subtle organic sulcus notch indented near the core corner.
function sampleRoundedRect(w, h, r, pad, corner, samples = 240) {
  const rad = Math.min(r, w * 0.42, h * 0.42);
  const cx = pad + w * 0.5;
  const cy = pad + h * 0.5;
  const hw = w * 0.5;
  const hh = h * 0.5;

  // Target corner center & outward diagonal direction
  const corners = {
    'top-left':     { x: pad + rad,     y: pad + rad,     ang: -Math.PI * 0.75 },
    'top-right':    { x: pad + w - rad, y: pad + rad,     ang: -Math.PI * 0.25 },
    'bottom-right': { x: pad + w - rad, y: pad + h - rad, ang: Math.PI * 0.25 },
    'bottom-left':  { x: pad + rad,     y: pad + h - rad, ang: Math.PI * 0.75 }
  };
  const target = corners[corner] || corners['top-right'];
  const coreBaseX = target.x + Math.cos(target.ang) * (rad * 1.02);
  const coreBaseY = target.y + Math.sin(target.ang) * (rad * 1.02);

  // Build exact polyline along straight edges + circular corner arcs
  const pts = [];
  const straight = (x0, y0, x1, y1, steps) => {
    for (let i = 0; i < steps; i++) {
      const t = i / steps;
      pts.push({ x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t });
    }
  };
  const arc = (acx, acy, a0, a1, steps) => {
    for (let i = 0; i < steps; i++) {
      const a = a0 + (a1 - a0) * (i / steps);
      pts.push({ x: acx + Math.cos(a) * rad, y: acy + Math.sin(a) * rad });
    }
  };

  const sArc = 20;
  const sH = Math.max(24, Math.round(samples * 0.28));
  const sV = Math.max(14, Math.round(samples * 0.14));

  straight(pad + rad, pad, pad + w - rad, pad, sH);
  arc(pad + w - rad, pad + rad, -Math.PI * 0.5, 0, sArc);
  straight(pad + w, pad + rad, pad + w, pad + h - rad, sV);
  arc(pad + w - rad, pad + h - rad, 0, Math.PI * 0.5, sArc);
  straight(pad + w - rad, pad + h, pad + rad, pad + h, sH);
  arc(pad + rad, pad + h - rad, Math.PI * 0.5, Math.PI, sArc);
  straight(pad, pad + h - rad, pad, pad + rad, sV);
  arc(pad + rad, pad + rad, Math.PI, Math.PI * 1.5, sArc);

  // Compute smooth normals, directional luminance, and gentle corner notch indentation
  const out = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const prev = pts[(i - 1 + n) % n];
    const next = pts[(i + 1) % n];
    const tx = next.x - prev.x;
    const ty = next.y - prev.y;
    const tl = Math.max(1e-4, Math.hypot(tx, ty));
    // Outward normal for clockwise traversal on screen coords (+Y down)
    const nx = ty / tl;
    const ny = -tx / tl;

    const angFromCenter = Math.atan2(p.y - cy, p.x - cx);
    const coreAng = Math.atan2(coreBaseY - cy, coreBaseX - cx);
    const dirFactor = 0.5 + 0.5 * Math.cos(wrapPi(angFromCenter - coreAng));

    const distToCore = Math.hypot(p.x - coreBaseX, p.y - coreBaseY);
    const notch = Math.exp(-Math.pow(distToCore / (rad * 0.92), 2)) * 1.0;

    // Subtle organic living edge micro-wave (very gentle so screenshots remain sharp & flat!)
    const micro = Math.sin(angFromCenter * 5.0) * 0.45 + Math.cos(angFromCenter * 3.0) * 0.55;
    const ox = p.x + nx * (micro - notch * 2.6);
    const oy = p.y + ny * (micro - notch * 2.6);

    const lum = clamp(Math.pow(dirFactor, 1.45) * 0.86 + notch * 0.36 + 0.12, 0.12, 1.0);
    out.push({ x: ox, y: oy, nx, ny, lum, notch });
  }

  return { pts: out, coreX: coreBaseX, coreY: coreBaseY, cornerAng: target.ang, cx, cy };
}

function traceClosed(ctx, pts, reverse = false) {
  const n = pts.length;
  const get = (i) => pts[reverse ? (n - 1 - (i % n)) : (i % n)];
  const pLast = get(n - 1);
  const pFirst = get(0);
  ctx.moveTo((pLast.x + pFirst.x) * 0.5, (pLast.y + pFirst.y) * 0.5);
  for (let i = 0; i < n; i++) {
    const p0 = get(i);
    const p1 = get(i + 1);
    ctx.quadraticCurveTo(p0.x, p0.y, (p0.x + p1.x) * 0.5, (p0.y + p1.y) * 0.5);
  }
  ctx.closePath();
}

export function renderCellWindow(canvas, options = {}) {
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return;

  const w = Math.max(120, Math.round(options.width || 340));
  const h = Math.max(72, Math.round(options.height || 162));
  const radius = options.radius ?? 22;
  const pad = options.pad ?? 46;
  const corner = options.corner || 'top-right';
  const seed = options.seed ?? 42;
  const tailScale = options.tailScale ?? 1.0;
  const compact = w < 300 || options.compact;
  const rng = createRng(seed);

  const cw = w + pad * 2;
  const ch = h + pad * 2;
  const dpr = Math.min(window.devicePixelRatio || 1, compact ? 2.5 : 2.0);

  canvas.width = Math.round(cw * dpr);
  canvas.height = Math.round(ch * dpr);
  canvas.style.width = `${cw}px`;
  canvas.style.height = `${ch}px`;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cw, ch);

  const geo = sampleRoundedRect(w, h, radius, pad, corner, compact ? 180 : 240);
  const pts = geo.pts;
  const baseThick = compact ? 1.55 : 2.25;

  const outer = pts.map((p) => {
    const hw = baseThick * (0.28 + 0.96 * p.lum);
    return { x: p.x + p.nx * (hw * 0.95), y: p.y + p.ny * (hw * 0.95) };
  });
  const inner = pts.map((p) => {
    const hw = baseThick * (0.22 + 0.56 * p.lum);
    return { x: p.x - p.nx * (hw * 0.35), y: p.y - p.ny * (hw * 0.35) };
  });

  // 1. Wide soft outer translucent rim glow strictly around membrane perimeter
  const farX = geo.cx - Math.cos(geo.cornerAng) * (w * 0.62);
  const farY = geo.cy - Math.sin(geo.cornerAng) * (h * 0.72);
  const litX = geo.coreX;
  const litY = geo.coreY;

  ctx.save();
  ctx.beginPath();
  traceClosed(ctx, pts, false);
  const glowGrad = ctx.createLinearGradient(litX, litY, farX, farY);
  glowGrad.addColorStop(0, 'rgba(116, 212, 250, 0.34)');
  glowGrad.addColorStop(0.42, 'rgba(54, 162, 218, 0.18)');
  glowGrad.addColorStop(1, 'rgba(34, 112, 172, 0.09)');
  ctx.strokeStyle = glowGrad;
  ctx.lineWidth = compact ? 5.0 : 7.5;
  ctx.stroke();

  // 2. Seamless variable-thickness translucent membrane annulus (bright at core corner, faint opposite)
  const wallGrad = ctx.createLinearGradient(litX, litY, farX, farY);
  wallGrad.addColorStop(0, 'rgba(222, 248, 255, 0.94)');
  wallGrad.addColorStop(0.28, 'rgba(154, 224, 252, 0.76)');
  wallGrad.addColorStop(0.68, 'rgba(84, 182, 232, 0.42)');
  wallGrad.addColorStop(1, 'rgba(62, 146, 204, 0.26)');
  ctx.beginPath();
  traceClosed(ctx, outer, false);
  traceClosed(ctx, inner, true);
  ctx.fillStyle = wallGrad;
  ctx.fill('evenodd');

  // 3. Delicate short cytoplasmic branching corner tendrils strictly OUTSIDE the screenshot frame
  const coreX = geo.coreX + Math.cos(geo.cornerAng) * (compact ? 2.5 : 3.5);
  const coreY = geo.coreY + Math.sin(geo.cornerAng) * (compact ? 2.5 : 3.5);

  const tendrilCount = compact ? 4 : 7;
  ctx.lineCap = 'round';
  for (let i = 0; i < tendrilCount; i++) {
    const spread = (i / Math.max(1, tendrilCount - 1) - 0.5) * 1.95;
    const ang = geo.cornerAng + spread + (rng() - 0.5) * 0.18;
    const len = (compact ? 14 : 20) + rng() * (compact ? 14 : 22);
    const ex = coreX + Math.cos(ang) * len;
    const ey = coreY + Math.sin(ang) * len;
    const mx = coreX + Math.cos(ang + (rng() - 0.5) * 0.32) * (len * 0.55);
    const my = coreY + Math.sin(ang + (rng() - 0.5) * 0.32) * (len * 0.55);

    const tg = ctx.createLinearGradient(coreX, coreY, ex, ey);
    tg.addColorStop(0, 'rgba(196, 240, 255, 0.62)');
    tg.addColorStop(0.55, 'rgba(108, 204, 246, 0.28)');
    tg.addColorStop(1, 'rgba(56, 162, 218, 0.0)');
    ctx.strokeStyle = tg;
    ctx.lineWidth = compact ? 0.9 : 1.15;
    ctx.beginPath();
    ctx.moveTo(coreX, coreY);
    ctx.quadraticCurveTo(mx, my, ex, ey);
    ctx.stroke();

    // Rare tiny pinpoint scintillon speck along outer corner tendril
    if (rng() > 0.52) {
      ctx.fillStyle = `rgba(220, 250, 255, ${0.42 + rng() * 0.38})`;
      ctx.beginPath();
      ctx.arc(mx, my, compact ? 0.75 : 1.0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 4. Flared tapered tail growing smoothly out of the corner sulcus notch into dark water
  const tailLen = (compact ? 28 : 66) * tailScale;
  const outAng = compact
    ? (corner === 'top-left' ? -Math.PI * 0.50 : corner === 'bottom-right' ? Math.PI * 0.48 : -Math.PI * 0.48)
    : geo.cornerAng + (corner === 'top-left' ? -0.22 : corner === 'bottom-right' ? 0.16 : -0.18);
  const cosO = Math.cos(outAng);
  const sinO = Math.sin(outAng);
  const perpX = -sinO;
  const perpY = cosO;
  const segs = 26;
  const tailPts = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const curveDir = corner === 'top-left' ? -1 : 1;
    const sCurve = Math.sin(t * Math.PI * 1.15 - 0.18) * 0.22 * tailLen * t * curveDir;
    tailPts.push({
      x: coreX + cosO * tailLen * t + perpX * sCurve,
      y: coreY + sinO * tailLen * t + perpY * sCurve,
      t
    });
  }

  const traceTail = (maxHW, flareMul) => {
    const left = [];
    const right = [];
    for (let i = 0; i < tailPts.length; i++) {
      const p = tailPts[i];
      const prev = tailPts[Math.max(0, i - 1)];
      const next = tailPts[Math.min(tailPts.length - 1, i + 1)];
      const tx = next.x - prev.x;
      const ty = next.y - prev.y;
      const tl = Math.max(1e-4, Math.hypot(tx, ty));
      const nx = -ty / tl;
      const ny = tx / tl;
      const rootFlare = 1 + Math.pow(1 - clamp(p.t / 0.28, 0, 1), 1.65) * flareMul;
      const hw = Math.max(0.22, maxHW * rootFlare * Math.pow(1 - p.t, 0.85));
      left.push({ x: p.x + nx * hw, y: p.y + ny * hw });
      right.push({ x: p.x - nx * hw, y: p.y - ny * hw });
    }
    ctx.beginPath();
    ctx.moveTo(left[0].x, left[0].y);
    for (let i = 1; i < left.length; i++) ctx.lineTo(left[i].x, left[i].y);
    for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(right[i].x, right[i].y);
    ctx.closePath();
  };

  const tip = tailPts[tailPts.length - 1];
  const gSheath = ctx.createLinearGradient(coreX, coreY, tip.x, tip.y);
  gSheath.addColorStop(0, 'rgba(116, 212, 250, 0.0)');
  gSheath.addColorStop(0.14, 'rgba(116, 212, 250, 0.50)');
  gSheath.addColorStop(0.68, 'rgba(72, 182, 236, 0.28)');
  gSheath.addColorStop(1, 'rgba(60, 164, 222, 0.04)');
  traceTail(compact ? 2.6 : 3.6, 1.1);
  ctx.fillStyle = gSheath;
  ctx.fill();

  const gCoreTail = ctx.createLinearGradient(coreX, coreY, tip.x, tip.y);
  gCoreTail.addColorStop(0, 'rgba(224, 248, 255, 0.0)');
  gCoreTail.addColorStop(0.14, 'rgba(226, 250, 255, 0.88)');
  gCoreTail.addColorStop(0.70, 'rgba(176, 232, 252, 0.62)');
  gCoreTail.addColorStop(1, 'rgba(128, 212, 248, 0.08)');
  traceTail(compact ? 1.25 : 1.55, 0.85);
  ctx.fillStyle = gCoreTail;
  ctx.fill();

  // 5. Punch clean hole inside the rounded screenshot aperture so ZERO core/halo pixels sit over the screenshot
  const innerRad = Math.max(4, radius - 1.5);
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  ctx.moveTo(pad + innerRad, pad);
  ctx.lineTo(pad + w - innerRad, pad);
  ctx.quadraticCurveTo(pad + w, pad, pad + w, pad + innerRad);
  ctx.lineTo(pad + w, pad + h - innerRad);
  ctx.quadraticCurveTo(pad + w, pad + h, pad + w - innerRad, pad + h);
  ctx.lineTo(pad + innerRad, pad + h);
  ctx.quadraticCurveTo(pad, pad + h, pad, pad + h - innerRad);
  ctx.lineTo(pad, pad + innerRad);
  ctx.quadraticCurveTo(pad, pad, pad + innerRad, pad);
  ctx.closePath();
  ctx.fill();

  // 6. Glowing dense Noctiluca corner core perched right on the outer corner notch
  ctx.globalCompositeOperation = 'source-over';
  const haloR = compact ? 22 : 30;
  const gHalo = ctx.createRadialGradient(coreX, coreY, 0, coreX, coreY, haloR);
  gHalo.addColorStop(0, 'rgba(186, 242, 255, 0.44)');
  gHalo.addColorStop(0.32, 'rgba(54, 182, 242, 0.24)');
  gHalo.addColorStop(0.68, 'rgba(16, 92, 162, 0.08)');
  gHalo.addColorStop(1, 'rgba(2, 12, 28, 0)');
  ctx.fillStyle = gHalo;
  ctx.beginPath();
  ctx.arc(coreX, coreY, haloR, 0, Math.PI * 2);
  ctx.fill();

  const nR = compact ? 7.5 : 10.2;
  const gNuc = ctx.createRadialGradient(coreX, coreY, 0, coreX, coreY, nR);
  gNuc.addColorStop(0, 'rgba(244, 254, 255, 0.96)');
  gNuc.addColorStop(0.45, 'rgba(166, 230, 254, 0.72)');
  gNuc.addColorStop(0.80, 'rgba(66, 174, 230, 0.24)');
  gNuc.addColorStop(1, 'rgba(16, 84, 148, 0)');
  ctx.fillStyle = gNuc;
  ctx.beginPath();
  ctx.arc(coreX, coreY, nR, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}
