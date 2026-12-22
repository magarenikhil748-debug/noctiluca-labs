// Noctiluca Labs — Four Cliff & Sky Variations on Locked /f1 (Moonlit Slate) Ocean
// Ocean waves, wet volcanic sand, cyan swash, camera glide, and underwater plunge
// are 100% IDENTICAL to /c3 & /f1.
// ONLY the cliff silhouette and sky (stars / distant storm lightning) vary:
//   0 (/h1): Exact selected /f1 baseline (unchanged)
//   1 (/h2): Starlit Ridge (stronger stepped volcanic headland + crisp sparse starfield)
//   2 (/h3): Distant Storm (broad commanding basalt escarpment + subtle distant sheet lightning)
//   3 (/h4): Monolith & Sky (twin-tiered sea-stack cape + refined stars + soft horizon heat lightning)

import {
  clamp,
  lerp,
  smoothstep,
  normalize3,
  sub3,
  cross3,
  mat4Perspective,
  mat4LookAt,
  mat4Multiply,
  intersectOceanPlane
} from './camera-math.js';

const MAX_WAKE = 16;

export const HERO_VARIANTS = [
  { id: 1, slug: 'h1', mode: 0, label: 'Selected Baseline' },
  { id: 2, slug: 'h2', mode: 1, label: 'Starlit Ridge' },
  { id: 3, slug: 'h3', mode: 2, label: 'Distant Storm' },
  { id: 4, slug: 'h4', mode: 3, label: 'Monolith & Sky' }
];

export function findHeroStackCrest() {
  let bestY = -Infinity;
  let best = [59.0, 22.0, -114.0];
  for (let z = -121; z <= -107; z += 0.25) {
    for (let x = 53; x <= 65; x += 0.25) {
      const y = headlandHeight(x, z, 1);
      if (y > bestY) {
        bestY = y;
        best = [x, y, z];
      }
    }
  }
  return best;
}

export const DAWN_SUN_DIR = normalize3([0.24, 0.088, -0.967]);
function computeHeroCamera(progress, time, px, py, isMobile, dawn = 0, preDawn = 0) {
  const p = clamp(progress, 0, 1);
  const moveT = smoothstep(0.0, 0.72, p);
  const diveT = smoothstep(0.74, 0.98, p);

  const swayX = Math.sin(time * 0.20) * 0.36 + px * 1.1;
  const swayY = Math.cos(time * 0.16) * 0.18 - py * 0.5;
  const m = isMobile ? [0.0, 2.0, 5.0] : [0.0, 0.0, 0.0];

  const heroEye0 = [
    -8.0 + m[0] + swayX,
    8.6 + m[1] + swayY,
    39.0 + m[2]
  ];
  const heroTarget0 = [
    6.0 + swayX * 0.2,
    0.6,
    -46.0
  ];

  let eye = [
    lerp(-8.0, -4.5, moveT) + m[0] + swayX,
    lerp(8.6, 6.8, moveT) + m[1] + swayY,
    lerp(39.0, 29.0, moveT) + m[2]
  ];
  let target = [
    lerp(6.0, 6.5, moveT) + swayX * 0.2,
    lerp(0.6, 0.5, moveT),
    lerp(-46.0, -50.0, moveT)
  ];

  let effDive = diveT;
  if (diveT > 0.001) {
    const e = diveT * diveT * (3 - 2 * diveT);
    eye = [lerp(eye[0], -1.0, e), lerp(eye[1], -5.4, e), lerp(eye[2], -4.0, e)];
    target = [lerp(target[0], 1.0, e), lerp(target[1], 2.2, e), lerp(target[2], -44.0, e)];
  }

  const pd = clamp(preDawn, 0, 1);
  const d = clamp(dawn, 0, 1);

  if (pd > 0.001 || d > 0.001) {
    const pdEye = isMobile
      ? [-6.5 + swayX * 0.28, 9.2 + swayY * 0.20, 60.0]
      : [-8.0 + swayX * 0.35, 8.6 + swayY * 0.25, 56.0];
    const pdTarget = isMobile
      ? [18.5 + swayX * 0.08, -26.5, -48.0]
      : [10.0 + swayX * 0.10, -19.5, -48.0];

    const surfHideNight = 1.0; // preserved; gated on uPreDawn/uDawn inside pd branch
    if (pd > 0.001) {
      const pdE = pd * pd * (3 - 2 * pd);
      const yPhase = smoothstep(0.08, 0.62, pd);
      const zPhase = smoothstep(0.05, 0.86, pd);
      const lookPhase = smoothstep(0.12, 0.88, pd);
      const riseLook = Math.sin(lookPhase * Math.PI) * 1.4;
      eye = [
        lerp(-1.0, pdEye[0], zPhase),
        lerp(-5.4, pdEye[1], yPhase),
        lerp(-4.0, pdEye[2], zPhase)
      ];
      target = [
        lerp(1.0, pdTarget[0], lookPhase),
        lerp(2.2, pdTarget[1], yPhase) + riseLook,
        lerp(-44.0, pdTarget[2], zPhase)
      ];
      effDive = Math.min(effDive, 1.0 - smoothstep(0.02, 0.42, pd));
    }

    if (d > 0.001) {
      const riseE = d * d * (3 - 2 * d);
      // Dawn uses the EXACT Hero scroll-0 camera framing & horizon height
      const startEye = pd > 0.001 ? eye : heroEye0;
      const startTarget = pd > 0.001 ? target : heroTarget0;
      eye = [
        lerp(startEye[0], heroEye0[0], riseE),
        lerp(startEye[1], heroEye0[1], riseE),
        lerp(startEye[2], heroEye0[2], riseE)
      ];
      target = [
        lerp(startTarget[0], heroTarget0[0], riseE),
        lerp(startTarget[1], heroTarget0[1], riseE),
        lerp(startTarget[2], heroTarget0[2], riseE)
      ];
      effDive = effDive * (1.0 - smoothstep(0.0, 0.35, d));
    }
  }

  const forward = normalize3(sub3(target, eye));
  const right = normalize3(cross3(forward, [0, 1, 0]));
  const up = cross3(right, forward);
  return { eye, target, forward, right, up, diveT: effDive };
}

function getFront(progress) {
  return lerp(-128, 36, smoothstep(0.02, 0.68, progress));
}

// Smooth, natural distant storm sheet-lightning pulse (never harsh strobe!)
function computeLightning(time, mode) {
  if (mode === 2) {
    // /h3: poised double-pulse distant storm flash every ~7.2s (subtle, cinematic!)
    const cycle = time % 7.2;
    const p1 = Math.exp(-Math.pow((cycle - 1.35) / 0.14, 2.0));
    const p2 = Math.exp(-Math.pow((cycle - 1.68) / 0.22, 2.0)) * 0.65;
    // Also a gentle quiet glow around initial load (0.45s) so you feel the storm quickly
    return clamp(p1 + p2, 0, 1);
  }
  if (mode === 3) {
    // /h4: softer rare horizon heat-lightning breath every ~9.5s
    const cycle = (time + 2.4) % 9.5;
    return clamp(Math.exp(-Math.pow((cycle - 2.1) / 0.34, 2.0)) * 0.72, 0, 1);
  }
  return 0;
}

// Deterministic 2D ridged multifractal noise for realistic eroded coastal rock geometry
function hash2(ix, iz) {
  const s = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function vnoise2(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uz);
}

function ridgedFbm(x, z, octaves = 5) {
  let sum = 0;
  let amp = 0.55;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    const n = 1.0 - Math.abs(vnoise2(x * freq, z * freq) * 2.0 - 1.0);
    sum += n * n * amp;
    norm += amp;
    // Domain rotation reduces any axis-aligned repetition
    const nx = x * 0.80 - z * 0.60;
    const nz = x * 0.60 + z * 0.80;
    x = nx + 13.7;
    z = nz + 7.3;
    freq *= 2.08;
    amp *= 0.48;
  }
  return sum / Math.max(norm, 1e-4);
}

// Helper for crisp, asymmetrical volcanic sea-stack/crag formation
function cragMass(x, z, cx, cz, rx, rz, peakH, sharpness = 1.15) {
  const nx = (x - cx) / rx;
  const nz = (z - cz) / rz;
  const w = (vnoise2(x * 0.09, z * 0.09) - 0.5) * 0.42 + (vnoise2(x * 0.21 + 5.1, z * 0.21 - 3.7) - 0.5) * 0.22;
  const d = Math.hypot(nx, nz) + w;
  if (d >= 1.05) return -4.2;
  const base = Math.max(0, 1.0 - d / 1.05);
  const profile = Math.pow(base, sharpness);
  const ridge = ridgedFbm(x * 0.085, z * 0.085, 5);
  const strata = Math.sin((profile * peakH) * 0.95 + vnoise2(x * 0.14, z * 0.14) * 3.0) * 0.55;
  return -3.8 + profile * (peakH + 3.8) * (0.68 + 0.52 * ridge) + strata * base;
}

// Closed solid 3D headland heightfields — zero floating overhangs on all 4 versions!
function headlandHeight(x, z, mode) {
  if (mode === 0) {
    // EXACT /c3 baseline cliff
    const cx = 62.0, cz = -136.0;
    const nx = (x - cx) / 42.0, nz = (z - cz) / 34.0;
    const d = Math.hypot(nx, nz);
    const noseWarp = Math.sin(z * 0.065) * 0.14 + Math.cos(x * 0.055) * 0.10;
    const env = 1.0 - smoothstep(0.45, 1.05, d + noseWarp);
    const rightExt = smoothstep(cx - 22.0, cx + 10.0, x) * (1.0 - smoothstep(0.32, 1.0, Math.abs(nz)));
    const mask = Math.max(env, rightExt * 0.90);
    if (mask <= 0.001) return -4.2;
    const detail = Math.sin(x * 0.12 + z * 0.08) * 1.15 + Math.cos(x * 0.24 - z * 0.17) * 0.55 + Math.sin(x * 0.42 + z * 0.35) * 0.25;
    return -3.8 + Math.pow(mask, 0.68) * (14.6 + detail * 0.65);
  }

  if (mode === 1) {
    // /h2 (and locked /) Starlit Ridge — multi-depth rugged coastal sea-stacks & jagged volcanic cliff!
    // Keeps saddle open around (44, -130) so the locked warm beacon glow peeks dramatically between formations!
    let h = -4.2;

    // 1. Hero jagged pyramidal sea-stack anchoring the right-center horizon (like reference centerpiece)
    h = Math.max(h, cragMass(x, z, 59.0, -114.0, 20.5, 17.5, 22.4, 1.18));
    // Secondary shoulder crag stepping organically down from the main peak
    h = Math.max(h, cragMass(x, z, 72.0, -108.0, 15.0, 14.0, 15.2, 1.08));

    // 2. Outer detached rugged sea-stack sentinel creating foreground->midground->horizon depth
    h = Math.max(h, cragMass(x, z, 23.5, -124.0, 12.2, 11.2, 13.8, 1.12));

    // 3. Backing monumental coastal cliff ridge anchoring the far-right frame edge
    h = Math.max(h, cragMass(x, z, 96.0, -124.0, 34.0, 26.0, 24.0, 0.88));
    h = Math.max(h, cragMass(x, z, 128.0, -114.0, 40.0, 28.0, 21.5, 0.82));

    // 4. Low jagged rocky skerries & talus boulders physically connecting cliff into surf & shoreline
    h = Math.max(h, cragMass(x, z, 10.5, -106.0, 8.5, 7.2, 4.6, 1.25));
    h = Math.max(h, cragMass(x, z, 37.5, -96.0, 9.5, 8.0, 5.8, 1.22));
    h = Math.max(h, cragMass(x, z, 50.0, -88.0, 11.0, 8.5, 6.4, 1.15));
    h = Math.max(h, cragMass(x, z, 74.0, -88.0, 14.5, 10.5, 8.2, 1.05));
    h = Math.max(h, cragMass(x, z, 88.0, -82.0, 16.0, 11.0, 9.5, 0.98));

    // Subtle rocky apron connector between main stack and backing ridge
    h = Math.max(h, cragMass(x, z, 78.0, -128.0, 22.0, 16.0, 13.5, 0.95));
    return h;
  }

  if (mode === 2) {
    // /h3 Distant Storm: broad commanding basalt escarpment anchoring the right horizon
    const cx = 64.0, cz = -128.0;
    const nx = (x - cx) / 52.0, nz = (z - cz) / 36.0;
    const d = Math.hypot(nx * 0.88, nz);
    const warp = Math.sin(z * 0.06) * 0.10 + Math.cos(x * 0.05) * 0.08;
    const env = 1.0 - smoothstep(0.36, 1.04, d + warp);
    const rightExt = smoothstep(cx - 24.0, cx + 8.0, x) * (1.0 - smoothstep(0.26, 1.0, Math.abs(nz)));
    const mask = Math.max(env, rightExt * 0.95);
    if (mask <= 0.001) return -4.2;
    const broadFace = Math.pow(mask, 0.50);
    const crag = Math.sin(x * 0.10 + z * 0.07) * 1.4 + Math.cos(x * 0.26 - z * 0.18) * 0.72 + Math.sin(x * 0.52 + z * 0.38) * 0.35;
    // Flat-topped commanding sea-cliff plateau with slight jagged rim
    const cap = Math.min(1.0, broadFace * 1.08);
    return -3.8 + cap * (20.8 + crag * 0.72);
  }

  // /h4 Monolith & Sky: iconic twin-tiered cape + detached foreground sea-stack sentinel!
  const cx = 64.0, cz = -134.0;
  const nx = (x - cx) / 42.0, nz = (z - cz) / 34.0;
  const d = Math.hypot(nx, nz);
  const env = 1.0 - smoothstep(0.34, 1.02, d + Math.sin(z * 0.07) * 0.12);
  const rightExt = smoothstep(cx - 18.0, cx + 10.0, x) * (1.0 - smoothstep(0.30, 1.0, Math.abs(nz)));
  const mainMask = Math.max(env, rightExt * 0.92);

  // Detached dramatic sea-stack monolith just off the main cape point!
  const stackD = Math.hypot((x - 24.5) / 8.8, (z + 118.0) / 8.2);
  const stackMask = 1.0 - smoothstep(0.22, 1.0, stackD + Math.sin(x * 0.35 + z * 0.28) * 0.14);

  const crag = Math.sin(x * 0.15 + z * 0.11) * 1.35 + Math.cos(x * 0.34 - z * 0.24) * 0.72 + Math.sin(x * 0.65 + z * 0.50) * 0.30;
  const mainH = mainMask > 0.001 ? -3.8 + Math.pow(mainMask, 0.58) * (18.8 + crag * 0.80) : -4.2;
  const stackH = stackMask > 0.001 ? -3.8 + Math.pow(stackMask, 0.44) * (16.2 + crag * 0.90) : -4.2;
  return Math.max(mainH, stackH);
}

