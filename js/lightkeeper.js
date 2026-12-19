// Noctiluca Labs — Original Lightkeeper Particle Silhouette (Scene 7: The maker)
// Pure Canvas 2D, zero extra WebGL contexts, zero copied artwork/characters.
// Sculpted contrapposto figure built from fine translucent Noctiluca stardust,
// area-balanced SDF rim sampling (airy legs matching the luminous torso),
// organic cytoplasmic strand lines, an off-centre chest core, and a slender
// three-tined staff of light beneath a pearlescent underwater sun.

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / Math.max(1e-6, e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function smin(a, b, k) {
  const h = clamp(0.5 + (0.5 * (b - a)) / k, 0, 1);
  return b + (a - b) * h - k * h * (1 - h);
}

function sdEllipse(px, py, cx, cy, rx, ry) {
  const nx = (px - cx) / rx;
  const ny = (py - cy) / ry;
  const k0 = Math.hypot(nx, ny);
  if (k0 < 1e-6) return -Math.min(rx, ry);
  const k1 = Math.hypot(nx / rx, ny / ry);
  return (k0 * (k0 - 1)) / Math.max(1e-6, k1);
}

function sdTaperedCapsule(px, py, ax, ay, r0, bx, by, r1) {
  const pax = px - ax;
  const pay = py - ay;
  const bax = bx - ax;
  const bay = by - ay;
  const len2 = bax * bax + bay * bay;
  const h = len2 > 1e-7 ? clamp((pax * bax + pay * bay) / len2, 0, 1) : 0;
  const r = r0 + (r1 - r0) * h;
  return Math.hypot(pax - bax * h, pay - bay * h) - r;
}

// Normalized coordinates:
//   x: 0 is figure centerline (negative = viewer left / staff side, positive = viewer right / text side)
//   y: 0 is crown top, 1.0 is foot sole line
const STAFF_X = -0.246;
const CORE_X = -0.010;
const CORE_Y = 0.284;

function sampleBodySDF(x, y) {
  // Serene classical contrapposto — leaner, nobler sculptural proportions
  const head = sdEllipse(x, y, 0.008, 0.062, 0.044, 0.066);
  const jaw = sdTaperedCapsule(x, y, 0.008, 0.090, 0.028, 0.014, 0.118, 0.016);
  const neck = sdTaperedCapsule(x, y, 0.004, 0.116, 0.021, -0.001, 0.170, 0.029);

  // Softly sloped, dignified shoulders (never boxy)
  const trapsL = sdTaperedCapsule(x, y, -0.004, 0.156, 0.026, -0.098, 0.194, 0.030);
  const trapsR = sdTaperedCapsule(x, y, 0.004, 0.158, 0.026, 0.098, 0.206, 0.029);

  // Graceful V-taper torso -> slender waist -> balanced pelvis
  const chest = sdTaperedCapsule(x, y, -0.001, 0.214, 0.078, -0.003, 0.314, 0.064);
  const waist = sdTaperedCapsule(x, y, -0.003, 0.318, 0.060, -0.001, 0.422, 0.056);
  const pelvis = sdTaperedCapsule(x, y, -0.010, 0.440, 0.066, 0.012, 0.494, 0.070);

  // Viewer's LEFT arm (figure's right): open sweeping arc out to the slender staff
  const upperArmL = sdTaperedCapsule(x, y, -0.104, 0.196, 0.029, -0.190, 0.334, 0.022);
  const foreArmL = sdTaperedCapsule(x, y, -0.190, 0.334, 0.021, STAFF_X + 0.005, 0.252, 0.015);
  const handL = sdEllipse(x, y, STAFF_X + 0.005, 0.248, 0.018, 0.017);

  // Viewer's RIGHT arm (figure's left): calm, relaxed, slightly open
  const upperArmR = sdTaperedCapsule(x, y, 0.104, 0.208, 0.028, 0.132, 0.358, 0.021);
  const foreArmR = sdTaperedCapsule(x, y, 0.132, 0.358, 0.020, 0.148, 0.500, 0.014);
  const handR = sdEllipse(x, y, 0.151, 0.520, 0.012, 0.021);

  // Weight-bearing standing leg (viewer's left)
  const thighL = sdTaperedCapsule(x, y, -0.044, 0.474, 0.043, -0.046, 0.712, 0.028);
  const calfL = sdTaperedCapsule(x, y, -0.046, 0.716, 0.027, -0.049, 0.948, 0.016);
  const footL = sdTaperedCapsule(x, y, -0.049, 0.970, 0.017, -0.068, 0.988, 0.012);

  // Relaxed contrapposto leg (viewer's right, slightly stepped outward)
  const thighR = sdTaperedCapsule(x, y, 0.048, 0.490, 0.041, 0.082, 0.722, 0.027);
  const calfR = sdTaperedCapsule(x, y, 0.082, 0.726, 0.026, 0.102, 0.952, 0.016);
  const footR = sdTaperedCapsule(x, y, 0.102, 0.972, 0.016, 0.124, 0.988, 0.012);

  let d = smin(head, jaw, 0.016);
  d = smin(d, neck, 0.018);
  d = smin(d, trapsL, 0.028);
  d = smin(d, trapsR, 0.028);
  d = smin(d, chest, 0.028);
  d = smin(d, waist, 0.030);
  d = smin(d, pelvis, 0.028);

  const armL = smin(smin(upperArmL, foreArmL, 0.015), handL, 0.011);
  const armR = smin(smin(upperArmR, foreArmR, 0.015), handR, 0.011);
  d = smin(d, armL, 0.018);
  d = smin(d, armR, 0.018);

  const legL = smin(smin(thighL, calfL, 0.018), footL, 0.011);
  const legR = smin(smin(thighR, calfR, 0.018), footR, 0.011);
  d = smin(d, legL, 0.022);
  d = smin(d, legR, 0.022);
  return d;
}

// Whisper-light translucent coastal mantle trailing asymmetrically into sea mist
function sampleMantleSDF(x, y) {
  const m1 = sdTaperedCapsule(x, y, -0.068, 0.220, 0.034, -0.106, 0.545, 0.052);
  const m2 = sdTaperedCapsule(x, y, -0.106, 0.545, 0.048, -0.138, 0.855, 0.060);
  const m3 = sdTaperedCapsule(x, y, 0.070, 0.236, 0.028, 0.126, 0.590, 0.048);
  const m4 = sdTaperedCapsule(x, y, 0.126, 0.590, 0.042, 0.180, 0.835, 0.046);
  return Math.min(smin(m1, m2, 0.045), smin(m3, m4, 0.045));
}

function cubicPt(p0, p1, p2, p3, u) {
  const m = 1 - u;
  const mm = m * m;
  const uu = u * u;
  return {
    x: mm * m * p0.x + 3 * mm * u * p1.x + 3 * m * uu * p2.x + uu * u * p3.x,
    y: mm * m * p0.y + 3 * mm * u * p1.y + 3 * m * uu * p2.y + uu * u * p3.y
  };
}

// Slender sculpted three-tined staff paths (organic wave-crest curves)
const STAFF_BASE_Y = 1.012;
const STAFF_COLLAR_Y = 0.054;
const TINE_CURVES = [
  // Center tine (tallest, slender straight spire)
  {
    order: 0,
    fn: (u) => ({ x: STAFF_X, y: STAFF_COLLAR_Y - u * 0.208 })
  },
  // Left outer tine (wider, graceful sweeping wave arc)
  {
    order: 1,
    fn: (u) => cubicPt(
      { x: STAFF_X, y: STAFF_COLLAR_Y + 0.012 },
      { x: STAFF_X - 0.068, y: STAFF_COLLAR_Y - 0.008 },
      { x: STAFF_X - 0.066, y: STAFF_COLLAR_Y - 0.104 },
      { x: STAFF_X - 0.048, y: STAFF_COLLAR_Y - 0.168 },
      u
    )
  },
  // Right outer tine (mirror wave arc)
  {
    order: 2,
    fn: (u) => cubicPt(
      { x: STAFF_X, y: STAFF_COLLAR_Y + 0.012 },
      { x: STAFF_X + 0.068, y: STAFF_COLLAR_Y - 0.008 },
      { x: STAFF_X + 0.066, y: STAFF_COLLAR_Y - 0.104 },
      { x: STAFF_X + 0.048, y: STAFF_COLLAR_Y - 0.168 },
      u
    )
  }
];

function createFineGlowSprite(innerRGB, midRGB, size) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const gctx = c.getContext('2d');
  const half = size * 0.5;
  const grad = gctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, `rgba(${innerRGB}, 1)`);
  grad.addColorStop(0.18, `rgba(${midRGB}, 0.62)`);
  grad.addColorStop(0.46, `rgba(${midRGB}, 0.14)`);
  grad.addColorStop(1.0, `rgba(${midRGB}, 0)`);
  gctx.fillStyle = grad;
  gctx.fillRect(0, 0, size, size);
  return c;
}

