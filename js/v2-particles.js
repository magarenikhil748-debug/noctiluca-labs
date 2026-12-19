// Noctiluca Labs — Live-Tunable Crest Plankton Spark Particle Layer (/v2)
// Supports dynamic density & glow multipliers from the live Tweak Panel.

import { imageUvToScreenV2 } from './v2-shader.js';

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function mainWaveY(x) {
  return 0.662 - 0.150 * x + Math.sin(x * 7.5) * 0.003;
}

export function createV2Particles(canvas, { isMobile }) {
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return null;

  let width = 1;
  let height = 1;
  const baseAmbient = isMobile ? 54 : 115;
  const maxWake = isMobile ? 48 : 110;
  const ambient = [];
  const wake = [];

  function resize(rectW, rectH) {
    width = Math.max(1, Math.round(rectW));
    height = Math.max(1, Math.round(rectH));
    const dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2.0);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function spawnCrest(progress, modeIndex) {
    let ix;
    let iy;
    const isIdle = progress < 0.05;

    if (isIdle) {
      ix = 0.835 + Math.random() * 0.058;
      iy = 0.525 + Math.random() * 0.028;
    } else if (Math.random() < 0.22 && progress > 0.35) {
      ix = Math.random() < 0.5 ? 0.60 + Math.random() * 0.20 : 0.03 + Math.random() * 0.20;
      iy = 0.79 + Math.random() * 0.06;
    } else {
      // Spread sparks according to transition direction
      if (modeIndex === 1) {
        const frontX = 0.895 - clamp((progress - 0.02) / 0.72, 0, 1) * 0.86;
        ix = frontX + Math.random() * (0.89 - frontX);
      } else if (modeIndex === 3) {
        const spread = 0.08 + clamp((progress - 0.02) / 0.72, 0, 1) * 0.44;
        ix = clamp(0.54 + (Math.random() - 0.5) * 2 * spread, 0.03, 0.89);
      } else {
        ix = 0.04 + Math.random() * 0.85;
      }
      iy = mainWaveY(ix) + (Math.random() - 0.52) * 0.036;
    }

    ambient.push({
      ix,
      iy,
      vx: (Math.random() - 0.56) * 0.008,
      vy: -(0.007 + Math.random() * 0.022),
      size: isIdle ? 0.8 + Math.random() * 1.1 : 0.85 + Math.random() * 1.75,
      life: 0,
      maxLife: 1.0 + Math.random() * 2.1,
      alpha: isIdle ? 0.30 + Math.random() * 0.30 : 0.42 + Math.random() * 0.48,
      phase: Math.random() * Math.PI * 2,
      bright: Math.random() > 0.70
    });
  }

  function addWake(nx, ny, speed = 1) {
    if (ny < 0.38) return; // keep upper sky copy clean
    const count = Math.min(isMobile ? 2 : 3, 1 + Math.floor(speed));
    for (let i = 0; i < count; i++) {
      if (wake.length >= maxWake) wake.shift();
      wake.push({
        x: nx + (Math.random() - 0.5) * 0.009,
        y: ny + (Math.random() - 0.5) * 0.009,
        vx: (Math.random() - 0.5) * 0.02,
        vy: (Math.random() - 0.65) * 0.018,
        size: 0.9 + Math.random() * 1.8,
        life: 0,
        maxLife: 0.65 + Math.random() * 0.95,
        alpha: 0.5 + Math.random() * 0.4
      });
    }
  }

  function triggerSplash(nx, ny) {
    const count = isMobile ? 16 : 26;
    for (let i = 0; i < count; i++) {
      if (wake.length >= maxWake) wake.shift();
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
      const vel = 0.022 + Math.random() * 0.08;
      wake.push({
        x: nx,
        y: ny,
        vx: Math.cos(ang) * vel,
        vy: Math.sin(ang) * vel * 0.6 - 0.01,
        size: 0.9 + Math.random() * 2.1,
        life: 0,
        maxLife: 0.75 + Math.random() * 1.1,
        alpha: 0.62 + Math.random() * 0.35
      });
    }
  }

  function drawSpark(x, y, size, alpha, bright, glowMul) {
    const a = clamp(alpha * glowMul, 0, 1);
    if (a <= 0.01) return;
    const halo = size * (bright ? 4.8 : 3.4);
    const g = ctx.createRadialGradient(x, y, 0, x, y, halo);
    if (bright) {
      g.addColorStop(0, `rgba(218, 250, 255, ${a})`);
      g.addColorStop(0.30, `rgba(70, 216, 255, ${a * 0.55})`);
      g.addColorStop(1, 'rgba(8, 108, 175, 0)');
    } else {
      g.addColorStop(0, `rgba(116, 228, 255, ${a * 0.92})`);
      g.addColorStop(0.36, `rgba(24, 172, 228, ${a * 0.36})`);
      g.addColorStop(1, 'rgba(8, 88, 145, 0)');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, halo, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = `rgba(236, 253, 255, ${Math.min(1, a * 1.1)})`;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(0.55, size * 0.5), 0, Math.PI * 2);
    ctx.fill();
  }

  function updateAndDraw({ dt, time, progress, projState, modeIndex, densityMul, glowMul, reduced }) {
    ctx.clearRect(0, 0, width, height);
    if (reduced || densityMul <= 0.02 || glowMul <= 0.02) return;

    const desired = Math.floor(
      baseAmbient * densityMul * (progress < 0.05 ? 0.12 : clamp(0.18 + progress * 0.95, 0.18, 1.0))
    );
    let budget = isMobile ? 3 : 5;
    while (ambient.length < desired && budget > 0) {
      spawnCrest(progress, modeIndex);
      budget--;
    }

    ctx.globalCompositeOperation = 'lighter';

    const nightFade = progress < 0.04 ? 0.35 : 1;
    for (let i = ambient.length - 1; i >= 0; i--) {
      const s = ambient[i];
      s.life += dt;
      if (s.life >= s.maxLife) {
        ambient.splice(i, 1);
        continue;
      }
      s.ix += s.vx * dt + Math.sin(time * 2.0 + s.phase) * 0.00022;
      s.iy += s.vy * dt;

      const t = s.life / s.maxLife;
      const env = Math.sin(t * Math.PI);
      const flick = 0.72 + 0.28 * Math.sin(time * 6.0 + s.phase);
      const pt = imageUvToScreenV2(s.ix, s.iy, projState);
      if (pt.x < -20 || pt.x > width + 20 || pt.y < -20 || pt.y > height + 20) continue;

      const guard = progress < 0.06 && s.ix < 0.78 ? 0 : nightFade;
      drawSpark(pt.x, pt.y, s.size, s.alpha * env * flick * guard, s.bright, glowMul);
    }

    for (let i = wake.length - 1; i >= 0; i--) {
      const w = wake[i];
      w.life += dt;
      if (w.life >= w.maxLife) {
        wake.splice(i, 1);
        continue;
      }
      const drag = Math.pow(0.18, dt);
      w.vx *= drag;
      w.vy *= drag;
      w.x += w.vx * dt;
      w.y += w.vy * dt - 0.008 * dt;
      const t = w.life / w.maxLife;
      drawSpark(w.x * width, w.y * height, w.size, w.alpha * (1 - t), t < 0.35, glowMul);
    }

    ctx.globalCompositeOperation = 'source-over';
  }

  return { resize, addWake, triggerSplash, updateAndDraw };
}
