import React from 'react';

interface ModalProps {
  /** Called when the backdrop is clicked. Omit to disable backdrop dismissal. */
  onClose?: () => void;
  children: React.ReactNode;
  /** Extra classes for the centered panel (width, max-height, etc.). */
  panelClassName?: string;
  /** Extra classes for the backdrop (blur, animation). */
  backdropClassName?: string;
  /** Stacking order of the backdrop; inline style so it always wins. */
  zIndex?: number;
}

/**
 * Shared modal scaffolding: dimmed backdrop + centered card. Replaces the
 * backdrop/panel boilerplate that was copy-pasted across every dialog.
 */
export const Modal: React.FC<ModalProps> = ({
  onClose,
  children,
  panelClassName = '',
  backdropClassName = '',
  zIndex = 50,
}) => (
  <div
    className={`fixed inset-0 flex items-center justify-center bg-black/60 backdrop-blur-sm animate-in fade-in duration-200 ${backdropClassName}`}
    style={{ zIndex }}
    onClick={onClose}
  >
    <div
      className={`bg-th-panel border border-th-border rounded-2xl shadow-2xl text-left animate-in fade-in zoom-in-95 duration-200 ${panelClassName}`}
      onClick={(e) => e.stopPropagation()}
    >
      {children}
    </div>
  </div>
);
