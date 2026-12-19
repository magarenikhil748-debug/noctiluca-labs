// Noctiluca Labs — Five Distinct 3D Storytelling Camera Paths & Simple Typography Configs
// Uses the exact live 3D ocean scene while giving each story its own camera angle,
// movement flow, typeface, placement, and quiet human copy.

import { clamp, lerp, smoothstep, normalize3, sub3, cross3 } from './camera-math.js';

export const STORIES = [
  {
    id: 1,
    slug: 's1',
    name: 'Quiet Horizon',
    fontClass: 'story-font-gelasio',
    layoutClass: 'layout-horizon-left',
    fovDesktop: 46,
    fovMobile: 58,
    camera: {
      // High coastal glide easing gently forward toward the cliff bay
      startEye: [-28.5, 13.8, 39.5],
      midEye:   [-22.0, 11.2, 31.0],
      diveEye:  [-15.5, -5.8, 12.0],
      startTarget: [7.0, 1.0, -30.0],
      midTarget:   [4.5, 0.8, -32.0],
      diveTarget:  [-4.0, 2.0, -34.0],
      mobileEyeOffset: [-3.5, 2.2, 4.0]
    },
    scenes: [
      { text: 'A dark sea.', sub: 'Scroll gently.' },
      { text: 'Until something moves.', sub: '' },
      { text: 'Noctiluca Labs puts your business online and makes the routine work run itself.', sub: 'Branding, websites, CRMs, and quiet automation.' },
      { text: 'Let’s build yours.', sub: 'Write to us when you are ready.', linkText: 'Say hello' }
    ]
  },
  {
    id: 2,
    slug: 's2',
    name: 'Open Letter',
    fontClass: 'story-font-epilogue',
    layoutClass: 'layout-low-column',
    fovDesktop: 50,
    fovMobile: 62,
    camera: {
      // Low skimming horizon drift — camera rides close to the water crests looking obliquely right
      startEye: [-24.0, 5.4, 34.0],
      midEye:   [-14.5, 4.6, 20.5],
      diveEye:  [-10.5, -4.8, 6.0],
      startTarget: [4.5, 1.8, -26.0],
      midTarget:   [8.5, 1.4, -34.0],
      diveTarget:  [2.0, 1.8, -36.0],
      mobileEyeOffset: [-5.0, 2.6, 6.0]
    },
    scenes: [
      { text: 'Most businesses stay busy doing the same work by hand.', sub: '' },
      { text: 'Things get lighter when the system answers back.', sub: '' },
      { text: 'Websites, brand identity, CRMs, and automation.', sub: 'Built plainly, by the person you talk to.' },
      { text: 'Tell us what takes up your day.', sub: '', linkText: 'Write to us' }
    ]
  },
  {
    id: 3,
    slug: 's3',
    name: 'Wide Screen',
    fontClass: 'story-font-jost',
    layoutClass: 'layout-cinema-subtitle',
    fovDesktop: 44,
    fovMobile: 58,
    camera: {
      // Sweeping aerial pull-in dropping from high above the dark headland across the glowing breakers
      startEye: [-38.0, 22.0, 48.0],
      midEye:   [-18.0, 10.6, 26.0],
      diveEye:  [-13.0, -5.6, 9.0],
      startTarget: [6.0, -1.0, -28.0],
      midTarget:   [3.0, 0.8, -30.0],
      diveTarget:  [-2.0, 2.4, -34.0],
      mobileEyeOffset: [-4.0, 2.0, 5.0]
    },
    scenes: [
      { text: 'Every business begins in the quiet.', sub: '' },
      { text: 'Then one wave changes the view.', sub: '' },
      { text: 'We design the brand, the site, and the system behind it.', sub: '' },
      { text: 'Begin a conversation.', sub: '', linkText: 'Talk to us' }
    ]
  },
  {
    id: 4,
    slug: 's4',
    name: 'Monograph',
    fontClass: 'story-font-baskerville',
    layoutClass: 'layout-centered-calm',
    fovDesktop: 46,
    fovMobile: 58,
    camera: {
      // Still cliffside watch — nearly anchored contemplative viewpoint as the glowing tide arrives
      startEye: [-20.5, 11.4, 34.0],
      midEye:   [-19.2, 10.8, 31.8],
      diveEye:  [-14.0, -5.6, 12.5],
      startTarget: [9.5, 1.5, -24.0],
      midTarget:   [8.5, 1.2, -26.5],
      diveTarget:  [0.0, 2.2, -32.0],
      mobileEyeOffset: [-7.5, 3.0, 9.0]
    },
    scenes: [
      { text: 'Noctiluca Labs.', sub: 'Scroll to watch the tide arrive.' },
      { text: 'Work that speaks once, and keeps working.', sub: '' },
      { text: 'Branding, websites, and CRMs built with care.', sub: '' },
      { text: 'When you are ready.', sub: '', linkText: 'Say hello' }
    ]
  },
  {
    id: 5,
    slug: 's5',
    name: 'North Wind',
    fontClass: 'story-font-schibsted',
    layoutClass: 'layout-quiet-lower',
    fovDesktop: 48,
    fovMobile: 60,
    camera: {
      // Diagonal breaker chase — travels alongside the incoming glowing wave toward the cliff base
      startEye: [-42.0, 12.8, 22.0],
      midEye:   [-16.0, 8.6, 28.0],
      diveEye:  [-12.0, -5.8, 10.0],
      startTarget: [4.0, 1.0, -28.0],
      midTarget:   [6.5, 0.8, -24.0],
      diveTarget:  [0.0, 2.2, -34.0],
      mobileEyeOffset: [-2.0, 2.4, 8.0]
    },
    scenes: [
      { text: 'Your business should not wait on you.', sub: '' },
      { text: 'Let the replies, the bookings, and the follow-ups move on their own.', sub: '' },
      { text: 'Noctiluca Labs.', sub: 'Websites, branding, CRMs, and automation.' },
      { text: 'Start small.', sub: '', linkText: 'Talk to us' }
    ]
  }
];

