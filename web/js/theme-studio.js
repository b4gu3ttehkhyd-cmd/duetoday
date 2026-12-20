import { el, icon } from './dom.js?v=86';
import { notifyLiquidGlassLayout, setLiquidGlassPalette } from './liquid-glass-nav.js?v=120';

const STORAGE_KEY = 'duetoday_color_studio_v1';
const COLLAPSE_STORAGE_KEY = 'duetoday_color_studio_collapsed_v2';

function loadStudioCollapsed() {
  try {
    return localStorage.getItem(COLLAPSE_STORAGE_KEY) !== '0';
  } catch (_) {
    return true;
  }
}

function saveStudioCollapsed(collapsed) {
  try {
    localStorage.setItem(COLLAPSE_STORAGE_KEY, collapsed ? '1' : '0');
  } catch (_) {
    // Ignore storage quota errors
  }
}

export const DEFAULT_THEME_PALETTE = {
  presetId: 'obsidian_white',
  bgHex: '#030305',
  accentHex: '#FFFFFF',
  secondaryHex: '#D4D4DF',
  tintHex: '#FFFFFF',
  tintDensity: 0
};

export const THEME_PRESETS = [
  {
    id: 'obsidian_white',
    name: 'Obsidian & White',
    bgHex: '#030305',
    accentHex: '#FFFFFF',
    secondaryHex: '#D4D4DF',
    tintHex: '#FFFFFF',
    tintDensity: 0
  },
  {
    id: 'midnight_ice',
    name: 'Midnight Ice',
    bgHex: '#050914',
    accentHex: '#7CC4FF',
    secondaryHex: '#AEE0FF',
    tintHex: '#7CC4FF',
    tintDensity: 0.24
  },
  {
    id: 'emerald_glass',
    name: 'Emerald Glass',
    bgHex: '#040D0B',
    accentHex: '#6AD4B5',
    secondaryHex: '#A5F0DA',
    tintHex: '#6AD4B5',
    tintDensity: 0.24
  },
  {
    id: 'violet_prism',
    name: 'Violet Prism',
    bgHex: '#0B0614',
    accentHex: '#C49BFF',
    secondaryHex: '#E2CCFF',
    tintHex: '#C49BFF',
    tintDensity: 0.26
  },
  {
    id: 'amber_noir',
    name: 'Amber Noir',
    bgHex: '#0C0A05',
    accentHex: '#F5C76B',
    secondaryHex: '#FFE2A8',
    tintHex: '#F5C76B',
    tintDensity: 0.22
  },
  {
    id: 'rose_obsidian',
    name: 'Rose Obsidian',
    bgHex: '#10060B',
    accentHex: '#FF8FB1',
    secondaryHex: '#FFC2D4',
    tintHex: '#FF8FB1',
    tintDensity: 0.26
  },
  {
    id: 'cyber_cyan',
    name: 'Cyber Cyan',
    bgHex: '#030B10',
    accentHex: '#5CE5F5',
    secondaryHex: '#A6F4FC',
    tintHex: '#5CE5F5',
    tintDensity: 0.24
  },
  {
    id: 'crimson_glass',
    name: 'Crimson Glass',
    bgHex: '#0E0407',
    accentHex: '#FF5470',
    secondaryHex: '#FF9EB0',
    tintHex: '#FF5470',
    tintDensity: 0.24
  },
  {
    id: 'crystal_light',
    name: 'Crystal Light',
    bgHex: '#F2F2F6',
    accentHex: '#111116',
    secondaryHex: '#3A3A46',
    tintHex: '#FFFFFF',
    tintDensity: 0
  },
  {
    id: 'paper_indigo',
    name: 'Paper Indigo',
    bgHex: '#F6F4EE',
    accentHex: '#3B5BDB',
    secondaryHex: '#6B85EE',
    tintHex: '#3B5BDB',
    tintDensity: 0.14
  }
];

