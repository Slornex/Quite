/**
 * Shared helpers for checking GitHub Releases. Used by the renderer's
 * browser-preview update fallback and by the Electron main-process updater.
 * Keep this module free of renderer-only APIs (window, document, localStorage)
 * so it can be bundled into both processes.
 */

export const GITHUB_REPO = 'slornex/Quite';
export const GITHUB_LATEST_RELEASE_URL = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;
export const GITHUB_RELEASES_PAGE = `https://github.com/${GITHUB_REPO}/releases/latest`;

export interface GitHubRelease {
  tag_name?: string;
  body?: string | null;
  html_url?: string;
  assets?: Array<{ name?: string; browser_download_url?: string; digest?: string | null }>;
}

/** Numeric semver-ish compare: returns >0 if a is newer than b. */
export function compareVersions(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

/** Fetches the latest GitHub release, or null on any failure. */
export async function fetchLatestRelease(): Promise<GitHubRelease | null> {
  try {
    const res = await fetch(GITHUB_LATEST_RELEASE_URL, {
      headers: { Accept: 'application/vnd.github+json' },
      // A hung connection must not stall callers indefinitely — in the main
      // process it would hold the updater's checkInFlight guard for minutes.
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) return null;
    return (await res.json()) as GitHubRelease;
  } catch {
    return null;
  }
}

/** Finds the Windows installer asset in a release, if present. */
export function findWindowsAsset(
  release: GitHubRelease
): { name?: string; browser_download_url?: string; digest?: string | null } | undefined {
  if (!Array.isArray(release.assets)) return undefined;
  // Prefer the known installer artifact name; a generic .exe match could
  // pick up an uninstaller or helper binary shipped alongside it.
  const exact = release.assets.find(
    (a) => String(a?.name || '').toLowerCase() === 'quite.exe'
  );
  if (exact) return exact;
  return release.assets.find((a) => String(a?.name || '').toLowerCase().endsWith('.exe'));
}

/** Normalizes GitHub's release-asset digest and rejects missing/invalid values. */
export function parseGitHubSha256(digest?: string | null): string | null {
  const match = /^sha256:([a-f0-9]{64})$/i.exec(digest || '');
  return match?.[1].toLowerCase() ?? null;
}

export function matchesSha256(actualHex: string, expectedHex: string): boolean {
  return /^[a-f0-9]{64}$/i.test(actualHex) &&
    /^[a-f0-9]{64}$/i.test(expectedHex) &&
    actualHex.toLowerCase() === expectedHex.toLowerCase();
}
