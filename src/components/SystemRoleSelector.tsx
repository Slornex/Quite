import React, { useRef, useEffect } from 'react';
import { ChevronDown, ShieldOff, Shield } from 'lucide-react';
import { SystemRole } from '../types';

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

  const activeRole = value ? roles.find((r) => r.id === value) : null;
  const label = activeRole ? activeRole.name : 'None';
  const isNone = !activeRole;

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
        <div className="absolute bottom-full mb-2 left-0 w-64 max-w-[80vw] rounded-xl border border-th-border bg-th-panel shadow-xl z-50 overflow-hidden">
          <div className="px-3 pt-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-th-faint border-b border-th-border select-none">
            System Role
          </div>
          <div className="max-h-64 overflow-y-auto py-1">
            {/* None option */}
            <button
              onClick={() => { onSelect(null); onOpenChange(false); }}
              className={`w-full text-left px-3 py-2 text-xs flex items-center gap-2 hover:bg-th-surface transition-colors cursor-pointer no-drag ${
                isNone ? 'text-th-text bg-th-surface font-medium' : 'text-th-muted'
              }`}
            >
              <ShieldOff className="w-3.5 h-3.5 shrink-0 opacity-60 text-th-muted" />
              <span>None</span>
              <span className="ml-auto text-[10px] text-th-faint">no prompt</span>
            </button>

            {roles.length > 0 && (
              <div className="my-1 border-t border-th-border" />
            )}

            {roles.map((role) => (
              <button
                key={role.id}
                onClick={() => { onSelect(role.id); onOpenChange(false); }}
                className={`w-full text-left px-3 py-2 text-xs flex items-center gap-2 hover:bg-th-surface transition-colors cursor-pointer no-drag ${
                  role.id === value ? 'text-th-text bg-th-surface font-medium' : 'text-th-text-2'
                }`}
              >
                <Shield className="w-3.5 h-3.5 shrink-0 text-emerald-500" />
                <span className="truncate">{role.name}</span>
                {role.isDefault && (
                  <span className="ml-auto text-[10px] text-emerald-500 bg-emerald-500/10 px-1.5 py-0.5 rounded shrink-0">default</span>
                )}
              </button>
            ))}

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