const ACCENT_SWATCHES = [
  { name: 'Crystal White', hex: '#FFFFFF' },
  { name: 'Ice Blue', hex: '#7CC4FF' },
  { name: 'Emerald Mint', hex: '#6AD4B5' },
  { name: 'Violet Aura', hex: '#C49BFF' },
  { name: 'Amber Gold', hex: '#F5C76B' },
  { name: 'Rose Quartz', hex: '#FF8FB1' },
  { name: 'Cyber Cyan', hex: '#5CE5F5' },
  { name: 'Sunset Coral', hex: '#FF8F6B' },
  { name: 'Crimson', hex: '#FF5470' },
  { name: 'Electric Lime', hex: '#B8F26B' },
  { name: 'Cobalt', hex: '#4C7BFF' },
  { name: 'Obsidian Ink', hex: '#111116' }
];

const BG_SWATCHES = [
  { name: 'Obsidian', hex: '#030305' },
  { name: 'Pure OLED', hex: '#000000' },
  { name: 'Midnight Navy', hex: '#050914' },
  { name: 'Deep Emerald', hex: '#040D0B' },
  { name: 'Velvet Plum', hex: '#0B0614' },
  { name: 'Espresso Noir', hex: '#0E0906' },
  { name: 'Carbon Slate', hex: '#101218' },
  { name: 'Crimson Dark', hex: '#0E0407' },
  { name: 'Frosted Light', hex: '#F2F2F6' },
  { name: 'Warm Paper', hex: '#F6F4EE' }
];

const TINT_SWATCHES = [
  { name: 'Crystal Clear', hex: '#FFFFFF' },
  { name: 'Ice Blue', hex: '#7CC4FF' },
  { name: 'Mint Aura', hex: '#6AD4B5' },
  { name: 'Violet Glow', hex: '#C49BFF' },
  { name: 'Gold Shimmer', hex: '#F5C76B' },
  { name: 'Rose Mist', hex: '#FF8FB1' },
  { name: 'Aqua Prism', hex: '#5CE5F5' },
  { name: 'Coral Glow', hex: '#FF8F6B' },
  { name: 'Ruby Tint', hex: '#FF5470' },
  { name: 'Lime Haze', hex: '#B8F26B' }
];

function normalizeHex(hex, fallback) {
  const cleaned = String(hex || '').trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned.toUpperCase()}`;
  }
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    return `#${cleaned.split('').map((c) => c + c).join('').toUpperCase()}`;
  }
  return fallback;
}

