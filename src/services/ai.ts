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

function isOpenRouterEndpoint(baseUrl: string): boolean {
  try {
    return new URL(normalizeBaseUrl(baseUrl)).hostname.toLowerCase() === 'openrouter.ai';
  } catch {
    return false;
  }
}

function isEndpoint(baseUrl: string, hostname: string): boolean {
  try {
    return new URL(normalizeBaseUrl(baseUrl)).hostname.toLowerCase() === hostname;
  } catch {
    return false;
  }
}

function getReasoningOptions(endpoint: EndpointConfig, model: string, level: ThinkingLevel) {
  const normalizedModel = model.toLowerCase();

  if (level !== 'off') return { reasoning_effort: level };

  if (isOpenRouterEndpoint(endpoint.baseUrl)) {
    return { reasoning: { enabled: false } };
  }

  if (isEndpoint(endpoint.baseUrl, 'api.deepseek.com')) {
    return { thinking: { type: 'disabled' }, reasoning_effort: 'none' };
  }

  if (isEndpoint(endpoint.baseUrl, 'integrate.api.nvidia.com')) {
    if (/^(thinkingmachines\/)?inkling-2-mini$/i.test(model)) {
      // NVIDIA accepts `none` as the lowest reasoning-effort hint. Inkling
      // still performs its model-defined internal three-pass computation.
      return { reasoning_effort: 'none' };
    }
    if (/^(deepseek-ai\/deepseek-v4-pro|nvidia\/nemotron-3-ultra-550b-a55b|mistralai\/mistral-large-4-1t-a52b)$/i.test(model)) {
      return { reasoning_effort: 'none' };
    }
    if (/^(moonshotai\/kimi-k3\.1-pro|z-ai\/glm-5\.3-flash)$/i.test(model)) {
      // These endpoints don't document an off effort. Leave reasoning
      // parameters out and allow the regular completion to proceed.
      return {};
    }
    if (/^meta\/llama-3\.3-70b-instruct$/i.test(model)) {
      return {};
    }
    // Unknown/custom NIM models must explicitly accept the disable request;
    // NIM's HTTP/API error is surfaced with the Thinking Off context below.
    return { reasoning_effort: 'none' };
  }

  if (isEndpoint(endpoint.baseUrl, 'generativelanguage.googleapis.com')) {
    if (/^gemini-2\.5-pro(?:-|$)/.test(normalizedModel)) {
      // Gemini 2.5 Pro cannot disable thinking; keep chat available and avoid
      // sending an unsupported value that would make the request fail.
      return {};
    }
    if (/^gemini-2\.5-flash(?:-|$)/.test(normalizedModel)) {
      return { reasoning_effort: 'none' };
    }
    // The other Google preset models do not expose a thinking mode.
    return {};
  }

  if (isEndpoint(endpoint.baseUrl, 'api.openai.com')) {
    // These preset model families support reasoning_effort=none. Standard
    // chat models do not have a reasoning mode and need no extra parameter.
    if (/^(gpt-5(?:-|$)|o[34](?:-|$))/.test(normalizedModel)) {
      return { reasoning_effort: 'none' };
    }
    return {};
  }

  if (isEndpoint(endpoint.baseUrl, 'api.groq.com')) {
    // The current Groq presets are standard chat models, not reasoning models.
    if (/^(llama-|mixtral-|gemma)/.test(normalizedModel)) return {};
  }

  if (isEndpoint(endpoint.baseUrl, 'localhost') || isEndpoint(endpoint.baseUrl, '127.0.0.1')) {
    // The shipped Ollama presets do not expose a separate reasoning mode.
    if (/^(llama|mistral|qwen2\.5)/.test(normalizedModel)) return {};
  }

  // Unknown/custom OpenAI-style APIs may reject provider-specific fields.
  // Keep normal chat working when there is no known disable setting.
  return {};
}

