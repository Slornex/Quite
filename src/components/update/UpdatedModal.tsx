import React, { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { MarkdownContent } from '../markdown/MarkdownContent';
import { Modal } from '../common/Modal';

interface UpdatedModalProps {
  version: string;
  notes: string;
  onClose: () => void;
}

/**
 * Shown once after an update when the app version changed since last seen.
 * The release notes must be acknowledged with a tick before the popup can
 * be dismissed — OK stays disabled and Escape/backdrop are inert until then.
 */
export const UpdatedModal: React.FC<UpdatedModalProps> = ({ version, notes, onClose }) => {
  const [acked, setAcked] = useState(false);

  return (
    <Modal
      onClose={acked ? onClose : undefined}
      backdropClassName="z-[80] bg-black/70"
      panelClassName="w-[440px] max-w-[90vw] p-5"
    >
      <div className="flex items-center gap-2.5 mb-2 text-emerald-500">
        <Sparkles className="w-4 h-4 shrink-0" />
        <h3 className="text-sm font-semibold text-th-text">
          Quite Updated to v{version}
        </h3>
      </div>
      <div className="max-h-56 overflow-y-auto scrollbar-hidden pr-1 text-xs text-th-text-2 mb-4">
        <MarkdownContent content={notes} />
      </div>
      <label className="flex items-center gap-2 mb-4 cursor-pointer select-none">
        <input
          type="checkbox"
          checked={acked}
          onChange={(e) => setAcked(e.target.checked)}
          className="w-3.5 h-3.5 rounded border-th-border-strong bg-th-input accent-emerald-500 cursor-pointer"
        />
        <span className="text-xs text-th-text-2">
          I have read the release notes
        </span>
      </label>
      <div className="flex justify-end">
        <button
          type="button"
          onClick={onClose}
          disabled={!acked}
          className="px-4 py-1.5 text-xs rounded-lg bg-th-cta text-th-cta-text hover:bg-th-cta-hover transition-colors font-medium cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
        >
          OK
        </button>
      </div>
    </Modal>
  );
};
