// Noctiluca Labs — Minimal 3D Camera & Matrix Math + Shared Wave Field Helpers
// Zero dependencies. Mirrors GLSL ocean wave math so 3D spray particles sit on live crests.

export function clamp(v, min = 0, max = 1) {
  return Math.max(min, Math.min(max, v));
}

export function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function normalize3(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

export function sub3(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function cross3(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0]
  ];
}

export function dot3(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function mat4Perspective(fovRad, aspect, near, far) {
  const f = 1 / Math.tan(fovRad * 0.5);
  const nf = 1 / (near - far);
  const out = new Float32Array(16);
  out[0] = f / Math.max(aspect, 0.01);
  out[5] = f;
  out[10] = (far + near) * nf;
  out[11] = -1;
  out[14] = 2 * far * near * nf;
  return out;
}

export function mat4LookAt(eye, target, up = [0, 1, 0]) {
  const z = normalize3(sub3(eye, target));
  const x = normalize3(cross3(up, z));
  const y = cross3(z, x);

  const out = new Float32Array(16);
  out[0] = x[0]; out[4] = x[1]; out[8] = x[2];  out[12] = -dot3(x, eye);
  out[1] = y[0]; out[5] = y[1]; out[9] = y[2];  out[13] = -dot3(y, eye);
  out[2] = z[0]; out[6] = z[1]; out[10] = z[2]; out[14] = -dot3(z, eye);
  out[3] = 0;    out[7] = 0;    out[11] = 0;    out[15] = 1;
  return out;
}

export function mat4Multiply(a, b) {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      out[c * 4 + r] =
        a[0 * 4 + r] * b[c * 4 + 0] +
        a[1 * 4 + r] * b[c * 4 + 1] +
        a[2 * 4 + r] * b[c * 4 + 2] +
        a[3 * 4 + r] * b[c * 4 + 3];
    }
  }
  return out;
}

export function projectWorldPoint(vp, wx, wy, wz, width, height) {
  const cx = vp[0] * wx + vp[4] * wy + vp[8] * wz + vp[12];
  const cy = vp[1] * wx + vp[5] * wy + vp[9] * wz + vp[13];
  const cw = vp[3] * wx + vp[7] * wy + vp[11] * wz + vp[15];
  if (cw <= 0.1) return null;
  const ndcX = cx / cw;
  const ndcY = cy / cw;
  return {
    x: (ndcX * 0.5 + 0.5) * width,
    y: (0.5 - ndcY * 0.5) * height,
    ndcX,
    ndcY,
    depth: cw
  };
}

export function intersectOceanPlane(cam, ndcX, ndcY, aspect, fovRad, planeY = 0) {
  const tanHalf = Math.tan(fovRad * 0.5);
  const rx = ndcX * aspect * tanHalf;
  const ry = ndcY * tanHalf;

  const dir = normalize3([
    cam.right[0] * rx + cam.up[0] * ry + cam.forward[0],
    cam.right[1] * rx + cam.up[1] * ry + cam.forward[1],
    cam.right[2] * rx + cam.up[2] * ry + cam.forward[2]
  ]);

  if (Math.abs(dir[1]) < 0.004) return null;
  const t = (planeY - cam.eye[1]) / dir[1];
  if (t <= 0 || t > 260) return null;
  return [
    cam.eye[0] + dir[0] * t,
    planeY,
    cam.eye[2] + dir[2] * t
  ];
}

// Sweeping coastal cliff shoreline curve matching the uploaded photo:
// Headland curves from far center-right (x≈24 at z=-120) down into lower-right foreground (x≈10 at z=+20)
export function cliffCoastX(z) {
  const t = clamp((z + 150) / 172, 0, 1);
  return 28.0 - 18.0 * Math.pow(t, 0.92) + Math.sin(z * 0.052) * 3.4 + Math.cos(z * 0.12) * 1.3;
}

// Diagonal wave-propagation coordinate:
// Positive direction moves from far left sea diagonally toward the right headland & viewer
export function surgeCoordinate(x, z) {
  return 0.68 * x + 0.73 * z;
}

// Scroll-driven luminous wave front:
// Starts far behind horizon at p=0 (pitch black night ocean),
// rolls gracefully across mid-bay around p=0.38, illuminates entire bay by p=0.68
export function getSurgeFront(progress) {
  return lerp(-124, 48, smoothstep(0.02, 0.68, progress));
}