const BEACON_POS_BY_MODE = [
  [48.0, headlandHeight(48.0, -132.0, 0) + 0.9, -132.0],
  // Preserves exact original /h2 locked sky beacon position nestled cleanly in the saddle between stacks!
  [44.0, 14.8, -130.0],
  [48.0, headlandHeight(48.0, -126.0, 2) + 0.9, -126.0],
  [48.0, headlandHeight(48.0, -132.0, 3) + 1.0, -132.0]
];

// ============================================================
// 1. SKY DOME SHADER (Exact /c3 base + optional Stars & Distant Lightning!)
// ============================================================
const SKY_VERT = `
  attribute vec2 aPos;
  varying vec2 vNdc;

  void main() {
    vNdc = aPos;
    gl_Position = vec4(aPos, 0.9999, 1.0);
  }
`;

const SKY_FRAG = `
  precision highp float;
  varying vec2 vNdc;

  uniform vec3 uCamEye;
  uniform vec3 uCamForward;
  uniform vec3 uCamRight;
  uniform vec3 uCamUp;
  uniform float uAspect;
  uniform float uTanHalfFov;
  uniform float uTime;
  uniform float uProgress;
  uniform float uDiveT;
  uniform float uMode;      // 0 baseline, 1 stars, 2 storm lightning, 3 stars + heat lightning
  uniform float uLightning; // 0..1 smooth storm flash envelope
  uniform float uPreDawn;   // 0.0 = night hero; 1.0 = pre-dawn horizon over deep blue sea
  uniform float uHorizonWarm; // 0..1 subtle horizon warming from filled form fields
  uniform float uDawn;      // 0.0 = pre-dawn/night; 1.0 = warm #FFB877 dawn coast (post-submit)
  uniform float uSunStyle;  // 0=seen, 1=organised, 2=automated, 3=unsure (chosen cell becomes the sun)
  uniform vec3 uBeaconPos;

  float hash(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.5);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 r = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 5; i++) {
      v += a * noise(p);
      p = r * p * 2.04 + vec2(11.3, 27.1);
      a *= 0.5;
    }
    return v;
  }

  // Procedural jagged lightning bolt strictly confined behind the distant cliff horizon
  float bolt(vec2 uv, float seed) {
    float y = uv.y;
    if (y < 0.04 || y > 0.36) return 0.0;
    float drift =
      sin(y * 28.0 + seed * 12.0) * 0.018 +
      sin(y * 64.0 - seed * 7.0) * 0.008 +
      sin(y * 125.0 + seed * 3.0) * 0.003;
    float dx = abs(uv.x - (0.34 + drift));
    float core = exp(-dx * dx * 260000.0);
    float glow = exp(-dx * dx * 4200.0) * 0.25;
    float taper = smoothstep(0.04, 0.14, y) * smoothstep(0.36, 0.22, y);
    return (core + glow) * taper;
  }

  void main() {
    vec3 dir = normalize(
      uCamForward +
      uCamRight * (vNdc.x * uAspect * uTanHalfFov) +
      uCamUp * (vNdc.y * uTanHalfFov)
    );

    float elev = clamp(dir.y, -0.5, 1.0);
    float horizon = exp(-pow(max(elev, 0.0) / 0.16, 1.15));

    vec3 col = vec3(0.0);
    bool skipNightSky = (uPreDawn >= 0.64 && uDawn <= 0.001) || (uDiveT >= 0.94 && uDawn <= 0.001);
    if (!skipNightSky) {
      // Exact /c3 midnight gradient
      vec3 zenith = vec3(0.010, 0.018, 0.032);
      vec3 midSky = vec3(0.028, 0.044, 0.068);
      vec3 hazeCol = vec3(0.072, 0.095, 0.125);
      col = mix(zenith, midSky, smoothstep(0.55, 0.08, elev));
      col = mix(col, hazeCol, horizon * 0.78);

      vec3 moonDir = normalize(vec3(-0.38, 0.36, -0.85));
      float moonGlow = pow(max(dot(dir, moonDir), 0.0), 5.0);
      col += vec3(0.11, 0.14, 0.18) * moonGlow * smoothstep(-0.02, 0.18, elev);

      float warmMask = smoothstep(0.24, 0.88, dir.x) * exp(-pow((dir.y - 0.14) / 0.11, 2.0)) * smoothstep(0.20, -0.35, dir.z);
      col += vec3(0.14, 0.09, 0.038) * warmMask * 0.67;

      if (dir.y > -0.04) {
        float cloudH = 1.0 / max(dir.y + 0.14, 0.12);
        vec2 cuv = dir.xz * cloudH * 0.32;
        vec2 wind1 = vec2(uTime * 0.009, -uTime * 0.005);
        vec2 wind2 = vec2(uTime * 0.005, -uTime * 0.002);

        float n1 = fbm(cuv * 1.08 + wind1);
        float n2 = fbm(cuv * 2.35 + wind2 + vec2(n1 * 0.75, -n1 * 0.45));
        float cloudCover = (uMode > 0.5 && uMode < 1.5) ? 0.44 : 0.35; // slightly clearer sky on /h2 Starlit Ridge!
        float cloudDensity = smoothstep(cloudCover, 0.80, n1 * 0.70 + n2 * 0.36);
        cloudDensity *= smoothstep(-0.02, 0.10, dir.y) * smoothstep(0.95, 0.22, elev);

        float ridge = fbm(cuv * 1.28 + wind1 + vec2(-0.18, -0.14));
        float cloudLight = clamp(0.32 + (n1 - ridge) * 2.8 + moonGlow * 0.50, 0.0, 1.0);
        vec3 cDark = vec3(0.018, 0.026, 0.038);
        vec3 cLit  = vec3(0.18, 0.195, 0.215);
        vec3 cloudCol = mix(cDark, cLit, cloudLight) + vec3(0.16, 0.10, 0.04) * warmMask * cloudLight;

        // Distant sheet lightning illuminating the storm clouds from within (/h3 & /h4)!
        if (uLightning > 0.005 && uMode > 1.5) {
          float stormZone = smoothstep(-0.10, 0.52, dir.x) * exp(-pow((dir.y - 0.16) / 0.18, 2.0)) * smoothstep(0.25, -0.45, dir.z);
          vec3 flashCol = vec3(0.46, 0.68, 0.96);
          cloudCol += flashCol * uLightning * stormZone * (0.35 + 0.85 * (1.0 - n1)) * (uMode < 2.5 ? 1.15 : 0.72);
          col += flashCol * uLightning * stormZone * 0.22;
        }

        float leftCalm = smoothstep(-0.45, 0.35, vNdc.x) * 0.32 + 0.68;
        cloudCol *= mix(0.66, 1.0, leftCalm);

        float bloom = smoothstep(0.14, 0.70, uProgress) * (1.0 - uDiveT * 0.85);
        cloudCol += vec3(0.010, 0.068, 0.105) * bloom * horizon * (0.35 + 0.65 * n2);

        col = mix(col, cloudCol, cloudDensity * ((uMode > 0.5 && uMode < 1.5) ? 0.60 : 0.82));

        // Distant crisp lightning fork tucked behind the storm headland on /h3
        if (uMode > 1.5 && uMode < 2.5 && uLightning > 0.12 && dir.z < -0.2) {
          vec2 bUv = vec2(dir.x, dir.y);
          float seed = floor(uTime / 7.2);
          float b = bolt(bUv, seed);
          col += vec3(0.76, 0.89, 1.0) * b * uLightning * 1.4;
        }

        // Starfield layers: subtle baseline on /h1, richer multi-magnitude night sky on /h2 & /h4!
        float starMult = (uMode > 0.5 && uMode < 1.5) ? 2.4 : (uMode > 2.5 ? 1.85 : 1.0);
        float skyClear = (uMode > 0.5 && uMode < 1.5) ? (1.0 - cloudDensity * 0.55) : (1.0 - cloudDensity * 0.85);
        // Keep stars gently calmer behind left headline text
        float textCalm = mix(0.58, 1.0, smoothstep(-0.4, 0.35, vNdc.x));

        vec2 suv1 = dir.xz / max(dir.y + 0.24, 0.22) * 44.0;
        vec2 cell1 = floor(suv1);
        vec2 f1 = fract(suv1) - 0.5;
        float h1 = hash(cell1);
        float thresh1 = (uMode > 0.5 && uMode < 1.5) ? 0.946 : (uMode > 2.5 ? 0.958 : 0.978);
        if (h1 > thresh1) {
          vec2 off = (vec2(hash(cell1 + 7.1), hash(cell1 + 13.7)) - 0.5) * 0.58;
          float twinkle = 0.68 + 0.32 * sin(uTime * (1.2 + h1 * 4.2) + h1 * 72.0);
          float star = smoothstep(0.11, 0.0, length(f1 - off)) * twinkle * skyClear * smoothstep(0.03, 0.18, dir.y) * textCalm;
          vec3 sTint = h1 > 0.985 ? vec3(0.84, 0.94, 1.0) : vec3(0.95, 0.93, 0.90);
          col += sTint * star * 0.68 * starMult;
        }

        // Fine secondary micro-stars strictly on /h2 & /h4
        if ((uMode > 0.5 && uMode < 1.5) || uMode > 2.5) {
          vec2 suv2 = dir.xz / max(dir.y + 0.22, 0.20) * 86.0;
          vec2 cell2 = floor(suv2);
          vec2 f2 = fract(suv2) - 0.5;
          float h2 = hash(cell2 + 31.4);
          if (h2 > 0.962) {
            vec2 off2 = (vec2(hash(cell2 + 3.2), hash(cell2 + 9.8)) - 0.5) * 0.54;
            float tw2 = 0.6 + 0.4 * sin(uTime * (1.8 + h2 * 3.5) + h2 * 40.0);
            float s2 = smoothstep(0.09, 0.0, length(f2 - off2)) * tw2 * skyClear * smoothstep(0.04, 0.22, dir.y) * textCalm;
            col += vec3(0.78, 0.88, 1.0) * s2 * 0.58;
          }
        }
      }

      // Exact /c3 understated warm pinpoint coastal beacon right on headland crest
      float surfHideNight = 1.0 - smoothstep(0.05, 0.65, max(uPreDawn, uDawn));
      if (uDiveT < 0.35 && surfHideNight > 0.005) {
        vec3 bDir = normalize(uBeaconPos - uCamEye);
        float dotB = max(dot(dir, bDir), 0.0);
        float pulse = 0.76 + 0.24 * sin(uTime * 1.25);
        col += vec3(1.0, 0.88, 0.64) * pow(dotB, 28000.0) * 2.25 * pulse * surfHideNight;
        col += vec3(0.95, 0.68, 0.34) * (pow(dotB, 1400.0) * 0.30 + pow(dotB, 110.0) * 0.048) * pulse * surfHideNight;
      }

      if (dir.y < 0.0) {
        vec3 belowHoriz = mix(vec3(0.008, 0.020, 0.036), vec3(0.036, 0.086, 0.172), smoothstep(0.02, 0.55, uPreDawn));
        col = mix(col, belowHoriz, smoothstep(0.0, -0.06, dir.y));
      }
    }

    if (uPreDawn > 0.001 && uDawn < 0.999) {
      float pdMask = smoothstep(0.02, 0.62, uPreDawn) * (1.0 - smoothstep(0.0, 0.85, uDawn));
      float warmRimFade = smoothstep(0.32, 0.86, uPreDawn) * (1.0 - smoothstep(0.0, 0.85, uDawn));
      vec3 pdZenith = vec3(0.016, 0.038, 0.088);
      vec3 pdMid    = vec3(0.026, 0.060, 0.128);
      vec3 pdHorizBase = vec3(0.036, 0.086, 0.172);
      vec3 warmPeach = vec3(1.0, 0.722, 0.467); // #FFB877
      float warmBoost = 1.0 + clamp(uHorizonWarm, 0.0, 1.0) * 0.85;
      float eSafe = max(elev, 0.0001);
      vec3 skyPD = mix(pdZenith, pdMid, smoothstep(0.32, 0.04, elev));
      skyPD = mix(skyPD, pdHorizBase, exp(-pow(eSafe / 0.095, 1.25)));
      // Widen & soften pre-dawn horizon glow after emerging above the water surface
      float horizFadeX = 0.42 + 0.58 * smoothstep(-0.62, 0.32, dir.x);
      float lineElev = max(abs(dir.y + 0.004), 0.0001);
      float thinLine = exp(-pow(lineElev / 0.0102, 1.22)) * smoothstep(-0.026, -0.003, dir.y) * horizFadeX;
      skyPD += warmPeach * thinLine * (0.37 * warmBoost) * warmRimFade;
      // One wider, softer faint amber glow on the horizon behind the headland saddle
      float saddleGlow = smoothstep(-0.10, 0.36, dir.x) * smoothstep(0.88, 0.18, dir.x)
                       * exp(-pow(eSafe / 0.045, 1.35)) * smoothstep(0.25, -0.45, dir.z)
                       * smoothstep(-0.022, 0.002, dir.y);
      skyPD += warmPeach * saddleGlow * (0.26 * warmBoost) * warmRimFade;
      // Few quiet stars clearly legible in the dark navy sky above the headland silhouettes
      vec2 suvPD = dir.xz / max(dir.y + 0.15, 0.15) * 30.0;
      vec2 cellPD = floor(suvPD);
      vec2 fPD = fract(suvPD) - 0.5;
      float hPD = hash(cellPD + 19.7);
      if (hPD > 0.954) {
        vec2 offPD = (vec2(hash(cellPD + 5.3), hash(cellPD + 11.9)) - 0.5) * 0.52;
        float twPD = 0.80 + 0.20 * sin(uTime * (1.1 + hPD * 3.0) + hPD * 52.0);
        float starPD = smoothstep(0.145, 0.01, length(fPD - offPD)) * twPD * smoothstep(0.015, 0.055, elev);
        vec3 sColPD = hPD > 0.985 ? vec3(0.86, 0.94, 1.0) : vec3(0.98, 0.95, 0.90);
        skyPD += sColPD * starPD * 1.28 * smoothstep(0.24, 0.78, uPreDawn);
      }
      col = mix(col, skyPD, pdMask);
    }

    if (uDiveT > 0.001) {
      float rayAng = atan(dir.x, -dir.z);
      float shafts = pow(0.5 + 0.5 * sin(rayAng * 9.0 + uTime * 0.45), 3.0) * smoothstep(-0.35, 0.45, dir.y);
      vec3 under = vec3(0.014, 0.095, 0.165) + vec3(0.06, 0.32, 0.48) * shafts * 0.55;
      vec3 abyssTone = mix(vec3(0.008, 0.031, 0.071), vec3(0.020, 0.076, 0.168), smoothstep(0.02, 0.45, uPreDawn));
      col = mix(col, mix(under, abyssTone, smoothstep(0.55, 0.98, uDiveT)), smoothstep(0.08, 0.90, uDiveT));
    }

    if (uDawn > 0.001) {
      float dSky = smoothstep(0.0, 0.92, uDawn);
      vec3 dawnGold = vec3(1.0, 0.722, 0.467); // #FFB877 warm dawn light
      vec3 dZenith = vec3(0.015, 0.032, 0.068);
      vec3 dMid    = vec3(0.038, 0.072, 0.132);
      vec3 dHoriz  = mix(vec3(0.11, 0.17, 0.27), dawnGold, 0.54);
      float eDawn = max(elev, 0.0001);
      vec3 skyD = mix(dZenith, dMid, smoothstep(0.56, 0.09, elev));
      skyD = mix(skyD, dHoriz, exp(-pow(eDawn / 0.16, 1.18)) * 0.86);

      // Clean low morning sun with soft disc & bloom over the saddle (zero eclipse inner ring)
      vec3 sunDir = normalize(vec3(0.24, 0.088, -0.967));
      vec3 nDir = normalize(dir);
      float ang = acos(clamp(dot(nDir, sunDir), -1.0, 1.0));
      float sunR = uSunStyle > 2.5 ? 0.020 : 0.032;
      float rN = ang / sunR;

      float wideHalo = exp(-pow(ang / 0.30, 1.24)) * 0.28 + exp(-pow(eDawn / 0.095, 1.32)) * 0.16;
      float innerCorona = exp(-pow(ang / 0.085, 1.48)) * 0.74;
      float discSoft = smoothstep(1.22, 0.18, rN);
      float discCore = exp(-rN * rN * 1.45);

      skyD += dawnGold * (wideHalo * 0.88 + innerCorona);
      skyD = mix(skyD, mix(dawnGold, vec3(1.0, 0.91, 0.76), 0.72), discSoft * 0.92);
      skyD += vec3(1.0, 0.96, 0.88) * discCore * (uSunStyle > 2.5 ? 0.65 : 0.45);

      float dMask = (1.0 - smoothstep(0.35, 0.95, uDiveT)) * dSky;
      col = mix(col, skyD, dMask * 0.95);
    }

    if (uPreDawn > 0.001 && uDawn < 0.85) {
      float pdDitherFade = 1.0 - smoothstep(0.05, 0.85, uDawn);
      float skyDither = (hash(gl_FragCoord.xy + fract(uTime * 13.7)) + hash(gl_FragCoord.xy + vec2(37.1, 11.7)) - 1.0) * 0.0052;
      col += skyDither * pdDitherFade;
    }
    gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  }
`;