export function computeStoryCamera(story, progress, time, parallaxX = 0, parallaxY = 0, isMobile = false) {
  const c = story.camera;
  const p = clamp(progress, 0, 1);
  const moveT = smoothstep(0.0, 0.72, p);
  const diveT = smoothstep(0.74, 0.98, p);

  const swayX = Math.sin(time * 0.21) * 0.38 + parallaxX * 1.1;
  const swayY = Math.cos(time * 0.17) * 0.20 - parallaxY * 0.6;
  const mob = isMobile ? c.mobileEyeOffset : [0, 0, 0];

  let eye = [
    lerp(c.startEye[0], c.midEye[0], moveT) + mob[0] + swayX,
    lerp(c.startEye[1], c.midEye[1], moveT) + mob[1] + swayY,
    lerp(c.startEye[2], c.midEye[2], moveT) + mob[2]
  ];
  let target = [
    lerp(c.startTarget[0], c.midTarget[0], moveT) + swayX * 0.2,
    lerp(c.startTarget[1], c.midTarget[1], moveT),
    lerp(c.startTarget[2], c.midTarget[2], moveT)
  ];

  if (diveT > 0.001) {
    const e = diveT * diveT * (3 - 2 * diveT);
    eye = [
      lerp(eye[0], c.diveEye[0], e),
      lerp(eye[1], c.diveEye[1], e),
      lerp(eye[2], c.diveEye[2], e)
    ];
    target = [
      lerp(target[0], c.diveTarget[0], e),
      lerp(target[1], c.diveTarget[1], e),
      lerp(target[2], c.diveTarget[2], e)
    ];
  }

  const forward = normalize3(sub3(target, eye));
  const right = normalize3(cross3(forward, [0, 1, 0]));
  const up = cross3(right, forward);

  return { eye, target, forward, right, up, diveT };
}
