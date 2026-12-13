import React from 'react';
import { createPortal } from 'react-dom';

interface UnsavedChangesDialogProps {
  message: string;
  /** Disables the Save button (e.g. required fields are empty). */
  saveDisabled?: boolean;
  onDiscard: () => void;
  onBack: () => void;
  onSave: () => void;
}

/** "Unsaved changes — save before closing?" prompt shared by the editors. */
export const UnsavedChangesDialog: React.FC<UnsavedChangesDialogProps> = ({
  message,
  saveDisabled,
  onDiscard,
  onBack,
  onSave,
}) => {
  return createPortal((
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-150"
      onClick={onBack}
    >
      <div
        className="bg-th-panel border border-th-border w-[380px] max-w-[90vw] rounded-2xl p-5 shadow-2xl text-left animate-in fade-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-sm font-semibold text-th-text mb-2">Unsaved changes</h3>
        <p className="text-xs text-th-muted leading-relaxed mb-5">{message}</p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onDiscard}
            className="px-3 py-1.5 text-xs rounded-lg text-red-400 hover:text-red-300 hover:bg-red-950/30 transition-colors cursor-pointer"
          >
            Discard
          </button>
          <button
            type="button"
            onClick={onBack}
            className="px-3 py-1.5 text-xs rounded-lg text-th-text-2 hover:text-th-text hover:bg-th-hover transition-colors cursor-pointer"
          >
            Back
          </button>
          <button
            type="button"
            onClick={onSave}
            disabled={saveDisabled}
            className="px-3 py-1.5 text-xs rounded-lg bg-th-cta text-th-cta-text hover:bg-th-cta-hover transition-colors font-medium disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            Save
          </button>
        </div>
      </div>
    </div>
  ), document.body);
};