function hexToRgb(hex) {
  const clean = normalizeHex(hex, '#FFFFFF').slice(1);
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(r, g, b) {
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${[clamp(r), clamp(g), clamp(b)]
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()}`;
}

function mixHex(hexA, hexB, weightB) {
  const [r1, g1, b1] = hexToRgb(hexA);
  const [r2, g2, b2] = hexToRgb(hexB);
  const w = Math.max(0, Math.min(1, weightB));
  return rgbToHex(r1 + (r2 - r1) * w, g1 + (g2 - g1) * w, b1 + (b2 - b1) * w);
}

function relativeLuminance(hex) {
  const toLinear = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const [r, g, b] = hexToRgb(hex);
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function contrastInk(hex) {
  return relativeLuminance(hex) > 0.44 ? '#0E0E12' : '#FFFFFF';
}

function hexRgba(hex, alpha) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function isLightBackground(bgHex) {
  return relativeLuminance(bgHex) > 0.45;
}

export function isDefaultMonochromePalette(palette) {
  if (!palette) return true;
  return (
    normalizeHex(palette.bgHex, DEFAULT_THEME_PALETTE.bgHex) === DEFAULT_THEME_PALETTE.bgHex &&
    normalizeHex(palette.accentHex, DEFAULT_THEME_PALETTE.accentHex) === DEFAULT_THEME_PALETTE.accentHex &&
    normalizeHex(palette.secondaryHex, DEFAULT_THEME_PALETTE.secondaryHex) === DEFAULT_THEME_PALETTE.secondaryHex &&
    normalizeHex(palette.tintHex, DEFAULT_THEME_PALETTE.tintHex) === DEFAULT_THEME_PALETTE.tintHex &&
    Number(palette.tintDensity || 0) <= 0.005
  );
}

export function loadCustomThemePalette(fallbackTheme = 'dark') {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        presetId: typeof parsed.presetId === 'string' ? parsed.presetId : 'custom',
        bgHex: normalizeHex(parsed.bgHex, DEFAULT_THEME_PALETTE.bgHex),
        accentHex: normalizeHex(parsed.accentHex, DEFAULT_THEME_PALETTE.accentHex),
        secondaryHex: normalizeHex(parsed.secondaryHex, DEFAULT_THEME_PALETTE.secondaryHex),
        tintHex: normalizeHex(parsed.tintHex, DEFAULT_THEME_PALETTE.tintHex),
        tintDensity: Math.max(0, Math.min(1, Number(parsed.tintDensity) || 0))
      };
    }
  } catch {
    // Ignore storage errors
  }
  if (fallbackTheme === 'light') {
    const lightPreset = THEME_PRESETS.find((p) => p.id === 'crystal_light');
    if (lightPreset) {
      return {
        presetId: lightPreset.id,
        bgHex: lightPreset.bgHex,
        accentHex: lightPreset.accentHex,
        secondaryHex: lightPreset.secondaryHex,
        tintHex: lightPreset.tintHex,
        tintDensity: lightPreset.tintDensity
      };
    }
  }
  return { ...DEFAULT_THEME_PALETTE };
}

export function saveCustomThemePalette(palette) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(palette));
    localStorage.setItem('duetoday_theme', isLightBackground(palette.bgHex) ? 'light' : 'dark');
  } catch {
    // Ignore storage errors
  }
}

export function applyCustomThemePalette(palette) {
  const safe = {
    presetId: palette?.presetId || 'custom',
    bgHex: normalizeHex(palette?.bgHex, DEFAULT_THEME_PALETTE.bgHex),
    accentHex: normalizeHex(palette?.accentHex, DEFAULT_THEME_PALETTE.accentHex),
    secondaryHex: normalizeHex(palette?.secondaryHex, DEFAULT_THEME_PALETTE.secondaryHex),
    tintHex: normalizeHex(palette?.tintHex, DEFAULT_THEME_PALETTE.tintHex),
    tintDensity: Math.max(0, Math.min(1, Number(palette?.tintDensity) || 0))
  };

  const isLight = isLightBackground(safe.bgHex);
  const mode = isLight ? 'light' : 'dark';
  const root = document.documentElement;
  root.setAttribute('data-theme', mode);
  root.classList.toggle('dark', mode === 'dark');

  const surface = isLight ? mixHex(safe.bgHex, '#FFFFFF', 0.72) : mixHex(safe.bgHex, '#FFFFFF', 0.068);
  const surfaceVariant = isLight ? mixHex(safe.bgHex, '#0E0E12', 0.06) : mixHex(safe.bgHex, '#FFFFFF', 0.115);
  const surfaceAlt = isLight ? mixHex(safe.bgHex, '#0E0E12', 0.035) : mixHex(safe.bgHex, '#FFFFFF', 0.088);

  const ink = isLight ? '#0E0E12' : '#FFFFFF';
  const textSecondary = isLight ? '#3A3A46' : 'rgba(255, 255, 255, 0.84)';
  const muted = isLight ? '#5A5A66' : 'rgba(255, 255, 255, 0.66)';

  const onPrimary = contrastInk(safe.accentHex);
  const onSecondary = contrastInk(safe.secondaryHex);
  const primaryContainer = hexRgba(safe.accentHex, isLight ? 0.13 : 0.2);
  const onPrimaryContainer = isLight
    ? mixHex(safe.accentHex, '#0E0E12', 0.42)
    : mixHex(safe.accentHex, '#FFFFFF', 0.62);
  const secondaryContainer = hexRgba(safe.secondaryHex, isLight ? 0.12 : 0.16);
  const onSecondaryContainer = isLight ? '#18181E' : mixHex(safe.secondaryHex, '#FFFFFF', 0.65);

  const outlineColor = isLight
    ? hexRgba('#0E0E12', 0.14)
    : safe.tintDensity > 0.05
      ? hexRgba(safe.tintHex, 0.24)
      : 'rgba(255, 255, 255, 0.18)';
  const borderSubtle = isLight ? 'rgba(14, 14, 18, 0.10)' : 'rgba(255, 255, 255, 0.12)';
  const glassBg = hexRgba(surface, isLight ? 0.8 : 0.74);

  const vars = {
    '--bg': safe.bgHex,
    '--surface': surface,
    '--surface-variant': surfaceVariant,
    '--surface-alt': surfaceAlt,
    '--outline': outlineColor,
    '--border-subtle': borderSubtle,
    '--ink': ink,
    '--text': ink,
    '--text-secondary': textSecondary,
    '--muted': muted,
    '--text-muted': muted,
    '--glass-bg': glassBg,
    '--glass-border': outlineColor,
    '--primary': safe.accentHex,
    '--on-primary': onPrimary,
    '--primary-container': primaryContainer,
    '--on-primary-container': onPrimaryContainer,
    '--secondary': safe.secondaryHex,
    '--on-secondary': onSecondary,
    '--secondary-container': secondaryContainer,
    '--on-secondary-container': onSecondaryContainer
  };

  Object.entries(vars).forEach(([k, v]) => {
    root.style.setProperty(k, v);
  });

  // Update PWA browser chrome theme-color meta tags if present
  const metas = document.querySelectorAll('meta[name="theme-color"]');
  metas.forEach((meta) => {
    meta.setAttribute('content', safe.bgHex);
  });

  setLiquidGlassPalette({
    bgHex: safe.bgHex,
    accentHex: safe.accentHex,
    tintHex: safe.tintHex,
    tintDensity: safe.tintDensity,
    isLight
  });

  return mode;
}

export function renderThemeStudioCard({ palette, onLiveChange, onCommitChange, onReset }) {
  const activePreset = THEME_PRESETS.find((p) => p.id === palette.presetId);
  const badgeLabel = activePreset ? activePreset.name : 'Custom Palette';
  const isDefault = isDefaultMonochromePalette(palette);

  const buildSlotBlock = ({ title, currentHex, swatches, extraAction = null, onPickLive, onPickCommit }) => {
    const hexBadge = el('span', { className: 'theme-slot-hex' }, currentHex.toUpperCase());
    const pickerInput = el('input', {
      type: 'color',
      className: 'theme-custom-picker-input',
      value: currentHex,
      'aria-label': `Pick custom ${title}`
    });
    pickerInput.addEventListener('input', (e) => {
      const nextHex = normalizeHex(e.target.value, currentHex);
      hexBadge.textContent = nextHex;
      onPickLive(nextHex);
    });
    pickerInput.addEventListener('change', (e) => {
      const nextHex = normalizeHex(e.target.value, currentHex);
      onPickCommit(nextHex);
    });

    return el(
      'div',
      { className: 'theme-slot-block' },
      el(
        'div',
        { className: 'theme-slot-head' },
        el('span', { className: 'theme-slot-title' }, title),
        el(
          'div',
          { className: 'row-wrap', style: { gap: '6px', alignItems: 'center' } },
          extraAction,
          hexBadge
        )
      ),
      el(
        'div',
        { className: 'theme-swatch-row' },
        ...swatches.map((sw) => {
          const selected = sw.hex.toUpperCase() === currentHex.toUpperCase();
          return el(
            'button',
            {
              type: 'button',
              title: sw.name,
              'aria-label': `${title}: ${sw.name}`,
              className: `theme-swatch-btn${selected ? ' is-selected' : ''}`,
              style: { backgroundColor: sw.hex, color: contrastInk(sw.hex) },
              onClick: () => onPickCommit(sw.hex)
            },
            selected ? icon('check', 15) : null
          );
        }),
        el(
          'label',
          { className: 'theme-custom-picker-wrap', title: `Pick any custom ${title}` },
          pickerInput,
          el('span', {}, 'Custom')
        )
      )
    );
  };

  const intensityReadout = el(
    'span',
    { className: 'theme-slot-hex' },
    palette.tintDensity <= 0.01 ? 'Crystal Clear' : `${Math.round(palette.tintDensity * 100)}%`
  );
  const intensitySlider = el('input', {
    type: 'range',
    min: '0',
    max: '100',
    step: '1',
    value: String(Math.round((palette.tintDensity || 0) * 100)),
    'aria-label': 'Glass tint glow intensity'
  });
  intensitySlider.addEventListener('input', (e) => {
    const pct = Number(e.target.value) || 0;
    intensityReadout.textContent = pct <= 1 ? 'Crystal Clear' : `${pct}%`;
    onLiveChange({ ...palette, presetId: 'custom', tintDensity: pct / 100 });
  });
  intensitySlider.addEventListener('change', (e) => {
    const pct = Number(e.target.value) || 0;
    onCommitChange({ ...palette, presetId: 'custom', tintDensity: pct / 100 });
  });

  const handleBgSelect = (nextBgHex, commit) => {
    const nextIsLight = isLightBackground(nextBgHex);
    let nextAccent = palette.accentHex;
    if (nextIsLight && nextAccent.toUpperCase() === '#FFFFFF') {
      nextAccent = '#111116';
    } else if (!nextIsLight && nextAccent.toUpperCase() === '#111116') {
      nextAccent = '#FFFFFF';
    }
    const next = { ...palette, presetId: 'custom', bgHex: nextBgHex, accentHex: nextAccent };
    if (commit) onCommitChange(next);
    else onLiveChange(next);
  };

  const handleTintSelect = (nextTintHex, commit) => {
    const nextDensity =
      nextTintHex.toUpperCase() === '#FFFFFF'
        ? palette.tintDensity
        : Math.max(palette.tintDensity || 0, 0.24);
    const next = {
      ...palette,
      presetId: 'custom',
      tintHex: nextTintHex,
      tintDensity: nextDensity
    };
    if (commit) onCommitChange(next);
    else onLiveChange(next);
  };

  let isCollapsed = loadStudioCollapsed();

  const bodyContainer = el(
    'div',
    {
      className: 'theme-studio-body stack-md',
      hidden: isCollapsed
    },
    el(
      'div',
      { className: 'theme-preset-strip', role: 'list', 'aria-label': 'Theme presets' },
      ...THEME_PRESETS.map((preset) => {
        const isActive = palette.presetId === preset.id;
        return el(
          'button',
          {
            type: 'button',
            className: `theme-preset-pill${isActive ? ' is-active' : ''}`,
            onClick: () =>
              onCommitChange({
                presetId: preset.id,
                bgHex: preset.bgHex,
                accentHex: preset.accentHex,
                secondaryHex: preset.secondaryHex,
                tintHex: preset.tintHex,
                tintDensity: preset.tintDensity
              })
          },
          el(
            'span',
            {
              className: 'theme-preset-orb',
              style: { backgroundColor: preset.bgHex, borderColor: preset.accentHex }
            },
            el('span', {
              className: 'theme-preset-orb-dot',
              style: { backgroundColor: preset.accentHex }
            })
          ),
          el('span', {}, preset.name)
        );
      })
    ),
    buildSlotBlock({
      title: 'Accent Color (Replaces White)',
      currentHex: palette.accentHex,
      swatches: ACCENT_SWATCHES,
      onPickLive: (hex) => onLiveChange({ ...palette, presetId: 'custom', accentHex: hex }),
      onPickCommit: (hex) => onCommitChange({ ...palette, presetId: 'custom', accentHex: hex })
    }),
    buildSlotBlock({
      title: 'Background / Canvas Color',
      currentHex: palette.bgHex,
      swatches: BG_SWATCHES,
      onPickLive: (hex) => handleBgSelect(hex, false),
      onPickCommit: (hex) => handleBgSelect(hex, true)
    }),
    buildSlotBlock({
      title: 'Glass Tint & Caustic Glow',
      currentHex: palette.tintHex,
      swatches: TINT_SWATCHES,
      extraAction: el(
        'button',
        {
          type: 'button',
          className: 'btn btn-ghost btn-sm',
          style: { minHeight: '28px', padding: '2px 10px', fontSize: '12px' },
          onClick: () => handleTintSelect(palette.accentHex, true)
        },
        'Match Accent'
      ),
      onPickLive: (hex) => handleTintSelect(hex, false),
      onPickCommit: (hex) => handleTintSelect(hex, true)
    }),
    el(
      'div',
      { className: 'theme-slot-block' },
      el(
        'div',
        { className: 'theme-slot-head' },
        el('span', { className: 'theme-slot-title' }, 'Glass Tint Glow Intensity'),
        intensityReadout
      ),
      el('div', { className: 'theme-slider-row' }, intensitySlider)
    ),
    buildSlotBlock({
      title: 'Secondary Highlight',
      currentHex: palette.secondaryHex,
      swatches: ACCENT_SWATCHES,
      onPickLive: (hex) => onLiveChange({ ...palette, presetId: 'custom', secondaryHex: hex }),
      onPickCommit: (hex) => onCommitChange({ ...palette, presetId: 'custom', secondaryHex: hex })
    })
  );

  const chevronEl = el('span', { className: 'theme-studio-chevron', 'aria-hidden': 'true' }, '▾');
  const toggleLabelEl = el('span', { className: 'theme-studio-toggle-label' }, isCollapsed ? 'Expand' : 'Collapse');

  const previewDots = el(
    'span',
    { className: 'theme-studio-preview-dots', 'aria-hidden': 'true' },
    el('span', { className: 'theme-studio-preview-dot', style: { backgroundColor: palette.bgHex } }),
    el('span', { className: 'theme-studio-preview-dot', style: { backgroundColor: palette.accentHex } }),
    el('span', { className: 'theme-studio-preview-dot', style: { backgroundColor: palette.tintHex } })
  );

  const toggleBtn = el(
    'button',
    {
      type: 'button',
      className: 'theme-studio-header-btn',
      'aria-expanded': String(!isCollapsed),
      'aria-label': isCollapsed ? 'Expand Colors and Glass Studio' : 'Collapse Colors and Glass Studio'
    },
    el(
      'div',
      { className: 'stack-sm', style: { gap: '2px', textAlign: 'left', flex: '1', minWidth: '0' } },
      el(
        'div',
        { className: 'row-wrap', style: { gap: '8px', alignItems: 'center' } },
        el('h2', { className: 'heading-md' }, 'Colors & Glass Studio'),
        el('span', { className: 'badge badge-primary' }, badgeLabel),
        previewDots
      ),
      el(
        'span',
        { className: 'muted', style: { fontSize: '13px' } },
        'Replace the white accent, obsidian background, or glass tint with any color.'
      )
    ),
    el(
      'span',
      { className: 'theme-studio-toggle-pill' },
      toggleLabelEl,
      chevronEl
    )
  );

  const cardEl = el(
    'div',
    { className: `card stack-md theme-studio-section${isCollapsed ? ' is-collapsed' : ''}` },
    el(
      'div',
      { className: 'theme-studio-header-row' },
      toggleBtn,
      !isDefault
        ? el(
            'button',
            {
              type: 'button',
              className: 'btn btn-outline btn-sm',
              onClick: (e) => {
                e.stopPropagation();
                onReset();
              }
            },
            'Reset B&W'
          )
        : null
    ),
    bodyContainer
  );

  toggleBtn.addEventListener('click', () => {
    isCollapsed = !isCollapsed;
    saveStudioCollapsed(isCollapsed);
    bodyContainer.hidden = isCollapsed;
    cardEl.classList.toggle('is-collapsed', isCollapsed);
    toggleBtn.setAttribute('aria-expanded', String(!isCollapsed));
    toggleBtn.setAttribute(
      'aria-label',
      isCollapsed ? 'Expand Colors and Glass Studio' : 'Collapse Colors and Glass Studio'
    );
    toggleLabelEl.textContent = isCollapsed ? 'Expand' : 'Collapse';
    requestAnimationFrame(() => notifyLiquidGlassLayout());
  });

  return cardEl;
}
