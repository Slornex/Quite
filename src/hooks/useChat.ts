import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Conversation,
  AppSettings,
  ChatMessage,
  EndpointConfig,
  ModelGroup,
  ThinkingLevel,
} from '../types';
import {
  loadDatabase,
  loadSettings,
  saveConversations,
  saveSettings,
  defaultSettings,
  defaultCompressionSettings,
} from '../services/storage';
import {
  sendChatMessage,
  generateChatTitle,
  compressConversationMessages,
} from '../services/ai';
import {
  getActivePath,
  getPathTo,
  getSiblings,
  deepestLeaf,
  buildContextForAI,
  isCompressionCheckpoint,
  estimateTokens,
} from '../services/branches';
import { useToasts } from './useToasts';

/**
 * Coalesce streamed deltas into a single React update per animation frame.
 * Providers can emit dozens of chunks per second; re-rendering the app for
 * every chunk makes the text appear in jittery bursts.
 */
interface AssistantStreamText {
  content: string;
  thinking: string;
}

function createTextFlusher(apply: (text: AssistantStreamText) => void) {
  let frame: number | null = null;
  let latest: AssistantStreamText = { content: '', thinking: '' };
  let dirty = false;

  const flush = () => {
    frame = null;
    if (!dirty) return;
    dirty = false;
    apply(latest);
  };

  return {
    push(text: AssistantStreamText) {
      latest = text;
      dirty = true;
      if (frame === null) frame = requestAnimationFrame(flush);
    },
    flush() {
      if (frame !== null) cancelAnimationFrame(frame);
      flush();
    },
    cancel() {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
      dirty = false;
    },
  };
}

/**
 * The chat controller: owns conversation/settings state, persistence,
 * streaming sends, branching actions, compression, and title generation.
 * App.tsx consumes this hook and stays focused on layout and UI state.
 */
