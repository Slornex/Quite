import { FontId, ThemeId, ThemeMode } from '../types';

export interface ThemeOption {
  id: ThemeId;
  name: string;
  description: string;
  mode: 'dark' | 'light';
  preview: {
    bg: string;
    sidebar: string;
    surface: string;
    userBubble: string;
    accent: string;
  };
}

export const THEMES: ThemeOption[] = [
  {
    id: 'dark',
    name: 'Obsidian',
    description: 'Classic neutral charcoal dark theme.',
    mode: 'dark',
    preview: {
      bg: '#1c1c1e',
      sidebar: '#141416',
      surface: '#262629',
      userBubble: '#2b3648',
      accent: '#10b981',
    },
  },
  {
    id: 'graphite',
    name: 'Graphite',
    description: 'Cool neutral slate with a calm sky-blue accent.',
    mode: 'dark',
    preview: {
      bg: '#15171d',
      sidebar: '#0f1116',
      surface: '#222733',
      userBubble: '#2b3550',
      accent: '#60a5fa',
    },
  },
  {
    id: 'aurora',
    name: 'Aurora',
    description: 'Deep indigo night with soft violet highlights.',
    mode: 'dark',
    preview: {
      bg: '#101223',
      sidebar: '#0a0c1a',
      surface: '#1d2140',
      userBubble: '#33306b',
      accent: '#a78bfa',
    },
  },
  {
    id: 'light',
    name: 'Paper',
    description: 'Warm minimal light workspace with indigo accents.',
    mode: 'light',
    preview: {
      bg: '#f7f7f9',
      sidebar: '#efeff3',
      surface: '#ffffff',
      userBubble: '#e0e7ff',
      accent: '#4f46e5',
    },
  },
  {
    id: 'breeze',
    name: 'Breeze',
    description: 'Crisp cool daylight with clear sky-blue accents.',
    mode: 'light',
    preview: {
      bg: '#f2f6fa',
      sidebar: '#e9f0f7',
      surface: '#ffffff',
      userBubble: '#d7e6fb',
      accent: '#0284c7',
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
    id: 'serif',
    name: 'Serif',
    stack: "Georgia, 'Times New Roman', 'Iowan Old Style', serif",
  },
  {
    id: 'mono',
    name: 'Mono',
    stack: "ui-monospace, 'SF Mono', 'Cascadia Code', Menlo, Consolas, monospace",
  },
];

export function isThemeId(value: unknown): value is ThemeId {
  return THEMES.some((t) => t.id === value);
}

function themeModeOf(id: ThemeId): 'dark' | 'light' {
  return THEMES.find((t) => t.id === id)?.mode ?? 'dark';
}

function systemPrefersDark(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  );
}

/**
 * Resolves the theme actually applied for the given settings. 'auto' follows
 * the OS and falls back to the closest matching theme; an explicit mode pins
 * the scheme (switching to the default theme of that mode when needed).
 */
export function resolveThemeId(
  theme: ThemeId | undefined,
  mode: ThemeMode | undefined
): ThemeId {
  const selected: ThemeId = isThemeId(theme) ? theme : 'dark';
  const selectedMode = themeModeOf(selected);

  if (!mode || mode === 'auto') {
    if (!mode) return selected; // legacy settings: honour the stored theme
    const dark = systemPrefersDark();
    if (dark) return selectedMode === 'dark' ? selected : 'dark';
    return selectedMode === 'light' ? selected : 'light';
  }
  if (mode === 'dark') return selectedMode === 'dark' ? selected : 'dark';
  return selectedMode === 'light' ? selected : 'light';
}

export function applyTheme(themeId?: ThemeId, themeMode?: ThemeMode) {
  const id = isThemeId(themeId) ? themeId : 'dark';
  const root = document.documentElement;
  root.setAttribute('data-theme', id);

  if (window.electronAPI?.setTitleBarTheme) {
    const styles = getComputedStyle(root);
    const mainBg = styles.getPropertyValue('--th-main').trim() || '#1c1c1e';
    const symbolColor = styles.getPropertyValue('--th-text-muted').trim() || '#a1a1aa';
    window.electronAPI.setTitleBarTheme({
      color: '#00000000',
      symbolColor,
      backgroundColor: mainBg,
      // Pin the native window frame to the resolved theme for explicit modes.
      // In 'auto' we ask the main process to follow the OS instead — pinning
      // it would freeze prefers-color-scheme and break live OS switching.
      dark: themeModeOf(id) === 'dark',
      followSystem: themeMode === 'auto',
    });
  }
}

/** Applies UI-level preferences that live beside the color theme. */
export function applyUiPreferences({
  fontFamily,
  highContrastText,
}: {
  fontFamily?: FontId;
  highContrastText?: boolean;
}) {
  const root = document.documentElement;
  const font = FONTS.find((f) => f.id === fontFamily)?.stack ?? FONTS[0].stack;
  root.style.setProperty('--th-font', font);
  if (highContrastText) {
    root.setAttribute('data-contrast', 'high');
  } else {
    root.removeAttribute('data-contrast');
  }
}
