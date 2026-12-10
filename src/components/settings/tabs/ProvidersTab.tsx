import React, { useState } from 'react';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import { EndpointConfig } from '../../../types';
import { ContextMenu, ContextMenuItem } from '../../common/ContextMenu';

interface ProvidersTabProps {
  endpoints: EndpointConfig[];
  onAddEndpoint: () => void;
  onOpenEndpoint: (ep: EndpointConfig) => void;
  onDeleteEndpoint: (ep: EndpointConfig) => void;
}

export const ProvidersTab: React.FC<ProvidersTabProps> = ({
  endpoints,
  onAddEndpoint,
  onOpenEndpoint,
  onDeleteEndpoint,
}) => {
  const [menu, setMenu] = useState<{ ep: EndpointConfig; x: number; y: number } | null>(null);

  return (
    <div className="flex flex-col gap-5 h-full">
      {/* Header */}
      <div className="flex items-center justify-between mb-1">
        <label className="text-[10px] text-th-faint font-medium uppercase">
          Providers
        </label>
        <button
          onClick={onAddEndpoint}
          className="flex items-center gap-1 px-2 py-1 -mx-2 -my-1 rounded-lg text-xs text-th-muted hover:text-th-text hover:bg-th-hover transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Add provider
        </button>
      </div>

      {/* Provider List */}
      <div className="flex-1 flex flex-col min-h-[400px]">
        {endpoints.length === 0 && (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
            <div className="w-10 h-10 rounded-xl bg-th-surface/60 border border-th-border flex items-center justify-center mb-3 text-th-muted">
              <Plus className="w-5 h-5" />
            </div>
            <p className="text-sm text-th-text-2 mb-1">No providers yet</p>
            <p className="text-[11px] text-th-faint mb-4">
              Click "Add provider" to configure your first AI provider.
            </p>
            <button
              onClick={onAddEndpoint}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-th-elevated hover:bg-th-hover text-th-text rounded-lg transition-colors border border-th-border cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add provider
            </button>
          </div>
        )}
        {endpoints.length > 0 && (
          <div className="space-y-2 p-2">
            {endpoints.map((ep) => (
              <div
                key={ep.id}
                onClick={() => onOpenEndpoint(ep)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setMenu({ ep, x: e.clientX, y: e.clientY });
                }}
                className="group flex items-center gap-3 px-4 py-3.5 rounded-xl text-sm font-medium transition-all border cursor-pointer bg-th-panel border-th-border text-th-text-2 hover:bg-th-hover hover:border-th-border-strong hover:text-th-text"
              >
                <span className="w-2.5 h-2.5 rounded-full shrink-0 transition-colors bg-th-elevated group-hover:bg-th-muted" />
                <span className="truncate flex-1">{ep.name || 'Untitled'}</span>
                <span className="text-[10px] font-mono text-th-faint shrink-0">
                  {ep.models?.length ?? 0}{' '}
                  {(ep.models?.length ?? 0) === 1 ? 'model' : 'models'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {menu && (
        <ContextMenu x={menu.x} y={menu.y} onClose={() => setMenu(null)}>
          <ContextMenuItem
            icon={<Pencil className="w-3.5 h-3.5" />}
            label="Edit provider"
            onClick={() => {
              onOpenEndpoint(menu.ep);
              setMenu(null);
            }}
          />
          <ContextMenuItem
            icon={<Trash2 className="w-3.5 h-3.5" />}
            label="Delete provider"
            danger
            onClick={() => {
              onDeleteEndpoint(menu.ep);
              setMenu(null);
            }}
          />
        </ContextMenu>
      )}
    </div>
  );
};