// ============================================================
// 2. EXACT /c3 OCEAN + SEAMLESS WET-SAND SEASHORE SHADER
//    (Plus subtle distant storm lightning glint across dark swells on /h3 & /h4)
// ============================================================
const OCEAN_VERT = `
  precision highp float;
  attribute vec2 aGrid;
  uniform mat4 uViewProj;
  uniform float uTime;
  uniform float uProgress;
  uniform float uSurgeFront;
  uniform vec3 uCamEye;
  uniform float uPreDawn;
  uniform float uDawn;
  uniform vec2 uWakeXZ[${MAX_WAKE}];
  uniform float uWakePow[${MAX_WAKE}];
  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vCrest;
  varying float vHeroWave;
  varying float vWake;
  varying float vDist;
  varying float vShoreGap;
  varying float vOrigX;
  varying float vOrigZ;

  float shoreZ(float x) {
    return 14.0 + sin(x * 0.042 + 0.3) * 4.8 - x * 0.16;
  }

  void addGerstner(
    vec2 dir, float steepness, float wavelength, float speedMul, float damp,
    vec2 posXZ, inout vec3 disp, inout vec3 tangent, inout vec3 binormal, inout float crestSum
  ) {
    float k = 6.2831853 / wavelength;
    float c = sqrt(9.8 / k) * speedMul * 0.74;
    vec2 d = normalize(dir);
    float f = k * (dot(d, posXZ) - c * uTime);
    float a = (steepness / k) * 0.85 * damp;
    float s = sin(f);
    float co = cos(f);
    disp.x += d.x * (a * co * steepness * 0.9);
    disp.y += a * s;
    disp.z += d.y * (a * co * steepness * 0.9);
    float slope = steepness * damp;
    tangent += vec3(-d.x * d.x * slope * s, d.x * slope * co, -d.x * d.y * slope * s);
    binormal += vec3(-d.x * d.y * slope * s, d.y * slope * co, -d.y * d.y * slope * s);
    if (s > 0.34) crestSum += (s - 0.34) * steepness;
  }

  void main() {
    float surfMode = smoothstep(0.0, 0.15, uPreDawn) * (1.0 - smoothstep(0.08, 0.82, uDawn));
    float farZ = mix(-245.0, -560.0, surfMode);
    float x = mix(mix(-155.0, -340.0, surfMode), mix(140.0, 380.0, surfMode), aGrid.x);
    float z = mix(48.0, farZ, pow(aGrid.y, mix(1.88, 2.38, surfMode)));
    vec2 xz = vec2(x, z);
    float shoreGap = shoreZ(x) - z;
    float shoreDamp = smoothstep(-1.0, 14.0, shoreGap);
    float farDamp = smoothstep(235.0, 75.0, length(xz - vec2(0.0, -10.0)));
    float totalDamp = shoreDamp * (0.42 + 0.58 * farDamp);

    vec3 disp = vec3(x, 0.0, z);
    vec3 tangent = vec3(1.0, 0.0, 0.0);
    vec3 binormal = vec3(0.0, 0.0, 1.0);
    float crest = 0.0;

    addGerstner(vec2(0.24, 0.97), 0.16, 26.0, 1.00, totalDamp, xz, disp, tangent, binormal, crest);
    addGerstner(vec2(-0.14, 0.99), 0.14, 17.5, 1.12, totalDamp, xz, disp, tangent, binormal, crest);
    addGerstner(vec2(0.46, 0.89), 0.11, 13.0, 1.24, totalDamp, xz, disp, tangent, binormal, crest);
    addGerstner(vec2(-0.30, 0.95), 0.09, 8.8,  1.38, totalDamp, xz, disp, tangent, binormal, crest);
    addGerstner(vec2(0.32, 0.95), 0.07, 5.8,  1.56, totalDamp, xz, disp, tangent, binormal, crest);
    addGerstner(vec2(-0.08, 0.99), 0.06, 4.1,  1.76, totalDamp, xz, disp, tangent, binormal, crest);
    addGerstner(vec2(0.58, 0.81), 0.05, 3.1,  1.95, totalDamp, xz, disp, tangent, binormal, crest);
    addGerstner(vec2(-0.22, 0.97), 0.04, 2.2,  2.18, totalDamp, xz, disp, tangent, binormal, crest);

    float crestCurve = sin(x * 0.042 + z * 0.025) * 6.0 + sin(x * 0.095 - 0.6) * 2.5;
    float surgeCoord = 0.24 * x + 0.97 * z + crestCurve;
    float sDist = surgeCoord - uSurgeFront;
    float waveOn = smoothstep(0.015, 0.10, uProgress) * (1.0 - smoothstep(0.78, 0.96, uProgress));
    float heroEnv = exp(-(sDist * sDist) / (11.5 * 11.5)) * waveOn * shoreDamp;
    disp.y += heroEnv * 0.95;

    float dHeroDs = (-2.0 * sDist / (11.5 * 11.5)) * heroEnv * 0.95;
    tangent.y += dHeroDs * 0.24;
    binormal.y += dHeroDs * 0.97;

    if (shoreGap < 0.0) {
      disp.y += (-shoreGap) * 0.038;
      binormal.y -= 0.038;
    }

    float wakeSum = 0.0;
    for (int i = 0; i < ${MAX_WAKE}; i++) {
      float pw = uWakePow[i];
      if (pw > 0.01) {
        float d = length(xz - uWakeXZ[i]);
        float r = exp(-(d * d) / 14.0) * pw;
        wakeSum += r;
        disp.y += sin(d * 2.4 - uTime * 6.5) * r * 0.15 * shoreDamp;
      }
    }

    vec3 n = normalize(cross(binormal, tangent));
    if (n.y < 0.0) n = -n;

    vWorldPos = disp;
    vNormal = n;
    vCrest = crest;
    vHeroWave = heroEnv;
    vWake = clamp(wakeSum, 0.0, 1.6);
    vDist = length(disp - uCamEye);
    vShoreGap = shoreGap;
    vOrigX = x;
    vOrigZ = z;
    gl_Position = uViewProj * vec4(disp, 1.0);
  }
`;

