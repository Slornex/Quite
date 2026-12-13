import { ChatMessage, EndpointConfig, ThinkingLevel } from '../types';
import { sessionKeys } from './keyStore';

export interface SendMessageOptions {
  endpoint: EndpointConfig;
  model: string;
  systemPrompt?: string;
  thinkingLevel?: ThinkingLevel;
  messages: ChatMessage[];
  onDelta?: (delta: string) => void;
  onThinkingDelta?: (delta: string) => void;
  /** Abort the in-flight request (streaming transports only). */
  signal?: AbortSignal;
}

/** Typing "none" (any case) means this provider needs no API key. */
const NO_KEY_SENTINEL = 'none';

/** Resolves the key to send, treating blank and "none" as no key at all. */
function resolveApiKey(endpoint: EndpointConfig): string {
  const raw =
    (endpoint.apiKey && endpoint.apiKey.trim()) || sessionKeys.get(endpoint.id) || '';
  const key = raw.trim();
  if (!key || key.toLowerCase() === NO_KEY_SENTINEL) return '';
  return key;
}

/**
 * Normalizes a user-entered base URL: trims it, adds http:// when no scheme is
 * given (common for local servers), and drops trailing slashes.
 */
export function normalizeBaseUrl(raw: string): string {
  let url = (raw || '').trim();
  if (!url) return '';
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(url)) {
    url = `http://${url}`;
  }
  return url.replace(/\/+$/, '');
}

/** Builds the chat completions URL, tolerating a base URL that already includes it. */
function chatCompletionsUrl(baseUrl: string): string {
  const base = normalizeBaseUrl(baseUrl);
  if (/\/chat\/completions$/i.test(base)) return base;
  return `${base}/chat/completions`;
}

function buildHeaders(endpoint: EndpointConfig): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  const resolvedKey = resolveApiKey(endpoint);

  if (resolvedKey) {
    headers['Authorization'] = `Bearer ${resolvedKey}`;
  }

  // Support OpenRouter custom referrers if using OpenRouter
  if (endpoint.baseUrl.includes('openrouter.ai')) {
    headers['HTTP-Referer'] = 'https://quite.app';
    headers['X-Title'] = 'Quite AI';
  }

  return headers;
}

// --- Transport -------------------------------------------------------------
// Renderer fetches are subject to CORS, and most local OpenAI-compatible
// servers reject the browser preflight. In Electron we proxy through the main
// process; in the Vite dev server we proxy through /__quite_proxy. Direct
// fetch remains the last resort.

interface HttpResult {
  ok: boolean;
  status: number;
  text: string;
  error?: string;
}

const DEV_PROXY_PATH = '/__quite_proxy';

function canUseDevProxy(): boolean {
  return (
    typeof window !== 'undefined' &&
    !window.electronAPI?.request &&
    Boolean(import.meta.env.DEV)
  );
}

function formatApiError(status: number, text: string): string {
  let message = text;
  try {
    const parsed = JSON.parse(text);
    message = parsed?.error?.message || parsed?.message || text;
  } catch {
    // Not JSON; keep the raw body.
  }
  if (!message) message = 'Request failed';
  return status ? `API Error (${status}): ${message}` : message;
}

async function httpPost(
  url: string,
  headers: Record<string, string>,
  body: string
): Promise<HttpResult> {
  if (typeof window !== 'undefined' && window.electronAPI?.request) {
    try {
      return await window.electronAPI.request({ url, headers, body });
    } catch (err: any) {
      return { ok: false, status: 0, text: '', error: err?.message || String(err) };
    }
  }

  if (canUseDevProxy()) {
    try {
      const response = await fetch(DEV_PROXY_PATH, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url, headers, body }),
      });
      return { ok: response.ok, status: response.status, text: await response.text() };
    } catch (err: any) {
      return { ok: false, status: 0, text: '', error: err?.message || String(err) };
    }
  }

  try {
    const response = await fetch(url, { method: 'POST', headers, body });
    return { ok: response.ok, status: response.status, text: await response.text() };
  } catch (err: any) {
    return { ok: false, status: 0, text: '', error: err?.message || String(err) };
  }
}

function readReasoning(value: unknown): string {
  if (typeof value === 'string') return value;
  if (!Array.isArray(value)) return '';
  return value
    .map((part: any) => typeof part?.text === 'string' ? part.text : '')
    .join('');
}

