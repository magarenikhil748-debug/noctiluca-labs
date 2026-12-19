// Noctiluca Labs — Five Distinct Hero Directions & Live Tweak State
// Single source of truth shared by /v2 (live WebGL) and /compare (5-across studio).
// Deliberately avoids training-data default fonts and decorative eyebrows/kickers.

export const STORAGE_KEY = 'noctiluca_hero_lab_tweaks_v1';

export const TRANSITION_OPTIONS = [
  { id: 'foam-luminance', index: 0, label: 'Foam-Luminance Crossfade', note: 'Every breaking crest ignites simultaneously across the sea.' },
  { id: 'cliff-wipe', index: 1, label: 'Cliff-to-Horizon Wave Wipe', note: 'Light catches the cliff surf first and sweeps left.' },
  { id: 'crest-surge', index: 2, label: 'Crest-First Surge', note: 'Bright wave ridge flashes along the center band, then fills troughs.' },
  { id: 'radial-bloom', index: 3, label: 'Dual-Axis Tidal Bloom', note: 'Glow expands outward from mid-ocean toward cliff and horizon.' },
  { id: 'optical-crossfade', index: 4, label: 'Slow Optical Crossfade', note: 'Cinema aperture dissolve with gentle forward focal push-in.' }
];

export const PLACEMENT_OPTIONS = [
  { id: 'horizon-center', label: 'Centered Horizon' },
  { id: 'upper-left', label: 'Upper-Left Masthead' },
  { id: 'lower-left', label: 'Lower-Left Shoreline' },
  { id: 'split-asymmetric', label: 'Split Asymmetric' },
  { id: 'upper-center-spine', label: 'Offset Upper-Center' }
];

export const DISPLAY_FONTS = [
  { id: 'Tenor Sans', label: 'Tenor Sans', css: `'Tenor Sans', 'Segoe UI', system-ui, sans-serif`, defaultWeight: 400 },
  { id: 'Bodoni Moda', label: 'Bodoni Moda', css: `'Bodoni Moda', Georgia, 'Times New Roman', serif`, defaultWeight: 400 },
  { id: 'Big Shoulders Display', label: 'Big Shoulders Display', css: `'Big Shoulders Display', 'Arial Narrow', sans-serif`, defaultWeight: 700 },
  { id: 'Unbounded', label: 'Unbounded', css: `'Unbounded', 'Segoe UI', system-ui, sans-serif`, defaultWeight: 300 },
  { id: 'Baskervville', label: 'Baskervville', css: `'Baskervville', Georgia, serif`, defaultWeight: 400 }
];

export const BODY_FONTS = [
  { id: 'Golos Text', label: 'Golos Text', css: `'Golos Text', 'Segoe UI', system-ui, sans-serif` },
  { id: 'Hanken Grotesk', label: 'Hanken Grotesk', css: `'Hanken Grotesk', 'Segoe UI', system-ui, sans-serif` },
  { id: 'Source Sans 3', label: 'Source Sans 3', css: `'Source Sans 3', 'Segoe UI', system-ui, sans-serif` },
  { id: 'Albert Sans', label: 'Albert Sans', css: `'Albert Sans', 'Segoe UI', system-ui, sans-serif` },
  { id: 'Manrope', label: 'Manrope', css: `'Manrope', 'Segoe UI', system-ui, sans-serif` }
];

