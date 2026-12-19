// Noctiluca Labs — Upgraded Real-Time 3D Bioluminescent Ocean, Jagged Basalt Cliff & Moody Sky
// Pure WebGL 1 (zero external dependencies).
// Key upgrades from art-director review:
//  - Gentler, multi-angled organic Gerstner swells (zero folded-cloth parallel walls)
//  - Shore shoaling/damping + wide lacy frothy bay wash (zero sharp cliff-base notch cutout)
//  - Anti-aliased rotated multi-scale foam & sparkle fading smoothly with distance (zero dot lattice/confetti)
//  - Curved organic scroll-driven Hero Luminous Surge Wave (translucent turquoise lip, NOT flat neon wall)
//  - High-detail procedural columnar basalt cliff with per-fragment normal bump & crisp moonlit rock facets
//  - Richer moody drifting night cloud deck + warm distant right cloud rim + subtle horizon mist
//  - Luminous underwater Snell's window & descending light shafts during Beat 4 dive

import { computeStoryCamera } from './story-camera.js';
import {
  clamp,
  mat4Perspective,
  mat4LookAt,
  mat4Multiply,
  cliffCoastX,

  getSurgeFront,
  intersectOceanPlane
} from './camera-math.js';

const MAX_WAKE = 16;

// ============================================================
// 1. MOODY NIGHT SKY DOME SHADER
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

  uniform vec3 uCamForward;
  uniform vec3 uCamRight;
  uniform vec3 uCamUp;
  uniform float uAspect;
  uniform float uTanHalfFov;
  uniform float uTime;
  uniform float uProgress;
  uniform float uDiveT;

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

  void main() {
    vec3 dir = normalize(
      uCamForward +
      uCamRight * (vNdc.x * uAspect * uTanHalfFov) +
      uCamUp * (vNdc.y * uTanHalfFov)
    );

    float elev = clamp(dir.y, -0.5, 1.0);
    float horizon = exp(-pow(max(elev, 0.0) / 0.16, 1.15));

    // Deep pitch-black night zenith opening into cool moody slate horizon haze
    vec3 zenith = vec3(0.010, 0.018, 0.032);
    vec3 midSky = vec3(0.028, 0.044, 0.068);
    vec3 hazeCol = vec3(0.072, 0.095, 0.125);
    vec3 col = mix(zenith, midSky, smoothstep(0.55, 0.08, elev));
    col = mix(col, hazeCol, horizon * 0.78);

    // Subtle moonlight scattering softly behind left-center clouds
    vec3 moonDir = normalize(vec3(-0.38, 0.36, -0.85));
    float moonGlow = pow(max(dot(dir, moonDir), 0.0), 5.0);
    col += vec3(0.11, 0.14, 0.18) * moonGlow * smoothstep(-0.02, 0.18, elev);

    // Soft warm coastal city/horizon glow peeking behind far-right headland (matches screenshot!)
    float warmMask = smoothstep(0.26, 0.88, dir.x) * exp(-pow((dir.y - 0.14) / 0.11, 2.0)) * smoothstep(0.20, -0.35, dir.z);
    col += vec3(0.22, 0.14, 0.055) * warmMask * 0.68;

    // Multi-layer drifting moody night cloud decks (higher visual structure while staying calm behind copy)
    if (dir.y > -0.04) {
      float cloudH = 1.0 / max(dir.y + 0.14, 0.12);
      vec2 cuv = dir.xz * cloudH * 0.32;
      vec2 wind1 = vec2(uTime * 0.009, -uTime * 0.005);
      vec2 wind2 = vec2(uTime * 0.005, -uTime * 0.002);

      float n1 = fbm(cuv * 1.08 + wind1);
      float n2 = fbm(cuv * 2.35 + wind2 + vec2(n1 * 0.75, -n1 * 0.45));
      float cloudDensity = smoothstep(0.35, 0.78, n1 * 0.70 + n2 * 0.36);
      cloudDensity *= smoothstep(-0.02, 0.10, dir.y) * smoothstep(0.95, 0.22, elev);

      // Soft top-edge moonlight + dark atmospheric underside
      float ridge = fbm(cuv * 1.28 + wind1 + vec2(-0.18, -0.14));
      float cloudLight = clamp(0.32 + (n1 - ridge) * 2.8 + moonGlow * 0.50, 0.0, 1.0);
      vec3 cDark = vec3(0.018, 0.026, 0.038);
      vec3 cLit  = vec3(0.18, 0.195, 0.215);
      vec3 cloudCol = mix(cDark, cLit, cloudLight) + vec3(0.22, 0.13, 0.05) * warmMask * cloudLight;

      // Keep left headline zone comfortably darker for effortless text legibility
      float leftCalm = smoothstep(-0.45, 0.35, vNdc.x) * 0.32 + 0.68;
      cloudCol *= mix(0.66, 1.0, leftCalm);

      // Gentle cyan bounce from glowing sea onto low horizon clouds once bloom arrives
      float bloom = smoothstep(0.14, 0.70, uProgress) * (1.0 - uDiveT * 0.85);
      cloudCol += vec3(0.010, 0.068, 0.105) * bloom * horizon * (0.35 + 0.65 * n2);

      col = mix(col, cloudCol, cloudDensity * 0.82);

      // Crisp sparse pinpoint stars in dark breaks between clouds
      vec2 suv = dir.xz / max(dir.y + 0.24, 0.22) * 44.0;
      vec2 cell = floor(suv);
      vec2 f = fract(suv) - 0.5;
      float h = hash(cell);
      if (h > 0.978) {
        vec2 offset = (vec2(hash(cell + 7.1), hash(cell + 13.7)) - 0.5) * 0.58;
        float starDist = length(f - offset);
        float twinkle = 0.65 + 0.35 * sin(uTime * (1.5 + h * 4.5) + h * 72.0);
        float star = smoothstep(0.11, 0.0, starDist) * twinkle * (1.0 - cloudDensity * 0.88) * smoothstep(0.04, 0.20, dir.y);
        col += vec3(0.84, 0.92, 1.0) * star * 1.15;
      }
    }

    if (dir.y < 0.0) {
      vec3 abyssCol = vec3(0.008, 0.020, 0.036);
      col = mix(col, abyssCol, smoothstep(0.0, -0.06, dir.y));
    }

    // Beat 4 underwater ceiling light glow & shafts before deepening into abyss
    if (uDiveT > 0.001) {
      float rayAng = atan(dir.x, -dir.z);
      float shafts = pow(0.5 + 0.5 * sin(rayAng * 9.0 + uTime * 0.45), 3.0) * smoothstep(-0.35, 0.45, dir.y);
      vec3 under = vec3(0.014, 0.095, 0.165) + vec3(0.06, 0.32, 0.48) * shafts * 0.55;
      vec3 abyss = vec3(0.008, 0.031, 0.071); // #020812
      col = mix(col, mix(under, abyss, smoothstep(0.55, 0.98, uDiveT)), smoothstep(0.08, 0.90, uDiveT));
    }

    gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  }
