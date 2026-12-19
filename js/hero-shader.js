// Noctiluca Labs — Dual-Frame Bioluminescent Ocean Reveal Shader
// Pure WebGL 1 (zero external dependencies). Designed to port cleanly to Three.js ShaderMaterial later.

const VERTEX_SHADER = `
  attribute vec2 aPosition;
  varying vec2 vUv;
  void main() {
    // vUv in [0,1] top-down (v=0 top of screen, v=1 bottom of screen)
    vUv = vec2(aPosition.x * 0.5 + 0.5, 0.5 - aPosition.y * 0.5);
    gl_Position = vec4(aPosition, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER = `
  precision highp float;

  varying vec2 vUv;

  uniform sampler2D uDark;
  uniform sampler2D uGlow;
  uniform vec2 uResolution;
  uniform vec2 uImageSize;
  uniform float uProgress;      // 0..1 hero scroll progress (smoothed)
  uniform float uTime;          // elapsed seconds
  uniform float uReduced;       // 1.0 if prefers-reduced-motion
  uniform float uFocusX;        // horizontal cover focal point (0.5 desktop, ~0.62 mobile)
  uniform vec2 uPointer;        // normalized screen uv (top-down), (-1,-1) if inactive
  uniform float uPointerEnergy; // 0..1 wake intensity
  uniform vec2 uSplash;         // normalized screen uv of last click/tap
  uniform float uSplashAge;     // seconds since splash

  // Compact hash + 2D value noise + fBM
  float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float amp = 0.5;
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += amp * noise(p);
      p = rot * p * 2.03 + vec2(17.1, 31.7);
      amp *= 0.5;
    }
    return v;
  }

  // Exact object-cover transform + camera dive transform matching JS helper
  vec2 screenToImageUv(vec2 suv, float diveT) {
    float viewAspect = uResolution.x / max(uResolution.y, 1.0);
    float imgAspect = uImageSize.x / max(uImageSize.y, 1.0);

    vec2 scale = vec2(1.0);
    if (viewAspect > imgAspect) {
      // Viewport wider than 16:9 -> crop top/bottom slightly
      scale.y = imgAspect / viewAspect;
    } else {
      // Viewport narrower than 16:9 -> crop left/right around focal X
      scale.x = viewAspect / imgAspect;
    }

    // Subtle cinematic breathing zoom during reveal, stronger forward tilt during dive
    float revealZoom = 1.0 + 0.032 * smoothstep(0.0, 0.78, uProgress);
    float diveZoom = 1.0 + 0.52 * diveT * diveT;
    float zoom = revealZoom * diveZoom;

    // During dive, pivot around lower-center glowing wave and tilt sky upward past top edge
    float pivotY = mix(0.54, 0.68, diveT);
    float panY = diveT * 0.24;
    vec2 centered = (suv - vec2(0.5, pivotY)) / zoom + vec2(0.5, pivotY + panY);

    // Slight gentle shift left as wave sweeps to feel like following the light
    float baseOffsetX = (1.0 - scale.x) * uFocusX;
    float baseOffsetY = (1.0 - scale.y) * 0.44;
    return centered * scale + vec2(baseOffsetX, baseOffsetY);
  }

  // Returns 0 above horizon / on cliff rock face, 1 on open ocean water
  float computeWaterMask(vec2 iuv) {
    // Horizon sits around y=0.398 across open ocean (left of cliff)
    // Cliff shoreline drops smoothly from (0.65, 0.452) -> (0.875, 0.526) -> (1.0, 0.564)
    float cliffBlend = smoothstep(0.625, 0.665, iuv.x);
    float cliffShoreY = 0.452 + clamp(iuv.x - 0.65, 0.0, 0.40) * 0.318;
    float waterTop = mix(0.398, cliffShoreY, cliffBlend);
    return smoothstep(waterTop + 0.002, waterTop + 0.028, iuv.y);
  }

  // Signed vertical distance from the main breaking wave curve in image UV
  float mainWaveY(float x) {
    // Matches v8 frame: (0.20, 0.632) -> (0.50, 0.587) -> (0.80, 0.542) -> (0.88, 0.530)
    return 0.662 - 0.150 * x + sin(x * 7.5) * 0.003;
  }

  void main() {
    float p = clamp(uProgress, 0.0, 1.0);

    // Static reduced-motion presentation: show approved glow frame cleanly
    if (uReduced > 0.5) {
      vec2 iuv = clamp(screenToImageUv(vUv, 0.0), 0.001, 0.999);
      vec3 col = texture2D(uGlow, iuv).rgb;
      float vig = 1.0 - smoothstep(0.55, 1.28, length((vUv - vec2(0.5, 0.48)) * vec2(1.05, 1.15)));
      col *= mix(0.84, 1.0, vig);
      gl_FragColor = vec4(col, 1.0);
      return;
    }

    float diveT = smoothstep(0.76, 1.0, p);
    vec2 baseIuv = screenToImageUv(vUv, diveT);

    // Clamp to avoid border smear during dive tilt
    vec2 sampleBase = clamp(baseIuv, 0.002, 0.998);
    float waterMask = computeWaterMask(sampleBase);

    // Depth factor across the ocean (0 at horizon, 1 at foreground near camera)
    float waterDepth = clamp((sampleBase.y - 0.40) / 0.60, 0.0, 1.0);

    // Layer 2: Subtle ocean swell distortion strictly BELOW horizon & OUTSIDE cliff rock
    float swellX = (
      sin(sampleBase.y * 56.0 - uTime * 1.10 + sampleBase.x * 9.5) * 0.00095 +
      sin(sampleBase.y * 105.0 + uTime * 1.75 - sampleBase.x * 16.0) * 0.00042
    );
    float swellY = (
      cos(sampleBase.x * 24.0 + uTime * 0.85 + sampleBase.y * 34.0) * 0.00072 +
      sin(sampleBase.y * 74.0 - uTime * 1.28) * 0.00038
    );

    // Slight gentle intensification of ripple near breaking wave line
    float distWave = abs(sampleBase.y - mainWaveY(sampleBase.x));
    float crestBand = exp(-distWave * distWave * 680.0);
    float swellAmp = waterMask * (0.35 + 0.65 * waterDepth + 0.45 * crestBand) * (1.0 - diveT * 0.25);

    // Interactive cursor/touch wake distortion on water
    float wakeField = 0.0;
    vec2 wakeOffset = vec2(0.0);
    if (uPointer.x >= 0.0 && uPointerEnergy > 0.001) {
      vec2 pd = vUv - uPointer;
      float aspect = uResolution.x / max(uResolution.y, 1.0);
      vec2 pda = vec2(pd.x * aspect, pd.y);
      float pdist = length(pda);
      wakeField = exp(-pdist * pdist * 95.0) * uPointerEnergy * waterMask;
      float rip = sin(pdist * 90.0 - uTime * 9.0) * wakeField * 0.0022;
      wakeOffset += normalize(pd + 0.0001) * rip;
    }

    // Tap / click expanding water ripple ring
    float splashRing = 0.0;
    if (uSplashAge >= 0.0 && uSplashAge < 2.2) {
      vec2 sd = vUv - uSplash;
      float aspect = uResolution.x / max(uResolution.y, 1.0);
      float sdist = length(vec2(sd.x * aspect, sd.y));
      float r = uSplashAge * 0.22;
      float ring = exp(-pow((sdist - r) / 0.026, 2.0));
      float decay = exp(-uSplashAge * 1.9);
      splashRing = ring * decay * waterMask;
      wakeOffset += normalize(sd + 0.0001) * sin((sdist - r) * 140.0) * splashRing * 0.0032;
    }

    vec2 waterIuv = clamp(sampleBase + vec2(swellX, swellY) * swellAmp + wakeOffset, 0.002, 0.998);

    // Sample sky/rock cleanly from locked baseIuv; sample ocean from animated waterIuv
    vec3 darkCol = texture2D(uDark, waterIuv).rgb;
    vec3 glowCol = texture2D(uGlow, waterIuv).rgb;

    // Extract actual bioluminescent blue/cyan excess from the paired frames
    float blueExcess = clamp(
      (glowCol.b - darkCol.b) * 1.65 + (glowCol.g - darkCol.g) * 0.72 - max(0.0, glowCol.r - darkCol.r) * 0.65,
      0.0, 1.0
    );
    float glowLum = dot(glowCol, vec3(0.2126, 0.7152, 0.0722));
    float darkLum = dot(darkCol, vec3(0.2126, 0.7152, 0.0722));
    float foamMask = smoothstep(0.09, 0.36, darkLum) * waterMask;

    // Smooth global atmospheric mood shift (sky & rock deepen seamlessly with NO harsh wipe edge!)
    float skyToneMix = smoothstep(0.06, 0.84, p);
    vec3 baseScene = mix(darkCol, glowCol, skyToneMix * (1.0 - waterMask * 0.85));
    vec3 waterBase = mix(darkCol, glowCol, skyToneMix * 0.32);

    // Organic multi-octave noise perturbing the spreading wave front
    float n1 = fbm(sampleBase * vec2(7.5, 11.0) + vec2(-uTime * 0.08, uTime * 0.04));
    float n2 = fbm(sampleBase * vec2(18.0, 26.0) + vec2(uTime * 0.14, -uTime * 0.05));
    float organicNoise = (n1 - 0.5) * 0.20 + (n2 - 0.5) * 0.08;

    // Distance along wave from the cliff surf base (0.885, 0.532)
    float distFromCliffX = clamp((0.895 - sampleBase.x) / 0.895, 0.0, 1.0);
    // Slight arc around the cliff cove and along the breaking wave corridor
    float dSurf = length((sampleBase - vec2(0.875, 0.536)) * vec2(1.0, 2.35));
    float offWavePenalty = clamp((distWave - 0.032) * 1.85, 0.0, 0.42);
    // Foreground waves ignite gently after the main crest begins crossing mid-frame
    float fgWaveBoost = smoothstep(0.70, 0.86, sampleBase.y) * 0.08;

    // Normalized arrival time (0 at cliff surf, ~0.68 at far left wave tip, ~0.88 in dark ocean)
    float arrival = mix(dSurf * 0.80, distFromCliffX * 0.66 + offWavePenalty - fgWaveBoost, smoothstep(0.08, 0.26, dSurf));
    arrival += organicNoise;

    // Map scroll progress 0..0.64 into sweep front -0.06..1.08 so p=0.40 crosses mid-ocean dramatically
    // Beat 1 (0..0.20): cliff base surf ignites
    // Beat 2 (0.20..0.60): wave races left across sea along breaking crest
    // Beat 3 (0.60..0.80): full bloom settles across foreground and left tail
    float front = mix(-0.08, 1.12, smoothstep(0.02, 0.64, p));
    float reveal = smoothstep(arrival - 0.055, arrival + 0.065, front);

    // Idle flicker at cliff surf base on load (invites scroll before p moves)
    float cliffPocket = exp(-dot((sampleBase - vec2(0.862, 0.538)) * vec2(11.0, 26.0), (sampleBase - vec2(0.862, 0.538)) * vec2(11.0, 26.0)));
    float covePocket = exp(-dot((sampleBase - vec2(0.790, 0.506)) * vec2(14.0, 30.0), (sampleBase - vec2(0.790, 0.506)) * vec2(14.0, 30.0)));
    float idleWave = 0.5 + 0.5 * sin(uTime * 1.45) * sin(uTime * 0.62 + 0.7);
    float idleBreath = (0.16 + 0.34 * pow(idleWave, 1.6)) * (cliffPocket + covePocket * 0.65);
    float idleFade = 1.0 - smoothstep(0.02, 0.16, p);
    float effectiveReveal = clamp(max(reveal, idleBreath * idleFade), 0.0, 1.0);

    // Combine base water with true bioluminescent glow from ocean-glow.jpg
    vec3 finalWater = mix(waterBase, glowCol, effectiveReveal * waterMask);

    // Traveling organic pulse along the active glowing wave (keeps the bloom feeling alive)
    float shimmerPhase = sampleBase.x * 16.0 - uTime * 2.1 + n1 * 4.0;
    float waveShimmer = (0.5 + 0.5 * sin(shimmerPhase)) * blueExcess * effectiveReveal;
    finalWater += vec3(0.02, 0.14, 0.24) * waveShimmer * (0.28 + 0.45 * smoothstep(0.25, 0.70, p));

    // Sharp leading-edge chain-reaction sparkle front as light races across the foam!
    float edgeBand = exp(-pow((front - arrival) / 0.052, 2.0)) * smoothstep(0.02, 0.10, p) * (1.0 - smoothstep(0.68, 0.80, p));
    float microSpark = pow(noise(sampleBase * vec2(260.0, 170.0) + vec2(uTime * 1.8, -uTime * 1.2)), 4.2);
    float frontIgnition = edgeBand * (blueExcess * 0.9 + foamMask * 0.55) * (0.35 + microSpark * 1.75);
    finalWater += vec3(0.24, 0.86, 1.0) * frontIgnition * 0.68;

    // Gentle blue wet-rock reflection along cliff base once surf lights up (matches v8 photo)
    float rockBounceZone = smoothstep(0.68, 0.84, sampleBase.x) *
                           exp(-pow((sampleBase.y - 0.51) / 0.085, 2.0)) *
                           (1.0 - waterMask);
    float surfAwake = smoothstep(0.03, 0.25, p) + idleBreath * idleFade * 0.45;
    vec3 finalCol = mix(baseScene, finalWater, waterMask);
    finalCol = mix(finalCol, glowCol, rockBounceZone * clamp(surfAwake, 0.0, 1.0) * 0.85);

    // Subtle pointer / tap bioluminescent water spark response (restricted to ocean foam & surface)
    float disturb = clamp(wakeField + splashRing * 1.15, 0.0, 1.0);
    if (disturb > 0.002) {
      float sparkNoise = pow(noise(sampleBase * vec2(220.0, 180.0) + vec2(uTime * 2.5, uTime * 1.4)), 3.2);
      float targetFoam = max(blueExcess * 0.95, foamMask * 0.72 + 0.14);
      finalCol = mix(finalCol, glowCol * 1.18, disturb * 0.55 * waterMask);
      finalCol += vec3(0.18, 0.80, 1.0) * disturb * targetFoam * (0.28 + sparkNoise * 1.15) * 0.45;
    }

    // Beat 4 (80% -> 100%): Submerge below the surface into abyssal Noctiluca blue-black
    if (diveT > 0.001) {
      // Soft luminous cyan crest crossing the lens right around mid-dive, then deep ocean blue
      vec3 abyss = vec3(0.008, 0.031, 0.071); // #020812
      vec3 subsurface = mix(vec3(0.015, 0.11, 0.20), abyss, smoothstep(0.28, 0.95, diveT));
      float waterlineFlash = exp(-pow((diveT - 0.46) / 0.22, 2.0)) * (0.14 + 0.28 * (1.0 - vUv.y)) * (0.5 + 0.5 * n2);
      float submersionMask = smoothstep(0.05, 0.94, diveT + (vUv.y - 0.5) * 0.24 + (n1 - 0.5) * 0.08);
      finalCol = mix(finalCol, subsurface, submersionMask * 0.96);
      finalCol += vec3(0.10, 0.58, 0.84) * waterlineFlash;
    }

    // Subtle filmic edge vignette (never crushes left sky headline contrast)
    float vig = 1.0 - smoothstep(0.62, 1.38, length((vUv - vec2(0.5, 0.48)) * vec2(1.0, 1.1)));
    finalCol *= mix(0.84, 1.0, vig);

    // Extremely fine anti-banding dither in deep blue-black shadows
    float dither = (hash(gl_FragCoord.xy + fract(uTime)) - 0.5) * 0.004;
    finalCol = clamp(finalCol + dither, 0.0, 1.0);

    gl_FragColor = vec4(finalCol, 1.0);
  }
