import { ipcMain } from 'electron';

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

const activeAiRequests = new Map<string, AbortController>();

ipcMain.handle('ai:request', async (_event, payload: AiProxyPayload) => {
  try {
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
