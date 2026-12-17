import React, { useState, useRef, useEffect, useLayoutEffect, useCallback, useMemo } from 'react';
import { ChatMessage } from '../../types';
import { isCompressionCheckpoint } from '../../services/branches';

// Line width from combined message length — pure, computed once per pair.
const lineWidthFor = (message: ChatMessage, assistant?: ChatMessage) => {
  const len = message.content.length + (assistant?.content.length || 0);
  const minLen = 20;
  const maxLen = 500;
  const percent = Math.min(100, Math.max(20, 20 + ((len - minLen) / (maxLen - minLen)) * 80));
  return percent * 0.65; // ~35% narrower on average
};

type LineState = 'current' | 'hover' | 'default';

// Memoized so currentIndex/hoveredIndex changes only re-render the lines
// whose state actually changed — not the whole list on every scroll step.
const ScrollLine = React.memo(function ScrollLine({
  index,
  state,
  widthPct,
  alignLeft,
}: {
  index: number;
  state: LineState;
  widthPct: number;
  alignLeft: boolean;
}) {
  return (
    <div
      data-line-index={index}
      className={`rounded-full transition-all duration-150 cursor-pointer ${
        state === 'current'
          ? 'bg-th-text h-[2.5px]'
          : state === 'hover'
            ? 'bg-th-muted h-[1.5px]'
            : 'bg-th-muted hover:bg-th-text-2 h-[1px]'
      }`}
      style={{
        width: `${widthPct}%`,
        marginLeft: alignLeft ? 0 : 'auto',
        marginRight: alignLeft ? 'auto' : 0,
      }}
    />
  );
});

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
  // Cached line geometry for O(1) hover hit-testing: center of the first
  // line and the average px pitch between lines (includes gap + heights).
  const lineMetricsRef = useRef<{
    firstCenter: number;
    pitch: number;
    count: number;
  } | null>(null);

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
        const track = scrollRef.current;
        if (track) track.scrollTop = 0;
        setCurrentIndex(0);
        return;
      }

      // Calculate scroll percentage (0 to 1)
      const scrollPercent = scrollTop / maxScroll;

      // Slide the track proportionally — the line list scrolls continuously
      // with the chat like a real scrollbar thumb. The highlighted line
      // stays inside the 50vh window by construction.
      const track = scrollRef.current;
      if (track) {
        const trackMax = track.scrollHeight - track.clientHeight;
        if (trackMax > 0) {
          track.scrollTop = scrollPercent * trackMax;
        }
      }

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

  // Measure line geometry once per pair list — offsetTop is scroll- and
  // transform-independent, so this stays valid while the track scrolls.
  useLayoutEffect(() => {
    const track = scrollRef.current;
    lineMetricsRef.current = null;
    if (!track || messagePairs.length === 0) return;
    const inner = track.firstElementChild as HTMLElement | null;
    const first = track.querySelector<HTMLElement>('[data-line-index="0"]');
    const last = track.querySelector<HTMLElement>(
      `[data-line-index="${messagePairs.length - 1}"]`
    );
    if (!inner || !first || !last) return;
    const firstPos = first.offsetTop - inner.offsetTop;
    const lastPos = last.offsetTop - inner.offsetTop;
    lineMetricsRef.current = {
      firstCenter: firstPos + first.offsetHeight / 2,
      pitch:
        messagePairs.length > 1
          ? (lastPos - firstPos) / (messagePairs.length - 1)
          : 0,
      count: messagePairs.length,
    };
  }, [messagePairs]);

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const track = scrollRef.current;
      if (!track) return;
      const rect = track.getBoundingClientRect();
      const relativeY = e.clientY - rect.top;
      const metrics = lineMetricsRef.current;

      let closestIndex = -1;

      if (
        metrics &&
        metrics.count === messagePairs.length &&
        metrics.pitch > 0
      ) {
        // O(1) path: estimate the index from y-position, then verify only
        // the immediate neighbors with real rects to fix sub-pitch error.
        const contentY = relativeY + track.scrollTop;
        const approx = Math.round(
          (contentY - metrics.firstCenter) / metrics.pitch
        );
        let bestDist = Infinity;
        for (const i of [approx - 1, approx, approx + 1]) {
          if (i < 0 || i >= messagePairs.length) continue;
          const lineEl = track.querySelector<HTMLElement>(
            `[data-line-index="${i}"]`
          );
          if (!lineEl) continue;
          const lineRect = lineEl.getBoundingClientRect();
          const distance = Math.abs(
            lineRect.top + lineRect.height / 2 - e.clientY
          );
          if (distance < bestDist) {
            bestDist = distance;
            closestIndex = i;
          }
        }
      } else {
        // Fallback: full scan (metrics unavailable).
        const lineElements = track.querySelectorAll('[data-line-index]');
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
      }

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
  }, [messagePairs, onScrollToMessage]);

  // Base width per pair, computed once — not re-run per line per render.
  const pairWidths = useMemo(
    () => messagePairs.map((p) => lineWidthFor(p.user, p.assistant)),
    [messagePairs]
  );

  // Widest any line can render (current-position bonus included) so the
  // hovered line can always surpass every other bar.
  const maxLineWidth = useMemo(() => {
    if (pairWidths.length === 0) return 100;
    return Math.min(100, Math.max(...pairWidths) + 20);
  }, [pairWidths]);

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
        className="w-full overflow-y-auto scrollbar-hidden pointer-events-auto"
        style={{
          maxHeight: '50vh',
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
          {messagePairs.map((pair, index) => {
            const state: LineState =
              currentIndex === index
                ? 'current'
                : hoveredIndex === index
                  ? 'hover'
                  : 'default';
            const widthPct =
              state === 'current'
                ? Math.min(100, pairWidths[index] + 20)
                : state === 'hover'
                  ? Math.min(100, maxLineWidth + 15)
                  : pairWidths[index];
            return (
              <ScrollLine
                key={pair.id}
                index={index}
                state={state}
                widthPct={widthPct}
                alignLeft={position === 'left'}
              />
            );
          })}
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
