import React, { useCallback, useState, useRef } from 'react';
import { ChevronDown, Plus } from 'lucide-react';
import { ModelGroup } from '../../types';
import { useDismissable } from '../../hooks/useToasts';
import { useListNavigation } from '../../hooks/useListNavigation';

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
  const listRef = useRef<HTMLDivElement>(null);
  const handleClose = useCallback(() => onOpenChange(false), [onOpenChange]);
  const rootRef = useDismissable(open, handleClose);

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

  // Find the nickname for the current value (if any)
  const currentModel = groups
    .flatMap((g) => g.models)
    .find((m) => m.id === value);
  const displayValue = currentModel?.nickname || value || 'Select model';

  // Flatten visible models for wheel navigation
  const flatModels = visibleGroups.flatMap((g) =>
    g.models.map((m) => ({ ...m, endpointId: g.endpointId, provider: g.provider }))
  );

  // Flat index of each group's first model — lets rows compute their index
  // in O(1) instead of findIndex per row, and keeps duplicate model ids
  // under one endpoint individually highlightable.
  const groupOffsets: number[] = [];
  {
    let offset = 0;
    for (const g of visibleGroups) {
      groupOffsets.push(offset);
      offset += g.models.length;
    }
  }

  // Plain function (not memoized): the nav hook's handlers are recreated
  // each render, so this always sees the latest flatModels.
  const pickModel = (index: number) => {
    const model = flatModels[index];
    if (!model) return;
    onSelect(model.id, model.endpointId);
    onOpenChange(false);
    setQuery('');
  };

  const { highlightedIndex, handleWheel, handleKeyDown } = useListNavigation({
    count: flatModels.length,
    listRef,
    itemAttr: '[data-model-item]',
    resetDeps: [open, query],
    onPick: pickModel,
    onClose: handleClose,
  });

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
              {displayValue}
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
        <div
          className="absolute bottom-full mb-2 left-0 w-72 max-w-[80vw] rounded-xl border border-th-border bg-th-panel shadow-xl z-50 overflow-hidden animate-in fade-in slide-in-from-bottom-2 duration-150"
          onWheel={handleWheel}
          onKeyDown={handleKeyDown}
          tabIndex={0}
        >
          <div className="p-2 border-b border-th-border">
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search models..."
              className="w-full bg-th-input text-th-text placeholder:text-th-faint text-xs rounded-lg px-2.5 py-1.5 focus:outline-none border border-th-border focus:border-th-border-strong"
            />
          </div>
          <div ref={listRef} className="max-h-64 overflow-y-auto py-1">
            {visibleGroups.length === 0 ? (
              <div className="px-3 py-3 text-center text-xs text-th-muted">No models found</div>
            ) : (
              visibleGroups.map((g, gi) => (
                <div key={g.endpointId} className="py-0.5">
                  <div className="px-3 pt-1.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-th-faint select-none">
                    {g.provider}
                  </div>
                  {g.models.map((m, i) => {
                    const flatIndex = groupOffsets[gi] + i;
                    const isHighlighted = flatIndex === highlightedIndex;
                    return (
                      <button
                        key={`${g.endpointId}:${m.id}:${i}`}
                        data-model-item
                        onClick={() => {
                          onSelect(m.id, g.endpointId);
                          onOpenChange(false);
                          setQuery('');
                        }}
                        className={`w-full text-left px-3 py-2 text-xs font-mono truncate transition-colors cursor-pointer no-drag ${
                          isHighlighted
                            ? 'bg-th-elevated text-th-text'
                            : m.id === value
                              ? 'text-th-text bg-th-surface font-medium'
                              : 'text-th-text-2 hover:bg-th-surface'
                        }`}
                      >
                        {m.nickname ? `${m.nickname} — ${m.id}` : m.id}
                      </button>
                    );
                  })}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
