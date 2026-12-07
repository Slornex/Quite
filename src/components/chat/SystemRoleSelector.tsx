import React, { useCallback, useState, useEffect, useRef } from 'react';
import { ChevronDown, ShieldOff, Shield } from 'lucide-react';
import { SystemRole } from '../../types';
import { useDismissable } from '../../hooks/useToasts';

interface SystemRoleSelectorProps {
  roles: SystemRole[];
  value: string | null; // null = "None" (no system prompt)
  onSelect: (roleId: string | null) => void;
  disabled?: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const SystemRoleSelector: React.FC<SystemRoleSelectorProps> = ({
  roles,
  value,
  onSelect,
  disabled,
  open,
  onOpenChange,
}) => {
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);
  const listRef = useRef<HTMLDivElement>(null);
  const handleClose = useCallback(() => onOpenChange(false), [onOpenChange]);
  const rootRef = useDismissable(open, handleClose);

  const activeRole = value ? roles.find((r) => r.id === value) : null;
  const label = activeRole ? activeRole.name : 'None';
  const isNone = !activeRole;

  // Flatten roles for wheel navigation (None is index 0, roles start at 1)
  const flatItems = [
    { id: null as string | null, name: 'None', isDefault: false },
    ...roles.map((r) => ({ id: r.id, name: r.name, isDefault: r.isDefault })),
  ];

  // Reset highlight when dropdown opens
  useEffect(() => {
    setHighlightedIndex(-1);
  }, [open]);

  // Scroll highlighted item into view
  useEffect(() => {
    if (highlightedIndex >= 0 && listRef.current) {
      const items = listRef.current.querySelectorAll('[data-role-item]');
      const item = items[highlightedIndex] as HTMLElement;
      if (item) {
        item.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    }
  }, [highlightedIndex]);

  const handleWheel = (e: React.WheelEvent) => {
    if (flatItems.length === 0) return;
    e.preventDefault();
    const delta = e.deltaY > 0 ? 1 : -1;
    setHighlightedIndex((prev) => {
      const next = prev + delta;
      if (next < 0) return 0;
      if (next >= flatItems.length) return flatItems.length - 1;
      return next;
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const delta = e.key === 'ArrowDown' ? 1 : -1;
      setHighlightedIndex((prev) => {
        const next = prev + delta;
        if (next < 0) return 0;
        if (next >= flatItems.length) return flatItems.length - 1;
        return next;
      });
    } else if (e.key === 'Enter' && highlightedIndex >= 0 && highlightedIndex < flatItems.length) {
      e.preventDefault();
      const item = flatItems[highlightedIndex];
      onSelect(item.id);
      onOpenChange(false);
    } else if (e.key === 'Escape') {
      onOpenChange(false);
    }
  };

  return (
    <div className="relative" ref={rootRef}>
      <button
        onClick={() => onOpenChange(!open)}
        disabled={disabled}
        title="Select system role"
        className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs hover:bg-th-elevated transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed no-drag max-w-[12rem] ${
          isNone
            ? 'text-th-muted hover:text-th-text'
            : 'text-th-text font-medium'
        }`}
      >
        {isNone ? (
          <ShieldOff className="w-3.5 h-3.5 shrink-0 opacity-60 text-th-muted" />
        ) : (
          <Shield className="w-3.5 h-3.5 shrink-0 text-emerald-500" />
        )}
        <span className="truncate">{label}</span>
        <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-70" />
      </button>

      {open && (
        <div
          className="absolute bottom-full mb-2 left-0 w-64 max-w-[80vw] rounded-xl border border-th-border bg-th-panel shadow-xl z-50 overflow-hidden animate-in fade-in slide-in-from-bottom-2 duration-150"
          onWheel={handleWheel}
          onKeyDown={handleKeyDown}
          tabIndex={0}
        >
          <div className="px-3 pt-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-th-faint border-b border-th-border select-none">
            System Role
          </div>
          <div ref={listRef} className="max-h-64 overflow-y-auto py-1">
            {/* None option */}
            <button
              data-role-item
              onClick={() => { onSelect(null); onOpenChange(false); }}
              className={`w-full text-left px-3 py-2 text-xs flex items-center gap-2 transition-colors cursor-pointer no-drag ${
                highlightedIndex === 0
                  ? 'bg-th-elevated text-th-text'
                  : isNone
                    ? 'text-th-text bg-th-surface font-medium'
                    : 'text-th-muted hover:bg-th-surface'
              }`}
            >
              <ShieldOff className="w-3.5 h-3.5 shrink-0 opacity-60 text-th-muted" />
              <span>None</span>
              <span className="ml-auto text-[10px] text-th-faint">no prompt</span>
            </button>

            {roles.length > 0 && (
              <div className="my-1 border-t border-th-border" />
            )}

            {roles.map((role, idx) => {
              const flatIndex = idx + 1; // None is index 0
              const isHighlighted = flatIndex === highlightedIndex;
              return (
                <button
                  key={role.id}
                  data-role-item
                  onClick={() => { onSelect(role.id); onOpenChange(false); }}
                  className={`w-full text-left px-3 py-2 text-xs flex items-center gap-2 transition-colors cursor-pointer no-drag ${
                    isHighlighted
                      ? 'bg-th-elevated text-th-text'
                      : role.id === value
                        ? 'text-th-text bg-th-surface font-medium'
                        : 'text-th-text-2 hover:bg-th-surface'
                  }`}
                >
                  <Shield className="w-3.5 h-3.5 shrink-0 text-emerald-500" />
                  <span className="truncate">{role.name}</span>
                  {role.isDefault && (
                    <span className="ml-auto text-[10px] text-emerald-500 bg-emerald-500/10 px-1.5 py-0.5 rounded shrink-0">default</span>
                  )}
                </button>
              );
            })}

            {roles.length === 0 && (
              <div className="px-3 py-3 text-xs text-th-muted select-none">
                No roles defined. Add one in Settings.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
