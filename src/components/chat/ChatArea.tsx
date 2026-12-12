import React, { useRef, useEffect, useLayoutEffect, useState, useMemo, useCallback, lazy, Suspense } from 'react';
import { flushSync } from 'react-dom';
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
import { ChatMessage, ModelGroup, SystemRole } from '../../types';
import { isCompressionCheckpoint, buildContextForAI, estimateTokens } from '../../services/branches';
import { DEFAULT_MESSAGE_WIDTH_SCALE, DEFAULT_TEXT_SIZE_SCALE } from '../../services/storage';
import { MessageRow } from './MessageRow';
import { useVirtualRows } from './useVirtualRows';
import { useEscapeClose } from '../../hooks/useEscapeClose';
import { ModelSelector } from './ModelSelector';
import { SystemRoleSelector } from './SystemRoleSelector';
// The branch map is heavy (SVG layout + pan/zoom) and rarely opened, so it
// is code-split and only mounted while visible.
const BranchDiagram = lazy(() =>
  import('./BranchDiagram').then((m) => ({ default: m.BranchDiagram }))
);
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
  textSizeScale?: number;
  messageWidthScale?: number;
  mapSearchShortcut?: string;
  onTextSizeScaleChange?: (value: number) => void;
  onMessageWidthScaleChange?: (value: number) => void;
}

