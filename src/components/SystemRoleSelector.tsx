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
        className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs hover:bg-[#3a3a3a] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed no-drag max-w-[12rem] ${
          isNone
            ? 'text-zinc-400 hover:text-zinc-200'
            : 'text-zinc-200 hover:text-white font-medium'
        }`}
      >
        {isNone ? (
          <ShieldOff className="w-3.5 h-3.5 shrink-0 opacity-60 text-zinc-400" />
        ) : (
          <Shield className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
        )}
        <span className="truncate">{label}</span>
        <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-70" />
      </button>

      {open && (
        <div className="absolute bottom-full mb-2 left-0 w-64 max-w-[80vw] rounded-xl border border-[#3a3a3a] bg-[#242424] shadow-xl z-50 overflow-hidden">
          <div className="px-3 pt-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500 border-b border-[#3a3a3a] select-none">
            System Role
          </div>
          <div className="max-h-64 overflow-y-auto py-1">
            {/* None option */}
            <button
              onClick={() => { onSelect(null); onOpenChange(false); }}
              className={`w-full text-left px-3 py-2 text-xs flex items-center gap-2 hover:bg-[#2f2f2f] transition-colors cursor-pointer no-drag ${
                isNone ? 'text-white bg-[#2f2f2f] font-medium' : 'text-zinc-400'
              }`}
            >
              <ShieldOff className="w-3.5 h-3.5 shrink-0 opacity-60 text-zinc-400" />
              <span>None</span>
              <span className="ml-auto text-[10px] text-zinc-500">no prompt</span>
            </button>

            {roles.length > 0 && (
              <div className="my-1 border-t border-[#3a3a3a]" />
            )}

            {roles.map((role) => (
              <button
                key={role.id}
                onClick={() => { onSelect(role.id); onOpenChange(false); }}
                className={`w-full text-left px-3 py-2 text-xs flex items-center gap-2 hover:bg-[#2f2f2f] transition-colors cursor-pointer no-drag ${
                  role.id === value ? 'text-white bg-[#2f2f2f] font-medium' : 'text-zinc-300'
                }`}
              >
                <Shield className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
                <span className="truncate">{role.name}</span>
                {role.isDefault && (
                  <span className="ml-auto text-[10px] text-emerald-500/80 bg-emerald-500/10 px-1.5 py-0.5 rounded shrink-0">default</span>
                )}
              </button>
            ))}

            {roles.length === 0 && (
              <div className="px-3 py-3 text-xs text-zinc-500 select-none">
                No roles defined. Add one in Settings.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
