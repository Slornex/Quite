import { describe, expect, it } from 'vitest';
import { compareVersions } from './releases';
import { normalizeBaseUrl } from './ai';
import { normalizeSettings, defaultSettings } from './storage';

describe('compareVersions', () => {
  it('orders semver-like versions', () => {
    expect(compareVersions('1.2.2', '1.2.1')).toBeGreaterThan(0);
    expect(compareVersions('1.2.1', '1.2.2')).toBeLessThan(0);
    expect(compareVersions('1.2.2', '1.2.2')).toBe(0);
    expect(compareVersions('2.0.0', '1.9.9')).toBeGreaterThan(0);
  });

  it('tolerates a leading v and missing segments', () => {
    expect(compareVersions('v1.2.2', '1.2.2')).toBe(0);
    expect(compareVersions('1.2', '1.2.0')).toBe(0);
    expect(compareVersions('1.10.0', '1.9.0')).toBeGreaterThan(0);
  });
});

describe('normalizeBaseUrl', () => {
  it('adds http:// when no scheme is present', () => {
    expect(normalizeBaseUrl('localhost:11434')).toBe('http://localhost:11434');
    expect(normalizeBaseUrl('192.168.1.5:8080/v1')).toBe('http://192.168.1.5:8080/v1');
  });

  it('keeps existing schemes and strips trailing slashes', () => {
    expect(normalizeBaseUrl('https://api.openai.com/v1/')).toBe('https://api.openai.com/v1');
    expect(normalizeBaseUrl('  http://example.com///  ')).toBe('http://example.com');
  });

  it('returns empty string for empty input', () => {
    expect(normalizeBaseUrl('')).toBe('');
    expect(normalizeBaseUrl('   ')).toBe('');
  });
});

describe('normalizeSettings', () => {
  it('returns defaults for null/undefined input', () => {
    const s = normalizeSettings(undefined);
    expect(s.theme).toBe(defaultSettings.theme);
    expect(s.endpoints).toEqual([]);
  });

  it('preserves themeMode auto/dark/light and falls back to dark', () => {
    // Regression: 'auto' used to be dropped to 'dark' on every load.
    expect(normalizeSettings({ themeMode: 'auto' } as never).themeMode).toBe('auto');
    expect(normalizeSettings({ themeMode: 'dark' } as never).themeMode).toBe('dark');
    expect(normalizeSettings({ themeMode: 'light' } as never).themeMode).toBe('light');
    expect(normalizeSettings({ themeMode: 'bogus' } as never).themeMode).toBe('dark');
  });

  it('normalizes an invalid theme id to the default', () => {
    expect(normalizeSettings({ theme: 'neon' } as never).theme).toBe(defaultSettings.theme);
    expect(normalizeSettings({ theme: 'aurora' } as never).theme).toBe('aurora');
  });

  it('merges compression settings with defaults', () => {
    const s = normalizeSettings({ compression: { keepRecentMessages: 5 } } as never);
    expect(s.compression?.keepRecentMessages).toBe(5);
    expect(s.compression?.mode).toBe(defaultCompressionMode());
  });
});

function defaultCompressionMode() {
  return defaultSettings.compression?.mode;
}
