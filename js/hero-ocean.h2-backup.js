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

// Exact /c3 camera glide & dive
function computeHeroCamera(progress, time, px, py, isMobile) {
  const p = clamp(progress, 0, 1);
  const moveT = smoothstep(0.0, 0.72, p);
  const diveT = smoothstep(0.74, 0.98, p);

  const swayX = Math.sin(time * 0.20) * 0.36 + px * 1.1;
  const swayY = Math.cos(time * 0.16) * 0.18 - py * 0.5;
  const m = isMobile ? [0.0, 2.0, 5.0] : [0.0, 0.0, 0.0];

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

  if (diveT > 0.001) {
    const e = diveT * diveT * (3 - 2 * diveT);
    eye = [lerp(eye[0], -1.0, e), lerp(eye[1], -5.4, e), lerp(eye[2], -4.0, e)];
    target = [lerp(target[0], 1.0, e), lerp(target[1], 2.2, e), lerp(target[2], -44.0, e)];
  }

  const forward = normalize3(sub3(target, eye));
  const right = normalize3(cross3(forward, [0, 1, 0]));
  const up = cross3(right, forward);
  return { eye, target, forward, right, up, diveT };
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
    // /h2 Starlit Ridge: taller, sharper stepped volcanic promontory with crisp angular crest
    const cx = 60.0, cz = -132.0;
    const nx = (x - cx) / 44.0, nz = (z - cz) / 34.0;
    const d = Math.hypot(nx * 0.92, nz);
    const warp = Math.sin(z * 0.075) * 0.12 + Math.cos(x * 0.06) * 0.10;
    const mainMask = 1.0 - smoothstep(0.32, 1.02, d + warp);
    // Secondary jutting basalt ridge nose pointing decisively left into the bay
    const spurD = Math.hypot((x - 36.0) / 19.0, (z + 126.0) / 15.0);
    const spur = (1.0 - smoothstep(0.28, 1.0, spurD)) * 0.68;
    const rightExt = smoothstep(cx - 18.0, cx + 14.0, x) * (1.0 - smoothstep(0.28, 1.0, Math.abs(nz)));
    const mask = Math.max(mainMask, spur, rightExt * 0.94);
    if (mask <= 0.001) return -4.2;
    const crags =
      Math.sin(x * 0.14 + z * 0.09) * 1.55 +
      Math.cos(x * 0.31 - z * 0.22) * 0.85 +
      Math.sin(x * 0.62 + z * 0.45) * 0.38;
    // Slight terrace shelf near mid-height for authentic volcanic cliff silhouette
    const shaped = Math.pow(mask, 0.56);
    const tier = Math.sin(shaped * Math.PI * 2.0) * 0.04;
    return -3.8 + (shaped + tier) * (19.6 + crags * 0.85);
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
  [44.0, headlandHeight(44.0, -130.0, 1) + 1.0, -130.0],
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

    // Exact /c3 midnight gradient
    vec3 zenith = vec3(0.010, 0.018, 0.032);
    vec3 midSky = vec3(0.028, 0.044, 0.068);
    vec3 hazeCol = vec3(0.072, 0.095, 0.125);
    vec3 col = mix(zenith, midSky, smoothstep(0.55, 0.08, elev));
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
    if (uDiveT < 0.35) {
      vec3 bDir = normalize(uBeaconPos - uCamEye);
      float dotB = max(dot(dir, bDir), 0.0);
      float pulse = 0.76 + 0.24 * sin(uTime * 1.25);
      col += vec3(1.0, 0.88, 0.64) * pow(dotB, 28000.0) * 2.25 * pulse;
      col += vec3(0.95, 0.68, 0.34) * (pow(dotB, 1400.0) * 0.30 + pow(dotB, 110.0) * 0.048) * pulse;
    }

    if (dir.y < 0.0) {
      col = mix(col, vec3(0.008, 0.020, 0.036), smoothstep(0.0, -0.06, dir.y));
    }

    if (uDiveT > 0.001) {
      float rayAng = atan(dir.x, -dir.z);
      float shafts = pow(0.5 + 0.5 * sin(rayAng * 9.0 + uTime * 0.45), 3.0) * smoothstep(-0.35, 0.45, dir.y);
      vec3 under = vec3(0.014, 0.095, 0.165) + vec3(0.06, 0.32, 0.48) * shafts * 0.55;
      col = mix(col, mix(under, vec3(0.008, 0.031, 0.071), smoothstep(0.55, 0.98, uDiveT)), smoothstep(0.08, 0.90, uDiveT));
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
    float x = mix(-155.0, 140.0, aGrid.x);
    float z = mix(48.0, -245.0, pow(aGrid.y, 1.88));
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

const OCEAN_FRAG = `
  precision highp float;
  uniform vec3 uCamEye;
  uniform float uTime;
  uniform float uProgress;
  uniform float uSurgeFront;
  uniform float uDiveT;
  uniform float uLightning;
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
    float a = 0.5;
    mat2 r = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = r * p * 2.07 + vec2(13.1, 7.9);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 wp = vWorldPos.xz;
    vec3 V = normalize(uCamEye - vWorldPos);
    bool underwater = uCamEye.y < 0.08;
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

    if (underwater) {
      vec3 U = -N;
      float upFres = pow(1.0 - max(dot(U, V), 0.0), 2.5);
      float caustics = pow(smoothstep(0.32, 0.88, fbm(flow1 * 1.45 + vec2(hM * 0.6))), 2.2);
      vec3 ceilCol = mix(vec3(0.015, 0.095, 0.18), vec3(0.09, 0.56, 0.78), upFres * 0.55 + caustics * 0.65);
      ceilCol += vec3(0.22, 0.86, 1.0) * max(vCrest * 0.9, 0.0) * smoothstep(0.08, 0.45, uProgress);
      gl_FragColor = vec4(mix(ceilCol, vec3(0.008, 0.031, 0.071), smoothstep(0.55, 0.98, uDiveT)), 1.0);
      return;
    }

    float NoV = max(dot(N, V), 0.0);
    float fresnel = 0.02 + 0.98 * pow(1.0 - NoV, 4.8);
    vec3 R = reflect(-V, N);
    float reflSky = smoothstep(-0.08, 0.52, R.y);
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

    float bioActivity = clamp(max(wakeMask, surgeLip * 0.9), 0.0, 1.0);
    float cursorBio = clamp(vWake * 1.05, 0.0, 1.0);

    if (bioActivity > 0.005 || cursorBio > 0.005) {
      vec3 deepTeal = vec3(0.00, 0.18, 0.40);
      vec3 cyanWave = vec3(0.00, 0.58, 0.86);
      vec3 aquaCore = vec3(0.46, 0.90, 0.98);
      float crestGlow = clamp(breakerLip * 0.95 + surgeLip * 0.82, 0.0, 1.0);
      float sss = pow(clamp(vCrest * 1.65 + vHeroWave * 0.72, 0.0, 1.0), 1.55);
      waterCol += deepTeal * sss * 0.52 * bioActivity;
      waterCol += cyanWave * (crestGlow * 0.74 + sss * 0.28 + laceFil * 0.36) * bioActivity;
      waterCol += aquaCore * (pow(crestGlow, 2.3) * 0.34 + laceFil * 0.42) * bioActivity;

      float shimmer = fbm((rot2 * wp) * 1.15 + vec2(uTime * 0.75, -uTime * 0.55));
      float glint = pow(smoothstep(0.62, 0.93, shimmer), 2.3) * microFade;
      waterCol += vec3(0.45, 0.92, 1.0) * glint * (crestGlow * 0.85 + cursorBio) * 0.68;

      if (cursorBio > 0.01) {
        waterCol += mix(cyanWave, aquaCore, smoothstep(0.25, 0.95, cursorBio)) * cursorBio * (0.45 + 0.55 * web) * 0.75;
      }
    }

    vec3 col = waterCol;
    float swashWave = sin(uTime * 1.12 - wp.x * 0.068) * 3.4 + sin(uTime * 0.58 + wp.x * 0.14) * 1.5;
    float edgeDist = -vShoreGap - swashWave + (warp - 0.5) * 2.4;
    float sandMask = smoothstep(-0.6, 1.6, edgeDist);
    if (sandMask > 0.001) {
      float grain = noise(wp * 2.8);
      float wet = smoothstep(10.5, -0.5, edgeDist);
      vec3 sandCol = mix(vec3(0.014, 0.018, 0.025) * (0.82 + 0.32 * grain), vec3(0.008, 0.014, 0.024), wet);
      float sFres = 0.06 + 0.94 * pow(1.0 - max(V.y, 0.0), 3.4);
      sandCol += vec3(0.038, 0.058, 0.082) * sFres * wet * 0.85;
      float bloom = smoothstep(0.05, 0.60, uProgress);
      float pool = smoothstep(8.2, -0.5, edgeDist) * (0.30 + 0.70 * fbm(wp * 0.42 - vec2(0.0, uTime * 0.05)));
      float sandSpark = pow(smoothstep(0.58, 0.94, fbm(wp * 1.35 + vec2(uTime * 0.12, -uTime * 0.08))), 2.8) * microFade;
      sandCol += vec3(0.00, 0.32, 0.54) * pool * bloom * 0.62;
      sandCol += vec3(0.42, 0.92, 1.00) * sandSpark * pool * bloom * 0.95;

      vec3 bDir2 = normalize(uBeaconPos - vWorldPos);
      vec3 bH2 = normalize(bDir2 + V);
      float bRef = pow(max(bH2.y, 0.0), 18.0) * smoothstep(28.0, 2.0, abs(wp.x - 16.0));
      sandCol += vec3(0.92, 0.64, 0.30) * bRef * wet * 0.22 * (0.76 + 0.24 * sin(uTime * 1.25));
      col = mix(col, sandCol, sandMask);
    }

    float bloomEdge = smoothstep(0.04, 0.52, uProgress);
    float lip = exp(-pow(edgeDist / 1.05, 2.0)) * (0.55 + 0.45 * web);
    float foamTrail = smoothstep(-5.5, 0.5, edgeDist) * smoothstep(3.2, -0.2, edgeDist) * web * 0.65;
    col += mix(vec3(0.28, 0.35, 0.42), vec3(0.08, 0.72, 0.94), bloomEdge) * (lip * 0.82 + foamTrail * 0.48);
    col += vec3(0.56, 0.95, 1.0) * pow(lip, 2.0) * bloomEdge * 0.42;

    float fogFactor = smoothstep(58.0, 210.0, vDist);
    float horizonBloom = smoothstep(0.08, 0.70, uProgress) * 0.22;
    vec3 fogCol = mix(vec3(0.056, 0.074, 0.098), vec3(0.045, 0.105, 0.145), horizonBloom);
    col = mix(col, fogCol, fogFactor);

    if (uDiveT > 0.001) {
      col = mix(col, vec3(0.008, 0.031, 0.071), smoothstep(0.32, 0.98, uDiveT));
    }

    col = col / (1.0 + col * 0.42);
    float dither = (hash(gl_FragCoord.xy + fract(uTime)) - 0.5) * 0.004;
    gl_FragColor = vec4(clamp(col + dither, 0.0, 1.0), 1.0);
  }
`;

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

  float rockH(vec2 uv) {
    float w = fbm(uv * 0.45);
    return fbm(vec2(uv.x * 1.1 + w, uv.y * 0.65)) * 0.62 + fbm(uv * 2.3) * 0.38;
  }

  void main() {
    vec2 rockUV = vec2(vWorldPos.x * 0.22 + vWorldPos.z * 0.22, vWorldPos.y * 0.32);
    float r0 = rockH(rockUV);
    float rx = rockH(rockUV + vec2(0.18, 0.0));
    float ry = rockH(rockUV + vec2(0.0, 0.18));

    // Keep exact /c3 smooth stone on /h1, add sharper faceted volcanic crags on /h2../h4
    float bumpAmt = uMode < 0.5 ? 0.0 : 0.85;
    vec3 N = normalize(vNormal + vec3((r0 - rx) * bumpAmt, (r0 - ry) * bumpAmt * 0.7, (r0 - rx) * bumpAmt * 0.6));
    float ao = smoothstep(0.24, 0.80, r0);

    vec3 moonDir = normalize(vec3(-0.72, 0.50, 0.25));
    float moonDiff = max(dot(N, moonDir), 0.0);

    vec3 basalt = mix(vec3(0.012, 0.016, 0.022), vec3(0.098, 0.105, 0.104), ao * (0.28 + 0.72 * moonDiff));
    float moss = smoothstep(0.58, 0.86, N.y) * smoothstep(2.8, 6.2, vWorldPos.y);
    vec3 col = mix(basalt, vec3(0.022, 0.038, 0.024) * (0.55 + 0.45 * moonDiff), moss);

    // Stronger ridge silhouette edge highlight on /h2../h4 so the cliff commands the right horizon
    if (uMode > 0.5) {
      float edgeRim = pow(1.0 - max(N.y, 0.0), 1.6) * smoothstep(2.0, 12.0, vWorldPos.y);
      col += vec3(0.055, 0.075, 0.095) * edgeRim * moonDiff * 1.1;
    }

    // Subtle electric silver-blue rim lighting when distant lightning flashes behind the cliff!
    if (uLightning > 0.005) {
      float backRim = smoothstep(4.0, 16.0, vWorldPos.y) * (0.35 + 0.65 * (1.0 - moonDiff));
      col += vec3(0.32, 0.52, 0.82) * uLightning * backRim * ao * 0.78;
    }

    float bloom = smoothstep(0.06, 0.64, uProgress);
    float hFall = exp(-max(vWorldPos.y, 0.0) / 5.4);
    col += vec3(0.02, 0.42, 0.68) * bloom * hFall * ao * 0.76;

    float bd = length(vWorldPos - uBeaconPos);
    float pulse = 0.76 + 0.24 * sin(uTime * 1.25);
    col += vec3(0.95, 0.68, 0.34) * exp(-bd * bd / 55.0) * 0.42 * pulse;

    float fogFactor = smoothstep(70.0, 210.0, vDist);
    vec3 fogCol = mix(vec3(0.056, 0.074, 0.098), vec3(0.045, 0.105, 0.145), bloom * 0.22);
    col = mix(col, fogCol, fogFactor);

    if (uDiveT > 0.001) {
      col = mix(col, vec3(0.008, 0.031, 0.071), smoothstep(0.18, 0.72, uDiveT));
    }

    gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  }
`;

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
  const xMin = 4.0, xMax = 154.0, zMin = -188.0, zMax = -82.0;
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

export function createHeroOcean(canvas, { isMobile, initialVariant }) {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: true, depth: true, powerPreference: 'high-performance' });
  if (!gl) throw new Error('WebGL unavailable');

  let variant = initialVariant;
  const skyProg = link(gl, SKY_VERT, SKY_FRAG);
  const oceanProg = link(gl, OCEAN_VERT, OCEAN_FRAG);
  const cliffProg = link(gl, CLIFF_VERT, CLIFF_FRAG);

  const skyQuad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, skyQuad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);

  const oceanMesh = buildGrid(gl, isMobile ? 105 : 172, isMobile ? 105 : 172);
  const cliffs = [0, 1, 2, 3].map((m) => buildCliff(gl, m, isMobile ? 54 : 78, isMobile ? 42 : 62));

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
    uLightning: gl.getUniformLocation(oceanProg, 'uLightning'),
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
    uBeaconPos: gl.getUniformLocation(cliffProg, 'uBeaconPos')
  };

  const wakeXZ = new Float32Array(MAX_WAKE * 2);
  const wakePow = new Float32Array(MAX_WAKE);
  let wakeIdx = 0;

  let aspect = 1.6;
  let fovRad = (48 * Math.PI) / 180;
  let lastCam = computeHeroCamera(0, 0, 0, 0, isMobile);

  function resize(w, h, mobile) {
    aspect = Math.max(1, w) / Math.max(1, h);
    fovRad = ((mobile ? 60 : 48) * Math.PI) / 180;
    const dpr = Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2.0);
    canvas.width = Math.round(Math.max(1, w) * dpr);
    canvas.height = Math.round(Math.max(1, h) * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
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

  function render({ dt, time, progress, parallaxX, parallaxY, mobileFlag }) {
    const decay = Math.exp(-dt * 1.15);
    for (let i = 0; i < MAX_WAKE; i++) wakePow[i] *= decay;

    const cam = computeHeroCamera(progress, time, parallaxX, parallaxY, mobileFlag);
    const proj = mat4Perspective(fovRad, aspect, 0.35, 320);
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
    gl.uniform3fv(skyLoc.uBeaconPos, beaconPos);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.depthMask(true);

    // 2. Exact /c3 Ocean + Seamless Wet Seashore
    gl.useProgram(oceanProg);
    gl.bindBuffer(gl.ARRAY_BUFFER, oceanMesh.vbo);
    gl.enableVertexAttribArray(oceanLoc.aGrid);
    gl.vertexAttribPointer(oceanLoc.aGrid, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, oceanMesh.ibo);
    gl.uniformMatrix4fv(oceanLoc.uViewProj, false, vp);
    gl.uniform1f(oceanLoc.uTime, time);
    gl.uniform1f(oceanLoc.uProgress, progress);
    gl.uniform1f(oceanLoc.uSurgeFront, surgeFront);
    gl.uniform3fv(oceanLoc.uCamEye, cam.eye);
    gl.uniform1f(oceanLoc.uDiveT, cam.diveT);
    gl.uniform1f(oceanLoc.uLightning, lightning);
    gl.uniform3fv(oceanLoc.uBeaconPos, beaconPos);
    gl.uniform2fv(oceanLoc.uWakeXZ, wakeXZ);
    gl.uniform1fv(oceanLoc.uWakePow, wakePow);
    gl.drawElements(gl.TRIANGLES, oceanMesh.count, gl.UNSIGNED_SHORT, 0);

    // 3. Cliff / Headland (only drawn above surface)
    if (cam.eye[1] > 0.25) {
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
      gl.uniform3fv(cliffLoc.uBeaconPos, beaconPos);
      gl.drawElements(gl.TRIANGLES, cm.count, gl.UNSIGNED_SHORT, 0);
    }

    return { cam, vp, surgeFront };
  }

  return { resize, setVariant, addPointerWake, render };
}