`;

// ============================================================
// 2. REAL-TIME 3D GERSTNER OCEAN SHADER (Silky, Glassy, Lacy Foam)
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
  uniform vec2 uSplashXZ;
  uniform float uSplashAge;

  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vCrest;
  varying float vHeroWave;
  varying float vWake;
  varying float vDist;
  varying float vShoreDist;
  varying float vOrigX;
  varying float vOrigZ;

  float cliffCoast(float z) {
    float t = clamp((z + 150.0) / 172.0, 0.0, 1.0);
    return 28.0 - 18.0 * pow(t, 0.92) + sin(z * 0.052) * 3.4 + cos(z * 0.12) * 1.3;
  }

  void addGerstner(
    vec2 dir,
    float steepness,
    float wavelength,
    float speedMul,
    float damp,
    vec2 posXZ,
    inout vec3 disp,
    inout vec3 tangent,
    inout vec3 binormal,
    inout float crestSum
  ) {
    float k = 6.2831853 / wavelength;
    float c = sqrt(9.8 / k) * speedMul * 0.74;
    vec2 d = normalize(dir);
    float f = k * (dot(d, posXZ) - c * uTime);
    float a = (steepness / k) * 0.85 * damp;
    float s = sin(f);
    float co = cos(f);

    // Subtle peak sharpening for curling ocean swells without cloth folding
    disp.x += d.x * (a * co * steepness * 0.9);
    disp.y += a * s;
    disp.z += d.y * (a * co * steepness * 0.9);

    float slope = steepness * damp;
    tangent += vec3(-d.x * d.x * slope * s, d.x * slope * co, -d.x * d.y * slope * s);
    binormal += vec3(-d.x * d.y * slope * s, d.y * slope * co, -d.y * d.y * slope * s);

    if (s > 0.34) {
      crestSum += (s - 0.34) * steepness;
    }
  }

  void main() {
    float u = aGrid.x;
    float v = aGrid.y;

    float x = mix(-155.0, 48.0, pow(u, 0.84));
    float z = mix(54.0, -245.0, pow(v, 1.88));
    vec2 xz = vec2(x, z);

    // Smooth coastal shoaling/damping so waves break gracefully into lacy surf instead of stabbing vertical cliff!
    float shoreX = cliffCoast(z);
    float shoreDist = max(0.0, shoreX - x);
    float shoreDamp = smoothstep(0.5, 11.0, shoreDist);
    float farDamp = smoothstep(235.0, 75.0, length(xz - vec2(-20.0, 0.0)));
    float totalDamp = (0.38 + 0.62 * shoreDamp) * (0.42 + 0.58 * farDamp);

    vec3 disp = vec3(x, 0.0, z);
    vec3 tangent = vec3(1.0, 0.0, 0.0);
    vec3 binormal = vec3(0.0, 0.0, 1.0);
    float crest = 0.0;

    // 8 wide-angled multi-directional swells (breaks up parallel ski-slope monotony!)
    addGerstner(vec2(0.68, 0.73), 0.16, 26.0, 1.00, totalDamp, xz, disp, tangent, binormal, crest);
    addGerstner(vec2(0.50, 0.86), 0.14, 17.5, 1.12, totalDamp, xz, disp, tangent, binormal, crest);
    addGerstner(vec2(0.84, 0.54), 0.11, 13.0, 1.24, totalDamp, xz, disp, tangent, binormal, crest);
    addGerstner(vec2(0.34, 0.94), 0.09, 8.8,  1.38, totalDamp, xz, disp, tangent, binormal, crest);
    addGerstner(vec2(0.74, 0.67), 0.07, 5.8,  1.56, totalDamp, xz, disp, tangent, binormal, crest);
    addGerstner(vec2(0.18, 0.98), 0.06, 4.1,  1.76, totalDamp, xz, disp, tangent, binormal, crest);
    addGerstner(vec2(0.92, 0.39), 0.05, 3.1,  1.95, totalDamp, xz, disp, tangent, binormal, crest);
    addGerstner(vec2(0.42, 0.90), 0.04, 2.2,  2.18, totalDamp, xz, disp, tangent, binormal, crest);

    // Curved organic Scroll-Driven Hero Luminous Wave (gently warped along crest so it looks alive!)
    float crestCurve = sin(z * 0.045 + x * 0.025) * 6.5 + sin(z * 0.11 - 0.8) * 2.8;
    float surgeCoord = 0.68 * x + 0.73 * z + crestCurve;
    float sDist = surgeCoord - uSurgeFront;
    float waveOn = smoothstep(0.015, 0.10, uProgress) * (1.0 - smoothstep(0.78, 0.96, uProgress));
    float heroEnv = exp(-(sDist * sDist) / (11.5 * 11.5)) * waveOn * shoreDamp;
    float heroLean = -sDist * exp(-(sDist * sDist) / (10.0 * 10.0)) * 0.11 * waveOn * shoreDamp;

    disp.y += heroEnv * 1.05;
    disp.x += 0.68 * heroLean * 2.2;
    disp.z += 0.73 * heroLean * 2.2;

    float dHeroDs = (-2.0 * sDist / (11.5 * 11.5)) * heroEnv * 1.05;
    tangent.y += dHeroDs * 0.68;
    binormal.y += dHeroDs * 0.73;

    // Interactive cursor wake ripples on the live 3D ocean surface
    float wakeSum = 0.0;
    for (int i = 0; i < ${MAX_WAKE}; i++) {
      float pw = uWakePow[i];
      if (pw > 0.01) {
        float d = length(xz - uWakeXZ[i]);
        float r = exp(-(d * d) / 14.0) * pw;
        wakeSum += r;
        disp.y += sin(d * 2.4 - uTime * 6.5) * r * 0.18 * shoreDamp;
      }
    }

    // Tap / click expanding ripple wave
    if (uSplashAge >= 0.0 && uSplashAge < 3.0) {
      float sd = length(xz - uSplashXZ);
      float sr = uSplashAge * 12.0;
      float ring = exp(-pow((sd - sr) / 2.2, 2.0)) * exp(-uSplashAge * 1.15);
      wakeSum += ring * 1.4;
      disp.y += sin((sd - sr) * 2.1) * ring * 0.34 * shoreDamp;
    }

    vec3 n = normalize(cross(binormal, tangent));
    if (n.y < 0.0) n = -n;

    vWorldPos = disp;
    vNormal = n;
    vCrest = crest;
    vHeroWave = heroEnv;
    vWake = clamp(wakeSum, 0.0, 1.6);
    vDist = length(disp - uCamEye);
    vShoreDist = shoreDist;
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

  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vCrest;
  varying float vHeroWave;
  varying float vWake;
  varying float vDist;
  varying float vShoreDist;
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

    // Distance-attenuated detail mask prevents ALL distant aliasing & dot-lattice stippling!
    float detailFade = smoothstep(115.0, 16.0, vDist);
    float microFade  = smoothstep(68.0, 12.0, vDist);

    // Rotated multi-scale liquid ripple flow
    mat2 rot1 = mat2(0.82, -0.57, 0.57, 0.82);
    mat2 rot2 = mat2(0.45, 0.89, -0.89, 0.45);
    vec2 flow1 = (rot1 * wp) * 0.28 + vec2(-uTime * 0.16, -uTime * 0.22);
    vec2 flow2 = (rot2 * wp) * 0.62 + vec2(uTime * 0.24, -uTime * 0.30);

    float hC = fbm(flow1);
    float hX = fbm(flow1 + vec2(0.28, 0.0));
    float hZ = fbm(flow1 + vec2(0.0, 0.28));
    float hMicro = fbm(flow2);
    float hMicroX = fbm(flow2 + vec2(0.22, 0.0));
    float hMicroZ = fbm(flow2 + vec2(0.0, 0.22));

    vec3 N = normalize(
      vNormal +
      vec3((hC - hX) * 0.90, 0.0, (hC - hZ) * 0.90) * (0.28 + 0.72 * detailFade) +
      vec3((hMicro - hMicroX) * 0.45, 0.0, (hMicro - hMicroZ) * 0.45) * microFade
    );

    if (underwater) {
      // Looking UP at rippling glowing Snell's window & cyan water surface ceiling during Beat 4 plunge!
      vec3 U = -N;
      float upFres = pow(1.0 - max(dot(U, V), 0.0), 2.5);
      float caustics = pow(smoothstep(0.32, 0.88, fbm(flow1 * 1.45 + vec2(hMicro * 0.6))), 2.2);
      vec3 ceilCol = mix(vec3(0.015, 0.095, 0.18), vec3(0.09, 0.56, 0.78), upFres * 0.55 + caustics * 0.65);
      ceilCol += vec3(0.22, 0.86, 1.0) * max(vCrest * 0.9, 0.0) * smoothstep(0.08, 0.45, uProgress);
      vec3 abyss = vec3(0.008, 0.031, 0.071); // #020812
      gl_FragColor = vec4(mix(ceilCol, abyss, smoothstep(0.55, 0.98, uDiveT)), 1.0);
      return;
    }

    // Glassy wet dark ocean troughs mirroring moody night sky via Fresnel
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
    vec3 col = mix(deepTrough, skyReflect, clamp(fresnel * 0.96, 0.0, 0.90));
    col += vec3(0.68, 0.78, 0.92) * moonSpec * 0.68;
    col += vec3(0.11, 0.15, 0.21) * moonBroad * 0.32;

    // ---------------------------------------------------------
    // LACY SEA-FOAM, BREAKING CRESTS & WIDE BAY SWASH
    // (Matches organic wispy surf in uploaded coastal photo!)
    // ---------------------------------------------------------
    vec2 foamFlow = (rot1 * wp) * 0.22 + vec2(-uTime * 0.24, -uTime * 0.18);
    float warp = fbm(foamFlow);
    float lacy = fbm((rot2 * wp) * 0.42 + vec2(warp * 1.65 - uTime * 0.16, -warp * 1.1));
    float web = smoothstep(0.36, 0.78, lacy * 0.8 + warp * 0.35);

    // Wide organic surf zone hugging the rocky basalt base (eliminates hard cliff cutout!)
    float shoreSurf = exp(-(vShoreDist * vShoreDist) / 95.0) * (0.35 + 0.65 * web);
    float innerWash = exp(-(vShoreDist * vShoreDist) / 18.0) * (0.55 + 0.45 * warp);

    // Diagonal curling crest lines
    float crestNoise = (warp - 0.5) * 0.14;
    float breakerLip = smoothstep(0.10, 0.32, vCrest + crestNoise);
    float surgeLip   = smoothstep(0.26, 0.88, vHeroWave + (warp - 0.5) * 0.22);

    // Soft frothy swash & crisp lacy foam filaments hugging breaking lips + rocky cliff base
    float baySwash = exp(-pow((vShoreDist - 15.0) / 21.0, 2.0)) * web * 0.62;
    float laceFilaments = smoothstep(0.46, 0.86, lacy) * smoothstep(0.06, 0.36, vCrest + vHeroWave * 0.5 + shoreSurf * 0.65);
    float foamMask = clamp(breakerLip * 1.05 + surgeLip * 0.94 + shoreSurf * 0.92 + innerWash * 0.88 + baySwash * 0.56 + laceFilaments * 0.45, 0.0, 1.0);

    // Subtle moonlit silver-white foam visible at p = 0 (pitch-black living waves!)
    vec3 nightFoam = vec3(0.32, 0.37, 0.44) * foamMask * (0.42 + 0.58 * warp);
    col = mix(col, max(col, nightFoam), foamMask * 0.74);

    // ---------------------------------------------------------
    // NOCTILUCA BIOLUMINESCENCE (Wakes cleanly via the scroll surge!)
    // ---------------------------------------------------------
    float crestCurve = sin(vOrigZ * 0.045 + vOrigX * 0.025) * 6.5 + sin(vOrigZ * 0.11 - 0.8) * 2.8;
    float sCoord = 0.68 * vOrigX + 0.73 * vOrigZ + crestCurve;
    float edgeWarp = (warp - 0.5) * 14.0 + (lacy - 0.5) * 8.0;

    // Everything at or behind the incoming luminous wave wakes up in swirling electric cyan!
    float wakeMask = smoothstep(uSurgeFront + 5.0 + edgeWarp, uSurgeFront - 18.0 + edgeWarp, sCoord);
    wakeMask *= smoothstep(0.015, 0.12, uProgress);

    // Faint first ignition along far cliff headland surf right as scroll begins (0.02..0.16)
    float farCliffIgnition = exp(-pow(vShoreDist / 10.0, 2.0)) * smoothstep(-28.0, -92.0, wp.y) * smoothstep(0.01, 0.16, uProgress) * 0.58;
    float bioActivity = clamp(max(wakeMask, max(surgeLip * 0.95, farCliffIgnition)), 0.0, 1.0);
    float cursorBio = clamp(vWake * 1.05, 0.0, 1.0);
    float activeBio = clamp(bioActivity + cursorBio, 0.0, 1.0);

    if (activeBio > 0.005) {
      vec3 deepTeal    = vec3(0.00, 0.22, 0.48);
      vec3 cyanWave    = vec3(0.00, 0.72, 0.98);
      vec3 mistyFoam   = vec3(0.28, 0.56, 0.68);
      vec3 aquaCore    = vec3(0.56, 0.95, 1.00);

      // Keep dark glassy troughs DARK! Glow strictly inside curling crests & lacy surf filaments!
      float crestGlow = clamp(breakerLip * 1.15 + surgeLip * 1.05, 0.0, 1.0);
      float sss       = pow(clamp(vCrest * 1.85 + vHeroWave * 0.90, 0.0, 1.0), 1.45) * smoothstep(0.08, 0.55, 1.0 - max(dot(N, vec3(0.0, 1.0, 0.0)), 0.0) + crestGlow * 0.6);
      float swashGlow = clamp((shoreSurf * 0.95 + baySwash * 0.84 + innerWash * 0.92) * (0.38 + 0.62 * web), 0.0, 1.0);

      vec3 bioCol = deepTeal * (sss * 0.55 + swashGlow * 0.35) * bioActivity;
      bioCol += cyanWave * (crestGlow * 0.98 + sss * 0.42 + laceFilaments * 0.45) * bioActivity;
      // Soft hazy blue-white foam mist spreading across bay toward cliff base (hides water/rock seam!)
      bioCol += mistyFoam * swashGlow * bioActivity * 0.72;
      // Crisp lacy aqua-white crest edge filaments
      bioCol += aquaCore * (pow(crestGlow, 2.1) * 0.44 + laceFilaments * 0.52) * bioActivity;

      // Smooth, distance-faded micro shimmer (ZERO aliasing lattice dots / mobile confetti!)
      float shimmer = fbm((rot2 * wp) * 1.1 + vec2(uTime * 0.85, -uTime * 0.65));
      float glint = pow(smoothstep(0.60, 0.92, shimmer), 2.2) * microFade;
      bioCol += vec3(0.45, 0.94, 1.0) * glint * (crestGlow * 0.8 + cursorBio) * 0.72;

      // Live glowing cyan cursor wake directly on the dark moving 3D water
      if (cursorBio > 0.01) {
        bioCol += mix(cyanWave, aquaCore, smoothstep(0.25, 0.95, cursorBio)) * cursorBio * (0.45 + 0.55 * web) * 0.82;
      }

      col += bioCol;
    }

    // Soft coastal horizon sea mist blending distant wave ridges effortlessly into sky haze
    float fogFactor = smoothstep(52.0, 200.0, vDist);
    float horizonBloom = smoothstep(0.08, 0.70, uProgress) * 0.24;
    vec3 fogCol = mix(vec3(0.056, 0.074, 0.098), vec3(0.045, 0.105, 0.145), horizonBloom);
    col = mix(col, fogCol, fogFactor);

    // Beat 4 dive darkening
    if (uDiveT > 0.001) {
      vec3 abyss = vec3(0.008, 0.031, 0.071);
      col = mix(col, abyss, smoothstep(0.32, 0.98, uDiveT));
    }

    // Filmic soft shoulder tone map (preserves glassy blacks & velvety cyan lips!)
    col = col / (1.0 + col * 0.22);
    float dither = (hash(gl_FragCoord.xy + fract(uTime)) - 0.5) * 0.004;
    gl_FragColor = vec4(clamp(col + dither, 0.0, 1.0), 1.0);
  }
`;

