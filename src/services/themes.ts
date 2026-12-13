import { FontId, ThemeId, ThemeMode } from '../types';
import { ensureFontLoaded } from './fonts';

/**
 * Every theme family ships a dark AND a light variant. The color-scheme
 * selector picks the variant; OLED keeps each theme's accents on black surfaces.
 * Palettes are applied as inline custom properties on <html> so variants
 * stay data-driven in one place instead of duplicated CSS blocks.
 */

export interface PaletteVars {
  main: string;
  sidebar: string;
  panel: string;
  surface: string;
  elevated: string;
  input: string;
  user: string;
  userHover: string;
  userText: string;
  borderSubtle: string;
  border: string;
  borderStrong: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  textFaint: string;
  accent: string;
  accentHover: string;
  accentSoft: string;
  selection: string;
  ctaBg: string;
  ctaHover: string;
  ctaText: string;
  scroll: string;
  scrollHover: string;
  shimmerBase: string;
  shimmerPeak: string;
  codeBg: string;
  codeHeader: string;
  codeInlineBg: string;
  codeInlineText: string;
  synKeyword: string;
  synString: string;
  synComment: string;
  synNumber: string;
  synBoolean: string;
  synFunction: string;
  synTag: string;
  synAttr: string;
  synProp: string;
  synPunct: string;
  synPlain: string;
}

export interface ThemeOption {
  id: ThemeId;
  name: string;
  description: string;
  dark: PaletteVars;
  light: PaletteVars;
}

const VAR_MAP: Record<keyof PaletteVars, string> = {
  main: '--th-main',
  sidebar: '--th-sidebar',
  panel: '--th-panel',
  surface: '--th-surface',
  elevated: '--th-elevated',
  input: '--th-input',
  user: '--th-user',
  userHover: '--th-user-hover',
  userText: '--th-user-text',
  borderSubtle: '--th-border-subtle',
  border: '--th-border',
  borderStrong: '--th-border-strong',
  textPrimary: '--th-text-primary',
  textSecondary: '--th-text-secondary',
  textMuted: '--th-text-muted',
  textFaint: '--th-text-faint',
  accent: '--th-accent',
  accentHover: '--th-accent-hover',
  accentSoft: '--th-accent-soft',
  selection: '--th-selection',
  ctaBg: '--th-cta-bg',
  ctaHover: '--th-cta-hover',
  ctaText: '--th-cta-text',
  scroll: '--th-scroll',
  scrollHover: '--th-scroll-hover',
  shimmerBase: '--th-shimmer-base',
  shimmerPeak: '--th-shimmer-peak',
  codeBg: '--th-code-bg',
  codeHeader: '--th-code-header',
  codeInlineBg: '--th-code-inline-bg',
  codeInlineText: '--th-code-inline-text',
  synKeyword: '--syn-keyword',
  synString: '--syn-string',
  synComment: '--syn-comment',
  synNumber: '--syn-number',
  synBoolean: '--syn-boolean',
  synFunction: '--syn-function',
  synTag: '--syn-tag',
  synAttr: '--syn-attr',
  synProp: '--syn-prop',
  synPunct: '--syn-punct',
  synPlain: '--syn-plain',
};

/* ------------------------------------------------------------------------ */
/* Shared syntax palettes — most variants reuse these with small tweaks.     */
/* ------------------------------------------------------------------------ */

const SYN_DARK: Pick<
  PaletteVars,
  | 'synKeyword' | 'synString' | 'synComment' | 'synNumber' | 'synBoolean'
  | 'synFunction' | 'synTag' | 'synAttr' | 'synProp' | 'synPunct' | 'synPlain'
> = {
  synKeyword: '#c084fc',
  synString: '#6ee7b7',
  synComment: '#71717a',
  synNumber: '#fcd34d',
  synBoolean: '#fbbf24',
  synFunction: '#38bdf8',
  synTag: '#fb7185',
  synAttr: '#fcd34d',
  synProp: '#7dd3fc',
  synPunct: '#a1a1aa',
  synPlain: '#e4e4e7',
};

