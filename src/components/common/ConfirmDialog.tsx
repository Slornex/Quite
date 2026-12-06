import React from 'react';
import { Modal } from './Modal';

interface ConfirmDialogProps {
  title: React.ReactNode;
  message: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** 'danger' renders a red confirm button; 'primary' uses the accent CTA. */
  tone?: 'danger' | 'primary';
  onCancel: () => void;
  onConfirm: () => void;
  confirmDisabled?: boolean;
  /** Stacking order — raise above other open modals when needed. */
  zIndex?: number;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger',
  onCancel,
  onConfirm,
  confirmDisabled,
  zIndex,
}) => (
  <Modal onClose={onCancel} panelClassName="w-[360px] max-w-[90vw] p-5" zIndex={zIndex}>
    <h3 className="text-sm font-semibold text-th-text mb-2">{title}</h3>
    <div className="text-xs text-th-muted leading-relaxed mb-5">{message}</div>
    <div className="flex justify-end gap-2">
      <button
        type="button"
        onClick={onCancel}
        className="px-3 py-1.5 text-xs rounded-lg text-th-text-2 hover:text-th-text hover:bg-th-elevated transition-colors cursor-pointer"
      >
        {cancelLabel}
      </button>
      <button
        type="button"
        onClick={onConfirm}
        disabled={confirmDisabled}
        className={`px-3 py-1.5 text-xs rounded-lg transition-colors font-medium disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer ${
          tone === 'danger'
            ? 'bg-red-600 text-white hover:bg-red-500'
            : 'bg-th-cta text-th-cta-text hover:bg-th-cta-hover'
        }`}
      >
        {confirmLabel}
      </button>
    </div>
  </Modal>
);
