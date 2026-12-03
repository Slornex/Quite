import React, { useRef, useEffect, useState } from 'react';
import { ChevronDown, Plus } from 'lucide-react';
import { ModelConfig, ModelGroup } from '../types';

interface ModelSelectorProps {
  groups: ModelGroup[];
  value: string;
  onSelect: (model: string, endpointId: string) => void;
  disabled?: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called when no provider/model is configured and the user wants to add one. */
  onAddProvider?: () => void;
}

export const ModelSelector: React.FC<ModelSelectorProps> = ({
  groups,
  value,
  onSelect,
  disabled,
  open,
  onOpenChange,
  onAddProvider,
}) => {
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        onOpenChange(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onOpenChange(false);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onOpenChange]);

  const q = query.trim().toLowerCase();
  const visibleGroups = groups
    .map((g) => ({
      ...g,
      models: g.models.filter(
        (m) => m.id.toLowerCase().includes(q) || (m.nickname ?? '').toLowerCase().includes(q)
      ),
    }))
    .filter((g) => g.models.length > 0);

  const totalModels = groups.reduce((sum, g) => sum + g.models.length, 0);
  const hasModels = totalModels > 0;

  return (
    <div className="relative" ref={rootRef}>
      <button
        onClick={() => {
          if (!hasModels) {
            onOpenChange(false);
            onAddProvider?.();
            return;
          }
          onOpenChange(!open);
          setQuery('');
        }}
        disabled={disabled}
        title={hasModels ? 'Select model' : 'Add a provider to start chatting'}
        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs text-th-text-2 hover:text-th-text hover:bg-th-elevated transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed no-drag max-w-[14rem]"
      >
        {hasModels ? (
          <>
            <span className="truncate font-mono">
              {value || 'Select model'}
            </span>
            <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-70" />
          </>
        ) : (
          <>
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Add provider</span>
          </>
        )}
      </button>

      {open && hasModels && (
        <div className="absolute bottom-full mb-2 left-0 w-72 max-w-[80vw] rounded-xl border border-th-border bg-th-panel shadow-xl z-50 overflow-hidden">
          <div className="p-2 border-b border-th-border">
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search models..."
              className="w-full bg-th-input text-th-text placeholder:text-th-faint text-xs rounded-lg px-2.5 py-1.5 focus:outline-none border border-th-border focus:border-th-border-strong"
            />
          </div>
          <div className="max-h-64 overflow-y-auto py-1">
            {totalModels === 0 ? (
              <div className="px-3 py-2 text-xs text-th-muted select-none">
                No models yet. Add a provider in Settings.
              </div>
            ) : visibleGroups.length === 0 ? (
              <div className="px-3 py-3 text-center text-xs text-th-muted">No models found</div>
            ) : (
              visibleGroups.map((g) => (
                <div key={g.endpointId} className="py-0.5">
                  <div className="px-3 pt-1.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-th-faint select-none">
                    {g.provider}
                  </div>
                  {g.models.map((m, i) => (
                    <button
                      key={`${g.endpointId}:${m.id}:${i}`}
                      onClick={() => {
                        onSelect(m.id, g.endpointId);
                        onOpenChange(false);
                        setQuery('');
                      }}
                      className={`w-full text-left px-3 py-2 text-xs font-mono truncate hover:bg-th-surface transition-colors cursor-pointer no-drag ${
                        m.id === value ? 'text-th-text bg-th-surface font-medium' : 'text-th-text-2'
                      }`}
                    >
                      {m.nickname ? `${m.nickname} — ${m.id}` : m.id}
                    </button>
                  ))}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