// ============================================================
// 3. JAGGED 3D COLUMNAR BASALT CLIFF HEADLAND SHADER
//    Per-fragment procedural rock normal bump + moonlight facets + wet cyan surf bounce!
// ============================================================
const CLIFF_VERT = `
  precision highp float;
  attribute vec3 aPos;
  attribute vec3 aNormal;
  attribute float aSlopeY;

  uniform mat4 uViewProj;
  uniform vec3 uCamEye;

  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vSlopeY;
  varying float vDist;

  void main() {
    vWorldPos = aPos;
    vNormal = normalize(aNormal);
    vSlopeY = aSlopeY;
    vDist = length(aPos - uCamEye);
    gl_Position = uViewProj * vec4(aPos, 1.0);
  }
`;

const CLIFF_FRAG = `
  precision highp float;

  uniform float uTime;
  uniform float uProgress;
  uniform float uSurgeFront;
  uniform float uDiveT;

  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vSlopeY;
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

  // Organic craggy volcanic basalt rock heightfield (NO periodic fract stripes!)
  float rockHeight(vec2 zy) {
    float warp = fbm(zy * vec2(0.09, 0.09));
    // Subtle vertical basalt cleavage (2.2:1 aspect, non-periodic fBM) + fractured cross-grain
    float verticalGrain = fbm(vec2(zy.x * 0.34 + warp * 1.15, zy.y * 0.14 - warp * 0.35));
    float crags         = fbm(vec2(zy.x * 0.72 - warp * 0.6, zy.y * 0.46 + warp * 0.5));
    float ledges        = fbm(vec2(zy.x * 0.16, zy.y * 0.58 + warp * 0.4));
    float finePits      = noise(zy * 1.45 + vec2(warp * 2.0, -warp * 1.2));
    return verticalGrain * 0.42 + crags * 0.28 + ledges * 0.20 + finePits * 0.10;
  }

  void main() {
    vec2 zy = vec2(vWorldPos.z, vWorldPos.y);
    float h0 = rockHeight(zy);
    float hz = rockHeight(zy + vec2(0.28, 0.0));
    float hy = rockHeight(zy + vec2(0.0, 0.28));

    // Distance-softened rock micro-bump (only on vertical cliff walls, smooth grass on plateau)
    float wallMask = 1.0 - smoothstep(0.64, 0.80, vSlopeY);
    float bumpFade = smoothstep(160.0, 26.0, vDist) * wallMask;
    vec3 N = normalize(vNormal + vec3(0.0, (h0 - hy) * 1.15, (h0 - hz) * 1.45) * (0.4 + 0.6 * bumpFade));

    // Moody coastal moonlight raking the dark basalt cliff face (keeps rail labels crisp!)
    vec3 moonDir = normalize(vec3(-0.72, 0.50, 0.25));
    float moonDiff = max(dot(N, moonDir), 0.0);
    float ao = smoothstep(0.28, 0.76, h0);

    // Dark volcanic stone palette (zero zebra banding!)
    float wetness = smoothstep(3.8, -0.4, vWorldPos.y);
    vec3 basaltShadow = vec3(0.014, 0.017, 0.022);
    vec3 basaltFace   = vec3(0.112, 0.114, 0.108);
    vec3 rockCol = mix(basaltShadow, basaltFace, ao * (0.30 + 0.70 * moonDiff));
    rockCol *= mix(1.0, 0.44, wetness);

    // Organic mossy coastal grass cap across flat plateau (isotropic fBM, zero horizontal stripes)
    float topNoise = fbm(vec2(vWorldPos.x * 0.22, vWorldPos.z * 0.22));
    float topNoise2 = fbm(vec2(vWorldPos.x * 0.58 + 4.1, vWorldPos.z * 0.58 - 2.3));
    float topCap = smoothstep(0.64, 0.78, vSlopeY + (topNoise - 0.5) * 0.06) * smoothstep(0.40, 0.76, N.y);
    vec3 grassCol = vec3(0.032, 0.056, 0.026) * (0.50 + 0.55 * moonDiff) * (0.60 + 0.55 * topNoise2);
    vec3 col = mix(rockCol, grassCol, topCap);

    // Subtle moonlit edge rim along upper rocky brow
    float browRim = smoothstep(0.45, 0.88, N.y) * smoothstep(7.5, 13.5, vWorldPos.y) * (0.4 + 0.6 * topNoise);
    col += vec3(0.045, 0.052, 0.058) * browRim;

    // Rich dynamic electric-cyan bioluminescent BOUNCE LIGHT catching dark wet crags!
    float crestCurve = sin(vWorldPos.z * 0.045 + vWorldPos.x * 0.025) * 6.5;
    float sCoord = 0.68 * vWorldPos.x + 0.73 * vWorldPos.z + crestCurve;
    float waveArrived = smoothstep(uSurgeFront + 14.0, uSurgeFront - 16.0, sCoord) * smoothstep(0.03, 0.18, uProgress);
    float pulse = 0.72 + 0.28 * sin(uTime * 1.85 + vWorldPos.z * 0.14);
    float heightFalloff = exp(-max(vWorldPos.y, 0.0) / 7.2);
    float oceanFacing = max(dot(N, normalize(vec3(-0.90, -0.28, 0.28))), 0.0);
    float facetBounce = waveArrived * heightFalloff * pow(oceanFacing, 1.15) * (0.28 + 0.92 * ao) * pulse * wallMask;
    col += vec3(0.02, 0.48, 0.78) * facetBounce * 1.25;

    // Soft misty surf spray hugging rocky shoreline base (blends wave-cliff contact seamlessly!)
    float mistNoise = fbm(vec2(vWorldPos.z * 0.28 - uTime * 0.22, vWorldPos.y * 0.45 + uTime * 0.10));
    float surfMist = exp(-pow(max(vWorldPos.y, 0.0) / 2.3, 2.0)) * (0.35 + 0.65 * mistNoise) * wallMask;
    vec3 mistCol = mix(vec3(0.14, 0.18, 0.22), vec3(0.14, 0.62, 0.85), waveArrived);
    col = mix(col, mistCol, surfMist * 0.56);

    // Coastal atmospheric haze blending far headland into sky
    float fogFactor = smoothstep(52.0, 200.0, vDist);
    float horizonBloom = smoothstep(0.08, 0.70, uProgress) * 0.20;
    vec3 fogCol = mix(vec3(0.056, 0.074, 0.098), vec3(0.045, 0.105, 0.145), horizonBloom);
    col = mix(col, fogCol, fogFactor);

    if (uDiveT > 0.001) {
      col = mix(col, vec3(0.008, 0.031, 0.071), smoothstep(0.18, 0.82, uDiveT));
    }

    gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  }
`;

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    throw new Error(`Shader error: ${gl.getShaderInfoLog(s)}`);
  }
  return s;
}

