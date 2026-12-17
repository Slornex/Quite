import React, { useRef, useEffect, useLayoutEffect, useState, useMemo, useCallback, lazy, Suspense } from 'react';
import {
  ArrowUp,
  ArrowDown,
  AlertCircle,
  PanelLeft,
  Copy,
  RefreshCw,
  Pencil,
  GitFork,
  Network,
  Shrink,
  PictureInPicture2,
  Pin,
  Bookmark,
  Loader2,
  Square,
  MoreVertical,
  Type,
  Minimize,
} from 'lucide-react';
import { ChatMessage, ModelGroup, SystemRole, ThinkingLevel } from '../../types';
import { isCompressionCheckpoint, buildContextForAI, estimateTokens } from '../../services/branches';
import { DEFAULT_MESSAGE_WIDTH_SCALE, DEFAULT_TEXT_SIZE_SCALE } from '../../services/storage';
import { MessageRow } from './MessageRow';
import { useVirtualRows } from './useVirtualRows';
import { useChatScrollController } from './useChatScrollController';
import { useEscapeClose } from '../../hooks/useEscapeClose';
import { ModelSelector } from './ModelSelector';
import { SystemRoleSelector } from './SystemRoleSelector';
import { ThinkingSelector } from './ThinkingSelector';
// The branch map is heavy (SVG layout + pan/zoom) and rarely opened, so it
// is code-split and only mounted while visible.
const BranchDiagram = lazy(() =>
  import('./BranchDiagram').then((m) => ({ default: m.BranchDiagram }))
);
import { ForkDialog } from '../common/ForkDialog';
import { copyText } from '../../services/clipboard';
import { ChatScrollbar } from './ChatScrollbar';

interface ChatAreaProps {
  messages: ChatMessage[];
  allMessages?: ChatMessage[];
  onSelectBranch?: (messageId: string) => void;
  onForkBranch?: (messageId: string, customName?: string) => void;
  conversationTitle?: string;
  conversationId?: string | null;
  savedScrollTop?: number;
  savedScrollFollowBottom?: boolean;
  onSaveScrollPosition?: (conversationId: string, scrollTop: number, followBottom: boolean) => void;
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
  thinkingLevel?: ThinkingLevel;
  onThinkingLevelChange?: (level: ThinkingLevel) => void;
  collapseThinking?: boolean;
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
  textSizeScale?: number;
  messageWidthScale?: number;
  mapSearchShortcut?: string;
  onTextSizeScaleChange?: (value: number) => void;
  onMessageWidthScaleChange?: (value: number) => void;
  scrollbarPosition?: 'left' | 'right';
  /** Narrow window: scrollbar hides off-edge until hovered. */
  compact?: boolean;
}

// Height guess for the virtualizer before ResizeObserver reports the real
// size: base row + markdown growth by content length + average row spacing.
const estimateMessageRowHeight = (m: ChatMessage): number =>
  (m.role === 'user' ? 64 : 128) +
  Math.min(560, Math.ceil((m.content?.length ?? 0) / 350) * 40) +
  28;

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

// Lightweight orbit loader for opening a chat — transform-only so it costs
// almost nothing while the message list is being measured.
const ChatOpenLoader: React.FC = () => (
  <span className="chat-open-orbit" aria-hidden="true">
    <span className="chat-open-orbit-arm">
      <span className="chat-open-orbit-dot" />
    </span>
  </span>
);