function makeOceanFrag(mobileFlag) {
  return `
  #define OCEAN_OCTAVES ${mobileFlag ? 2 : 4}
  #define OCEAN_FBM_AMP ${mobileFlag ? '0.625' : '0.5'}
  precision highp float;
  uniform vec3 uCamEye;
  uniform float uTime;
  uniform float uProgress;
  uniform float uSurgeFront;
  uniform float uDiveT;
  uniform float uMode;
  uniform float uLightning;
  uniform float uPreDawn;
  uniform float uHorizonWarm;
  uniform float uDawn;
  uniform float uIsMobile;
  uniform vec3 uBeaconPos;
  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vCrest;
  varying float vHeroWave;
  varying float vWake;
  varying float vDist;
  varying float vShoreGap;
  varying float vOrigX;
  varying float vOrigZ;

  float hash(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.5);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = OCEAN_FBM_AMP;
    mat2 r = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < OCEAN_OCTAVES; i++) {
      v += a * noise(p);
      p = r * p * 2.07 + vec2(13.1, 7.9);
      a *= 0.5;
    }
    return v;
  }

  // Jittered circular stardust plankton pinpoints (NEVER flat square tiles!)
  float sandSparkDots(vec2 uv, float density, float thresh, float tightness) {
    vec2 cell = floor(uv);
    vec2 f = fract(uv) - 0.5;
    float h = hash(cell);
    if (h < thresh) return 0.0;
    vec2 off = (vec2(hash(cell + 17.3), hash(cell + 43.1)) - 0.5) * 0.62;
    vec2 d = f - off;
    float core = exp(-dot(d, d) * tightness);
    float bright = smoothstep(thresh, 1.0, h);
    return core * bright * density;
  }

  void main() {
    vec2 wp = vWorldPos.xz;
    vec3 V = normalize(uCamEye - vWorldPos);
    float subBlend = uPreDawn > 0.001 ? smoothstep(0.65, -0.35, uCamEye.y) : (uCamEye.y < 0.08 ? 1.0 : 0.0);
    float detailFade = smoothstep(115.0, 16.0, vDist);
    float microFade  = smoothstep(68.0, 12.0, vDist);

    mat2 rot1 = mat2(0.82, -0.57, 0.57, 0.82);
    mat2 rot2 = mat2(0.45, 0.89, -0.89, 0.45);
    vec2 flow1 = (rot1 * wp) * 0.28 + vec2(-uTime * 0.14, -uTime * 0.24);
    vec2 flow2 = (rot2 * wp) * 0.62 + vec2(uTime * 0.22, -uTime * 0.28);

    float hC = fbm(flow1);
    float hX = fbm(flow1 + vec2(0.28, 0.0));
    float hZ = fbm(flow1 + vec2(0.0, 0.28));
    float hM = fbm(flow2);
    float hMX = fbm(flow2 + vec2(0.22, 0.0));
    float hMZ = fbm(flow2 + vec2(0.0, 0.22));

    vec3 N = normalize(
      vNormal +
      vec3((hC - hX) * 0.88, 0.0, (hC - hZ) * 0.88) * (0.28 + 0.72 * detailFade) +
      vec3((hM - hMX) * 0.38, 0.0, (hM - hMZ) * 0.38) * microFade
    );

    if (subBlend > 0.995) {
      vec3 U = -N;
      float upFres = pow(1.0 - max(dot(U, V), 0.0), 2.5);
      float caustics = pow(smoothstep(0.32, 0.88, fbm(flow1 * 1.45 + vec2(hM * 0.6))), 2.2);
      vec3 ceilCol = mix(vec3(0.015, 0.095, 0.18), vec3(0.09, 0.56, 0.78), upFres * 0.55 + caustics * 0.65);
      ceilCol += vec3(0.22, 0.86, 1.0) * max(vCrest * 0.9, 0.0) * smoothstep(0.08, 0.45, uProgress);
      vec3 abyssTone = mix(vec3(0.008, 0.031, 0.071), vec3(0.020, 0.076, 0.168), smoothstep(0.02, 0.45, uPreDawn));
      gl_FragColor = vec4(mix(ceilCol, abyssTone, smoothstep(0.55, 0.98, uDiveT)), 1.0);
      return;
    }

    float pdAmt = (uPreDawn > 0.001 && uDawn < 0.999)
      ? smoothstep(0.04, 0.48, uPreDawn) * (1.0 - smoothstep(0.0, 0.88, uDawn))
      : 0.0;

    float NoV = max(dot(N, V), 0.0);
    float fresnel = 0.02 + 0.98 * pow(1.0 - NoV, 4.8);
    vec3 R = reflect(-V, N);
    float reflSky = smoothstep(-0.08, 0.52, R.y);
    vec3 col = vec3(0.0);

    if (pdAmt < 0.995) {
      vec3 moonDir = normalize(vec3(-0.38, 0.36, -0.85));
      vec3 H = normalize(moonDir + V);
      float moonSpec = pow(max(dot(N, H), 0.0), 110.0);
      float moonBroad = pow(max(dot(N, H), 0.0), 18.0);

      vec3 deepTrough = vec3(0.004, 0.010, 0.020);
      vec3 skyReflect = mix(vec3(0.036, 0.052, 0.076), vec3(0.115, 0.135, 0.165), reflSky);
      // Subtle silver-blue reflection on wave backs during distant lightning flash!
      skyReflect += vec3(0.24, 0.38, 0.56) * uLightning * 0.65;

      vec3 waterCol = mix(deepTrough, skyReflect, clamp(fresnel * 0.96, 0.0, 0.90));
      waterCol += vec3(0.68, 0.78, 0.92) * moonSpec * 0.65;
      waterCol += vec3(0.11, 0.15, 0.21) * moonBroad * 0.30;

      vec3 bDir = normalize(uBeaconPos - vWorldPos);
      vec3 bH = normalize(bDir + V);
      float bSpec = pow(max(dot(N, bH), 0.0), 68.0) * (0.76 + 0.24 * sin(uTime * 1.25));
      waterCol += vec3(0.95, 0.68, 0.34) * bSpec * 0.32;

      float warp = fbm((rot1 * wp) * 0.22 + vec2(-uTime * 0.20, -uTime * 0.16));
      float lacy = fbm((rot2 * wp) * 0.42 + vec2(warp * 1.6 - uTime * 0.14, -warp * 1.1));
      float web  = smoothstep(0.36, 0.78, lacy * 0.8 + warp * 0.35);

      float breakerLip = smoothstep(0.11, 0.34, vCrest + (warp - 0.5) * 0.14);
      float surgeLip   = smoothstep(0.32, 0.92, vHeroWave + (warp - 0.5) * 0.22);
      float laceFil    = smoothstep(0.46, 0.86, lacy) * smoothstep(0.06, 0.36, vCrest + vHeroWave * 0.45);

      float foamMask = clamp(breakerLip * 0.95 + surgeLip * 0.82 + laceFil * 0.42, 0.0, 1.0);
      waterCol = mix(waterCol, max(waterCol, vec3(0.30, 0.36, 0.42) * foamMask * (0.45 + 0.55 * warp)), foamMask * 0.68);

      float crestCurve = sin(vOrigX * 0.042 + vOrigZ * 0.025) * 6.0 + sin(vOrigX * 0.095 - 0.6) * 2.5;
      float sCoord = 0.24 * vOrigX + 0.97 * vOrigZ + crestCurve;
      float edgeWarp = (warp - 0.5) * 14.0 + (lacy - 0.5) * 8.0;
      float wakeMask = smoothstep(uSurgeFront + 6.0 + edgeWarp, uSurgeFront - 18.0 + edgeWarp, sCoord);
      wakeMask *= smoothstep(0.015, 0.12, uProgress);

      float surfTrans = clamp(max(uPreDawn, uDawn), 0.0, 1.0);
      float nightSurfFade = 1.0 - smoothstep(0.04, 0.52, surfTrans);

      float bioActivity = clamp(max(wakeMask, surgeLip * 0.9), 0.0, 1.0) * nightSurfFade;
      float cursorBio = clamp(vWake * 1.05, 0.0, 1.0) * nightSurfFade;

      if (bioActivity > 0.005 || cursorBio > 0.005) {
        bool isRefined = uMode > 0.5 && uMode < 1.5;
        vec3 deepTeal = isRefined ? vec3(0.00, 0.14, 0.44) : vec3(0.00, 0.18, 0.40);
        vec3 cyanWave = isRefined ? vec3(0.00, 0.52, 1.00) : vec3(0.00, 0.58, 0.86);
        vec3 aquaCore = isRefined ? vec3(0.36, 0.88, 1.00) : vec3(0.46, 0.90, 0.98);
        float crestGlow = clamp(breakerLip * 0.95 + surgeLip * 0.82, 0.0, 1.0);
        float sss = pow(clamp(vCrest * 1.65 + vHeroWave * 0.72, 0.0, 1.0), 1.55);
        waterCol += deepTeal * sss * (isRefined ? 0.62 : 0.52) * bioActivity;
        waterCol += cyanWave * (crestGlow * (isRefined ? 0.84 : 0.74) + sss * 0.30 + laceFil * (isRefined ? 0.44 : 0.36)) * bioActivity;
        waterCol += aquaCore * (pow(crestGlow, 2.2) * 0.38 + laceFil * 0.48) * bioActivity;

        float shimmer = fbm((rot2 * wp) * (isRefined ? 1.45 : 1.15) + vec2(uTime * 0.75, -uTime * 0.55));
        float glint = pow(smoothstep(isRefined ? 0.58 : 0.62, 0.93, shimmer), 2.3) * microFade;
        waterCol += (isRefined ? vec3(0.36, 0.88, 1.0) : vec3(0.45, 0.92, 1.0)) * glint * (crestGlow * 0.9 + cursorBio) * (isRefined ? 0.92 : 0.68);

        if (cursorBio > 0.01) {
          waterCol += mix(cyanWave, aquaCore, smoothstep(0.25, 0.95, cursorBio)) * cursorBio * (0.45 + 0.55 * web) * 0.75;
        }
      }

      col = waterCol;
      float swashWave = sin(uTime * 1.12 - wp.x * 0.068) * 3.4 + sin(uTime * 0.58 + wp.x * 0.14) * 1.5;
      float edgeDist = -vShoreGap - swashWave + (warp - 0.5) * 2.4;
      float sandMask = smoothstep(-0.6, 1.6, edgeDist);
      bool isRefinedShore = uMode > 0.5 && uMode < 1.5;
      if (sandMask > 0.001) {
        float grain = noise(wp * 3.4);
        float wet = smoothstep(isRefinedShore ? 15.0 : 10.5, -0.5, edgeDist);
        vec3 sandCol = mix(vec3(0.012, 0.016, 0.024) * (0.82 + 0.34 * grain), vec3(0.004, 0.009, 0.018), wet);
        float sFres = 0.06 + 0.94 * pow(1.0 - max(V.y, 0.0), isRefinedShore ? 3.0 : 3.4);
        sandCol += (isRefinedShore ? vec3(0.036, 0.068, 0.118) : vec3(0.038, 0.058, 0.082)) * sFres * wet * (isRefinedShore ? 1.05 : 0.85);
        float bloom = smoothstep(0.05, 0.60, uProgress) * nightSurfFade;
        float poolSpread = isRefinedShore ? 12.8 : 8.2;
        float pool = smoothstep(poolSpread, -0.5, edgeDist) * (0.30 + 0.70 * fbm(wp * 0.42 - vec2(0.0, uTime * 0.05)));
        float sandSpark = pow(smoothstep(0.58, 0.94, fbm(wp * 1.35 + vec2(uTime * 0.12, -uTime * 0.08))), 2.8) * microFade;

        if (isRefinedShore) {
          float waveMirror = smoothstep(14.0, 0.0, edgeDist) * (0.30 + 0.70 * fbm(vec2(wp.x * 0.14, wp.y * 0.07 - uTime * 0.12)));
          float sc1 = (edgeDist + (warp - 0.5) * 1.4) / 2.2;
          float sc2 = (edgeDist - 4.2 + (warp - 0.5) * 1.6) / 1.9;
          float sc3 = (edgeDist - 8.6 + (warp - 0.5) * 1.8) / 1.6;
          float swashCluster = exp(-sc1 * sc1) + exp(-sc2 * sc2) * 0.75 + exp(-sc3 * sc3) * 0.55;
          sandCol += vec3(0.00, 0.16, 0.48) * (pool * 0.34 + waveMirror * 0.24) * bloom;
          sandCol += vec3(0.00, 0.36, 0.88) * swashCluster * 0.26 * bloom;

          vec2 sUv1 = (rot1 * wp) * 2.9 + vec2(0.0, -uTime * 0.03);
          vec2 sUv2 = (rot2 * wp) * 5.4 + vec2(uTime * 0.02, 0.0);
          float p1 = sandSparkDots(sUv1, 1.0, 0.78, 95.0);
          float p2 = sandSparkDots(sUv2, 0.85, 0.82, 130.0);
          float pSum = p1 + p2;
          float sparkMask = clamp(swashCluster * 0.95 + pool * 0.42, 0.0, 1.0) * microFade;
          sandCol += vec3(0.18, 0.76, 1.00) * pSum * sparkMask * bloom * 1.65;
          sandCol += vec3(0.55, 0.94, 1.00) * (pSum * pSum) * sparkMask * bloom * 0.85;
        } else {
          sandCol += vec3(0.00, 0.32, 0.54) * pool * bloom * 0.62;
          sandCol += vec3(0.42, 0.92, 1.00) * sandSpark * pool * bloom * 0.95;
        }

        vec3 bDir2 = normalize(uBeaconPos - vWorldPos);
        vec3 bH2 = normalize(bDir2 + V);
        float bRef = pow(max(bH2.y, 0.0), isRefinedShore ? 24.0 : 18.0) * smoothstep(28.0, 2.0, abs(wp.x - 16.0));
        sandCol += vec3(0.94, 0.66, 0.32) * bRef * wet * (isRefinedShore ? 0.34 : 0.22) * (0.76 + 0.24 * sin(uTime * 1.25)) * nightSurfFade;
        col = mix(col, sandCol, sandMask);
      }

      float bloomEdge = smoothstep(0.04, 0.52, uProgress) * nightSurfFade;
      if (isRefinedShore) {
        float swashW = (warp - 0.5) * 2.0 + (lacy - 0.5) * 0.65;
        float d1 = (edgeDist + swashW) / 0.46;
        float d2 = (edgeDist - 4.2 + swashW * 1.25) / 0.40;
        float d3 = (edgeDist - 8.6 + swashW * 1.55) / 0.36;
        float r1 = exp(-d1 * d1) * (0.65 + 0.35 * web);
        float r2 = exp(-d2 * d2) * (0.50 + 0.50 * web) * 0.84;
        float r3 = exp(-d3 * d3) * (0.42 + 0.58 * web) * 0.62;
        float ribbons = clamp(r1 + r2 + r3, 0.0, 1.25);
        float foamTrail = smoothstep(-4.2, 0.4, edgeDist) * smoothstep(2.0, -0.1, edgeDist) * web * 0.42;
        col += mix(vec3(0.24, 0.32, 0.42), vec3(0.00, 0.48, 1.00), bloomEdge) * (ribbons * 1.05 + foamTrail * 0.45);
        col += vec3(0.46, 0.90, 1.00) * (r1 * r1 * 0.68 + r2 * r2 * 0.42 + r3 * r3 * 0.24) * bloomEdge;
      } else {
        float lip = exp(-pow(edgeDist / 1.05, 2.0)) * (0.55 + 0.45 * web);
        float foamTrail = smoothstep(-5.5, 0.5, edgeDist) * smoothstep(3.2, -0.2, edgeDist) * web * 0.65;
        col += mix(vec3(0.28, 0.35, 0.42), vec3(0.08, 0.72, 0.94), bloomEdge) * (lip * 0.82 + foamTrail * 0.48);
        col += vec3(0.56, 0.95, 1.0) * pow(lip, 2.0) * bloomEdge * 0.42;
      }

      float fogFactor = smoothstep(58.0, 210.0, vDist);
      float horizonBloom = smoothstep(0.08, 0.70, uProgress) * 0.22;
      vec3 fogCol = mix(vec3(0.056, 0.074, 0.098), vec3(0.045, 0.105, 0.145), horizonBloom);
      col = mix(col, fogCol, fogFactor);

      if (pdAmt > 0.001) {
        vec3 pdDeepWater = vec3(0.022, 0.084, 0.188);
        vec3 pdSlateRef  = mix(vec3(0.036, 0.118, 0.248), vec3(0.056, 0.148, 0.292), reflSky);
        vec3 pdCol = mix(pdDeepWater, pdSlateRef, clamp(fresnel * 0.78, 0.0, 0.72));
        pdCol += vec3(0.05, 0.20, 0.38) * clamp(breakerLip * 0.45 + laceFil * 0.20, 0.0, 1.0) * 0.28;
        float pdHorizonFog = smoothstep(58.0, 320.0, vDist);
        pdCol = mix(pdCol, vec3(0.039, 0.094, 0.186), pdHorizonFog);
        float waterNoise = (noise(wp * 0.22 + vec2(0.0, uTime * 0.03)) - 0.5) * 0.005;
        float nearDarkMix = smoothstep(140.0, 32.0, vDist) * 0.32 * smoothstep(0.35, 0.95, uPreDawn);
        pdCol = mix(pdCol, vec3(0.015, 0.056, 0.132), nearDarkMix) + waterNoise;
        col = mix(col, pdCol, pdAmt);
      }

      if (uDawn > 0.001) {
        float dAmt = smoothstep(0.12, 0.96, uDawn) * (1.0 - smoothstep(0.30, 0.90, uDiveT));
        vec3 dawnPeach = vec3(1.0, 0.722, 0.467); // #FFB877 warm light only
        vec3 heroDeep  = vec3(0.006, 0.016, 0.036);
        vec3 heroBlueSky = vec3(0.034, 0.072, 0.138);
        vec3 dawnSkyRef = mix(heroBlueSky, dawnPeach, smoothstep(0.0, 0.52, 1.0 - reflSky) * 0.52);
        vec3 sunDir = normalize(vec3(0.24, 0.088, -0.967));
        vec3 sunH = normalize(sunDir + V);
        float ndh = max(dot(N, sunH), 0.0);
        float dGlint = pow(ndh, 190.0);
        float dPath  = pow(ndh, 28.0);
        float dSheen = pow(ndh, 6.0);
        vec3 dWater = mix(heroDeep, dawnSkyRef, clamp(fresnel * 0.94, 0.0, 0.92));
        dWater += vec3(1.0, 0.95, 0.85) * dGlint * 1.45;
        dWater += dawnPeach * (dPath * 0.68 + dSheen * 0.13);
        if (sandMask > 0.001) {
          vec3 warmSand = mix(vec3(0.008, 0.015, 0.028), vec3(0.024, 0.044, 0.076), 0.42);
          warmSand += dawnPeach * (dPath * 0.24 + dSheen * 0.06);
          dWater = mix(dWater, warmSand, sandMask * 0.88);
        }
        dWater += vec3(0.26, 0.44, 0.58) * clamp(breakerLip * 0.42 + laceFil * 0.20, 0.0, 1.0) * 0.18;
        float dFogFactor = smoothstep(72.0, 225.0, vDist);
        vec3 dFog = mix(vec3(0.068, 0.105, 0.175), dawnPeach * 0.72, 0.34);
        dWater = mix(dWater, dFog, dFogFactor * 0.78);
        col = mix(col, dWater, dAmt * 0.96);
      }
    } else {
      vec3 pdDeepWater = vec3(0.022, 0.084, 0.188);
      vec3 pdSlateRef  = mix(vec3(0.036, 0.118, 0.248), vec3(0.056, 0.148, 0.292), reflSky);
      vec3 pdCol = mix(pdDeepWater, pdSlateRef, clamp(fresnel * 0.78, 0.0, 0.72));
      pdCol += vec3(0.05, 0.20, 0.38) * smoothstep(0.11, 0.34, vCrest) * 0.126;
      float pdHorizonFog = smoothstep(58.0, 320.0, vDist);
      pdCol = mix(pdCol, vec3(0.039, 0.094, 0.186), pdHorizonFog);
      float waterNoise = (noise(wp * 0.22 + vec2(0.0, uTime * 0.03)) - 0.5) * 0.005;
      float nearDarkMix = smoothstep(140.0, 32.0, vDist) * 0.32 * smoothstep(0.35, 0.95, uPreDawn);
      col = mix(pdCol, vec3(0.015, 0.056, 0.132), nearDarkMix) + waterNoise;
    }

    if (uDiveT > 0.001) {
      vec3 abyssTone = mix(vec3(0.008, 0.031, 0.071), vec3(0.020, 0.076, 0.168), smoothstep(0.02, 0.45, uPreDawn));
      col = mix(col, abyssTone, smoothstep(0.32, 0.98, uDiveT));
    }

    if (subBlend > 0.005) {
      vec3 U = -N;
      float upFres = pow(1.0 - max(dot(U, V), 0.0), 2.5);
      float caustics = pow(smoothstep(0.32, 0.88, fbm(flow1 * 1.45 + vec2(hM * 0.6))), 2.2);
      vec3 ceilCol = mix(vec3(0.015, 0.095, 0.18), vec3(0.09, 0.56, 0.78), upFres * 0.55 + caustics * 0.65);
      vec3 abyssTone = mix(vec3(0.008, 0.031, 0.071), vec3(0.020, 0.076, 0.168), smoothstep(0.02, 0.45, uPreDawn));
      col = mix(col, mix(ceilCol, abyssTone, smoothstep(0.55, 0.98, uDiveT)), subBlend);
    }

    col = col / (1.0 + col * 0.42);
    float surfDitherMix = smoothstep(0.0, 0.05, uPreDawn) * (1.0 - smoothstep(0.05, 0.65, uDawn));
    float nightDither = (hash(gl_FragCoord.xy + fract(uTime)) - 0.5) * 0.004;
    float surfDither = (hash(gl_FragCoord.xy + fract(uTime * 11.3)) + hash(gl_FragCoord.xy + vec2(29.3, 17.9)) - 1.0) * 0.0055;
    gl_FragColor = vec4(clamp(col + mix(nightDither, surfDither, surfDitherMix), 0.0, 1.0), 1.0);
  }
`;
}