function extractReasoning(delta: any): string {
  for (const value of [delta?.reasoning_content, delta?.reasoning, delta?.analysis, delta?.reasoning_details]) {
    const text = readReasoning(value);
    if (text) return text;
  }
  return '';
}

/** Incremental SSE parser shared by every streaming transport. */
function createSseParser(onDelta: (delta: string) => void, onThinkingDelta?: (delta: string) => void) {
  let buffer = '';
  return (chunk: string) => {
    buffer += chunk;
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith(':')) continue;
      if (trimmed === 'data: [DONE]') continue;
      if (!trimmed.startsWith('data:')) continue;

      try {
        const data = JSON.parse(trimmed.slice(5).trimStart());
        const delta = data.choices?.[0]?.delta;
        const content = typeof delta?.content === 'string' ? delta.content : '';
        const reasoning = extractReasoning(delta);
        if (content) onDelta(content);
        if (reasoning) onThinkingDelta?.(reasoning);
      } catch {
        // Partial JSON or heartbeat, ignore.
      }
    }
  };
}

async function readSse(
  response: Response,
  onDelta: (delta: string) => void,
  onThinkingDelta?: (delta: string) => void
): Promise<string> {
  if (!response.body) {
    const text = await response.text();
    let content = '';
    try {
      const message = JSON.parse(text)?.choices?.[0]?.message;
      content = typeof message?.content === 'string' ? message.content : '';
      const reasoning = extractReasoning(message);
      if (reasoning) onThinkingDelta?.(reasoning);
    } catch {
      content = text;
    }
    if (content) onDelta(content);
    return content;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let fullText = '';
  const feed = createSseParser((delta) => {
    fullText += delta;
    onDelta(delta);
  }, onThinkingDelta);

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    feed(decoder.decode(value, { stream: true }));
  }
  feed(decoder.decode());
  feed('\n');
  return fullText;
}

function abortedError(): DOMException {
  return new DOMException('The operation was aborted.', 'AbortError');
}

async function streamViaElectron(
  url: string,
  headers: Record<string, string>,
  body: string,
  onDelta: (delta: string) => void,
  onThinkingDelta?: (delta: string) => void,
  signal?: AbortSignal
): Promise<string> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortedError());
      return;
    }

    let fullText = '';
    let settled = false;
    const feed = createSseParser((delta) => {
      fullText += delta;
      onDelta(delta);
    }, onThinkingDelta);

    const settle = (fn: () => void) => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener('abort', onSignalAbort);
      fn();
    };

    const abortStream = window.electronAPI!.streamChat(
      { url, headers, body },
      {
        onChunk: (text) => feed(text),
        onDone: () => {
          feed('\n');
          settle(() => resolve(fullText));
        },
        onError: (message) => settle(() => reject(new Error(message))),
        onAbort: () => settle(() => reject(abortedError())),
      }
    );

    const onSignalAbort = () => {
      abortStream();
      settle(() => reject(abortedError()));
    };
    signal?.addEventListener('abort', onSignalAbort, { once: true });
  });
}

async function streamViaDevProxy(
  url: string,
  headers: Record<string, string>,
  body: string,
  onDelta: (delta: string) => void,
  onThinkingDelta?: (delta: string) => void,
  signal?: AbortSignal
): Promise<string> {
  const response = await fetch(DEV_PROXY_PATH, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url, headers, body }),
    signal,
  });
  if (!response.ok) {
    throw new Error(formatApiError(response.status, await response.text()));
  }
  return readSse(response, onDelta, onThinkingDelta);
}

/**
 * Ask the active model for a short chat title. Failures are the caller's
 * problem: this throws so the UI can silently keep its fallback title.
 */