function createPinpointSprite(rgb, size) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const gctx = c.getContext('2d');
  const half = size * 0.5;
  const grad = gctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.20, `rgba(${rgb}, 0.78)`);
  grad.addColorStop(0.42, `rgba(${rgb}, 0.08)`);
  grad.addColorStop(1.0, `rgba(${rgb}, 0)`);
  gctx.fillStyle = grad;
  gctx.fillRect(0, 0, size, size);
  return c;
}

export function createLightkeeper({ isMobile = false, seed = 71049 } = {}) {
  const targetCount = isMobile ? 900 : 2150;
  const rand = mulberry32(seed);

  // Crisp tiny stardust sprites -> delicate ethereal silhouette without additive blobs!
  const spriteCyan = createFineGlowSprite('212, 246, 255', '56, 204, 252', 24);
  const spritePin = createPinpointSprite('188, 236, 255', 20);
  const spriteWarm = createFineGlowSprite('255, 250, 238', '166, 230, 255', 24);

  const particles = [];
  const pushP = (p) => {
    particles.push({
      x: p.x,
      y: p.y,
      size: p.size,
      alpha: p.alpha,
      kind: p.kind, // 'rim' | 'body' | 'mantle' | 'staff' | 'tine' | 'water'
      tineIdx: p.tineIdx ?? -1,
      sprite: p.sprite ?? 'cyan',
      phase: rand() * Math.PI * 2,
      freq: 0.66 + rand() * 0.34, // ~6.3–9.5s calm idle loop
      driftX: p.driftX ?? 0.0032,
      driftY: p.driftY ?? 0.0024,
      sunOrder: clamp(1 - p.y, 0, 1.15),
      exitVX: (rand() - 0.5) * 0.24,
      exitVY: 0.14 + rand() * 0.30,
      gatherJitter: (rand() - 0.5) * 0.09
    });
  };

  function bodyNormal(x, y) {
    const e = 0.0035;
    const dx = sampleBodySDF(x + e, y) - sampleBodySDF(x - e, y);
    const dy = sampleBodySDF(x, y + e) - sampleBodySDF(x, y - e);
    const len = Math.hypot(dx, dy) || 1;
    return { nx: dx / len, ny: dy / len };
  }

  // 0. Dedicated serene head contour ring (crisp, noble, faceless!)
  const headRingCount = isMobile ? 42 : 76;
  for (let i = 0; i < headRingCount; i++) {
    const th = (Math.PI * 2 * i) / headRingCount + (rand() - 0.5) * 0.04;
    const cx = 0.008;
    const cy = 0.062;
    const rx = 0.044 + (rand() - 0.5) * 0.003;
    const ry = 0.064 + (rand() - 0.5) * 0.004;
    const px = cx + Math.cos(th) * rx;
    const py = cy + Math.sin(th) * ry;
    const topLit = clamp(-Math.sin(th) * 0.60 + 0.40, 0.18, 1.0);
    const rightLit = clamp(Math.cos(th) * 0.42 + 0.36, 0.14, 0.90);
    const lum = clamp(topLit * 0.58 + rightLit * 0.42, 0.26, 1.0);
    pushP({
      x: px,
      y: py,
      size: (isMobile ? 1.55 : 1.75) + lum * 1.15,
      alpha: clamp(0.28 + lum * 0.44, 0.22, 0.78),
      kind: 'rim',
      sprite: lum > 0.62 ? 'pin' : 'cyan',
      driftX: 0.0014,
      driftY: 0.0012
    });
  }

  // 1. Area-balanced sculptural rim particles (~50% of remaining budget)
  // Crucially lowers leg density & alpha so legs stay airy/translucent like the torso!
  const rimBudget = Math.round((targetCount - headRingCount) * 0.49);
  let tries = 0;
  let rimMade = 0;
  while (rimMade < rimBudget && tries < rimBudget * 110) {
    tries++;
    const x = -0.28 + rand() * 0.47;
    const y = 0.105 + rand() * 0.895;
    const d = sampleBodySDF(x, y);
    if (d > -0.008 && d < 0.0035) {
      // Gentle area balance: keep legs crisp but NOT over-packed white snow!
      const legAtten = y > 0.50 ? smoothstep(1.0, 0.46, y) * 0.55 + 0.45 : 1.0;
      if (y > 0.52 && rand() > legAtten) continue;

      const { nx, ny } = bodyNormal(x, y);
      const topLit = clamp(-ny * 0.58 + 0.40, 0.12, 1.0);
      const rightLit = clamp(nx * 0.34 + 0.34, 0, 0.62);
      const coreDist = Math.hypot(x - CORE_X, y - CORE_Y);
      const coreBoost = smoothstep(0.22, 0.02, coreDist) * 0.28;
      const footFade = 1 - smoothstep(0.88, 1.02, y) * 0.28;
      const lum = clamp((0.30 + topLit * 0.34 + rightLit * 0.22 + coreBoost) * footFade, 0.20, 0.96);

      const isSpark = rand() < 0.09;
      pushP({
        x,
        y,
        size: isSpark ? (isMobile ? 2.8 : 3.2) : (isMobile ? 1.45 : 1.55) + lum * (isMobile ? 1.35 : 1.65),
        alpha: clamp((isSpark ? 0.56 : 0.24 + lum * 0.34) * (y > 0.56 ? 0.72 : 0.96), 0.14, 0.74),
        kind: 'rim',
        sprite: isSpark || lum > 0.76 ? 'pin' : 'cyan',
        driftX: 0.0020 + (y > 0.62 ? 0.0026 : 0.0014),
        driftY: 0.0016
      });
      rimMade++;
    }
  }

  // 2. Translucent interior stardust motes (~24% of budget)
  // Denser near chest core & spine, whisper-sparse inside legs!
  const bodyBudget = Math.round((targetCount - headRingCount) * 0.23);
  let bodyMade = 0;
  tries = 0;
  while (bodyMade < bodyBudget && tries < bodyBudget * 60) {
    tries++;
    const x = -0.25 + rand() * 0.43;
    const y = 0.02 + rand() * 0.96;
    const d = sampleBodySDF(x, y);
    if (d < -0.007) {
      const coreDist = Math.hypot(x - CORE_X, y - CORE_Y);
      const spineDist = Math.abs(x + 0.002);
      const lowerThin = y > 0.50 ? 0.34 : 1.0;
      const keepProb = clamp(
        (0.20 + smoothstep(0.20, 0.02, coreDist) * 0.64 + smoothstep(0.055, 0.0, spineDist) * 0.22) * lowerThin,
        0.08,
        1.0
      );
      if (rand() > keepProb) continue;
      const coreGlow = smoothstep(0.18, 0.0, coreDist);
      const footFade = 1 - smoothstep(0.82, 0.99, y) * 0.50;
      pushP({
        x,
        y,
        size: (isMobile ? 1.25 : 1.35) + rand() * 1.45 + coreGlow * 1.5,
        alpha: clamp((0.10 + rand() * 0.16 + coreGlow * 0.26) * footFade, 0.08, 0.52),
        kind: 'body',
        sprite: coreGlow > 0.48 ? 'warm' : 'cyan',
        driftX: 0.0020,
        driftY: 0.0020
      });
      bodyMade++;
    }
  }

  // 3. Soft windswept coastal cloak / sea-mist mantle (~12% of budget)
  const mantleBudget = Math.round((targetCount - headRingCount) * 0.12);
  let mantleMade = 0;
  tries = 0;
  while (mantleMade < mantleBudget && tries < mantleBudget * 50) {
    tries++;
    const x = -0.22 + rand() * 0.46;
    const y = 0.21 + rand() * 0.69;
    const dm = sampleMantleSDF(x, y);
    const db = sampleBodySDF(x, y);
    if (dm < 0.010 && db > 0.001) {
      const edgeFade = smoothstep(0.010, -0.025, dm);
      const hemFade = 1 - smoothstep(0.66, 0.90, y);
      if (rand() > hemFade * 0.82 + 0.18) continue;
      pushP({
        x,
        y,
        size: (isMobile ? 1.3 : 1.4) + rand() * 1.65,
        alpha: clamp((0.06 + edgeFade * 0.14) * (0.35 + hemFade * 0.65), 0.05, 0.24),
        kind: 'mantle',
        sprite: 'cyan',
        driftX: x > 0 ? 0.0072 : 0.0046,
        driftY: 0.0036
      });
      mantleMade++;
    }
  }

  // 4. Slender staff shaft & delicate curved tines (~8% of budget)
  const staffBudget = Math.round((targetCount - headRingCount) * 0.045);
  for (let i = 0; i < staffBudget; i++) {
    const u = i / Math.max(1, staffBudget - 1);
    const y = STAFF_BASE_Y + (STAFF_COLLAR_Y - STAFF_BASE_Y) * u;
    const nearHand = smoothstep(0.04, 0.0, Math.abs(y - 0.250));
    pushP({
      x: STAFF_X + (rand() - 0.5) * 0.003,
      y,
      size: (isMobile ? 1.35 : 1.5) + rand() * 1.15 + nearHand * 1.1,
      alpha: clamp(0.28 + rand() * 0.22 + nearHand * 0.16, 0.20, 0.68),
      kind: 'staff',
      sprite: rand() < 0.45 ? 'pin' : 'cyan',
      driftX: 0.0008,
      driftY: 0.0008
    });
  }

  const tineBudgetEach = Math.round(((targetCount - headRingCount) * 0.035) / 3);
  TINE_CURVES.forEach((curve, tIdx) => {
    for (let i = 0; i < tineBudgetEach; i++) {
      const u = i / Math.max(1, tineBudgetEach - 1);
      const pt = curve.fn(u);
      const spread = (1 - u * 0.72) * 0.003;
      pushP({
        x: pt.x + (rand() - 0.5) * spread,
        y: pt.y + (rand() - 0.5) * spread,
        size: (isMobile ? 1.45 : 1.65) + (1 - u * 0.4) * 1.0 + (u > 0.90 ? 1.3 : 0),
        alpha: clamp(0.32 + (1 - u * 0.25) * 0.26, 0.22, 0.72),
        kind: 'tine',
        tineIdx: tIdx,
        sprite: u > 0.70 || rand() < 0.5 ? 'pin' : 'cyan',
        driftX: 0.0008,
        driftY: 0.0008
      });
    }
  });

  // 5. Standing-water shimmer & reflected stardust beneath feet (remaining budget)
  const waterCount = Math.max(48, targetCount - particles.length);
  for (let i = 0; i < waterCount; i++) {
    const spreadX = (rand() - 0.5) * (0.58 + rand() * 0.26);
    const depth = Math.pow(rand(), 1.35);
    const y = 0.994 + depth * 0.14;
    const centerBias = smoothstep(0.46, 0.0, Math.abs(spreadX + 0.04));
    const isStaffReflect = Math.abs(spreadX + 0.20) < 0.04;
    pushP({
      x: spreadX - 0.04,
      y,
      size: (isMobile ? 1.4 : 1.55) + rand() * 1.85,
      alpha: clamp((0.10 + centerBias * 0.26 + (isStaffReflect ? 0.14 : 0)) * (1 - depth * 0.80), 0.05, 0.36),
      kind: 'water',
      sprite: centerBias > 0.62 ? 'pin' : 'cyan',
      driftX: 0.0078,
      driftY: 0.0010
    });
  }

  // Organic cytoplasmic strand curves inside torso/arms/legs (echoing Noctiluca cell!)
  const BODY_STRANDS = [
    // Spine
    { pts: [{ x: 0.004, y: 0.124 }, { x: -0.003, y: 0.226 }, { x: CORE_X, y: CORE_Y }, { x: -0.002, y: 0.456 }], alpha: 0.36, lw: 1.05 },
    // Clavicle & viewer-left arm (out to staff grip)
    { pts: [{ x: 0.00, y: 0.180 }, { x: -0.104, y: 0.194 }, { x: -0.192, y: 0.334 }, { x: STAFF_X + 0.005, y: 0.250 }], alpha: 0.34, lw: 0.95 },
    // Clavicle & viewer-right arm
    { pts: [{ x: 0.00, y: 0.182 }, { x: 0.104, y: 0.206 }, { x: 0.134, y: 0.358 }, { x: 0.149, y: 0.512 }], alpha: 0.26, lw: 0.84 },
    // Standing leg gentle light filament
    { pts: [{ x: -0.038, y: 0.456 }, { x: -0.048, y: 0.668 }, { x: -0.048, y: 0.846 }, { x: -0.050, y: 0.974 }], alpha: 0.24, lw: 0.82 },
    // Relaxed leg gentle light filament
    { pts: [{ x: 0.042, y: 0.472 }, { x: 0.076, y: 0.684 }, { x: 0.094, y: 0.854 }, { x: 0.110, y: 0.974 }], alpha: 0.22, lw: 0.78 },
    // Cytoplasmic chest-core branches
    { pts: [{ x: CORE_X, y: CORE_Y }, { x: -0.048, y: 0.254 }, { x: -0.078, y: 0.220 }, { x: -0.102, y: 0.202 }], alpha: 0.26, lw: 0.72 },
    { pts: [{ x: CORE_X, y: CORE_Y }, { x: 0.040, y: 0.254 }, { x: 0.078, y: 0.226 }, { x: 0.100, y: 0.214 }], alpha: 0.24, lw: 0.70 },
    { pts: [{ x: CORE_X, y: CORE_Y }, { x: -0.044, y: 0.320 }, { x: -0.056, y: 0.372 }, { x: -0.050, y: 0.430 }], alpha: 0.22, lw: 0.68 },
    { pts: [{ x: CORE_X, y: CORE_Y }, { x: 0.038, y: 0.324 }, { x: 0.050, y: 0.382 }, { x: 0.042, y: 0.442 }], alpha: 0.20, lw: 0.66 },
    // Subtle flowing mantle edge strands (gentle outward curve, zero stiff straight lines)
    { pts: [{ x: -0.080, y: 0.278 }, { x: -0.106, y: 0.438 }, { x: -0.132, y: 0.618 }, { x: -0.158, y: 0.785 }], alpha: 0.08, lw: 0.56 },
    { pts: [{ x: 0.076, y: 0.308 }, { x: 0.118, y: 0.456 }, { x: 0.168, y: 0.625 }, { x: 0.204, y: 0.772 }], alpha: 0.07, lw: 0.52 }
  ];

  function drawStrand(ctx, curve, originX, originY, H, alpha, lw, driftXFn) {
    if (alpha <= 0.006) return;
    ctx.beginPath();
    const samples = 22;
    for (let i = 0; i <= samples; i++) {
      const u = i / samples;
      const pt = cubicPt(curve[0], curve[1], curve[2], curve[3], u);
      const wx = originX + (pt.x + driftXFn(u)) * H;
      const wy = originY + pt.y * H;
      if (i === 0) ctx.moveTo(wx, wy);
      else ctx.lineTo(wx, wy);
    }
    ctx.strokeStyle = `rgba(148, 228, 255, ${alpha})`;
    ctx.lineWidth = lw;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  function render(ctx, opts) {
    const {
      originX,
      originY,
      height: H,
      sunX = originX,
      sunY = originY - H * 0.22,
      sunRadius = H * 0.052,
      alpha = 1,
      time = 0,
      gather = 1,
      corePower = 1,
      tinePower = [1, 1, 1],
      disperse = 0,
      showSun = true,
      showBeam = true,
      staticMode = false
    } = opts;

    if (alpha <= 0.004 || H < 40) return;

    const idleT = staticMode ? 0 : time;
    const shimmerY = ((idleT / 8.4) % 1.0) * 1.35 - 0.15;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // 1. Feathered atmospheric downpour of light (NO hard triangle spotlight cone!)
    if (showBeam && alpha > 0.01) {
      const beamAlpha = alpha * (1 - disperse * 0.85) * smoothstep(0.0, 0.35, Math.max(gather, 0.35));
      if (beamAlpha > 0.01) {
        const showerH = originY + H * 1.06 - sunY;
        const showerR = Math.max(H * 0.52, showerH * 0.58);
        ctx.save();
        ctx.translate(sunX, sunY + showerH * 0.42);
        ctx.scale(0.68, 1.0);
        const gShower = ctx.createRadialGradient(0, -showerH * 0.26, sunRadius * 0.35, 0, 0, showerR);
        gShower.addColorStop(0.0, `rgba(210, 244, 255, ${0.15 * beamAlpha})`);
        gShower.addColorStop(0.30, `rgba(94, 206, 246, ${0.075 * beamAlpha})`);
        gShower.addColorStop(0.64, `rgba(28, 128, 198, ${0.025 * beamAlpha})`);
        gShower.addColorStop(1.0, 'rgba(6, 42, 92, 0)');
        ctx.fillStyle = gShower;
        ctx.beginPath();
        ctx.arc(0, 0, showerR, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // 2. Whisper translucent interior mass so silhouette holds softly from across the room
    const bodyFillAlpha = alpha * smoothstep(0.32, 0.92, gather) * (1 - smoothstep(0.05, 0.75, disperse));
    if (bodyFillAlpha > 0.01) {
      const gBack = ctx.createRadialGradient(
        originX + CORE_X * H,
        originY + CORE_Y * H,
        H * 0.015,
        originX,
        originY + 0.36 * H,
        H * 0.48
      );
      gBack.addColorStop(0.0, `rgba(42, 178, 236, ${0.11 * bodyFillAlpha})`);
      gBack.addColorStop(0.50, `rgba(14, 78, 138, ${0.045 * bodyFillAlpha})`);
      gBack.addColorStop(1.0, 'rgba(4, 22, 48, 0)');
      ctx.fillStyle = gBack;
      ctx.beginPath();
      ctx.arc(originX, originY + 0.36 * H, H * 0.48, 0, Math.PI * 2);
      ctx.fill();

      // Delicate serene halo around head (no facial features, calm top light)
      const headCY = originY + 0.062 * H;
      const gCrown = ctx.createRadialGradient(originX + 0.008 * H, headCY - H * 0.036, 0, originX + 0.008 * H, headCY, H * 0.095);
      gCrown.addColorStop(0.0, `rgba(218, 246, 255, ${0.13 * bodyFillAlpha})`);
      gCrown.addColorStop(1.0, 'rgba(32, 138, 208, 0)');
      ctx.fillStyle = gCrown;
      ctx.beginPath();
      ctx.arc(originX + 0.008 * H, headCY, H * 0.095, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Organic curved water ripples & standing reflection pool (no straight ruler lines!)
    const poolAlpha = alpha * smoothstep(0.10, 0.55, gather) * (1 - disperse * 0.85);
    if (poolAlpha > 0.01) {
      const poolX = originX - H * 0.04;
      const poolY = originY + H * 1.008;
      const poolGrad = ctx.createRadialGradient(poolX, poolY, H * 0.01, poolX, poolY, H * 0.38);
      poolGrad.addColorStop(0.0, `rgba(144, 230, 255, ${0.15 * poolAlpha})`);
      poolGrad.addColorStop(0.45, `rgba(34, 140, 206, ${0.07 * poolAlpha})`);
      poolGrad.addColorStop(1.0, 'rgba(6, 48, 96, 0)');
      ctx.fillStyle = poolGrad;
      ctx.save();
      ctx.translate(poolX, poolY);
      ctx.scale(1.0, 0.14);
      ctx.beginPath();
      ctx.arc(0, 0, H * 0.38, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Delicate concentric perspective ripple arcs around feet + staff base
      const ripples = [
        { cx: originX + 0.02 * H, cy: poolY, rx: 0.21 * H, ry: 0.022 * H, op: 0.19 },
        { cx: originX + 0.01 * H, cy: poolY + 0.008 * H, rx: 0.34 * H, ry: 0.036 * H, op: 0.11 },
        { cx: originX + STAFF_X * H, cy: poolY + 0.004 * H, rx: 0.078 * H, ry: 0.010 * H, op: 0.24 }
      ];
      ripples.forEach((rp, idx) => {
        const breathe = staticMode ? 1 : 0.96 + 0.04 * Math.sin(idleT * 0.8 + idx * 1.9);
        ctx.save();
        ctx.translate(rp.cx, rp.cy);
        ctx.scale(1, rp.ry / rp.rx);
        ctx.beginPath();
        ctx.arc(0, 0, rp.rx * breathe, 0.08 * Math.PI, 0.92 * Math.PI);
        ctx.strokeStyle = `rgba(176, 234, 255, ${rp.op * poolAlpha})`;
        ctx.lineWidth = 1.05;
        ctx.stroke();
        ctx.restore();
      });
    }

    // 4. Organic Noctiluca cytoplasmic strand lines (spine, shoulders, arms, legs, chest branches)
    const strandAlphaBase = alpha * smoothstep(0.30, 0.90, gather) * (1 - smoothstep(0.04, 0.65, disperse));
    if (strandAlphaBase > 0.01) {
      BODY_STRANDS.forEach((s, idx) => {
        const driftFn = (u) => (staticMode ? 0 : Math.sin(idleT * 0.78 + idx * 0.9 + u * 2.4) * 0.0020 * u);
        drawStrand(ctx, s.pts, originX, originY, H, s.alpha * strandAlphaBase * (0.65 + 0.35 * corePower), s.lw, driftFn);
      });

      // Slender tapered light scepter shaft
      const staffVis = smoothstep(0.28, 0.72, gather) * (1 - smoothstep(0.10, 0.72, disperse));
      if (staffVis > 0.01) {
        const sx = originX + STAFF_X * H;
        const syTop = originY + STAFF_COLLAR_Y * H;
        const syBot = originY + STAFF_BASE_Y * H;
        ctx.beginPath();
        ctx.moveTo(sx, syBot);
        ctx.lineTo(sx, syTop);
        ctx.strokeStyle = `rgba(82, 212, 255, ${0.26 * staffVis * alpha})`;
        ctx.lineWidth = isMobile ? 2.0 : 2.6;
        ctx.lineCap = 'round';
        ctx.stroke();
        ctx.strokeStyle = `rgba(240, 252, 255, ${0.78 * staffVis * alpha})`;
        ctx.lineWidth = isMobile ? 0.8 : 1.0;
        ctx.stroke();

        // Delicate collar pearl bead
        const collarR = isMobile ? 6.5 : 8.5;
        ctx.drawImage(spriteWarm, sx - collarR, syTop - collarR, collarR * 2, collarR * 2);
      }

      // Delicate sea-glass curved tines (halved thickness so they never read as chunky fork!)
      TINE_CURVES.forEach((curve, tIdx) => {
        const tp = clamp(tinePower[tIdx] ?? 1, 0, 1);
        const tv = tp * staffVis * alpha;
        if (tv <= 0.01) return;
        ctx.beginPath();
        const segs = 20;
        for (let i = 0; i <= segs; i++) {
          const u = (i / segs) * tp;
          const pt = curve.fn(u);
          const wx = originX + pt.x * H;
          const wy = originY + pt.y * H;
          if (i === 0) ctx.moveTo(wx, wy);
          else ctx.lineTo(wx, wy);
        }
        ctx.lineCap = 'round';
        ctx.strokeStyle = `rgba(74, 210, 255, ${0.28 * tv})`;
        ctx.lineWidth = isMobile ? 2.0 : 2.5;
        ctx.stroke();
        ctx.strokeStyle = `rgba(246, 253, 255, ${0.88 * tv})`;
        ctx.lineWidth = isMobile ? 0.85 : 1.05;
        ctx.stroke();

        // Quiet glowing bead at each tine tip
        const tip = curve.fn(tp);
        const tipR = (isMobile ? 6.5 : 8.5) * (0.72 + 0.28 * tp);
        ctx.globalAlpha = tv * 0.9;
        ctx.drawImage(spritePin, originX + tip.x * H - tipR, originY + tip.y * H - tipR, tipR * 2, tipR * 2);
        ctx.globalAlpha = 1;
      });
    }

    // 5. Fine Noctiluca stardust particles (2,150 desktop / 900 mobile)
    const sunNormX = (sunX - originX) / H;
    const sunNormY = (sunY - originY) / H;

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      let gStart = (1 - clamp(p.sunOrder, 0, 1)) * 0.56 + p.gatherJitter * 0.5;
      if (p.kind === 'water') gStart = 0.04;
      if (p.kind === 'staff') gStart = 0.24 + (1 - clamp(p.y, 0, 1)) * 0.34;
      if (p.kind === 'tine') gStart = 0.54;
      const gT = smoothstep(gStart, gStart + 0.34, gather);
      if (gT <= 0.01) continue;

      let tineMul = 1;
      if (p.kind === 'tine') {
        tineMul = clamp(tinePower[p.tineIdx] ?? 1, 0, 1);
        if (tineMul <= 0.01) continue;
      }

      const eG = gT * gT * (3 - 2 * gT);
      let lx = sunNormX + (p.x - sunNormX) * eG;
      let ly = sunNormY + (p.y - sunNormY) * eG;

      if (!staticMode) {
        lx += Math.sin(idleT * p.freq + p.phase) * p.driftX;
        ly += Math.cos(idleT * p.freq * 0.88 + p.phase * 1.3) * p.driftY;
      }

      const dispEase = disperse * disperse;
      if (dispEase > 0.0005) {
        lx += p.exitVX * dispEase * 1.15;
        ly += p.exitVY * dispEase * 1.45 + dispEase * 0.42;
      }

      const sx = originX + lx * H;
      const sy = originY + ly * H;
      const shimmer = staticMode
        ? 1
        : 0.84 + 0.16 * Math.sin(idleT * p.freq * 1.4 + p.phase) + 0.20 * smoothstep(0.14, 0.0, Math.abs(p.y - shimmerY));
      const pAlpha = clamp(p.alpha * eG * tineMul * alpha * (1 - smoothstep(0.32, 1.0, disperse)) * shimmer, 0, 1);
      if (pAlpha <= 0.012) continue;

      const rad = p.size * (0.70 + 0.30 * eG);
      const sp = p.sprite === 'pin' ? spritePin : p.sprite === 'warm' ? spriteWarm : spriteCyan;
      ctx.globalAlpha = pAlpha;
      ctx.drawImage(sp, sx - rad, sy - rad, rad * 2, rad * 2);
    }
    ctx.globalAlpha = 1;

    // 6. Luminous off-centre chest core (Noctiluca cell nucleus inside the Lightkeeper)
    const cVis = corePower * smoothstep(0.38, 0.82, gather) * (1 - smoothstep(0.08, 0.70, disperse)) * alpha;
    if (cVis > 0.01) {
      const cx = originX + CORE_X * H;
      const cy = originY + CORE_Y * H;
      const breath = staticMode ? 1 : 0.94 + 0.06 * Math.sin(idleT * 0.92);
      const rOuter = H * 0.118 * breath;
      const gCore = ctx.createRadialGradient(cx, cy, 0, cx, cy, rOuter);
      gCore.addColorStop(0.0, `rgba(255, 254, 248, ${0.98 * cVis})`);
      gCore.addColorStop(0.13, `rgba(210, 248, 255, ${0.74 * cVis})`);
      gCore.addColorStop(0.36, `rgba(62, 206, 255, ${0.28 * cVis})`);
      gCore.addColorStop(1.0, 'rgba(12, 82, 148, 0)');
      ctx.fillStyle = gCore;
      ctx.beginPath();
      ctx.arc(cx, cy, rOuter, 0, Math.PI * 2);
      ctx.fill();
    }

    // 7. Pearlescent overhead underwater sun (soft atmospheric halo, ZERO hard white ball!)
    if (showSun && alpha > 0.01) {
      const sunDropY = sunY + disperse * H * 0.92;
      const sunAlpha = alpha * (1 - smoothstep(0.75, 1.0, disperse) * 0.45);
      const breath = staticMode ? 1 : 0.96 + 0.04 * Math.sin(idleT * 0.74);
      const haloR = sunRadius * 6.2 * breath;
      const gSunHalo = ctx.createRadialGradient(sunX, sunDropY, 0, sunX, sunDropY, haloR);
      gSunHalo.addColorStop(0.0, `rgba(255, 252, 244, ${0.94 * sunAlpha})`);
      gSunHalo.addColorStop(0.10, `rgba(232, 248, 255, ${0.58 * sunAlpha})`);
      gSunHalo.addColorStop(0.26, `rgba(116, 214, 248, ${0.22 * sunAlpha})`);
      gSunHalo.addColorStop(0.55, `rgba(26, 118, 184, ${0.07 * sunAlpha})`);
      gSunHalo.addColorStop(1.0, 'rgba(4, 28, 66, 0)');
      ctx.fillStyle = gSunHalo;
      ctx.beginPath();
      ctx.arc(sunX, sunDropY, haloR, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  return {
    particleCount: particles.length,
    render
  };
}
