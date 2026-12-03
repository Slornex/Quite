import React, { useRef, useEffect, useLayoutEffect, useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowUp,
  Bot,
  AlertCircle,
  PanelLeft,
  Copy,
  Check,
  RefreshCw,
  Pencil,
  ChevronLeft,
  ChevronRight,
  GitFork,
  Network,
  Minimize2,
  Bookmark,
  Loader2,
} from 'lucide-react';
import { ChatMessage, ModelGroup, SystemRole } from '../types';
import { isCompressionCheckpoint, buildContextForAI, estimateTokens } from '../services/branches';
import { MarkdownContent } from './MarkdownContent';
import { ModelSelector } from './ModelSelector';
import { SystemRoleSelector } from './SystemRoleSelector';
import { BranchDiagram } from './BranchDiagram';

interface ChatAreaProps {
  messages: ChatMessage[];
  allMessages?: ChatMessage[];
  onSelectBranch?: (messageId: string) => void;
  onForkBranch?: (messageId: string, customName?: string) => void;
  conversationTitle?: string;
  conversationId?: string | null;
  input: string;
  onInputChange: (val: string) => void;
  onSend: () => void;
  isLoading: boolean;
  activeModelName?: string;
  errorMessage?: string | null;
  isSidebarOpen?: boolean;
  onToggleSidebar?: () => void;
  onRegenerate?: (messageId: string) => void;
  onChangeVariant?: (messageId: string, dir: 1 | -1) => void;
  onEditUserMessage?: (messageId: string, newText: string) => void;
  groups?: ModelGroup[];
  model?: string;
  onSelectModel?: (model: string, endpointId: string) => void;
  modelMenuOpen?: boolean;
  onModelMenuOpenChange?: (open: boolean) => void;
  /** Opens Settings → Providers when no provider/model is configured. */
  onAddProvider?: () => void;
  systemRoles?: SystemRole[];
  activeSystemRoleId?: string | null;
  onSelectSystemRole?: (roleId: string | null) => void;
  systemRoleMenuOpen?: boolean;
  onSystemRoleMenuOpenChange?: (open: boolean) => void;
  diagramOpen: boolean;
  onDiagramOpenChange: (open: boolean) => void;
  onCompress?: () => void;
  isCompressing?: boolean;
  onToggleCheckpoint?: (messageId: string) => void;
}

const LOADING_WORDS = [
  'Thinking',
  'Writing',
  'Generating',
  'Drafting',
  'Processing',
  'Composing',
  'Reasoning',
  'Formulating',
];

const LoadingDot: React.FC<{ delay: number }> = ({ delay }) => (
  <span
    className="loading-dot inline-block w-1 h-1 rounded-full bg-th-muted"
    style={{ animationDelay: `${delay}ms` }}
  />
);

const LoadingIndicator: React.FC = () => {
  const [wordIndex, setWordIndex] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setWordIndex((i) => (i + 1) % LOADING_WORDS.length);
    }, 1800);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div className="flex items-center gap-2.5">
      <span className="relative flex h-2.5 w-2.5 items-center justify-center">
        <span className="loading-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400/40" />
        <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
      </span>
      <span
        key={wordIndex}
        className="loading-word shimmer-text text-xs font-medium tracking-wide"
      >
        {LOADING_WORDS[wordIndex]}
      </span>
      <span className="flex items-end gap-1 translate-y-[1px]">
        <LoadingDot delay={0} />
        <LoadingDot delay={150} />
        <LoadingDot delay={300} />
      </span>
    </div>
  );
};

const ActionButton: React.FC<{
  onClick: () => void;
  title: string;
  disabled?: boolean;
  children: React.ReactNode;
}> = ({ onClick, title, disabled, children }) => (
  <button
    onClick={onClick}
    title={title}
    disabled={disabled}
    className="p-1.5 rounded-md text-th-muted hover:text-th-text hover:bg-th-surface transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed no-drag"
  >
    {children}
  </button>
);

