// Noctiluca Labs — Unified Multi-Mode Dual-Frame Ocean Shader (/v2)
// Uses assets/ocean-dark.jpg + assets/ocean-glow.jpg (2560x1440).
// Supports 5 genuinely distinct scroll transition modes live via uMode:
//   0 = Foam-Luminance Crossfade (all breaking crests ignite simultaneously)
//   1 = Cliff-to-Horizon Wave Wipe (cliff surf ignites, sweeps left along wave)
//   2 = Crest-First Surge (bright aqua band flares from wave centerline into troughs)
//   3 = Dual-Axis Tidal Bloom (expands radially from mid-wave outward)
//   4 = Slow Optical Crossfade (cinema aperture dissolve + optical push-in)

const VERT = `
  attribute vec2 aPos;
  varying vec2 vUv;
  void main() {
    vUv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5);
    gl_Position = vec4(aPos, 0.0, 1.0);
  }
`;

const FRAG = `
  precision highp float;
  varying vec2 vUv;

  uniform sampler2D uDark;
  uniform sampler2D uGlow;
  uniform vec2 uResolution;
  uniform vec2 uImageSize;
  uniform float uProgress;
  uniform float uTime;
  uniform float uReduced;
  uniform float uFocusX;
  uniform int uMode;
  uniform float uRippleStrength;
  uniform float uOpticalZoom;
  uniform vec2 uPointer;
  uniform float uPointerEnergy;
  uniform vec2 uSplash;
  uniform float uSplashAge;

  float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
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
      p = r * p * 2.03 + vec2(17.1, 31.7);
      a *= 0.5;
    }
    return v;
  }

  vec2 screenToImageUv(vec2 suv, float zoomAmt) {
    float viewAspect = uResolution.x / max(uResolution.y, 1.0);
    float imgAspect = uImageSize.x / max(uImageSize.y, 1.0);
    vec2 scale = vec2(1.0);
    if (viewAspect > imgAspect) {
      scale.y = imgAspect / viewAspect;
    } else {
      scale.x = viewAspect / imgAspect;
    }
    float zoom = 1.0 + zoomAmt;
    vec2 pivot = vec2(0.56, 0.56);
    vec2 centered = (suv - pivot) / zoom + pivot;
    vec2 offset = vec2((1.0 - scale.x) * uFocusX, (1.0 - scale.y) * 0.44);
    return centered * scale + offset;
  }

  float computeWaterMask(vec2 iuv) {
    float cliffBlend = smoothstep(0.625, 0.665, iuv.x);
    float cliffShoreY = 0.452 + clamp(iuv.x - 0.65, 0.0, 0.40) * 0.318;
    float waterTop = mix(0.398, cliffShoreY, cliffBlend);
    return smoothstep(waterTop + 0.002, waterTop + 0.028, iuv.y);
  }

  float mainWaveY(float x) {
    return 0.662 - 0.150 * x + sin(x * 7.5) * 0.003;
  }

  void main() {
    float p = clamp(uProgress, 0.0, 1.0);

    if (uReduced > 0.5) {
      vec2 ruv = clamp(screenToImageUv(vUv, 0.0), 0.002, 0.998);
      gl_FragColor = vec4(texture2D(uGlow, ruv).rgb, 1.0);
      return;
    }

    float zoomAmt = uOpticalZoom * smoothstep(0.0, 0.92, p);
    vec2 baseIuv = clamp(screenToImageUv(vUv, zoomAmt), 0.002, 0.998);
    float waterMask = computeWaterMask(baseIuv);
    float waterDepth = clamp((baseIuv.y - 0.40) / 0.60, 0.0, 1.0);

    // Subtle below-horizon liquid drift (sky & cliff rock remain completely locked!)
    float rippleAmp = waterMask * uRippleStrength * (0.35 + 0.65 * waterDepth);
    float rx = sin(baseIuv.y * 58.0 - uTime * 1.15 + baseIuv.x * 10.0) * 0.00085 +
               sin(baseIuv.y * 108.0 + uTime * 1.7 - baseIuv.x * 17.0) * 0.00038;
    float ry = cos(baseIuv.x * 26.0 + uTime * 0.82 + baseIuv.y * 36.0) * 0.00062;

    // Interactive cursor/touch wake ripple
    vec2 wakeOffset = vec2(0.0);
    float wakeField = 0.0;
    if (uPointer.x >= 0.0 && uPointerEnergy > 0.001) {
      vec2 pd = vUv - uPointer;
      float aspect = uResolution.x / max(uResolution.y, 1.0);
      float pdist = length(vec2(pd.x * aspect, pd.y));
      wakeField = exp(-pdist * pdist * 90.0) * uPointerEnergy * waterMask;
      wakeOffset += normalize(pd + 0.0001) * sin(pdist * 88.0 - uTime * 9.0) * wakeField * 0.0024;
    }

    float splashRing = 0.0;
    if (uSplashAge >= 0.0 && uSplashAge < 2.2) {
      vec2 sd = vUv - uSplash;
      float aspect = uResolution.x / max(uResolution.y, 1.0);
      float sdist = length(vec2(sd.x * aspect, sd.y));
      float r = uSplashAge * 0.22;
      splashRing = exp(-pow((sdist - r) / 0.025, 2.0)) * exp(-uSplashAge * 1.9) * waterMask;
      wakeOffset += normalize(sd + 0.0001) * sin((sdist - r) * 140.0) * splashRing * 0.0030;
    }

    vec2 waterUv = clamp(baseIuv + vec2(rx, ry) * rippleAmp + wakeOffset, 0.002, 0.998);
    vec3 darkCol = texture2D(uDark, waterUv).rgb;
    vec3 glowCol = texture2D(uGlow, waterUv).rgb;

    float darkLum = dot(darkCol, vec3(0.2126, 0.7152, 0.0722));
    float blueExcess = clamp(
      (glowCol.b - darkCol.b) * 1.65 + (glowCol.g - darkCol.g) * 0.70 - max(0.0, glowCol.r - darkCol.r) * 0.65,
      0.0, 1.0
    );
    float foamKey = smoothstep(0.08, 0.34, darkLum + blueExcess * 0.55) * waterMask;
    float n1 = fbm(baseIuv * vec2(8.0, 11.5) + vec2(-uTime * 0.07, uTime * 0.03));
    float n2 = fbm(baseIuv * vec2(20.0, 24.0) + vec2(uTime * 0.11, -uTime * 0.05));
    float organic = (n1 - 0.5) * 0.16 + (n2 - 0.5) * 0.07;

    // Sky/cliff tone shifts smoothly with zero hard wipe seam
    float skyToneMix = smoothstep(0.05, 0.86, p);
    vec3 baseScene = mix(darkCol, glowCol, skyToneMix * (1.0 - waterMask * 0.85));
    vec3 waterBase = mix(darkCol, glowCol, skyToneMix * 0.30);

    float distWave = abs(baseIuv.y - mainWaveY(baseIuv.x));
    float reveal = 0.0;
    float edgeSpark = 0.0;

    if (uMode == 0) {
      // Mode 0: Foam-Luminance Crossfade (all breaking wave foam ignites first simultaneously!)
      float foamThreshold = (1.0 - foamKey) * 0.62 + organic * 0.55;
      float front = mix(-0.12, 1.08, smoothstep(0.02, 0.84, p));
      reveal = smoothstep(foamThreshold - 0.14, foamThreshold + 0.14, front);
      edgeSpark = exp(-pow((front - foamThreshold) / 0.08, 2.0)) * foamKey * smoothstep(0.03, 0.12, p) * (1.0 - smoothstep(0.80, 0.96, p));
    } else if (uMode == 1) {
      // Mode 1: Cliff-to-Horizon Wave Wipe (sweeps left from cliff surf along breaking line)
      float distCliff = clamp((0.895 - baseIuv.x) / 0.895, 0.0, 1.0);
      float offWave = clamp((distWave - 0.032) * 1.8, 0.0, 0.42);
      float arrival = distCliff * 0.70 + offWave + organic;
      float front = mix(-0.08, 1.12, smoothstep(0.02, 0.78, p));
      reveal = smoothstep(arrival - 0.06, arrival + 0.07, front);
      edgeSpark = exp(-pow((front - arrival) / 0.055, 2.0)) * (blueExcess + foamKey * 0.5) * smoothstep(0.02, 0.10, p) * (1.0 - smoothstep(0.75, 0.92, p));
    } else if (uMode == 2) {
      // Mode 2: Crest-First Surge (main wave centerline flashes first, then spreads into troughs)
      float arrival = clamp(distWave * 2.1, 0.0, 0.85) + organic * 0.6;
      float front = mix(-0.08, 1.05, smoothstep(0.02, 0.82, p));
      reveal = smoothstep(arrival - 0.07, arrival + 0.09, front);
      edgeSpark = exp(-pow((front - arrival) / 0.05, 2.0)) * (foamKey * 0.8 + blueExcess * 0.6) * smoothstep(0.03, 0.12, p) * (1.0 - smoothstep(0.78, 0.95, p));
    } else if (uMode == 3) {
      // Mode 3: Dual-Axis Tidal Bloom (expands radially from mid-wave outward)
      vec2 center = vec2(0.54, 0.58);
      float rDist = length((baseIuv - center) * vec2(1.0, 1.75)) + organic * 0.75;
      float front = mix(-0.06, 1.02, smoothstep(0.02, 0.84, p));
      reveal = smoothstep(rDist - 0.09, rDist + 0.09, front);
      edgeSpark = exp(-pow((front - rDist) / 0.06, 2.0)) * (blueExcess + foamKey * 0.45) * smoothstep(0.02, 0.12, p) * (1.0 - smoothstep(0.78, 0.95, p));
    } else {
      // Mode 4: Slow Optical Crossfade (pure cinema dissolve with gentle depth weighting)
      reveal = smoothstep(0.02, 0.88, p);
      edgeSpark = sin(reveal * 3.14159) * blueExcess * 0.18;
    }

    // Subtle idle breath at cliff surf pocket when p near 0 (invites scroll)
    float cliffPocket = exp(-dot((baseIuv - vec2(0.862, 0.538)) * vec2(11.0, 26.0), (baseIuv - vec2(0.862, 0.538)) * vec2(11.0, 26.0)));
    float idleBreath = (0.14 + 0.28 * pow(0.5 + 0.5 * sin(uTime * 1.4), 1.8)) * cliffPocket * (1.0 - smoothstep(0.02, 0.18, p));
    float effectiveReveal = clamp(max(reveal, idleBreath), 0.0, 1.0);

    vec3 finalWater = mix(waterBase, glowCol, effectiveReveal * waterMask);

    // Subtle shimmer breathing through awakened bioluminescence
    float shimmer = (0.5 + 0.5 * sin(baseIuv.x * 15.0 - uTime * 2.0 + n1 * 4.0)) * blueExcess * effectiveReveal;
    finalWater += vec3(0.02, 0.13, 0.22) * shimmer * (0.25 + 0.35 * smoothstep(0.25, 0.80, p));

    // Leading-edge sparkle reaction (suppressed smoothly for optical mode)
    float sparkle = pow(noise(baseIuv * vec2(210.0, 150.0) + vec2(uTime * 1.6, -uTime * 1.0)), 3.8);
    finalWater += vec3(0.22, 0.86, 1.0) * edgeSpark * (0.35 + sparkle * 1.35) * 0.52;

    // Subtle wet rock reflection at cliff base as surf illuminates
    float rockBounce = smoothstep(0.68, 0.84, baseIuv.x) * exp(-pow((baseIuv.y - 0.51) / 0.085, 2.0)) * (1.0 - waterMask);
    vec3 col = mix(baseScene, finalWater, waterMask);
    col = mix(col, glowCol, rockBounce * smoothstep(0.06, 0.38, p) * 0.85);

    // Interactive cursor/tap glow strictly on water surface
    float disturb = clamp(wakeField + splashRing * 1.1, 0.0, 1.0);
    if (disturb > 0.002) {
      float sn = pow(noise(baseIuv * vec2(200.0, 160.0) + vec2(uTime * 2.2, uTime * 1.3)), 3.0);
      col = mix(col, glowCol * 1.18, disturb * 0.52 * waterMask);
      col += vec3(0.18, 0.82, 1.0) * disturb * max(blueExcess, foamKey * 0.72 + 0.12) * (0.28 + sn * 1.05) * 0.42;
    }

    float dither = (hash(gl_FragCoord.xy + fract(uTime)) - 0.5) * 0.004;
    gl_FragColor = vec4(clamp(col + dither, 0.0, 1.0), 1.0);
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

function loadTexture(gl, url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
      resolve({ texture: tex, width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = () => reject(new Error(`Failed to load ${url}`));
    img.src = url;
  });
}

function smoothstep(e0, e1, x) {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

export function imageUvToScreenV2(ix, iy, state) {
  const viewW = Math.max(state.width, 1);
  const viewH = Math.max(state.height, 1);
  const viewAspect = viewW / viewH;
  const imgAspect = state.imgWidth / Math.max(state.imgHeight, 1);
  let scaleX = 1;
  let scaleY = 1;
  if (viewAspect > imgAspect) scaleY = imgAspect / viewAspect;
  else scaleX = viewAspect / imgAspect;

  const baseOffsetX = (1 - scaleX) * state.focusX;
  const baseOffsetY = (1 - scaleY) * 0.44;
  const zoom = 1 + state.opticalZoom * smoothstep(0, 0.92, state.progress);
  const cx = (ix - baseOffsetX) / scaleX;
  const cy = (iy - baseOffsetY) / scaleY;
  const sx = (cx - 0.56) * zoom + 0.56;
  const sy = (cy - 0.56) * zoom + 0.56;
  return { x: sx * viewW, y: sy * viewH };
}

export async function createV2Shader(canvas, { darkSrc, glowSrc }) {
  const gl = canvas.getContext('webgl', {
    alpha: false,
    antialias: true,
    powerPreference: 'high-performance'
  });
  if (!gl) throw new Error('WebGL unavailable');

  const program = gl.createProgram();
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERT));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(`Link error: ${gl.getProgramInfoLog(program)}`);
  }
  gl.useProgram(program);

  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(program, 'aPos');
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  const loc = {
    uDark: gl.getUniformLocation(program, 'uDark'),
    uGlow: gl.getUniformLocation(program, 'uGlow'),
    uResolution: gl.getUniformLocation(program, 'uResolution'),
    uImageSize: gl.getUniformLocation(program, 'uImageSize'),
    uProgress: gl.getUniformLocation(program, 'uProgress'),
    uTime: gl.getUniformLocation(program, 'uTime'),
    uReduced: gl.getUniformLocation(program, 'uReduced'),
    uFocusX: gl.getUniformLocation(program, 'uFocusX'),
    uMode: gl.getUniformLocation(program, 'uMode'),
    uRippleStrength: gl.getUniformLocation(program, 'uRippleStrength'),
    uOpticalZoom: gl.getUniformLocation(program, 'uOpticalZoom'),
    uPointer: gl.getUniformLocation(program, 'uPointer'),
    uPointerEnergy: gl.getUniformLocation(program, 'uPointerEnergy'),
    uSplash: gl.getUniformLocation(program, 'uSplash'),
    uSplashAge: gl.getUniformLocation(program, 'uSplashAge')
  };

  const [darkTex, glowTex] = await Promise.all([loadTexture(gl, darkSrc), loadTexture(gl, glowSrc)]);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, darkTex.texture);
  gl.uniform1i(loc.uDark, 0);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, glowTex.texture);
  gl.uniform1i(loc.uGlow, 1);

  const imgWidth = glowTex.width || 2560;
  const imgHeight = glowTex.height || 1440;
  gl.uniform2f(loc.uImageSize, imgWidth, imgHeight);

  let width = 1;
  let height = 1;
  let focusX = 0.5;

  function resize(rectW, rectH, isMobile) {
    width = Math.max(1, Math.round(rectW));
    height = Math.max(1, Math.round(rectH));
    const dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.6 : 2.0);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    const aspect = width / height;
    focusX = aspect < 0.85 ? 0.68 : aspect < 1.25 ? 0.58 : 0.50;
  }

  function render({
    progress,
    time,
    reduced,
    modeIndex,
    rippleStrength,
    opticalZoom,
    pointerX,
    pointerY,
    pointerEnergy,
    splashX,
    splashY,
    splashAge
  }) {
    gl.uniform2f(loc.uResolution, canvas.width, canvas.height);
    gl.uniform1f(loc.uProgress, progress);
    gl.uniform1f(loc.uTime, time);
    gl.uniform1f(loc.uReduced, reduced ? 1.0 : 0.0);
    gl.uniform1f(loc.uFocusX, focusX);
    gl.uniform1i(loc.uMode, modeIndex);
    gl.uniform1f(loc.uRippleStrength, rippleStrength);
    gl.uniform1f(loc.uOpticalZoom, opticalZoom);
    gl.uniform2f(loc.uPointer, pointerX, pointerY);
    gl.uniform1f(loc.uPointerEnergy, pointerEnergy);
    gl.uniform2f(loc.uSplash, splashX, splashY);
    gl.uniform1f(loc.uSplashAge, splashAge);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  return {
    resize,
    render,
    getState(progress, opticalZoom) {
      return { width, height, imgWidth, imgHeight, focusX, progress, opticalZoom };
    }
  };
}
