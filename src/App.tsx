import { useState, useEffect, useCallback, useRef } from 'react';
import { Conversation, AppSettings, AppUpdateState, ChatMessage, EndpointConfig, ModelGroup } from './types';
import { loadDatabase, loadSettings, saveConversations, saveSettings, defaultSettings, defaultCompressionSettings } from './services/storage';
import { sendChatMessage, generateChatTitle, compressConversationMessages } from './services/ai';
import { defaultShortcuts, matchShortcut } from './services/shortcuts';
import { applyTheme, applyUiPreferences } from './services/themes';
import { getActivePath, getPathTo, getSiblings, deepestLeaf, buildContextForAI, isCompressionCheckpoint, estimateTokens } from './services/branches';
import { branchToNode, exportFileName, saveTextFile, toMarkdown } from './services/export';
import {
  compareVersions,
  fetchLatestRelease,
  findWindowsAsset,
  GITHUB_RELEASES_PAGE,
} from './services/releases';
import { Sidebar } from './components/Sidebar';
import { ChatArea } from './components/chat/ChatArea';
import { SettingsModal } from './components/settings/SettingsModal';
import { UpdateModal } from './components/update/UpdateModal';
import { MarkdownContent } from './components/markdown/MarkdownContent';
import { Modal } from './components/common/Modal';
import { Toast } from './components/common/Toast';
import { TextCaret } from './components/common/TextCaret';
import { ThemedTooltip } from './components/common/ThemedTooltip';
import { useToasts } from './hooks/useToasts';
import { Sparkles, RefreshCw, RotateCcw } from 'lucide-react';

/**
 * Coalesce streamed deltas into a single React update per animation frame.
 * Providers can emit dozens of chunks per second; re-rendering the app for
 * every chunk makes the text appear in jittery bursts.
 */
