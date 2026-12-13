import React, { useMemo, useState } from 'react';
import { Plus, Lock, Pencil, Trash2, Copy, Star, Search, X, Sparkles } from 'lucide-react';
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
    className={`group flex items-center justify-between gap-3 px-4 py-3.5 rounded-xl text-sm font-medium transition-all border cursor-pointer ${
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
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate block">{role.name}</span>
          {role.builtin && (
            <span className="flex items-center gap-1 text-[9px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-th-surface border border-th-border text-th-muted shrink-0">
              <Lock className="w-2.5 h-2.5" />
              Built-in
            </span>
          )}
        </div>
        <span className="block text-[10px] text-th-faint line-clamp-2 mt-1 max-w-[300px] leading-relaxed">
          {role.prompt?.trim()
            ? role.prompt.trim().slice(0, 60) + (role.prompt.trim().length > 60 ? '…' : '')
            : 'Empty prompt'}
        </span>
      </div>
    </div>
    <button
      onClick={(e) => {
        e.stopPropagation();
        onSetDefault();
      }}
      className={`px-2.5 py-1.5 text-[10px] font-medium rounded-lg transition-colors shrink-0 ${role.isDefault ? 'text-emerald-300 bg-emerald-500/10 cursor-default' : 'text-th-muted hover:text-emerald-300 hover:bg-emerald-900/20 cursor-pointer'}`}
      title="Set as default"
      disabled={role.isDefault}
    >
      {role.isDefault ? 'Default' : 'Set default'}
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
  const [search, setSearch] = useState('');
  const filteredRoles = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return systemRoles;
    return systemRoles.filter((role) =>
      `${role.name} ${role.prompt} ${role.builtin ? 'built-in' : 'custom'} ${role.isDefault ? 'default' : ''}`
        .toLowerCase()
        .includes(query)
    );
  }, [search, systemRoles]);
  const builtinRoles = filteredRoles.filter((r) => r.builtin);
  const customRoles = filteredRoles.filter((r) => !r.builtin);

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
    <div className="flex flex-col gap-4 h-full min-h-0">
      <div className="flex items-center justify-between gap-4 rounded-2xl border border-th-border bg-gradient-to-r from-th-surface/80 to-th-panel p-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-th-text">Assistant roles</h3>
          </div>
        </div>
        <button
          onClick={onAddRole}
          className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-th-cta hover:bg-th-cta-hover text-th-cta-text rounded-xl transition-colors shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          Add role
        </button>
      </div>

      <label className="relative block shrink-0">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-th-faint pointer-events-none" />
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search role names or prompts…"
          aria-label="Search roles"
          className="w-full pl-9 pr-9 py-2.5 text-sm rounded-xl bg-th-panel border border-th-border text-th-text placeholder:text-th-faint focus:outline-none focus:border-th-accent/60"
        />
        {search && (
          <button
            type="button"
            onClick={() => setSearch('')}
            aria-label="Clear role search"
            className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-th-muted hover:text-th-text"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </label>

      {systemRoles.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
          <p className="text-xs text-th-faint">No roles yet.</p>
        </div>
      ) : (
        <div className="flex-1 flex flex-col min-h-[250px] overflow-y-auto space-y-3 pr-1">
          {builtinRoles.length > 0 && (
            <div className="rounded-2xl border border-th-border bg-th-sidebar/35 p-3">
              <div className="flex items-center justify-between px-1 pb-2">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-th-faint">
                  Built-in
                </p>
                <span className="text-[10px] text-th-faint">{builtinRoles.length}</span>
              </div>
              <div className="space-y-2">{builtinRoles.map(renderRow)}</div>
            </div>
          )}
          {customRoles.length > 0 && (
            <div className="rounded-2xl border border-th-border bg-th-sidebar/35 p-3">
              <div className="flex items-center justify-between px-1 pb-2">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-th-faint">
                  Your roles
                </p>
                <span className="text-[10px] text-th-faint">{customRoles.length}</span>
              </div>
              <div className="space-y-2">{customRoles.map(renderRow)}</div>
            </div>
          )}
          {filteredRoles.length === 0 && (
            <div className="flex-1 min-h-36 flex flex-col items-center justify-center rounded-2xl border border-dashed border-th-border text-center p-6">
              <Search className="w-5 h-5 text-th-faint mb-2" />
              <p className="text-sm text-th-text-2">No matching roles</p>
              <p className="text-[11px] text-th-faint mt-1">Try a different search.</p>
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
