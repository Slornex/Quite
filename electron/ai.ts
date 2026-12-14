import { app, ipcMain } from 'electron';
import path from 'path';
import fs from 'fs';
import { isTrustedIpcEvent } from './security';

// --- AI request proxy ------------------------------------------------------
// The renderer is subject to CORS, and many local OpenAI-compatible servers
// (Ollama wrappers, copilot-api, llama.cpp, …) reject the browser preflight.
// Requests therefore go through the main process, which is not a browser.
export interface AiProxyPayload {
  id?: string;
  url: string;
  headers: Record<string, string>;
  body: string;
}

/* ------------------------------------------------------------------------ */
/* SSRF guard — the proxy only forwards to origins that match a configured   */
/* provider endpoint, so compromised renderer code cannot aim it at         */
/* arbitrary hosts (localhost services, metadata endpoints, etc.).          */
/* ------------------------------------------------------------------------ */

interface AllowedTarget {
  origin: string;
  /** Path prefix of the configured baseUrl; '' means any path on the origin. */
  basePath: string;
}

function normalizeTarget(raw: string): AllowedTarget | null {
  let url = raw.trim();
  if (!url) return null;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(url)) url = `http://${url}`;
  try {
    const parsed = new URL(url.replace(/\/+$/, ''));
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return {
      origin: parsed.origin,
      basePath: parsed.pathname.replace(/\/+$/, ''),
    };
  } catch {
    return null;
  }
}

// The endpoint lists only change when the user edits settings, so the parsed
// allowlist is cached and rebuilt only when one of the files' mtime changes.
let allowedTargetsCache: { signature: string; targets: AllowedTarget[] } | null = null;

function allowedAiTargets(): AllowedTarget[] {
  const dir = app.getPath('userData');
  const files = ['settings.json', 'quite_db.json'].map((f) => path.join(dir, f));
  let signature = '';
  for (const p of files) {
    try {
      signature += `${fs.statSync(p).mtimeMs};`;
    } catch {
      signature += 'x;';
    }
  }
  if (allowedTargetsCache?.signature === signature) {
    return allowedTargetsCache.targets;
  }

  const targets: AllowedTarget[] = [];
  // settings.json holds endpoints directly; quite_db.json nests them under
  // settings (legacy/backup location).
  for (const p of files) {
    try {
      if (!fs.existsSync(p)) continue;
      const data = JSON.parse(fs.readFileSync(p, 'utf-8'));
      const endpoints = data?.endpoints ?? data?.settings?.endpoints;
      if (!Array.isArray(endpoints)) continue;
      for (const ep of endpoints) {
        const target = normalizeTarget(String(ep?.baseUrl ?? ''));
        if (target) targets.push(target);
      }
    } catch {
      // Unreadable/corrupt file — skip it.
    }
  }
  allowedTargetsCache = { signature, targets };
  return targets;
}

function isAllowedAiUrl(raw: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
  const path = parsed.pathname;
  return allowedAiTargets().some(
    (t) =>
      t.origin === parsed.origin &&
      (t.basePath === '' ||
        path === t.basePath ||
        path.startsWith(t.basePath + '/'))
  );
}

const BLOCKED_MESSAGE =
  'Request blocked: URL does not match a configured provider endpoint.';

const MAX_REDIRECTS = 5;

// Headers that carry no credentials and are safe to forward when a redirect
// crosses to a different origin.
const CROSS_ORIGIN_SAFE_HEADERS = new Set([
  'content-type',
  'accept',
  'accept-language',
]);

type ProxyFetchResult = { response: Response } | { error: string };

/**
 * fetch() that never leaves the allowlist: redirects are followed manually
 * (up to MAX_REDIRECTS) and every hop — including each Location target — must
 * pass isAllowedAiUrl. Credential headers are dropped when a redirect
 * crosses to a different origin.
 */
async function fetchAllowedAiUrl(
  url: string,
  headers: Record<string, string>,
  body: string,
  signal?: AbortSignal
): Promise<ProxyFetchResult> {
  let current = url;
  let currentHeaders = { ...headers };

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!isAllowedAiUrl(current)) {
      return {
        error:
          hop === 0
            ? BLOCKED_MESSAGE
            : 'Request blocked: redirect target is not a configured provider endpoint.',
      };
    }

    const response = await fetch(current, {
      method: 'POST',
      headers: currentHeaders,
      body,
      signal,
      redirect: 'manual',
    });

    if (response.status < 300 || response.status >= 400) {
      return { response };
    }

    const location = response.headers.get('location');
    response.body?.cancel().catch(() => {});
    if (!location) return { response };

    let next: URL;
    try {
      next = new URL(location, current);
    } catch {
      return { error: 'Request blocked: redirect has an invalid Location.' };
    }
    if (next.origin !== new URL(current).origin) {
      // Cross-origin redirect: the target is a different (allowlisted)
      // provider, so every credential-bearing header must be dropped —
      // Authorization alone misses api-key / x-api-key style auth.
      currentHeaders = Object.fromEntries(
        Object.entries(currentHeaders).filter(([k]) =>
          CROSS_ORIGIN_SAFE_HEADERS.has(k.toLowerCase())
        )
      );
    }
    current = next.toString();
  }

  return { error: 'Request failed: too many redirects.' };
}

const activeAiRequests = new Map<string, AbortController>();

ipcMain.handle('ai:request', async (event, payload: AiProxyPayload) => {
  if (!isTrustedIpcEvent(event)) {
    return { ok: false, status: 0, text: '', error: 'Untrusted app frame.' };
  }
  try {
    const result = await fetchAllowedAiUrl(
      payload.url,
      payload.headers,
      payload.body
    );
    if ('error' in result) {
      return { ok: false, status: 0, text: '', error: result.error };
    }
    const response = result.response;
    const text = await response.text();
    return { ok: response.ok, status: response.status, text };
  } catch (err: any) {
    return {
      ok: false,
      status: 0,
      text: '',
      error: err?.message || 'Request failed',
    };
  }
});

ipcMain.on('ai:start', async (event, payload: AiProxyPayload) => {
  if (!isTrustedIpcEvent(event)) return;
  const id = payload.id || `ai-${Date.now()}`;
  const controller = new AbortController();
  activeAiRequests.set(id, controller);

  const send = (channel: string, data: Record<string, unknown>) => {
    if (!event.sender.isDestroyed()) {
      event.sender.send(channel, { id, ...data });
    }
  };

  try {
    const result = await fetchAllowedAiUrl(
      payload.url,
      payload.headers,
      payload.body,
      controller.signal
    );
    if ('error' in result) {
      send('ai:error', { message: result.error });
      return;
    }
    const response = result.response;

    if (!response.ok) {
      const text = await response.text().catch(() => '');
      send('ai:error', {
        message: `API Error (${response.status}): ${text}`,
      });
      return;
    }

    if (!response.body) {
      send('ai:chunk', { text: await response.text() });
      send('ai:done', {});
      return;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      send('ai:chunk', { text: decoder.decode(value, { stream: true }) });
    }
    const tail = decoder.decode();
    if (tail) send('ai:chunk', { text: tail });
    send('ai:done', {});
  } catch (err: any) {
    if (controller.signal.aborted) {
      send('ai:aborted', {});
    } else {
      send('ai:error', { message: err?.message || 'Request failed' });
    }
  } finally {
    activeAiRequests.delete(id);
  }
});

ipcMain.on('ai:abort', (event, id: string) => {
  if (!isTrustedIpcEvent(event)) return;
  activeAiRequests.get(id)?.abort();
  activeAiRequests.delete(id);
});
