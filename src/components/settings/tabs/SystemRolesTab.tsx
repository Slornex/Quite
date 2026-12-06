import React from 'react';
import { Plus } from 'lucide-react';
import { SystemRole } from '../../../types';

interface SystemRolesTabProps {
  systemRoles: SystemRole[];
  activeSystemRoleId: string | null;
  onAddRole: () => void;
  onSetDefaultRole: (id: string) => void;
  onOpenRole: (role: SystemRole) => void;
}

export const SystemRolesTab: React.FC<SystemRolesTabProps> = ({
  systemRoles,
  activeSystemRoleId,
  onAddRole,
  onSetDefaultRole,
  onOpenRole,
}) => {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start justify-between">
        <div>
          <h3 className="text-sm font-semibold text-th-text mb-1">
            System Roles
          </h3>
          <p className="text-xs text-th-muted mb-3">
            Store multiple system prompts and pick the default one used for new chats.
          </p>
        </div>
        <button
          onClick={onAddRole}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-th-elevated hover:bg-th-surface text-th-text rounded-lg transition-colors border border-th-border"
        >
          <Plus className="w-3.5 h-3.5" />
          Add role
        </button>
      </div>

      <div className="flex-1 flex flex-col min-h-[300px]">
        {systemRoles.length === 0 && (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
            <p className="text-xs text-th-faint mb-2">No system roles yet.</p>
            <button
              onClick={onAddRole}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-th-elevated hover:bg-th-surface text-th-text rounded-lg transition-colors border border-th-border"
            >
              <Plus className="w-3.5 h-3.5" />
              Add role
            </button>
          </div>
        )}
        {systemRoles.length > 0 && (
          <div className="space-y-2 p-2 overflow-y-auto">
            {systemRoles.map((role) => {
              const isSelected = activeSystemRoleId === role.id;
              return (
              <div
                key={role.id}
                onClick={() => onOpenRole(role)}
                  className={`group flex items-center justify-between px-4 py-3.5 rounded-xl text-sm font-medium transition-all border cursor-pointer ${
                    isSelected
                      ? 'bg-th-surface/80 border-th-border-strong text-th-text shadow-sm'
                      : 'bg-th-panel border-th-border text-th-text-2 hover:bg-th-surface hover:border-th-border hover:text-th-text'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 transition-colors ${
                      isSelected
                        ? 'bg-emerald-400 shadow-[0_0_0_3px_rgba(52,211,153,0.12)]'
                        : 'bg-th-elevated group-hover:bg-th-muted'
                    }`} />
                    <div className="min-w-0">
                      <span className="truncate block">{role.name}</span>
                      <span className="block text-[10px] text-th-faint truncate mt-0.5 max-w-[220px]">
                        {role.prompt?.trim()
                          ? role.prompt.trim().slice(0, 60) + (role.prompt.trim().length > 60 ? '…' : '')
                          : 'Empty prompt'}
                      </span>
                      {role.isDefault && (
                        <span className="text-[10px] text-amber-400 font-medium mt-0.5 inline-flex items-center gap-1">
                          ★ Default
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onSetDefaultRole(role.id);
                    }}
                    className="p-1 text-xs text-emerald-400 hover:text-emerald-300 rounded hover:bg-emerald-900/20 transition-colors"
                    title="Set as default"
                  >
                    {role.isDefault ? '✓' : 'Set default'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
