import { useEffect, useRef } from 'react';
import { pushEscape } from '../services/escape';

/**
 * Registers `onEscape` on the shared escape stack while `active` is true.
 * The most recently opened consumer handles Escape first. The handler's
 * identity is stabilized via a ref so re-renders don't reshuffle stack
 * order; return `false` from it to let the next consumer try.
 */
export function useEscapeClose(
  active: boolean,
  onEscape: (e: KeyboardEvent) => boolean | void
) {
  const ref = useRef(onEscape);
  ref.current = onEscape;
  useEffect(() => {
    if (!active) return;
    return pushEscape((e) => ref.current(e));
  }, [active]);
}
