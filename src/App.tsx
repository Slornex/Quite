import { useState, useEffect, useCallback, useRef, lazy, Suspense } from 'react';
import { defaultShortcuts, matchShortcut, resolveShortcuts } from './services/shortcuts';
import { runEscape } from './services/escape';
import { applyTheme, applyUiPreferences } from './services/themes';
import { branchToNode, exportFileName, saveTextFile, toMarkdown } from './services/export';
import { DEFAULT_MESSAGE_WIDTH_SCALE, DEFAULT_TEXT_SIZE_SCALE } from './services/storage';
import { copyText } from './services/clipboard';
import { useChat } from './hooks/useChat';
import { useUpdater } from './hooks/useUpdater';
import { Sidebar } from './components/Sidebar';
import { ChatArea } from './components/chat/ChatArea';
import { MarkdownContent } from './components/markdown/MarkdownContent';
import { Modal, isModalOpen, onModalStackChange } from './components/common/Modal';
import { Toast } from './components/common/Toast';
import { TextCaret } from './components/common/TextCaret';
import { ThemedTooltip } from './components/common/ThemedTooltip';
import { Sparkles, RefreshCw, RotateCcw } from 'lucide-react';

// Heavy modals are code-split: they only download when first opened.
const SettingsModal = lazy(() =>
  import('./components/settings/SettingsModal').then((m) => ({ default: m.SettingsModal }))
);
const UpdateModal = lazy(() =>
  import('./components/update/UpdateModal').then((m) => ({ default: m.UpdateModal }))
);

const COMPACT_BREAKPOINT = 900;