const SYN_LIGHT: typeof SYN_DARK = {
  synKeyword: '#7e22ce',
  synString: '#047857',
  synComment: '#65657c',
  synNumber: '#b45309',
  synBoolean: '#b45309',
  synFunction: '#0369a1',
  synTag: '#be123c',
  synAttr: '#b45309',
  synProp: '#0284c7',
  synPunct: '#3e3e52',
  synPlain: '#3e3e52',
};

/* ------------------------------------------------------------------------ */
/* Theme families                                                            */
/* ------------------------------------------------------------------------ */

export const THEMES: ThemeOption[] = [
  {
    id: 'obsidian',
    name: 'Obsidian',
    description: 'Neutral graphite workspace with emerald accents.',
    dark: {
      main: '#1c1c1e', sidebar: '#141416', panel: '#18181b', surface: '#262629',
      elevated: '#323236', input: '#232326',
      user: '#2b3648', userHover: '#344257', userText: '#f4f4f5',
      borderSubtle: '#27272a', border: '#34343a', borderStrong: '#484850',
      textPrimary: '#f4f4f5', textSecondary: '#d4d4d8', textMuted: '#a1a1aa',
      textFaint: '#71717a',
      accent: '#10b981', accentHover: '#34d399',
      accentSoft: 'rgba(16, 185, 129, 0.14)', selection: 'rgba(16, 185, 129, 0.28)',
      ctaBg: '#f4f4f5', ctaHover: '#e4e4e7', ctaText: '#18181b',
      scroll: '#3f3f46', scrollHover: '#52525b',
      shimmerBase: '#71717a', shimmerPeak: '#f4f4f5',
      codeBg: '#121214', codeHeader: '#1a1a1d',
      codeInlineBg: '#232328', codeInlineText: '#6ee7b7',
      ...SYN_DARK,
    },
    light: {
      main: '#f6f6f7', sidebar: '#ececf0', panel: '#ffffff', surface: '#efeff3',
      elevated: '#e2e2ea', input: '#ffffff',
      user: '#e3f4ec', userHover: '#d2ecdf', userText: '#134e3a',
      borderSubtle: '#e7e7ee', border: '#d9d9e4', borderStrong: '#b5b5c6',
      textPrimary: '#1b1b22', textSecondary: '#3f3f4d', textMuted: '#64647a',
      textFaint: '#8b8b9e',
      accent: '#059669', accentHover: '#10b981',
      accentSoft: 'rgba(5, 150, 105, 0.12)', selection: 'rgba(5, 150, 105, 0.22)',
      ctaBg: '#1b1b22', ctaHover: '#2a2a35', ctaText: '#ffffff',
      scroll: '#cfcfdb', scrollHover: '#b0b0c2',
      shimmerBase: '#8b8b9e', shimmerPeak: '#1b1b22',
      codeBg: '#f0f0f4', codeHeader: '#e8e8ee',
      codeInlineBg: '#eaeaf1', codeInlineText: '#047857',
      ...SYN_LIGHT, synFunction: '#059669',
    },
  },
  {
    id: 'graphite',
    name: 'Graphite',
    description: 'Cool neutral slate with a calm sky-blue accent.',
    dark: {
      main: '#15171d', sidebar: '#0f1116', panel: '#1a1d26', surface: '#232935',
      elevated: '#2e3647', input: '#1c212c',
      user: '#2e3f5c', userHover: '#3a4f75', userText: '#eef2fa',
      borderSubtle: '#242c3a', border: '#2f3a4f', borderStrong: '#45536e',
      textPrimary: '#eef1f7', textSecondary: '#c6cede', textMuted: '#8e9bb4',
      textFaint: '#5f6c85',
      accent: '#60a5fa', accentHover: '#93c5fd',
      accentSoft: 'rgba(96, 165, 250, 0.14)', selection: 'rgba(96, 165, 250, 0.28)',
      ctaBg: '#eef1f7', ctaHover: '#dbe2ee', ctaText: '#15171d',
      scroll: '#3a4761', scrollHover: '#4d5c7a',
      shimmerBase: '#5f6c85', shimmerPeak: '#eef1f7',
      codeBg: '#10131a', codeHeader: '#171b25',
      codeInlineBg: '#1e2534', codeInlineText: '#93c5fd',
      ...SYN_DARK, synFunction: '#60a5fa', synComment: '#8e9bb4',
      synPunct: '#a9b6cc', synPlain: '#e4e8f2',
    },
    light: {
      main: '#f4f6fa', sidebar: '#e9edf4', panel: '#ffffff', surface: '#edf1f8',
      elevated: '#e0e7f2', input: '#ffffff',
      user: '#dbe7fb', userHover: '#c9dbf7', userText: '#1e3a5f',
      borderSubtle: '#e4eaf3', border: '#cfdae9', borderStrong: '#a9bdd6',
      textPrimary: '#141a26', textSecondary: '#2c3a50', textMuted: '#55677f',
      textFaint: '#8395ab',
      accent: '#2563eb', accentHover: '#1d4ed8',
      accentSoft: 'rgba(37, 99, 235, 0.12)', selection: 'rgba(37, 99, 235, 0.2)',
      ctaBg: '#141a26', ctaHover: '#24304a', ctaText: '#ffffff',
      scroll: '#c3cede', scrollHover: '#9fb4d0',
      shimmerBase: '#8395ab', shimmerPeak: '#141a26',
      codeBg: '#eef2f8', codeHeader: '#e4eaf3',
      codeInlineBg: '#e2eaf7', codeInlineText: '#1d4ed8',
      ...SYN_LIGHT, synFunction: '#2563eb',
    },
  },
  {
    id: 'aurora',
    name: 'Aurora',
    description: 'Indigo dusk with soft violet highlights.',
    dark: {
      main: '#101223', sidebar: '#0a0c1a', panel: '#161a36', surface: '#1f2450',
      elevated: '#292e63', input: '#171b3d',
      user: '#37327c', userHover: '#443d94', userText: '#f2efff',
      borderSubtle: '#232850', border: '#2f3670', borderStrong: '#474f9c',
      textPrimary: '#f0f1ff', textSecondary: '#cdcbef', textMuted: '#9b98c9',
      textFaint: '#6e6b99',
      accent: '#a78bfa', accentHover: '#c4b5fd',
      accentSoft: 'rgba(167, 139, 250, 0.16)', selection: 'rgba(167, 139, 250, 0.3)',
      ctaBg: '#f0f1ff', ctaHover: '#e2e0fb', ctaText: '#0a0c1a',
      scroll: '#3a4180', scrollHover: '#4d54a3',
      shimmerBase: '#6e6b99', shimmerPeak: '#f0f1ff',
      codeBg: '#0b0d1e', codeHeader: '#12152e',
      codeInlineBg: '#1c2050', codeInlineText: '#c4b5fd',
      ...SYN_DARK, synKeyword: '#e9d5ff', synString: '#86efac',
      synComment: '#9b98c9', synFunction: '#93c5fd', synTag: '#fda4af',
      synPunct: '#a9a6d4', synPlain: '#e4e3f7',
    },
    light: {
      main: '#f5f4fb', sidebar: '#ebe9f6', panel: '#ffffff', surface: '#efedf9',
      elevated: '#e2dff3', input: '#ffffff',
      user: '#e6e0fb', userHover: '#d8cff8', userText: '#3b2d6e',
      borderSubtle: '#e6e2f2', border: '#d5cdee', borderStrong: '#b3a8d9',
      textPrimary: '#191830', textSecondary: '#332e4d', textMuted: '#5d5680',
      textFaint: '#8a84a8',
      accent: '#7c3aed', accentHover: '#6d28d9',
      accentSoft: 'rgba(124, 58, 237, 0.12)', selection: 'rgba(124, 58, 237, 0.2)',
      ctaBg: '#191830', ctaHover: '#2c2850', ctaText: '#ffffff',
      scroll: '#cdc7e4', scrollHover: '#aaa2cc',
      shimmerBase: '#8a84a8', shimmerPeak: '#191830',
      codeBg: '#f0eef9', codeHeader: '#e7e4f4',
      codeInlineBg: '#e9e5f8', codeInlineText: '#6d28d9',
      ...SYN_LIGHT, synKeyword: '#6d28d9', synFunction: '#7c3aed',
      synProp: '#8b5cf6',
    },
  },
  {
    id: 'paper',
    name: 'Paper',
    description: 'Warm minimal workspace with indigo accents.',
    dark: {
      main: '#201e1b', sidebar: '#171512', panel: '#262320', surface: '#2e2a26',
      elevated: '#3a352f', input: '#28241f',
      user: '#453a28', userHover: '#54452f', userText: '#f5ead6',
      borderSubtle: '#2c2823', border: '#3d372f', borderStrong: '#57503f',
      textPrimary: '#f2ede4', textSecondary: '#ddd5c8', textMuted: '#a89e8d',
      textFaint: '#7d7466',
      accent: '#818cf8', accentHover: '#a5b4fc',
      accentSoft: 'rgba(129, 140, 252, 0.15)', selection: 'rgba(129, 140, 252, 0.28)',
      ctaBg: '#f2ede4', ctaHover: '#ddd5c8', ctaText: '#201e1b',
      scroll: '#4a443a', scrollHover: '#5d564a',
      shimmerBase: '#7d7466', shimmerPeak: '#f2ede4',
      codeBg: '#191613', codeHeader: '#221e19',
      codeInlineBg: '#2c2820', codeInlineText: '#a5b4fc',
      ...SYN_DARK, synFunction: '#818cf8',
    },
    light: {
      main: '#f7f7f9', sidebar: '#efeff3', panel: '#ffffff', surface: '#f1f1f5',
      elevated: '#e4e4ec', input: '#ffffff',
      user: '#e0e7ff', userHover: '#d0d9fe', userText: '#312e81',
      borderSubtle: '#e6e6ee', border: '#d6d6e2', borderStrong: '#b3b3c6',
      textPrimary: '#1c1c26', textSecondary: '#3e3e52', textMuted: '#65657c',
      textFaint: '#8f91a8',
      accent: '#4f46e5', accentHover: '#4338ca',
      accentSoft: 'rgba(79, 70, 229, 0.12)', selection: 'rgba(79, 70, 229, 0.2)',
      ctaBg: '#1c1c26', ctaHover: '#2e2e40', ctaText: '#ffffff',
      scroll: '#c9c9d8', scrollHover: '#a8a8be',
      shimmerBase: '#8f91a8', shimmerPeak: '#1c1c26',
      codeBg: '#f4f4f8', codeHeader: '#ebebf2',
      codeInlineBg: '#e8e8f2', codeInlineText: '#4338ca',
      ...SYN_LIGHT,
    },
  },
  {
    id: 'breeze',
    name: 'Breeze',
    description: 'Crisp cool daylight with clear sky-blue accents.',
    dark: {
      main: '#0f1722', sidebar: '#0a1019', panel: '#16202e', surface: '#1d2a3d',
      elevated: '#27374e', input: '#182435',
      user: '#274058', userHover: '#335070', userText: '#e2edf9',
      borderSubtle: '#1e2c40', border: '#2a3d57', borderStrong: '#4a648c',
      textPrimary: '#e8f0fa', textSecondary: '#c9d8ea', textMuted: '#8ba3bf',
      textFaint: '#64788f',
      accent: '#38bdf8', accentHover: '#7dd3fc',
      accentSoft: 'rgba(56, 189, 248, 0.15)', selection: 'rgba(56, 189, 248, 0.28)',
      ctaBg: '#e8f0fa', ctaHover: '#c9d8ea', ctaText: '#0f1722',
      scroll: '#33506e', scrollHover: '#4a6a8f',
      shimmerBase: '#64788f', shimmerPeak: '#e8f0fa',
      codeBg: '#0c141f', codeHeader: '#131e2c',
      codeInlineBg: '#1a2839', codeInlineText: '#7dd3fc',
      ...SYN_DARK, synFunction: '#38bdf8',
    },
    light: {
      main: '#f2f6fa', sidebar: '#e9f0f7', panel: '#ffffff', surface: '#edf3f9',
      elevated: '#dfe9f4', input: '#ffffff',
      user: '#d7e6fb', userHover: '#c6dcf8', userText: '#1e3a5f',
      borderSubtle: '#e2ecf5', border: '#cfdeed', borderStrong: '#adc4dc',
      textPrimary: '#0f1c2e', textSecondary: '#2e4259', textMuted: '#51687f',
      textFaint: '#7c93a9',
      accent: '#0284c7', accentHover: '#0369a1',
      accentSoft: 'rgba(2, 132, 199, 0.12)', selection: 'rgba(2, 132, 199, 0.2)',
      ctaBg: '#0f1c2e', ctaHover: '#1d2f44', ctaText: '#ffffff',
      scroll: '#b9cede', scrollHover: '#93b2cf',
      shimmerBase: '#7c93a9', shimmerPeak: '#0f1c2e',
      codeBg: '#eef5fb', codeHeader: '#e2eef8',
      codeInlineBg: '#dcebf7', codeInlineText: '#0369a1',
      ...SYN_LIGHT, synFunction: '#0284c7', synKeyword: '#0369a1',
    },
  },
  {
    id: 'forest',
    name: 'Forest',
    description: 'Botanical greens — calm, earthy, easy on the eyes.',
    dark: {
      main: '#0e1512', sidebar: '#090e0b', panel: '#151e19', surface: '#1d2b23',
      elevated: '#27392e', input: '#17231c',
      user: '#2a4a37', userHover: '#355c46', userText: '#e2f5e9',
      borderSubtle: '#1c2b22', border: '#2a3f32', borderStrong: '#3f5c4b',
      textPrimary: '#eef6f0', textSecondary: '#cfe4d6', textMuted: '#8fb09b',
      textFaint: '#647f6c',
      accent: '#4ade80', accentHover: '#86efac',
      accentSoft: 'rgba(74, 222, 128, 0.14)', selection: 'rgba(74, 222, 128, 0.26)',
      ctaBg: '#eef6f0', ctaHover: '#cfe4d6', ctaText: '#0e1512',
      scroll: '#33503d', scrollHover: '#4a7057',
      shimmerBase: '#647f6c', shimmerPeak: '#eef6f0',
      codeBg: '#0b120e', codeHeader: '#101a14',
      codeInlineBg: '#182820', codeInlineText: '#86efac',
      ...SYN_DARK, synFunction: '#4ade80',
    },
    light: {
      main: '#f3f7f2', sidebar: '#e8f0e6', panel: '#ffffff', surface: '#edf4ea',
      elevated: '#e0ebdc', input: '#ffffff',
      user: '#dff0e2', userHover: '#cdead2', userText: '#1d4429',
      borderSubtle: '#e2ecdf', border: '#d0dfcb', borderStrong: '#aec6a4',
      textPrimary: '#16241a', textSecondary: '#31473a', textMuted: '#5c7a66',
      textFaint: '#839b87',
      accent: '#16a34a', accentHover: '#15803d',
      accentSoft: 'rgba(22, 163, 74, 0.12)', selection: 'rgba(22, 163, 74, 0.2)',
      ctaBg: '#16241a', ctaHover: '#2c3f33', ctaText: '#ffffff',
      scroll: '#c2d6ba', scrollHover: '#9dbb92',
      shimmerBase: '#839b87', shimmerPeak: '#16241a',
      codeBg: '#eef5ec', codeHeader: '#e4efe1',
      codeInlineBg: '#e2efe0', codeInlineText: '#15803d',
      ...SYN_LIGHT, synFunction: '#16a34a',
    },
  },
  {
    id: 'snow',
    name: 'Snow',
    description: 'Crisp icy surfaces with bright cyan accents.',
    dark: {
      main: '#131820', sidebar: '#0c1017', panel: '#1a2230', surface: '#232e40',
      elevated: '#2e3c52', input: '#1d2735',
      user: '#2c3e58', userHover: '#3a5073', userText: '#e6f0fa',
      borderSubtle: '#202b3d', border: '#2c3a52', borderStrong: '#506e96',
      textPrimary: '#eef4fb', textSecondary: '#d3e0ef', textMuted: '#8ba0ba',
      textFaint: '#66788f',
      accent: '#22d3ee', accentHover: '#67e8f9',
      accentSoft: 'rgba(34, 211, 238, 0.14)', selection: 'rgba(34, 211, 238, 0.26)',
      ctaBg: '#eef4fb', ctaHover: '#d3e0ef', ctaText: '#131820',
      scroll: '#37517a', scrollHover: '#54719e',
      shimmerBase: '#66788f', shimmerPeak: '#eef4fb',
      codeBg: '#0e141d', codeHeader: '#151d2a',
      codeInlineBg: '#1c2839', codeInlineText: '#67e8f9',
      ...SYN_DARK, synFunction: '#22d3ee',
    },
    light: {
      main: '#fbfdff', sidebar: '#eef4fa', panel: '#ffffff', surface: '#f0f6fc',
      elevated: '#e2edf8', input: '#ffffff',
      user: '#dcebfb', userHover: '#c9ddf6', userText: '#123c5e',
      borderSubtle: '#e3edf6', border: '#cfdfef', borderStrong: '#a9c6e0',
      textPrimary: '#0e1c2c', textSecondary: '#2a4258', textMuted: '#566f88',
      textFaint: '#7e93a9',
      accent: '#0891b2', accentHover: '#0e7490',
      accentSoft: 'rgba(8, 145, 178, 0.12)', selection: 'rgba(8, 145, 178, 0.2)',
      ctaBg: '#0e1c2c', ctaHover: '#24344a', ctaText: '#ffffff',
      scroll: '#c2d5e8', scrollHover: '#9db9d4',
      shimmerBase: '#7e93a9', shimmerPeak: '#0e1c2c',
      codeBg: '#f2f8fd', codeHeader: '#e8f1f9',
      codeInlineBg: '#e6f1fa', codeInlineText: '#0e7490',
      ...SYN_LIGHT, synFunction: '#0891b2',
    },
  },
];