export function useChat(opts?: { onOpenSettings?: () => void }) {
  const onOpenSettings = opts?.onOpenSettings;
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [settings, setSettings] = useState<AppSettings>(defaultSettings);
  // Async callbacks (e.g. title generation) should persist the latest settings,
  // not the snapshot from when the request started.
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  // Same for conversations: streaming callbacks and post-send logic (auto
  // compress) must see the newest tree, not the render-time snapshot.
  const conversationsRef = useRef(conversations);
  conversationsRef.current = conversations;
  // Same for activeId: handlers that create/delete chats must not act on a
  // stale selection when multiple actions land in the same tick.
  const activeIdRef = useRef(activeId);
  activeIdRef.current = activeId;
  const streamAbortRef = useRef<AbortController | null>(null);
  const { toasts, addToast, dismissToast } = useToasts();
  const defaultSystemPrompt =
    settings.systemRoles?.find((r) => r.id === settings.defaultSystemRoleId)?.prompt ||
    settings.systemRoles?.[0]?.prompt ||
    '';

  // Latest compress action, refreshed every render so the keydown handler
  // (registered in App) never calls a stale closure.
  const compressActionRef = useRef<() => void>(() => {});

  const [input, setInput] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isCompressing, setIsCompressing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  // False until the persisted db/settings finish loading — actions and
  // persistence are gated on this so pre-load state can't clobber disk data.
  const [isReady, setIsReady] = useState<boolean>(false);
  const isReadyRef = useRef(false);
  const [preferredModel, setPreferredModel] = useState<string | null>(null);
  const [preferredThinkingLevel, setPreferredThinkingLevel] = useState<ThinkingLevel>('off');
  const [preferredSystemRoleId, setPreferredSystemRoleId] = useState<string | null | undefined>(undefined);

  // Initial database load
  useEffect(() => {
    async function init() {
      try {
        const db = await loadDatabase();
        setConversations(db.conversations || []);
        // Settings live in settings.json; the db-embedded copy is only a
        // migration fallback for installs upgrading from older versions.
        const loadedSettings = await loadSettings(db.settings);
        setSettings(loadedSettings);
        if (db.conversations && db.conversations.length > 0) {
          setActiveId(db.conversations[0].id);
        }
      } finally {
        // Even on load failure the defaults are the correct in-memory state;
        // gating must lift or the app would be unusable.
        isReadyRef.current = true;
        setIsReady(true);
      }
    }
    init();
  }, []);

  // Save changes: conversations -> quite_db.json, settings -> settings.json.
  const saveErrorToastRef = useRef(false);
  const persistState = useCallback(
    (newConvs: Conversation[], newSettings: AppSettings) => {
      if (!isReadyRef.current) return;
      void Promise.all([saveConversations(newConvs), saveSettings(newSettings)]).then(
        ([convsOk, settingsOk]) => {
          if (convsOk && settingsOk) {
            saveErrorToastRef.current = false;
          } else if (!saveErrorToastRef.current) {
            // Persistent failures would otherwise toast on every debounced
            // stream write — surface the first one and stay quiet until a
            // save succeeds again.
            saveErrorToastRef.current = true;
            addToast(
              'error',
              'Failed to save changes — they may be lost if the app closes.'
            );
          }
        }
      );
    },
    [addToast]
  );

  // Live persistence: streamed deltas arrive many times per second, so we
  // debounce writes to disk. The latest state always wins — nothing is lost
  // if the app is closed mid-stream.
  const persistTimerRef = useRef<number | null>(null);
  const pendingPersistRef = useRef<{ convs: Conversation[]; settings: AppSettings } | null>(null);
  const schedulePersist = useCallback(
    (convs: Conversation[]) => {
      pendingPersistRef.current = { convs, settings: settingsRef.current };
      if (persistTimerRef.current !== null) return;
      persistTimerRef.current = window.setTimeout(() => {
        persistTimerRef.current = null;
        const pending = pendingPersistRef.current;
        pendingPersistRef.current = null;
        if (pending) persistState(pending.convs, pending.settings);
      }, 800);
    },
    [persistState]
  );

  // Flush any pending write on unmount so the last delta isn't lost.
  useEffect(() => {
    return () => {
      if (persistTimerRef.current !== null) {
        window.clearTimeout(persistTimerRef.current);
        persistTimerRef.current = null;
      }
      const pending = pendingPersistRef.current;
      pendingPersistRef.current = null;
      if (pending) persistState(pending.convs, pending.settings);
    };
  }, [persistState]);

  const pendingScrollPositionRef = useRef<{ id: string; scrollTop: number; followBottom: boolean } | null>(null);
  const scrollPositionTimerRef = useRef<number | null>(null);
  const flushScrollPosition = useCallback((updateState = true) => {
    const pending = pendingScrollPositionRef.current;
    pendingScrollPositionRef.current = null;
    if (scrollPositionTimerRef.current !== null) {
      window.clearTimeout(scrollPositionTimerRef.current);
      scrollPositionTimerRef.current = null;
    }
    if (!pending) return;
    if (updateState) {
      const next = conversationsRef.current.map((conversation) =>
        conversation.id === pending.id
          ? { ...conversation, scrollTop: pending.scrollTop, scrollFollowBottom: pending.followBottom }
          : conversation
      );
      conversationsRef.current = next;
      setConversations(next);
    }
    persistState(conversationsRef.current, settingsRef.current);
  }, [persistState]);

  const handleSaveScrollPosition = useCallback((id: string, scrollTop: number, followBottom: boolean) => {
    const value = Math.max(0, scrollTop);
    let changed = false;
    const next = conversationsRef.current.map((conversation) => {
      if (
        conversation.id !== id ||
        (Math.abs((conversation.scrollTop ?? 0) - value) <= 1 && conversation.scrollFollowBottom === followBottom)
      ) {
        return conversation;
      }
      changed = true;
      return { ...conversation, scrollTop: value, scrollFollowBottom: followBottom };
    });
    if (changed) {
      conversationsRef.current = next;
      setConversations(next);
    }
    pendingScrollPositionRef.current = { id, scrollTop: value, followBottom };
    if (scrollPositionTimerRef.current !== null) {
      window.clearTimeout(scrollPositionTimerRef.current);
    }
    scrollPositionTimerRef.current = window.setTimeout(() => flushScrollPosition(false), 250);
  }, [flushScrollPosition]);

  useEffect(() => {
    const flushOnPageHide = () => flushScrollPosition(false);
    window.addEventListener('pagehide', flushOnPageHide);
    return () => {
      window.removeEventListener('pagehide', flushOnPageHide);
      flushScrollPosition(false);
    };
  }, [flushScrollPosition]);

  const activeConversation = conversations.find((c) => c.id === activeId);

  // Everything the user can see: the path from the root to the active leaf.
  const activePath = useMemo(
    () => activeConversation
      ? getActivePath(activeConversation.messages, activeConversation.activeLeafId)
      : [],
    [activeConversation?.messages, activeConversation?.activeLeafId]
  );

  const activeEndpoint =
    settings.endpoints.find((e) => e.id === settings.activeEndpointId) ||
    settings.endpoints[0];

  const isEndpointReady = (e?: EndpointConfig) =>
    !!e &&
    !!e.baseUrl &&
    !!e.baseUrl.trim() &&
    (e.models?.length ?? 0) > 0;

  /**
   * Each conversation remembers which provider it was created on
   * (`endpointId`). Sends must go to THAT endpoint — falling back to the
   * last-used provider would pair the conversation's model with the wrong
   * base URL whenever the user switches providers between chats.
   */
  const endpointForConversation = (conv?: Conversation): EndpointConfig => {
    const endpoints = settingsRef.current.endpoints;
    const id = conv?.endpointId;
    if (id) {
      const match = endpoints.find((e) => e.id === id);
      if (match) return match;
    }
    return (
      endpoints.find((e) => e.id === settingsRef.current.activeEndpointId) ||
      endpoints[0]
    );
  };

  /**
   * The model a send should use for `conv` on `endpoint`: the conversation's
   * model when it still exists in that endpoint's list, otherwise the
   * endpoint's first model. Covers providers deleted in Settings and models
   * removed from a still-configured provider.
   */
  const modelForEndpoint = (
    conv: Conversation | undefined,
    endpoint: EndpointConfig | undefined
  ): string => {
    const models = endpoint?.models ?? [];
    if (conv?.model && models.some((m) => m.id === conv.model)) {
      return conv.model;
    }
    return models[0]?.id ?? '';
  };

  /** Jump to a node: reveal the newest reply down that branch. */
  const handleSelectBranch = (messageId: string) => {
    if (isLoading) return;
    setConversations((prev) => {
      const next = prev.map((c) => {
        if (!c.messages.some((m) => m.id === messageId)) return c;
        const leaf = deepestLeaf(c.messages, messageId);
        return { ...c, activeLeafId: leaf?.id ?? messageId };
      });
      persistState(next, settingsRef.current);
      return next;
    });
  };

  /** Copies the path up to `messageId` into a brand new conversation. */
  const handleForkToNewChat = (messageId: string, customName?: string) => {
    // Read refs, not render snapshots — a stream delta or scroll save may
    // have landed since this handler's closure was created.
    const conv = conversationsRef.current.find((c) => c.id === activeIdRef.current);
    if (!conv) return;
    const path = getActivePath(conv.messages, messageId);
    if (path.length === 0) return;

    const taken = new Set(conversationsRef.current.map((c) => c.title));
    let title: string;
    if (customName && customName.trim()) {
      // User supplied a name — still deduplicate if it collides.
      title = customName.trim();
      let n = 2;
      while (taken.has(title)) {
        title = `${customName.trim()} (${n})`;
        n += 1;
      }
    } else {
      // Fall back: use the conversation's own title as the base.
      const baseTitle = (conv.title || 'Forked chat')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 50) || 'Forked chat';

      title = `${baseTitle} (fork)`;
      let n = 2;
      while (taken.has(title)) {
        title = `${baseTitle} (fork ${n})`;
        n += 1;
      }
    }

    const forked: Conversation = {
      id: 'chat-' + Date.now(),
      title,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      endpointId: conv.endpointId,
      model: conv.model,
      systemPrompt: conv.systemPrompt,
      messages: path.map((m) => ({ ...m })),
      activeLeafId: path[path.length - 1].id,
    };

    const updated = [forked, ...conversationsRef.current];
    conversationsRef.current = updated;
    setConversations(updated);
    activeIdRef.current = forked.id;
    setActiveId(forked.id);
    setErrorMessage(null);
    persistState(updated, settingsRef.current);
    addToast('success', 'Forked into a new chat.');
  };

  const handleAbortStream = useCallback(() => {
    streamAbortRef.current?.abort();
  }, []);

  /**
   * Writes the finished assistant reply into its placeholder node, persists,
   * and returns the updated conversation list so callers (auto-compress,
   * title generation) work on fresh state instead of a render-time snapshot.
   * Reads conversationsRef so concurrent updates (e.g. a generated title)
   * are preserved.
   */
  const commitAssistantReply = (
    convId: string,
    nodeId: string,
    content: string,
    thinkingContent = ''
  ): Conversation[] => {
    const next = conversationsRef.current.map((c) => {
      if (c.id !== convId) return c;
      return {
        ...c,
        updatedAt: Date.now(),
        messages: c.messages.map((m) =>
          m.id === nodeId
            ? { ...m, content, thinkingContent: thinkingContent || undefined }
            : m
        ),
      };
    });
    // Keep the ref ahead of the render so back-to-back commits never
    // compute from a stale snapshot and clobber newer nodes.
    conversationsRef.current = next;
    setConversations(next);
    void persistState(next, settingsRef.current);
    return next;
  };

  /**
   * Removes an unfinished assistant node after a failed send and reveals the
   * deepest remaining leaf so previously visible branches stay reachable.
   * Persists too — without this a crash/quit after a failed send loses the
   * user message that was already appended.
   */
  const dropAssistantNode = (convId: string, nodeId: string): Conversation[] => {
    const next = conversationsRef.current.map((c) => {
      if (c.id !== convId) return c;
      const removed = c.messages.find((m) => m.id === nodeId);
      const parentId = removed?.parentId ?? null;
      const messages = c.messages.filter((m) => m.id !== nodeId);
      // Follow the newest surviving branch down from the removed node's
      // parent so sibling replies that were visible stay reachable.
      const leaf = parentId
        ? deepestLeaf(messages, parentId)
        : messages.length
          ? deepestLeaf(messages, messages[messages.length - 1].id)
          : undefined;
      return {
        ...c,
        updatedAt: Date.now(),
        messages,
        activeLeafId: leaf?.id ?? c.activeLeafId,
      };
    });
    conversationsRef.current = next;
    setConversations(next);
    void persistState(next, settingsRef.current);
    return next;
  };

  // All models from fulfilled providers, grouped by provider.
  const modelGroups: ModelGroup[] = settings.endpoints
    .filter((e) => isEndpointReady(e))
    .map((e) => ({
      provider: e.name?.trim() || 'Provider',
      endpointId: e.id,
      models: e.models ?? [],
    }))
    .filter((g) => g.models.length > 0);

  const activeModel =
    activeConversation?.model ||
    preferredModel ||
    (settings.activeEndpointId
      ? settings.endpoints.find((e) => e.id === settings.activeEndpointId)?.models[0]?.id
      : undefined) ||
    '';

  const handleSelectSystemRole = (roleId: string | null) => {
    setPreferredSystemRoleId(roleId);
    // null = "None" — clear system prompt for this conversation.
    const prompt =
      roleId === null
        ? ''
        : (settings.systemRoles?.find((r) => r.id === roleId)?.prompt ?? '');

    if (!activeId) return;

    setConversations((prev) => {
      const next = prev.map((c) =>
        c.id === activeId
          ? { ...c, systemPrompt: prompt, systemRoleId: roleId, updatedAt: Date.now() }
          : c
      );
      persistState(next, settingsRef.current);
      return next;
    });
  };

  const handleSelectModel = (model: string, endpointId: string) => {
    setPreferredModel(model);

    const nextSettings: AppSettings = { ...settingsRef.current, activeEndpointId: endpointId };
    settingsRef.current = nextSettings;
    setSettings(nextSettings);

    const currentActiveId = activeIdRef.current;
    const nextConvs = conversationsRef.current.map((c) =>
      c.id === currentActiveId ? { ...c, model, endpointId, updatedAt: Date.now() } : c
    );
    if (nextConvs.some((c, i) => c !== conversationsRef.current[i])) {
      conversationsRef.current = nextConvs;
      setConversations(nextConvs);
    }

    persistState(nextConvs, nextSettings);
  };

  const handleSelectThinkingLevel = (level: ThinkingLevel) => {
    setPreferredThinkingLevel(level);
    if (!activeId) return;
    setConversations((prev) => {
      const next = prev.map((conversation) =>
        conversation.id === activeId ? { ...conversation, thinkingLevel: level } : conversation
      );
      conversationsRef.current = next;
      persistState(next, settingsRef.current);
      return next;
    });
  };

  const handleNewChat = useCallback(() => {
    const currentConvs = conversationsRef.current;
    const currentSettings = settingsRef.current;
    const currentActive = currentConvs.find((c) => c.id === activeIdRef.current);

    // Already sitting in a blank chat: focus the composer instead of stacking
    // another empty conversation on top of it.
    if (currentActive && currentActive.messages.length === 0) {
      document
        .querySelector<HTMLTextAreaElement>('[data-chat-input]')
        ?.focus();
      return;
    }

    const activeEndpoint =
      currentSettings.endpoints.find((e) => e.id === currentSettings.activeEndpointId) ||
      currentSettings.endpoints[0];
    const roleId = preferredSystemRoleId !== undefined
      ? preferredSystemRoleId
      : (currentSettings.defaultSystemRoleId ?? null);
    const newConv: Conversation = {
      id: 'chat-' + Date.now(),
      title: 'New chat',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      endpointId: currentSettings.activeEndpointId,
      model: preferredModel || activeEndpoint?.models[0]?.id,
      thinkingLevel: preferredThinkingLevel,
      systemRoleId: roleId,
      systemPrompt: roleId === null
        ? ''
        : (currentSettings.systemRoles?.find((role) => role.id === roleId)?.prompt ?? ''),
      messages: [],
    };
    const updated = [newConv, ...currentConvs];
    conversationsRef.current = updated;
    setConversations(updated);
    activeIdRef.current = newConv.id;
    setActiveId(newConv.id);
    persistState(updated, currentSettings);
    setErrorMessage(null);
  }, [
    preferredModel,
    preferredThinkingLevel,
    preferredSystemRoleId,
    persistState,
  ]);

  const handleDeleteConversation = (id: string) => {
    const updated = conversationsRef.current.filter((c) => c.id !== id);
    conversationsRef.current = updated;
    setConversations(updated);
    if (activeIdRef.current === id) {
      activeIdRef.current = updated.length > 0 ? updated[0].id : null;
      setActiveId(activeIdRef.current);
    }
    persistState(updated, settingsRef.current);
  };

  const handleRenameConversation = (id: string, newTitle: string) => {
    const trimmed = newTitle.trim();
    if (!trimmed) return;
    const updated = conversationsRef.current.map((c) =>
      c.id === id ? { ...c, title: trimmed, updatedAt: Date.now() } : c
    );
    conversationsRef.current = updated;
    setConversations(updated);
    persistState(updated, settingsRef.current);
  };

  const handleSaveSettings = (newSettings: AppSettings) => {
    setSettings(newSettings);

    // Chats pinned to a provider that no longer exists would keep sending
    // the deleted provider's model id to whatever endpoint the fallback
    // resolves to. Re-point them at the active endpoint's first model.
    const endpointIds = new Set(newSettings.endpoints.map((e) => e.id));
    const fallbackEndpoint =
      newSettings.endpoints.find((e) => e.id === newSettings.activeEndpointId) ??
      newSettings.endpoints[0];
    const currentConvs = conversationsRef.current;
    const nextConvs = currentConvs.map((c) =>
      c.endpointId && !endpointIds.has(c.endpointId)
        ? {
            ...c,
            endpointId: fallbackEndpoint?.id,
            model: fallbackEndpoint?.models?.[0]?.id,
            updatedAt: Date.now(),
          }
        : c
    );
    settingsRef.current = newSettings;
    if (nextConvs.some((c, i) => c !== currentConvs[i])) {
      conversationsRef.current = nextConvs;
      setConversations(nextConvs);
    }
    persistState(nextConvs, newSettings);
  };

  // Ask the active model for a short, human title on the first message.
  const generateTitleForConversation = async (
    convId: string,
    firstMessage: string,
    endpoint: EndpointConfig,
    model: string,
    fallbackTitle: string
  ) => {
    try {
      const generated = await generateChatTitle({
        endpoint,
        model,
        userMessage: firstMessage,
      });
      if (!generated) return;
      setConversations((prev) => {
        const next = prev.map((c) =>
          c.id === convId &&
          (c.title === fallbackTitle || c.title === 'New chat')
            ? { ...c, title: generated, updatedAt: Date.now() }
            : c
        );
        persistState(next, settingsRef.current);
        return next;
      });
    } catch {
      // Naming is a nice-to-have; keep the fallback title on failure.
    }
  };

  const handleSendMessage = async () => {
    if (!input.trim() || isLoading) return;

    const endpoint = endpointForConversation(
      conversationsRef.current.find((c) => c.id === activeIdRef.current)
    );
    if (!endpoint || !isEndpointReady(endpoint)) {
      setErrorMessage('Please add or configure a provider in Settings.');
      onOpenSettings?.();
      return;
    }

    setErrorMessage(null);

    const currentSettings = settingsRef.current;
    let targetConv = conversationsRef.current.find((c) => c.id === activeIdRef.current);
    let currentConvs = conversationsRef.current;

    // If no conversation is active, create one
    if (!targetConv) {
      const roleId = preferredSystemRoleId ?? currentSettings.defaultSystemRoleId ?? null;
      const initialSystemPrompt =
        roleId === null
          ? ''
          : (preferredSystemRoleId === undefined
              ? (currentSettings.systemRoles?.find((r) => r.id === currentSettings.defaultSystemRoleId)?.prompt ??
                 currentSettings.systemRoles?.[0]?.prompt ??
                 '')
              : (currentSettings.systemRoles?.find((r) => r.id === preferredSystemRoleId)?.prompt ?? ''));
      const newConv: Conversation = {
        id: 'chat-' + Date.now(),
        title: input.trim().slice(0, 30) || 'New chat',
        createdAt: Date.now(),
        updatedAt: Date.now(),
        endpointId: endpoint.id,
        model: preferredModel || endpoint.models[0]?.id,
        thinkingLevel: preferredThinkingLevel,
        systemPrompt: initialSystemPrompt,
        systemRoleId: roleId,
        messages: [],
      };
      currentConvs = [newConv, ...currentConvs];
      targetConv = newConv;
      activeIdRef.current = newConv.id;
      setActiveId(newConv.id);
    }

    const basePath = getActivePath(targetConv.messages, targetConv.activeLeafId);
    const parentId = basePath.length ? basePath[basePath.length - 1].id : null;

    const userMessage: ChatMessage = {
      id: 'msg-' + Date.now(),
      role: 'user',
      content: input.trim(),
      timestamp: Date.now(),
      parentId,
    };

    const assistantPlaceholderId = 'msg-' + (Date.now() + 1);
    const assistantMessage: ChatMessage = {
      id: assistantPlaceholderId,
      role: 'assistant',
      content: '',
      timestamp: Date.now(),
      parentId: userMessage.id,
    };

    const updatedMessages = [...basePath, userMessage];

    // First message of the chat: the model will name the conversation once the
    // reply lands (fall back to a snippet in the meantime).
    const isFirstMessage = targetConv.messages.length === 0;

    // If conversation title is default, update it with first prompt
    const updatedTitle =
      targetConv.title === 'New chat'
        ? input.trim().slice(0, 30)
        : targetConv.title;

    // Append both nodes to the tree and follow the new assistant leaf.
    const convWithPlaceholder: Conversation = {
      ...targetConv,
      title: updatedTitle,
      updatedAt: Date.now(),
      messages: [...targetConv.messages, userMessage, assistantMessage],
      activeLeafId: assistantPlaceholderId,
    };

    const updatedConvs = currentConvs.map((c) =>
      c.id === targetConv!.id ? convWithPlaceholder : c
    );

    setConversations(updatedConvs);
    conversationsRef.current = updatedConvs;
    // Persist right away — the user message must survive a crash mid-stream.
    persistState(updatedConvs, settingsRef.current);
    setInput('');
    setIsLoading(true);
    const abortController = new AbortController();
    streamAbortRef.current = abortController;

    let accumulatedContent = '';
    let accumulatedThinking = '';
    const flusher = createTextFlusher((text) => {
      setConversations((prev) => {
        const next = prev.map((c) => {
          if (c.id !== targetConv!.id) return c;
          return {
            ...c,
            messages: c.messages.map((m) =>
              m.id === assistantPlaceholderId
                ? { ...m, content: text.content, thinkingContent: text.thinking || undefined }
                : m
            ),
          };
        });
        // Live-save streamed content (debounced) and keep the ref current.
        conversationsRef.current = next;
        schedulePersist(next);
        return next;
      });
    });

    try {
      const reply = await sendChatMessage({
        endpoint,
        model: modelForEndpoint(targetConv, endpoint),
        systemPrompt: targetConv.systemPrompt ?? defaultSystemPrompt,
        thinkingLevel: targetConv.thinkingLevel ?? 'off',
        messages: buildContextForAI(updatedMessages),
        signal: abortController.signal,
        onDelta: (delta) => {
          accumulatedContent += delta;
          flusher.push({ content: accumulatedContent, thinking: accumulatedThinking });
        },
        onThinkingDelta: (delta) => {
          accumulatedThinking += delta;
          flusher.push({ content: accumulatedContent, thinking: accumulatedThinking });
        },
      });

      flusher.flush();

      const next = commitAssistantReply(
        targetConv.id,
        assistantPlaceholderId,
        reply || accumulatedContent,
        accumulatedThinking
      );

      const compCfg = settingsRef.current.compression;
      if (compCfg?.autoCompress) {
        const updatedConv = next.find((c) => c.id === targetConv!.id);
        if (updatedConv) {
          const latestPath = getActivePath(updatedConv.messages, updatedConv.activeLeafId);
          const activeTokens = estimateTokens(
            buildContextForAI(latestPath),
            updatedConv.systemPrompt
          );
          const threshold = Math.max(2000, Number(compCfg.autoCompressThreshold) || 16000);
          if (activeTokens >= threshold) {
            void handleCompressConversation(targetConv.id, next);
          }
        }
      }

      if (isFirstMessage && settingsRef.current.personalizeChatTitles !== false) {
        void generateTitleForConversation(
          targetConv.id,
          userMessage.content,
          endpoint,
          modelForEndpoint(targetConv, endpoint) || '',
          updatedTitle
        );
      }
    } catch (err: any) {
      flusher.cancel();
      if (err?.name === 'AbortError') {
        // User pressed stop: keep whatever streamed in as the reply.
        commitAssistantReply(
          targetConv.id,
          assistantPlaceholderId,
          accumulatedContent,
          accumulatedThinking
        );
      } else {
        console.error('Chat error:', err);
        setErrorMessage(err.message || 'Failed to send message. Please check provider and API key.');
        dropAssistantNode(targetConv.id, assistantPlaceholderId);
      }
    } finally {
      streamAbortRef.current = null;
      setIsLoading(false);
    }
  };

  const handleRegenerate = async (messageId: string) => {
    if (isLoading) return;
    const conv = conversationsRef.current.find((c) => c.id === activeIdRef.current);
    if (!conv) return;
    const endpoint = endpointForConversation(conv);
    if (!endpoint || !isEndpointReady(endpoint)) {
      setErrorMessage('Please add or configure a provider in Settings.');
      onOpenSettings?.();
      return;
    }

    const target = conv.messages.find((m) => m.id === messageId);
    if (!target || target.role !== 'assistant') return;

    const parentId = target.parentId ?? null;
    const contextMessages = getPathTo(conv.messages, parentId);
    const replyId = 'msg-' + Date.now();

    setIsLoading(true);
    setErrorMessage(null);

    // Add a sibling reply instead of overwriting the old one, so the previous
    // answer stays available as a branch in the tree. Sync the ref eagerly —
    // a fast stream must never commit against a snapshot missing this node.
    const convsWithReply = conversationsRef.current.map((c) =>
      c.id !== conv.id
        ? c
        : {
            ...c,
            updatedAt: Date.now(),
            messages: [
              ...c.messages,
              {
                id: replyId,
                role: 'assistant' as const,
                content: '',
                timestamp: Date.now(),
                parentId,
              },
            ],
            activeLeafId: replyId,
          }
    );
    conversationsRef.current = convsWithReply;
    setConversations(convsWithReply);
    persistState(convsWithReply, settingsRef.current);

    const abortController = new AbortController();
    streamAbortRef.current = abortController;
    let accumulatedContent = '';
    let accumulatedThinking = '';

    const flusher = createTextFlusher((text) => {
      setConversations((prev) => {
        const next = prev.map((c) =>
          c.id !== conv.id
            ? c
            : {
                ...c,
                updatedAt: Date.now(),
                messages: c.messages.map((m) =>
                  m.id === replyId
                    ? { ...m, content: text.content, thinkingContent: text.thinking || undefined }
                    : m
                ),
              }
        );
        conversationsRef.current = next;
        schedulePersist(next);
        return next;
      });
    });

    try {
      const reply = await sendChatMessage({
        endpoint,
        model: modelForEndpoint(conv, endpoint),
        systemPrompt: conv.systemPrompt ?? defaultSystemPrompt,
        thinkingLevel: conv.thinkingLevel ?? 'off',
        messages: buildContextForAI(contextMessages),
        signal: abortController.signal,
        onDelta: (delta) => {
          accumulatedContent += delta;
          flusher.push({ content: accumulatedContent, thinking: accumulatedThinking });
        },
        onThinkingDelta: (delta) => {
          accumulatedThinking += delta;
          flusher.push({ content: accumulatedContent, thinking: accumulatedThinking });
        },
      });

      flusher.flush();
      commitAssistantReply(conv.id, replyId, reply || accumulatedContent, accumulatedThinking);
    } catch (err: any) {
      flusher.cancel();
      if (err?.name === 'AbortError') {
        commitAssistantReply(conv.id, replyId, accumulatedContent, accumulatedThinking);
      } else {
        setErrorMessage(err.message || 'Failed to regenerate response.');
        dropAssistantNode(conv.id, replyId);
      }
    } finally {
      streamAbortRef.current = null;
      setIsLoading(false);
    }
  };

  const handleCycleVariant = (messageId: string, dir: 1 | -1) => {
    if (isLoading) return;
    setConversations((prev) => {
      const next = prev.map((c) => {
        const node = c.messages.find((m) => m.id === messageId);
        if (!node) return c;
        const siblings = getSiblings(c.messages, messageId);
        if (siblings.length < 2) return c;
        const idx = siblings.findIndex((s) => s.id === messageId);
        const target = siblings[(idx + dir + siblings.length) % siblings.length];
        const leaf = deepestLeaf(c.messages, target.id);
        return { ...c, activeLeafId: leaf?.id ?? target.id };
      });
      persistState(next, settingsRef.current);
      return next;
    });
  };

  const handleEditUserMessage = async (messageId: string, newText: string) => {
    const text = newText.trim();
    if (!text || isLoading) return;
    const conv = conversationsRef.current.find((c) => c.id === activeIdRef.current);
    if (!conv) return;
    const endpoint = endpointForConversation(conv);
    if (!endpoint || !isEndpointReady(endpoint)) {
      setErrorMessage('Please add or configure a provider in Settings.');
      onOpenSettings?.();
      return;
    }

    const target = conv.messages.find((m) => m.id === messageId);
    if (!target || target.role !== 'user') return;

    const parentId = target.parentId ?? null;
    const contextBefore = getPathTo(conv.messages, parentId);

    const newUser: ChatMessage = {
      id: 'msg-' + Date.now(),
      role: 'user',
      content: text,
      timestamp: Date.now(),
      parentId,
    };
    const newAssistant: ChatMessage = {
      id: 'msg-' + (Date.now() + 1),
      role: 'assistant',
      content: '',
      timestamp: Date.now(),
      parentId: newUser.id,
    };

    // Compute eagerly and sync the ref so a fast stream can't resolve
    // before the appended nodes are visible to commitAssistantReply.
    const convsWithEdit = conversationsRef.current.map((c) =>
      c.id !== conv.id
        ? c
        : {
            ...c,
            updatedAt: Date.now(),
            messages: [...c.messages, newUser, newAssistant],
            activeLeafId: newAssistant.id,
          }
    );
    conversationsRef.current = convsWithEdit;
    setConversations(convsWithEdit);
    persistState(convsWithEdit, settingsRef.current);
    setIsLoading(true);
    setErrorMessage(null);
    const abortController = new AbortController();
    streamAbortRef.current = abortController;
    let accumulatedContent = '';
    let accumulatedThinking = '';

    const flusher = createTextFlusher((streamText) => {
      setConversations((prev) => {
        const next = prev.map((c) =>
          c.id !== conv.id
            ? c
            : {
                ...c,
                messages: c.messages.map((m) =>
                  m.id === newAssistant.id
                    ? { ...m, content: streamText.content, thinkingContent: streamText.thinking || undefined }
                    : m
                ),
              }
        );
        conversationsRef.current = next;
        schedulePersist(next);
        return next;
      });
    });

    try {
      const reply = await sendChatMessage({
        endpoint,
        model: modelForEndpoint(conv, endpoint),
        systemPrompt: conv.systemPrompt ?? defaultSystemPrompt,
        thinkingLevel: conv.thinkingLevel ?? 'off',
        messages: buildContextForAI([...contextBefore, newUser]),
        signal: abortController.signal,
        onDelta: (delta) => {
          accumulatedContent += delta;
          flusher.push({ content: accumulatedContent, thinking: accumulatedThinking });
        },
        onThinkingDelta: (delta) => {
          accumulatedThinking += delta;
          flusher.push({ content: accumulatedContent, thinking: accumulatedThinking });
        },
      });

      flusher.flush();
      commitAssistantReply(conv.id, newAssistant.id, reply || accumulatedContent, accumulatedThinking);
    } catch (err: any) {
      flusher.cancel();
      if (err?.name === 'AbortError') {
        // Keep the edited user message and whatever partial reply streamed in.
        commitAssistantReply(conv.id, newAssistant.id, accumulatedContent, accumulatedThinking);
      } else {
        setErrorMessage(err.message || 'Failed to regenerate response.');
        // Roll back both new nodes so the edited message stays the branch tip.
        const next = conversationsRef.current.map((c) => {
          if (c.id !== conv.id) return c;
          const messages = c.messages.filter(
            (m) => m.id !== newUser.id && m.id !== newAssistant.id
          );
          const leaf = parentId
            ? deepestLeaf(messages, parentId)
            : messages.length
              ? deepestLeaf(messages, messages[messages.length - 1].id)
              : undefined;
          return {
            ...c,
            updatedAt: Date.now(),
            messages,
            activeLeafId: leaf?.id ?? target.id,
          };
        });
        conversationsRef.current = next;
        setConversations(next);
        void persistState(next, settingsRef.current);
      }
    } finally {
      streamAbortRef.current = null;
      setIsLoading(false);
    }
  };

  const handleToggleCheckpoint = (messageId: string, label?: string) => {
    if (isLoading || isCompressing) return;
    const targetMsg = conversationsRef.current
      .find((c) => c.id === activeId)
      ?.messages.find((m) => m.id === messageId);
    if (!targetMsg) return;
    if (isCompressionCheckpoint(targetMsg)) {
      addToast('info', 'Compression checkpoints are permanent.');
      return;
    }
    let added = false;
    setConversations((prev) => {
      const next = prev.map((c) => {
        if (!c.messages.some((m) => m.id === messageId)) return c;
        return {
          ...c,
          updatedAt: Date.now(),
          messages: c.messages.map((m) => {
            if (m.id !== messageId) return m;
            if (isCompressionCheckpoint(m)) return m;
            const nextVal = !m.isCheckpoint;
            added = nextVal;
            return {
              ...m,
              isCheckpoint: nextVal,
              checkpointLabel: nextVal ? (label?.trim() || m.checkpointLabel || 'Checkpoint') : undefined,
            };
          }),
        };
      });
      persistState(next, settingsRef.current);
      return next;
    });
    addToast('info', added ? 'Checkpoint saved.' : 'Checkpoint removed.');
  };

  const handleCompressConversation = async (
    targetConvId?: string,
    /** Fresh conversation list when called right after a send — the render
     *  snapshot would not contain the messages that were just added. */
    knownConversations?: Conversation[]
  ) => {
    if (isCompressing) return;
    if (!targetConvId && isLoading) return;
    const convSource = knownConversations ?? conversationsRef.current;
    const conv = targetConvId
      ? convSource.find((c) => c.id === targetConvId) ??
        convSource.find((c) => c.id === activeIdRef.current)
      : convSource.find((c) => c.id === activeIdRef.current);
    if (!conv) return;

    const path = getActivePath(conv.messages, conv.activeLeafId);
    if (path.length === 0) {
      addToast('info', 'No messages to compress.');
      return;
    }

    const currentSettings = settingsRef.current;
    const compSettings = {
      ...defaultCompressionSettings,
      ...(currentSettings.compression || {}),
    };

    const mode = compSettings.mode ?? 'from_checkpoint';

    let lastCpIdx = -1;
    for (let i = path.length - 1; i >= 0; i--) {
      if (mode === 'from_checkpoint' ? path[i].isCheckpoint : isCompressionCheckpoint(path[i])) {
        lastCpIdx = i;
        break;
      }
    }

    const relevantStart = lastCpIdx >= 0 ? lastCpIdx + 1 : 0;
    const available = path.slice(relevantStart);

    if (available.length === 0) {
      addToast(
        'info',
        lastCpIdx >= 0
          ? 'Already compressed up to the latest message.'
          : 'No messages to compress.'
      );
      return;
    }

    const keepRecent =
      mode === 'from_checkpoint'
        ? 0
        : Math.max(0, Number(compSettings.keepRecentMessages) || 0);
    const compressCount =
      keepRecent === 0 ? available.length : available.length - keepRecent;

    if (compressCount <= 0) {
      addToast(
        'info',
        `Need more than ${keepRecent} messages to compress (adjust in Settings → Compression).`
      );
      return;
    }

    const compEndpoint =
      (compSettings.endpointId &&
        currentSettings.endpoints.find((e) => e.id === compSettings.endpointId)) ||
      endpointForConversation(conv) ||
      activeEndpoint;

    if (!isEndpointReady(compEndpoint)) {
      setErrorMessage('Please add or configure a provider in Settings.');
      onOpenSettings?.();
      return;
    }

    const compModel =
      compSettings.model || modelForEndpoint(conv, compEndpoint) || '';

    const toCompress = available.slice(0, compressCount);
    const firstKept = available[compressCount];
    const lastCompressed = toCompress[toCompress.length - 1];

    setIsCompressing(true);
    setErrorMessage(null);

    try {
      const summary = await compressConversationMessages({
        endpoint: compEndpoint,
        model: compModel,
        messages: toCompress,
        prompt: compSettings.prompt || defaultCompressionSettings.prompt,
      });

      const cpId = 'cp-' + Date.now();
      const cpMessage: ChatMessage = {
        id: cpId,
        role: 'system',
        content: summary,
        timestamp: Date.now(),
        parentId: lastCompressed.id,
        isCheckpoint: true,
        compressedCount: toCompress.length,
      };

      setConversations((prev) => {
        const next = prev.map((c) => {
          if (c.id !== conv.id) return c;
          const updatedMsgs = c.messages.map((m) =>
            firstKept && m.id === firstKept.id ? { ...m, parentId: cpId } : m
          );
          return {
            ...c,
            updatedAt: Date.now(),
            messages: [...updatedMsgs, cpMessage],
            activeLeafId: firstKept ? c.activeLeafId : cpId,
          };
        });
        persistState(next, settingsRef.current);
        return next;
      });

      addToast('success', `Compressed ${toCompress.length} messages into a checkpoint.`);
    } catch (err: any) {
      console.error('Compression error:', err);
      const msg = err?.message || 'Failed to compress conversation.';
      setErrorMessage(msg);
    } finally {
      setIsCompressing(false);
    }
  };

  // Keep the compress shortcut pointed at the latest handler.
  useEffect(() => {
    compressActionRef.current = () => {
      void handleCompressConversation();
    };
  });

  // Which system role applies to the active conversation (or the pending
  // selection for a not-yet-created chat).
  const activeSystemRoleId = (() => {
    if (!activeConversation) {
      return preferredSystemRoleId !== undefined
        ? preferredSystemRoleId
        : (settings.defaultSystemRoleId ?? null);
    }
    if (activeConversation.systemRoleId !== undefined) {
      return activeConversation.systemRoleId;
    }
    if (activeConversation.systemPrompt === undefined) {
      return settings.defaultSystemRoleId ?? null;
    }
    const prompt = activeConversation.systemPrompt;
    if (!prompt) return null;
    const match = (settings.systemRoles ?? []).find((r) => r.prompt === prompt);
    return match?.id ?? null;
  })();

  const activeThinkingLevel = activeConversation
    ? activeConversation.thinkingLevel ?? 'off'
    : preferredThinkingLevel;

  return {
    // State
    conversations,
    setConversations,
    activeId,
    setActiveId,
    settings,
    setSettings,
    input,
    setInput,
    isLoading,
    isCompressing,
    errorMessage,
    setErrorMessage,
    preferredSystemRoleId,
    // Derived
    activeConversation,
    activePath,
    activeModel,
    activeThinkingLevel,
    modelGroups,
    activeSystemRoleId,
    // Toasts
    toasts,
    addToast,
    dismissToast,
    // Persistence (for keyboard-driven actions that bypass handlers)
    persistState,
    // False until the persisted db/settings have loaded.
    isReady,
    // Refs used by the global shortcut handler in App
    compressActionRef,
    // Handlers
    handleSelectBranch,
    handleForkToNewChat,
    handleAbortStream,
    handleSelectSystemRole,
    handleSelectModel,
    handleSelectThinkingLevel,
    handleSaveScrollPosition,
    handleNewChat,
    handleDeleteConversation,
    handleRenameConversation,
    handleSaveSettings,
    handleSendMessage,
    handleRegenerate,
    handleCycleVariant,
    handleEditUserMessage,
    handleToggleCheckpoint,
    handleCompressConversation,
  };
}