// Gentler, wider-angled Gerstner swells (eliminates cloth-like parallel mounds!)
const GERSTNER_WAVES = [
  [0.68, 0.73, 0.16, 26.0, 1.00], // primary diagonal coastal breaker train
  [0.50, 0.86, 0.14, 17.5, 1.12], // offset secondary swell
  [0.84, 0.54, 0.11, 13.0, 1.24], // cross-wave interference breaking monotony
  [0.34, 0.94, 0.09, 8.8,  1.38]  // foreground rolling chop
];

export function sampleWaveHeight(x, z, time, progress) {
  let y = 0;
  let dx = 0;
  let dz = 0;
  let crest = 0;

  const shoreDist = Math.max(0, cliffCoastX(z) - x);
  const shoreDamp = smoothstep(0.5, 9.0, shoreDist);

  for (let i = 0; i < GERSTNER_WAVES.length; i++) {
    const [wx, wz, q, wl, spd] = GERSTNER_WAVES[i];
    const k = (Math.PI * 2) / wl;
    const c = Math.sqrt(9.8 / k) * spd * 0.74;
    const phase = k * (wx * x + wz * z - c * time);
    const a = (q / k) * 0.85 * (0.45 + 0.55 * shoreDamp);
    const sp = Math.sin(phase);
    const cp = Math.cos(phase);
    y += a * sp;
    dx += q * a * wx * cp;
    dz += q * a * wz * cp;
    if (i < 2 && sp > 0.42) crest += (sp - 0.42) * (i === 0 ? 1.0 : 0.65);
  }

  // Organic hero swell amplitude damped near rocky shore
  const s = surgeCoordinate(x, z);
  const front = getSurgeFront(progress);
  const waveOn = smoothstep(0.015, 0.10, progress) * (1 - smoothstep(0.76, 0.96, progress));
  const dist = s - front;
  const heroEnv = Math.exp(-((dist * dist) / (11.5 * 11.5))) * waveOn * shoreDamp;
  y += heroEnv * 1.05;

  return { x: x + dx, y, z: z + dz, crest, heroEnv };
}

// Wider, slightly higher cliff-top vantage matching the iconic coastal headland shot!
export function computeCamera(progress, time, parallaxX = 0, parallaxY = 0, isMobile = false) {
  const p = clamp(progress, 0, 1);
  const revealT = smoothstep(0.0, 0.72, p);
  const diveT = smoothstep(0.72, 0.96, p);

  const swayX = Math.sin(time * 0.22) * 0.48 + parallaxX * 1.6;
  const swayY = Math.cos(time * 0.18) * 0.24 - parallaxY * 0.9;

  // Higher & wider vantage so the full bay, diagonal breakers, wide frothy swash, and headland read cleanly
  const baseEye = isMobile ? [-32.0, 15.2, 42.0] : [-28.5, 13.4, 39.0];
  const baseTarget = isMobile ? [4.5, 1.2, -32.0] : [7.0, 1.0, -30.0];

  let eye = [
    lerp(baseEye[0], baseEye[0] + 4.8, revealT) + swayX,
    lerp(baseEye[1], baseEye[1] - 1.6, revealT) + swayY,
    lerp(baseEye[2], baseEye[2] - 5.2, revealT)
  ];
  let target = [
    lerp(baseTarget[0], baseTarget[0] - 1.5, revealT) + swayX * 0.2,
    lerp(baseTarget[1], baseTarget[1] - 0.3, revealT),
    lerp(baseTarget[2], baseTarget[2] - 3.0, revealT)
  ];

  // Beat 4 (72% -> 96%): plunge cleanly beneath the glowing ocean surface looking slightly upward
  if (diveT > 0.001) {
    const diveEase = diveT * diveT * (3 - 2 * diveT);
    eye = [
      lerp(eye[0], -16.0, diveEase),
      lerp(eye[1], -6.5, diveEase),
      lerp(eye[2], 12.0, diveEase)
    ];
    target = [
      lerp(target[0], -4.0, diveEase),
      lerp(target[1], 2.2, diveEase), // tilt slightly up toward rippling Snell's-window ceiling!
      lerp(target[2], -34.0, diveEase)
    ];
  }

  const forward = normalize3(sub3(target, eye));
  const right = normalize3(cross3(forward, [0, 1, 0]));
  const up = cross3(right, forward);

  return { eye, target, forward, right, up, diveT };
}