export default function App() {
  // UI-only state; all conversation/settings state lives in useChat.
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [searchFocusNonce, setSearchFocusNonce] = useState<number>(0);
  const [isCompact, setIsCompact] = useState<boolean>(
    () => typeof window !== 'undefined' && window.innerWidth < COMPACT_BREAKPOINT
  );
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(
    () => typeof window !== 'undefined' ? window.innerWidth >= COMPACT_BREAKPOINT : true
  );
  const [modelMenuOpen, setModelMenuOpen] = useState<boolean>(false);
  const [diagramOpen, setDiagramOpen] = useState<boolean>(false);
  const [systemRoleMenuOpen, setSystemRoleMenuOpen] = useState<boolean>(false);

  // Recently-viewed chats, so Escape can act as "back" when no overlay
  // claims it.
  const chatHistoryRef = useRef<string[]>([]);
  const prevActiveIdRef = useRef<string | null>(null);

  const chat = useChat({
    onOpenSettings: useCallback(() => setIsSettingsOpen(true), []),
  });
  const {
    conversations,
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
    activeConversation,
    activePath,
    activeModel,
    activeThinkingLevel,
    modelGroups,
    activeSystemRoleId,
    toasts,
    addToast,
    dismissToast,
    isReady,
    compressActionRef,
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
  } = chat;

  const {
    appVersion,
    updateState,
    updateModalOpen,
    setUpdateModalOpen,
    updatedModal,
    dismissUpdatedModal,
    handleCheckForUpdates,
    handleDownloadUpdate,
    handleInstallUpdate,
  } = useUpdater();

  // Apply active theme to <html> and native window titlebar
  useEffect(() => {
    applyTheme(settings.theme, settings.themeMode);
    applyUiPreferences(settings);
  }, [settings.theme, settings.themeMode, settings.fontFamily, settings.highContrastText, settings.smoothCursor]);

  // Apply chat layout scales via CSS variables
  useEffect(() => {
    document.documentElement.style.setProperty('--text-scale', (settings.textSizeScale ?? DEFAULT_TEXT_SIZE_SCALE).toString());
    document.documentElement.style.setProperty('--width-scale', (settings.messageWidthScale ?? DEFAULT_MESSAGE_WIDTH_SCALE).toString());
  }, [settings.textSizeScale, settings.messageWidthScale]);

  // Track compact (narrow window) mode: below the breakpoint the sidebar
  // becomes an overlay drawer so the chat keeps the full width.
  useEffect(() => {
    const onResize = () => setIsCompact(window.innerWidth < COMPACT_BREAKPOINT);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Track chat switches for the Escape "back" action.
  useEffect(() => {
    if (prevActiveIdRef.current && prevActiveIdRef.current !== activeId) {
      chatHistoryRef.current.push(prevActiveIdRef.current);
    }
    prevActiveIdRef.current = activeId;
  }, [activeId]);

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

  // When the sidebar closes while one of its fields holds focus (search,
  // rename), hand focus to the composer — the aside stays mounted but
  // invisible, so without this the caret appears lost.
  const prevSidebarOpenRef = useRef(isSidebarOpen);
  useEffect(() => {
    const wasOpen = prevSidebarOpenRef.current;
    prevSidebarOpenRef.current = isSidebarOpen;
    if (!wasOpen || isSidebarOpen) return;
    const active = document.activeElement as HTMLElement | null;
    if (!active?.closest?.('[data-sidebar]')) return;
    if (isSettingsOpen || diagramOpen || isModalOpen()) {
      active.blur();
      return;
    }
    (document.querySelector('[data-chat-input]') as HTMLElement | null)?.focus();
  }, [isSidebarOpen, isSettingsOpen, diagramOpen]);

  // Hide the Windows title bar overlay when any modal/popup is open so the
  // min/max/close buttons don't overlap popup content.
  useEffect(() => {
    const updateOverlay = () => {
      const anyModalOpen = isSettingsOpen || diagramOpen || isModalOpen();
      window.electronAPI?.setTitleBarOverlay?.(!anyModalOpen);
    };
    updateOverlay();
    const unsubscribe = onModalStackChange(updateOverlay);
    return () => {
      unsubscribe();
    };
  }, [isSettingsOpen, diagramOpen]);

  // Global keyboard shortcuts
  useEffect(() => {
    const sc = resolveShortcuts(settings.shortcuts);
    // Migrate legacy state where model selector still used the focus-input key.
    if (sc.modelSelector && sc.modelSelector === sc.focusInput) {
      sc.modelSelector = defaultShortcuts.modelSelector;
    }

    const onKey = (e: KeyboardEvent) => {
      // Nothing is safe to do until the persisted db/settings have loaded.
      if (!isReady) return;
      const target = e.target as HTMLElement | null;
      const typingElsewhere =
        !!target?.closest?.('input, textarea, [contenteditable="true"]') &&
        !target?.closest?.('[data-chat-input]');

      // Escape is the app's universal "back": the topmost registered layer
      // (menu, popover, map, settings sub-state) consumes it first; when
      // nothing claims it, return to the previously viewed chat.
      if (e.key === 'Escape') {
        const inField = !!target?.closest?.(
          'input, textarea, select, [contenteditable="true"]'
        );
        if (runEscape(e)) return;
        if (inField || isSettingsOpen || diagramOpen || isModalOpen()) return;
        const hist = chatHistoryRef.current;
        while (hist.length) {
          const id = hist.pop();
          if (id && id !== activeId && conversations.some((c) => c.id === id)) {
            setActiveId(id);
            break;
          }
        }
        return;
      }

      if (matchShortcut(e, sc.toggleSidebar)) {
        e.preventDefault();
        // Closing while a sidebar field (search/rename) holds focus would
        // strand the caret on a hidden input — hand it to the composer.
        const active = document.activeElement as HTMLElement | null;
        const focusInSidebar = !!active?.closest?.('[data-sidebar]');
        setIsSidebarOpen((v) => !v);
        if (
          isSidebarOpen &&
          focusInSidebar &&
          !isSettingsOpen &&
          !diagramOpen &&
          !isModalOpen()
        ) {
          requestAnimationFrame(() => {
            (document.querySelector('[data-chat-input]') as HTMLElement | null)?.focus();
          });
        }
        return;
      }

      // Focus the message box (toggle in / out). Skipped while the map is
      // open — its own search shortcut owns bare keys like "/" then — and
      // while the composer itself is focused, so "/" stays typeable.
      if (matchShortcut(e, sc.focusInput)) {
        if (typingElsewhere || diagramOpen) return;
        if (target?.closest?.('[data-chat-input]')) return;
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

      if (matchShortcut(e, sc.compactMode)) {
        e.preventDefault();
        void window.electronAPI
          ?.toggleCompactMode?.()
          .then((active) => {
            window.dispatchEvent(
              new CustomEvent('quite:compact-mode', { detail: Boolean(active) })
            );
          });
        return;
      }

      if (matchShortcut(e, sc.alwaysOnTop)) {
        e.preventDefault();
        void window.electronAPI
          ?.toggleAlwaysOnTop?.()
          .then((active) => {
            window.dispatchEvent(
              new CustomEvent('quite:always-on-top', { detail: Boolean(active) })
            );
          });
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
        void copyText(lastAssistant.content).then((ok) =>
          addToast(ok ? 'success' : 'error', ok ? 'Reply copied.' : 'Copy failed.')
        );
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
    isReady,
    settings.shortcuts,
    isSettingsOpen,
    diagramOpen,
    isCompact,
    isSidebarOpen,
    handleNewChat,
    activePath,
    activeConversation,
    conversations,
    activeId,
    addToast,
    compressActionRef,
    setActiveId,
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
      // Don't scroll the chat out from under open pickers/modals.
      if (isSettingsOpen || diagramOpen || modelMenuOpen || systemRoleMenuOpen || isModalOpen()) return;
      // Another handler (e.g. sidebar list navigation) already claimed this key.
      if (e.defaultPrevented) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target?.closest('input, textarea, select, [contenteditable="true"]')
      )
        return;
      const node = el();
      if (!node) return;

      const k = e.key;
      // With the sidebar open, arrows navigate the chat list instead.
      if (isSidebarOpen && (k === 'ArrowUp' || k === 'ArrowDown')) return;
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
  }, [isSettingsOpen, diagramOpen, modelMenuOpen, systemRoleMenuOpen, isSidebarOpen]);

  // Hold the UI until the persisted db/settings finish loading — rendering
  // (or accepting input into) default state first would let pre-load actions
  // overwrite real data on disk.
  if (!isReady) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-th-main text-th-muted">
        <div className="flex items-center gap-3 text-sm">
          <RefreshCw className="w-4 h-4 animate-spin" />
          <span>Loading…</span>
        </div>
      </div>
    );
  }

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
          savedScrollTop={activeConversation?.scrollTop}
          savedScrollFollowBottom={activeConversation?.scrollFollowBottom}
          onSaveScrollPosition={handleSaveScrollPosition}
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
          thinkingLevel={activeThinkingLevel}
          onThinkingLevelChange={handleSelectThinkingLevel}
          collapseThinking={settings.collapseThinking ?? true}
          onSelectModel={handleSelectModel}
          modelMenuOpen={modelMenuOpen}
          onModelMenuOpenChange={setModelMenuOpen}
          onAddProvider={() => setIsSettingsOpen(true)}
          systemRoles={settings.systemRoles ?? []}
          activeSystemRoleId={activeSystemRoleId}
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
          textSizeScale={settings.textSizeScale ?? 1.1}
          messageWidthScale={settings.messageWidthScale ?? 1.0}
          mapSearchShortcut={
            settings.shortcuts?.focusMapSearch ?? defaultShortcuts.focusMapSearch
          }
          onTextSizeScaleChange={(value) => {
            const newSettings = { ...settings, textSizeScale: value };
            setSettings(newSettings);
            chat.handleSaveSettings(newSettings);
          }}
          onMessageWidthScaleChange={(value) => {
            const newSettings = { ...settings, messageWidthScale: value };
            setSettings(newSettings);
            chat.handleSaveSettings(newSettings);
          }}
          scrollbarPosition={settings.scrollbarPosition ?? 'right'}
          compact={isCompact}
        />
      </main>

      {isSettingsOpen && (
        <Suspense fallback={null}>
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
        </Suspense>
      )}

      {updateModalOpen && (
        <Suspense fallback={null}>
          <UpdateModal
            isOpen={updateModalOpen}
            currentVersion={appVersion}
            updateState={updateState}
            onDownload={handleDownloadUpdate}
            onInstall={handleInstallUpdate}
            onRetry={handleCheckForUpdates}
            onClose={() => setUpdateModalOpen(false)}
          />
        </Suspense>
      )}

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
        <Modal onClose={dismissUpdatedModal} backdropClassName="z-[80] bg-black/70" panelClassName="w-[440px] max-w-[90vw] p-5">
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
              onClick={dismissUpdatedModal}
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
