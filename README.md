# Noctiluca Labs — Hero Scroll Prototype

Zero-dependency bioluminescent ocean hero prototype built with your two approved 2K frames (`ocean-dark.jpg` and `ocean-glow.jpg`, both `2560 × 1440`).

## Run locally

```powershell
node server.mjs
```

Open `http://127.0.0.1:4280`.

To test on your phone over the same Wi-Fi:

```powershell
npm run start:lan
```

Then open the printed `Phone:` URL in your mobile browser.

## What's inside

- `assets/ocean-dark.jpg` — approved moonlit foam frame (`2560 × 1440`)
- `assets/ocean-glow.jpg` — approved Noctiluca v8 glow frame (`2560 × 1440`)
- `js/hero-shader.js` — WebGL GLSL dual-frame shader:
  - Horizon + cliff-silhouette mask (sky and cliff rock stay completely still)
  - Subtle water micro-swell below the horizon only
  - Idle cliff-surf bioluminescent flicker inviting the scroll
  - Organic noisy chain-reaction reveal sweeping from the cliff base along the breaking wave line (with leading-edge cyan foam sparkle)
  - Subtle cursor/touch water ripple distortion
  - 80–100% dive tilt transform dropping smoothly into the deep abyssal water seam
- `js/particles.js` — lightweight 2D Canvas plankton spark system:
  - Ambient sparks lifting off the breaking wave crests as the bloom builds
  - Interactive fading wake trailing pointer movement and taps on the water
  - Click/tap bioluminescent splash ring
  - Upward parallax drift sparks during the submerge transition
  - Calm/damped behind readable text; reduced density on mobile
- `js/main.js` — native scroll driver (no scroll hijacking, fully reversible), beat choreography, clickable depth scrubber rail, reduced-motion static fallback, and WebGL-failure CSS fallback
- `index.html` & `css/styles.css` — editorial dark-ocean hero + quiet placeholder handoff seams for `#problems`, `#work`, and `#contact` (ready to be replaced by the full 7-section underwater body next)

## Next after hero review

1. Verify motion feel on desktop and phone (if the water stills feel frozen, swap Layer 2 for a short looping sea video).
2. Generate separate **9:16 portrait frames** (cliff on right, headline space in upper sky) for native mobile framing.
3. Build the Noctiluca **cell motif** and the remaining 7 underwater sections (`Problems` → `Services` → `Work` → `Automation demo` → `Process` → `Why us` → `Reach out at dawn`).
