import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ChatMessage } from '../../types';

type ScrollMode = 'follow' | 'reading';
type VisibleAnchor = { rows: Array<{ id: string; top: number }> };

interface Options {
  conversationId: string | null | undefined;
  messages: ChatMessage[];
  isLoading: boolean;
  isCompressing: boolean;
  savedScrollTop?: number;
  savedScrollFollowBottom?: boolean;
  onSavePosition?: (id: string, scrollTop: number, followBottom: boolean) => void;
}

/** Owns all chat scroll decisions and persists each conversation's position. */
export function useChatScrollController({
  conversationId,
  messages,
  isLoading,
  isCompressing,
  savedScrollTop,
  savedScrollFollowBottom,
  onSavePosition,
}: Options) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const modeRef = useRef<ScrollMode>('follow');
  const currentIdRef = useRef<string | null>(null);
  const followFrameRef = useRef<number | null>(null);
  const restoreFramesRef = useRef<number[]>([]);
  const expectedTopRef = useRef<number | null>(null);
  const userIntentRef = useRef(false);
  const userDirectionRef = useRef<'up' | 'down' | 'neutral'>('neutral');
  const lastUserTopRef = useRef(0);
  const scrollbarPointerRef = useRef(false);
  const userIntentTimerRef = useRef<number | null>(null);
  const anchorRef = useRef<VisibleAnchor | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const pendingSaveRef = useRef<{ id: string; top: number; follow: boolean } | null>(null);
  const [showScrollButton, setShowScrollButton] = useState(false);
  const [readyId, setReadyId] = useState<string | null>(null);

  const flushSave = useCallback(() => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const pending = pendingSaveRef.current;
    pendingSaveRef.current = null;
    if (pending) onSavePosition?.(pending.id, pending.top, pending.follow);
  }, [onSavePosition]);

  const queueSave = useCallback(() => {
    const el = scrollRef.current;
    const id = currentIdRef.current;
    if (!el || !id) return;
    pendingSaveRef.current = {
      id,
      top: Math.max(0, el.scrollTop),
      follow: modeRef.current === 'follow',
    };
    if (saveTimerRef.current !== null) return;
    saveTimerRef.current = window.setTimeout(flushSave, 180);
  }, [flushSave]);

  const stopFollowing = useCallback(() => {
    if (followFrameRef.current !== null) {
      cancelAnimationFrame(followFrameRef.current);
      followFrameRef.current = null;
    }
    expectedTopRef.current = null;
  }, []);

  const followBottom = useCallback((smooth: boolean) => {
    const el = scrollRef.current;
    if (!el || modeRef.current !== 'follow') return;
    stopFollowing();
    const step = () => {
      const node = scrollRef.current;
      if (!node || modeRef.current !== 'follow') {
        followFrameRef.current = null;
        return;
      }
      const target = Math.max(0, node.scrollHeight - node.clientHeight);
      const delta = target - node.scrollTop;
      if (!smooth || Math.abs(delta) < 1) {
        node.scrollTop = target;
        expectedTopRef.current = target;
        followFrameRef.current = null;
        queueSave();
        return;
      }
      node.scrollTop += delta * 0.32;
      expectedTopRef.current = node.scrollTop;
      queueSave();
      followFrameRef.current = requestAnimationFrame(step);
    };
    followFrameRef.current = requestAnimationFrame(step);
  }, [queueSave, stopFollowing]);

  const captureAnchor = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top;
    const rows = Array.from(el.querySelectorAll<HTMLElement>('[data-vkey]'))
      .map((row) => ({ id: row.dataset.vkey ?? '', top: row.getBoundingClientRect().top - top }))
      .filter((row) => row.id)
      .sort((a, b) => Math.abs(a.top) - Math.abs(b.top));
    anchorRef.current = { rows };
  }, []);

  const restoreAnchor = useCallback(() => {
    const el = scrollRef.current;
    const anchor = anchorRef.current;
    anchorRef.current = null;
    if (!el || !anchor) return;
    const current = new Map(
      Array.from(el.querySelectorAll<HTMLElement>('[data-vkey]')).map((row) => [row.dataset.vkey ?? '', row])
    );
    const survivor = anchor.rows.find((row) => current.has(row.id));
    const element = survivor ? current.get(survivor.id) : null;
    if (survivor && element) {
      const top = element.getBoundingClientRect().top - el.getBoundingClientRect().top;
      el.scrollTop += top - survivor.top;
    }
  }, []);

  // Capture against the old DOM before React applies any message-list change.
  // This protects the reading position even for branch changes that do not
  // originate from a button inside ChatArea.
  useLayoutEffect(() => {
    return () => {
      if (currentIdRef.current === (conversationId ?? null) && modeRef.current === 'reading') {
        captureAnchor();
      }
    };
  }, [messages, conversationId, captureAnchor]);

  const markUserIntent = useCallback((direction: 'up' | 'down' | 'neutral' = 'neutral') => {
    userIntentRef.current = true;
    userDirectionRef.current = direction;
    lastUserTopRef.current = scrollRef.current?.scrollTop ?? 0;
    if (userIntentTimerRef.current !== null) window.clearTimeout(userIntentTimerRef.current);
    userIntentTimerRef.current = window.setTimeout(() => {
      userIntentRef.current = false;
      userIntentTimerRef.current = null;
    }, 300);
    if (direction === 'up') {
      modeRef.current = 'reading';
      stopFollowing();
    }
    queueSave();
  }, [queueSave, stopFollowing]);

  // Programmatic jumps (scrollbar click/wheel) must disengage auto-follow
  // up front — otherwise followBottom keeps re-pinning scrollTop to the
  // bottom on every streamed token while the jump animation runs.
  const prepareJump = useCallback(() => {
    modeRef.current = 'reading';
    stopFollowing();
    userIntentRef.current = true;
    userDirectionRef.current = 'neutral';
    lastUserTopRef.current = scrollRef.current?.scrollTop ?? 0;
    queueSave();
  }, [queueSave, stopFollowing]);

  const handleScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const maxTop = Math.max(0, el.scrollHeight - el.clientHeight);
    const distance = maxTop - el.scrollTop;
    const expected = expectedTopRef.current;
    const isExpectedFollow = expected !== null && Math.abs(expected - el.scrollTop) < 1;

    if (userIntentRef.current && !isExpectedFollow) {
      const direction = userDirectionRef.current === 'neutral'
        ? (el.scrollTop < lastUserTopRef.current ? 'up' : 'down')
        : userDirectionRef.current;
      userDirectionRef.current = direction;
      lastUserTopRef.current = el.scrollTop;
      if (direction === 'up') {
        modeRef.current = 'reading';
        stopFollowing();
      } else if (direction === 'down' && distance <= 48) {
        modeRef.current = 'follow';
        if (isLoading || isCompressing) followBottom(true);
      }
    }
    setShowScrollButton(distance > 200);
    queueSave();
  }, [followBottom, isCompressing, isLoading, queueSave, stopFollowing]);

  const handleWheel = useCallback((deltaY: number) => {
    markUserIntent(deltaY < 0 ? 'up' : 'down');
  }, [markUserIntent]);

  const handleTouchStart = useCallback(() => markUserIntent(), [markUserIntent]);
  const handleTouchMove = useCallback(() => markUserIntent(), [markUserIntent]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
      const key = event.key;
      if (['ArrowUp', 'PageUp', 'Home'].includes(key)) markUserIntent('up');
      else if (['ArrowDown', 'PageDown', 'End', ' '].includes(key)) markUserIntent('down');
    };
    const onPointerDown = (event: PointerEvent) => {
      const el = scrollRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const scrollbarWidth = el.offsetWidth - el.clientWidth;
      if (scrollbarWidth > 0 && event.clientX >= rect.right - scrollbarWidth - 2) {
        scrollbarPointerRef.current = true;
        markUserIntent();
      }
    };
    const onPointerMove = () => {
      if (scrollbarPointerRef.current) markUserIntent();
    };
    const onPointerUp = () => {
      scrollbarPointerRef.current = false;
    };
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('pointermove', onPointerMove, true);
    window.addEventListener('pointerup', onPointerUp, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('pointermove', onPointerMove, true);
      window.removeEventListener('pointerup', onPointerUp, true);
    };
  }, [markUserIntent]);

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const id = conversationId ?? null;
    if (currentIdRef.current !== id) {
      flushSave();
      stopFollowing();
      restoreFramesRef.current.forEach(cancelAnimationFrame);
      restoreFramesRef.current = [];
      currentIdRef.current = id;
      anchorRef.current = null;
      modeRef.current = savedScrollFollowBottom === false ||
        (savedScrollFollowBottom === undefined && typeof savedScrollTop === 'number')
        ? 'reading'
        : 'follow';

      const savedTop = savedScrollTop;
      const position = () => {
        const node = scrollRef.current;
        if (!node) return;
        if (modeRef.current === 'follow') {
          node.scrollTop = Math.max(0, node.scrollHeight - node.clientHeight);
        } else {
          node.scrollTop = Math.min(savedTop ?? 0, Math.max(0, node.scrollHeight - node.clientHeight));
        }
      };
      position();
      // The initial scroll target is applied synchronously, so the chat is
      // usable immediately after reload. Follow-up frames still correct for
      // rows and fonts settling, but a throttled or suspended rAF must never
      // leave the opening overlay covering the conversation indefinitely.
      setReadyId(id);
      const first = requestAnimationFrame(() => {
        position();
        const second = requestAnimationFrame(() => {
          position();
          const distance = nodeDistance(el);
          setShowScrollButton(distance > 200);
          queueSave();
        });
        restoreFramesRef.current.push(second);
      });
      restoreFramesRef.current.push(first);
      return;
    }

    if (modeRef.current === 'reading') {
      restoreAnchor();
      return;
    }
    followBottom(isLoading || isCompressing);
  }, [conversationId, messages, isLoading, isCompressing, flushSave, stopFollowing, restoreAnchor, followBottom, queueSave]);

  useEffect(() => () => {
    stopFollowing();
    restoreFramesRef.current.forEach(cancelAnimationFrame);
    flushSave();
    if (userIntentTimerRef.current !== null) window.clearTimeout(userIntentTimerRef.current);
  }, [flushSave, stopFollowing]);

  const scrollToBottom = useCallback(() => {
    modeRef.current = 'follow';
    setShowScrollButton(false);
    followBottom(false);
  }, [followBottom]);

  return {
    scrollRef,
    showScrollButton,
    isReady: readyId === (conversationId ?? null),
    handleScroll,
    handleWheel,
    handleTouchStart,
    handleTouchMove,
    scrollToBottom,
    captureAnchor,
    markUserIntent,
    prepareJump,
  };
}

function nodeDistance(el: HTMLElement) {
  return Math.max(0, el.scrollHeight - el.scrollTop - el.clientHeight);
}
