import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { RefObject } from 'react';

export interface VirtualItem {
  key: string;
  /** Height guess used until the row has been measured. */
  estimate: number;
}

interface Range {
  start: number;
  end: number; // exclusive
}

// Extra pixels rendered beyond the viewport on each side so fast scrolling
// doesn't outrun the mounted rows. Increased for better coverage.
const OVERSCAN_PX = 1200;

/**
 * Windowed rendering for the chat message list. Items keep stable keys;
 * heights are measured with a shared ResizeObserver and cached by key, so
 * revisiting a conversation (or scrolling back) reuses real heights instead
 * of estimates. The hook only decides WHICH items mount — ChatArea still
 * renders the rows inside spacer-padded normal flow, so scrollHeight stays
 * accurate for the existing stick-to-bottom logic.
 */
export function useVirtualRows<T extends VirtualItem>(
  scrollRef: RefObject<HTMLDivElement | null>,
  items: readonly T[],
  options?: { windowed?: boolean }
) {
  const windowed = options?.windowed !== false;
  const heightsRef = useRef(new Map<string, number>());
  const elsRef = useRef(new Map<string, HTMLElement>());
  const cbCacheRef = useRef(new Map<string, (el: HTMLElement | null) => void>());
  const roRef = useRef<ResizeObserver | null>(null);
  const [version, setVersion] = useState(0);
  const [range, setRange] = useState<Range>({ start: 0, end: 0 });
  const rafRef = useRef(0);

  const keysRef = useRef<readonly T[]>(items);
  const offsetsRef = useRef<number[]>([]);
  const indexRef = useRef(new Map<string, number>());

  const indexMap = useMemo(() => {
    const map = new Map<string, number>();
    items.forEach((item, i) => map.set(item.key, i));
    return map;
  }, [items]);

  // Prefix sums of item heights (measured when available, else estimate).
  // `version` bumps whenever a ResizeObserver entry records a new height.
  const offsets = useMemo(() => {
    const n = items.length;
    const arr = new Array<number>(n + 1);
    arr[0] = 0;
    for (let i = 0; i < n; i++) {
      arr[i + 1] = arr[i] + (heightsRef.current.get(items[i].key) ?? items[i].estimate);
    }
    return arr;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, version]);

  const updateRange = useCallback(() => {
    // Non-windowed mode: every row stays mounted (content-visibility handles
    // offscreen rendering), so there's no range to compute.
    if (!windowed) return;
    const el = scrollRef.current;
    const offs = offsetsRef.current;
    const list = keysRef.current;
    const n = list.length;
    if (!el || n === 0) {
      setRange((r) => (r.start === 0 && r.end === 0 ? r : { start: 0, end: 0 }));
      return;
    }
    const topEdge = el.scrollTop - OVERSCAN_PX;
    const bottomEdge = el.scrollTop + el.clientHeight + OVERSCAN_PX;

    // Binary search: first index whose bottom edge passes topEdge, and first
    // index whose top edge reaches bottomEdge.
    let lo = 0;
    let hi = n;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (offs[mid + 1] <= topEdge) lo = mid + 1;
      else hi = mid;
    }
    const start = lo;
    lo = start;
    hi = n;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (offs[mid] < bottomEdge) lo = mid + 1;
      else hi = mid;
    }
    const end = Math.max(lo, start + 1);

    // For short lists, render all items to avoid virtualization issues
    const shouldRenderAll = n <= 20; // Threshold for short lists
    const finalEnd = shouldRenderAll ? n : Math.min(end, n);

    setRange((r) => (r.start === (shouldRenderAll ? 0 : start) && r.end === finalEnd ? r : { start: shouldRenderAll ? 0 : start, end: finalEnd }));
  }, [scrollRef, windowed]);

  // Keep refs in sync and recompute the range whenever items/heights change.
  useLayoutEffect(() => {
    keysRef.current = items;
    offsetsRef.current = offsets;
    indexRef.current = indexMap;
    // Drop cached measurements for keys that left the list (e.g. switching
    // conversations) so the maps don't accumulate stale entries forever.
    const live = new Set(items.map((i) => i.key));
    for (const key of heightsRef.current.keys()) {
      if (!live.has(key)) heightsRef.current.delete(key);
    }
    for (const key of cbCacheRef.current.keys()) {
      if (!live.has(key)) cbCacheRef.current.delete(key);
    }
    for (const [key, el] of elsRef.current) {
      if (!live.has(key)) {
        roRef.current?.unobserve(el);
        elsRef.current.delete(key);
      }
    }
    updateRange();
  }, [items, offsets, indexMap, updateRange]);

  // Follow scroll position (rAF-throttled) and container resizes.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const schedule = () => {
      if (rafRef.current) return;
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = 0;
        updateRange();
      });
    };
    el.addEventListener('scroll', schedule, { passive: true });
    const ro = new ResizeObserver(schedule);
    ro.observe(el);
    schedule();
    return () => {
      el.removeEventListener('scroll', schedule);
      ro.disconnect();
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [scrollRef, updateRange]);

  // Also update range on window resize
  useEffect(() => {
    const handleResize = () => updateRange();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [updateRange]);

  // Shared observer: record real heights, compensate scrollTop when a row
  // above the viewport changes size, then bump offsets via setVersion.
  useEffect(() => {
    const handler: ResizeObserverCallback = (entries) => {
      const scrollEl = scrollRef.current;
      let changed = false;
      for (const entry of entries) {
        const el = entry.target as HTMLElement;
        const key = el.dataset.vkey;
        if (!key) continue;
        const h = el.offsetHeight;
        const old = heightsRef.current.get(key);
        if (old !== undefined && Math.abs(old - h) <= 0.5) continue;
        heightsRef.current.set(key, h);
        changed = true;

        // Keep the viewport steady when content above it grows/shrinks.
        const idx = indexRef.current.get(key);
        if (scrollEl && idx !== undefined) {
          const itemTop = offsetsRef.current[idx] ?? 0;
          if (itemTop < scrollEl.scrollTop) {
            const est = keysRef.current[idx]?.estimate ?? h;
            scrollEl.scrollTop = Math.max(
              0,
              scrollEl.scrollTop + (h - (old ?? est))
            );
          }
        }
      }
      if (changed) setVersion((v) => v + 1);
    };
    roRef.current = new ResizeObserver(handler);
    elsRef.current.forEach((el) => roRef.current!.observe(el));
    return () => {
      roRef.current?.disconnect();
      roRef.current = null;
    };
  }, [scrollRef]);

  /** Stable per-key ref callback — caches so React doesn't re-attach every render. */
  const registerRow = useCallback((key: string) => {
    let cb = cbCacheRef.current.get(key);
    if (!cb) {
      cb = (el: HTMLElement | null) => {
        if (el) {
          el.dataset.vkey = key;
          elsRef.current.set(key, el);
          roRef.current?.observe(el);
        } else {
          const prev = elsRef.current.get(key);
          if (prev) {
            roRef.current?.unobserve(prev);
            elsRef.current.delete(key);
          }
        }
      };
      cbCacheRef.current.set(key, cb);
    }
    return cb;
  }, []);

  const totalHeight = offsets[offsets.length - 1] ?? 0;
  const topPad = offsets[range.start] ?? 0;
  const bottomPad = Math.max(0, totalHeight - (offsets[range.end] ?? totalHeight));

  return { ...range, topPad, bottomPad, registerRow, offsets };
}
