import { ThemeId } from '../types';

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
    id: 'forest',
    name: 'Forest',
    description: 'Deep pine greens with crisp emerald accents.',
    mode: 'dark',
    preview: {
      bg: '#101915',
      sidebar: '#0a110e',
      surface: '#192821',
      userBubble: '#1c3d2f',
      accent: '#10b981',
    },
  },
  {
    id: 'sky',
    name: 'Sky',
    description: 'Twilight slate-blue with bright sky highlights.',
    mode: 'dark',
    preview: {
      bg: '#0f1722',
      sidebar: '#090f17',
      surface: '#182536',
      userBubble: '#1e3a5f',
      accent: '#38bdf8',
    },
  },
  {
    id: 'midnight',
    name: 'Midnight',
    description: 'Rich indigo-violet with soft lavender glow.',
    mode: 'dark',
    preview: {
      bg: '#13131f',
      sidebar: '#0c0c15',
      surface: '#1e1e30',
      userBubble: '#312e81',
      accent: '#a78bfa',
    },
  },
  {
    id: 'ocean',
    name: 'Ocean',
    description: 'Abyssal deep-sea teal with cyan accents.',
    mode: 'dark',
    preview: {
      bg: '#0d181c',
      sidebar: '#081014',
      surface: '#15272e',
      userBubble: '#155e75',
      accent: '#22d3ee',
    },
  },
  {
    id: 'sunset',
    name: 'Sunset',
    description: 'Warm plum dusk with vibrant rose highlights.',
    mode: 'dark',
    preview: {
      bg: '#1a1216',
      sidebar: '#120b0e',
      surface: '#281b21',
      userBubble: '#6b2137',
      accent: '#fb7185',
    },
  },
  {
    id: 'espresso',
    name: 'Espresso',
    description: 'Warm roasted coffee tones with amber gold.',
    mode: 'dark',
    preview: {
      bg: '#191512',
      sidebar: '#110e0c',
      surface: '#28211c',
      userBubble: '#573c26',
      accent: '#f59e0b',
    },
  },
  {
    id: 'nord',
    name: 'Nord',
    description: 'Modern Arctic frost slate with cool ice blue.',
    mode: 'dark',
    preview: {
      bg: '#2e3440',
      sidebar: '#242933',
      surface: '#3b4252',
      userBubble: '#434c5e',
      accent: '#88c0d0',
    },
  },
  {
    id: 'sky-light',
    name: 'Sky Breeze',
    description: 'Crisp airy daylight with clear sky blue.',
    mode: 'light',
    preview: {
      bg: '#f4f8fc',
      sidebar: '#e8f0f8',
      surface: '#ffffff',
      userBubble: '#0284c7',
      accent: '#0284c7',
    },
  },
  {
    id: 'light',
    name: 'Paper',
    description: 'Minimalist warm-white light workspace.',
    mode: 'light',
    preview: {
      bg: '#fafafa',
      sidebar: '#f1f1f4',
      surface: '#ffffff',
      userBubble: '#18181b',
      accent: '#059669',
    },
  },
];

export function applyTheme(themeId?: ThemeId) {
  const id = themeId || 'dark';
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
    });
  }
}
