// Noctiluca Labs — Max-Resolution WebGL2 3D Coastal Finalist Engine (/f1, /f2, /f3)
// Upgrades over /c3:
//  - WebGL2 UNSIGNED_INT indices -> 232×232 ocean mesh (~107k tris) + 128×96 volcanic headland
//    (clean automatic WebGL1 180×180 fallback if WebGL2 unavailable)
//  - Native devicePixelRatio up to 2.5 desktop / 2.0 mobile (razor-sharp crests & sand)
//  - 10 layered Gerstner swells + 5-octave rotated capillary liquid normals
//  - Three distinct atmospheric scenery moods (Moonlit Slate, Deep Abyss Cyan, Amber Horizon)
//  - Realistic lunar disk glow behind thin drifting clouds + crisp coastal mist collar
//  - Seamless underwater far-edge fade into abyss #020812 (zero straight horizon seam at 95%!)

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

export const FINALISTS = [
  {
    id: 1,
    slug: 'f1',
    theme: 0,
    label: 'Moonlit Slate',
    cssClass: 'mood-moonlit',
    fovDesktop: 46,
    fovMobile: 58,
    moonPos: [56.0, 29.0, -155.0],
    beaconPos: [44.0, 11.4, -132.0]
  },
  {
    id: 2,
    slug: 'f2',
    theme: 1,
    label: 'Deep Abyss Cyan',
    cssClass: 'mood-abyss',
    fovDesktop: 48,
    fovMobile: 60,
    moonPos: [58.0, 26.5, -158.0],
    beaconPos: [44.0, 11.4, -132.0]
  },
  {
    id: 3,
    slug: 'f3',
    theme: 2,
    label: 'Amber Horizon',
    cssClass: 'mood-amber',
    fovDesktop: 47,
    fovMobile: 59,
    moonPos: [64.0, 28.5, -155.0],
    beaconPos: [44.5, 11.9, -132.0]
  }
];

