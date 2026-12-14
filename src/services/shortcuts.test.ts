import { describe, expect, it } from 'vitest';
import { canonicalCombo, comboFromEvent, matchShortcut } from './shortcuts';

function keyEvent(
  key: string,
  opts: Partial<{
    ctrlKey: boolean;
    metaKey: boolean;
    altKey: boolean;
    shiftKey: boolean;
    code: string;
  }> = {}
): KeyboardEvent {
  return {
    key,
    code: opts.code ?? '',
    ctrlKey: opts.ctrlKey ?? false,
    metaKey: opts.metaKey ?? false,
    altKey: opts.altKey ?? false,
    shiftKey: opts.shiftKey ?? false,
  } as KeyboardEvent;
}

describe('matchShortcut', () => {
  it('matches plain combos', () => {
    expect(matchShortcut(keyEvent('n', { ctrlKey: true }), 'Ctrl+N')).toBe(true);
    expect(matchShortcut(keyEvent('n'), 'Ctrl+N')).toBe(false);
    expect(matchShortcut(keyEvent('N', { ctrlKey: true, shiftKey: true }), 'Ctrl+N')).toBe(false);
  });

  it('matches shifted punctuation via the unshifted key (US layout)', () => {
    // Ctrl+Shift+[ produces '{' on a US keyboard.
    expect(
      matchShortcut(keyEvent('{', { ctrlKey: true, shiftKey: true }), 'Ctrl+Shift+[')
    ).toBe(true);
    expect(
      matchShortcut(keyEvent('}', { ctrlKey: true, shiftKey: true }), 'Ctrl+Shift+]')
    ).toBe(true);
    expect(
      matchShortcut(keyEvent('<', { ctrlKey: true, shiftKey: true }), 'Ctrl+Shift+,')
    ).toBe(true);
    expect(
      matchShortcut(keyEvent('>', { ctrlKey: true, shiftKey: true }), 'Ctrl+Shift+.')
    ).toBe(true);
  });

  it('still matches literally stored shifted combos', () => {
    expect(
      matchShortcut(keyEvent('{', { ctrlKey: true, shiftKey: true }), 'Ctrl+Shift+{')
    ).toBe(true);
  });

  it('does not confuse shifted punctuation across keys', () => {
    expect(
      matchShortcut(keyEvent('{', { ctrlKey: true, shiftKey: true }), 'Ctrl+Shift+]')
    ).toBe(false);
    // Unshifted bracket without Shift must not match a Shift combo.
    expect(
      matchShortcut(keyEvent('[', { ctrlKey: true }), 'Ctrl+Shift+[')
    ).toBe(false);
  });

  it('handles special keys', () => {
    expect(matchShortcut(keyEvent(' '), 'Space')).toBe(true);
    expect(matchShortcut(keyEvent('/'), '/')).toBe(true);
    expect(matchShortcut(keyEvent('Escape'), 'Esc')).toBe(true);
    expect(matchShortcut(keyEvent('Escape'), 'escape')).toBe(true);
  });

  it('matches dedicated Alt keys by e.code', () => {
    expect(
      matchShortcut(keyEvent('Alt', { code: 'AltRight' }), 'RightAlt')
    ).toBe(true);
    // Browsers report altKey=true on the Alt key's own keydown.
    expect(
      matchShortcut(keyEvent('Alt', { code: 'AltRight', altKey: true }), 'RightAlt')
    ).toBe(true);
    expect(
      matchShortcut(keyEvent('Alt', { code: 'AltLeft', altKey: true }), 'LeftAlt')
    ).toBe(true);
    // AltGr arrives as Ctrl+Alt and must not match.
    expect(
      matchShortcut(
        keyEvent('Alt', { code: 'AltRight', ctrlKey: true, altKey: true }),
        'RightAlt'
      )
    ).toBe(false);
    expect(
      matchShortcut(keyEvent('Alt', { code: 'AltRight', shiftKey: true }), 'RightAlt')
    ).toBe(false);
  });
});

describe('comboFromEvent', () => {
  it('serializes shifted punctuation to the canonical unshifted key', () => {
    expect(
      comboFromEvent(keyEvent('{', { ctrlKey: true, shiftKey: true }))
    ).toBe('Ctrl+Shift+[');
    expect(
      comboFromEvent(keyEvent('}', { ctrlKey: true, shiftKey: true }))
    ).toBe('Ctrl+Shift+]');
  });

  it('returns empty for bare modifiers and RightAlt for AltRight', () => {
    expect(comboFromEvent(keyEvent('Shift', { shiftKey: true }))).toBe('');
    expect(comboFromEvent(keyEvent('Alt', { code: 'AltRight' }))).toBe('RightAlt');
  });
});

describe('canonicalCombo', () => {
  it('normalizes modifier aliases, order, and shifted keys', () => {
    expect(canonicalCombo('Ctrl+Shift+[')).toBe('ctrl+shift+[');
    expect(canonicalCombo('Shift+Ctrl+{')).toBe('ctrl+shift+[');
    expect(canonicalCombo('Control+K')).toBe('ctrl+k');
    expect(canonicalCombo('Cmd+K')).toBe('meta+k');
    expect(canonicalCombo('')).toBe('');
  });
});