export const FONTS: { id: FontId; name: string; stack: string }[] = [
  {
    id: 'default',
    name: 'System',
    stack: "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
  },
  {
    id: 'inter',
    name: 'Inter',
    stack: "'Inter Variable', Inter, ui-sans-serif, system-ui, sans-serif",
  },
  {
    id: 'roboto',
    name: 'Roboto',
    stack: "'Roboto Flex Variable', Roboto, ui-sans-serif, system-ui, sans-serif",
  },
  {
    id: 'open-sans',
    name: 'Open Sans',
    stack: "'Open Sans Variable', 'Open Sans', ui-sans-serif, system-ui, sans-serif",
  },
  {
    id: 'nunito',
    name: 'Nunito',
    stack: "'Nunito Variable', Nunito, ui-sans-serif, system-ui, sans-serif",
  },
  {
    id: 'quicksand',
    name: 'Quicksand',
    stack: "'Quicksand Variable', Quicksand, ui-sans-serif, system-ui, sans-serif",
  },
  {
    id: 'space-grotesk',
    name: 'Space Grotesk',
    stack: "'Space Grotesk Variable', 'Space Grotesk', ui-sans-serif, sans-serif",
  },
  {
    id: 'serif',
    name: 'Serif',
    stack: "Georgia, 'Times New Roman', 'Iowan Old Style', serif",
  },
  {
    id: 'mono',
    name: 'JetBrains Mono',
    stack: "'JetBrains Mono Variable', 'JetBrains Mono', ui-monospace, 'Cascadia Code', Menlo, Consolas, monospace",
  },
];