export const DEFAULT_VARIANTS = [
  {
    id: 1,
    code: 'V1',
    name: 'Tidal Horizon',
    summary: 'Calm coastal expedition',
    vocabAngle: 'Quiet Expedition',
    displayFont: 'Tenor Sans',
    bodyFont: 'Golos Text',
    displayWeight: 400,
    uppercase: false,
    italicAccent: false,
    displayScale: 1.0,       // multiplier around clamp base
    letterSpacing: -0.015,   // em
    lineHeight: 1.06,
    maxWidthCh: 22,
    placement: 'horizon-center',
    align: 'center',
    offsetX: 0,              // vw fine tweak (-12..12)
    offsetY: 0,              // vh fine tweak (-12..12)
    transition: 'foam-luminance',
    rippleStrength: 0.72,    // 0..1.5
    particleDensity: 0.85,   // 0..1.6
    particleGlow: 0.90,      // 0..1.6
    scrimStrength: 0.42,     // 0..0.9
    opticalZoom: 0.06,       // 0..0.14
    openingHeadline: 'A quiet sea, until it moves.',
    openingSub: 'Scroll slowly to wake the tide.',
    payoffHeadline: 'Your business, online and running on its own.',
    payoffSub: 'Branding, websites, CRMs, and automations built to carry the routine work.',
    ctaPrimary: 'Start a conversation',
    ctaSecondary: 'See our work'
  },
  {
    id: 2,
    code: 'V2',
    name: 'Basalt Editorial',
    summary: 'Sharp modern high-contrast serif',
    vocabAngle: 'Direct Founder Outcome',
    displayFont: 'Bodoni Moda',
    bodyFont: 'Hanken Grotesk',
    displayWeight: 400,
    uppercase: false,
    italicAccent: true,
    displayScale: 1.02,
    letterSpacing: -0.025,
    lineHeight: 1.03,
    maxWidthCh: 18,
    placement: 'upper-left',
    align: 'left',
    offsetX: 0,
    offsetY: 0,
    transition: 'cliff-wipe',
    rippleStrength: 0.85,
    particleDensity: 1.0,
    particleGlow: 0.95,
    scrimStrength: 0.48,
    opticalZoom: 0.04,
    openingHeadline: 'Still water hides what’s possible.',
    openingSub: 'Move over the surf or scroll to light the coast.',
    payoffHeadline: 'Be found. Stay organised. Run without chasing.',
    payoffSub: 'Digital systems for businesses that would rather serve customers than chase follow-ups.',
    ctaPrimary: 'Book a free call',
    ctaSecondary: 'See our work'
  },
  {
    id: 3,
    code: 'V3',
    name: 'Coastal Monolith',
    summary: 'Condensed architectural uppercase',
    vocabAngle: 'Bold Conviction',
    displayFont: 'Big Shoulders Display',
    bodyFont: 'Source Sans 3',
    displayWeight: 700,
    uppercase: true,
    italicAccent: false,
    displayScale: 0.94,
    letterSpacing: 0.01,
    lineHeight: 0.94,
    maxWidthCh: 20,
    placement: 'lower-left',
    align: 'left',
    offsetX: 0,
    offsetY: 0,
    transition: 'crest-surge',
    rippleStrength: 1.05,
    particleDensity: 1.15,
    particleGlow: 1.1,
    scrimStrength: 0.56,
    opticalZoom: 0.075,
    openingHeadline: 'Stop chasing. Start running.',
    openingSub: 'Watch the tide take over.',
    payoffHeadline: 'Built to work while you sleep.',
    payoffSub: 'Brand identity, fast websites, connected CRMs, and quiet automation.',
    ctaPrimary: 'Tell us what’s manual',
    ctaSecondary: 'See our work'
  },
  {
    id: 4,
    code: 'V4',
    name: 'Chartroom Minimal',
    summary: 'Wide light extended sans, split frame',
    vocabAngle: 'Systems & Clarity',
    displayFont: 'Unbounded',
    bodyFont: 'Albert Sans',
    displayWeight: 300,
    uppercase: false,
    italicAccent: false,
    displayScale: 0.78,
    letterSpacing: -0.025,
    lineHeight: 1.12,
    maxWidthCh: 20,
    placement: 'split-asymmetric',
    align: 'left',
    offsetX: 0,
    offsetY: 0,
    transition: 'radial-bloom',
    rippleStrength: 0.65,
    particleDensity: 0.75,
    particleGlow: 0.85,
    scrimStrength: 0.44,
    opticalZoom: 0.05,
    openingHeadline: 'Every enquiry, answered automatically.',
    openingSub: 'Scroll to connect the surface.',
    payoffHeadline: 'One connected system behind your business.',
    payoffSub: 'We turn scattered chats, paper lists, and manual reminders into a calm online presence.',
    ctaPrimary: 'See what we build',
    ctaSecondary: 'Book a free call'
  },
  {
    id: 5,
    code: 'V5',
    name: 'Atelier Tide',
    summary: 'Classical literary serif, poetic calm',
    vocabAngle: 'Warm Human Craft',
    displayFont: 'Baskervville',
    bodyFont: 'Manrope',
    displayWeight: 400,
    uppercase: false,
    italicAccent: true,
    displayScale: 1.04,
    letterSpacing: -0.01,
    lineHeight: 1.08,
    maxWidthCh: 19,
    placement: 'upper-center-spine',
    align: 'left',
    offsetX: 0,
    offsetY: 0,
    transition: 'optical-crossfade',
    rippleStrength: 0.50,
    particleDensity: 0.65,
    particleGlow: 0.80,
    scrimStrength: 0.40,
    opticalZoom: 0.085,
    openingHeadline: 'Ordinary by night. Unmistakable in motion.',
    openingSub: 'Scroll into the crossing.',
    payoffHeadline: 'A calm digital home that earns trust on arrival.',
    payoffSub: 'Websites, branding, and CRMs shaped directly with the person building them.',
    ctaPrimary: 'Talk to the builder',
    ctaSecondary: 'See our work'
  }
];

