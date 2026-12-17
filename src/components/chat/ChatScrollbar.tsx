import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { ChatMessage } from '../../types';
import { isCompressionCheckpoint } from '../../services/branches';

interface ChatScrollbarProps {
  messages: ChatMessage[];
  position: 'left' | 'right';
  onScrollToMessage?: (messageId: string) => void;
  scrollContainerRef?: React.RefObject<HTMLDivElement | null>;
  /** Compact mode: hide off-edge until `revealed` slides it in. */
  overlay?: boolean;
  revealed?: boolean;
}

interface MessagePreview {
  userText: string;
  assistantText: string;
}

/**
 * Custom side scrollbar for chat. Shows lines representing messages,
 * with hover previews of user/assistant pairs. Scrolls independently
 * of the main chat area and stays centered (not touching top/bottom).
 */
export const ChatScrollbar: React.FC<ChatScrollbarProps> = ({
  messages,
  position,
  onScrollToMessage,
  scrollContainerRef,
  overlay = false,
  revealed = true,
}) => {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [preview, setPreview] = useState<MessagePreview | null>(null);
  const [previewX, setPreviewX] = useState(0);
  const [previewY, setPreviewY] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Group messages into user-assistant pairs for the scrollbar
  const messagePairs = useMemo(() => {
    const pairs: { id: string; user: ChatMessage; assistant?: ChatMessage }[] = [];
    let i = 0;
    while (i < messages.length) {
      const m = messages[i];
      if (isCompressionCheckpoint(m)) {
        // Compression checkpoints are not shown in scrollbar
        i++;
        continue;
      }
      if (m.role === 'user') {
        const pair: { id: string; user: ChatMessage; assistant?: ChatMessage } = {
          id: m.id,
          user: m,
        };
        // Look for the next assistant message
        if (i + 1 < messages.length && messages[i + 1].role === 'assistant') {
          pair.assistant = messages[i + 1];
          i += 2;
        } else {
          i++;
        }
        pairs.push(pair);
      } else {
        i++;
      }
    }
    return pairs;
  }, [messages]);

  // Track the currently visible message for highlighting based on scroll position
  const [currentIndex, setCurrentIndex] = useState<number | null>(null);
  const currentIndexRef = useRef<number | null>(null);
  const navIndexRef = useRef<number | null>(null);
  const wheelAccumRef = useRef(0);
  const wheelIdleRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    currentIndexRef.current = currentIndex;
  }, [currentIndex]);

  useEffect(() => {
    const el = scrollRef.current;
    const scrollContainer = scrollContainerRef?.current;
    if (!el || !scrollContainer || messagePairs.length === 0) {
      setCurrentIndex(null);
      return;
    }

    const updateCurrentIndex = () => {
      const scrollTop = scrollContainer.scrollTop;
      const scrollHeight = scrollContainer.scrollHeight;
      const clientHeight = scrollContainer.clientHeight;
      const maxScroll = scrollHeight - clientHeight;

      if (maxScroll <= 0) {
        setCurrentIndex(0);
        return;
      }

      // Calculate scroll percentage (0 to 1)
      const scrollPercent = scrollTop / maxScroll;

      // Map scroll percentage to pair index
      const pairIndex = Math.floor(scrollPercent * (messagePairs.length - 1));
      const clampedIndex = Math.max(0, Math.min(pairIndex, messagePairs.length - 1));

      setCurrentIndex(clampedIndex);
    };

    let rafId: number;
    const throttledUpdate = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(updateCurrentIndex);
    };

    scrollContainer.addEventListener('scroll', throttledUpdate, { passive: true });
    // Also update on resize
    const resizeObserver = new ResizeObserver(throttledUpdate);
    resizeObserver.observe(scrollContainer);

    // Initial update
    updateCurrentIndex();

    return () => {
      scrollContainer.removeEventListener('scroll', throttledUpdate);
      resizeObserver.disconnect();
      cancelAnimationFrame(rafId);
    };
  }, [messagePairs, scrollRef, scrollContainerRef]);

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (!scrollRef.current) return;
      const rect = scrollRef.current.getBoundingClientRect();
      const relativeY = e.clientY - rect.top;

      // Get all line elements to calculate precise positions
      const lineElements = scrollRef.current.querySelectorAll('[data-line-index]');
      let closestIndex = -1;
      let closestDistance = Infinity;

      lineElements.forEach((lineEl) => {
        const index = parseInt(lineEl.getAttribute('data-line-index') || '-1');
        if (index < 0) return;

        const lineRect = lineEl.getBoundingClientRect();
        const lineCenterY = lineRect.top + lineRect.height / 2;
        const distance = Math.abs(lineCenterY - e.clientY);

        if (distance < closestDistance) {
          closestDistance = distance;
          closestIndex = index;
        }
      });

      if (closestIndex >= 0 && closestIndex < messagePairs.length) {
        setHoveredIndex(closestIndex);
        const pair = messagePairs[closestIndex];
        // Calculate preview position - show it inside the scrollbar area
        setPreviewX(rect.width / 2);
        setPreviewY(rect.top + relativeY);
        setPreview({
          userText: pair.user.content.slice(0, 300) + (pair.user.content.length > 300 ? '...' : ''),
          assistantText: pair.assistant
            ? pair.assistant.content.slice(0, 300) + (pair.assistant.content.length > 300 ? '...' : '')
            : '',
        });
      } else {
        setHoveredIndex(null);
        setPreview(null);
      }
    },
    [messagePairs]
  );

  // Keep a line inside the track's limited height: scroll the track itself
  // (never the chat or window) only when the line is about to leave view.
  const ensureIndexVisible = useCallback((index: number) => {
    const track = scrollRef.current;
    if (!track) return;
    const lineEl = track.querySelector<HTMLElement>(`[data-line-index="${index}"]`);
    if (!lineEl) return;
    const trackRect = track.getBoundingClientRect();
    const lineRect = lineEl.getBoundingClientRect();
    const PAD = 8;
    let top = track.scrollTop;
    if (lineRect.top < trackRect.top + PAD) {
      top = track.scrollTop - (trackRect.top + PAD - lineRect.top);
    } else if (lineRect.bottom > trackRect.bottom - PAD) {
      top = track.scrollTop + (lineRect.bottom - (trackRect.bottom - PAD));
    } else {
      return; // already fully visible
    }
    const max = Math.max(0, track.scrollHeight - track.clientHeight);
    track.scrollTo({
      top: Math.max(0, Math.min(max, top)),
      behavior: 'smooth',
    });
  }, []);

  // The current-position highlight always stays inside the visible track —
  // the track's own scroll follows it as the chat scrolls.
  useEffect(() => {
    if (currentIndex !== null) ensureIndexVisible(currentIndex);
  }, [currentIndex, ensureIndexVisible]);

  const handleMouseLeave = useCallback(() => {
    setHoveredIndex(null);
    setPreview(null);
  }, []);

  const handleClick = useCallback(
    (index: number) => {
      if (onScrollToMessage && messagePairs[index]) {
        onScrollToMessage(messagePairs[index].id);
      }
    },
    [messagePairs, onScrollToMessage]
  );

  // Wheel over the scrollbar steps through message pairs one at a time.
  // Needs a non-passive listener so preventDefault stops native scrolling.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || messagePairs.length === 0) return;

    const STEP_DELTA = 80; // px of accumulated wheel delta per message step

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (!onScrollToMessage || messagePairs.length === 0) return;

      wheelAccumRef.current += e.deltaY;
      if (Math.abs(wheelAccumRef.current) < STEP_DELTA) return;
      // One message pair per notch — consume the whole delta so fast
      // flicks / high-res wheels can't queue extra steps.
      const dir = Math.sign(wheelAccumRef.current);
      wheelAccumRef.current = 0;

      const base = navIndexRef.current ?? currentIndexRef.current ?? 0;
      const next = Math.max(0, Math.min(messagePairs.length - 1, base + dir));
      navIndexRef.current = next;

      onScrollToMessage(messagePairs[next].id);
      ensureIndexVisible(next);

      // Re-sync with real scroll position after the gesture goes idle
      if (wheelIdleRef.current) clearTimeout(wheelIdleRef.current);
      wheelIdleRef.current = setTimeout(() => {
        navIndexRef.current = null;
        wheelAccumRef.current = 0;
      }, 600);
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', onWheel);
      if (wheelIdleRef.current) clearTimeout(wheelIdleRef.current);
    };
  }, [messagePairs, onScrollToMessage, ensureIndexVisible]);

  // Calculate line width based on message content length
  const getLineWidth = (message: ChatMessage, assistant?: ChatMessage) => {
    const len = message.content.length + (assistant?.content.length || 0);
    // Map length to a percentage between 20% and 100%
    const minLen = 20;
    const maxLen = 500;
    const percent = Math.min(100, Math.max(20, 20 + ((len - minLen) / (maxLen - minLen)) * 80));
    return percent * 0.65; // ~35% narrower on average
  };

  // Widest any line can render (current-position bonus included) so the
  // hovered line can always surpass every other bar.
  const maxLineWidth = useMemo(() => {
    if (messagePairs.length === 0) return 100;
    const max = Math.max(...messagePairs.map((p) => getLineWidth(p.user, p.assistant)));
    return Math.min(100, max + 20);
  }, [messagePairs]);

  return (
    <div
      ref={containerRef}
      className={`absolute top-1/2 -translate-y-1/2 w-4 flex flex-col items-center transition-transform duration-300 ease-out ${
        position === 'left' ? 'left-4' : 'right-4'
      } pointer-events-none ${
        overlay && !revealed
          ? position === 'left'
            ? '-translate-x-[250%]'
            : 'translate-x-[250%]'
          : ''
      }`}
    >
      {/* The scrollbar track - scrollable independently */}
      <div
        ref={scrollRef}
        className="w-full overflow-y-auto scrollbar-hidden pointer-events-auto scroll-smooth"
        style={{
          maxHeight: 'calc(100vh - 200px)',
        }}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        onClick={() => {
          if (hoveredIndex !== null) handleClick(hoveredIndex);
        }}
      >
        <div className={`flex flex-col gap-2 py-4 min-h-full ${
          position === 'left' ? 'items-start' : 'items-end'
        }`}>
          {messagePairs.map((pair, index) => (
            <div
              key={pair.id}
              data-line-index={index}
              className={`rounded-full transition-all duration-150 cursor-pointer ${
                currentIndex === index
                  ? 'bg-th-text h-[2.5px]'
                  : hoveredIndex === index
                    ? 'bg-th-muted h-[1.5px]'
                    : 'bg-th-muted hover:bg-th-text-2 h-[1px]'
              }`}
              style={{
                width: currentIndex === index
                  ? `${Math.min(100, getLineWidth(pair.user, pair.assistant) + 20)}%`
                  : hoveredIndex === index
                    ? `${Math.min(100, maxLineWidth + 15)}%`
                    : `${getLineWidth(pair.user, pair.assistant)}%`,
                // Align lines to start from the edge when on left, end at edge when on right
                marginLeft: position === 'left' ? 0 : 'auto',
                marginRight: position === 'right' ? 0 : 'auto',
              }}
            />
          ))}
        </div>
      </div>

      {/* Hover preview tooltip - shown inside the scrollbar area */}
      {preview && (
        <div
          className="absolute bg-th-elevated/95 backdrop-blur-sm text-th-text text-xs rounded-lg p-3 max-w-[800px] pointer-events-none shadow-2xl z-50 border border-th-border animate-in fade-in zoom-in-95 duration-150"
          style={{
            top: `${containerRef.current ? previewY - containerRef.current.getBoundingClientRect().top : 0}px`,
            ...(position === 'left' ? { left: 'calc(100% + 16px)' } : { right: 'calc(100% + 16px)' }),
          }}
        >
          <div className="font-semibold text-th-text mb-1 truncate text-[10px] uppercase tracking-wide">You:</div>
          <div className="text-th-text-2 mb-2 line-clamp-3 leading-relaxed text-[10px]">{preview.userText}</div>
          {preview.assistantText && (
            <>
              <div className="font-semibold text-th-text mb-1 truncate text-[10px] uppercase tracking-wide">Assistant:</div>
              <div className="text-th-text-2 line-clamp-3 leading-relaxed text-[10px]">{preview.assistantText}</div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