export function isFontId(value: unknown): value is FontId {
  return FONTS.some((f) => f.id === value);
}

export function isThemeId(value: unknown): value is ThemeId {
  return THEMES.some((t) => t.id === value);
}

/** Legacy theme ids from before families had two variants. */
const LEGACY_THEME_MAP: Record<string, ThemeId> = {
  dark: 'obsidian',
  light: 'paper',
};

/** Validates a stored theme id, migrating legacy single-mode ids. */
export function normalizeThemeId(value: unknown): ThemeId {
  if (isThemeId(value)) return value;
  if (typeof value === 'string' && value in LEGACY_THEME_MAP) {
    return LEGACY_THEME_MAP[value];
  }
  return 'obsidian';
}

export type VariantMode = 'dark' | 'light';

function systemPrefersDark(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  );
}

/**
 * Resolves which variant (dark/light) applies for the given mode setting.
 * 'auto' (and legacy missing values) follow the OS live.
 */
export function resolveVariantMode(mode?: ThemeMode): VariantMode {
  if (mode === 'dark' || mode === 'oled') return 'dark';
  if (mode === 'light') return 'light';
  return systemPrefersDark() ? 'dark' : 'light';
}

/** Preview swatches for the theme picker, taken from a variant's palette. */
export function themePreview(
  theme: ThemeOption,
  mode: VariantMode,
  oled = false
): { bg: string; sidebar: string; surface: string; userBubble: string; accent: string } {
  const p = theme[mode];
  return {
    bg: oled ? '#000000' : p.main,
    sidebar: oled ? '#000000' : p.sidebar,
    surface: oled ? '#080808' : p.surface,
    userBubble: p.user,
    accent: p.accent,
  };
}

