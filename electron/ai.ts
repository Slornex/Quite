import { app, ipcMain } from 'electron';
import path from 'path';
import fs from 'fs';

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

function normalizeOrigin(raw: string): string | null {
  let url = raw.trim();
  if (!url) return null;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(url)) url = `http://${url}`;
  try {
    const parsed = new URL(url.replace(/\/+$/, ''));
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

function allowedAiOrigins(): Set<string> {
  const origins = new Set<string>();
  const dir = app.getPath('userData');
  // settings.json holds endpoints directly; quite_db.json nests them under
  // settings (legacy/backup location).
  for (const file of ['settings.json', 'quite_db.json']) {
    try {
      const p = path.join(dir, file);
      if (!fs.existsSync(p)) continue;
      const data = JSON.parse(fs.readFileSync(p, 'utf-8'));
      const endpoints = data?.endpoints ?? data?.settings?.endpoints;
      if (!Array.isArray(endpoints)) continue;
      for (const ep of endpoints) {
        const origin = normalizeOrigin(String(ep?.baseUrl ?? ''));
        if (origin) origins.add(origin);
      }
    } catch {
      // Unreadable/corrupt file — skip it.
    }
  }
  return origins;
}

function isAllowedAiUrl(raw: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
  return allowedAiOrigins().has(parsed.origin);
}

const BLOCKED_PAYLOAD = {
  ok: false,
  status: 0,
  text: '',
  error: 'Request blocked: URL does not match a configured provider endpoint.',
};

const activeAiRequests = new Map<string, AbortController>();

ipcMain.handle('ai:request', async (_event, payload: AiProxyPayload) => {
  try {
    if (!isAllowedAiUrl(payload.url)) return BLOCKED_PAYLOAD;
    const response = await fetch(payload.url, {
      method: 'POST',
      headers: payload.headers,
      body: payload.body,
    });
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
  const id = payload.id || `ai-${Date.now()}`;
  const controller = new AbortController();
  activeAiRequests.set(id, controller);

  const send = (channel: string, data: Record<string, unknown>) => {
    if (!event.sender.isDestroyed()) {
      event.sender.send(channel, { id, ...data });
    }
  };

  try {
    if (!isAllowedAiUrl(payload.url)) {
      send('ai:error', { message: BLOCKED_PAYLOAD.error });
      return;
    }
    const response = await fetch(payload.url, {
      method: 'POST',
      headers: payload.headers,
      body: payload.body,
      signal: controller.signal,
    });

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

ipcMain.on('ai:abort', (_event, id: string) => {
  activeAiRequests.get(id)?.abort();
  activeAiRequests.delete(id);
});