export async function generateChatTitle({
  endpoint,
  model,
  userMessage,
}: {
  endpoint: EndpointConfig;
  model: string;
  userMessage: string;
}): Promise<string> {
  const url = chatCompletionsUrl(endpoint.baseUrl);

  const res = await httpPost(
    url,
    buildHeaders(endpoint),
    JSON.stringify({
      model: model || endpoint.models[0]?.id,
      messages: [
        {
          role: 'system',
          content:
            'You name chat conversations. Given the user\'s first message, reply with a short title of 2 to 4 words. Use plain text only: no quotes, no markdown, no trailing punctuation, and no explanation.',
        },
        { role: 'user', content: userMessage.slice(0, 2000) },
      ],
      stream: false,
    })
  );

  if (!res.ok) return '';

  let json: any;
  try {
    json = JSON.parse(res.text);
  } catch {
    return '';
  }

  const raw = String(json?.choices?.[0]?.message?.content ?? '');
  let title = raw
    .replace(/^[\s"'`*#>-]+/, '')
    .replace(/[\s"'`*]+$/, '')
    .replace(/\s+/g, ' ')
    .replace(/[.:;!?]+$/, '')
    .trim();

  // Enforce max 4 words if the model was overly verbose
  const words = title.split(' ').filter(Boolean);
  if (words.length > 4) {
    title = words.slice(0, 4).join(' ');
  }

  return title.slice(0, 60);
}

/**
 * Summarize a slice of conversation messages into a compact checkpoint using
 * the configured compression prompt and endpoint/model.
 */
export async function compressConversationMessages({
  endpoint,
  model,
  messages,
  prompt,
}: {
  endpoint: EndpointConfig;
  model: string;
  messages: ChatMessage[];
  prompt: string;
}): Promise<string> {
  const url = chatCompletionsUrl(endpoint.baseUrl);
  const transcript = messages
    .map((m) => {
      const label =
        m.isCheckpoint && (m.compressedCount ?? 0) > 0
          ? 'Previous Checkpoint Summary'
          : m.role === 'user'
            ? 'User'
            : m.role === 'assistant'
              ? 'Assistant'
              : 'System';
      return `${label}:\n${m.content}`;
    })
    .join('\n\n---\n\n');

  const res = await httpPost(
    url,
    buildHeaders(endpoint),
    JSON.stringify({
      model: model || endpoint.models[0]?.id,
      messages: [
        { role: 'system', content: prompt.trim() },
        {
          role: 'user',
          content: `Please compress the following conversation history into a checkpoint:\n\n${transcript}`,
        },
      ],
      stream: false,
    })
  );

  if (!res.ok) {
    throw new Error(formatApiError(res.status, res.text || res.error || 'Compression failed'));
  }

  let json: any;
  try {
    json = JSON.parse(res.text);
  } catch {
    throw new Error('Invalid response from compression model.');
  }

  const summary = String(json?.choices?.[0]?.message?.content ?? '').trim();
  if (!summary) {
    throw new Error('Compression model returned an empty summary.');
  }
  return summary;
}

export async function sendChatMessage({
  endpoint,
  model,
  systemPrompt,
  thinkingLevel = 'off',
  messages,
  onDelta,
  onThinkingDelta,
  signal,
}: SendMessageOptions): Promise<string> {
  const url = chatCompletionsUrl(endpoint.baseUrl);

  const formattedMessages: { role: string; content: string }[] = [];

  if (systemPrompt && systemPrompt.trim()) {
    formattedMessages.push({
      role: 'system',
      content: systemPrompt.trim(),
    });
  }

  messages.forEach((m) => {
    formattedMessages.push({
      role: m.role,
      content: m.content,
    });
  });

  const headers = buildHeaders(endpoint);
  const body = JSON.stringify({
    model: model || endpoint.models[0]?.id,
    messages: formattedMessages,
    stream: Boolean(onDelta),
    ...(thinkingLevel !== 'off' ? { reasoning_effort: thinkingLevel } : {}),
  });

  if (onDelta) {
    if (typeof window !== 'undefined' && window.electronAPI?.streamChat) {
    return streamViaElectron(url, headers, body, onDelta, onThinkingDelta, signal);
    }
    if (canUseDevProxy()) {
      return streamViaDevProxy(url, headers, body, onDelta, onThinkingDelta, signal);
    }

    const response = await fetch(url, { method: 'POST', headers, body, signal });
    if (!response.ok) {
      throw new Error(formatApiError(response.status, await response.text()));
    }
    return readSse(response, onDelta, onThinkingDelta);
  }

  const res = await httpPost(url, headers, body);
  if (!res.ok) {
    throw new Error(formatApiError(res.status, res.text || res.error || ''));
  }
  try {
    return JSON.parse(res.text)?.choices?.[0]?.message?.content || '';
  } catch {
    return '';
  }
}
