import { RefObject, useEffect, useState } from 'react';

interface UseListNavigationOptions {
  /** Number of navigable items in the flat list. */
  count: number;
  /** Ref on the scroll container; items are found via `itemAttr`. */
  listRef: RefObject<HTMLElement | null>;
  /** data-* attribute marking each navigable row, e.g. '[data-model-item]'. */
  itemAttr: string;
  /** Highlight resets whenever any of these change (open state, query, …). */
  resetDeps: readonly unknown[];
  /** Enter on the highlighted item. */
  onPick: (index: number) => void;
  /** Escape pressed inside the list. */
  onClose: () => void;
}

/**
 * Shared keyboard/wheel navigation for dropdown lists: arrow-key and wheel
 * highlight with clamping, Enter-to-pick, Escape-to-close, and
 * scroll-into-view for the highlighted row. Used by the chat pickers
 * (ModelSelector, SystemRoleSelector) which keep their own rendering.
 */
export function useListNavigation({
  count,
  listRef,
  itemAttr,
  resetDeps,
  onPick,
  onClose,
}: UseListNavigationOptions) {
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);

  // Reset highlight when the list opens or its contents change.
  useEffect(() => {
    setHighlightedIndex(-1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, resetDeps);

  // Scroll highlighted item into view.
  useEffect(() => {
    if (highlightedIndex >= 0 && listRef.current) {
      const item = listRef.current.querySelectorAll(itemAttr)[
        highlightedIndex
      ] as HTMLElement | undefined;
      item?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [highlightedIndex, listRef, itemAttr]);

  const move = (delta: number) => {
    if (count === 0) return;
    setHighlightedIndex((prev) => {
      const next = prev + delta;
      if (next < 0) return 0;
      if (next >= count) return count - 1;
      return next;
    });
  };

  const handleWheel = (e: React.WheelEvent) => {
    if (count === 0) return;
    e.preventDefault();
    move(e.deltaY > 0 ? 1 : -1);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      move(e.key === 'ArrowDown' ? 1 : -1);
    } else if (
      e.key === 'Enter' &&
      highlightedIndex >= 0 &&
      highlightedIndex < count
    ) {
      e.preventDefault();
      onPick(highlightedIndex);
    } else if (e.key === 'Escape') {
      onClose();
    }
  };

  return { highlightedIndex, handleWheel, handleKeyDown };
}
