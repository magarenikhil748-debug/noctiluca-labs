// Noctiluca Labs — Reusable Collapsible Live Tweak Drawer
// Shared identically between /v2 (live WebGL) and /compare (5-across studio).
// Persists per-variant edits to localStorage and exports clean JSON spec.

import {
  DISPLAY_FONTS,
  BODY_FONTS,
  PLACEMENT_OPTIONS,
  TRANSITION_OPTIONS,
  formatSpecExport
} from './hero-variants.js';

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k === 'html') node.innerHTML = v;
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
    else if (v !== null && v !== undefined) node.setAttribute(k, String(v));
  }
  for (const child of children) {
    if (child) node.appendChild(child);
  }
  return node;
}

const CLOSE_SVG = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9"/></svg>`;
const RESET_SVG = `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 8a5.5 5.5 0 1 0 1.6-3.9L2.5 5.8"/><path d="M2.5 2.5v3.3h3.3"/></svg>`;
const COPY_SVG = `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M10.5 5.5V3.5a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2"/></svg>`;

export function createTweakPanel({ mount, onChange, onReset, onClose, onSelectVariant, variants }) {
  let activeTab = 'copy';
  let current = variants[0];

  const drawer = el('aside', {
    class: 'tweak-drawer',
    'aria-label': 'Hero tweak controls',
    role: 'region'
  });

  const titleEl = el('h2', { class: 'tweak-title', text: 'Tweak hero' });
  const closeBtn = el('button', {
    type: 'button',
    class: 'tweak-icon-btn',
    'aria-label': 'Close tweak panel',
    html: CLOSE_SVG,
    onclick: () => onClose && onClose()
  });

  const header = el('div', { class: 'tweak-header' }, [
    el('div', { class: 'tweak-header-left' }, [titleEl]),
    closeBtn
  ]);

  // Variant selector pills (V1..V5)
  const switcher = el('div', { class: 'tweak-switcher', role: 'group', 'aria-label': 'Choose version' });
  const switcherBtns = variants.map((v) => {
    const b = el('button', {
      type: 'button',
      class: 'tweak-ver-btn',
      text: v.code,
      title: `${v.code}: ${v.name}`,
      onclick: () => onSelectVariant && onSelectVariant(v.id)
    });
    switcher.appendChild(b);
    return b;
  });

  // Tabs
  const tabs = [
    { id: 'copy', label: 'Copy' },
    { id: 'type', label: 'Type' },
    { id: 'place', label: 'Place' },
    { id: 'motion', label: 'Motion' }
  ];
  const tabBar = el('div', { class: 'tweak-tabs', role: 'tablist' });
  const tabBtns = tabs.map((t) => {
    const b = el('button', {
      type: 'button',
      class: 'tweak-tab',
      role: 'tab',
      text: t.label,
      onclick: () => {
        activeTab = t.id;
        syncTabs();
      }
    });
    tabBar.appendChild(b);
    return { id: t.id, node: b };
  });

  const body = el('div', { class: 'tweak-body' });

  // Helper builders for controls
  const fieldRefs = {};

  function makeTextField(key, label, multiline = false) {
    const input = multiline
      ? el('textarea', { class: 'tweak-input tweak-textarea', rows: 2 })
      : el('input', { type: 'text', class: 'tweak-input' });
    input.addEventListener('input', () => {
      const val = input.value;
      current = { ...current, [key]: val };
      onChange({ [key]: val });
    });
    fieldRefs[key] = (v) => { input.value = v[key] ?? ''; };
    return el('label', { class: 'tweak-field' }, [
      el('span', { class: 'tweak-label', text: label }),
      input
    ]);
  }

  function makeSelectField(key, label, options) {
    const sel = el('select', { class: 'tweak-select' });
    options.forEach((opt) => {
      sel.appendChild(el('option', { value: opt.id, text: opt.label }));
    });
    sel.addEventListener('change', () => {
      const val = sel.value;
      current = { ...current, [key]: val };
      onChange({ [key]: val });
    });
    fieldRefs[key] = (v) => { sel.value = v[key]; };
    return el('label', { class: 'tweak-field' }, [
      el('span', { class: 'tweak-label', text: label }),
      sel
    ]);
  }

  function makeRangeField(key, label, min, max, step, fmt = (x) => String(x)) {
    const valSpan = el('span', { class: 'tweak-val' });
    const range = el('input', {
      type: 'range',
      class: 'tweak-range',
      min,
      max,
      step
    });
    range.addEventListener('input', () => {
      const num = Number(range.value);
      valSpan.textContent = fmt(num);
      current = { ...current, [key]: num };
      onChange({ [key]: num });
    });
    fieldRefs[key] = (v) => {
      range.value = String(v[key]);
      valSpan.textContent = fmt(Number(v[key]));
    };
    return el('div', { class: 'tweak-field' }, [
      el('div', { class: 'tweak-row' }, [
        el('span', { class: 'tweak-label', text: label }),
        valSpan
      ]),
      range
    ]);
  }

  function makeToggleField(key, label) {
    const chk = el('input', { type: 'checkbox', class: 'tweak-check' });
    chk.addEventListener('change', () => {
      current = { ...current, [key]: chk.checked };
      onChange({ [key]: chk.checked });
    });
    fieldRefs[key] = (v) => { chk.checked = Boolean(v[key]); };
    return el('label', { class: 'tweak-toggle' }, [
      el('span', { class: 'tweak-label', text: label }),
      chk
    ]);
  }

  // Group panels
  const panelCopy = el('div', { class: 'tweak-group' }, [
    makeTextField('openingHeadline', 'Opening headline', true),
    makeTextField('openingSub', 'Opening subline'),
    makeTextField('payoffHeadline', 'Payoff headline (bloom)', true),
    makeTextField('payoffSub', 'Payoff subline', true),
    makeTextField('ctaPrimary', 'Primary button'),
    makeTextField('ctaSecondary', 'Secondary link')
  ]);

  const panelType = el('div', { class: 'tweak-group' }, [
    makeSelectField('displayFont', 'Display font', DISPLAY_FONTS),
    makeSelectField('bodyFont', 'Body font', BODY_FONTS),
    makeRangeField('displayWeight', 'Display weight', 300, 800, 100, (n) => `${n}`),
    makeRangeField('displayScale', 'Headline scale', 0.65, 1.45, 0.02, (n) => `${n.toFixed(2)}×`),
    makeRangeField('letterSpacing', 'Tracking', -0.04, 0.10, 0.005, (n) => `${n.toFixed(3)}em`),
    makeRangeField('lineHeight', 'Line height', 0.88, 1.32, 0.01, (n) => `${n.toFixed(2)}`),
    makeRangeField('maxWidthCh', 'Measure', 12, 34, 1, (n) => `${n}ch`),
    makeToggleField('uppercase', 'Uppercase display'),
    makeToggleField('italicAccent', 'Italicize final word')
  ]);

  const panelPlace = el('div', { class: 'tweak-group' }, [
    makeSelectField('placement', 'Anchor preset', PLACEMENT_OPTIONS),
    makeSelectField('align', 'Text alignment', [
      { id: 'left', label: 'Left' },
      { id: 'center', label: 'Center' },
      { id: 'right', label: 'Right' }
    ]),
    makeRangeField('offsetX', 'Horizontal nudge', -14, 14, 0.5, (n) => `${n > 0 ? '+' : ''}${n.toFixed(1)}vw`),
    makeRangeField('offsetY', 'Vertical nudge', -14, 14, 0.5, (n) => `${n > 0 ? '+' : ''}${n.toFixed(1)}vh`),
    makeRangeField('scrimStrength', 'Text scrim darkness', 0, 0.85, 0.02, (n) => `${Math.round(n * 100)}%`)
  ]);

  const panelMotion = el('div', { class: 'tweak-group' }, [
    makeSelectField('transition', 'Transition style', TRANSITION_OPTIONS),
    makeRangeField('rippleStrength', 'Water ripple', 0, 1.5, 0.05, (n) => `${n.toFixed(2)}`),
    makeRangeField('opticalZoom', 'Optical push-in', 0, 0.14, 0.005, (n) => `${(n * 100).toFixed(1)}%`),
    makeRangeField('particleDensity', 'Particle density', 0, 1.6, 0.05, (n) => `${Math.round(n * 100)}%`),
    makeRangeField('particleGlow', 'Particle glow', 0, 1.6, 0.05, (n) => `${Math.round(n * 100)}%`)
  ]);

  const panels = {
    copy: panelCopy,
    type: panelType,
    place: panelPlace,
    motion: panelMotion
  };
  Object.values(panels).forEach((p) => body.appendChild(p));

  const copyStatus = el('span', { class: 'tweak-status', role: 'status', 'aria-live': 'polite' });
  const resetBtn = el('button', {
    type: 'button',
    class: 'tweak-footer-btn',
    onclick: () => onReset && onReset()
  }, [
    el('span', { class: 'tweak-btn-ico', html: RESET_SVG }),
    el('span', { text: 'Reset' })
  ]);

  const exportBtn = el('button', {
    type: 'button',
    class: 'tweak-footer-btn tweak-footer-btn--primary',
    onclick: async () => {
      const json = formatSpecExport(current);
      try {
        await navigator.clipboard.writeText(json);
        copyStatus.textContent = 'Spec copied to clipboard';
      } catch {
        // Fallback textarea copy
        const ta = document.createElement('textarea');
        ta.value = json;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        copyStatus.textContent = 'Spec copied';
      }
      setTimeout(() => { copyStatus.textContent = ''; }, 2400);
    }
  }, [
    el('span', { class: 'tweak-btn-ico', html: COPY_SVG }),
    el('span', { text: 'Copy spec' })
  ]);

  const footer = el('div', { class: 'tweak-footer' }, [
    el('div', { class: 'tweak-footer-actions' }, [resetBtn, exportBtn]),
    copyStatus
  ]);

  drawer.appendChild(header);
  drawer.appendChild(switcher);
  drawer.appendChild(tabBar);
  drawer.appendChild(body);
  drawer.appendChild(footer);
  mount.appendChild(drawer);

  function syncTabs() {
    tabBtns.forEach(({ id, node }) => {
      const active = id === activeTab;
      node.classList.toggle('is-active', active);
      node.setAttribute('aria-selected', String(active));
    });
    Object.entries(panels).forEach(([id, node]) => {
      node.hidden = id !== activeTab;
    });
  }

  function syncVariant(variant) {
    current = variant;
    titleEl.textContent = `${variant.code} · ${variant.name}`;
    switcherBtns.forEach((b, i) => {
      b.classList.toggle('is-active', variants[i].id === variant.id);
    });
    Object.values(fieldRefs).forEach((fn) => fn(variant));
  }

  function setOpen(open) {
    drawer.classList.toggle('is-open', Boolean(open));
  }

  syncTabs();
  syncVariant(current);

  return { syncVariant, setOpen, node: drawer };
}
