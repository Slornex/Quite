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
  nextChat: 'Ctrl+[',
  prevChat: 'Ctrl+]',
};

// Merge saved shortcuts over defaults, applying migrations for keys whose
// defaults were repurposed (e.g. Ctrl+L moved from compact to always-on-top).
export function resolveShortcuts(saved?: Partial<ShortcutConfig> | null): ShortcutConfig {
  const merged = { ...defaultShortcuts, ...(saved || {}) };
  if (merged.compactMode === 'Ctrl+L') {
    merged.compactMode = defaultShortcuts.compactMode;
  }
  if (merged.nextChat === 'Ctrl+Shift+]') merged.nextChat = defaultShortcuts.nextChat;
  if (merged.prevChat === 'Ctrl+Shift+[') merged.prevChat = defaultShortcuts.prevChat;
  return merged;
}

const MODIFIER_KEYS = ['control', 'meta', 'alt', 'shift'];

const normalizeToken = (token: string): string => token.trim().toLowerCase();

// US-layout shifted punctuation -> the unshifted key that produced it.
// Ctrl+Shift+[ reports e.key '{', so combos must compare on the base key.
const UNSHIFT_US: Record<string, string> = {
  '~': '`', '!': '1', '@': '2', '#': '3', '$': '4', '%': '5',
  '^': '6', '&': '7', '*': '8', '(': '9', ')': '0',
  '_': '-', '+': '=', '{': '[', '}': ']', '|': '\\',
  ':': ';', '"': "'", '<': ',', '>': '.', '?': '/',
};

const unshiftKey = (key: string): string => UNSHIFT_US[key] ?? key;

interface ParsedCombo {
  ctrl: boolean;
  meta: boolean;
  alt: boolean;
  shift: boolean;
  /** Lowercased, unshift-normalized final key token ('rightalt'/'leftalt' kept as-is). */
  key: string;
  /** Raw last token before normalization (for special keys like space/escape). */
  rawKey: string;
}

function parseCombo(combo: string): ParsedCombo | null {
  const parts = combo.split('+').map((p) => p.trim()).filter(Boolean);
  if (parts.length === 0) return null;

  const rawKey = parts[parts.length - 1];
  const keyToken = normalizeToken(rawKey);
  const mods = parts.slice(0, -1).map(normalizeToken);

  return {
    ctrl: mods.includes('ctrl') || mods.includes('control'),
    meta:
      mods.includes('cmd') ||
      mods.includes('meta') ||
      mods.includes('super') ||
      mods.includes('win'),
    alt: mods.includes('alt'),
    shift: mods.includes('shift'),
    key: unshiftKey(keyToken),
    rawKey: keyToken,
  };
}

/** Canonical form for equality checks: sorted modifiers + normalized key. */
export function canonicalCombo(combo: string): string {
  const p = parseCombo(combo);
  if (!p) return '';
  const mods: string[] = [];
  if (p.ctrl) mods.push('ctrl');
  if (p.meta) mods.push('meta');
  if (p.alt) mods.push('alt');
  if (p.shift) mods.push('shift');
  mods.push(p.key);
  return mods.join('+');
}

export function matchShortcut(e: KeyboardEvent, combo: string): boolean {
  if (!combo || !combo.trim()) return false;

  const parsed = parseCombo(combo);
  if (!parsed) return false;

  // Dedicated right/left Alt (e.code based, since e.key is just "Alt").
  // Browsers report altKey=true on the Alt key's own keydown, so altKey is
  // intentionally not checked here. AltGr shows up as Ctrl+Alt, so the other
  // modifiers must still be clear for the combo to match.
  if (parsed.rawKey === 'rightalt' || parsed.rawKey === 'leftalt') {
    const expected = parsed.rawKey === 'rightalt' ? 'AltRight' : 'AltLeft';
    return (
      e.code === expected &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.shiftKey
    );
  }

  if (MODIFIER_KEYS.includes(parsed.rawKey)) return false;

  if (e.ctrlKey !== parsed.ctrl) return false;
  if (e.metaKey !== parsed.meta) return false;
  if (e.altKey !== parsed.alt) return false;
  if (e.shiftKey !== parsed.shift) return false;

  const lowered = unshiftKey(e.key).toLowerCase();

  if (parsed.rawKey === 'space') return e.key === ' ' || e.key === 'Spacebar';
  if (parsed.rawKey === 'esc' || parsed.rawKey === 'escape') return e.key === 'Escape';

  return lowered === parsed.key;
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

  let key = unshiftKey(e.key);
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