export function applyTheme(themeId?: ThemeId, themeMode?: ThemeMode) {
  const id = normalizeThemeId(themeId);
  const mode = resolveVariantMode(themeMode);
  const darkPalette = THEMES.find((t) => t.id === id)!.dark;
  const palette = themeMode === 'oled'
    ? {
        ...darkPalette,
        main: '#000000',
        sidebar: '#000000',
        panel: '#000000',
        surface: '#080808',
        elevated: '#111111',
        input: '#090909',
        borderSubtle: '#111111',
        border: '#1d1d1d',
        borderStrong: '#333333',
        codeBg: '#000000',
        codeHeader: '#080808',
        codeInlineBg: '#171717',
        // Dark theme families use intentionally dim secondary labels. Pure
        // black OLED surfaces reduce their contrast further, so lift semantic
        // text tones to shared readable values while keeping theme accents.
        textPrimary: '#f4f4f5',
        textSecondary: '#d4d4d8',
        textMuted: '#a1a1aa',
        textFaint: '#85858d',
        synComment: '#85858d',
        synPunct: '#b0b0b8',
        scroll: '#333333',
        scrollHover: '#555555',
        shimmerBase: '#85858d',
        shimmerPeak: '#f4f4f5',
      }
    : THEMES.find((t) => t.id === id)![mode];
  const root = document.documentElement;

  root.setAttribute('data-theme', id);
  root.setAttribute('data-mode', mode);
  root.style.colorScheme = mode;

  for (const key of Object.keys(VAR_MAP) as (keyof PaletteVars)[]) {
    root.style.setProperty(VAR_MAP[key], palette[key]);
  }

  if (window.electronAPI?.setTitleBarTheme) {
    window.electronAPI.setTitleBarTheme({
      color: '#00000000',
      symbolColor: palette.textMuted,
      backgroundColor: palette.main,
      // Pin the native window frame to the resolved variant for explicit
      // modes. In 'auto' we ask the main process to follow the OS instead —
      // pinning it would freeze prefers-color-scheme and break live switching.
      dark: mode === 'dark',
      followSystem: themeMode === 'auto' || themeMode === undefined,
    });
  }
}

/** Applies UI-level preferences that live beside the color theme. */
export function applyUiPreferences({
  fontFamily,
  highContrastText,
  smoothCursor,
}: {
  fontFamily?: FontId;
  highContrastText?: boolean;
  smoothCursor?: boolean;
}) {
  const root = document.documentElement;
  const font = FONTS.find((f) => f.id === fontFamily)?.stack ?? FONTS[0].stack;
  root.style.setProperty('--th-font', font);
  // Fetch the family's stylesheet chunk on first use; --th-font already
  // names it, so text swaps in when the font finishes loading.
  ensureFontLoaded(fontFamily);
  if (highContrastText) {
    root.setAttribute('data-contrast', 'high');
  } else {
    root.removeAttribute('data-contrast');
  }
  if (smoothCursor === false) {
    root.removeAttribute('data-smooth-caret');
  } else {
    root.setAttribute('data-smooth-caret', 'on');
  }
}
