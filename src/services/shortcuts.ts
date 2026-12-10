import { ShortcutConfig } from '../types';

export const defaultShortcuts: ShortcutConfig = {
  focusInput: '/',
  modelSelector: 'RightAlt',
  toggleSidebar: 'Ctrl+D',
  openSettings: 'Ctrl+,',
  newChat: 'Ctrl+N',
  toggleMap: 'Ctrl+M',
  focusMapSearch: '/',
  compactMode: 'Ctrl+K',
  alwaysOnTop: 'Ctrl+L',
  compress: 'Ctrl+.',
  searchChats: 'Ctrl+/',
  copyLastReply: 'Ctrl+Shift+C',
  exportChat: 'Ctrl+E',
  nextChat: 'Ctrl+Shift+]',
  prevChat: 'Ctrl+Shift+[',
};

// Merge saved shortcuts over defaults, applying migrations for keys whose
// defaults were repurposed (e.g. Ctrl+L moved from compact to always-on-top).
export function resolveShortcuts(saved?: Partial<ShortcutConfig> | null): ShortcutConfig {
  const merged = { ...defaultShortcuts, ...(saved || {}) };
  if (merged.compactMode === 'Ctrl+L') {
    merged.compactMode = defaultShortcuts.compactMode;
  }
  return merged;
}

const MODIFIER_KEYS = ['control', 'meta', 'alt', 'shift'];

const normalizeToken = (token: string): string => token.trim().toLowerCase();

export function matchShortcut(e: KeyboardEvent, combo: string): boolean {
  if (!combo || !combo.trim()) return false;

  const parts = combo.split('+').map((p) => p.trim()).filter(Boolean);
  if (parts.length === 0) return false;

  const keyToken = normalizeToken(parts[parts.length - 1]);

  // Dedicated right/left Alt (e.code based, since e.key is just "Alt").
  // AltGr shows up as Ctrl+Alt, so extra modifiers must not match.
  if (keyToken === 'rightalt' || keyToken === 'leftalt') {
    const expected = keyToken === 'rightalt' ? 'AltRight' : 'AltLeft';
    return e.code === expected && !e.ctrlKey && !e.metaKey && !e.shiftKey;
  }

  if (MODIFIER_KEYS.includes(keyToken)) return false;

  const mods = parts.slice(0, -1).map(normalizeToken);
  const ctrl = mods.includes('ctrl') || mods.includes('control');
  const meta =
    mods.includes('cmd') ||
    mods.includes('meta') ||
    mods.includes('super') ||
    mods.includes('win');
  const alt = mods.includes('alt');
  const shift = mods.includes('shift');

  if (e.ctrlKey !== ctrl) return false;
  if (e.metaKey !== meta) return false;
  if (e.altKey !== alt) return false;
  if (e.shiftKey !== shift) return false;

  if (keyToken === 'space') return e.key === ' ' || e.key === 'Spacebar';
  if (keyToken === 'esc' || keyToken === 'escape') return e.key === 'Escape';

  return e.key.toLowerCase() === keyToken;
}

// Turn a captured keyboard event into a serializable combo string like "Ctrl+Shift+K".
export function comboFromEvent(e: KeyboardEvent): string {
  if (e.code === 'AltRight') return 'RightAlt';
  if (e.code === 'AltLeft') return 'LeftAlt';
  if (MODIFIER_KEYS.includes(e.key.toLowerCase())) return '';

  const parts: string[] = [];
  if (e.ctrlKey) parts.push('Ctrl');
  if (e.metaKey) parts.push('Cmd');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey) parts.push('Shift');

  let key = e.key;
  if (key === ' ') key = 'Space';
  else if (key.length === 1) key = key.toUpperCase();
  else key = key.charAt(0).toUpperCase() + key.slice(1);

  parts.push(key);
  return parts.join('+');
}

// Human-friendly label for a combo, e.g. "RightAlt" -> "Right Alt".
export function displayCombo(combo: string): string {
  if (!combo) return 'Not set';
  return combo
    .split('+')
    .map((p) => {
      const t = p.trim();
      if (t === 'RightAlt') return 'Right Alt';
      if (t === 'LeftAlt') return 'Left Alt';
      if (t === 'Ctrl') return 'Ctrl';
      if (t === 'Cmd') return '⌘';
      if (t === 'Esc') return 'Esc';
      return t;
    })
    .join(' + ');
}