// Height guess for the virtualizer before ResizeObserver reports the real
// size: base row + markdown growth by content length + the pb-8/sm:pb-10 gap.
const estimateMessageRowHeight = (m: ChatMessage): number =>
  (m.role === 'user' ? 64 : 128) +
  Math.min(560, Math.ceil((m.content?.length ?? 0) / 350) * 40) +
  40;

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
  textSizeScale = DEFAULT_TEXT_SIZE_SCALE,
  messageWidthScale = DEFAULT_MESSAGE_WIDTH_SCALE,
  mapSearchShortcut,
  onTextSizeScaleChange,
  onMessageWidthScaleChange,
}) => {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const stickToBottom = useRef<boolean>(true);
  // Set after a send: keeps the sent user message anchored near the top and
  // suppresses bottom-follow until the user scrolls or jumps to the end.
  const anchorActiveRef = useRef<boolean>(false);
  const anchorMessageIdRef = useRef<string | null>(null);
  const pendingFocusIdRef = useRef<string | null>(null);
  const bottomSpacerRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const ignoreScrollEventRef = useRef<boolean>(false);
  const anchorRafRef = useRef<number | null>(null);
  const anchorLastScrollTopRef = useRef<number>(0);
  const scrollRaf = useRef<number | null>(null);
  const conversationKeyRef = useRef<string>('');
  const openFramesRef = useRef<number[]>([]);
  const [showScrollButton, setShowScrollButton] = useState(false);
  // True for the two frames after a conversation switch: bubbles render
  // with real sizes so scrollHeight is accurate for the jump to the end.
  const [isSettling, setIsSettling] = useState(false);
  // Covers the chat while a conversation switch is being positioned at the
  // bottom, so the true scroll height is measured before anything is seen.
  const [chatReadyKey, setChatReadyKey] = useState<string>('');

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
    (id: string) => latestProps.current.onRegenerate?.(id),
    []
  );
  const stableChangeVariant = useCallback(
    (id: string, dir: 1 | -1) => latestProps.current.onChangeVariant?.(id, dir),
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
      const key = m.parentId ?? 'root';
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
  const virtualRows = useVirtualRows(scrollRef, rowItems);

  const chatKey = conversationId ?? messages[0]?.id ?? 'empty';
  const isOpeningChat =
    messages.length > 0 && chatKey !== chatReadyKey && !pendingFocusIdRef.current;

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

  const stopAutoScroll = () => {
    if (scrollRaf.current !== null) {
      cancelAnimationFrame(scrollRaf.current);
      scrollRaf.current = null;
    }
    if (anchorRafRef.current !== null) {
      cancelAnimationFrame(anchorRafRef.current);
      anchorRafRef.current = null;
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
      
      // Track growth rate (pixels per frame) - make it more responsive
      growthRateRef.current = growthRateRef.current * 0.5 + heightDelta * 0.5;
      
      const target = el.scrollHeight - el.clientHeight;
      const delta = target - el.scrollTop;
      if (Math.abs(delta) < 0.75) {
        el.scrollTop = target;
        scrollRaf.current = null;
        return;
      }
      // Follow generation speed: if content is growing fast, scroll faster
      const baseEase = 0.2;
      const growthBoost = Math.min(growthRateRef.current * 0.25, 0.7);
      const ease = baseEase + growthBoost;
      el.scrollTop += delta * ease;
      scrollRaf.current = requestAnimationFrame(step);
    };
    scrollRaf.current = requestAnimationFrame(step);
  };

  const clearAnchorSpacer = () => {
    const spacer = bottomSpacerRef.current;
    if (spacer) spacer.style.height = '0px';
    anchorMessageIdRef.current = null;
  };

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const key = conversationId ?? messages[0]?.id ?? 'empty';
    const focusId = pendingFocusIdRef.current;
    pendingFocusIdRef.current = null;

    if (conversationKeyRef.current !== key) {
      // Switching chats should land at the bottom instantly — unless this
      // switch is actually the first send creating the conversation, in
      // which case the sent message anchors near the top instead.
      conversationKeyRef.current = key;
      stopAutoScroll();
      lastHeightRef.current = 0;
      growthRateRef.current = 0;
      anchorActiveRef.current = false;
      anchorMessageIdRef.current = null;
      if (bottomSpacerRef.current) bottomSpacerRef.current.style.height = '0px';
      stickToBottom.current = true;
      setIsSettling(true);
      if (focusId) {
        // Sends just land at the bottom — no loader, no top anchor.
        setChatReadyKey(key);
        const f = requestAnimationFrame(() => {
          if (conversationKeyRef.current !== key) return;
          const el2 = scrollRef.current;
          if (el2) scrollContentToBottom(el2);
          setIsSettling(false);
        });
        openFramesRef.current.push(f);
      } else {
        // Invalidate readiness up front so even a rapid A→B→A switch shows
        // the loader instead of flashing stale scroll position.
        openFramesRef.current.forEach(cancelAnimationFrame);
        openFramesRef.current = [];
        setChatReadyKey('');
        el.scrollTop = el.scrollHeight;
        // content-visibility bubbles report estimated heights until rendered,
        // so re-measure once they paint with real sizes, then re-enable skip.
        const f1 = requestAnimationFrame(() => {
          if (conversationKeyRef.current !== key) return;
          const el2 = scrollRef.current;
          if (el2) el2.scrollTop = el2.scrollHeight;
          const f2 = requestAnimationFrame(() => {
            if (conversationKeyRef.current !== key) return;
            // Force the content-visibility estimates to apply while the
            // loader is still up, re-pin to the bottom, then reveal.
            flushSync(() => setIsSettling(false));
            const el3 = scrollRef.current;
            if (el3) scrollContentToBottom(el3);
            setChatReadyKey(key);
          });
          openFramesRef.current.push(f2);
        });
        openFramesRef.current.push(f1);
      }
      return;
    }

    if (focusId) {
      // Sent message: stay pinned to the bottom and let the stream glide.
      anchorActiveRef.current = false;
      anchorMessageIdRef.current = null;
      if (bottomSpacerRef.current) bottomSpacerRef.current.style.height = '0px';
      stickToBottom.current = true;
      scrollContentToBottom(el);
      return;
    }
    if (!stickToBottom.current) return;
    if (isLoading || isCompressing) {
      // Streaming: glide to keep up with appended tokens.
      followBottom();
    } else {
      // Passive growth (settling heights, late layout): snap instantly so the
      // view doesn't visibly drift downward after a reload/switch.
      stopAutoScroll();
      const el2 = scrollRef.current;
      if (el2) el2.scrollTop = el2.scrollHeight;
    }
  }, [messages, isLoading, isCompressing, conversationId]);

  useEffect(() => stopAutoScroll, []);

  // useChat emits this right after appending the sent user message; the
  // layout effect above consumes the id once the row has rendered.
  useEffect(() => {
    const onFocusMessage = (e: Event) => {
      pendingFocusIdRef.current = (e as CustomEvent<string>).detail ?? null;
    };
    window.addEventListener('quite:focus-message', onFocusMessage);
    return () => window.removeEventListener('quite:focus-message', onFocusMessage);
  }, []);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    // Ignore the scroll events produced by our own follow animation.
    if (scrollRaf.current !== null) return;
    if (anchorRafRef.current !== null) {
      // Anchor animation drives scrollTop every frame; only a mismatch means
      // the user grabbed the scrollbar mid-animation.
      if (Math.abs(el.scrollTop - anchorLastScrollTopRef.current) < 4) {
        ignoreScrollEventRef.current = false;
        return;
      }
      cancelAnimationFrame(anchorRafRef.current);
      anchorRafRef.current = null;
      anchorActiveRef.current = false;
      clearAnchorSpacer();
    }
    if (ignoreScrollEventRef.current) {
      ignoreScrollEventRef.current = false;
      return;
    }
    setMsgMenu(null);
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (anchorActiveRef.current) {
      // A real user scroll cancels the sent-message anchor.
      anchorActiveRef.current = false;
      clearAnchorSpacer();
    }
    stickToBottom.current = distanceFromBottom < 80;
    // Show scroll-to-bottom button when user scrolls up significantly
    setShowScrollButton(distanceFromBottom > 200);
  };

  // Align the real bottom of the message content (not estimated scrollHeight)
  // to the bottom of the viewport, preserving the scroll container's padding.
  const scrollContentToBottom = (el: HTMLDivElement) => {
    const content = contentRef.current;
    if (!content) {
      el.scrollTop = el.scrollHeight;
      return;
    }
    const elRect = el.getBoundingClientRect();
    const contentRect = content.getBoundingClientRect();
    const contentBottom = contentRect.bottom - elRect.top + el.scrollTop;
    const paddingBottom = parseFloat(getComputedStyle(el).paddingBottom) || 0;
    el.scrollTop = Math.max(0, contentBottom - el.clientHeight + paddingBottom);
  };

  const scrollToBottom = () => {
    const el = scrollRef.current;
    if (!el) return;
    stopAutoScroll();
    anchorActiveRef.current = false;
    clearAnchorSpacer();
    stickToBottom.current = true;
    setShowScrollButton(false);
    // Instant scroll to bottom
    scrollContentToBottom(el);
  };

  // Hide scroll button when user starts scrolling manually
  const handleWheel = () => {
    stopAutoScroll();
    anchorActiveRef.current = false;
    clearAnchorSpacer();
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    stickToBottom.current = distanceFromBottom < 80;
    // Don't show button if user is actively scrolling (they're already navigating)
    setShowScrollButton(distanceFromBottom > 200 && !stickToBottom.current);
  };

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
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((c) => (c === id ? null : c)), 1500);
    } catch {
      setCopiedId(null);
    }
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
          onScroll={handleScroll}
          onWheel={handleWheel}
          onTouchStart={handleWheel}
          className={`scroll-instant flex-1 overflow-y-auto scrollbar-gutter-stable px-4 py-5 sm:px-8 sm:py-6 ${isSettling ? 'chat-settling' : ''}`}
        >
          <div ref={contentRef} className="w-full min-w-0 max-w-full sm:max-w-2xl md:max-w-3xl mx-auto">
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
                <div style={{ height: virtualRows.topPad }} aria-hidden="true" />
                {rowItems.slice(virtualRows.start, virtualRows.end).map((item) => {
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
                      className="min-w-0 pb-8 sm:pb-10"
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
                <div style={{ height: virtualRows.bottomPad }} aria-hidden="true" />
              </>
            )}

            {/* Tail rows (thinking / compressing / error) stay mounted at the
                document end; spacing between them replaces the old space-y. */}
            {((isLoading &&
              lastMessage &&
              lastMessage.role === 'assistant' &&
              !isCompressionCheckpoint(lastMessage) &&
              !lastMessage.content) ||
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
            )}
          </div>
          <div ref={bottomSpacerRef} className="shrink-0" />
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
        <div className="px-4 py-3 sm:px-6 sm:py-4 bg-th-main">
          <div className="w-full min-w-0 max-w-full sm:max-w-2xl md:max-w-3xl mx-auto">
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