function computeFinalCamera(progress, time, px, py, isMobile) {
  const p = clamp(progress, 0, 1);
  const moveT = smoothstep(0.0, 0.72, p);
  const diveT = smoothstep(0.74, 0.98, p);

  const swayX = Math.sin(time * 0.20) * 0.34 + px * 1.15;
  const swayY = Math.cos(time * 0.16) * 0.18 - py * 0.55;
  const m = isMobile ? [0.0, 2.0, 5.2] : [0.0, 0.0, 0.0];

  let eye = [
    lerp(-8.0, -4.5, moveT) + m[0] + swayX,
    lerp(8.6, 6.8, moveT) + m[1] + swayY,
    lerp(39.0, 28.5, moveT) + m[2]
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

// Solid closed 3D volcanic headland heightfield (zero floating overhang, higher rocky ridges!)
function headlandHeight(x, z) {
  const cx = 62.0;
  const cz = -136.0;
  const nx = (x - cx) / 42.0;
  const nz = (z - cz) / 34.0;
  const d = Math.hypot(nx, nz);

  const noseWarp = Math.sin(z * 0.065) * 0.14 + Math.cos(x * 0.055) * 0.10;
  const env = 1.0 - smoothstep(0.42, 1.05, d + noseWarp);
  const rightExt = smoothstep(cx - 22.0, cx + 10.0, x) * (1.0 - smoothstep(0.30, 1.0, Math.abs(nz)));
  const mask = Math.max(env, rightExt * 0.92);
  if (mask <= 0.001) return -4.2;

  const ridge =
    Math.sin(x * 0.11 + z * 0.08) * 1.25 +
    Math.cos(x * 0.25 - z * 0.19) * 0.65 +
    Math.sin(x * 0.48 + z * 0.42) * 0.32 +
    Math.cos(x * 0.85 - z * 0.72) * 0.14;
  return -3.8 + Math.pow(mask, 0.66) * (14.8 + ridge * 0.78);
}

// ============================================================
// 1. SKY DOME SHADER (Soft Moon behind clouds + Coastal Mist + Beacon)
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
  uniform float uTheme; // 0 = Moonlit Slate, 1 = Deep Abyss Cyan, 2 = Amber Horizon
  uniform vec3 uMoonPos;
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
    for (int i = 0; i < 6; i++) {
      v += a * noise(p);
      p = r * p * 2.04 + vec2(11.3, 27.1);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(
      uCamForward +
      uCamRight * (vNdc.x * uAspect * uTanHalfFov) +
      uCamUp * (vNdc.y * uTanHalfFov)
    );

    float elev = clamp(dir.y, -0.5, 1.0);
    float horizon = exp(-pow(max(elev, 0.0) / 0.16, 1.15));

    // Per-theme midnight sky palettes
    vec3 zenith = uTheme < 0.5
      ? vec3(0.011, 0.020, 0.036)
      : (uTheme < 1.5 ? vec3(0.005, 0.011, 0.021) : vec3(0.009, 0.016, 0.032));
    vec3 midSky = uTheme < 0.5
      ? vec3(0.032, 0.049, 0.075)
      : (uTheme < 1.5 ? vec3(0.016, 0.032, 0.054) : vec3(0.028, 0.040, 0.064));
    vec3 hazeCol = uTheme < 0.5
      ? vec3(0.082, 0.106, 0.138)
      : (uTheme < 1.5 ? vec3(0.038, 0.078, 0.112) : vec3(0.095, 0.084, 0.088));

    vec3 col = mix(zenith, midSky, smoothstep(0.56, 0.08, elev));
    col = mix(col, hazeCol, horizon * 0.80);

    // Subtle warm horizon dusk glow behind distant right headland (strongest on /f3 Amber Horizon)
    float warmMask = smoothstep(0.18, 0.88, dir.x) * exp(-pow((dir.y - 0.11) / 0.11, 2.0)) * smoothstep(0.25, -0.35, dir.z);
    float warmGain = uTheme > 1.5 ? 1.15 : (uTheme > 0.5 ? 0.12 : 0.28);
    col += vec3(0.24, 0.14, 0.055) * warmMask * warmGain;

    // Realistic soft luminous Moon glowing behind thin drifting cloud veils
    vec3 mDir = normalize(uMoonPos - uCamEye);
    float mDot = max(dot(dir, mDir), 0.0);
    float moonDisk = smoothstep(0.99974, 0.99988, mDot);
    float moonHalo = pow(mDot, 260.0) * 0.24 + pow(mDot, 22.0) * 0.095;
    vec3 moonTint = uTheme > 1.5 ? vec3(1.0, 0.91, 0.78) : (uTheme > 0.5 ? vec3(0.76, 0.92, 1.0) : vec3(0.88, 0.93, 1.0));
    float moonStrength = uTheme > 0.5 && uTheme < 1.5 ? 0.72 : 1.0;

    // High-detail drifting multi-layer cloud decks
    float cloudDensity = 0.0;
    if (dir.y > -0.04) {
      float cloudH = 1.0 / max(dir.y + 0.14, 0.12);
      vec2 cuv = dir.xz * cloudH * 0.30;
      vec2 w1 = vec2(uTime * 0.008, -uTime * 0.004);
      vec2 w2 = vec2(uTime * 0.004, -uTime * 0.002);

      float n1 = fbm(cuv * 1.10 + w1);
      float n2 = fbm(cuv * 2.45 + w2 + vec2(n1 * 0.72, -n1 * 0.42));
      cloudDensity = smoothstep(0.35, 0.80, n1 * 0.68 + n2 * 0.38);
      cloudDensity *= smoothstep(-0.02, 0.10, dir.y) * smoothstep(0.95, 0.22, elev);

      // Add moon halo behind clouds, disk filtered gently through thin overcast wisps!
      col += moonTint * (moonHalo * 0.95 + moonDisk * 0.85 * (1.0 - cloudDensity * 0.62)) * moonStrength;

      float ridge = fbm(cuv * 1.28 + w1 + vec2(-0.18, -0.14));
      float cloudLight = clamp(0.30 + (n1 - ridge) * 3.0 + pow(mDot, 8.0) * 0.62, 0.0, 1.0);
      vec3 cDark = uTheme < 1.5 && uTheme > 0.5 ? vec3(0.010, 0.018, 0.030) : vec3(0.018, 0.026, 0.038);
      vec3 cLit  = uTheme > 1.5 ? vec3(0.20, 0.185, 0.175) : vec3(0.18, 0.20, 0.23);
      vec3 cloudCol = mix(cDark, cLit, cloudLight) + vec3(0.22, 0.13, 0.05) * warmMask * warmGain * cloudLight * 0.9;

      // Calm sky on left behind Gelasio headline
      float leftCalm = smoothstep(-0.45, 0.35, vNdc.x) * 0.34 + 0.66;
      cloudCol *= mix(0.64, 1.0, leftCalm);

      float bloom = smoothstep(0.14, 0.70, uProgress) * (1.0 - uDiveT * 0.85);
      cloudCol += vec3(0.012, 0.072, 0.112) * bloom * horizon * (0.35 + 0.65 * n2);

      col = mix(col, cloudCol, cloudDensity * 0.78);

      // Sparse pinpoint stars in cloud gaps
      vec2 suv = dir.xz / max(dir.y + 0.24, 0.22) * 48.0;
      vec2 cell = floor(suv);
      vec2 f = fract(suv) - 0.5;
      float h = hash(cell);
      if (h > 0.976) {
        vec2 off = (vec2(hash(cell + 7.1), hash(cell + 13.7)) - 0.5) * 0.56;
        float twinkle = 0.65 + 0.35 * sin(uTime * (1.5 + h * 4.5) + h * 72.0);
        float star = smoothstep(0.10, 0.0, length(f - off)) * twinkle * (1.0 - cloudDensity * 0.9) * smoothstep(0.05, 0.22, dir.y);
        col += vec3(0.86, 0.93, 1.0) * star * 1.1;
      }
    }

    // Crisp tiny warm lighthouse beacon pinpoint right on the distant headland crest
    if (uDiveT < 0.30) {
      vec3 bDir = normalize(uBeaconPos - uCamEye);
      float dotB = max(dot(dir, bDir), 0.0);
      float pulse = 0.76 + 0.24 * sin(uTime * 1.25);
      float bGain = uTheme > 1.5 ? 1.25 : 0.0;
      col += vec3(1.0, 0.88, 0.62) * pow(dotB, 34000.0) * 2.2 * pulse * bGain;
      col += vec3(0.95, 0.68, 0.34) * (pow(dotB, 1600.0) * 0.26 + pow(dotB, 130.0) * 0.045) * pulse * bGain;
    }

    if (dir.y < 0.0) {
      col = mix(col, vec3(0.008, 0.020, 0.036), smoothstep(0.0, -0.06, dir.y));
    }

    if (uDiveT > 0.001) {
      float rayAng = atan(dir.x, -dir.z);
      float shafts = pow(0.5 + 0.5 * sin(rayAng * 9.0 + uTime * 0.45), 3.0) * smoothstep(-0.35, 0.45, dir.y);
      vec3 under = vec3(0.014, 0.095, 0.165) + vec3(0.06, 0.32, 0.48) * shafts * 0.55;
      col = mix(col, mix(under, vec3(0.008, 0.031, 0.071), smoothstep(0.52, 0.98, uDiveT)), smoothstep(0.08, 0.88, uDiveT));
    }

    gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  }
`;

// ============================================================
// 2. MAX-RES 10-WAVE GERSTNER OCEAN + MIRROR-WET SEASHORE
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
    disp.x += d.x * (a * co * steepness * 0.92);
    disp.y += a * s;
    disp.z += d.y * (a * co * steepness * 0.92);
    float slope = steepness * damp;
    tangent += vec3(-d.x * d.x * slope * s, d.x * slope * co, -d.x * d.y * slope * s);
    binormal += vec3(-d.x * d.y * slope * s, d.y * slope * co, -d.y * d.y * slope * s);
    if (s > 0.34) crestSum += (s - 0.34) * steepness;
  }

  void main() {
    float x = mix(-155.0, 145.0, aGrid.x);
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

    // 10-wave coastal spectrum for crisp organic rolling liquid silhouettes
    addGerstner(vec2(0.24, 0.97),  0.16, 26.0, 1.00, totalDamp, xz, disp, tangent, binormal, crest);
    addGerstner(vec2(-0.14, 0.99), 0.14, 17.5, 1.12, totalDamp, xz, disp, tangent, binormal, crest);
    addGerstner(vec2(0.46, 0.89),  0.11, 13.0, 1.24, totalDamp, xz, disp, tangent, binormal, crest);
    addGerstner(vec2(-0.30, 0.95), 0.09, 8.8,  1.38, totalDamp, xz, disp, tangent, binormal, crest);
    addGerstner(vec2(0.32, 0.95),  0.075, 5.8, 1.56, totalDamp, xz, disp, tangent, binormal, crest);
    addGerstner(vec2(-0.08, 0.99), 0.06, 4.1,  1.76, totalDamp, xz, disp, tangent, binormal, crest);
    addGerstner(vec2(0.58, 0.81),  0.05, 3.1,  1.95, totalDamp, xz, disp, tangent, binormal, crest);
    addGerstner(vec2(-0.22, 0.97), 0.04, 2.2,  2.18, totalDamp, xz, disp, tangent, binormal, crest);
    addGerstner(vec2(0.14, 0.99),  0.03, 1.65, 2.38, totalDamp, xz, disp, tangent, binormal, crest);
    addGerstner(vec2(-0.48, 0.88), 0.024, 1.22, 2.60, totalDamp, xz, disp, tangent, binormal, crest);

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
  uniform float uTheme;
  uniform vec3 uMoonPos;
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

  float fbm5(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 r = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 5; i++) {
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

    float detailFade = smoothstep(130.0, 14.0, vDist);
    float microFade  = smoothstep(76.0, 10.0, vDist);

    mat2 rot1 = mat2(0.82, -0.57, 0.57, 0.82);
    mat2 rot2 = mat2(0.45, 0.89, -0.89, 0.45);
    vec2 flow1 = (rot1 * wp) * 0.30 + vec2(-uTime * 0.14, -uTime * 0.24);
    vec2 flow2 = (rot2 * wp) * 0.72 + vec2(uTime * 0.22, -uTime * 0.28);

    float hC = fbm5(flow1);
    float hX = fbm5(flow1 + vec2(0.24, 0.0));
    float hZ = fbm5(flow1 + vec2(0.0, 0.24));
    float hM = fbm5(flow2);
    float hMX = fbm5(flow2 + vec2(0.18, 0.0));
    float hMZ = fbm5(flow2 + vec2(0.0, 0.18));

    vec3 N = normalize(
      vNormal +
      vec3((hC - hX) * 1.08, 0.0, (hC - hZ) * 1.08) * (0.28 + 0.72 * detailFade) +
      vec3((hM - hMX) * 0.52, 0.0, (hM - hMZ) * 0.52) * microFade
    );

    if (underwater) {
      // Seamless abyss distance fade — ZERO far-edge horizontal cutoff line!
      vec3 U = -N;
      float upFres = pow(1.0 - max(dot(U, V), 0.0), 2.5);
      float caustics = pow(smoothstep(0.32, 0.88, fbm5(flow1 * 1.45 + vec2(hM * 0.6))), 2.2);
      vec3 ceilCol = mix(vec3(0.015, 0.095, 0.18), vec3(0.09, 0.56, 0.78), upFres * 0.55 + caustics * 0.65);
      ceilCol += vec3(0.22, 0.86, 1.0) * max(vCrest * 0.9, 0.0) * smoothstep(0.08, 0.45, uProgress);
      vec3 abyss = vec3(0.008, 0.031, 0.071);
      float distFade = smoothstep(26.0, 120.0, vDist);
      vec3 outCol = mix(ceilCol, abyss, max(distFade, smoothstep(0.55, 0.98, uDiveT)));
      gl_FragColor = vec4(outCol, 1.0);
      return;
    }

    float NoV = max(dot(N, V), 0.0);
    float fresnel = 0.02 + 0.98 * pow(1.0 - NoV, 4.8);
    vec3 R = reflect(-V, N);
    float reflSky = smoothstep(-0.08, 0.52, R.y);

    // Moonlit shimmer path across dark swells
    vec3 mDir = normalize(uMoonPos - vWorldPos);
    vec3 mH = normalize(mDir + V);
    float mSpec = pow(max(dot(N, mH), 0.0), 140.0);
    float mBroad = pow(max(dot(N, mH), 0.0), 20.0);
    vec3 moonRefTint = uTheme > 1.5 ? vec3(0.96, 0.84, 0.66) : (uTheme > 0.5 ? vec3(0.56, 0.82, 0.96) : vec3(0.76, 0.86, 0.98));

    vec3 deepTrough = uTheme > 0.5 && uTheme < 1.5 ? vec3(0.002, 0.006, 0.014) : vec3(0.004, 0.010, 0.020);
    vec3 skyReflect = uTheme > 0.5 && uTheme < 1.5
      ? mix(vec3(0.020, 0.042, 0.068), vec3(0.072, 0.115, 0.155), reflSky)
      : mix(vec3(0.036, 0.052, 0.076), vec3(0.118, 0.138, 0.168), reflSky);
    vec3 waterCol = mix(deepTrough, skyReflect, clamp(fresnel * 0.96, 0.0, 0.92));
    waterCol += moonRefTint * (mSpec * 0.85 + mBroad * 0.24);

    // Delicate warm amber beacon ribbon shimmer (/f3 strongest, subtle on /f1)
    vec3 bDir = normalize(uBeaconPos - vWorldPos);
    vec3 bH = normalize(bDir + V);
    float bSpec = pow(max(dot(N, bH), 0.0), 72.0) * (0.76 + 0.24 * sin(uTime * 1.25));
    float bGain = uTheme > 1.5 ? 0.62 : (uTheme > 0.5 ? 0.06 : 0.24);
    waterCol += vec3(0.96, 0.68, 0.34) * bSpec * bGain;

    // Fine lacy sea-foam filaments
    float warp = fbm5((rot1 * wp) * 0.24 + vec2(-uTime * 0.20, -uTime * 0.16));
    float lacy = fbm5((rot2 * wp) * 0.48 + vec2(warp * 1.6 - uTime * 0.14, -warp * 1.1));
    float web  = smoothstep(0.38, 0.80, lacy * 0.8 + warp * 0.35);

    float breakerLip = smoothstep(0.11, 0.34, vCrest + (warp - 0.5) * 0.14);
    float surgeLip   = smoothstep(0.32, 0.92, vHeroWave + (warp - 0.5) * 0.22);
    float laceFil    = smoothstep(0.46, 0.86, lacy) * smoothstep(0.06, 0.36, vCrest + vHeroWave * 0.45);

    float foamMask = clamp(breakerLip * 0.95 + surgeLip * 0.84 + laceFil * 0.48, 0.0, 1.0);
    waterCol = mix(waterCol, max(waterCol, vec3(0.32, 0.38, 0.45) * foamMask * (0.45 + 0.55 * warp)), foamMask * 0.70);

    // Noctiluca bioluminescence
    float crestCurve = sin(vOrigX * 0.042 + vOrigZ * 0.025) * 6.0 + sin(vOrigX * 0.095 - 0.6) * 2.5;
    float sCoord = 0.24 * vOrigX + 0.97 * vOrigZ + crestCurve;
    float edgeWarp = (warp - 0.5) * 14.0 + (lacy - 0.5) * 8.0;
    float wakeMask = smoothstep(uSurgeFront + 6.0 + edgeWarp, uSurgeFront - 18.0 + edgeWarp, sCoord);
    wakeMask *= smoothstep(0.015, 0.12, uProgress);

    float bioActivity = clamp(max(wakeMask, surgeLip * 0.9), 0.0, 1.0);
    float cursorBio = clamp(vWake * 1.05, 0.0, 1.0);
    float bioGain = uTheme > 0.5 && uTheme < 1.5 ? 1.24 : (uTheme > 1.5 ? 0.92 : 1.02);

    if (bioActivity > 0.005 || cursorBio > 0.005) {
      vec3 deepTeal = vec3(0.00, 0.18, 0.40);
      vec3 cyanWave = vec3(0.00, 0.62, 0.90);
      vec3 aquaCore = vec3(0.50, 0.92, 1.00);

      float crestGlow = clamp(breakerLip * 0.95 + surgeLip * 0.82, 0.0, 1.0);
      float sss = pow(clamp(vCrest * 1.65 + vHeroWave * 0.72, 0.0, 1.0), 1.55);
      waterCol += (deepTeal * sss * 0.52 + cyanWave * (crestGlow * 0.74 + sss * 0.30 + laceFil * 0.38) + aquaCore * (pow(crestGlow, 2.3) * 0.36 + laceFil * 0.46)) * bioActivity * bioGain;

      float shimmer = fbm5((rot2 * wp) * 1.25 + vec2(uTime * 0.75, -uTime * 0.55));
      float glint = pow(smoothstep(0.62, 0.93, shimmer), 2.3) * microFade;
      waterCol += vec3(0.45, 0.92, 1.0) * glint * (crestGlow * 0.85 + cursorBio) * 0.74 * bioGain;

      if (cursorBio > 0.01) {
        waterCol += mix(cyanWave, aquaCore, smoothstep(0.25, 0.95, cursorBio)) * cursorBio * (0.45 + 0.55 * web) * 0.78;
      }
    }

    vec3 col = waterCol;

    // Seamless mirror-wet volcanic sand shoreline
    float swashWave = sin(uTime * 1.12 - wp.x * 0.068) * 3.4 + sin(uTime * 0.58 + wp.x * 0.14) * 1.5;
    float edgeDist = -vShoreGap - swashWave + (warp - 0.5) * 2.4;
    float sandMask = smoothstep(-0.6, 1.6, edgeDist);
    if (sandMask > 0.001) {
      float grain = noise(wp * 3.6);
      float wet = smoothstep(10.5, -0.5, edgeDist);
      vec3 sandCol = mix(vec3(0.014, 0.018, 0.025) * (0.82 + 0.34 * grain), vec3(0.007, 0.013, 0.022), wet);

      float sFres = 0.06 + 0.94 * pow(1.0 - max(V.y, 0.0), 3.4);
      sandCol += moonRefTint * sFres * wet * 0.065;

      float bloom = smoothstep(0.05, 0.60, uProgress);
      float poolSpread = uTheme > 0.5 && uTheme < 1.5 ? 11.2 : 8.4;
      float pool = smoothstep(poolSpread, -0.5, edgeDist) * (0.30 + 0.70 * fbm5(wp * 0.44 - vec2(0.0, uTime * 0.05)));
      float sandSpark = pow(smoothstep(0.58, 0.94, fbm5(wp * 1.45 + vec2(uTime * 0.12, -uTime * 0.08))), 2.8) * microFade;
      sandCol += vec3(0.00, 0.34, 0.56) * pool * bloom * 0.68 * bioGain;
      sandCol += vec3(0.45, 0.94, 1.00) * sandSpark * pool * bloom * 1.05 * bioGain;

      // Golden wet-sand beacon shimmer on /f3
      float bAlign = exp(-pow((wp.x - 16.0) / 14.0, 2.0));
      sandCol += vec3(0.95, 0.66, 0.32) * bAlign * wet * (uTheme > 1.5 ? 0.22 : (uTheme > 0.5 ? 0.02 : 0.08)) * (0.76 + 0.24 * sin(uTime * 1.25));

      col = mix(col, sandCol, sandMask);
    }

    float bloomEdge = smoothstep(0.04, 0.52, uProgress);
    float lip = exp(-pow(edgeDist / 1.0, 2.0)) * (0.55 + 0.45 * web);
    float foamTrail = smoothstep(-5.5, 0.5, edgeDist) * smoothstep(3.2, -0.2, edgeDist) * web * 0.65;
    col += mix(vec3(0.28, 0.35, 0.42), vec3(0.08, 0.74, 0.96), bloomEdge) * (lip * 0.86 + foamTrail * 0.48) * bioGain;
    col += vec3(0.56, 0.96, 1.0) * pow(lip, 2.0) * bloomEdge * 0.45 * bioGain;

    float fogFactor = smoothstep(58.0, 212.0, vDist);
    float horizonBloom = smoothstep(0.08, 0.70, uProgress) * 0.22;
    vec3 fogCol = uTheme > 1.5
      ? mix(vec3(0.068, 0.068, 0.078), vec3(0.048, 0.098, 0.132), horizonBloom)
      : mix(vec3(0.056, 0.076, 0.102), vec3(0.045, 0.105, 0.145), horizonBloom);
    col = mix(col, fogCol, fogFactor);

    if (uDiveT > 0.001) {
      col = mix(col, vec3(0.008, 0.031, 0.071), smoothstep(0.32, 0.98, uDiveT));
    }

    col = col / (1.0 + col * 0.40);
    float dither = (hash(gl_FragCoord.xy + fract(uTime)) - 0.5) * 0.004;
    gl_FragColor = vec4(clamp(col + dither, 0.0, 1.0), 1.0);
  }
`;

// ============================================================
// 3. HIGH-RES CLOSED 3D HEADLAND SHADER (Volcanic Rock + Sea-Mist Collar)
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
  uniform float uTheme;
  uniform vec3 uMoonPos;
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

  void main() {
    vec3 N = normalize(vNormal);
    vec2 ruv = vec2(vWorldPos.x * 0.22 + vWorldPos.z * 0.22, vWorldPos.y * 0.36);
    float rock = fbm(ruv) * 0.6 + fbm(ruv * 2.4) * 0.4;
    float ao = smoothstep(0.22, 0.80, rock);

    vec3 moonDir = normalize(uMoonPos - vWorldPos);
    float moonDiff = max(dot(N, moonDir), 0.0);
    float rim = pow(clamp(1.0 - max(N.y, 0.0), 0.0, 1.0), 1.4) * smoothstep(2.0, 11.0, vWorldPos.y) * moonDiff;

    vec3 basalt = mix(vec3(0.011, 0.015, 0.022), vec3(0.095, 0.102, 0.104), ao * (0.28 + 0.72 * moonDiff));
    float moss = smoothstep(0.56, 0.84, N.y) * smoothstep(2.8, 6.2, vWorldPos.y);
    vec3 col = mix(basalt, vec3(0.022, 0.036, 0.022) * (0.55 + 0.45 * moonDiff), moss);
    col += (uTheme > 1.5 ? vec3(0.14, 0.10, 0.06) : vec3(0.08, 0.11, 0.15)) * rim * 0.55;

    float bloom = smoothstep(0.06, 0.64, uProgress);
    float hFall = exp(-max(vWorldPos.y, 0.0) / 5.4);
    col += vec3(0.02, 0.44, 0.70) * bloom * hFall * ao * 0.76;

    // Gentle warm light kiss beneath the beacon
    float bd = length(vWorldPos - uBeaconPos);
    float pulse = 0.76 + 0.24 * sin(uTime * 1.25);
    float bGain = uTheme > 1.5 ? 0.65 : (uTheme > 0.5 ? 0.12 : 0.34);
    col += vec3(0.95, 0.68, 0.34) * exp(-bd * bd / 60.0) * bGain * pulse;

    // Soft coastal sea-mist collar hugging rocky headland base
    float mistN = fbm(vec2(vWorldPos.x * 0.12 - uTime * 0.08, vWorldPos.z * 0.12 + uTime * 0.04));
    float mist = exp(-pow(max(vWorldPos.y, 0.0) / 3.4, 2.0)) * (0.35 + 0.65 * mistN);
    vec3 mistCol = mix(vec3(0.07, 0.09, 0.12), vec3(0.08, 0.22, 0.30), bloom);
    col = mix(col, mistCol, mist * 0.48);

    float fogFactor = smoothstep(70.0, 212.0, vDist);
    vec3 fogCol = uTheme > 1.5
      ? mix(vec3(0.068, 0.068, 0.078), vec3(0.048, 0.098, 0.132), bloom * 0.22)
      : mix(vec3(0.056, 0.076, 0.102), vec3(0.045, 0.105, 0.145), bloom * 0.22);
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

function buildGrid(gl, isWebGL2, segX, segZ) {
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
  const useUint32 = isWebGL2 && (segX + 1) * (segZ + 1) > 65535;
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, useUint32 ? new Uint32Array(idx) : new Uint16Array(idx), gl.STATIC_DRAW);
  return { vbo, ibo, count: idx.length, indexType: useUint32 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT };
}

function buildHeadland(gl, segX, segZ) {
  const xMin = 12.0, xMax = 152.0, zMin = -190.0, zMax = -85.0;
  const cols = segX + 1, rows = segZ + 1;
  const pos = new Float32Array(cols * rows * 3);
  const norm = new Float32Array(cols * rows * 3);
  const h = new Float32Array(cols * rows);

  for (let iz = 0; iz <= segZ; iz++) {
    const z = lerp(zMin, zMax, iz / segZ);
    for (let ix = 0; ix <= segX; ix++) {
      const x = lerp(xMin, xMax, ix / segX);
      const y = headlandHeight(x, z);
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

export function createFinalOcean(canvas, { isMobile, initialFinalist }) {
  let gl = canvas.getContext('webgl2', { alpha: false, antialias: true, depth: true, powerPreference: 'high-performance' });
  const isWebGL2 = Boolean(gl);
  if (!gl) gl = canvas.getContext('webgl', { alpha: false, antialias: true, depth: true, powerPreference: 'high-performance' });
  if (!gl) throw new Error('WebGL unavailable');

  let finalist = initialFinalist;
  const skyProg = link(gl, SKY_VERT, SKY_FRAG);
  const oceanProg = link(gl, OCEAN_VERT, OCEAN_FRAG);
  const cliffProg = link(gl, CLIFF_VERT, CLIFF_FRAG);

  const skyQuad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, skyQuad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);

  const oceanSeg = isMobile ? 132 : (isWebGL2 ? 232 : 180);
  const oceanMesh = buildGrid(gl, isWebGL2, oceanSeg, oceanSeg);
  const cliffMesh = buildHeadland(gl, isMobile ? 76 : 120, isMobile ? 60 : 90);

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
    uTheme: gl.getUniformLocation(skyProg, 'uTheme'),
    uMoonPos: gl.getUniformLocation(skyProg, 'uMoonPos'),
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
    uTheme: gl.getUniformLocation(oceanProg, 'uTheme'),
    uMoonPos: gl.getUniformLocation(oceanProg, 'uMoonPos'),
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
    uTheme: gl.getUniformLocation(cliffProg, 'uTheme'),
    uMoonPos: gl.getUniformLocation(cliffProg, 'uMoonPos'),
    uBeaconPos: gl.getUniformLocation(cliffProg, 'uBeaconPos')
  };

  const wakeXZ = new Float32Array(MAX_WAKE * 2);
  const wakePow = new Float32Array(MAX_WAKE);
  let wakeIdx = 0;

  let aspect = 1.6;
  let fovRad = (finalist.fovDesktop * Math.PI) / 180;
  let lastCam = computeFinalCamera(0, 0, 0, 0, isMobile);

  function resize(w, h, mobile) {
    aspect = Math.max(1, w) / Math.max(1, h);
    fovRad = ((mobile ? finalist.fovMobile : finalist.fovDesktop) * Math.PI) / 180;
    const dpr = Math.min(window.devicePixelRatio || 1, mobile ? 2.0 : 2.5);
    canvas.width = Math.round(Math.max(1, w) * dpr);
    canvas.height = Math.round(Math.max(1, h) * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
  }

  function setFinalist(next, mobile) {
    finalist = next;
    fovRad = ((mobile ? finalist.fovMobile : finalist.fovDesktop) * Math.PI) / 180;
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

    const cam = computeFinalCamera(progress, time, parallaxX, parallaxY, mobileFlag);
    const proj = mat4Perspective(fovRad, aspect, 0.35, 320);
    const view = mat4LookAt(cam.eye, cam.target, [0, 1, 0]);
    const vp = mat4Multiply(proj, view);
    lastCam = cam;
    const surgeFront = getFront(progress);

    gl.clearColor(0.010, 0.018, 0.032, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // 1. Sky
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
    gl.uniform1f(skyLoc.uTheme, finalist.theme);
    gl.uniform3fv(skyLoc.uMoonPos, finalist.moonPos);
    gl.uniform3fv(skyLoc.uBeaconPos, finalist.beaconPos);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.depthMask(true);

    // 2. Max-res 10-wave Ocean + Seamless Mirror-Wet Seashore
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
    gl.uniform1f(oceanLoc.uTheme, finalist.theme);
    gl.uniform3fv(oceanLoc.uMoonPos, finalist.moonPos);
    gl.uniform3fv(oceanLoc.uBeaconPos, finalist.beaconPos);
    gl.uniform2fv(oceanLoc.uWakeXZ, wakeXZ);
    gl.uniform1fv(oceanLoc.uWakePow, wakePow);
    gl.drawElements(gl.TRIANGLES, oceanMesh.count, oceanMesh.indexType, 0);

    // 3. High-res Closed Volcanic Headland (hidden once submerged!)
    if (cam.eye[1] > 0.25) {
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
      gl.uniform1f(cliffLoc.uTime, time);
      gl.uniform1f(cliffLoc.uProgress, progress);
      gl.uniform1f(cliffLoc.uDiveT, cam.diveT);
      gl.uniform1f(cliffLoc.uTheme, finalist.theme);
      gl.uniform3fv(cliffLoc.uMoonPos, finalist.moonPos);
      gl.uniform3fv(cliffLoc.uBeaconPos, finalist.beaconPos);
      gl.drawElements(gl.TRIANGLES, cliffMesh.count, gl.UNSIGNED_SHORT, 0);
    }

    return { cam, vp, surgeFront, isWebGL2 };
  }

  return { resize, setFinalist, addPointerWake, render, isWebGL2 };
}