function createTextFlusher(apply: (text: string) => void) {
  let frame: number | null = null;
  let latest = '';
  let dirty = false;

  const flush = () => {
    frame = null;
    if (!dirty) return;
    dirty = false;
    apply(latest);
  };

  return {
    push(text: string) {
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

const COMPACT_BREAKPOINT = 900;

export default function App() {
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
  const streamAbortRef = useRef<AbortController | null>(null);
  const { toasts, addToast, dismissToast } = useToasts();
  const defaultSystemPrompt =
    settings.systemRoles?.find((r) => r.id === settings.defaultSystemRoleId)?.prompt ||
    settings.systemRoles?.[0]?.prompt ||
    '';
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);

  // Apply active theme to <html> and native window titlebar
  useEffect(() => {
    applyTheme(settings.theme, settings.themeMode);
    applyUiPreferences(settings);
  }, [settings.theme, settings.themeMode, settings.fontFamily, settings.highContrastText, settings.smoothCursor]);

  // Track compact (narrow window) mode: below the breakpoint the sidebar
  // becomes an overlay drawer so the chat keeps the full width.
  useEffect(() => {
    const onResize = () => setIsCompact(window.innerWidth < COMPACT_BREAKPOINT);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // 'auto' mode follows live OS light/dark switches too.
  useEffect(() => {
    if (settings.themeMode !== 'auto') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => applyTheme(settings.theme, 'auto');
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [settings.themeMode, settings.theme]);

  // Open all external http/https links in the user's default browser
  useEffect(() => {
    const handleLinkClick = (e: MouseEvent) => {
      const anchor = (e.target as HTMLElement | null)?.closest('a');
      if (!anchor) return;
      const href = anchor.getAttribute('href');
      if (!href) return;
      if (/^https?:\/\//i.test(href) && window.electronAPI?.openExternal) {
        e.preventDefault();
        void window.electronAPI.openExternal(href);
      }
    };
    document.addEventListener('click', handleLinkClick);
    return () => document.removeEventListener('click', handleLinkClick);
  }, []);
  const [searchFocusNonce, setSearchFocusNonce] = useState<number>(0);
  // Latest compress action, refreshed every render so the keydown handler
  // (registered once per settings change) never calls a stale closure.
  const compressActionRef = useRef<() => void>(() => {});
  const [isCompact, setIsCompact] = useState<boolean>(
    () => typeof window !== 'undefined' && window.innerWidth < COMPACT_BREAKPOINT
  );
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(
    () => typeof window !== 'undefined' ? window.innerWidth >= COMPACT_BREAKPOINT : true
  );
  const [input, setInput] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isCompressing, setIsCompressing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [preferredModel, setPreferredModel] = useState<string | null>(null);
  const [preferredSystemRoleId, setPreferredSystemRoleId] = useState<string | null | undefined>(undefined);
  const [modelMenuOpen, setModelMenuOpen] = useState<boolean>(false);
  const [diagramOpen, setDiagramOpen] = useState<boolean>(false);
  const [systemRoleMenuOpen, setSystemRoleMenuOpen] = useState<boolean>(false);
  const [updatedModal, setUpdatedModal] = useState<{ version: string; notes: string } | null>(null);
  const [appVersion, setAppVersion] = useState<string>(__APP_VERSION__);
  const [updateState, setUpdateState] = useState<AppUpdateState>({ status: 'idle' });
  const [updateModalOpen, setUpdateModalOpen] = useState<boolean>(false);

  // Sync app version & subscribe to Electron auto-updater events
  useEffect(() => {
    let active = true;
    const updater = window.electronAPI?.updater;

    const initVersion = async () => {
      const currentVersion = updater ? await updater.getVersion().catch(() => __APP_VERSION__) : __APP_VERSION__;
      if (!active) return;
      setAppVersion(currentVersion);

      const KEY = 'quite_last_seen_version';
      try {
        const last = localStorage.getItem(KEY);
        if (!last) {
          localStorage.setItem(KEY, currentVersion);
        } else if (last !== currentVersion) {
          setUpdatedModal({
            version: currentVersion,
            notes: 'Quite has been updated with new features, improvements, and bug fixes.',
          });
          void fetchLatestRelease().then((rel) => {
            const relVer = String(rel?.tag_name || '').replace(/^v/i, '').trim();
            if (rel?.body && relVer === currentVersion) {
              setUpdatedModal((prev) =>
                prev ? { ...prev, notes: String(rel.body) } : prev
              );
            }
          });
        }
      } catch {
        // ignore storage errors
      }
    };

    void initVersion();

    if (!updater) return () => { active = false; };

    const unsubscribe = updater.onEvent((event) => {
      if (event.type === 'checking') {
        setUpdateState((prev) => ({ ...prev, status: 'checking', error: undefined }));
      } else if (event.type === 'available') {
        setUpdateState({
          status: 'available',
          version: event.version,
          notes: event.notes,
          downloadUrl: event.downloadUrl,
          releaseUrl: event.releaseUrl,
        });
        setUpdateModalOpen(true);
      } else if (event.type === 'not-available') {
        setUpdateState({ status: 'latest', version: event.version });
      } else if (event.type === 'progress') {
        setUpdateState((prev) => ({
          ...prev,
          status: 'downloading',
          progress: {
            percent: event.percent,
            bytesPerSecond: event.bytesPerSecond,
            transferred: event.transferred,
            total: event.total,
          },
        }));
      } else if (event.type === 'downloaded') {
        setUpdateState((prev) => ({
          ...prev,
          status: 'downloaded',
          version: event.version,
          notes: event.notes || prev.notes,
        }));
        setUpdateModalOpen(true);
      } else if (event.type === 'error') {
        setUpdateState((prev) => ({
          ...prev,
          status: 'error',
          error: event.message,
        }));
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const handleCheckForUpdates = useCallback(async () => {
    if (updateState.status === 'checking' || updateState.status === 'downloading') return;
    setUpdateState((prev) => ({ ...prev, status: 'checking', error: undefined }));

    if (window.electronAPI?.updater) {
      await window.electronAPI.updater.checkForUpdates(false);
      return;
    }

    // Browser preview fallback
    try {
      const release = await fetchLatestRelease();
      if (!release) throw new Error('Failed to check updates');
      const latestTag = String(release?.tag_name || '').replace(/^v/i, '').trim();
      if (!latestTag || compareVersions(latestTag, appVersion) <= 0) {
        setUpdateState({ status: 'latest', version: appVersion });
        return;
      }
      const exeAsset = findWindowsAsset(release);
      setUpdateState({
        status: 'available',
        version: latestTag,
        notes: String(release?.body || 'No release notes provided.'),
        downloadUrl:
          exeAsset?.browser_download_url ||
          release?.html_url ||
          GITHUB_RELEASES_PAGE,
      });
      setUpdateModalOpen(true);
    } catch (err: any) {
      setUpdateState({ status: 'error', error: err?.message || 'Failed to check updates.' });
    }
  }, [updateState.status, appVersion]);

  const handleDownloadUpdate = useCallback(async () => {
    if (window.electronAPI?.updater) {
      setUpdateState((prev) => ({
        ...prev,
        status: 'downloading',
        progress: { percent: 0, bytesPerSecond: 0, transferred: 0, total: 0 },
        error: undefined,
      }));
      const res = await window.electronAPI.updater.downloadUpdate();
      if (res?.openedExternal) {
        setUpdateModalOpen(false);
        setUpdateState((prev) => ({ ...prev, status: 'available' }));
      }
      return;
    }
    if (updateState.downloadUrl) {
      window.open(updateState.downloadUrl, '_blank', 'noreferrer');
    }
  }, [updateState.downloadUrl]);

  const handleInstallUpdate = useCallback(() => {
    void window.electronAPI?.updater?.installUpdate();
  }, []);

  // Initial database load
  useEffect(() => {
    async function init() {
      const db = await loadDatabase();
      setConversations(db.conversations || []);
      // Settings live in settings.json; the db-embedded copy is only a
      // migration fallback for installs upgrading from older versions.
      const loadedSettings = await loadSettings(db.settings);
      setSettings(loadedSettings);
      if (db.conversations && db.conversations.length > 0) {
        setActiveId(db.conversations[0].id);
      }
    }
    init();
  }, []);

  // Save changes: conversations -> quite_db.json, settings -> settings.json.
  const persistState = (newConvs: Conversation[], newSettings: AppSettings) => {
    void saveConversations(newConvs);
    void saveSettings(newSettings);
  };

  // Live persistence: streamed deltas arrive many times per second, so we
  // debounce writes to disk. The latest state always wins — nothing is lost
  // if the app is closed mid-stream.
  const persistTimerRef = useRef<number | null>(null);
  const pendingPersistRef = useRef<{ convs: Conversation[]; settings: AppSettings } | null>(null);
  const schedulePersist = useCallback((convs: Conversation[]) => {
    pendingPersistRef.current = { convs, settings: settingsRef.current };
    if (persistTimerRef.current !== null) return;
    persistTimerRef.current = window.setTimeout(() => {
      persistTimerRef.current = null;
      const pending = pendingPersistRef.current;
      pendingPersistRef.current = null;
      if (pending) persistState(pending.convs, pending.settings);
    }, 800);
  }, []);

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeConversation = conversations.find((c) => c.id === activeId);

  // Everything the user can see: the path from the root to the active leaf.
  const activePath = activeConversation
    ? getActivePath(activeConversation.messages, activeConversation.activeLeafId)
    : [];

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
    const conv = activeConversation;
    if (!conv) return;
    const path = getActivePath(conv.messages, messageId);
    if (path.length === 0) return;

    let title: string;
    if (customName && customName.trim()) {
      // User supplied a name — still deduplicate if it collides.
      const taken = new Set(conversations.map((c) => c.title));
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

      const taken = new Set(conversations.map((c) => c.title));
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

    const updated = [forked, ...conversations];
    setConversations(updated);
    setActiveId(forked.id);
    setErrorMessage(null);
    persistState(updated, settings);
    addToast('success', 'Forked into a new chat.');
  };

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
    const id = conv?.endpointId;
    if (id) {
      const match = settings.endpoints.find((e) => e.id === id);
      if (match) return match;
    }
    return activeEndpoint;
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
    content: string
  ): Conversation[] => {
    const next = conversationsRef.current.map((c) => {
      if (c.id !== convId) return c;
      return {
        ...c,
        updatedAt: Date.now(),
        messages: c.messages.map((m) =>
          m.id === nodeId ? { ...m, content } : m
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
          ? { ...c, systemPrompt: prompt, updatedAt: Date.now() }
          : c
      );
      persistState(next, settingsRef.current);
      return next;
    });
  };

  const handleSelectModel = (model: string, endpointId: string) => {
    setPreferredModel(model);

    const nextSettings: AppSettings = { ...settings, activeEndpointId: endpointId };
    setSettings(nextSettings);

    let nextConvs = conversations;
    if (activeId) {
      nextConvs = conversations.map((c) =>
        c.id === activeId ? { ...c, model, endpointId, updatedAt: Date.now() } : c
      );
      setConversations(nextConvs);
    }

    persistState(nextConvs, nextSettings);
  };

  const handleNewChat = useCallback(() => {
    // Already sitting in a blank chat: focus the composer instead of stacking
    // another empty conversation on top of it.
    if (activeConversation && activeConversation.messages.length === 0) {
      document
        .querySelector<HTMLTextAreaElement>('[data-chat-input]')
        ?.focus();
      return;
    }

    const newConv: Conversation = {
      id: 'chat-' + Date.now(),
      title: 'New chat',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      endpointId: settings.activeEndpointId,
      model: preferredModel || activeEndpoint?.models[0]?.id,
      messages: [],
    };
    const updated = [newConv, ...conversations];
    setConversations(updated);
    setActiveId(newConv.id);
    persistState(updated, settings);
    setErrorMessage(null);
  }, [
    activeConversation,
    conversations,
    settings,
    preferredModel,
    activeEndpoint,
  ]);

  // Global keyboard shortcuts
  useEffect(() => {
    const sc = { ...defaultShortcuts, ...(settings.shortcuts || {}) };
    // Migrate legacy state where model selector still used the focus-input key.
    if (sc.modelSelector && sc.modelSelector === sc.focusInput) {
      sc.modelSelector = defaultShortcuts.modelSelector;
    }

    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typingElsewhere =
        !!target?.closest?.('input, textarea, [contenteditable="true"]') &&
        !target?.closest?.('[data-chat-input]');

      if (matchShortcut(e, sc.toggleSidebar)) {
        e.preventDefault();
        setIsSidebarOpen((v) => !v);
        return;
      }

      // Focus the message box (toggle in / out).
      if (matchShortcut(e, sc.focusInput)) {
        if (typingElsewhere) return;
        const el = document.querySelector(
          '[data-chat-input]'
        ) as HTMLTextAreaElement | null;
        if (!el) return;
        e.preventDefault();
        if (document.activeElement === el) {
          el.blur();
        } else {
          el.focus();
        }
        return;
      }

      if (matchShortcut(e, sc.modelSelector)) {
        if (typingElsewhere) return;
        e.preventDefault();
        setModelMenuOpen(true);
        return;
      }

      if (matchShortcut(e, sc.openSettings)) {
        e.preventDefault();
        setIsSettingsOpen((v) => !v);
        return;
      }

      if (matchShortcut(e, sc.toggleMap)) {
        if (isSettingsOpen) return;
        e.preventDefault();
        setDiagramOpen((v) => !v);
        return;
      }

      if (matchShortcut(e, sc.compress)) {
        e.preventDefault();
        compressActionRef.current();
        return;
      }

      if (matchShortcut(e, sc.searchChats)) {
        if (isSettingsOpen) return;
        e.preventDefault();
        const searchEl = document.querySelector(
          '[data-sidebar-search]'
        ) as HTMLElement | null;
        // Toggle: focused search means "close it" — blur and hide the sidebar.
        if (searchEl && document.activeElement === searchEl) {
          searchEl.blur();
          setIsSidebarOpen(false);
        } else {
          setIsSidebarOpen(true);
          setSearchFocusNonce((n) => n + 1);
        }
        return;
      }

      if (matchShortcut(e, sc.copyLastReply)) {
        if (typingElsewhere || isSettingsOpen || diagramOpen) return;
        const lastAssistant = [...activePath]
          .reverse()
          .find((m) => m.role === 'assistant' && m.content.trim());
        e.preventDefault();
        if (!lastAssistant) {
          addToast('info', 'No reply to copy yet.');
          return;
        }
        void navigator.clipboard
          .writeText(lastAssistant.content)
          .then(() => addToast('success', 'Reply copied.'))
          .catch(() => addToast('error', 'Copy failed.'));
        return;
      }

      if (matchShortcut(e, sc.exportChat)) {
        if (isSettingsOpen || diagramOpen) return;
        e.preventDefault();
        void (async () => {
          const conv = activeConversation;
          const leafId = conv?.activeLeafId ?? activePath[activePath.length - 1]?.id;
          if (!conv || !leafId) {
            addToast('info', 'Nothing to export yet.');
            return;
          }
          const content = toMarkdown(conv.title, [
            branchToNode(conv.messages, leafId),
          ]);
          const res = await saveTextFile({
            defaultName: exportFileName(conv.title, 'md'),
            content,
            mime: 'text/markdown',
            filters: [{ name: 'Markdown', extensions: ['md'] }],
          });
          if (res.saved) addToast('success', 'Chat exported.');
          else if (res.error) addToast('error', `Export failed: ${res.error}`);
        })();
        return;
      }

      if (matchShortcut(e, sc.nextChat) || matchShortcut(e, sc.prevChat)) {
        if (isSettingsOpen || diagramOpen || conversations.length < 2) return;
        e.preventDefault();
        const dir = matchShortcut(e, sc.nextChat) ? 1 : -1;
        const idx = conversations.findIndex((c) => c.id === activeId);
        const next =
          conversations[(idx + dir + conversations.length) % conversations.length];
        if (next && next.id !== activeId) {
          setActiveId(next.id);
          if (isCompact) setIsSidebarOpen(false);
        }
        return;
      }

      if (matchShortcut(e, sc.newChat)) {
        e.preventDefault();
        handleNewChat();
        return;
      }
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    settings.shortcuts,
    isSettingsOpen,
    diagramOpen,
    isCompact,
    handleNewChat,
    activePath,
    activeConversation,
    conversations,
    activeId,
    addToast,
  ]);

  // Vim-style scrolling: arrows and W/S glide continuously while held,
  // PageUp/PageDown/Home/End/Space jump per press. Suppressed while typing
  // or when a modal (settings or map) covers the chat.
  useEffect(() => {
    const held = new Set<'up' | 'down'>();
    let raf = 0;
    let last = performance.now();
    const el = () =>
      document.querySelector<HTMLElement>('[data-chat-scroll]');
    const loop = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const node = el();
      if (node && held.size) {
        const dir = (held.has('down') ? 1 : 0) - (held.has('up') ? 1 : 0);
        node.scrollTop += dir * 1100 * dt;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    const onKey = (e: KeyboardEvent) => {
      if (isSettingsOpen || diagramOpen) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target?.closest('input, textarea, select, [contenteditable="true"]')
      )
        return;
      const node = el();
      if (!node) return;

      const k = e.key;
      if (k === 'ArrowUp' || k === 'w' || k === 'W') {
        held.add('up');
        e.preventDefault();
      } else if (k === 'ArrowDown' || k === 's' || k === 'S') {
        held.add('down');
        e.preventDefault();
      } else if (k === 'PageUp') {
        node.scrollTop -= node.clientHeight * 0.9;
        e.preventDefault();
      } else if (k === 'PageDown') {
        node.scrollTop += node.clientHeight * 0.9;
        e.preventDefault();
      } else if (
        k === ' ' &&
        (!target ||
          target === document.body ||
          target === node ||
          target.closest('button, a, [role="button"]') === null)
      ) {
        node.scrollTop += node.clientHeight * 0.9;
        e.preventDefault();
      } else if (k === 'Home') {
        node.scrollTop = 0;
        e.preventDefault();
      } else if (k === 'End') {
        node.scrollTop = node.scrollHeight;
        e.preventDefault();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key;
      if (k === 'ArrowUp' || k === 'w' || k === 'W') held.delete('up');
      else if (k === 'ArrowDown' || k === 's' || k === 'S') held.delete('down');
    };
    const clear = () => held.clear();
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clear);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clear);
    };
  }, [isSettingsOpen, diagramOpen]);

  const handleDeleteConversation = (id: string) => {
    const updated = conversations.filter((c) => c.id !== id);
    setConversations(updated);
    if (activeId === id) {
      setActiveId(updated.length > 0 ? updated[0].id : null);
    }
    persistState(updated, settings);
  };

  const handleRenameConversation = (id: string, newTitle: string) => {
    const trimmed = newTitle.trim();
    if (!trimmed) return;
    const updated = conversations.map((c) =>
      c.id === id ? { ...c, title: trimmed, updatedAt: Date.now() } : c
    );
    setConversations(updated);
    persistState(updated, settings);
  };

  const handleSaveSettings = (newSettings: AppSettings) => {
    setSettings(newSettings);
    persistState(conversations, newSettings);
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

    const endpoint = endpointForConversation(activeConversation);
    if (!endpoint || !isEndpointReady(endpoint)) {
      setErrorMessage('Please add or configure a provider in Settings.');
      setIsSettingsOpen(true);
      return;
    }

    setErrorMessage(null);

    let targetConv = activeConversation;
    let currentConvs = conversationsRef.current;

    // If no conversation is active, create one
    if (!targetConv) {
      const initialSystemPrompt =
        preferredSystemRoleId === null
          ? ''
          : preferredSystemRoleId !== undefined
            ? (settings.systemRoles?.find((r) => r.id === preferredSystemRoleId)?.prompt ?? '')
            : defaultSystemPrompt;
      const newConv: Conversation = {
        id: 'chat-' + Date.now(),
        title: input.trim().slice(0, 30) || 'New chat',
        createdAt: Date.now(),
        updatedAt: Date.now(),
        endpointId: endpoint.id,
        model: preferredModel || endpoint.models[0]?.id,
        systemPrompt: initialSystemPrompt,
        messages: [],
      };
      currentConvs = [newConv, ...currentConvs];
      targetConv = newConv;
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

    const flusher = createTextFlusher((text) => {
      setConversations((prev) => {
        const next = prev.map((c) => {
          if (c.id !== targetConv!.id) return c;
          return {
            ...c,
            messages: c.messages.map((m) =>
              m.id === assistantPlaceholderId ? { ...m, content: text } : m
            ),
          };
        });
        // Live-save streamed content (debounced) and keep the ref current.
        conversationsRef.current = next;
        schedulePersist(next);
        return next;
      });
    });

    let accumulatedContent = '';
    try {
      const reply = await sendChatMessage({
        endpoint,
        model: targetConv.model || endpoint.models[0]?.id,
        systemPrompt: targetConv.systemPrompt ?? defaultSystemPrompt,
        messages: buildContextForAI(updatedMessages),
        signal: abortController.signal,
        onDelta: (delta) => {
          accumulatedContent += delta;
          flusher.push(accumulatedContent);
        },
      });

      flusher.flush();

      const next = commitAssistantReply(
        targetConv.id,
        assistantPlaceholderId,
        reply || accumulatedContent
      );

      const compCfg = settingsRef.current.compression;
      if (compCfg?.autoCompress) {
        const updatedConv = next.find((c) => c.id === targetConv!.id);
        if (updatedConv) {
          const latestPath = getActivePath(updatedConv.messages, updatedConv.activeLeafId);
          const activeTokens = estimateTokens(buildContextForAI(latestPath));
          const threshold = Math.max(2000, Number(compCfg.autoCompressThreshold) || 16000);
          if (activeTokens >= threshold) {
            void handleCompressConversation(targetConv.id, next);
          }
        }
      }

      if (isFirstMessage) {
        void generateTitleForConversation(
          targetConv.id,
          userMessage.content,
          endpoint,
          targetConv.model || endpoint.models[0]?.id || '',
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
          accumulatedContent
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
    const conv = activeConversation;
    if (!conv) return;
    const endpoint = endpointForConversation(conv);
    if (!endpoint || !isEndpointReady(endpoint)) {
      setErrorMessage('Please add or configure a provider in Settings.');
      setIsSettingsOpen(true);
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

    const flusher = createTextFlusher((text) => {
      setConversations((prev) => {
        const next = prev.map((c) =>
          c.id !== conv.id
            ? c
            : {
                ...c,
                updatedAt: Date.now(),
                messages: c.messages.map((m) =>
                  m.id === replyId ? { ...m, content: text } : m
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
        model: conv.model || endpoint.models[0]?.id,
        systemPrompt: conv.systemPrompt ?? defaultSystemPrompt,
        messages: buildContextForAI(contextMessages),
        signal: abortController.signal,
        onDelta: (delta) => {
          accumulatedContent += delta;
          flusher.push(accumulatedContent);
        },
      });

      flusher.flush();
      commitAssistantReply(conv.id, replyId, reply || accumulatedContent);
    } catch (err: any) {
      flusher.cancel();
      if (err?.name === 'AbortError') {
        commitAssistantReply(conv.id, replyId, accumulatedContent);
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
    const conv = activeConversation;
    if (!conv) return;
    const endpoint = endpointForConversation(conv);
    if (!endpoint || !isEndpointReady(endpoint)) {
      setErrorMessage('Please add or configure a provider in Settings.');
      setIsSettingsOpen(true);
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

    const flusher = createTextFlusher((streamText) => {
      setConversations((prev) => {
        const next = prev.map((c) =>
          c.id !== conv.id
            ? c
            : {
                ...c,
                messages: c.messages.map((m) =>
                  m.id === newAssistant.id ? { ...m, content: streamText } : m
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
        model: conv.model || endpoint.models[0]?.id,
        systemPrompt: conv.systemPrompt ?? defaultSystemPrompt,
        messages: buildContextForAI([...contextBefore, newUser]),
        signal: abortController.signal,
        onDelta: (delta) => {
          accumulatedContent += delta;
          flusher.push(accumulatedContent);
        },
      });

      flusher.flush();
      commitAssistantReply(conv.id, newAssistant.id, reply || accumulatedContent);
    } catch (err: any) {
      flusher.cancel();
      if (err?.name === 'AbortError') {
        // Keep the edited user message and whatever partial reply streamed in.
        commitAssistantReply(conv.id, newAssistant.id, accumulatedContent);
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
    if (targetMsg && isCompressionCheckpoint(targetMsg)) {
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
      ? convSource.find((c) => c.id === targetConvId) || activeConversation
      : activeConversation;
    if (!conv) return;

    const path = getActivePath(conv.messages, conv.activeLeafId);
    if (path.length === 0) {
      addToast('info', 'No messages to compress.');
      return;
    }

    const compSettings = {
      ...defaultCompressionSettings,
      ...(settings.compression || {}),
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
        settings.endpoints.find((e) => e.id === compSettings.endpointId)) ||
      endpointForConversation(conv) ||
      activeEndpoint;

    if (!isEndpointReady(compEndpoint)) {
      setErrorMessage('Please add or configure a provider in Settings.');
      setIsSettingsOpen(true);
      return;
    }

    const compModel =
      compSettings.model || conv.model || compEndpoint?.models[0]?.id || '';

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

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-th-main text-th-text">
      <Sidebar
        conversations={conversations}
        activeId={activeId}
        onSelectConversation={(id) => {
          setActiveId(id);
          setErrorMessage(null);
          if (isCompact) setIsSidebarOpen(false);
        }}
        onNewChat={() => {
          handleNewChat();
          if (isCompact) setIsSidebarOpen(false);
        }}
        onDeleteConversation={handleDeleteConversation}
        onRenameConversation={handleRenameConversation}
        onOpenSettings={() => setIsSettingsOpen(true)}
        isOpen={isSidebarOpen}
        onToggleOpen={() => setIsSidebarOpen(!isSidebarOpen)}
        overlay={isCompact}
        searchFocusNonce={searchFocusNonce}
        settings={settings}
      />

      <main className="flex-1 flex flex-col h-full overflow-hidden">
        <ChatArea
          messages={activePath}
          allMessages={activeConversation?.messages || []}
          onSelectBranch={handleSelectBranch}
          onForkBranch={handleForkToNewChat}
          conversationTitle={activeConversation?.title}
          conversationId={activeId}
          input={input}
          onInputChange={setInput}
          onSend={handleSendMessage}
          isLoading={isLoading}
          errorMessage={errorMessage}
          isSidebarOpen={isSidebarOpen}
          onToggleSidebar={() => setIsSidebarOpen((v) => !v)}
          onRegenerate={handleRegenerate}
          onChangeVariant={handleCycleVariant}
          onEditUserMessage={handleEditUserMessage}
          groups={modelGroups}
          model={activeModel}
          onSelectModel={handleSelectModel}
          modelMenuOpen={modelMenuOpen}
          onModelMenuOpenChange={setModelMenuOpen}
          onAddProvider={() => setIsSettingsOpen(true)}
          systemRoles={settings.systemRoles ?? []}
          activeSystemRoleId={
            (() => {
              if (!activeConversation) {
                return preferredSystemRoleId !== undefined
                  ? preferredSystemRoleId
                  : (settings.defaultSystemRoleId ?? null);
              }
              if (activeConversation.systemPrompt === undefined) {
                return settings.defaultSystemRoleId ?? null;
              }
              const prompt = activeConversation.systemPrompt;
              if (!prompt) return null;
              const match = (settings.systemRoles ?? []).find((r) => r.prompt === prompt);
              return match?.id ?? null;
            })()
          }
          onSelectSystemRole={handleSelectSystemRole}
          systemRoleMenuOpen={systemRoleMenuOpen}
          onSystemRoleMenuOpenChange={setSystemRoleMenuOpen}
          diagramOpen={diagramOpen}
          onDiagramOpenChange={setDiagramOpen}
          onCompress={() => void handleCompressConversation()}
          isCompressing={isCompressing}
          onToggleCheckpoint={handleToggleCheckpoint}
          onAbort={handleAbortStream}
          onNotify={(type, msg) => addToast(type, msg)}
        />
      </main>

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        compact={isCompact}
        settings={settings}
        onSave={handleSaveSettings}
        onNotify={(msg) => addToast('success', msg)}
        appVersion={appVersion}
        updateState={updateState}
        onCheckUpdates={handleCheckForUpdates}
        onDownloadUpdate={handleDownloadUpdate}
        onInstallUpdate={handleInstallUpdate}
      />

      <UpdateModal
        isOpen={updateModalOpen}
        currentVersion={appVersion}
        updateState={updateState}
        onDownload={handleDownloadUpdate}
        onInstall={handleInstallUpdate}
        onRetry={handleCheckForUpdates}
        onClose={() => setUpdateModalOpen(false)}
      />

      {!updateModalOpen && (updateState.status === 'downloading' || updateState.status === 'downloaded') && (
        <button
          type="button"
          onClick={() => setUpdateModalOpen(true)}
          className="fixed bottom-4 right-4 z-[75] flex items-center gap-2 px-3.5 py-2 rounded-xl bg-th-panel border border-th-border shadow-lg text-xs text-th-text hover:bg-th-surface transition-colors cursor-pointer"
        >
          {updateState.status === 'downloading' ? (
            <>
              <RefreshCw className="w-3.5 h-3.5 animate-spin text-th-muted" />
              <span>
                Downloading update… {Math.round(updateState.progress?.percent ?? 0)}%
              </span>
            </>
          ) : (
            <>
              <RotateCcw className="w-3.5 h-3.5 text-emerald-500" />
              <span>Update ready — Restart to install</span>
            </>
          )}
        </button>
      )}

      {updatedModal && (
        <Modal
          onClose={() => {
            try {
              localStorage.setItem('quite_last_seen_version', updatedModal.version);
            } catch {}
            setUpdatedModal(null);
          }}
          backdropClassName="z-[80] bg-black/70"
          panelClassName="w-[440px] max-w-[90vw] p-5"
        >
          <div className="flex items-center gap-2.5 mb-2 text-emerald-500">
            <Sparkles className="w-4 h-4 shrink-0" />
            <h3 className="text-sm font-semibold text-th-text">
              Quite Updated to v{updatedModal.version}
            </h3>
          </div>
          <div className="max-h-56 overflow-y-auto pr-1 text-xs text-th-text-2 mb-5">
            <MarkdownContent content={updatedModal.notes} />
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                try {
                  localStorage.setItem('quite_last_seen_version', updatedModal.version);
                } catch {}
                setUpdatedModal(null);
              }}
              className="px-4 py-1.5 text-xs rounded-lg bg-th-cta text-th-cta-text hover:bg-th-cta-hover transition-colors font-medium cursor-pointer"
            >
              OK
            </button>
          </div>
        </Modal>
      )}

      {settings.smoothCursor !== false && <TextCaret />}
      <ThemedTooltip />

      {toasts.length > 0 && (
        <div className="fixed top-4 right-4 z-50 flex flex-col gap-2 items-end pointer-events-none">
          {toasts.map((t, i) => (
            <Toast key={t.id} toast={t} onDismiss={dismissToast} delay={i * 70} />
          ))}
        </div>
      )}
    </div>
  );
}