function linkProgram(gl, vSrc, fSrc) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vSrc));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fSrc));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    throw new Error(`Program link error: ${gl.getProgramInfoLog(p)}`);
  }
  return p;
}

function buildOceanGrid(gl, segX, segZ) {
  const verts = new Float32Array((segX + 1) * (segZ + 1) * 2);
  let ptr = 0;
  for (let iz = 0; iz <= segZ; iz++) {
    const v = iz / segZ;
    for (let ix = 0; ix <= segX; ix++) {
      verts[ptr++] = ix / segX;
      verts[ptr++] = v;
    }
  }

  const indices = [];
  const stride = segX + 1;
  for (let iz = 0; iz < segZ; iz++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iz * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);

  const ibo = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);

  return { vbo, ibo, count: indices.length };
}

function buildCliffMesh(gl, segZ = 96, segH = 28) {
  const cols = segZ + 1;
  const rows = segH + 1;
  const positions = new Float32Array(cols * rows * 3);
  const slopeYs = new Float32Array(cols * rows);
  const normals = new Float32Array(cols * rows * 3);

  const gridP = [];

  for (let iz = 0; iz <= segZ; iz++) {
    const tz = iz / segZ;
    const z = -148 + tz * 170;
    const coastX = cliffCoastX(z);
    const headlandTaper = Math.min(1, Math.max(0.14, (z + 150) / 42));
    // Jagged undulating rim height matching natural eroded cliff top
    const maxH = (
      12.4 +
      Math.sin(z * 0.055) * 1.9 +
      Math.cos(z * 0.16) * 0.85 +
      Math.sin(z * 0.37) * 0.32
    ) * Math.pow(headlandTaper, 0.52);

    const row = [];
    for (let ih = 0; ih <= segH; ih++) {
      const th = ih / segH;
      let x;
      let y;
      let slopeTag;

      // Organic irregular rocky buttresses (breaks vertical curtain repetition & plateau banding)
      const buttress =
        Math.sin(z * 0.37 + 0.4) * 1.15 +
        Math.sin(z * 0.91 + 1.7) * 0.68 +
        Math.sin(z * 1.83 + 4.1) * 0.36;

      if (th <= 0.74) {
        const f = th / 0.74;
        // Broken rocky base apron sweeping smoothly into misty surf
        const apron = Math.pow(1 - f, 2.3) * 4.4;
        const crag = Math.sin(f * Math.PI * 5.2 + z * 0.28) * 0.38 * (1 - f * 0.25);
        x = coastX - apron + f * 3.8 + buttress * (0.55 + 0.45 * (1 - f)) + crag;
        y = -2.4 + f * (maxH + 2.4);
        slopeTag = f * 0.70;
      } else {
        const fp = (th - 0.74) / 0.26;
        x = coastX + 3.8 + buttress * 0.55 + fp * 76.0;
        y = maxH + Math.sin(fp * 2.8 + z * 0.055) * 1.3 + fp * 2.4;
        slopeTag = 0.70 + fp * 0.30;
      }

      row.push([x, y, z, slopeTag]);
    }
    gridP.push(row);
  }

  let p3 = 0;
  let p1 = 0;
  for (let iz = 0; iz <= segZ; iz++) {
    for (let ih = 0; ih <= segH; ih++) {
      const cur = gridP[iz][ih];
      positions[p3] = cur[0];
      positions[p3 + 1] = cur[1];
      positions[p3 + 2] = cur[2];
      slopeYs[p1] = cur[3];

      const prevZ = gridP[Math.max(0, iz - 1)][ih];
      const nextZ = gridP[Math.min(segZ, iz + 1)][ih];
      const prevH = gridP[iz][Math.max(0, ih - 1)];
      const nextH = gridP[iz][Math.min(segH, ih + 1)];

      const dz = [nextZ[0] - prevZ[0], nextZ[1] - prevZ[1], nextZ[2] - prevZ[2]];
      const dh = [nextH[0] - prevH[0], nextH[1] - prevH[1], nextH[2] - prevH[2]];

      let nx = dz[1] * dh[2] - dz[2] * dh[1];
      let ny = dz[2] * dh[0] - dz[0] * dh[2];
      let nz = dz[0] * dh[1] - dz[1] * dh[0];
      const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l; ny /= l; nz /= l;
      if (ih >= segH * 0.74 && ny < 0) {
        nx = -nx; ny = -ny; nz = -nz;
      }

      normals[p3] = nx;
      normals[p3 + 1] = ny;
      normals[p3 + 2] = nz;
      p3 += 3;
      p1 += 1;
    }
  }

  const indices = [];
  for (let iz = 0; iz < segZ; iz++) {
    for (let ih = 0; ih < segH; ih++) {
      const a = iz * rows + ih;
      const b = a + 1;
      const c = a + rows;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const posBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
  gl.bufferData(gl.ARRAY_BUFFER, positions, gl.STATIC_DRAW);

  const normBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, normBuf);
  gl.bufferData(gl.ARRAY_BUFFER, normals, gl.STATIC_DRAW);

  const slopeBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, slopeBuf);
  gl.bufferData(gl.ARRAY_BUFFER, slopeYs, gl.STATIC_DRAW);

  const ibo = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);

  return { posBuf, normBuf, slopeBuf, ibo, count: indices.length };
}

