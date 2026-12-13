import React from 'react';
import { createPortal } from 'react-dom';
import { X, Trash2, Star, Copy } from 'lucide-react';

interface SystemRoleEditorProps {
  /** Built-in roles ship with the app: view-only, clone to customize. */
  readOnly: boolean;
  /** True while creating a brand-new role. */
  isNew?: boolean;
  name: string;
  prompt: string;
  /** Whether this role is currently the default for new chats. */
  isDefault?: boolean;
  onNameChange: (value: string) => void;
  onPromptChange: (value: string) => void;
  onSetDefault?: () => void;
  /** Creates an editable copy of this role and opens it. */
  onClone?: () => void;
  onClose: () => void;
  onSave: () => void;
  onDelete: () => void;
  canDelete: boolean;
  canSave: boolean;
}

export const SystemRoleEditor: React.FC<SystemRoleEditorProps> = ({
  readOnly,
  isNew = false,
  name,
  prompt,
  isDefault,
  onNameChange,
  onPromptChange,
  onSetDefault,
  onClone,
  onClose,
  onSave,
  onDelete,
  canDelete,
  canSave,
}) => {
  const wordCount = prompt.trim() ? prompt.trim().split(/\s+/).length : 0;
  const initial = (name.trim()[0] || 'R').toUpperCase();
  const title = readOnly
    ? 'Built-in Role'
    : isNew
      ? 'New Role'
      : 'Edit Role';

  return createPortal((
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="bg-th-panel border border-th-border w-[560px] max-w-[min(560px,94vw)] max-h-[90vh] rounded-2xl flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-th-border flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-th-surface border border-th-border flex items-center justify-center text-sm font-semibold text-th-text shrink-0">
              {initial}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-medium text-th-text tracking-wide truncate">
                  {title}
                </h2>
                {readOnly && (
                  <span className="text-[9px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-th-surface border border-th-border text-th-muted shrink-0">
                    Built-in
                  </span>
                )}
              </div>
              {name.trim() && (
                <p className="text-[11px] text-th-faint truncate">{name.trim()}</p>
              )}
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-th-muted hover:text-th-text hover:bg-th-hover transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 py-5 overflow-y-auto flex-1">
          <div className="space-y-5">
            <div>
              <label className="block text-xs font-medium text-th-text-2 mb-1.5">
                Role Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => {
                  if (!readOnly) onNameChange(e.target.value);
                }}
                readOnly={readOnly}
                placeholder="e.g. Coding Assistant"
                className={`w-full bg-th-surface border border-th-border rounded-lg px-3 py-2 text-sm text-th-text hover:border-th-border-strong focus:outline-none transition-colors ${
                  readOnly
                    ? 'opacity-75 cursor-default'
                    : 'focus:border-emerald-500/60 focus:ring-1 focus:ring-emerald-500/20'
                }`}
              />
            </div>

            {onSetDefault && (
              <button
                type="button"
                onClick={onSetDefault}
                className={`flex items-center gap-2.5 w-full px-3.5 py-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                  isDefault
                    ? 'border-amber-500/40 bg-amber-500/10'
                    : 'border-th-border bg-th-panel hover:bg-th-hover hover:border-th-border-strong'
                }`}
              >
                <span
                  className={`w-8 h-5 rounded-full relative transition-colors shrink-0 ${
                    isDefault ? 'bg-amber-500' : 'bg-th-elevated'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all ${
                      isDefault ? 'left-[14px]' : 'left-0.5'
                    }`}
                  />
                </span>
                <span className="flex items-center gap-1.5 min-w-0">
                  <Star
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isDefault ? 'text-amber-400 fill-current' : 'text-th-faint'
                    }`}
                  />
                  <span className="min-w-0">
                    <span className="block text-xs font-medium text-th-text">
                      Default for new chats
                    </span>
                    <span className="block text-[10px] text-th-faint mt-0.5">
                      {isDefault
                        ? 'New conversations start with this role.'
                        : 'Make this the role used when starting a new chat.'}
                    </span>
                  </span>
                </span>
              </button>
            )}

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-medium text-th-text-2">
                  System Prompt
                </label>
                <span className="text-[10px] font-mono text-th-faint">
                  {wordCount} {wordCount === 1 ? 'word' : 'words'}
                </span>
              </div>
              <textarea
                rows={10}
                value={prompt}
                onChange={(e) => {
                  if (!readOnly) onPromptChange(e.target.value);
                }}
                readOnly={readOnly}
                placeholder="You are a helpful assistant..."
                spellCheck={false}
                className={`w-full bg-th-code border border-th-border rounded-xl p-3.5 text-sm text-th-text hover:border-th-border-strong focus:outline-none resize-y leading-relaxed font-mono transition-colors ${
                  readOnly
                    ? 'opacity-85 cursor-default'
                    : 'focus:border-emerald-500/60 focus:ring-1 focus:ring-emerald-500/20'
                }`}
              />
              <p className="text-[10px] text-th-faint mt-1.5">
                {readOnly
                  ? 'Built-in roles are read-only — duplicate this role to customize it.'
                  : 'Injected as the system message for conversations using this role.'}
              </p>
            </div>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-th-border bg-th-sidebar flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {onClone && (
              <button
                onClick={onClone}
                title="Create an editable copy of this role"
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-th-text-2 hover:text-th-text bg-th-surface hover:bg-th-hover rounded-lg transition-colors cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                Duplicate
              </button>
            )}
            {!readOnly && (
              <button
                onClick={onDelete}
                disabled={!canDelete}
                title={
                  !canDelete
                    ? 'Keep at least one role'
                    : 'Delete this role'
                }
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-400 hover:text-red-300 hover:bg-red-950/30 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete role
              </button>
            )}
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-th-muted hover:text-th-text hover:bg-th-hover rounded-lg transition-colors cursor-pointer"
            >
              {readOnly ? 'Close' : 'Cancel'}
            </button>
            {!readOnly && (
              <button
                onClick={onSave}
                disabled={!canSave}
                className="px-4 py-2 text-xs font-medium bg-th-cta text-th-cta-text hover:bg-th-cta-hover rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                Save role
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  ), document.body);
};