export function getFontCss(list, id) {
  const match = list.find((f) => f.id === id);
  return match ? match.css : list[0].css;
}

export function getTransitionIndex(id) {
  const match = TRANSITION_OPTIONS.find((t) => t.id === id);
  return match ? match.index : 0;
}

export function getTransitionLabel(id) {
  const match = TRANSITION_OPTIONS.find((t) => t.id === id);
  return match ? match.label : id;
}

export function getPlacementLabel(id) {
  const match = PLACEMENT_OPTIONS.find((p) => p.id === id);
  return match ? match.label : id;
}

export function readAllStoredTweaks() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function loadVariantState(id) {
  const base = DEFAULT_VARIANTS.find((v) => v.id === Number(id)) || DEFAULT_VARIANTS[0];
  const stored = readAllStoredTweaks()[String(base.id)] || {};
  return { ...base, ...stored, id: base.id, code: base.code, name: base.name };
}

export function loadAllVariants() {
  const stored = readAllStoredTweaks();
  return DEFAULT_VARIANTS.map((base) => ({
    ...base,
    ...(stored[String(base.id)] || {}),
    id: base.id,
    code: base.code,
    name: base.name
  }));
}

export function saveVariantState(id, patch) {
  const all = readAllStoredTweaks();
  const key = String(id);
  all[key] = { ...(all[key] || {}), ...patch };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch {
    // ignore quota/private-mode storage failure
  }
  return loadVariantState(id);
}

export function resetVariantState(id) {
  const all = readAllStoredTweaks();
  delete all[String(id)];
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch {
    // ignore
  }
  return loadVariantState(id);
}

export function formatSpecExport(variant) {
  const payload = {
    variant: `${variant.code} — ${variant.name}`,
    vocabularyAngle: variant.vocabAngle,
    typography: {
      displayFont: variant.displayFont,
      bodyFont: variant.bodyFont,
      weight: variant.displayWeight,
      uppercase: variant.uppercase,
      italicLastWord: variant.italicAccent,
      displayScale: Number(variant.displayScale),
      letterSpacingEm: Number(variant.letterSpacing),
      lineHeight: Number(variant.lineHeight),
      maxWidthCh: Number(variant.maxWidthCh)
    },
    placement: {
      preset: variant.placement,
      align: variant.align,
      offsetXvw: Number(variant.offsetX),
      offsetYvh: Number(variant.offsetY)
    },
    motionAndWater: {
      transition: variant.transition,
      rippleStrength: Number(variant.rippleStrength),
      particleDensity: Number(variant.particleDensity),
      particleGlow: Number(variant.particleGlow),
      scrimStrength: Number(variant.scrimStrength),
      opticalZoom: Number(variant.opticalZoom)
    },
    copy: {
      openingHeadline: variant.openingHeadline,
      openingSub: variant.openingSub,
      payoffHeadline: variant.payoffHeadline,
      payoffSub: variant.payoffSub,
      ctaPrimary: variant.ctaPrimary,
      ctaSecondary: variant.ctaSecondary
    }
  };
  return JSON.stringify(payload, null, 2);
}

// Optionally italicize the final word cleanly when italicAccent is enabled
export function renderAccentHeadline(el, text, italicLastWord) {
  el.textContent = '';
  const clean = String(text || '').trim();
  if (!clean) return;
  if (!italicLastWord) {
    el.textContent = clean;
    return;
  }
  const parts = clean.split(/\s+/);
  if (parts.length < 2) {
    el.textContent = clean;
    return;
  }
  const last = parts.pop();
  el.appendChild(document.createTextNode(parts.join(' ') + ' '));
  const em = document.createElement('em');
  em.className = 'hero-em';
  em.textContent = last;
  el.appendChild(em);
}
