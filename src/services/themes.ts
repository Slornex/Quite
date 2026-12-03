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
      bg: '#212121',
      sidebar: '#171717',
      surface: '#2a2a2a',
      userBubble: '#374151',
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
      userBubble: '#1c3b2e',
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
      bg: '#12121c',
      sidebar: '#0b0b12',
      surface: '#1c1c2b',
      userBubble: '#312e81',
      accent: '#8b5cf6',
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
      accent: '#06b6d4',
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
      userBubble: '#4c566a',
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
      sidebar: '#e7eff8',
      surface: '#ffffff',
      userBubble: '#0284c7',
      accent: '#0ea5e9',
    },
  },
  {
    id: 'light',
    name: 'Paper',
    description: 'Minimalist warm-white light workspace.',
    mode: 'light',
    preview: {
      bg: '#fafafa',
      sidebar: '#f1f1f3',
      surface: '#ffffff',
      userBubble: '#18181b',
      accent: '#10b981',
    },
  },
];
