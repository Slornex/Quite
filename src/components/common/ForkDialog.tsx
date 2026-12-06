import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { GitFork } from 'lucide-react';

interface ForkDialogProps {
  /** Suggested chat name shown as placeholder and used when input is empty. */
  defaultName: string;
  onConfirm: (name: string) => void;
  onCancel: () => void;
}

/**
 * "Fork to new chat" name prompt. Shared by ChatArea and BranchDiagram,
 * which previously carried two copies of this dialog.
 */
export const ForkDialog: React.FC<ForkDialogProps> = ({
  defaultName,
  onConfirm,
  onCancel,
}) => {
  const [name, setName] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    requestAnimationFrame(() => inputRef.current?.focus());
  }, []);

  const confirm = () => onConfirm(name.trim() || defaultName);

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/55 backdrop-blur-[2px]"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div className="w-[340px] rounded-2xl border border-th-border bg-th-panel shadow-2xl p-5 flex flex-col gap-4">
        <div className="flex items-center gap-2.5">
          <GitFork className="w-4 h-4 text-emerald-500 shrink-0" />
          <span className="text-sm font-semibold text-th-text">Fork to new chat</span>
        </div>

        <p className="text-[11px] text-th-muted leading-relaxed -mt-1">
          A new conversation will be created from this point. Give it a name or
          press{' '}
          <kbd className="px-1 py-0.5 rounded bg-th-surface text-th-text-2 font-mono text-[10px] border border-th-border">
            Enter
          </kbd>{' '}
          to use the default.
        </p>

        <div className="flex flex-col gap-1.5">
          <label className="text-[10px] uppercase tracking-wide text-th-faint">
            Chat name
          </label>
          <input
            ref={inputRef}
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                confirm();
              }
              if (e.key === 'Escape') onCancel();
            }}
            placeholder={defaultName}
            className="w-full bg-th-input border border-th-border rounded-lg px-3 py-2 text-sm text-th-text placeholder:text-th-faint focus:outline-none focus:border-emerald-500/60 transition-colors"
          />
        </div>

        <div className="flex gap-2 justify-end">
          <button
            type="button"
            onClick={onCancel}
            className="px-3 py-1.5 text-[11px] rounded-lg text-th-muted hover:text-th-text hover:bg-th-surface transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={confirm}
            className="flex items-center gap-1.5 px-3 py-1.5 text-[11px] rounded-lg bg-emerald-500/20 text-emerald-500 hover:bg-emerald-500/30 transition-colors cursor-pointer font-medium"
          >
            <GitFork className="w-3.5 h-3.5" />
            {name.trim() ? 'Fork' : `Fork as "${defaultName.slice(0, 28)}…"`}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
