import React, { useState } from 'react';
import { Plus, Lock, Pencil, Trash2, Copy, Star } from 'lucide-react';
import { SystemRole } from '../../../types';
import { ContextMenu, ContextMenuItem } from '../../common/ContextMenu';

interface SystemRolesTabProps {
  systemRoles: SystemRole[];
  activeSystemRoleId: string | null;
  onAddRole: () => void;
  onSetDefaultRole: (id: string) => void;
  onOpenRole: (role: SystemRole) => void;
  onDeleteRole: (role: SystemRole) => void;
  onCloneRole: (role: SystemRole) => void;
}

const RoleRow: React.FC<{
  role: SystemRole;
  isSelected: boolean;
  onOpen: () => void;
  onSetDefault: () => void;
  onContextMenu: (e: React.MouseEvent) => void;
}> = ({ role, isSelected, onOpen, onSetDefault, onContextMenu }) => (
  <div
    onClick={onOpen}
    onContextMenu={onContextMenu}
    className={`group flex items-center justify-between px-4 py-3.5 rounded-xl text-sm font-medium transition-all border cursor-pointer ${
      isSelected
        ? 'bg-th-surface/80 border-th-border-strong text-th-text shadow-sm'
        : 'bg-th-panel border-th-border text-th-text-2 hover:bg-th-hover hover:border-th-border-strong hover:text-th-text'
    }`}
  >
    <div className="flex items-center gap-3 min-w-0">
      <span
        className={`w-2.5 h-2.5 rounded-full shrink-0 transition-colors ${
          isSelected
            ? 'bg-emerald-400 shadow-[0_0_0_3px_rgba(52,211,153,0.12)]'
            : 'bg-th-elevated group-hover:bg-th-muted'
        }`}
      />
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="truncate block">{role.name}</span>
          {role.builtin && (
            <span className="flex items-center gap-1 text-[9px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-th-surface border border-th-border text-th-muted shrink-0">
              <Lock className="w-2.5 h-2.5" />
              Built-in
            </span>
          )}
        </div>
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
        onSetDefault();
      }}
      className="p-1 text-xs text-emerald-400 hover:text-emerald-300 rounded hover:bg-emerald-900/20 transition-colors shrink-0"
      title="Set as default"
    >
      {role.isDefault ? '✓' : 'Set default'}
    </button>
  </div>
);

export const SystemRolesTab: React.FC<SystemRolesTabProps> = ({
  systemRoles,
  activeSystemRoleId,
  onAddRole,
  onSetDefaultRole,
  onOpenRole,
  onDeleteRole,
  onCloneRole,
}) => {
  const [menu, setMenu] = useState<{ role: SystemRole; x: number; y: number } | null>(null);
  const builtinRoles = systemRoles.filter((r) => r.builtin);
  const customRoles = systemRoles.filter((r) => !r.builtin);

  const renderRow = (role: SystemRole) => (
    <RoleRow
      key={role.id}
      role={role}
      isSelected={activeSystemRoleId === role.id}
      onOpen={() => onOpenRole(role)}
      onSetDefault={() => onSetDefaultRole(role.id)}
      onContextMenu={(e) => {
        e.preventDefault();
        setMenu({ role, x: e.clientX, y: e.clientY });
      }}
    />
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start justify-between">
        <div>
          <h3 className="text-sm font-semibold text-th-text mb-1">Roles</h3>
          <p className="text-xs text-th-muted mb-3">
            Assistant personalities — pick the default used for new chats.
            Built-in roles are read-only; duplicate one to customize it.
          </p>
        </div>
        <button
          onClick={onAddRole}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-th-elevated hover:bg-th-hover text-th-text rounded-lg transition-colors border border-th-border"
        >
          <Plus className="w-3.5 h-3.5" />
          Add role
        </button>
      </div>

      {systemRoles.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
          <p className="text-xs text-th-faint mb-2">No roles yet.</p>
          <button
            onClick={onAddRole}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-th-elevated hover:bg-th-hover text-th-text rounded-lg transition-colors border border-th-border"
          >
            <Plus className="w-3.5 h-3.5" />
            Add role
          </button>
        </div>
      ) : (
        <div className="flex-1 flex flex-col min-h-[300px] overflow-y-auto space-y-4 pr-1">
          {builtinRoles.length > 0 && (
            <div>
              <p className="px-1 pb-1.5 text-[10px] font-medium uppercase tracking-wider text-th-faint">
                Built-in
              </p>
              <div className="space-y-2">{builtinRoles.map(renderRow)}</div>
            </div>
          )}
          {customRoles.length > 0 && (
            <div>
              <p className="px-1 pb-1.5 text-[10px] font-medium uppercase tracking-wider text-th-faint">
                Your roles
              </p>
              <div className="space-y-2">{customRoles.map(renderRow)}</div>
            </div>
          )}
        </div>
      )}

      {menu && (
        <ContextMenu x={menu.x} y={menu.y} onClose={() => setMenu(null)} height={menu.role.builtin ? 130 : 190}>
          <ContextMenuItem
            icon={<Pencil className="w-3.5 h-3.5" />}
            label="Edit role"
            onClick={() => {
              onOpenRole(menu.role);
              setMenu(null);
            }}
          />
          <ContextMenuItem
            icon={<Star className="w-3.5 h-3.5" />}
            label={menu.role.isDefault ? 'Default role' : 'Set as default'}
            disabled={menu.role.isDefault}
            onClick={() => {
              onSetDefaultRole(menu.role.id);
              setMenu(null);
            }}
          />
          <ContextMenuItem
            icon={<Copy className="w-3.5 h-3.5" />}
            label="Duplicate role"
            onClick={() => {
              onCloneRole(menu.role);
              setMenu(null);
            }}
          />
          {!menu.role.builtin && (
            <ContextMenuItem
              icon={<Trash2 className="w-3.5 h-3.5" />}
              label="Delete role"
              danger
              disabled={systemRoles.length <= 1}
              onClick={() => {
                onDeleteRole(menu.role);
                setMenu(null);
              }}
            />
          )}
        </ContextMenu>
      )}
    </div>
  );
};