export function createStoryOceanScene(canvas, { isMobile, initialStory }) {
  let activeStory = initialStory;
  const gl = canvas.getContext('webgl', {
    alpha: false,
    antialias: true,
    depth: true,
    powerPreference: 'high-performance'
  });
  if (!gl) {
    throw new Error('WebGL unavailable');
  }

  const skyProg = linkProgram(gl, SKY_VERT, SKY_FRAG);
  const oceanProg = linkProgram(gl, OCEAN_VERT, OCEAN_FRAG);
  const cliffProg = linkProgram(gl, CLIFF_VERT, CLIFF_FRAG);

  const skyQuad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, skyQuad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);

  const oceanMesh = buildOceanGrid(gl, isMobile ? 110 : 176, isMobile ? 110 : 176);
  const cliffMesh = buildCliffMesh(gl, isMobile ? 64 : 96, isMobile ? 20 : 28);

  const skyLoc = {
    aPos: gl.getAttribLocation(skyProg, 'aPos'),
    uCamForward: gl.getUniformLocation(skyProg, 'uCamForward'),
    uCamRight: gl.getUniformLocation(skyProg, 'uCamRight'),
    uCamUp: gl.getUniformLocation(skyProg, 'uCamUp'),
    uAspect: gl.getUniformLocation(skyProg, 'uAspect'),
    uTanHalfFov: gl.getUniformLocation(skyProg, 'uTanHalfFov'),
    uTime: gl.getUniformLocation(skyProg, 'uTime'),
    uProgress: gl.getUniformLocation(skyProg, 'uProgress'),
    uDiveT: gl.getUniformLocation(skyProg, 'uDiveT')
  };

  const oceanLoc = {
    aGrid: gl.getAttribLocation(oceanProg, 'aGrid'),
    uViewProj: gl.getUniformLocation(oceanProg, 'uViewProj'),
    uTime: gl.getUniformLocation(oceanProg, 'uTime'),
    uProgress: gl.getUniformLocation(oceanProg, 'uProgress'),
    uSurgeFront: gl.getUniformLocation(oceanProg, 'uSurgeFront'),
    uCamEye: gl.getUniformLocation(oceanProg, 'uCamEye'),
    uDiveT: gl.getUniformLocation(oceanProg, 'uDiveT'),
    uSplashXZ: gl.getUniformLocation(oceanProg, 'uSplashXZ'),
    uSplashAge: gl.getUniformLocation(oceanProg, 'uSplashAge'),
    uWakeXZ: gl.getUniformLocation(oceanProg, 'uWakeXZ[0]'),
    uWakePow: gl.getUniformLocation(oceanProg, 'uWakePow[0]')
  };

  const cliffLoc = {
    aPos: gl.getAttribLocation(cliffProg, 'aPos'),
    aNormal: gl.getAttribLocation(cliffProg, 'aNormal'),
    aSlopeY: gl.getAttribLocation(cliffProg, 'aSlopeY'),
    uViewProj: gl.getUniformLocation(cliffProg, 'uViewProj'),
    uCamEye: gl.getUniformLocation(cliffProg, 'uCamEye'),
    uTime: gl.getUniformLocation(cliffProg, 'uTime'),
    uProgress: gl.getUniformLocation(cliffProg, 'uProgress'),
    uSurgeFront: gl.getUniformLocation(cliffProg, 'uSurgeFront'),
    uDiveT: gl.getUniformLocation(cliffProg, 'uDiveT')
  };

  const wakeXZ = new Float32Array(MAX_WAKE * 2);
  const wakePow = new Float32Array(MAX_WAKE);
  let wakeIdx = 0;

  let splashX = 0;
  let splashZ = -20;
  let splashTime = -10;

  let width = 1;
  let height = 1;
  let aspect = 1.6;
  let fovRad = (46 * Math.PI) / 180;
  let lastCam = computeStoryCamera(activeStory, 0, 0, 0, 0, isMobile);

  function resize(rectW, rectH, mobileFlag) {
    width = Math.max(1, Math.round(rectW));
    height = Math.max(1, Math.round(rectH));
    aspect = width / height;
    fovRad = ((mobileFlag ? activeStory.fovMobile : activeStory.fovDesktop) * Math.PI) / 180;
    const dpr = Math.min(window.devicePixelRatio || 1, mobileFlag ? 1.5 : 2.0);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
  }

  function addPointerWake(normX, normY, strength = 1.0) {
    const ndcX = normX * 2 - 1;
    const ndcY = 1 - normY * 2;
    const hit = intersectOceanPlane(lastCam, ndcX, ndcY, aspect, fovRad, 0);
    if (!hit) return null;
    wakeXZ[wakeIdx * 2] = hit[0];
    wakeXZ[wakeIdx * 2 + 1] = hit[2];
    wakePow[wakeIdx] = clamp(strength, 0.25, 1.0);
    wakeIdx = (wakeIdx + 1) % MAX_WAKE;
    return hit;
  }

  function triggerSplash(normX, normY, elapsed) {
    const ndcX = normX * 2 - 1;
    const ndcY = 1 - normY * 2;
    const hit = intersectOceanPlane(lastCam, ndcX, ndcY, aspect, fovRad, 0);
    if (!hit) return null;
    splashX = hit[0];
    splashZ = hit[2];
    splashTime = elapsed;
    addPointerWake(normX, normY, 1.0);
    return hit;
  }

  gl.enable(gl.DEPTH_TEST);
  gl.disable(gl.CULL_FACE);

  function render({ dt, time, progress, parallaxX, parallaxY, mobileFlag }) {
    const decay = Math.exp(-dt * 1.15);
    for (let i = 0; i < MAX_WAKE; i++) wakePow[i] *= decay;

    const cam = computeStoryCamera(activeStory, progress, time, parallaxX, parallaxY, mobileFlag);
    const proj = mat4Perspective(fovRad, aspect, 0.35, 320);
    const view = mat4LookAt(cam.eye, cam.target, [0, 1, 0]);
    const vp = mat4Multiply(proj, view);
    lastCam = cam;

    const surgeFront = getSurgeFront(progress);
    const splashAge = time - splashTime;

    gl.clearColor(0.010, 0.018, 0.032, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // 1. Sky Dome
    gl.depthMask(false);
    gl.useProgram(skyProg);
    gl.bindBuffer(gl.ARRAY_BUFFER, skyQuad);
    gl.enableVertexAttribArray(skyLoc.aPos);
    gl.vertexAttribPointer(skyLoc.aPos, 2, gl.FLOAT, false, 0, 0);
    gl.uniform3fv(skyLoc.uCamForward, cam.forward);
    gl.uniform3fv(skyLoc.uCamRight, cam.right);
    gl.uniform3fv(skyLoc.uCamUp, cam.up);
    gl.uniform1f(skyLoc.uAspect, aspect);
    gl.uniform1f(skyLoc.uTanHalfFov, Math.tan(fovRad * 0.5));
    gl.uniform1f(skyLoc.uTime, time);
    gl.uniform1f(skyLoc.uProgress, progress);
    gl.uniform1f(skyLoc.uDiveT, cam.diveT);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.depthMask(true);

    // 2. 3D Ocean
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
    gl.uniform2f(oceanLoc.uSplashXZ, splashX, splashZ);
    gl.uniform1f(oceanLoc.uSplashAge, splashAge);
    gl.uniform2fv(oceanLoc.uWakeXZ, wakeXZ);
    gl.uniform1fv(oceanLoc.uWakePow, wakePow);
    gl.drawElements(gl.TRIANGLES, oceanMesh.count, gl.UNSIGNED_SHORT, 0);

    // 3. 3D Jagged Basalt Cliff
    gl.useProgram(cliffProg);
    gl.bindBuffer(gl.ARRAY_BUFFER, cliffMesh.posBuf);
    gl.enableVertexAttribArray(cliffLoc.aPos);
    gl.vertexAttribPointer(cliffLoc.aPos, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, cliffMesh.normBuf);
    gl.enableVertexAttribArray(cliffLoc.aNormal);
    gl.vertexAttribPointer(cliffLoc.aNormal, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, cliffMesh.slopeBuf);
    gl.enableVertexAttribArray(cliffLoc.aSlopeY);
    gl.vertexAttribPointer(cliffLoc.aSlopeY, 1, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, cliffMesh.ibo);
    gl.uniformMatrix4fv(cliffLoc.uViewProj, false, vp);
    gl.uniform3fv(cliffLoc.uCamEye, cam.eye);
    gl.uniform1f(cliffLoc.uTime, time);
    gl.uniform1f(cliffLoc.uProgress, progress);
    gl.uniform1f(cliffLoc.uSurgeFront, surgeFront);
    gl.uniform1f(cliffLoc.uDiveT, cam.diveT);
    gl.drawElements(gl.TRIANGLES, cliffMesh.count, gl.UNSIGNED_SHORT, 0);

    return { cam, vp, width, height, surgeFront };
  }

  function setStory(nextStory, mobileFlag) {
    activeStory = nextStory;
    fovRad = ((mobileFlag ? activeStory.fovMobile : activeStory.fovDesktop) * Math.PI) / 180;
  }

  return {
    setStory,
    resize,
    addPointerWake,
    triggerSplash,
    render
  };
}