// ============================================================
// 3. STRONGER VOLCANIC CLIFF SHADER (Per-fragment rock bump + rim lighting!)
// ============================================================
const CLIFF_VERT = `
  precision highp float;
  attribute vec3 aPos;
  attribute vec3 aNormal;
  uniform mat4 uViewProj;
  uniform vec3 uCamEye;
  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vDist;

  void main() {
    vWorldPos = aPos;
    vNormal = normalize(aNormal);
    vDist = length(aPos - uCamEye);
    gl_Position = uViewProj * vec4(aPos, 1.0);
  }
`;

const CLIFF_FRAG = `
  precision highp float;
  uniform float uTime;
  uniform float uProgress;
  uniform float uDiveT;
  uniform float uMode;
  uniform float uLightning;
  uniform float uPreDawn;
  uniform float uHorizonWarm;
  uniform float uDawn;
  uniform vec3 uBeaconPos;
  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vDist;

  float hash(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.5);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = p * 2.05 + vec2(7.3, 19.1);
      a *= 0.5;
    }
    return v;
  }

  // Sharp ridged multifractal basalt surface detail (eliminates muddy/smooth rock!)
  float ridgedH(vec2 uv) {
    float v = 0.0;
    float a = 0.52;
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 6; i++) {
      float n = 1.0 - abs(noise(uv) * 2.0 - 1.0);
      v += n * n * a;
      uv = rot * uv * 2.07 + vec2(11.3, 5.7);
      a *= 0.48;
    }
    return v;
  }

  float rockH(vec2 uv) {
    float w = fbm(uv * 0.45);
    return fbm(vec2(uv.x * 1.1 + w, uv.y * 0.65)) * 0.62 + fbm(uv * 2.3) * 0.38;
  }

  void main() {
    bool isRefinedCliff = uMode > 0.5 && uMode < 1.5;
    vec2 rockUV = vec2(vWorldPos.x * 0.24 + vWorldPos.z * 0.24, vWorldPos.y * 0.34);
    float r0 = isRefinedCliff ? ridgedH(rockUV * 0.85) : rockH(rockUV);
    float rx = isRefinedCliff ? ridgedH((rockUV + vec2(0.14, 0.0)) * 0.85) : rockH(rockUV + vec2(0.18, 0.0));
    float ry = isRefinedCliff ? ridgedH((rockUV + vec2(0.0, 0.14)) * 0.85) : rockH(rockUV + vec2(0.0, 0.18));

    // Crisp eroded geological fissures on /h2 (/); exact baseline on /h1, /h3, /h4
    float bumpAmt = uMode < 0.5 ? 0.0 : (isRefinedCliff ? 2.1 : 0.85);
    vec3 N = normalize(vNormal + vec3((r0 - rx) * bumpAmt, (r0 - ry) * bumpAmt * 0.72, (r0 - rx) * bumpAmt * 0.65));
    float ao = isRefinedCliff ? smoothstep(0.32, 0.88, r0) : smoothstep(0.24, 0.80, r0);

    vec3 moonDir = normalize(vec3(-0.72, 0.50, 0.25));
    float moonDiff = max(dot(N, moonDir), 0.0);

    // Deep dramatic obsidian-dark volcanic rock silhouette (zero pale marbled grey!)
    float wetness = isRefinedCliff ? smoothstep(3.6, -0.2, vWorldPos.y) : 0.0;
    vec3 basaltShadow = isRefinedCliff ? vec3(0.005, 0.007, 0.011) : vec3(0.012, 0.016, 0.022);
    vec3 basaltLit    = isRefinedCliff ? vec3(0.056, 0.060, 0.066) : vec3(0.098, 0.105, 0.104);
    vec3 basalt = mix(basaltShadow, basaltLit, ao * (0.18 + 0.82 * moonDiff));
    basalt *= mix(1.0, 0.44, wetness);

    float moss = smoothstep(0.60, 0.88, N.y) * smoothstep(3.5, 7.5, vWorldPos.y);
    vec3 col = mix(basalt, vec3(0.014, 0.024, 0.016) * (0.55 + 0.45 * moonDiff), moss * (isRefinedCliff ? 0.45 : 1.0));

    // Sharp chiseled edge rim highlight catching faint moonlight + warm horizon behind stack crest
    if (uMode > 0.5) {
      float edgeRim = pow(1.0 - max(N.y, 0.0), 1.65) * smoothstep(1.8, 12.0, vWorldPos.y);
      col += (isRefinedCliff ? vec3(0.048, 0.064, 0.088) : vec3(0.055, 0.075, 0.095)) * edgeRim * moonDiff * 1.15;
    }
    if (isRefinedCliff) {
      vec3 V = normalize(-vWorldPos + vec3(-6.0, 7.5, 34.0));
      vec3 H = normalize(moonDir + V);
      float wetSpec = pow(max(dot(N, H), 0.0), 54.0) * wetness * ao;
      col += vec3(0.32, 0.48, 0.68) * wetSpec * 0.72;
      float strata = smoothstep(0.62, 0.92, abs(sin(vWorldPos.y * 1.85 + r0 * 4.8)));
      col *= mix(1.0, 0.55, strata * 0.62);
    }

    // Subtle electric silver-blue rim lighting when distant lightning flashes behind the cliff!
    if (uLightning > 0.005) {
      float backRim = smoothstep(4.0, 16.0, vWorldPos.y) * (0.35 + 0.65 * (1.0 - moonDiff));
      col += vec3(0.32, 0.52, 0.82) * uLightning * backRim * ao * 0.78;
    }

    float nightCliffMask = 1.0 - smoothstep(0.05, 0.55, max(uPreDawn, uDawn));
    float bloom = smoothstep(0.06, 0.64, uProgress) * nightCliffMask;
    // Keep electric-blue surf bounce tightly anchored to lower wet splash zone (keeps upper stacks dark & commanding!)
    float hFall = exp(-max(vWorldPos.y, 0.0) / (isRefinedCliff ? 2.9 : 5.4));
    vec3 bounceTint = isRefinedCliff ? vec3(0.00, 0.46, 0.96) : vec3(0.02, 0.42, 0.68);
    col += bounceTint * bloom * hFall * ao * (isRefinedCliff ? 0.82 : 0.76);

    // Crisp subtle sea-spray base line welding rocks physically into the glowing water
    if (isRefinedCliff) {
      float surfN = fbm(vec2(vWorldPos.x * 0.30 - uTime * 0.16, vWorldPos.z * 0.30 + uTime * 0.08));
      float bm = max(vWorldPos.y, 0.0) / 1.35;
      float baseMist = exp(-bm * bm) * (0.42 + 0.58 * surfN) * nightCliffMask;
      vec3 mCol = mix(vec3(0.14, 0.22, 0.32), vec3(0.02, 0.46, 0.94), bloom);
      col = mix(col, mCol, baseMist * 0.52);
    }

    float bd = length(vWorldPos - uBeaconPos);
    float pulse = 0.76 + 0.24 * sin(uTime * 1.25);
    col += vec3(0.95, 0.68, 0.34) * exp(-bd * bd / (isRefinedCliff ? 95.0 : 55.0)) * (isRefinedCliff ? 0.52 : 0.42) * pulse * nightCliffMask;

    float fogFactor = smoothstep(70.0, 210.0, vDist);
    vec3 fogCol = mix(vec3(0.056, 0.074, 0.098), vec3(0.045, 0.105, 0.145), bloom * 0.22);
    col = mix(col, fogCol, fogFactor);

    if (uPreDawn > 0.001 && uDawn < 0.999) {
      float pdAmt = smoothstep(0.10, 0.90, uPreDawn) * (1.0 - smoothstep(0.0, 0.88, uDawn));
      vec3 silhouette = mix(vec3(0.006, 0.012, 0.024), vec3(0.016, 0.028, 0.052), ao * moonDiff * 0.35);
      vec3 Vp = normalize(vec3(-7.5, 16.0, 38.0) - vWorldPos);
      vec3 warmPeach = vec3(1.0, 0.722, 0.467);
      float rimEdge = pow(1.0 - max(dot(N, Vp), 0.0), 3.0) * smoothstep(2.0, 16.0, vWorldPos.y);
      silhouette += warmPeach * rimEdge * (0.045 + clamp(uHorizonWarm, 0.0, 1.0) * 0.06);
      vec3 pdFog = vec3(0.026, 0.062, 0.118);
      silhouette = mix(silhouette, pdFog, fogFactor * 0.72);
      col = mix(col, silhouette, pdAmt * 0.95);
    }

    if (uDiveT > 0.001) {
      vec3 abyssTone = mix(vec3(0.008, 0.031, 0.071), vec3(0.014, 0.068, 0.132), clamp(uPreDawn * 1.35, 0.0, 1.0));
      col = mix(col, abyssTone, smoothstep(0.18, 0.72, uDiveT));
    }

    if (uDawn > 0.001) {
      float dAmt = smoothstep(0.08, 0.94, uDawn) * (1.0 - smoothstep(0.25, 0.85, uDiveT));
      vec3 dawnPeach = vec3(1.0, 0.722, 0.467); // #FFB877
      vec3 sunSide = normalize(vec3(0.24, 0.088, -0.967));
      float dRim = pow(1.0 - max(dot(N, normalize(vec3(0.0, 0.12, 1.0))), 0.0), 2.1) * ao;
      float sunFace = max(dot(N, -sunSide), 0.0);
      vec3 dRock = mix(vec3(0.014, 0.022, 0.042), vec3(0.068, 0.086, 0.118), ao * (0.28 + 0.72 * moonDiff));
      dRock += dawnPeach * (dRim * 0.44 + sunFace * ao * 0.24 + smoothstep(6.0, 20.0, vWorldPos.y) * 0.08);
      vec3 dFog = mix(vec3(0.068, 0.105, 0.175), dawnPeach * 0.72, 0.34);
      dRock = mix(dRock, dFog, fogFactor * 0.82);
      col = mix(col, dRock, dAmt * 0.96);
    }

    gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  }
`;

