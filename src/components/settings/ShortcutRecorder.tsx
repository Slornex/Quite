import React, { useEffect, useState } from 'react';
import { comboFromEvent, displayCombo } from '../../services/shortcuts';

interface ShortcutRecorderProps {
  title: string;
  initialValue: string;
  onCancel: () => void;
  onConfirm: (combo: string) => void;
}

export const ShortcutRecorder: React.FC<ShortcutRecorderProps> = ({
  title,
  initialValue,
  onCancel,
  onConfirm,
}) => {
  const [combo, setCombo] = useState('');

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') {
        onCancel();
        return;
      }
      if ((e.key === 'Enter' || e.key === ' ') && combo) {
        onConfirm(combo);
        return;
      }
      const c = comboFromEvent(e);
      if (c) setCombo(c);
    };
    window.addEventListener('keydown', handler, true);
    return () => window.removeEventListener('keydown', handler, true);
  }, [combo, onCancel, onConfirm]);

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-sm"
      onClick={onCancel}
    >
      <div
        className="bg-th-panel border border-th-border w-[360px] max-w-[90vw] rounded-2xl p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-sm font-semibold text-th-text mb-1">{title}</h3>
        <p className="text-xs text-th-muted mb-4">
          Press the new key combination, then confirm. Esc cancels.
        </p>
        <div className="h-14 rounded-xl border border-dashed border-th-border-strong bg-th-panel flex items-center justify-center mb-4 px-3">
          <span className="font-mono text-sm text-th-text text-center truncate">
            {combo ? displayCombo(combo) : displayCombo(initialValue)}
          </span>
        </div>
        <div className="flex justify-end gap-2">
          <button
            onClick={onCancel}
            className="px-3 py-1.5 text-xs rounded-lg text-th-text-2 hover:text-th-text hover:bg-th-elevated transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={() => combo && onConfirm(combo)}
            disabled={!combo}
            className="px-3 py-1.5 text-xs rounded-lg bg-th-cta text-th-cta-text hover:bg-th-cta-hover transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Confirm
          </button>
        </div>
      </div>
    </div>
  );
};