`;

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(`Shader compile error: ${log}`);
  }
  return shader;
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
    img.onerror = () => reject(new Error(`Failed to load texture: ${url}`));
    img.src = url;
  });
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Shared projection helper so the particle layer spawns sparks EXACTLY on the
 * shader's transformed wave crest regardless of viewport ratio or dive zoom.
 */
export function imageUvToScreen(ix, iy, state) {
  const viewW = Math.max(state.width, 1);
  const viewH = Math.max(state.height, 1);
  const viewAspect = viewW / viewH;
  const imgAspect = state.imgWidth / Math.max(state.imgHeight, 1);

  let scaleX = 1;
  let scaleY = 1;
  if (viewAspect > imgAspect) {
    scaleY = imgAspect / viewAspect;
  } else {
    scaleX = viewAspect / imgAspect;
  }

  const focusX = state.focusX;
  const baseOffsetX = (1 - scaleX) * focusX;
  const baseOffsetY = (1 - scaleY) * 0.44;

  const p = state.progress;
  const diveT = smoothstep(0.76, 1.0, p);
  const revealZoom = 1 + 0.032 * smoothstep(0.0, 0.78, p);
  const diveZoom = 1 + 0.52 * diveT * diveT;
  const zoom = revealZoom * diveZoom;
  const pivotY = 0.54 + (0.68 - 0.54) * diveT;
  const panY = diveT * 0.24;

  const cx = (ix - baseOffsetX) / scaleX;
  const cy = (iy - baseOffsetY) / scaleY;
  const sx = (cx - 0.5) * zoom + 0.5;
  const sy = (cy - pivotY - panY) * zoom + pivotY;

  return { x: sx * viewW, y: sy * viewH, sx, sy };
}

export async function createHeroShader(canvas, { darkSrc, glowSrc, onReady }) {
  const gl = canvas.getContext('webgl', {
    alpha: false,
    antialias: true,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false
  });
  if (!gl) {
    throw new Error('WebGL unavailable');
  }

  const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);

  const program = gl.createProgram();
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(`Program link error: ${gl.getProgramInfoLog(program)}`);
  }
  gl.useProgram(program);

  // Fullscreen quad
  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
    gl.STATIC_DRAW
  );
  const aPosition = gl.getAttribLocation(program, 'aPosition');
  gl.enableVertexAttribArray(aPosition);
  gl.vertexAttribPointer(aPosition, 2, gl.FLOAT, false, 0, 0);

  const uniforms = {
    uDark: gl.getUniformLocation(program, 'uDark'),
    uGlow: gl.getUniformLocation(program, 'uGlow'),
    uResolution: gl.getUniformLocation(program, 'uResolution'),
    uImageSize: gl.getUniformLocation(program, 'uImageSize'),
    uProgress: gl.getUniformLocation(program, 'uProgress'),
    uTime: gl.getUniformLocation(program, 'uTime'),
    uReduced: gl.getUniformLocation(program, 'uReduced'),
    uFocusX: gl.getUniformLocation(program, 'uFocusX'),
    uPointer: gl.getUniformLocation(program, 'uPointer'),
    uPointerEnergy: gl.getUniformLocation(program, 'uPointerEnergy'),
    uSplash: gl.getUniformLocation(program, 'uSplash'),
    uSplashAge: gl.getUniformLocation(program, 'uSplashAge')
  };

  const [darkTex, glowTex] = await Promise.all([
    loadTexture(gl, darkSrc),
    loadTexture(gl, glowSrc)
  ]);

  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, darkTex.texture);
  gl.uniform1i(uniforms.uDark, 0);

  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, glowTex.texture);
  gl.uniform1i(uniforms.uGlow, 1);

  const imgWidth = glowTex.width || 2560;
  const imgHeight = glowTex.height || 1440;
  gl.uniform2f(uniforms.uImageSize, imgWidth, imgHeight);

  let width = 1;
  let height = 1;
  let dpr = 1;
  let focusX = 0.5;

  function resize(rectWidth, rectHeight, isMobile) {
    width = Math.max(1, Math.round(rectWidth));
    height = Math.max(1, Math.round(rectHeight));
    dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.6 : 2.0);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);

    // On narrow portrait screens, shift focal crop right to show BOTH glowing wave and cliff base
    const aspect = width / height;
    focusX = aspect < 0.85 ? 0.72 : aspect < 1.25 ? 0.60 : 0.50;
  }

  function render({ progress, time, reduced, pointerX, pointerY, pointerEnergy, splashX, splashY, splashAge }) {
    gl.uniform2f(uniforms.uResolution, canvas.width, canvas.height);
    gl.uniform1f(uniforms.uProgress, progress);
    gl.uniform1f(uniforms.uTime, time);
    gl.uniform1f(uniforms.uReduced, reduced ? 1.0 : 0.0);
    gl.uniform1f(uniforms.uFocusX, focusX);
    gl.uniform2f(uniforms.uPointer, pointerX, pointerY);
    gl.uniform1f(uniforms.uPointerEnergy, pointerEnergy);
    gl.uniform2f(uniforms.uSplash, splashX, splashY);
    gl.uniform1f(uniforms.uSplashAge, splashAge);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  if (onReady) onReady({ imgWidth, imgHeight });

  return {
    resize,
    render,
    getState(progress) {
      return { width, height, imgWidth, imgHeight, focusX, progress };
    }
  };
}