// ============================================================
// 4. HIGH-RES RAYMARCHED HERO SEA-STACK SILHOUETTES (Pre-Dawn & Dawn)
//    Samples the Hero's own headlandHeight(x, z, 1) heightfield at retina pixel precision:
//    soft subpixel contours, atmospheric base haze, faint warm horizon rim, zero low-poly facets.
// ============================================================
const COAST_VERT = `
  precision highp float;
  attribute vec2 aPos;
  varying vec2 vNdc;
  void main() {
    vNdc = aPos;
    gl_Position = vec4(aPos, 0.0, 1.0);
  }
`;

function makeCoastFrag(mobileFlag, texW, texH, lowEndFlag = false) {
  const marchSteps = lowEndFlag && mobileFlag ? 24 : (mobileFlag ? 36 : 44);
  const bisectSteps = lowEndFlag && mobileFlag ? 4 : (mobileFlag ? 5 : 6);
  return `
  #define COAST_STEPS ${marchSteps}
  #define BISECT_STEPS ${bisectSteps}
  #define COAST_TEX_SIZE vec2(${texW}.0, ${texH}.0)
  precision highp float;
  varying vec2 vNdc;
  uniform sampler2D uCoastMap;
  uniform vec3 uCamEye;
  uniform vec3 uCamForward;
  uniform vec3 uCamRight;
  uniform vec3 uCamUp;
  uniform float uAspect;
  uniform float uTanHalfFov;
  uniform float uTime;
  uniform float uDiveT;
  uniform float uPreDawn;
  uniform float uHorizonWarm;
  uniform float uDawn;

  float hash(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.5);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = rot * p * 2.06 + vec2(9.2, 17.4);
      a *= 0.5;
    }
    return v;
  }

  float sampleFastH(vec2 xz) {
    vec2 uv = (xz - vec2(-12.0, -188.0)) / vec2(184.0, 126.0);
    if (uv.x <= 0.0 || uv.x >= 1.0 || uv.y <= 0.0 || uv.y >= 1.0) return -4.5;
    vec4 c = texture2D(uCoastMap, clamp(uv, 0.0, 1.0));
    return -4.5 + (c.r * 255.0 * 256.0 + c.g * 255.0) * (38.0 / 65535.0);
  }

  float sampleBaseH(vec2 xz) {
    vec2 uv = (xz - vec2(-12.0, -188.0)) / vec2(184.0, 126.0);
    if (uv.x <= 0.0 || uv.x >= 1.0 || uv.y <= 0.0 || uv.y >= 1.0) return -4.5;
    vec2 texSize = COAST_TEX_SIZE;
    vec2 p = clamp(uv, 0.0, 1.0) * (texSize - 1.0);
    vec2 i0 = min(floor(p), texSize - 2.0);
    vec2 f = p - i0;
    vec2 u = f * f * (3.0 - 2.0 * f);
    vec2 inv = 1.0 / texSize;
    vec4 c00 = texture2D(uCoastMap, (i0 + 0.5) * inv);
    vec4 c10 = texture2D(uCoastMap, (i0 + vec2(1.5, 0.5)) * inv);
    vec4 c01 = texture2D(uCoastMap, (i0 + vec2(0.5, 1.5)) * inv);
    vec4 c11 = texture2D(uCoastMap, (i0 + vec2(1.5, 1.5)) * inv);
    float s = 38.0 / 65535.0;
    float h00 = -4.5 + (c00.r * 255.0 * 256.0 + c00.g * 255.0) * s;
    float h10 = -4.5 + (c10.r * 255.0 * 256.0 + c10.g * 255.0) * s;
    float h01 = -4.5 + (c01.r * 255.0 * 256.0 + c01.g * 255.0) * s;
    float h11 = -4.5 + (c11.r * 255.0 * 256.0 + c11.g * 255.0) * s;
    return mix(mix(h00, h10, u.x), mix(h01, h11, u.x), u.y);
  }

  float sampleRockH(vec2 xz) {
    float baseH = sampleBaseH(xz);
    float above = smoothstep(1.0, 4.5, baseH);
    if (above > 0.01) {
      float erod = (fbm(xz * 0.42) - 0.5) * 0.24 + (fbm(xz * 1.15) - 0.5) * 0.09;
      baseH += erod * above;
    }
    return baseH;
  }

  void main() {
    vec3 dir = normalize(
      uCamForward +
      uCamRight * (vNdc.x * uAspect * uTanHalfFov) +
      uCamUp * (vNdc.y * uTanHalfFov)
    );

    vec3 safeDir = vec3(
      abs(dir.x) < 1e-5 ? (dir.x >= 0.0 ? 1e-5 : -1e-5) : dir.x,
      abs(dir.y) < 1e-5 ? (dir.y >= 0.0 ? 1e-5 : -1e-5) : dir.y,
      abs(dir.z) < 1e-5 ? (dir.z >= 0.0 ? 1e-5 : -1e-5) : dir.z
    );

    vec3 bMin = vec3(-12.0, -2.0, -188.0);
    vec3 bMax = vec3(172.0, 25.0, -62.0);
    vec3 invD = 1.0 / safeDir;
    vec3 t1 = (bMin - uCamEye) * invD;
    vec3 t2 = (bMax - uCamEye) * invD;
    vec3 tSm = min(t1, t2);
    vec3 tLg = max(t1, t2);
    float tEnter = max(max(tSm.x, tSm.y), max(tSm.z, 1.0));
    float tExit  = min(min(tLg.x, tLg.y), tLg.z);
    if (dir.y < -0.0004) {
      tExit = min(tExit, (-uCamEye.y) / dir.y + 5.0);
    }
    if (tEnter >= tExit) discard;

    float span = min(tExit - tEnter, 118.0);
    float dt = span / float(COAST_STEPS);
    float tPrev = tEnter;
    bool hit = false;
    float tHit = tExit;
    float bestClearance = 100.0;
    vec3 bestPos = uCamEye + dir * tEnter;
    float bestT = tEnter;

    for (int i = 0; i < COAST_STEPS; i++) {
      float t = tEnter + (float(i) + 0.5) * dt;
      vec3 p = uCamEye + dir * t;
      float fh = sampleFastH(p.xz);
      float diff = p.y - fh;
      if (diff <= 2.2) {
        diff = p.y - sampleBaseH(p.xz);
      }
      float normDiff = diff / max(t * 0.0022, 0.055);
      if (normDiff < bestClearance) {
        bestClearance = normDiff;
        bestPos = p;
        bestT = t;
      }
      if (diff <= 0.0) {
        hit = true;
        tHit = t;
        break;
      }
      tPrev = t;
    }

    if (!hit && bestClearance > 0.72) discard;

    vec3 shadePos = bestPos;
    float shadeT = bestT;
    float coverage = 1.0;

    if (hit) {
      float lo = tPrev;
      float hi = tHit;
      for (int k = 0; k < BISECT_STEPS; k++) {
        float mid = 0.5 * (lo + hi);
        vec3 mp = uCamEye + dir * mid;
        if (mp.y <= sampleBaseH(mp.xz)) hi = mid;
        else lo = mid;
      }
      shadeT = 0.5 * (lo + hi);
      shadePos = uCamEye + dir * shadeT;
    } else {
      coverage = smoothstep(0.72, 0.0, bestClearance) * smoothstep(-0.2, 0.9, bestPos.y);
    }

    if (coverage <= 0.005) discard;

    float eps = 0.14;
    vec3 N;
    float rockGrain;
    if (uDawn < 0.05) {
      float hL = sampleBaseH(shadePos.xz - vec2(eps, 0.0));
      float hR = sampleBaseH(shadePos.xz + vec2(eps, 0.0));
      float hD = sampleBaseH(shadePos.xz - vec2(0.0, eps));
      float hU = sampleBaseH(shadePos.xz + vec2(0.0, eps));
      N = normalize(vec3(hL - hR, 2.0 * eps, hD - hU));
      rockGrain = 0.25 + 0.35 * smoothstep(0.0, 12.0, shadePos.y);
    } else {
      float hL = sampleRockH(shadePos.xz - vec2(eps, 0.0));
      float hR = sampleRockH(shadePos.xz + vec2(eps, 0.0));
      float hD = sampleRockH(shadePos.xz - vec2(0.0, eps));
      float hU = sampleRockH(shadePos.xz + vec2(0.0, eps));
      float strata = sin(shadePos.y * 3.1 + fbm(shadePos.xz * 0.36) * 3.8) * 0.12;
      N = normalize(vec3(hL - hR + strata * 0.25, 2.0 * eps, hD - hU));
      rockGrain = fbm(vec2(shadePos.x * 0.62 + shadePos.z * 0.48, shadePos.y * 0.88));
    }

    float rimView = 1.0 - max(dot(N, -dir), 0.0);
    float crestMask = smoothstep(0.6, 5.5, shadePos.y);
    float horizonBack = smoothstep(0.28, -0.52, N.z) * (0.45 + 0.55 * smoothstep(-0.25, 0.65, N.x));
    float saddleAlign = 0.48 + 0.52 * exp(-pow((shadePos.x - 50.0) / 46.0, 2.0));
    float grazing = pow(clamp(rimView, 0.0001, 1.0), 2.15);

    vec3 warmPeach = vec3(1.0, 0.722, 0.467); // #FFB877
    float warmBoost = 1.0 + clamp(uHorizonWarm, 0.0, 1.0) * 0.75;

    // Pre-dawn obsidian rock + faint warm horizon-facing rim + soft atmospheric base haze
    vec3 pdRock = mix(vec3(0.006, 0.012, 0.024), vec3(0.018, 0.032, 0.058), rockGrain * 0.55);
    float warmRim = grazing * (0.35 + 0.65 * horizonBack) * crestMask * saddleAlign;
    pdRock += warmPeach * warmRim * (0.17 * warmBoost);
    if (!hit && uDawn < 0.05) {
      pdRock += warmPeach * crestMask * saddleAlign * 0.12 * warmBoost;
    }

    float hazeNoise = 0.78 + 0.44 * noise(shadePos.xz * 0.12 + vec2(uTime * 0.025, 0.0));
    float baseHaze = exp(-pow(max(shadePos.y, 0.0001) / 3.1, 1.35)) * hazeNoise;
    float depthHaze = smoothstep(145.0, 265.0, shadeT);
    vec3 pdMist = vec3(0.036, 0.086, 0.172); // matches pre-dawn horizon sea mist
    pdRock = mix(pdRock, pdMist, clamp(max(baseHaze * 0.72, depthHaze * 0.52), 0.0, 0.84));

    // Preserve seamless continuity with full Dawn when uDawn > 0
    vec3 col = pdRock;
    if (uDawn > 0.001) {
      float dAmt = smoothstep(0.08, 0.96, uDawn);
      vec3 sunSide = normalize(vec3(-0.36, 0.24, -0.90));
      float dRim = max(dot(N, sunSide), 0.0) * (0.45 + 0.55 * rockGrain);
      float strataCrag = 0.85 + 0.30 * rockGrain;
      vec3 dRock = mix(vec3(0.024, 0.032, 0.052), vec3(0.11, 0.10, 0.13), rockGrain * 0.68) * strataCrag;
      dRock += warmPeach * (dRim * 0.52 + grazing * (0.35 + 0.65 * horizonBack) * 0.34 + smoothstep(8.0, 22.0, shadePos.y) * 0.08);
      vec3 dMist = mix(vec3(0.28, 0.26, 0.34), warmPeach, 0.44);
      float dDepthHaze = smoothstep(190.0, 420.0, shadeT);
      dRock = mix(dRock, dMist, clamp(max(baseHaze * 0.44, dDepthHaze * 0.26), 0.0, 0.56));
      col = mix(col, dRock, dAmt);
    }

    if (uDiveT > 0.001) {
      vec3 abyssTone = mix(vec3(0.008, 0.031, 0.071), vec3(0.014, 0.068, 0.132), clamp(uPreDawn * 1.35, 0.0, 1.0));
      col = mix(col, abyssTone, smoothstep(0.18, 0.72, uDiveT));
    }

    // Softly melt base into sea water surface and mist in cleanly once emerged
    float waterFeather = smoothstep(-0.20, 1.25 + (rockGrain - 0.5) * 0.4, shadePos.y);
    float alpha = coverage * waterFeather * smoothstep(0.28, 0.80, max(uPreDawn, uDawn));
    float cDither = (hash(gl_FragCoord.xy + fract(uTime * 7.1)) - 0.5) * 0.004;
    gl_FragColor = vec4(clamp(col + cDither, 0.0, 1.0), alpha);
  }
`;
}

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`Shader error: ${gl.getShaderInfoLog(s)}`);
  return s;
}

function link(gl, vs, fs) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`Link error: ${gl.getProgramInfoLog(p)}`);
  return p;
}

function buildGrid(gl, segX, segZ) {
  const verts = new Float32Array((segX + 1) * (segZ + 1) * 2);
  let k = 0;
  for (let iz = 0; iz <= segZ; iz++) {
    for (let ix = 0; ix <= segX; ix++) {
      verts[k++] = ix / segX;
      verts[k++] = iz / segZ;
    }
  }
  const idx = [];
  const stride = segX + 1;
  for (let iz = 0; iz < segZ; iz++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iz * stride + ix;
      idx.push(a, a + 1, a + stride, a + 1, a + stride + 1, a + stride);
    }
  }
  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
  const ibo = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
  return { vbo, ibo, count: idx.length };
}