export const ChatArea: React.FC<ChatAreaProps> = ({
  messages,
  allMessages,
  onSelectBranch,
  onForkBranch,
  conversationTitle,
  conversationId,
  savedScrollTop,
  savedScrollFollowBottom,
  onSaveScrollPosition,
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
  thinkingLevel = 'off',
  onThinkingLevelChange,
  collapseThinking = true,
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
  textSizeScale = DEFAULT_TEXT_SIZE_SCALE,
  messageWidthScale = DEFAULT_MESSAGE_WIDTH_SCALE,
  mapSearchShortcut,
  onTextSizeScaleChange,
  onMessageWidthScaleChange,
  scrollbarPosition = 'right',
  compact = false,
}) => {
  const scrollController = useChatScrollController({
    conversationId,
    messages,
    isLoading,
    isCompressing,
    savedScrollTop,
    savedScrollFollowBottom,
    onSavePosition: onSaveScrollPosition,
  });
  const scrollRef = scrollController.scrollRef;
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Track when scroll container is ready
  useEffect(() => {
    if (scrollRef.current) {
      setScrollContainerReady(true);
    }
  }, [scrollRef, messages.length]);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState<string>('');
  const [forkDialog, setForkDialog] = useState<{ messageId: string; defaultName: string } | null>(null);
  const [msgMenu, setMsgMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const msgMenuRef = useRef<HTMLDivElement>(null);
  const [topMenuOpen, setTopMenuOpen] = useState(false);
  const [compactMode, setCompactMode] = useState(false);
  const [alwaysOnTop, setAlwaysOnTop] = useState(false);
  const topMenuRef = useRef<HTMLDivElement>(null);
  const [scrollContainerReady, setScrollContainerReady] = useState(false);
  const scrollAnimRef = useRef(0);
  const userScrolledRef = useRef(false);
  const jumpSeqRef = useRef(0);
  const [scrollbarPeek, setScrollbarPeek] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  // Keep the menu labels in sync whether window modes were toggled from the
  // menu or via the configurable keyboard shortcuts in App.
  useEffect(() => {
    const onCompact = (e: Event) =>
      setCompactMode(Boolean((e as CustomEvent<boolean>).detail));
    const onTop = (e: Event) =>
      setAlwaysOnTop(Boolean((e as CustomEvent<boolean>).detail));
    window.addEventListener('quite:compact-mode', onCompact);
    window.addEventListener('quite:always-on-top', onTop);
    return () => {
      window.removeEventListener('quite:compact-mode', onCompact);
      window.removeEventListener('quite:always-on-top', onTop);
    };
  }, []);

  // Latest-ref for App-supplied callbacks: keeps their identity stable so
  // memoized MessageRows don't re-render on every streamed frame, while
  // still calling the freshest closure.
  const latestProps = useRef({
    onRegenerate,
    onChangeVariant,
    onEditUserMessage,
    onToggleCheckpoint,
  });
  useEffect(() => {
    latestProps.current = {
      onRegenerate,
      onChangeVariant,
      onEditUserMessage,
      onToggleCheckpoint,
    };
  });

  const stableRegenerate = useCallback(
    (id: string) => {
      scrollController.captureAnchor();
      latestProps.current.onRegenerate?.(id);
    },
    []
  );
  const stableChangeVariant = useCallback(
    (id: string, dir: 1 | -1) => {
      scrollController.captureAnchor();
      latestProps.current.onChangeVariant?.(id, dir);
    },
    []
  );
  const stableToggleCheckpoint = useCallback(
    (id: string) => latestProps.current.onToggleCheckpoint?.(id),
    []
  );

  const openForkDialog = useCallback((messageId: string) => {
    const defaultName = (conversationTitle || 'Forked chat').trim().slice(0, 50) + ' (fork)';
    setForkDialog({ messageId, defaultName });
  }, [conversationTitle]);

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
    // Win11 caption buttons are ~46px each (≈138px total); 140 keeps a
    // hair of clearance without a wide dead gap after the menu button.
    return platform === 'darwin' ? 12 : 140;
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
      // Same grouping rule as getSiblings(): parent + role, so unrelated
      // root nodes don't display as variants of each other.
      const key = `${m.parentId ?? 'root'}:${m.role}`;
      const group = byParent.get(key);
      if (group) group.push(m.id);
      else byParent.set(key, [m.id]);
    }
    const info = new Map<string, { index: number; total: number }>();
    for (const group of byParent.values()) {
      if (group.length > 1) {
        group.forEach((id, index) => info.set(id, { index, total: group.length }));
      }
    }
    return info;
  }, [tree]);

  const lastMessage = messages[messages.length - 1];

  // Rows fed to the virtualizer: the pending-reply node stays unmounted
  // (same as the old `return null`), and each item carries a height guess
  // used until ResizeObserver reports the real one.
  const rowItems = useMemo(
    () =>
      messages
        .filter((m) => {
          const isCompressed = isCompressionCheckpoint(m);
          const isUser = m.role === 'user' && !isCompressed;
          const isPendingReply =
            !isUser &&
            !isCompressed &&
            isLoading &&
            !m.content &&
            !m.thinkingContent &&
            m.id === lastMessage?.id;
          return !isPendingReply;
        })
        .map((m) => ({
          key: m.id,
          estimate: estimateMessageRowHeight(m),
          m,
        })),
    [messages, isLoading, lastMessage?.id]
  );
  // All rows stay mounted; the browser progressively renders offscreen ones
  // via content-visibility. The hook still measures real heights for `offsets`.
  const virtualRows = useVirtualRows(scrollRef, rowItems, { windowed: false });

  // Compact-mode reveal: shrink + slide the chat columns so everything stays
  // visible beside the revealed scrollbar. Driven by CSS vars on the root so
  // scroll-tracking origin updates don't re-render; the messages column
  // scales about the viewport center (transform-origin var) so tall chats
  // don't appear to jump, and nothing is clipped — the scale always fits.
  useEffect(() => {
    const root = rootRef.current;
    const el = scrollRef.current;
    if (!compact || !scrollbarPeek || !root || !el) return;
    const col = el.firstElementChild as HTMLElement | null;
    if (!col) return;

    const SCROLLBAR_SPACE = 40; // revealed bar footprint + gap
    const MARGIN = 8;
    let raf = 0;

    const measure = () => {
      const er = el.getBoundingClientRect();
      const colW = col.offsetWidth;
      if (!colW || !er.width) return;
      const [leftBound, rightBound] =
        scrollbarPosition === 'left'
          ? [er.left + SCROLLBAR_SPACE + MARGIN, er.right - MARGIN]
          : [er.left + MARGIN, er.right - SCROLLBAR_SPACE - MARGIN];
      const availW = rightBound - leftBound;
      // Fit the column into the free region — no floor, so nothing clips.
      const s = Math.min(1, availW / colW);
      const colCenterX = er.left + col.offsetLeft + colW / 2;
      const dx = (leftBound + rightBound) / 2 - colCenterX;
      const oy = el.scrollTop + el.clientHeight / 2 - col.offsetTop;
      root.style.setProperty('--chat-s', String(s));
      root.style.setProperty('--chat-dx', `${dx}px`);
      root.style.setProperty('--chat-oy', `${oy}px`);
    };

    // Only the scale origin tracks scrollTop — s/dx are layout-stable.
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const node = scrollRef.current;
        const c = node?.firstElementChild as HTMLElement | null;
        if (node && c && root.isConnected) {
          root.style.setProperty(
            '--chat-oy',
            `${node.scrollTop + node.clientHeight / 2 - c.offsetTop}px`
          );
        }
      });
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    ro.observe(col);
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      ro.disconnect();
      el.removeEventListener('scroll', onScroll);
      if (raf) cancelAnimationFrame(raf);
      // Retract smoothly: animate s/dx back to identity while KEEPING the
      // pinned --chat-oy — dropping it here would snap the origin to the
      // element center mid-transition and make the chat appear to scroll.
      // The var is inert at scale(1), so it can stay set until next peek.
      root.style.setProperty('--chat-s', '1');
      root.style.setProperty('--chat-dx', '0px');
    };
  }, [compact, scrollbarPeek, scrollbarPosition, messages.length]);

  const isOpeningChat =
    messages.length > 0 && !scrollController.isReady;

  // Size the composer before the scroll effect measures the message list.
  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
    // Recalled history entries land with the caret at the end.
    if (caretEndRef.current) {
      caretEndRef.current = false;
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    }
  }, [input]);

  // Composer history: ArrowUp at the caret start recalls previously sent
  // user messages (oldest→newest); ArrowDown steps forward and past the
  // newest restores the stashed draft. Derived from the conversation, so
  // it resets automatically per chat and needs no extra storage.
  const sentHistory = useMemo(
    () =>
      (allMessages ?? messages)
        .filter((m) => m.role === 'user' && m.content.trim())
        .map((m) => m.content),
    [allMessages, messages]
  );
  const [historyIdx, setHistoryIdx] = useState<number | null>(null);
  const draftRef = useRef('');
  const caretEndRef = useRef(false);

  // Switching chats abandons any in-progress history browse.
  useEffect(() => {
    setHistoryIdx(null);
    draftRef.current = '';
  }, [conversationId]);

  const recallHistory = (dir: -1 | 1) => {
    if (dir === -1) {
      if (sentHistory.length === 0) return;
      if (historyIdx === null) draftRef.current = input;
      const next =
        historyIdx === null ? sentHistory.length - 1 : Math.max(historyIdx - 1, 0);
      setHistoryIdx(next);
      caretEndRef.current = true;
      onInputChange(sentHistory[next]);
    } else {
      if (historyIdx === null) return;
      const next = historyIdx + 1;
      if (next >= sentHistory.length) {
        setHistoryIdx(null);
        caretEndRef.current = true;
        onInputChange(draftRef.current);
      } else {
        setHistoryIdx(next);
        caretEndRef.current = true;
        onInputChange(sentHistory[next]);
      }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // History recall only hijacks Up/Down when the caret sits at the very
    // start (Up) or while browsing (Down) — normal caret movement elsewhere.
    if (
      (e.key === 'ArrowUp' || e.key === 'ArrowDown') &&
      !e.shiftKey &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey
    ) {
      const el = e.currentTarget;
      const atStart = el.selectionStart === 0 && el.selectionEnd === 0;
      // While browsing, Up keeps walking back even though the caret sits
      // at the end of the recalled message.
      if (e.key === 'ArrowUp' && (historyIdx !== null || atStart)) {
        e.preventDefault();
        recallHistory(-1);
        return;
      }
      if (e.key === 'ArrowDown' && historyIdx !== null) {
        e.preventDefault();
        recallHistory(1);
        return;
      }
    }
    if (e.key === 'Escape' && historyIdx !== null) {
      // Second Escape press peels the history browse before anything else.
      e.stopPropagation();
      setHistoryIdx(null);
      caretEndRef.current = true;
      onInputChange(draftRef.current);
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      onSend();
    }
  };

  // Close the message context menu on outside click; Escape goes through
  // the shared stack so only the topmost layer reacts.
  useEscapeClose(!!msgMenu, () => setMsgMenu(null));
  useEffect(() => {
    if (!msgMenu) return;
    const onDown = (e: MouseEvent) => {
      if (msgMenuRef.current && !msgMenuRef.current.contains(e.target as Node)) {
        setMsgMenu(null);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [msgMenu]);

  // Close the top menu on outside click; Escape via the shared stack.
  useEscapeClose(topMenuOpen, () => setTopMenuOpen(false));
  useEffect(() => {
    if (!topMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (topMenuRef.current && !topMenuRef.current.contains(e.target as Node)) {
        setTopMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [topMenuOpen]);

  const handleCopy = useCallback(async (id: string, text: string) => {
    if (!(await copyText(text))) return;
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((c) => (c === id ? null : c)), 1500);
  }, []);

  const editTextRef = useRef('');
  const handleEditTextChange = useCallback((value: string) => {
    editTextRef.current = value;
    setEditText(value);
  }, []);

  const startEdit = useCallback((m: ChatMessage) => {
    setEditingId(m.id);
    setEditText(m.content);
    editTextRef.current = m.content;
  }, []);
  const cancelEdit = useCallback(() => {
    setEditingId(null);
    setEditText('');
    editTextRef.current = '';
  }, []);
  const commitEdit = useCallback(
    (m: ChatMessage) => {
      const trimmed = editTextRef.current.trim();
      // Empty text is a cancel; identical text resubmits as a new branch.
      if (!trimmed) {
        cancelEdit();
        return;
      }
      scrollController.captureAnchor();
      latestProps.current.onEditUserMessage?.(m.id, trimmed);
      cancelEdit();
    },
    [cancelEdit]
  );

  const handleRowContextMenu = useCallback((e: React.MouseEvent, m: ChatMessage) => {
    setMsgMenu({
      id: m.id,
      x: Math.min(e.clientX, window.innerWidth - 190),
      y: Math.min(e.clientY, window.innerHeight - 260),
    });
  }, []);

  const handleScrollToMessage = useCallback((messageId: string, duration = 300) => {
    const el = scrollRef.current;
    if (!el) return;

    // Disengage auto-follow before anything else — during streaming the
    // follow loop would otherwise yank scrollTop back to the bottom.
    scrollController.prepareJump();
    userScrolledRef.current = false;
    const seq = ++jumpSeqRef.current;

    // Find the message index in rowItems
    const messageIndex = rowItems.findIndex((item) => item.m.id === messageId);
    if (messageIndex === -1) return;

    // Use virtual rows offsets for precise positioning
    // offsets[i] is the cumulative height up to item i
    // offsets[i+1] - offsets[i] is the height of item i
    const messageTop = virtualRows.offsets[messageIndex] ?? 0;

    // Place the message in the top half of the viewport (~25% from top)
    const targetTop = messageTop - el.clientHeight * 0.25;
    const adjustedTop = Math.max(0, targetTop);

    // Fast ease-out animation so rapid steps feel quick and uniform;
    // callers can pass a longer duration for a calmer glide.
    const animateTo = (to: number, ms: number) => {
      if (scrollAnimRef.current) cancelAnimationFrame(scrollAnimRef.current);
      const startTop = el.scrollTop;
      const dist = to - startTop;
      if (Math.abs(dist) < 1) {
        scrollAnimRef.current = 0;
        return;
      }
      const t0 = performance.now();
      const step = (now: number) => {
        const p = Math.min(1, (now - t0) / ms);
        const e = 1 - Math.pow(1 - p, 3); // ease-out cubic
        el.scrollTop = startTop + dist * e;
        if (p < 1) scrollAnimRef.current = requestAnimationFrame(step);
        else scrollAnimRef.current = 0;
      };
      scrollAnimRef.current = requestAnimationFrame(step);
    };

    const dist = adjustedTop - el.scrollTop;
    if (Math.abs(dist) >= 1) animateTo(adjustedTop, duration);

    // Correction passes: offsets mix measured heights with estimates, so
    // the landing spot can drift for never-visited rows. Once the target
    // row mounts (guaranteed inside overscan), measure its real position
    // and re-animate the residual. Aborts if the user scrolls meanwhile.
    let passesLeft = 2;
    const correct = () => {
      if (seq !== jumpSeqRef.current || passesLeft-- <= 0 || userScrolledRef.current) return;
      const rowEl = el.querySelector<HTMLElement>(`[data-vkey="${messageId}"]`);
      if (!rowEl) {
        if (passesLeft > 0) setTimeout(correct, 200);
        return;
      }
      const absTop =
        rowEl.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop;
      const desired = Math.max(0, absTop - el.clientHeight * 0.25);
      const residual = desired - el.scrollTop;
      if (Math.abs(residual) > 2) animateTo(desired, 120);
      if (passesLeft > 0) setTimeout(correct, 350);
    };
    setTimeout(correct, 380);
  }, [scrollController, rowItems, virtualRows]);

  // Sending a message anchors the view on it: the send flow appends the user
  // node and the assistant placeholder in ONE update, so detect freshly added
  // message ids rather than checking the tail's role.
  const msgTrackerRef = useRef<{
    convId: string | null;
    prevIds: Set<string>;
    initialized: boolean;
  }>({ convId: null, prevIds: new Set(), initialized: false });
  useEffect(() => {
    const convId = conversationId ?? null;
    const tracker = msgTrackerRef.current;
    if (tracker.convId !== convId || !tracker.initialized) {
      // Conversation switch or first mount — record ids, never jump.
      msgTrackerRef.current = {
        convId,
        prevIds: new Set(messages.map((m) => m.id)),
        initialized: true,
      };
      return;
    }
    const fresh = messages.filter((m) => !tracker.prevIds.has(m.id));
    tracker.prevIds = new Set(messages.map((m) => m.id));
    const sent = [...fresh]
      .reverse()
      .find((m) => m.role === 'user' && !isCompressionCheckpoint(m));
    if (sent) handleScrollToMessage(sent.id, 600);
  }, [messages, conversationId, handleScrollToMessage]);

  return (
    <div ref={rootRef} className="flex-1 flex h-full bg-th-main overflow-hidden">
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
            {/* Always-on-top indicator — animates in/out with the state. */}
            <span
              title="Always on top"
              aria-hidden={!alwaysOnTop}
              className={`flex items-center overflow-hidden transition-all duration-200 ease-out ${
                alwaysOnTop ? 'w-5 opacity-100' : 'w-0 opacity-0'
              }`}
            >
              <Pin className="w-3.5 h-3.5 text-th-accent shrink-0 rotate-45" />
            </span>
            <div className="relative" ref={topMenuRef}>
              <button
                onClick={() => setTopMenuOpen((v) => !v)}
                title="More options"
                aria-label="More options"
                className="flex items-center justify-center w-7 h-7 rounded-lg text-th-muted hover:text-th-text hover:bg-th-surface transition-colors no-drag cursor-pointer"
              >
                <MoreVertical className="w-4 h-4" />
              </button>

              {topMenuOpen && (
                <div className="absolute right-0 top-full mt-2 w-64 rounded-xl border border-th-border bg-th-panel shadow-xl z-50 overflow-hidden animate-in fade-in slide-in-from-top-1 duration-150 no-drag">
                  {/* Conversation map */}
                  <button
                    onClick={() => {
                      onDiagramOpenChange(true);
                      setTopMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-3 px-3 py-2.5 text-left text-sm text-th-text hover:bg-th-surface transition-colors cursor-pointer no-drag"
                  >
                    <Network className="w-4 h-4 text-th-muted shrink-0" />
                    <span>Conversation map</span>
                  </button>

                  {/* Compress conversation */}
                  <button
                    onClick={() => {
                      onCompress?.();
                      setTopMenuOpen(false);
                    }}
                    disabled={isLoading || isCompressing || messages.length === 0}
                    className="w-full flex items-center gap-3 px-3 py-2.5 text-left text-sm text-th-text hover:bg-th-surface disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer no-drag"
                  >
                    {isCompressing ? (
                      <Loader2 className="w-4 h-4 animate-spin text-amber-400 shrink-0" />
                    ) : (
                      <Shrink className="w-4 h-4 text-th-muted shrink-0" />
                    )}
                    <span>Compress conversation</span>
                  </button>

                  {/* Compact window mode (toggle) */}
                  <button
                    onClick={() => {
                      void window.electronAPI
                        ?.toggleCompactMode?.()
                        .then((active) => {
                          window.dispatchEvent(
                            new CustomEvent('quite:compact-mode', {
                              detail: Boolean(active),
                            })
                          );
                        });
                      setTopMenuOpen(false);
                    }}
                    title="Toggle compact window: min width, full height, right side"
                    className="w-full flex items-center gap-3 px-3 py-2.5 text-left text-sm text-th-text hover:bg-th-surface transition-colors cursor-pointer no-drag"
                  >
                    <PictureInPicture2 className="w-4 h-4 text-th-muted shrink-0" />
                    <span>{compactMode ? 'Exit compact mode' : 'Compact mode'}</span>
                  </button>

                  {/* Always-on-top window lock (toggle) */}
                  <button
                    onClick={() => {
                      void window.electronAPI
                        ?.toggleAlwaysOnTop?.()
                        .then((active) => {
                          window.dispatchEvent(
                            new CustomEvent('quite:always-on-top', {
                              detail: Boolean(active),
                            })
                          );
                        });
                      setTopMenuOpen(false);
                    }}
                    title="Keep the window above all others"
                    className="w-full flex items-center gap-3 px-3 py-2.5 text-left text-sm text-th-text hover:bg-th-surface transition-colors cursor-pointer no-drag"
                  >
                    <Pin className="w-4 h-4 text-th-muted shrink-0" />
                    <span>{alwaysOnTop ? 'Unpin window' : 'Keep on top'}</span>
                  </button>

                  <div className="border-t border-th-border" />

                  {/* Text size slider */}
                  <div className="px-3 py-3">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <Type className="w-4 h-4 text-th-muted shrink-0" />
                        <span className="text-sm text-th-text">Text size</span>
                      </div>
                      <span className="text-xs font-mono text-th-muted">{Math.round(textSizeScale * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min="0.8"
                      max="1.5"
                      step="0.01"
                      value={textSizeScale}
                      onChange={(e) => onTextSizeScaleChange?.(parseFloat(e.target.value))}
                      className="w-full h-1.5 bg-th-elevated rounded-lg appearance-none cursor-pointer no-drag [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-th-cta [&::-webkit-slider-thumb]:cursor-pointer [&::-webkit-slider-thumb]:transition-all [&::-webkit-slider-thumb]:duration-150 [&::-webkit-slider-thumb]:ease-out [&::-webkit-slider-thumb]:hover:bg-th-cta-hover"
                    />
                  </div>

                  {/* Message width slider */}
                  <div className="px-3 py-3 border-t border-th-border">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <Minimize className="w-4 h-4 text-th-muted shrink-0" />
                        <span className="text-sm text-th-text">Message width</span>
                      </div>
                      <span className="text-xs font-mono text-th-muted">{Math.round(messageWidthScale * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min="0.7"
                      max="1.0"
                      step="0.01"
                      value={messageWidthScale}
                      onChange={(e) => onMessageWidthScaleChange?.(parseFloat(e.target.value))}
                      className="w-full h-1.5 bg-th-elevated rounded-lg appearance-none cursor-pointer no-drag [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-th-cta [&::-webkit-slider-thumb]:cursor-pointer [&::-webkit-slider-thumb]:transition-all [&::-webkit-slider-thumb]:duration-150 [&::-webkit-slider-thumb]:ease-out [&::-webkit-slider-thumb]:hover:bg-th-cta-hover"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Messages Scroll Area */}
        <div className="relative flex-1 min-h-0 flex flex-col">
        <div
          ref={scrollRef}
          data-chat-scroll
          onScroll={scrollController.handleScroll}
          onWheel={(e) => {
            userScrolledRef.current = true;
            scrollController.handleWheel(e.deltaY);
          }}
          onTouchStart={() => {
            userScrolledRef.current = true;
            scrollController.handleTouchStart();
          }}
          onTouchMove={() => {
            userScrolledRef.current = true;
            scrollController.handleTouchMove();
          }}
          className="chat-virtual-scroll scrollbar-hidden scroll-instant flex-1 overflow-y-auto px-4 py-5 sm:px-8 sm:py-6"
        >
          <div
            data-chat-col="main"
            className="w-full min-w-0 max-w-full sm:max-w-2xl md:max-w-3xl mx-auto transition-transform duration-300 ease-out"
            style={{
              transform: 'translateX(var(--chat-dx, 0px)) scale(var(--chat-s, 1))',
              transformOrigin: '50% var(--chat-oy, 50%)',
            }}
          >
            {messages.length === 0 ? (
              <div className="min-h-[60vh] flex flex-col items-center justify-center text-center px-6">
                <div className="relative mb-6">
                  <div className="w-20 h-20 rounded-3xl bg-th-surface flex items-center justify-center shadow-lg shadow-black/20">
                    <img src="./logo.svg" alt="Quite" className="w-12 h-12" />
                  </div>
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
              <>
                {rowItems.map((item) => {
                  const m = item.m;
                  const isCompressed = isCompressionCheckpoint(m);
                  const isUser = m.role === 'user' && !isCompressed;
                  const isEditing = editingId === m.id;
                  const isStreaming =
                    !isUser && !isCompressed && isLoading && m.id === lastMessage?.id;
                  const sibling = siblingInfo.get(m.id) ?? null;

                  return (
                    <div
                      key={m.id}
                      ref={virtualRows.registerRow(item.key)}
                      className="min-w-0 pb-9 sm:pb-10"
                      style={{
                        contentVisibility: 'auto',
                        containIntrinsicSize: `auto ${item.estimate}px`,
                      }}
                    >
                      <MessageRow
                        m={m}
                        siblingIndex={sibling?.index ?? null}
                        siblingTotal={sibling?.total ?? 1}
                        isStreaming={isStreaming}
                        isLoading={isLoading}
                        isEditing={isEditing}
                        // Only the row being edited receives live text, so
                        // keystrokes don't invalidate every other row's memo.
                        editText={isEditing ? editText : ''}
                        isCopied={copiedId === m.id}
                        textSizeScale={textSizeScale}
                        messageWidthScale={messageWidthScale}
                        collapseThinking={collapseThinking}
                        onEditTextChange={handleEditTextChange}
                        onStartEdit={startEdit}
                        onCancelEdit={cancelEdit}
                        onCommitEdit={commitEdit}
                        onCopy={handleCopy}
                        onOpenFork={openForkDialog}
                        onChangeVariant={stableChangeVariant}
                        onRegenerate={stableRegenerate}
                        onToggleCheckpoint={stableToggleCheckpoint}
                        onContextMenu={handleRowContextMenu}
                      />
                    </div>
                  );
                })}
              </>
            )}

            {/* Tail rows (thinking / compressing / error) stay mounted at the
                document end; spacing between them replaces the old space-y. */}
            {((isLoading &&
              lastMessage &&
              lastMessage.role === 'assistant' &&
              !isCompressionCheckpoint(lastMessage) &&
              !lastMessage.content &&
              !lastMessage.thinkingContent) ||
              isCompressing ||
              errorMessage) && (
              <div
                className={`space-y-8 sm:space-y-10 ${
                  rowItems.length === 0 ? 'mt-8 sm:mt-10' : ''
                }`}
              >
                {/* Slim in-chat thinking row while the model hasn't emitted
                    its first token yet (the pending node stays unmounted). */}
                {isLoading &&
                  lastMessage &&
                  lastMessage.role === 'assistant' &&
                  !isCompressionCheckpoint(lastMessage) &&
                  !lastMessage.content &&
                  !lastMessage.thinkingContent && (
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
            )}
          </div>
        </div>
        <div
          className={`absolute inset-0 z-20 flex items-center justify-center bg-th-main transition-opacity duration-200 ease-out ${
            isOpeningChat
              ? 'opacity-100'
              : 'pointer-events-none opacity-0 chat-open-loader-hidden'
          }`}
        >
          <ChatOpenLoader />
        </div>
        </div>

        {/* Custom side scrollbar — in compact mode it hides off-edge and
            slides in when the pointer enters the edge hover zone. */}
        {messages.length > 0 && scrollContainerReady && (
          compact ? (
            <div
              className={`absolute top-0 bottom-0 w-10 z-40 ${
                scrollbarPosition === 'left' ? 'left-0' : 'right-0'
              }`}
              onMouseEnter={() => setScrollbarPeek(true)}
              onMouseLeave={() => setScrollbarPeek(false)}
            >
              <ChatScrollbar
                messages={messages}
                position={scrollbarPosition}
                onScrollToMessage={handleScrollToMessage}
                scrollContainerRef={scrollRef}
                overlay
                revealed={scrollbarPeek}
              />
            </div>
          ) : (
            <ChatScrollbar
              messages={messages}
              position={scrollbarPosition}
              onScrollToMessage={handleScrollToMessage}
              scrollContainerRef={scrollRef}
            />
          )
        )}

        {/* Scroll to bottom button */}
        {scrollController.showScrollButton && (
          <button
            onClick={scrollController.scrollToBottom}
            className="fixed bottom-24 right-6 z-40 p-2.5 rounded-full bg-th-surface border border-th-border shadow-lg text-th-text-2 hover:text-th-text hover:bg-th-elevated transition-all duration-200 cursor-pointer"
            title="Scroll to bottom"
          >
            <ArrowDown className="w-4 h-4" />
          </button>
        )}

        {/* Bottom Typing Area: input card with a connected curved shelf
            holding the model/role pickers underneath. */}
        <div className="px-4 py-3 sm:px-6 sm:py-4 bg-th-main">
          <div
            data-chat-col="composer"
            className="w-full min-w-0 max-w-full sm:max-w-2xl md:max-w-3xl mx-auto transition-transform duration-300 ease-out"
            style={{
              transform: 'translateX(var(--chat-dx, 0px)) scale(var(--chat-s, 1))',
            }}
          >
          <div className="relative rounded-2xl border border-th-border bg-th-surface shadow-lg focus-within:border-th-border-strong transition-colors overflow-hidden">
            <div className="relative">
              <textarea
                ref={textareaRef}
                data-chat-input="true"
                rows={1}
                value={input}
                onChange={(e) => {
                  // Real typing (not a history recall — those don't fire
                  // DOM change events) exits browse mode.
                  setHistoryIdx(null);
                  onInputChange(e.target.value);
                }}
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
            <ThinkingSelector
              value={thinkingLevel}
              model={model}
              onChange={onThinkingLevelChange || (() => {})}
              disabled={isLoading}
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
                    stableRegenerate(m.id);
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

      {diagramOpen && (
        <Suspense fallback={null}>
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
            searchShortcut={mapSearchShortcut}
          />
        </Suspense>
      )}
    </div>
  );
};
