import React, { useRef, useEffect, useLayoutEffect, useState, useMemo } from 'react';
import {
  ArrowUp,
  ArrowDown,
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
  Shrink,
  Bookmark,
  Loader2,
  Square,
} from 'lucide-react';
import { ChatMessage, ModelGroup, SystemRole } from '../../types';
import { isCompressionCheckpoint, buildContextForAI, estimateTokens } from '../../services/branches';
import { MarkdownContent } from '../markdown/MarkdownContent';
import { ModelSelector } from './ModelSelector';
import { SystemRoleSelector } from './SystemRoleSelector';
import { BranchDiagram } from './BranchDiagram';
import { ForkDialog } from '../common/ForkDialog';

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
  /** Aborts the in-flight streamed reply. */
  onAbort?: () => void;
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
  onNotify?: (type: 'success' | 'info' | 'warn' | 'error', text: string) => void;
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
  onAbort,
  errorMessage,
  isSidebarOpen,
  onToggleSidebar,
  onRegenerate,
  onChangeVariant,
  onEditUserMessage,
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
  onNotify,
}) => {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const stickToBottom = useRef<boolean>(true);
  const scrollRaf = useRef<number | null>(null);
  const conversationKeyRef = useRef<string>('');
  const [showScrollButton, setShowScrollButton] = useState(false);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState<string>('');
  const [forkDialog, setForkDialog] = useState<{ messageId: string; defaultName: string } | null>(null);
  const [msgMenu, setMsgMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const msgMenuRef = useRef<HTMLDivElement>(null);

  const openForkDialog = (messageId: string) => {
    const defaultName = (conversationTitle || 'Forked chat').trim().slice(0, 50) + ' (fork)';
    setForkDialog({ messageId, defaultName });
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
  const lastHeightRef = useRef<number>(0);
  const growthRateRef = useRef<number>(0);

  const followBottom = () => {
    stopAutoScroll();
    lastHeightRef.current = scrollRef.current?.scrollHeight ?? 0;
    growthRateRef.current = 0;
    const step = () => {
      const el = scrollRef.current;
      if (!el) {
        scrollRaf.current = null;
        return;
      }
      const currentHeight = el.scrollHeight;
      const heightDelta = currentHeight - lastHeightRef.current;
      lastHeightRef.current = currentHeight;
      
      // Track growth rate (pixels per frame)
      growthRateRef.current = growthRateRef.current * 0.7 + heightDelta * 0.3;
      
      const target = el.scrollHeight - el.clientHeight;
      const delta = target - el.scrollTop;
      if (Math.abs(delta) < 0.75) {
        el.scrollTop = target;
        scrollRaf.current = null;
        return;
      }
      // Follow generation speed: if content is growing fast, scroll faster
      const baseEase = 0.3;
      const growthBoost = Math.min(growthRateRef.current * 0.15, 0.5);
      const ease = baseEase + growthBoost;
      el.scrollTop += delta * ease;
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
      lastHeightRef.current = 0;
      growthRateRef.current = 0;
      el.scrollTop = el.scrollHeight;
      return;
    }
    if (stickToBottom.current) followBottom();
  }, [messages, isLoading, isCompressing, conversationId]);

  useEffect(() => stopAutoScroll, []);

  const handleScroll = () => {
    // Ignore the scroll events produced by our own follow animation.
    if (scrollRaf.current !== null) return;
    setMsgMenu(null);
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    stickToBottom.current = distanceFromBottom < 80;
    // Show scroll-to-bottom button when user scrolls up significantly
    setShowScrollButton(distanceFromBottom > 200);
  };

  const scrollToBottom = () => {
    const el = scrollRef.current;
    if (!el) return;
    stickToBottom.current = true;
    setShowScrollButton(false);
    // Instant scroll to bottom
    el.scrollTop = el.scrollHeight;
  };

  // Hide scroll button when user starts scrolling manually
  const handleWheel = () => {
    stopAutoScroll();
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    stickToBottom.current = distanceFromBottom < 80;
    // Don't show button if user is actively scrolling (they're already navigating)
    setShowScrollButton(distanceFromBottom > 200 && !stickToBottom.current);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      onSend();
    }
  };

  // Close the message context menu on outside click or Escape.
  useEffect(() => {
    if (!msgMenu) return;
    const onDown = (e: MouseEvent) => {
      if (msgMenuRef.current && !msgMenuRef.current.contains(e.target as Node)) {
        setMsgMenu(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMsgMenu(null);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [msgMenu]);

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
  const commitEdit = (m: ChatMessage) => {
    const trimmed = editText.trim();
    // Empty text is a cancel; identical text resubmits as a new branch.
    if (!trimmed) {
      cancelEdit();
      return;
    }
    onEditUserMessage?.(m.id, trimmed);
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
                <Shrink className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        {/* Messages Scroll Area */}
        <div
          ref={scrollRef}
          data-chat-scroll
          onScroll={handleScroll}
          onWheel={handleWheel}
          onTouchStart={handleWheel}
          className="flex-1 overflow-y-auto px-6 py-6"
        >
          <div className="w-full max-w-3xl mx-auto space-y-7">
            {messages.length === 0 ? (
              <div className="min-h-[60vh] flex flex-col items-center justify-center text-center px-6">
                <div className="relative mb-6">
                  <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-th-accent/20 to-th-accent/5 border border-th-accent/20 flex items-center justify-center shadow-lg">
                    <Bot className="w-10 h-10 text-th-accent" />
                  </div>
                  <div className="absolute -inset-2 rounded-3xl bg-th-accent/10 blur-xl -z-10" />
                </div>
                <h2 className="text-2xl font-bold text-th-text mb-2">Welcome to Quite</h2>
                <p className="text-sm text-th-text-2 max-w-md mb-6">
                  Start a conversation by typing below. Your AI assistant is ready to help with any task.
                </p>
                <div className="flex flex-wrap gap-2 justify-center">
                  <button
                    onClick={() => onInputChange('Explain how quantum computing works')}
                    className="px-3 py-1.5 text-xs rounded-lg bg-th-surface border border-th-border text-th-text-2 hover:text-th-text hover:bg-th-elevated transition-colors cursor-pointer"
                  >
                    Explain quantum computing
                  </button>
                  <button
                    onClick={() => onInputChange('Write a Python function to sort a list')}
                    className="px-3 py-1.5 text-xs rounded-lg bg-th-surface border border-th-border text-th-text-2 hover:text-th-text hover:bg-th-elevated transition-colors cursor-pointer"
                  >
                    Write Python code
                  </button>
                  <button
                    onClick={() => onInputChange('Summarize the key points of machine learning')}
                    className="px-3 py-1.5 text-xs rounded-lg bg-th-surface border border-th-border text-th-text-2 hover:text-th-text hover:bg-th-elevated transition-colors cursor-pointer"
                  >
                    Summarize ML
                  </button>
                </div>
              </div>
            ) : (
              messages.map((m) => {
                const isCompressed = isCompressionCheckpoint(m);
                const isUser = m.role === 'user' && !isCompressed;
                const sibling = siblingInfo.get(m.id) ?? null;
                const canSwap = !!sibling && sibling.total > 1;
                const isEditing = editingId === m.id;
                const isCopied = copiedId === m.id;
                // The empty assistant node is the streaming slot: it stays
                // unrendered until the first delta arrives (a slim thinking
                // row shows at the end of the list instead).
                const isPendingReply =
                  !isUser && !isCompressed && isLoading && !m.content && m.id === lastMessage?.id;
                if (isPendingReply) return null;
                const isStreaming =
                  !isUser && !isCompressed && isLoading && m.id === lastMessage?.id;

                return (
                  <React.Fragment key={m.id}>
                    {isCompressed && (
                      <div className="message-enter flex items-center gap-3 w-full my-3">
                        <div className="flex-1 h-px bg-amber-500/30" />
                        <span className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-amber-400/90 px-2.5 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/25 shrink-0">
                          <Shrink className="w-3 h-3" />
                          Compressed · {m.compressedCount} messages
                        </span>
                        <div className="flex-1 h-px bg-amber-500/30" />
                      </div>
                    )}
                    <div
                      className={`message-enter group flex gap-4 items-start ${
                        isUser ? 'justify-end' : 'justify-start'
                      }`}
                      onContextMenu={(e) => {
                        if (isEditing) return;
                        e.preventDefault();
                        setMsgMenu({
                          id: m.id,
                          x: Math.min(e.clientX, window.innerWidth - 190),
                          y: Math.min(e.clientY, window.innerHeight - 260),
                        });
                      }}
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
                                commitEdit(m);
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
                              onClick={() => commitEdit(m)}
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
                              ? 'bg-th-user text-th-user-text rounded-3xl px-4 py-2.5 pr-5 leading-relaxed shadow-sm cursor-pointer hover:brightness-110'
                              : isCompressed
                                ? 'bg-th-surface/45 border border-th-border-subtle rounded-2xl px-4 py-3 text-th-text leading-[1.7] shadow-xs'
                                : 'text-th-text leading-[1.75] min-h-[44px]'
                          }`}
                        >
                          {isUser ? (
                            m.content
                          ) : (
                            <MarkdownContent
                              content={m.content}
                              className="break-words"
                              streaming={isStreaming}
                            />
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
                          {canSwap && (
                            <div className="flex items-center gap-0.5 mr-1 pr-1.5 border-r border-th-border">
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
                        </div>
                      )}
                    </div>
                  </div>
                  </React.Fragment>
                );
              })
            )}

            {/* Slim in-chat thinking row while the model hasn't emitted
                its first token yet (the pending node itself stays hidden). */}
            {isLoading &&
              lastMessage &&
              lastMessage.role === 'assistant' &&
              !isCompressionCheckpoint(lastMessage) &&
              !lastMessage.content && (
                <div className="message-enter flex items-center gap-3 pl-1">
                  <LoadingIndicator />
                </div>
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

        {/* Scroll to bottom button */}
        {showScrollButton && (
          <button
            onClick={scrollToBottom}
            className="fixed bottom-24 right-6 z-40 p-2.5 rounded-full bg-th-surface border border-th-border shadow-lg text-th-text-2 hover:text-th-text hover:bg-th-elevated transition-all duration-200 cursor-pointer"
            title="Scroll to bottom"
          >
            <ArrowDown className="w-4 h-4" />
          </button>
        )}

        {/* Bottom Typing Area: input card with a connected curved shelf
            holding the model/role pickers underneath. */}
        <div className="p-4 bg-th-main">
          <div className="w-full max-w-3xl mx-auto">
          <div className="relative rounded-2xl border border-th-border bg-th-surface shadow-lg focus-within:border-th-border-strong transition-colors overflow-hidden">
            <div className="relative">
              <textarea
                ref={textareaRef}
                data-chat-input="true"
                rows={1}
                value={input}
                onChange={(e) => onInputChange(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Message Quite..."
                className="w-full bg-transparent text-th-text placeholder:text-th-muted text-sm pt-3.5 pb-3 pl-4 pr-12 resize-none focus:outline-none max-h-48"
              />

              <div className="absolute right-2.5 bottom-2.5">
                {isLoading ? (
                  <button
                    onClick={onAbort}
                    title="Stop generating"
                    className="p-2 rounded-xl bg-th-elevated text-th-text hover:bg-th-border transition-colors cursor-pointer shadow"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                  </button>
                ) : (
                  <button
                    onClick={onSend}
                    disabled={!input.trim()}
                    className={`p-2 rounded-xl transition-all ${
                      input.trim()
                        ? 'bg-th-cta text-th-cta-text hover:bg-th-cta-hover cursor-pointer shadow'
                        : 'bg-th-elevated text-th-faint cursor-not-allowed opacity-60'
                    }`}
                  >
                    <ArrowUp className="w-4 h-4 stroke-[2.5]" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Picker pill directly below the input card, connected at the top edge
              and slightly narrower than the card. */}
          <div className="relative z-10 mt-1 mx-auto w-[calc(100%-1rem)] max-w-[calc(100%-1rem)] flex items-center gap-1 rounded-b-3xl border border-t-0 border-th-border bg-th-panel px-2 py-1">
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
          </div>
        </div>
      </div>

      {/* Fork confirmation dialog */}
      {forkDialog && (
        <ForkDialog
          defaultName={forkDialog.defaultName}
          onConfirm={(name) => {
            onForkBranch?.(forkDialog.messageId, name);
            setForkDialog(null);
          }}
          onCancel={() => setForkDialog(null)}
        />
      )}

      {/* Message context menu (right-click) */}
      {msgMenu &&
        (() => {
          const m = tree.find((x) => x.id === msgMenu.id);
          if (!m) return null;
          const isUserMsg = m.role === 'user' && !isCompressionCheckpoint(m);
          const isCompressedMsg = isCompressionCheckpoint(m);
          const item =
            'w-full flex items-center gap-2 px-3 py-2 text-left text-xs text-th-text-2 hover:bg-th-surface hover:text-th-text transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';
          const icon = 'w-3.5 h-3.5 text-th-muted shrink-0';
          return (
            <div
              ref={msgMenuRef}
              style={{ top: msgMenu.y, left: msgMenu.x }}
              className="fixed z-50 w-48 bg-th-panel border border-th-border rounded-xl shadow-xl py-1 select-none animate-in fade-in zoom-in-95 duration-100"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                className={item}
                onClick={() => {
                  void handleCopy(m.id, m.content);
                  setMsgMenu(null);
                }}
              >
                <Copy className={icon} />
                Copy message
              </button>
              {isUserMsg && (
                <button
                  className={item}
                  onClick={() => {
                    startEdit(m);
                    setMsgMenu(null);
                  }}
                >
                  <Pencil className={icon} />
                  Edit message
                </button>
              )}
              {!isUserMsg && !isCompressedMsg && (
                <button
                  className={item}
                  disabled={isLoading}
                  onClick={() => {
                    onRegenerate?.(m.id);
                    setMsgMenu(null);
                  }}
                >
                  <RefreshCw className={icon} />
                  Regenerate
                </button>
              )}
              <button
                className={item}
                disabled={isLoading}
                onClick={() => {
                  openForkDialog(m.id);
                  setMsgMenu(null);
                }}
              >
                <GitFork className={icon} />
                Fork to new chat
              </button>
              {!isCompressedMsg && onToggleCheckpoint && (
                <button
                  className={item}
                  disabled={isLoading}
                  onClick={() => {
                    onToggleCheckpoint(m.id);
                    setMsgMenu(null);
                  }}
                >
                  <Bookmark
                    className={`${icon} ${m.isCheckpoint ? 'text-sky-400 fill-current' : ''}`}
                  />
                  {m.isCheckpoint ? 'Remove checkpoint' : 'Save checkpoint'}
                </button>
              )}
            </div>
          );
        })()}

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
        onNotify={onNotify}
      />
    </div>
  );
};
