import { useEffect, useRef, useState, useCallback } from 'react';
import { pushEscape } from '../services/escape';
import type { ToastData } from '../components/common/Toast';

const TOAST_TTL_MS = 4000;

/** Toast queue: addToast(type, text) and dismissToast(id). */
export function useToasts() {
  const [toasts, setToasts] = useState<ToastData[]>([]);

  const addToast = useCallback((type: ToastData['type'], text: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, type, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, TOAST_TTL_MS);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  return { toasts, addToast, dismissToast };
}

/**
 * Closes a popover on outside pointer-down and Escape while `open` is true.
 * Shared by every dropdown in the app (model picker, role picker, …).
 */
export function useDismissable(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        onCloseRef.current();
      }
    };
    window.addEventListener('mousedown', onDown);
    // Escape goes through the shared stack so only the topmost layer reacts.
    const popEscape = pushEscape(() => onCloseRef.current());
    return () => {
      window.removeEventListener('mousedown', onDown);
      popEscape();
    };
  }, [open]);

  return ref;
}