function buildCliff(gl, mode, segX = 76, segZ = 60) {
  const xMin = mode === 1 ? -6.0 : 4.0;
  const xMax = mode === 1 ? 158.0 : 154.0;
  const zMin = mode === 1 ? -182.0 : -188.0;
  const zMax = mode === 1 ? -68.0 : -82.0;
  const cols = segX + 1, rows = segZ + 1;
  const pos = new Float32Array(cols * rows * 3);
  const norm = new Float32Array(cols * rows * 3);
  const h = new Float32Array(cols * rows);

  for (let iz = 0; iz <= segZ; iz++) {
    const z = lerp(zMin, zMax, iz / segZ);
    for (let ix = 0; ix <= segX; ix++) {
      const x = lerp(xMin, xMax, ix / segX);
      const y = headlandHeight(x, z, mode);
      const i = iz * cols + ix;
      h[i] = y;
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    }
  }
  const dx = (xMax - xMin) / segX;
  const dz = (zMax - zMin) / segZ;
  for (let iz = 0; iz <= segZ; iz++) {
    for (let ix = 0; ix <= segX; ix++) {
      const nx = (h[iz * cols + Math.max(0, ix - 1)] - h[iz * cols + Math.min(segX, ix + 1)]) / (2 * dx);
      const nz = (h[Math.max(0, iz - 1) * cols + ix] - h[Math.min(segZ, iz + 1) * cols + ix]) / (2 * dz);
      const l = Math.hypot(nx, 1, nz) || 1;
      const i = (iz * cols + ix) * 3;
      norm[i] = nx / l; norm[i + 1] = 1 / l; norm[i + 2] = nz / l;
    }
  }
  const idx = [];
  for (let iz = 0; iz < segZ; iz++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iz * cols + ix;
      idx.push(a, a + cols, a + 1, a + 1, a + cols, a + cols + 1);
    }
  }
  const posBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
  gl.bufferData(gl.ARRAY_BUFFER, pos, gl.STATIC_DRAW);
  const normBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, normBuf);
  gl.bufferData(gl.ARRAY_BUFFER, norm, gl.STATIC_DRAW);
  const ibo = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
  return { posBuf, normBuf, ibo, count: idx.length };
}

function fillCoastRows(data, w, h, rowStart, rowEnd) {
  for (let iz = rowStart; iz < rowEnd; iz++) {
    const z = lerp(-188.0, -62.0, iz / (h - 1));
    for (let ix = 0; ix < w; ix++) {
      const x = lerp(-12.0, 172.0, ix / (w - 1));
      const y = headlandHeight(x, z, 1);
      const norm = clamp((y + 4.5) / 38.0, 0, 1);
      const v16 = Math.round(norm * 65535);
      const idx = (iz * w + ix) * 4;
      data[idx] = (v16 >> 8) & 255;
      data[idx + 1] = v16 & 255;
      data[idx + 2] = 0;
      data[idx + 3] = 255;
    }
  }
}