function withThinkingOffContext(error: unknown, endpoint: EndpointConfig, model: string): Error {
  const detail = error instanceof Error ? error.message : String(error);
  return new Error(`Could not apply Thinking Off for ${endpoint.name} model ${model}. The provider may not support disabling reasoning. ${detail}`);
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

function stripThinkingTags(content: string): string {
  return content
    .replace(/<think(?:ing)?\s*>[\s\S]*?(?:<\/think(?:ing)?\s*>|$)/gi, '')
    .replace(/<\/(?:think|thinking)\s*>/gi, '');
}

function createThinkingTagFilter(onText: (text: string) => void) {
  let pending = '';
  let insideThinking = false;
  const openTags = ['<think>', '<thinking>'];
  const closeTags = ['</think>', '</thinking>'];

  const partialTagSuffixLength = (value: string, tags: string[]) => {
    const lower = value.toLowerCase();
    let length = 0;
    for (const tag of tags) {
      for (let size = 1; size < tag.length; size += 1) {
        if (size > length && lower.endsWith(tag.slice(0, size))) length = size;
      }
    }
    return length;
  };

  const push = (chunk: string) => {
    pending += chunk;
    let visible = '';
    while (pending) {
      if (insideThinking) {
        const match = /<\/think(?:ing)?\s*>/i.exec(pending);
        if (match && match.index !== undefined) {
          pending = pending.slice(match.index + match[0].length);
          insideThinking = false;
          continue;
        }
        const keep = partialTagSuffixLength(pending, closeTags);
        pending = keep ? pending.slice(-keep) : '';
        break;
      }

      const match = /<think(?:ing)?\s*>/i.exec(pending);
      if (match && match.index !== undefined) {
        visible += pending.slice(0, match.index);
        pending = pending.slice(match.index + match[0].length);
        insideThinking = true;
        continue;
      }
      const keep = partialTagSuffixLength(pending, openTags);
      const emitLength = pending.length - keep;
      visible += pending.slice(0, emitLength);
      pending = keep ? pending.slice(-keep) : '';
      break;
    }
    if (visible) onText(visible);
  };

  const finish = () => {
    if (!insideThinking && pending) onText(pending);
    pending = '';
  };

  return { push, finish };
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
  // Off keeps the normal answer stream but does not persist/display reasoning
  // returned for this new request. Existing saved message reasoning is intact.
  const thinkingDelta = thinkingLevel === 'off' ? undefined : onThinkingDelta;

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
  const reasoningOptions = getReasoningOptions(endpoint, model || endpoint.models[0]?.id || '', thinkingLevel);
  const body = JSON.stringify({
    model: model || endpoint.models[0]?.id,
    messages: formattedMessages,
    stream: Boolean(onDelta),
    ...reasoningOptions,
  });

  let streamedAnswer = '';
  const thinkingTagFilter = thinkingLevel === 'off' && onDelta
    ? createThinkingTagFilter((text) => {
        streamedAnswer += text;
        onDelta(text);
      })
    : null;
  const answerDelta = onDelta
    ? (delta: string) => {
        if (thinkingTagFilter) thinkingTagFilter.push(delta);
        else {
          streamedAnswer += delta;
          onDelta(delta);
        }
      }
    : undefined;

  try {
    if (onDelta) {
      if (typeof window !== 'undefined' && window.electronAPI?.streamChat) {
        await streamViaElectron(url, headers, body, answerDelta!, thinkingDelta, signal);
        thinkingTagFilter?.finish();
        return streamedAnswer;
      }
      if (canUseDevProxy()) {
        await streamViaDevProxy(url, headers, body, answerDelta!, thinkingDelta, signal);
        thinkingTagFilter?.finish();
        return streamedAnswer;
      }

      const response = await fetch(url, { method: 'POST', headers, body, signal });
      if (!response.ok) {
        throw new Error(formatApiError(response.status, await response.text()));
      }
      await readSse(response, answerDelta!, thinkingDelta);
      thinkingTagFilter?.finish();
      return streamedAnswer;
    }

    const res = await httpPost(url, headers, body);
    if (!res.ok) {
      throw new Error(formatApiError(res.status, res.text || res.error || ''));
    }
    try {
      const content = JSON.parse(res.text)?.choices?.[0]?.message?.content || '';
      return thinkingLevel === 'off' ? stripThinkingTags(content) : content;
    } catch {
      return '';
    }
  } catch (error) {
    if (thinkingLevel === 'off') throw withThinkingOffContext(error, endpoint, model || endpoint.models[0]?.id || 'selected model');
    throw error;
  }
}