export const ChatArea: React.FC<ChatAreaProps> = ({
  messages,
  allMessages,
  onSelectBranch,
  onForkBranch,
  conversationTitle,
  conversationId,
  input,
  onInputChange,
  onSend,
  isLoading,
  errorMessage,
  isSidebarOpen,
  onToggleSidebar,
  onRegenerate,
  onChangeVariant,
  onEditUserMessage,
  activeModelName,
  groups,
  model,
  onSelectModel,
  modelMenuOpen = false,
  onModelMenuOpenChange,
  onAddProvider,
  systemRoles = [],
  activeSystemRoleId = null,
  onSelectSystemRole,
  systemRoleMenuOpen = false,
  onSystemRoleMenuOpenChange,
  diagramOpen,
  onDiagramOpenChange,
  onCompress,
  isCompressing = false,
  onToggleCheckpoint,
}) => {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const stickToBottom = useRef<boolean>(true);
  const scrollRaf = useRef<number | null>(null);
  const conversationKeyRef = useRef<string>('');

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState<string>('');
  const [forkDialog, setForkDialog] = useState<{ messageId: string; defaultName: string } | null>(null);
  const [forkName, setForkName] = useState('');
  const forkInputRef = useRef<HTMLInputElement | null>(null);

  // Focus fork name input whenever dialog opens.
  useEffect(() => {
    if (forkDialog) requestAnimationFrame(() => forkInputRef.current?.focus());
  }, [forkDialog]);

  const openForkDialog = (messageId: string) => {
    const defaultName = (conversationTitle || 'Forked chat').trim().slice(0, 50) + ' (fork)';
    setForkName('');
    setForkDialog({ messageId, defaultName });
  };

  const confirmFork = () => {
    if (!forkDialog) return;
    const name = forkName.trim() || forkDialog.defaultName;
    onForkBranch?.(forkDialog.messageId, name);
    setForkDialog(null);
  };

  const activeContextTokens = useMemo(
    () => estimateTokens(buildContextForAI(messages)),
    [messages]
  );

  // Leave room for the native window controls drawn over the title bar.
  // Windows/Linux draw the minimise/maximise/close overlay on the right.
  // `electronAPI` may be missing if the preload failed, so fall back to the UA.
  const overlayPad = useMemo(() => {
    if (typeof window === 'undefined') return 12;
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
    const isElectron = !!window.electronAPI || /electron/i.test(ua);
    if (!isElectron) return 12;
    const platform =
      window.electronAPI?.platform ||
      (/mac/i.test(ua) && !/windows/i.test(ua) ? 'darwin' : 'win32');
    return platform === 'darwin' ? 12 : 150;
  }, []);

  const tree = allMessages ?? messages;
  const activePathIds = useMemo(
    () => new Set(messages.map((m) => m.id)),
    [messages]
  );

  // Precompute sibling positions once per tree instead of scanning the whole
  // message list for every row on every streamed frame.
  const siblingInfo = useMemo(() => {
    const byParent = new Map<string, string[]>();
    for (const m of tree) {
      const key = m.parentId ?? 'root';
      const group = byParent.get(key);
      if (group) group.push(m.id);
      else byParent.set(key, [m.id]);
    }
    const info = new Map<string, { index: number; total: number }>();
    for (const m of tree) {
      const group = byParent.get(m.parentId ?? 'root') || [];
      if (group.length > 1) {
        info.set(m.id, { index: group.indexOf(m.id), total: group.length });
      }
    }
    return info;
  }, [tree]);

  const lastMessage = messages[messages.length - 1];

  // Size the composer before the scroll effect measures the message list.
  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [input]);

  const stopAutoScroll = () => {
    if (scrollRaf.current !== null) {
      cancelAnimationFrame(scrollRaf.current);
      scrollRaf.current = null;
    }
  };

  // Ease towards the bottom instead of teleporting, so new messages and
  // streaming tokens glide into place rather than snapping the whole list.
  const followBottom = () => {
    stopAutoScroll();
    const step = () => {
      const el = scrollRef.current;
      if (!el) {
        scrollRaf.current = null;
        return;
      }
      const target = el.scrollHeight - el.clientHeight;
      const delta = target - el.scrollTop;
      if (Math.abs(delta) < 0.75) {
        el.scrollTop = target;
        scrollRaf.current = null;
        return;
      }
      el.scrollTop += delta * 0.3;
      scrollRaf.current = requestAnimationFrame(step);
    };
    scrollRaf.current = requestAnimationFrame(step);
  };

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const key = conversationId ?? messages[0]?.id ?? 'empty';
    if (conversationKeyRef.current !== key) {
      // Switching chats should land at the bottom instantly.
      conversationKeyRef.current = key;
      stopAutoScroll();
      el.scrollTop = el.scrollHeight;
      return;
    }
    if (stickToBottom.current) followBottom();
  }, [messages, isLoading, isCompressing, conversationId]);

  useEffect(() => stopAutoScroll, []);

  const handleScroll = () => {
    // Ignore the scroll events produced by our own follow animation.
    if (scrollRaf.current !== null) return;
    const el = scrollRef.current;
    if (!el) return;
    stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      onSend();
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((c) => (c === id ? null : c)), 1500);
    } catch {
      setCopiedId(null);
    }
  };

  const startEdit = (m: ChatMessage) => {
    setEditingId(m.id);
    setEditText(m.content);
  };
  const cancelEdit = () => {
    setEditingId(null);
    setEditText('');
  };
  const commitEdit = (id: string) => {
    onEditUserMessage?.(id, editText);
    setEditingId(null);
    setEditText('');
  };

  return (
    <div className="flex-1 flex h-full bg-th-main overflow-hidden">
      <div className="flex-1 flex flex-col min-w-0 h-full relative overflow-hidden">
        {/* Title / Top status minimal bar */}
        <div
          className="h-10 pl-3 flex items-center justify-between border-b border-th-border-subtle/60 drag-region shrink-0"
          style={{ paddingRight: overlayPad }}
        >
          <div className="flex items-center">
            {!isSidebarOpen && (
              <button
                onClick={onToggleSidebar}
                title="Open sidebar"
                className="sidebar-toggle-enter p-1.5 -ml-1 text-th-muted hover:text-th-text hover:bg-th-surface rounded-lg transition-colors no-drag cursor-pointer"
              >
                <PanelLeft className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={() => onDiagramOpenChange(true)}
              title="Open conversation map (Ctrl+M)"
              aria-label="Open conversation map"
              className="flex items-center justify-center w-8 h-8 rounded-lg text-th-muted hover:text-th-text hover:bg-th-surface transition-colors no-drag cursor-pointer"
            >
              <Network className="w-4 h-4" />
            </button>

            <button
              onClick={() => onCompress?.()}
              disabled={isLoading || isCompressing || messages.length === 0}
              title={
                isCompressing
                  ? 'Compressing conversation...'
                  : messages.length > 0
                    ? `Compress conversation (~${activeContextTokens.toLocaleString()} tokens in active context)`
                    : 'Compress conversation into checkpoint'
              }
              aria-label="Compress conversation"
              className="flex items-center justify-center w-8 h-8 rounded-lg text-th-muted hover:text-amber-500 hover:bg-th-surface disabled:opacity-35 disabled:pointer-events-none transition-colors no-drag cursor-pointer"
            >
              {isCompressing ? (
                <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
              ) : (
                <Minimize2 className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        {/* Messages Scroll Area */}
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          onWheel={stopAutoScroll}
          onTouchStart={stopAutoScroll}
          className="flex-1 overflow-y-auto px-6 py-6"
        >
          <div className="w-full max-w-3xl mx-auto space-y-7">
            {messages.length === 0 ? (
              <div className="min-h-[60vh] flex flex-col items-center justify-center text-center">
                <div className="w-12 h-12 rounded-2xl bg-th-surface border border-th-border flex items-center justify-center mb-4 text-th-text-2 shadow-md">
                  <Bot className="w-6 h-6" />
                </div>
                <p className="text-sm font-medium text-th-text-2">Start a new chat</p>
              </div>
            ) : (
              messages.map((m) => {
                const isCompressed = isCompressionCheckpoint(m);
                const isUser = m.role === 'user' && !isCompressed;
                const sibling = siblingInfo.get(m.id) ?? null;
                const canSwap = !!sibling && sibling.total > 1;
                const isEditing = editingId === m.id;
                const isCopied = copiedId === m.id;
                // The empty assistant node is the streaming slot: show the
                // loader inside it so it never swaps elements (and jumps).
                const isPendingReply =
                  !isUser && !isCompressed && isLoading && !m.content && m.id === lastMessage?.id;

                return (
                  <React.Fragment key={m.id}>
                    {isCompressed && (
                      <div className="message-enter flex items-center gap-3 w-full my-3">
                        <div className="flex-1 h-px bg-amber-500/30" />
                        <span className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-amber-400/90 px-2.5 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/25 shrink-0">
                          <Minimize2 className="w-3 h-3" />
                          Compressed · {m.compressedCount} messages
                        </span>
                        <div className="flex-1 h-px bg-amber-500/30" />
                      </div>
                    )}
                    <div
                      className={`message-enter group flex gap-4 items-start ${
                        isUser ? 'justify-end' : 'justify-start'
                      }`}
                    >
                      <div
                        className={`relative flex flex-col items-start ${
                          isEditing ? 'w-full max-w-[90%]' : 'max-w-[85%]'
                        }`}
                      >
                        {m.isCheckpoint && !isCompressed && (
                          <div className={`flex items-center gap-1 text-[10px] font-medium text-sky-400 mb-1 ${isUser ? 'self-end mr-1' : 'ml-1'}`}>
                            <Bookmark className="w-3 h-3 fill-current" />
                            <span>{m.checkpointLabel || 'Checkpoint'}</span>
                          </div>
                        )}
                      {isEditing ? (
                        <div className="edit-pop-in w-full rounded-2xl px-4 py-3 bg-th-surface border border-th-border-strong">
                          <textarea
                            value={editText}
                            onChange={(e) => setEditText(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Escape') cancelEdit();
                              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                                e.preventDefault();
                                commitEdit(m.id);
                              }
                            }}
                            rows={3}
                            autoFocus
                            className="w-full bg-transparent text-th-text text-sm resize-none focus:outline-none"
                          />
                          <div className="flex justify-end gap-2 mt-2">
                            <button
                              onClick={cancelEdit}
                              className="px-3 py-1.5 text-xs rounded-lg text-th-text-2 hover:text-th-text hover:bg-th-elevated transition-colors cursor-pointer no-drag"
                            >
                              Cancel
                            </button>
                            <button
                              onClick={() => commitEdit(m.id)}
                              className="px-3 py-1.5 text-xs rounded-lg bg-th-cta text-th-cta-text hover:bg-th-cta-hover transition-colors cursor-pointer no-drag"
                            >
                              Save &amp; Submit
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div
                          onClick={
                            isUser
                              ? () => {
                                  if (isLoading) return;
                                  // Let a text selection finish instead of
                                  // treating the release as an edit click.
                                  const selection = window.getSelection();
                                  if (selection && !selection.isCollapsed) return;
                                  startEdit(m);
                                }
                              : undefined
                          }
                          title={isUser ? 'Click to edit' : undefined}
                          className={`selectable-text text-sm whitespace-pre-wrap break-words transition-all duration-150 ${
                            isUser
                              ? 'bg-th-user text-th-user-text border border-white/10 rounded-2xl rounded-br-sm px-4 py-2.5 pr-5 leading-relaxed shadow-sm cursor-pointer hover:bg-th-user-hover'
                              : isCompressed
                                ? 'bg-th-surface/45 border border-th-border-subtle rounded-2xl px-4 py-3 text-th-text leading-[1.7] shadow-xs'
                                : 'text-th-text px-1 py-1.5 leading-[1.7] min-h-[44px]'
                          }`}
                        >
                          {isUser ? (
                            m.content
                          ) : isPendingReply ? (
                            <LoadingIndicator />
                          ) : (
                            <MarkdownContent content={m.content} className="break-words" />
                          )}
                        </div>
                      )}

                      {/* Hover actions */}
                      {!isEditing && m.content && (
                        <div
                          className={`absolute top-full mt-1.5 flex items-center gap-0.5 opacity-0 translate-y-0.5 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-200 ease-out ${
                            isUser ? 'right-1' : 'left-1'
                          }`}
                        >
                          <ActionButton
                            onClick={() => handleCopy(m.id, m.content)}
                            title={isCopied ? 'Copied' : 'Copy'}
                          >
                            {isCopied ? (
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </ActionButton>

                          {isUser ? (
                            <ActionButton onClick={() => startEdit(m)} title="Edit">
                              <Pencil className="w-3.5 h-3.5" />
                            </ActionButton>
                          ) : !isCompressed ? (
                            <ActionButton
                              onClick={() => onRegenerate?.(m.id)}
                              title="Regenerate (creates a branch)"
                              disabled={isLoading}
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                            </ActionButton>
                          ) : null}

                          <ActionButton
                            onClick={() => openForkDialog(m.id)}
                            title="Fork to new chat"
                            disabled={isLoading}
                          >
                            <GitFork className="w-3.5 h-3.5" />
                          </ActionButton>

                          {!isCompressed && (
                            <ActionButton
                              onClick={() => onToggleCheckpoint?.(m.id)}
                              title={m.isCheckpoint ? 'Remove checkpoint' : 'Save checkpoint'}
                              disabled={isLoading}
                            >
                              <Bookmark
                                className={`w-3.5 h-3.5 ${m.isCheckpoint ? 'text-sky-400 fill-current' : ''}`}
                              />
                            </ActionButton>
                          )}

                          {canSwap && (
                            <div className="flex items-center gap-0.5 ml-1 pl-1.5 border-l border-th-border">
                              <ActionButton
                                onClick={() => onChangeVariant?.(m.id, -1)}
                                title="Previous branch"
                              >
                                <ChevronLeft className="w-3.5 h-3.5" />
                              </ActionButton>
                              <span className="text-[11px] font-mono text-th-muted px-0.5 select-none">
                                {sibling!.index + 1}/{sibling!.total}
                              </span>
                              <ActionButton
                                onClick={() => onChangeVariant?.(m.id, 1)}
                                title="Next branch"
                              >
                                <ChevronRight className="w-3.5 h-3.5" />
                              </ActionButton>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                  </React.Fragment>
                );
              })
            )}

            {isCompressing && (
              <div className="message-enter flex flex-col items-center gap-3 my-3">
                <div className="flex items-center gap-3 w-full">
                  <div className="flex-1 h-px bg-amber-500/25" />
                  <span className="flex items-center gap-1.5 text-[11px] font-medium text-amber-300 px-2.5 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/25 shrink-0">
                    <Loader2 className="w-3 h-3 animate-spin" />
                    Compressing...
                  </span>
                  <div className="flex-1 h-px bg-amber-500/25" />
                </div>
              </div>
            )}

            {errorMessage && (
              <div className="flex items-center gap-2.5 p-3.5 bg-red-500/10 border border-red-500/30 rounded-xl text-red-500 text-xs max-w-xl mx-auto">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-500" />
                <span>{errorMessage}</span>
              </div>
            )}
          </div>
        </div>

        {/* Bottom Typing Area */}
        <div className="p-4 bg-th-main">
          <div className="w-full max-w-3xl mx-auto relative flex flex-col bg-th-surface rounded-2xl border border-th-border shadow-lg focus-within:border-th-border-strong transition-colors">
            <textarea
              ref={textareaRef}
              data-chat-input="true"
              rows={1}
              value={input}
              onChange={(e) => onInputChange(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Message Quite..."
              className="w-full bg-transparent text-th-text placeholder:text-th-muted text-sm py-3.5 pl-4 pr-12 resize-none focus:outline-none max-h-48"
            />

            <div className="flex items-center gap-1 px-2 pb-2 mr-12">
              <ModelSelector
                groups={groups || []}
                value={model || ''}
                onSelect={onSelectModel || (() => {})}
                disabled={isLoading}
                open={modelMenuOpen}
                onOpenChange={onModelMenuOpenChange || (() => {})}
                onAddProvider={onAddProvider}
              />
              {messages.length === 0 && (
                <SystemRoleSelector
                  roles={systemRoles}
                  value={activeSystemRoleId}
                  onSelect={onSelectSystemRole || (() => {})}
                  disabled={isLoading}
                  open={systemRoleMenuOpen}
                  onOpenChange={onSystemRoleMenuOpenChange || (() => {})}
                />
              )}
            </div>

            <div className="absolute right-2.5 bottom-2.5">
              <button
                onClick={onSend}
                disabled={isLoading || !input.trim()}
                className={`p-2 rounded-xl transition-all ${
                  input.trim() && !isLoading
                    ? 'bg-th-cta text-th-cta-text hover:bg-th-cta-hover cursor-pointer shadow'
                    : 'bg-th-elevated text-th-faint cursor-not-allowed opacity-60'
                }`}
              >
                <ArrowUp className="w-4 h-4 stroke-[2.5]" />
              </button>
            </div>
          </div>
          <p className="text-[11px] text-center text-th-faint mt-2 select-none">
            Quite can make mistakes. Verify important info.
          </p>
        </div>
      </div>

      {/* Fork confirmation dialog — rendered as portal so it floats above everything */}
      {forkDialog && createPortal(
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/55 backdrop-blur-[2px]"
          onPointerDown={(e) => { if (e.target === e.currentTarget) setForkDialog(null); }}
        >
          <div className="w-[340px] rounded-2xl border border-th-border bg-th-panel shadow-2xl p-5 flex flex-col gap-4">
            <div className="flex items-center gap-2.5">
              <GitFork className="w-4 h-4 text-emerald-500 shrink-0" />
              <span className="text-sm font-semibold text-th-text">Fork to new chat</span>
            </div>

            <p className="text-[11px] text-th-muted leading-relaxed -mt-1">
              A new conversation will be created from this point. Give it a name or press{' '}
              <kbd className="px-1 py-0.5 rounded bg-th-surface text-th-text-2 font-mono text-[10px] border border-th-border">Enter</kbd>{' '}
              to use the default.
            </p>

            <div className="flex flex-col gap-1.5">
              <label className="text-[10px] uppercase tracking-wide text-th-faint">Chat name</label>
              <input
                ref={forkInputRef}
                type="text"
                value={forkName}
                onChange={(e) => setForkName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') { e.preventDefault(); confirmFork(); }
                  if (e.key === 'Escape') setForkDialog(null);
                }}
                placeholder={forkDialog.defaultName}
                className="w-full bg-th-input border border-th-border rounded-lg px-3 py-2 text-sm text-th-text placeholder:text-th-faint focus:outline-none focus:border-emerald-500/60 transition-colors"
              />
            </div>

            <div className="flex gap-2 justify-end">
              <button
                onClick={() => setForkDialog(null)}
                className="px-3 py-1.5 text-[11px] rounded-lg text-th-muted hover:text-th-text hover:bg-th-surface transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={confirmFork}
                className="flex items-center gap-1.5 px-3 py-1.5 text-[11px] rounded-lg bg-emerald-500/20 text-emerald-500 hover:bg-emerald-500/30 transition-colors cursor-pointer font-medium"
              >
                <GitFork className="w-3.5 h-3.5" />
                {forkName.trim() ? 'Fork' : `Fork as "${forkDialog.defaultName.slice(0, 28)}…"`}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      <BranchDiagram
        isOpen={diagramOpen}
        onClose={() => onDiagramOpenChange(false)}
        messages={tree}
        activePathIds={activePathIds}
        conversationTitle={conversationTitle}
        onSelectBranch={(id) => onSelectBranch?.(id)}
        onForkToNewChat={(id, customName) => {
          onForkBranch?.(id, customName);
          onDiagramOpenChange(false);
        }}
        onToggleCheckpoint={onToggleCheckpoint}
      />
    </div>
  );
};