export function createHeroOcean(canvas, { isMobile, initialVariant, lowEnd = false }) {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: true, depth: true, powerPreference: 'high-performance' });
  if (!gl) throw new Error('WebGL unavailable');

  let variant = initialVariant;
  let mobileFlag = isMobile;
  let lowEndFlag = Boolean(isMobile && lowEnd);
  const skyProg = link(gl, SKY_VERT, SKY_FRAG);
  const oceanProg = link(gl, OCEAN_VERT, makeOceanFrag(isMobile));
  const cliffProg = link(gl, CLIFF_VERT, CLIFF_FRAG);
  const coastW = 1024;
  const coastH = 768;
  let coastProg = null;
  let coastTex = null;
  let coastLoc = null;
  let coastData = null;
  let coastRow = 0;
  let coastUploaded = false;
  let warmPassStep = 0;
  let warmFbo = null;
  let warmTex = null;

  function ensureWarmFbo() {
    if (warmFbo) return;
    warmTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, warmTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 2, 2, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    warmFbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, warmFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, warmTex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  function warmSingleShaderBranch(step) {
    ensureWarmFbo();
    const cam = computeHeroCamera(0, 0, 0, 0, isMobile, 1.0, 1.0);
    const proj = mat4Perspective(fovRad, aspect, 0.35, 1650.0);
    const view = mat4LookAt(cam.eye, cam.target, [0, 1, 0]);
    const vp = mat4Multiply(proj, view);

    gl.bindFramebuffer(gl.FRAMEBUFFER, warmFbo);
    gl.viewport(0, 0, 2, 2);
    gl.depthMask(false);
    gl.disable(gl.DEPTH_TEST);

    if (step === 0) {
      gl.useProgram(skyProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, skyQuad);
      gl.enableVertexAttribArray(skyLoc.aPos);
      gl.vertexAttribPointer(skyLoc.aPos, 2, gl.FLOAT, false, 0, 0);
      gl.uniform3fv(skyLoc.uCamEye, cam.eye);
      gl.uniform3fv(skyLoc.uCamForward, cam.forward);
      gl.uniform3fv(skyLoc.uCamRight, cam.right);
      gl.uniform3fv(skyLoc.uCamUp, cam.up);
      gl.uniform1f(skyLoc.uAspect, aspect);
      gl.uniform1f(skyLoc.uTanHalfFov, Math.tan(fovRad * 0.5));
      gl.uniform1f(skyLoc.uTime, 0);
      gl.uniform1f(skyLoc.uProgress, 0);
      gl.uniform1f(skyLoc.uDiveT, 0);
      gl.uniform1f(skyLoc.uMode, variant.mode);
      gl.uniform1f(skyLoc.uLightning, 0);
      gl.uniform1f(skyLoc.uPreDawn, 0.8);
      gl.uniform1f(skyLoc.uHorizonWarm, 0.5);
      gl.uniform1f(skyLoc.uDawn, 0.9);
      gl.uniform1f(skyLoc.uSunStyle, 0);
      gl.uniform3fv(skyLoc.uBeaconPos, BEACON_POS_BY_MODE[variant.mode]);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    } else if (step === 1) {
      gl.useProgram(oceanProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, oceanMesh.vbo);
      gl.enableVertexAttribArray(oceanLoc.aGrid);
      gl.vertexAttribPointer(oceanLoc.aGrid, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, oceanMesh.ibo);
      gl.uniformMatrix4fv(oceanLoc.uViewProj, false, vp);
      gl.uniform1f(oceanLoc.uTime, 0);
      gl.uniform1f(oceanLoc.uProgress, 0);
      gl.uniform1f(oceanLoc.uSurgeFront, 0);
      gl.uniform3fv(oceanLoc.uCamEye, cam.eye);
      gl.uniform1f(oceanLoc.uDiveT, 0);
      gl.uniform1f(oceanLoc.uMode, variant.mode);
      gl.uniform1f(oceanLoc.uLightning, 0);
      gl.uniform1f(oceanLoc.uPreDawn, 0.8);
      gl.uniform1f(oceanLoc.uHorizonWarm, 0.5);
      gl.uniform1f(oceanLoc.uDawn, 0.9);
      gl.uniform1f(oceanLoc.uIsMobile, isMobile ? 1.0 : 0.0);
      gl.uniform3fv(oceanLoc.uBeaconPos, BEACON_POS_BY_MODE[variant.mode]);
      gl.uniform2fv(oceanLoc.uWakeXZ, wakeXZ);
      gl.uniform1fv(oceanLoc.uWakePow, wakePow);
      gl.drawElements(gl.TRIANGLES, 3, gl.UNSIGNED_SHORT, 0);
    } else if (step === 2 && coastProg && coastTex) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_ALPHA);
      gl.useProgram(coastProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, skyQuad);
      gl.enableVertexAttribArray(coastLoc.aPos);
      gl.vertexAttribPointer(coastLoc.aPos, 2, gl.FLOAT, false, 0, 0);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, coastTex);
      gl.uniform1i(coastLoc.uCoastMap, 0);
      gl.uniform3fv(coastLoc.uCamEye, cam.eye);
      gl.uniform3fv(coastLoc.uCamForward, cam.forward);
      gl.uniform3fv(coastLoc.uCamRight, cam.right);
      gl.uniform3fv(coastLoc.uCamUp, cam.up);
      gl.uniform1f(coastLoc.uAspect, aspect);
      gl.uniform1f(coastLoc.uTanHalfFov, Math.tan(fovRad * 0.5));
      gl.uniform1f(coastLoc.uTime, 0);
      gl.uniform1f(coastLoc.uDiveT, 0);
      gl.uniform1f(coastLoc.uPreDawn, 0.8);
      gl.uniform1f(coastLoc.uHorizonWarm, 0.5);
      gl.uniform1f(coastLoc.uDawn, 0.0);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      gl.disable(gl.BLEND);
    } else if (step === 3 && cliffs[variant.mode]) {
      const cliffMesh = cliffs[variant.mode];
      gl.useProgram(cliffProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, cliffMesh.posBuf);
      gl.enableVertexAttribArray(cliffLoc.aPos);
      gl.vertexAttribPointer(cliffLoc.aPos, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, cliffMesh.normBuf);
      gl.enableVertexAttribArray(cliffLoc.aNormal);
      gl.vertexAttribPointer(cliffLoc.aNormal, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, cliffMesh.ibo);
      gl.uniformMatrix4fv(cliffLoc.uViewProj, false, vp);
      gl.uniform3fv(cliffLoc.uCamEye, cam.eye);
      gl.uniform1f(cliffLoc.uTime, 0);
      gl.uniform1f(cliffLoc.uProgress, 0);
      gl.uniform1f(cliffLoc.uDiveT, 0);
      gl.uniform1f(cliffLoc.uMode, variant.mode);
      gl.uniform1f(cliffLoc.uLightning, 0);
      gl.uniform1f(cliffLoc.uPreDawn, 0);
      gl.uniform1f(cliffLoc.uHorizonWarm, 0);
      gl.uniform1f(cliffLoc.uDawn, 1.0);
      gl.uniform3fv(cliffLoc.uBeaconPos, BEACON_POS_BY_MODE[variant.mode]);
      gl.drawElements(gl.TRIANGLES, 3, gl.UNSIGNED_SHORT, 0);
    }

    gl.depthMask(true);
    gl.enable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);

    if (step >= 3 && warmFbo) {
      gl.deleteFramebuffer(warmFbo);
      gl.deleteTexture(warmTex);
      warmFbo = null;
      warmTex = null;
    }
  }

  function initCoastProgram() {
    if (coastProg) return;
    coastProg = link(gl, COAST_VERT, makeCoastFrag(isMobile, coastW, coastH, lowEndFlag));
    coastLoc = {
      aPos: gl.getAttribLocation(coastProg, 'aPos'),
      uCoastMap: gl.getUniformLocation(coastProg, 'uCoastMap'),
      uCamEye: gl.getUniformLocation(coastProg, 'uCamEye'),
      uCamForward: gl.getUniformLocation(coastProg, 'uCamForward'),
      uCamRight: gl.getUniformLocation(coastProg, 'uCamRight'),
      uCamUp: gl.getUniformLocation(coastProg, 'uCamUp'),
      uAspect: gl.getUniformLocation(coastProg, 'uAspect'),
      uTanHalfFov: gl.getUniformLocation(coastProg, 'uTanHalfFov'),
      uTime: gl.getUniformLocation(coastProg, 'uTime'),
      uDiveT: gl.getUniformLocation(coastProg, 'uDiveT'),
      uPreDawn: gl.getUniformLocation(coastProg, 'uPreDawn'),
      uHorizonWarm: gl.getUniformLocation(coastProg, 'uHorizonWarm'),
      uDawn: gl.getUniformLocation(coastProg, 'uDawn')
    };
    coastData = new Uint8Array(coastW * coastH * 4);
  }

  function finalizeCoastTexture() {
    if (coastUploaded) return;
    initCoastProgram();
    if (coastRow < coastH) {
      fillCoastRows(coastData, coastW, coastH, coastRow, coastH);
      coastRow = coastH;
    }
    if (!coastTex) {
      coastTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, coastTex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    } else {
      gl.bindTexture(gl.TEXTURE_2D, coastTex);
    }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, coastW, coastH, 0, gl.RGBA, gl.UNSIGNED_BYTE, coastData);
    coastUploaded = true;
    coastData = null;
  }

  function warmIdleSlice(maxMs = 3.2) {
    if (coastUploaded && warmPassStep >= 4) return true;
    const t0 = performance.now();
    if (!coastProg) {
      initCoastProgram();
      if (performance.now() - t0 >= maxMs) return false;
    }
    while (coastRow < coastH) {
      const nextEnd = Math.min(coastH, coastRow + 16);
      fillCoastRows(coastData, coastW, coastH, coastRow, nextEnd);
      coastRow = nextEnd;
      if (performance.now() - t0 >= maxMs) return false;
    }
    if (!coastUploaded) {
      finalizeCoastTexture();
      if (performance.now() - t0 >= maxMs) return false;
    }
    while (warmPassStep < 4) {
      warmSingleShaderBranch(warmPassStep);
      warmPassStep++;
      if (performance.now() - t0 >= maxMs) return false;
    }
    return warmPassStep >= 4;
  }

  function ensureCoastResources() {
    if (!coastUploaded) finalizeCoastTexture();
  }

  const skyQuad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, skyQuad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);

  const oceanSeg = lowEndFlag && isMobile ? 72 : (isMobile ? 105 : 172);
  let oceanMesh = buildGrid(gl, oceanSeg, oceanSeg);
  let lowOceanMesh = lowEndFlag && isMobile ? oceanMesh : null;
  // Higher-density coastal rock geometry specifically for locked /h2 (/) Starlit Ridge
  const cliffs = [0, 1, 2, 3].map((m) =>
    m === 1
      ? buildCliff(gl, m, lowEndFlag && isMobile ? 54 : (isMobile ? 84 : 136), lowEndFlag && isMobile ? 42 : (isMobile ? 64 : 104))
      : buildCliff(gl, m, isMobile ? 54 : 78, isMobile ? 42 : 62)
  );

  const skyLoc = {
    aPos: gl.getAttribLocation(skyProg, 'aPos'),
    uCamEye: gl.getUniformLocation(skyProg, 'uCamEye'),
    uCamForward: gl.getUniformLocation(skyProg, 'uCamForward'),
    uCamRight: gl.getUniformLocation(skyProg, 'uCamRight'),
    uCamUp: gl.getUniformLocation(skyProg, 'uCamUp'),
    uAspect: gl.getUniformLocation(skyProg, 'uAspect'),
    uTanHalfFov: gl.getUniformLocation(skyProg, 'uTanHalfFov'),
    uTime: gl.getUniformLocation(skyProg, 'uTime'),
    uProgress: gl.getUniformLocation(skyProg, 'uProgress'),
    uDiveT: gl.getUniformLocation(skyProg, 'uDiveT'),
    uMode: gl.getUniformLocation(skyProg, 'uMode'),
    uLightning: gl.getUniformLocation(skyProg, 'uLightning'),
    uPreDawn: gl.getUniformLocation(skyProg, 'uPreDawn'),
    uHorizonWarm: gl.getUniformLocation(skyProg, 'uHorizonWarm'),
    uDawn: gl.getUniformLocation(skyProg, 'uDawn'),
    uSunStyle: gl.getUniformLocation(skyProg, 'uSunStyle'),
    uBeaconPos: gl.getUniformLocation(skyProg, 'uBeaconPos')
  };

  const oceanLoc = {
    aGrid: gl.getAttribLocation(oceanProg, 'aGrid'),
    uViewProj: gl.getUniformLocation(oceanProg, 'uViewProj'),
    uTime: gl.getUniformLocation(oceanProg, 'uTime'),
    uProgress: gl.getUniformLocation(oceanProg, 'uProgress'),
    uSurgeFront: gl.getUniformLocation(oceanProg, 'uSurgeFront'),
    uCamEye: gl.getUniformLocation(oceanProg, 'uCamEye'),
    uDiveT: gl.getUniformLocation(oceanProg, 'uDiveT'),
    uMode: gl.getUniformLocation(oceanProg, 'uMode'),
    uLightning: gl.getUniformLocation(oceanProg, 'uLightning'),
    uPreDawn: gl.getUniformLocation(oceanProg, 'uPreDawn'),
    uHorizonWarm: gl.getUniformLocation(oceanProg, 'uHorizonWarm'),
    uDawn: gl.getUniformLocation(oceanProg, 'uDawn'),
    uIsMobile: gl.getUniformLocation(oceanProg, 'uIsMobile'),
    uBeaconPos: gl.getUniformLocation(oceanProg, 'uBeaconPos'),
    uWakeXZ: gl.getUniformLocation(oceanProg, 'uWakeXZ[0]'),
    uWakePow: gl.getUniformLocation(oceanProg, 'uWakePow[0]')
  };

  const cliffLoc = {
    aPos: gl.getAttribLocation(cliffProg, 'aPos'),
    aNormal: gl.getAttribLocation(cliffProg, 'aNormal'),
    uViewProj: gl.getUniformLocation(cliffProg, 'uViewProj'),
    uCamEye: gl.getUniformLocation(cliffProg, 'uCamEye'),
    uTime: gl.getUniformLocation(cliffProg, 'uTime'),
    uProgress: gl.getUniformLocation(cliffProg, 'uProgress'),
    uDiveT: gl.getUniformLocation(cliffProg, 'uDiveT'),
    uMode: gl.getUniformLocation(cliffProg, 'uMode'),
    uLightning: gl.getUniformLocation(cliffProg, 'uLightning'),
    uPreDawn: gl.getUniformLocation(cliffProg, 'uPreDawn'),
    uHorizonWarm: gl.getUniformLocation(cliffProg, 'uHorizonWarm'),
    uDawn: gl.getUniformLocation(cliffProg, 'uDawn'),
    uBeaconPos: gl.getUniformLocation(cliffProg, 'uBeaconPos')
  };

  const wakeXZ = new Float32Array(MAX_WAKE * 2);
  const wakePow = new Float32Array(MAX_WAKE);
  let wakeIdx = 0;

  let aspect = 1.6;
  let fovRad = (48 * Math.PI) / 180;
  let lastCam = computeHeroCamera(0, 0, 0, 0, isMobile);

  function resize(w, h, mobile) {
    mobileFlag = Boolean(mobile);
    aspect = Math.max(1, w) / Math.max(1, h);
    fovRad = ((mobile ? 60 : 48) * Math.PI) / 180;
    const dprMax = mobile ? (lowEndFlag ? 1.1 : 1.5) : 2;
    const dpr = Math.min(window.devicePixelRatio || 1, dprMax);
    canvas.width = Math.round(Math.max(1, w) * dpr);
    canvas.height = Math.round(Math.max(1, h) * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
  }

  function setLowEnd(flag) {
    if (!mobileFlag) return;
    const next = Boolean(flag);
    if (next === lowEndFlag) return;
    lowEndFlag = next;
    if (lowEndFlag) {
      if (!lowOceanMesh) lowOceanMesh = buildGrid(gl, 72, 72);
      oceanMesh = lowOceanMesh;
    }
  }

  function setVariant(next) {
    variant = next;
  }

  function addPointerWake(nx, ny, strength = 0.85) {
    const hit = intersectOceanPlane(lastCam, nx * 2 - 1, 1 - ny * 2, aspect, fovRad, 0);
    if (!hit) return null;
    wakeXZ[wakeIdx * 2] = hit[0];
    wakeXZ[wakeIdx * 2 + 1] = hit[2];
    wakePow[wakeIdx] = clamp(strength, 0.2, 1.0);
    wakeIdx = (wakeIdx + 1) % MAX_WAKE;
    return hit;
  }

  gl.enable(gl.DEPTH_TEST);
  gl.disable(gl.CULL_FACE);

  function render({ dt, time, progress, parallaxX, parallaxY, mobileFlag, dawn = 0, preDawn = 0, horizonWarm = 0, sunStyle = 0 }) {
    const decay = Math.exp(-dt * 1.15);
    for (let i = 0; i < MAX_WAKE; i++) wakePow[i] *= decay;

    const dawnVal = clamp(dawn, 0, 1);
    const preDawnVal = clamp(preDawn, 0, 1);
    const horizonWarmVal = clamp(horizonWarm, 0, 1);
    const sunStyleVal = clamp(Number(sunStyle) || 0, 0, 3);
    const cam = computeHeroCamera(progress, time, parallaxX, parallaxY, mobileFlag, dawnVal, preDawnVal);
    const surfClipBlend = smoothstep(0.001, 0.15, preDawnVal) * (1.0 - smoothstep(0.15, 0.85, dawnVal));
    const farClip = lerp(320.0, 1650.0, surfClipBlend);
    const proj = mat4Perspective(fovRad, aspect, 0.35, farClip);
    const view = mat4LookAt(cam.eye, cam.target, [0, 1, 0]);
    const vp = mat4Multiply(proj, view);
    lastCam = cam;
    const surgeFront = getFront(progress);
    const lightning = computeLightning(time, variant.mode);
    const beaconPos = BEACON_POS_BY_MODE[variant.mode];

    gl.clearColor(0.010, 0.018, 0.032, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // 1. Sky dome
    gl.depthMask(false);
    gl.useProgram(skyProg);
    gl.bindBuffer(gl.ARRAY_BUFFER, skyQuad);
    gl.enableVertexAttribArray(skyLoc.aPos);
    gl.vertexAttribPointer(skyLoc.aPos, 2, gl.FLOAT, false, 0, 0);
    gl.uniform3fv(skyLoc.uCamEye, cam.eye);
    gl.uniform3fv(skyLoc.uCamForward, cam.forward);
    gl.uniform3fv(skyLoc.uCamRight, cam.right);
    gl.uniform3fv(skyLoc.uCamUp, cam.up);
    gl.uniform1f(skyLoc.uAspect, aspect);
    gl.uniform1f(skyLoc.uTanHalfFov, Math.tan(fovRad * 0.5));
    gl.uniform1f(skyLoc.uTime, time);
    gl.uniform1f(skyLoc.uProgress, progress);
    gl.uniform1f(skyLoc.uDiveT, cam.diveT);
    gl.uniform1f(skyLoc.uMode, variant.mode);
    gl.uniform1f(skyLoc.uLightning, lightning);
    gl.uniform1f(skyLoc.uPreDawn, preDawnVal);
    gl.uniform1f(skyLoc.uHorizonWarm, horizonWarmVal);
    gl.uniform1f(skyLoc.uDawn, dawnVal);
    gl.uniform1f(skyLoc.uSunStyle, sunStyleVal);
    gl.uniform3fv(skyLoc.uBeaconPos, beaconPos);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.depthMask(true);

    // 2. Exact Hero Ocean + Seamless Wet Seashore (uses identical mesh & wave scale in Dawn)
    const activeOceanMesh = oceanMesh;
    gl.useProgram(oceanProg);
    gl.bindBuffer(gl.ARRAY_BUFFER, activeOceanMesh.vbo);
    gl.enableVertexAttribArray(oceanLoc.aGrid);
    gl.vertexAttribPointer(oceanLoc.aGrid, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, activeOceanMesh.ibo);
    gl.uniformMatrix4fv(oceanLoc.uViewProj, false, vp);
    gl.uniform1f(oceanLoc.uTime, time);
    gl.uniform1f(oceanLoc.uProgress, progress);
    gl.uniform1f(oceanLoc.uSurgeFront, surgeFront);
    gl.uniform3fv(oceanLoc.uCamEye, cam.eye);
    gl.uniform1f(oceanLoc.uDiveT, cam.diveT);
    gl.uniform1f(oceanLoc.uMode, variant.mode);
    gl.uniform1f(oceanLoc.uLightning, lightning);
    gl.uniform1f(oceanLoc.uPreDawn, preDawnVal);
    gl.uniform1f(oceanLoc.uHorizonWarm, horizonWarmVal);
    gl.uniform1f(oceanLoc.uDawn, dawnVal);
    gl.uniform1f(oceanLoc.uIsMobile, mobileFlag ? 1.0 : 0.0);
    gl.uniform3fv(oceanLoc.uBeaconPos, beaconPos);
    gl.uniform2fv(oceanLoc.uWakeXZ, wakeXZ);
    gl.uniform1fv(oceanLoc.uWakePow, wakePow);
    gl.drawElements(gl.TRIANGLES, activeOceanMesh.count, gl.UNSIGNED_SHORT, 0);

    // 3. Cliff / Headland (only drawn above surface)
    // Pre-Dawn keeps smooth silhouettes via idle-warmed raymarch; Dawn transitions cleanly onto exact Hero cliff mesh
    if (cam.eye[1] > -0.4) {
      const usePreDawnSil = variant.mode === 1 && preDawnVal > 0.28 && dawnVal < 0.45;
      if (usePreDawnSil) {
        ensureCoastResources();
        gl.depthMask(false);
        gl.disable(gl.DEPTH_TEST);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.useProgram(coastProg);
        gl.bindBuffer(gl.ARRAY_BUFFER, skyQuad);
        gl.enableVertexAttribArray(coastLoc.aPos);
        gl.vertexAttribPointer(coastLoc.aPos, 2, gl.FLOAT, false, 0, 0);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, coastTex);
        gl.uniform1i(coastLoc.uCoastMap, 0);
        gl.uniform3fv(coastLoc.uCamEye, cam.eye);
        gl.uniform3fv(coastLoc.uCamForward, cam.forward);
        gl.uniform3fv(coastLoc.uCamRight, cam.right);
        gl.uniform3fv(coastLoc.uCamUp, cam.up);
        gl.uniform1f(coastLoc.uAspect, aspect);
        gl.uniform1f(coastLoc.uTanHalfFov, Math.tan(fovRad * 0.5));
        gl.uniform1f(coastLoc.uTime, time);
        gl.uniform1f(coastLoc.uDiveT, cam.diveT);
        gl.uniform1f(coastLoc.uPreDawn, preDawnVal * (1.0 - smoothstep(0.05, 0.45, dawnVal)));
        gl.uniform1f(coastLoc.uHorizonWarm, horizonWarmVal);
        gl.uniform1f(coastLoc.uDawn, 0.0);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
        gl.disable(gl.BLEND);
        gl.enable(gl.DEPTH_TEST);
        gl.depthMask(true);
      }
      if (!usePreDawnSil || dawnVal > 0.05) {
        const cm = cliffs[variant.mode];
        gl.useProgram(cliffProg);
        gl.bindBuffer(gl.ARRAY_BUFFER, cm.posBuf);
        gl.enableVertexAttribArray(cliffLoc.aPos);
        gl.vertexAttribPointer(cliffLoc.aPos, 3, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, cm.normBuf);
        gl.enableVertexAttribArray(cliffLoc.aNormal);
        gl.vertexAttribPointer(cliffLoc.aNormal, 3, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, cm.ibo);
        gl.uniformMatrix4fv(cliffLoc.uViewProj, false, vp);
        gl.uniform3fv(cliffLoc.uCamEye, cam.eye);
        gl.uniform1f(cliffLoc.uTime, time);
        gl.uniform1f(cliffLoc.uProgress, progress);
        gl.uniform1f(cliffLoc.uDiveT, cam.diveT);
        gl.uniform1f(cliffLoc.uMode, variant.mode);
        gl.uniform1f(cliffLoc.uLightning, lightning);
        gl.uniform1f(cliffLoc.uPreDawn, preDawnVal);
        gl.uniform1f(cliffLoc.uHorizonWarm, horizonWarmVal);
        gl.uniform1f(cliffLoc.uDawn, dawnVal);
        gl.uniform3fv(cliffLoc.uBeaconPos, beaconPos);
        gl.drawElements(gl.TRIANGLES, cm.count, gl.UNSIGNED_SHORT, 0);
      }
    }

    return { cam, vp, surgeFront };
  }

  return { resize, setVariant, setLowEnd, addPointerWake, render, warmIdleSlice };
}
