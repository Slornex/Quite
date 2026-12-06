import React from 'react';
import { X, Cpu, Trash2 } from 'lucide-react';

interface SystemRoleEditorProps {
  isBuiltInDefaultRole: boolean;
  name: string;
  prompt: string;
  onNameChange: (value: string) => void;
  onPromptChange: (value: string) => void;
  onClose: () => void;
  onSave: () => void;
  onDelete: () => void;
  canDelete: boolean;
  canSave: boolean;
}

export const SystemRoleEditor: React.FC<SystemRoleEditorProps> = ({
  isBuiltInDefaultRole,
  name,
  prompt,
  onNameChange,
  onPromptChange,
  onClose,
  onSave,
  onDelete,
  canDelete,
  canSave,
}) => {
  return (
    <div
      className="fixed inset-0 z-60 flex items-center justify-center bg-black/80 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="bg-th-panel border border-th-border w-[560px] max-w-[85vw] max-h-[90vh] rounded-2xl flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-th-border flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Cpu className="w-5 h-5 text-th-muted" />
            <h2 className="text-base font-medium text-th-text tracking-wide">
              {isBuiltInDefaultRole ? 'Default System Role' : 'Edit System Role'}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-th-muted hover:text-th-text hover:bg-th-elevated transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 py-6 overflow-y-auto flex-1">
          <div className="space-y-5">
            <div>
              <label className="block text-xs text-th-muted mb-1">
                Role Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => {
                  if (!isBuiltInDefaultRole) onNameChange(e.target.value);
                }}
                readOnly={isBuiltInDefaultRole}
                placeholder="e.g. Coding Assistant"
                className={`w-full bg-th-surface border border-th-border rounded-lg px-3 py-2 text-sm text-th-text focus:outline-none ${
                  isBuiltInDefaultRole ? 'opacity-75 cursor-default' : 'focus:border-th-border-strong'
                }`}
              />
            </div>
            <div>
              <label className="block text-xs text-th-muted mb-1">
                System Prompt
              </label>
              <textarea
                rows={10}
                value={prompt}
                onChange={(e) => {
                  if (!isBuiltInDefaultRole) onPromptChange(e.target.value);
                }}
                readOnly={isBuiltInDefaultRole}
                placeholder="You are a helpful assistant..."
                className={`w-full bg-th-panel border border-th-border rounded-xl p-3.5 text-sm text-th-text focus:outline-none resize-none leading-relaxed font-sans ${
                  isBuiltInDefaultRole ? 'opacity-85 cursor-default' : 'focus:border-th-border-strong'
                }`}
              />
            </div>
          </div>
        </div>

        {!isBuiltInDefaultRole && (
          <div className="px-6 py-4 border-t border-th-border bg-th-sidebar flex items-center justify-between gap-3">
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
            <div className="flex items-center gap-3">
              <button
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-th-muted hover:text-th-text rounded-lg transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={onSave}
                disabled={!canSave}
                className="px-4 py-2 text-xs font-medium bg-th-cta text-th-cta-text hover:bg-th-cta-hover rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                Save role
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
