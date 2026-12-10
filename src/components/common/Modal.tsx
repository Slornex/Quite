import React, { useEffect, useRef } from 'react';

interface ModalProps {
  /** Called when the backdrop is clicked or Escape is pressed. Omit to disable dismissal. */
  onClose?: () => void;
  children: React.ReactNode;
  /** Extra classes for the centered panel (width, max-height, etc.). */
  panelClassName?: string;
  /** Extra classes for the backdrop (blur, animation). */
  backdropClassName?: string;
  /** Stacking order of the backdrop; inline style so it always wins. */
  zIndex?: number;
}

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])';

// Stack of mounted modals so Escape/focus-trap only apply to the topmost one.
const modalStack: symbol[] = [];

/** True while any Modal is mounted (used by App's Escape "back" fallback). */
export const isModalOpen = () => modalStack.length > 0;

// Notify listeners when the modal stack changes (for title bar overlay sync).
const modalListeners = new Set<() => void>();
export const onModalStackChange = (listener: () => void): (() => void) => {
  modalListeners.add(listener);
  return () => {
    modalListeners.delete(listener);
  };
};
const notifyModalStackChange = () => {
  modalListeners.forEach((l) => l());
};

/**
 * Shared modal scaffolding: dimmed backdrop + centered card with dialog
 * semantics — Escape/backdrop dismissal, initial focus, and a Tab focus trap.
 * Replaces the backdrop/panel boilerplate that was copy-pasted across every
 * dialog.
 */
export const Modal: React.FC<ModalProps> = ({
  onClose,
  children,
  panelClassName = '',
  backdropClassName = '',
  zIndex = 50,
}) => {
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;

    const id = Symbol('modal');
    modalStack.push(id);
    notifyModalStackChange();
    const isTopmost = () => modalStack[modalStack.length - 1] === id;

    // Move focus into the dialog so keyboard users land inside it.
    const first = panel.querySelector<HTMLElement>(FOCUSABLE);
    (first ?? panel).focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (!isTopmost()) return;
      if (e.key === 'Escape') {
        onCloseRef.current?.();
        // Fully consume the key so App's global Escape handler doesn't
        // additionally trigger its "back" fallback under the modal.
        e.stopPropagation();
        return;
      }
      if (e.key !== 'Tab') return;
      // Minimal focus trap: keep Tab cycling inside the panel.
      const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) => el.offsetParent !== null || el === document.activeElement
      );
      if (items.length === 0) return;
      const firstEl = items[0];
      const lastEl = items[items.length - 1];
      const active = document.activeElement as HTMLElement | null;
      if (e.shiftKey && (active === firstEl || !panel.contains(active))) {
        e.preventDefault();
        lastEl.focus();
      } else if (!e.shiftKey && (active === lastEl || !panel.contains(active))) {
        e.preventDefault();
        firstEl.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      const i = modalStack.indexOf(id);
      if (i !== -1) {
        modalStack.splice(i, 1);
        notifyModalStackChange();
      }
    };
  }, []);

  return (
    <div
      className={`fixed inset-0 flex items-center justify-center bg-black/60 backdrop-blur-sm animate-in fade-in duration-200 ${backdropClassName}`}
      style={{ zIndex }}
      onClick={onClose}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        className={`bg-th-panel border border-th-border rounded-2xl shadow-2xl text-left animate-in fade-in zoom-in-95 duration-200 outline-none ${panelClassName}`}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
};
